import { Eraser } from "lucide-react";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Callout } from "@/components/ui/callout";
import { Field } from "@/components/ui/field";
import { isJsonObject } from "@/rpp/core/types/json";
import { t } from "@/i18n";
import type { SchemaFormState } from "./useSchemaForm";

/**
 * Says what the form holds that the schema in use does not declare, such as data typed under another preset. Shown
 * whether or not the person has tried to send, since no field shows it.
 */
export function UnknownDataNotice({ form }: { form: SchemaFormState }) {
  if (form.unknown.length === 0) return null;
  return (
    <Callout tone="warning" title={t("dynamic.unknown.title")}>
      <p>{t("dynamic.unknown.description")}</p>
      <ul className="mt-2 flex flex-wrap gap-x-3 gap-y-1" aria-label={t("dynamic.unknown.listLabel")}>
        {form.unknown.map((pointer) => (
          <li key={pointer}>
            <code>{pointer}</code>
          </li>
        ))}
      </ul>
    </Callout>
  );
}

/** Takes out of the form what the schema in use does not declare; shown only while there is any. */
export function RemoveUnknownButton({ form, disabled }: { form: SchemaFormState; disabled?: boolean }) {
  if (form.unknown.length === 0) return null;
  return (
    <Button variant="secondary" disabled={disabled} onClick={() => form.removeUnknown()}>
      <Eraser aria-hidden />
      {t("dynamic.unknown.remove", { count: form.unknown.length })}
    </Button>
  );
}

const TEXTAREA = "w-full rounded-md border border-input bg-surface px-3 py-2 font-mono text-xs text-surface-foreground aria-invalid:border-danger";

/**
 * The request body as JSON, which can also be edited by hand: what is applied becomes the value of the form, so the
 * fields, the checks and the request follow it. Until it is edited it follows the form.
 */
export function EditableJson({ form, label, disabled }: { form: SchemaFormState; label: string; disabled?: boolean }) {
  const [text, setText] = useState<string | undefined>(undefined);
  const [error, setError] = useState<string | undefined>(undefined);
  const shown = text ?? JSON.stringify(form.written, null, 2);

  const apply = () => {
    if (text === undefined) return;
    let parsed: unknown;
    try {
      parsed = JSON.parse(text);
    } catch (problem) {
      setError(t("dynamic.json.invalid", { message: (problem as Error).message }));
      return;
    }
    if (!isJsonObject(parsed)) {
      setError(t("dynamic.json.notObject"));
      return;
    }
    form.setValue(parsed);
    setText(undefined);
    setError(undefined);
  };
  const discard = () => {
    setText(undefined);
    setError(undefined);
  };

  return (
    <details className="rounded-md border border-border">
      <summary className="cursor-pointer px-3 py-2 font-medium">{t("common.showJson")}</summary>
      <div className="flex flex-col gap-3 border-t border-border p-3">
        <Field label={label} hint={t("dynamic.json.hint")} error={error}>
          {(control) => (
            <textarea
              {...control}
              rows={Math.min(Math.max(shown.split("\n").length, 4), 24)}
              value={shown}
              disabled={disabled}
              spellCheck={false}
              className={TEXTAREA}
              onChange={(event) => {
                setText(event.target.value);
                setError(undefined);
              }}
            />
          )}
        </Field>
        {text !== undefined && (
          <div className="flex flex-wrap gap-2">
            <Button variant="secondary" disabled={disabled} onClick={apply}>
              {t("dynamic.json.apply")}
            </Button>
            <Button variant="ghost" disabled={disabled} onClick={discard}>
              {t("dynamic.json.discard")}
            </Button>
          </div>
        )}
      </div>
    </details>
  );
}
