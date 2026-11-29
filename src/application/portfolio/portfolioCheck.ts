import { toFailure } from "@/rpp/errors/RppError";
import { EXISTENCE_CHECK_PREFIX } from "@/rpp/errors/errorLog";
import { csvText, VALUE_SEPARATOR, type PortfolioField } from "./portfolio";
import type { DomainName } from "@/rpp/core/types/objects";

/** The most domain names one check takes, so that a wrong file cannot start an endless job. */
export const MAX_CHECK_NAMES = 5000;
/** Domain info requests in flight at the same time. */
export const CHECK_CONCURRENCY = 4;

export interface DomainList {
  names: string[];
  /** Lines that were not read as a name, because the list was too long. */
  skipped: number;
  duplicates: number;
}

/** The first column of a CSV line, unquoted. A quoted value may hold commas. */
function firstColumn(line: string): string {
  const trimmed = line.trim();
  if (trimmed.startsWith('"')) {
    const match = /^"((?:[^"]|"")*)"/.exec(trimmed);
    return (match ? match[1] ?? "" : trimmed.slice(1)).replace(/""/g, '"').trim();
  }
  return (trimmed.split(",")[0] ?? "").trim();
}

/**
 * One domain name per line; of a line with more columns only the first is read. A first line without a dot is taken
 * for a header. Empty lines are ignored and a name that is listed again is kept once, as typed the first time.
 */
export function parseDomainList(text: string): DomainList {
  const lines = text.replace(/^\uFEFF/, "").split(/\r\n|\n|\r/).map(firstColumn);
  const first = lines.findIndex((line) => line !== "");
  const values = lines.slice(first >= 0 && !lines[first]?.includes(".") ? first + 1 : 0).filter((line) => line !== "");
  const seen = new Set<string>();
  const names: string[] = [];
  let duplicates = 0;
  for (const value of values) {
    const key = value.toLowerCase();
    if (seen.has(key)) duplicates++;
    else {
      seen.add(key);
      names.push(value);
    }
  }
  return { names: names.slice(0, MAX_CHECK_NAMES), skipped: Math.max(0, names.length - MAX_CHECK_NAMES), duplicates };
}

/** What the domain info said. A 404 is the answer that the domain name does not exist: it is not an error. */
export type CheckResult =
  | { name: string; outcome: "found"; domain: DomainName }
  | { name: string; outcome: "not-found" }
  | { name: string; outcome: "error"; message: string };

type Info = (name: string, options: { signal?: AbortSignal; clientTransactionId: string }) => Promise<{ data?: DomainName }>;

export async function checkDomain(name: string, info: Info, signal?: AbortSignal): Promise<CheckResult> {
  try {
    const result = await info(name, { signal, clientTransactionId: `${EXISTENCE_CHECK_PREFIX}${globalThis.crypto.randomUUID()}` });
    return result.data ? { name, outcome: "found", domain: result.data } : { name, outcome: "error", message: "No domain in the response" };
  } catch (error) {
    const failure = toFailure(error);
    if ((failure.kind === "rpp-protocol" || failure.kind === "http") && failure.status === 404) return { name, outcome: "not-found" };
    return { name, outcome: "error", message: failure.message };
  }
}

/**
 * Domain info for every name, a few at a time. `onResult` hears each result as it arrives (in the order of finishing),
 * the returned list is in the order of `names`. Aborting stops starting new requests and returns what was checked.
 */
export async function checkDomains(
  names: readonly string[],
  info: Info,
  options: { signal?: AbortSignal; concurrency?: number; onResult?(result: CheckResult, done: number): void } = {},
): Promise<CheckResult[]> {
  const results: (CheckResult | undefined)[] = new Array<CheckResult | undefined>(names.length).fill(undefined);
  let next = 0;
  let done = 0;
  const worker = async () => {
    while (!options.signal?.aborted && next < names.length) {
      const index = next++;
      const result = await checkDomain(names[index] as string, info, options.signal);
      if (options.signal?.aborted && result.outcome === "error") return;
      results[index] = result;
      options.onResult?.(result, ++done);
    }
  };
  await Promise.all(Array.from({ length: Math.min(options.concurrency ?? CHECK_CONCURRENCY, names.length) }, worker));
  return results.filter((result): result is CheckResult => result !== undefined);
}

export interface CheckCsvLabels {
  name: string;
  result: string;
  error: string;
  outcomes: Record<CheckResult["outcome"], string>;
  /** Header of each chosen field, in the order of `fields`. */
  fields: readonly string[];
}

/** Name as listed, the outcome, the error message when there is one, then the chosen domain info (empty where the domain was not read). */
export function checkCsv(results: readonly CheckResult[], fields: readonly PortfolioField[], labels: CheckCsvLabels): string {
  const header = [labels.name, labels.result, labels.error, ...labels.fields];
  const rows = results.map((result) => [
    result.name,
    labels.outcomes[result.outcome],
    result.outcome === "error" ? result.message : "",
    ...fields.map((field) => (result.outcome === "found" ? field.values(result.domain).join(VALUE_SEPARATOR) : "")),
  ]);
  return csvText([header, ...rows]);
}
