import { useMemo } from "react";
import type { FormValidator } from "@/application/dynamic/dynamicObjects";
import { completeMembers, completeValue } from "@/rpp/schemas/formSchema";
import { withoutUndeclared } from "@/rpp/schemas/projection";
import type { ValidationResult } from "@/rpp/schemas/validation";
import { useDraftState } from "../shared/drafts";
import { formIssuesOf, type FormIssue } from "./formIssues";

export interface SchemaFormState {
  /** What the form holds, kept for the connection like the other forms. */
  value: unknown;
  setValue(value: unknown): void;
  /** The value that is sent: completed with the `@type` of each object, emptied members left out. */
  written: unknown;
  validation: ValidationResult;
  issues: FormIssue[];
  /** Whether the person has tried to send; problems are shown from then on. */
  attempted: boolean;
  /** Counts the attempts to send. */
  attempt: number;
  /**
   * JSON Pointers of what the form holds that the definition does not declare, such as data typed under another
   * preset, or typed into the JSON by hand. It is pointed out and `removeUnknown` takes it out; whether it stops the
   * request is for the schema check and the server, so that a deliberate addition can still be sent.
   */
  unknown: readonly string[];
  removeUnknown(): void;
  /** Records an attempt to send, and returns the value to send when nothing stands in the way. */
  submit(): { ok: true; value: unknown } | { ok: false };
  reset(value?: unknown): void;
}

/**
 * The state of a form generated for a definition of the Preset Schema, checked against that definition as it would be
 * sent. With `members`, the form holds only those members of the definition (see `formSchemaForMembers`), and only
 * problems about them count: the rest of the object is the screen's.
 */
const EMPTY = {};

export function useSchemaForm(options: {
  draftKey: string;
  document: unknown;
  definition: string;
  /** Undefined when there is no schema to check with; the value is then sent unchecked. */
  validator: FormValidator | undefined;
  rootLabel: string;
  initial?: unknown;
  members?: readonly string[];
}): SchemaFormState {
  const { draftKey, document, definition, validator, rootLabel, members } = options;
  const [value, setValue] = useDraftState<unknown>(`${draftKey}.value`, options.initial ?? EMPTY);
  const [attempt, setAttempt] = useDraftState(`${draftKey}.attempt`, 0);

  const written = useMemo(
    () => (members ? completeMembers(document, definition, value) : completeValue(document, definition, value)),
    [document, definition, value, members],
  );
  const validation = useMemo<ValidationResult>(() => {
    const result: ValidationResult = validator ? validator.validate(definition, written) : { status: "unavailable", reason: "No schema" };
    if (!members || result.status !== "invalid") return result;
    const own = result.issues.filter((issue) => {
      const first = issue.keyword === "required" && issue.instancePath === "" ? issue.params.missingProperty : issue.instancePath.split("/")[1];
      return typeof first === "string" && members.includes(first);
    });
    return own.length > 0 ? { status: "invalid", issues: own } : { status: "valid" };
  }, [validator, definition, written, members]);
  const undeclared = useMemo(() => withoutUndeclared(document, definition, value, members), [document, definition, value, members]);
  const issues = useMemo(
    () => (validation.status === "invalid" ? formIssuesOf(document, definition, validation.issues, rootLabel) : []),
    [document, definition, validation, rootLabel],
  );

  return {
    value,
    setValue,
    written,
    validation,
    issues,
    attempted: attempt > 0,
    attempt,
    unknown: undeclared.dropped,
    removeUnknown() {
      setValue(undeclared.value);
    },
    submit() {
      setAttempt(attempt + 1);
      return validation.status === "invalid" ? { ok: false } : { ok: true, value: written };
    },
    reset(next) {
      setValue(next ?? options.initial ?? EMPTY);
      setAttempt(0);
    },
  };
}
