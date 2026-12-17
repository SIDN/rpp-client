import { isJsonObject } from "../core/types/json";
import { parseResultCode, type ParsedResultCode } from "../core/status/resultCodes";

export const RPP_ERROR_TYPE = "urn:ietf:params:rpp:error";

/** One entry of the `errors` list of a Problem Detail (core §9). */
export interface RppProblemError {
  type: string;
  /** True when `type` is not the RPP error URN: a registry-specific error whose code is not a core §18 code. */
  nonStandard: boolean;
  result: ParsedResultCode;
  /** JSONPaths (RFC 9535) into the request. */
  paths: string[];
  reason: string;
  /** Members the specification leaves to extensions (a billing balance, a `profile`, ...), kept as received. */
  extensions: Record<string, unknown>;
}

export interface RppProblem {
  title: string;
  /** The `detail` member (RFC 9457): what went wrong in this occurrence. */
  detail: string | undefined;
  status: number | undefined;
  errors: RppProblemError[];
  /** Members of the document other than `type`, `title`, `detail`, `status` and `errors`. */
  extensions: Record<string, unknown>;
  /** What the document gets wrong against core §9; a lenient reading never fails. */
  warnings: string[];
}

const ERROR_MEMBERS = new Set(["type", "result", "paths", "reason"]);
const PROBLEM_MEMBERS = new Set(["type", "title", "detail", "status", "errors"]);

function extensionsOf(object: Record<string, unknown>, known: ReadonlySet<string>): Record<string, unknown> {
  return Object.fromEntries(Object.entries(object).filter(([key]) => !known.has(key)));
}

export function extensionErrorDescriptions(problem: RppProblem): string[] {
  return problem.errors
    .filter((error) => error.type !== RPP_ERROR_TYPE)
    .map((error) => {
      const type = error.type || "unknown type";
      const reason = error.reason || error.result.description;
      const code = error.result.raw ? ` (${error.result.raw})` : "";
      return `Extension error [${type}]: ${reason}${code}`;
    });
}

/** Reads an RPP Problem Detail; undefined when the value is not one (its `type` is not the RPP error URN). */
export function parseRppProblem(value: unknown): RppProblem | undefined {
  if (!isJsonObject(value) || value.type !== RPP_ERROR_TYPE) return undefined;
  const warnings: string[] = [];

  if (typeof value.title !== "string") warnings.push("title: expected a string");
  if (value.status !== undefined && typeof value.status !== "number") warnings.push("status: expected a number");

  const errors: RppProblemError[] = [];
  if (!Array.isArray(value.errors)) warnings.push("errors: expected an array");
  else {
    value.errors.forEach((entry: unknown, index) => {
      if (!isJsonObject(entry)) {
        warnings.push(`errors/${index}: expected an object; entry ignored`);
        return;
      }
      const type = typeof entry.type === "string" ? entry.type : "";
      const isExtensionError = type !== "" && type !== RPP_ERROR_TYPE;
      const rawResult =
        typeof entry.result === "string"
          ? entry.result
          : isExtensionError && typeof entry.result === "number" && Number.isSafeInteger(entry.result)
            ? String(entry.result)
            : undefined;
      if (typeof entry.type !== "string") warnings.push(`errors/${index}/type: expected a string`);
      if (rawResult === undefined) {
        warnings.push(`errors/${index}/result: expected a string${isExtensionError ? " or a safe integer for an extension error" : ""}`);
      }
      if (typeof entry.reason !== "string") warnings.push(`errors/${index}/reason: expected a string`);
      if (entry.paths !== undefined && !Array.isArray(entry.paths)) warnings.push(`errors/${index}/paths: expected an array`);
      errors.push({
        type,
        nonStandard: isExtensionError,
        result: parseResultCode(rawResult ?? ""),
        paths: Array.isArray(entry.paths) ? entry.paths.filter((path): path is string => typeof path === "string") : [],
        reason: typeof entry.reason === "string" ? entry.reason : "",
        extensions: extensionsOf(entry, ERROR_MEMBERS),
      });
    });
  }

  return {
    title: typeof value.title === "string" ? value.title : "",
    detail: typeof value.detail === "string" ? value.detail : undefined,
    status: typeof value.status === "number" ? value.status : undefined,
    errors,
    extensions: extensionsOf(value, PROBLEM_MEMBERS),
    warnings,
  };
}
