import type { ErrorSchema } from "@rjsf/utils";
import { humanizeIdentifier } from "@/lib/humanize";
import { issueKeys, locationOf, relevantIssues } from "@/rpp/schemas/formSchema";
import type { ValidationIssue } from "@/rpp/schemas/validation";
import { t } from "@/i18n";

/** One problem of a form, ready to show: where it is (as breadcrumbs) and what is wrong, in the person's language. */
export interface FormIssue {
  /** The keys of the member the problem is about, from the value itself. */
  keys: string[];
  /** The way there, each step with its label and the keys up to it. */
  steps: { label: string; keys: string[] }[];
  message: string;
  /** The issue as the validator reported it, for the diagnostic view. */
  issue: ValidationIssue;
}

const text = (value: unknown) =>
  Array.isArray(value) ? value.map((item) => JSON.stringify(item)).join(", ") : typeof value === "string" ? value : JSON.stringify(value);

/** What is wrong, said for the field. Keywords without their own sentence keep the validator's message. */
export function issueMessage(issue: ValidationIssue): string {
  const { params } = issue;
  switch (issue.keyword) {
    case "required":
      return t("dynamic.issue.required");
    case "unevaluatedProperties":
    case "additionalProperties":
      return t("dynamic.issue.notAllowed");
    case "minimum":
      return t("dynamic.issue.minimum", { limit: text(params.limit) });
    case "exclusiveMinimum":
      return t("dynamic.issue.exclusiveMinimum", { limit: text(params.limit) });
    case "maximum":
      return t("dynamic.issue.maximum", { limit: text(params.limit) });
    case "exclusiveMaximum":
      return t("dynamic.issue.exclusiveMaximum", { limit: text(params.limit) });
    case "minLength":
      return t("dynamic.issue.minLength", { count: Number(params.limit) });
    case "maxLength":
      return t("dynamic.issue.maxLength", { count: Number(params.limit) });
    case "minItems":
      return t("dynamic.issue.minItems", { count: Number(params.limit) });
    case "maxItems":
      return t("dynamic.issue.maxItems", { count: Number(params.limit) });
    case "pattern":
      return t("dynamic.issue.pattern", { pattern: text(params.pattern) });
    case "format":
      return t("dynamic.issue.format", { format: text(params.format) });
    case "enum":
      return t("dynamic.issue.enum", { values: text(params.allowedValues) });
    case "const":
      return t("dynamic.issue.const", { value: text(params.allowedValue) });
    case "type":
      return t("dynamic.issue.type", { type: text(params.type) });
    case "not":
      return t("dynamic.issue.not");
    case "oneOf":
    case "anyOf":
      return t("dynamic.issue.alternatives");
    default:
      return issue.message;
  }
}

/** The issues of a validation, filtered to those worth showing, with breadcrumbs from the schema's titles. */
export function formIssuesOf(document: unknown, definition: string, issues: readonly ValidationIssue[], rootLabel: string): FormIssue[] {
  return relevantIssues(issues).map((issue) => {
    const keys = issueKeys(issue);
    const steps = locationOf(document, definition, keys).map((step, index) => ({
      label: step.title ?? (step.kind === "member" ? humanizeIdentifier(step.key) : t("dynamic.issue.item", { number: step.index + 1 })),
      keys: keys.slice(0, index + 1),
    }));
    return {
      keys,
      steps: [{ label: rootLabel, keys: [] }, ...steps],
      message: issueMessage(issue),
      issue,
    };
  });
}

/** The issues in the shape the form library shows next to its fields. */
export function errorSchemaOf(issues: readonly FormIssue[]): ErrorSchema {
  const root: Record<string, unknown> = {};
  for (const { keys, message } of issues) {
    let node = root;
    for (const key of keys) {
      const next = (node[key] ??= {}) as Record<string, unknown>;
      node = next;
    }
    const errors = (node.__errors ??= []) as string[];
    if (!errors.includes(message)) errors.push(message);
  }
  return root as ErrorSchema;
}
