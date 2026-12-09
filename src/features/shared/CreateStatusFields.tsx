import { useEffect, useRef } from "react";
import { Plus, X } from "lucide-react";
import { useFieldArray, useFormContext, useWatch } from "react-hook-form";
import { Button } from "@/components/ui/button";
import { Field, Input, Select } from "@/components/ui/field";
import { t } from "@/i18n";
import type { RppFailure } from "@/rpp/errors/RppError";
import {
  EMPTY_STATUS_ENTRY,
  CREATE_STATUS_OBJECTS,
  statusRowProblems,
  validateStatusEntries,
  type CreateStatusObject,
  type StatusEntryInput,
} from "@/rpp/core/status/createStatus";
import { describeStatus } from "@/rpp/core/status/statuses";
import { useCreateStatusSupport } from "./useCreateStatusSupport";

export interface StatusFormValues {
  statuses: StatusEntryInput[];
}

const PROBLEM_KEYS = {
  required: "shared.createStatus.errors.required",
  notAllowed: "shared.createStatus.errors.notAllowed",
  duplicate: "shared.createStatus.errors.duplicate",
  invalidDate: "shared.createStatus.errors.invalidDate",
} as const;

/**
 * The statuses to set when the object is created: label, reason and due date, any number of them. Shown only where the
 * Preset Schema in use lets the create request carry `status`.
 */
export function CreateStatusFields({ object, failure }: { object: CreateStatusObject; failure?: RppFailure }) {
  const support = useCreateStatusSupport(object);
  const { control, register } = useFormContext<StatusFormValues>();
  const { fields, append, remove } = useFieldArray({ control, name: "statuses" });
  const rows = useWatch({ control, name: "statuses" }) ?? [];
  const listRef = useRef<HTMLFieldSetElement>(null);
  const addRef = useRef<HTMLButtonElement>(null);
  const focusRow = useRef<number | undefined>(undefined);
  const type = CREATE_STATUS_OBJECTS[object];
  const serverProblems = failure?.kind === "rpp-protocol" ? statusRowProblems(failure.problem.errors) : new Map<number, string[]>();
  const labels = support.status === "available" ? support.labels : [];

  useEffect(() => {
    if (focusRow.current === undefined) return;
    const index = focusRow.current;
    focusRow.current = undefined;
    listRef.current?.querySelectorAll("select")[index]?.focus();
  }, [fields.length]);

  if (support.status === "loading") return <p className="text-sm text-muted-foreground">{t("shared.createStatus.loading")}</p>;
  if (support.status === "unavailable") return <p className="text-sm text-muted-foreground">{t("shared.createStatus.unavailable")}</p>;
  if (support.status === "unknown") return <p className="text-sm text-muted-foreground">{t("shared.createStatus.unknown")}</p>;

  const problems = validateStatusEntries(object, rows, labels);
  // Registered validators make the form refuse to submit while a row has a problem.
  const blocking = (values: StatusEntryInput[], index: number, member: "label" | "due"): true | string => {
    const problem = validateStatusEntries(object, values, labels)[index]?.[member];
    return problem ? t(PROBLEM_KEYS[problem]) : true;
  };
  const usedElsewhere = (index: number) => new Set(rows.filter((_, other) => other !== index).map((row) => row?.label));

  return (
    <fieldset ref={listRef} className="flex flex-col gap-2">
      <legend className="mb-1 text-sm font-medium">{t("shared.createStatus.legend")}</legend>
      {fields.length === 0 && <p className="text-sm text-muted-foreground">{t("shared.createStatus.none")}</p>}
      {fields.map((field, index) => {
        const row = rows[index] ?? field;
        const problem = problems[index] ?? {};
        const serverProblem = serverProblems.get(index)?.join("; ");
        const taken = usedElsewhere(index);
        const description = row.label ? describeStatus(type, row.label).description : undefined;
        return (
          <div key={field.id} role="group" aria-label={t("shared.createStatus.group", { number: index + 1 })} className="flex flex-col">
            <div className="flex items-start gap-2">
              <div className="grid grid-cols-[14rem_13rem] gap-2">
                <Field label={t("shared.createStatus.label")} hint={description} error={problem.label ? t(PROBLEM_KEYS[problem.label]) : undefined}>
                  {(controlProps) => (
                    <Select {...controlProps} {...register(`statuses.${index}.label`, { validate: (_, values) => blocking(values.statuses, index, "label") })}>
                      <option value="">{t("shared.createStatus.choose")}</option>
                      {labels.filter((label) => label === row.label || !taken.has(label)).map((label) => (
                        <option key={label} value={label}>
                          {label}
                        </option>
                      ))}
                    </Select>
                  )}
                </Field>
                <Field label={t("shared.createStatus.due")} error={problem.due ? t(PROBLEM_KEYS[problem.due]) : undefined}>
                  {(controlProps) => <Input {...controlProps} type="datetime-local" {...register(`statuses.${index}.due`, { validate: (_, values) => blocking(values.statuses, index, "due") })} />}
                </Field>
                <Field label={t("shared.createStatus.reason")} className="col-span-2">
                  {(controlProps) => <Input {...controlProps} autoComplete="off" {...register(`statuses.${index}.reason`)} />}
                </Field>
              </div>
              <Button
                variant="ghost"
                size="icon"
                aria-label={t("shared.createStatus.remove", { number: index + 1 })}
                className="mt-7 shrink-0"
                onClick={() => {
                  remove(index);
                  addRef.current?.focus();
                }}
              >
                <X aria-hidden />
              </Button>
            </div>
            {serverProblem && <p role="alert" className="text-sm font-medium text-danger-ink">{serverProblem}</p>}
          </div>
        );
      })}
      <div>
        <Button
          ref={addRef}
          variant="secondary"
          size="sm"
          disabled={fields.length >= labels.length}
          onClick={() => {
            focusRow.current = fields.length;
            append({ ...EMPTY_STATUS_ENTRY });
          }}
        >
          <Plus aria-hidden /> {t("shared.createStatus.add")}
        </Button>
      </div>
    </fieldset>
  );
}
