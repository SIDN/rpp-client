import { useFieldArray, useFormContext } from "react-hook-form";
import { isJsonObject } from "@/rpp/core/types/json";
import {
  type ExtensionFormValues,
  type ExtensionObjectFieldGroup,
} from "@/rpp/extensions/extensionObjectFields";
import { DefinitionRow, Nothing } from "@/components/common/definition";
import { Button } from "@/components/ui/button";
import { Callout } from "@/components/ui/callout";
import { Field, Input } from "@/components/ui/field";
import { t } from "@/i18n";

function StringMapField({
  groupIndex,
  fieldIndex,
  member,
}: {
  groupIndex: number;
  fieldIndex: number;
  member: string;
}) {
  const {
    control,
    getValues,
    register,
    formState: { errors },
  } = useFormContext<ExtensionFormValues>();
  const name = `extensionMaps.${groupIndex}.${fieldIndex}` as `extensionMaps.${number}.${number}`;
  const { fields, append, remove } = useFieldArray({ control, name });

  return (
    <fieldset className="flex flex-col gap-2">
      <legend className="mb-1 text-sm font-medium"><code>{member}</code></legend>
      {fields.map((row, rowIndex) => {
        const keyName = `extensionMaps.${groupIndex}.${fieldIndex}.${rowIndex}.key` as const;
        const valueName = `extensionMaps.${groupIndex}.${fieldIndex}.${rowIndex}.value` as const;
        const keyError = errors.extensionMaps?.[groupIndex]?.[fieldIndex]?.[rowIndex]?.key?.message;
        return (
          <div key={row.id} className="grid gap-2 sm:grid-cols-[minmax(0,1fr)_minmax(0,1fr)_auto]">
            <Field label={t("shared.extensionFields.propertyName")} error={keyError}>
              {(props) => (
                <Input
                  {...props}
                  autoComplete="off"
                  {...register(keyName, {
                    validate: (key) =>
                      getValues(name).filter((entry) => entry.key === key).length <= 1 ||
                      t("shared.extensionFields.duplicateProperty"),
                  })}
                />
              )}
            </Field>
            <Field label={t("shared.extensionFields.propertyValue")}>
              {(props) => <Input {...props} {...register(valueName)} />}
            </Field>
            <Button
              type="button"
              variant="ghost"
              size="icon"
              className="self-end"
              aria-label={t("shared.extensionFields.removeProperty", { name: row.key || String(rowIndex + 1) })}
              onClick={() => remove(rowIndex)}
            >
              <span aria-hidden>×</span>
            </Button>
          </div>
        );
      })}
      <div>
        <Button type="button" variant="secondary" size="sm" onClick={() => append({ key: "", value: "" })}>
          {t("shared.extensionFields.addProperty")}
        </Button>
      </div>
    </fieldset>
  );
}

/** Schema-backed extension form fields, appended after the object's core fields. */
export function ExtensionFields({
  groups,
  disabled,
  current,
}: {
  groups: readonly ExtensionObjectFieldGroup[];
  disabled: readonly (readonly boolean[])[];
  current: Record<string, unknown>;
}) {
  const { register } = useFormContext<ExtensionFormValues>();
  if (groups.length === 0) return null;

  return (
    <div className="flex flex-col gap-5">
      {groups.map((group, groupIndex) => (
        <fieldset key={group.id} className="flex flex-col gap-4 rounded-md border border-border p-4">
          <legend className="px-1 text-sm font-semibold">{group.name}</legend>
          {group.fields.map((field, fieldIndex) => {
            const isDisabled = disabled[groupIndex]?.[fieldIndex] ?? false;
            if (isDisabled) {
              return (
                <Callout key={field.name} tone="info" title={field.name}>
                  <span>{t(field.kind === "unsupported" ? "shared.extensionFields.unsupported" : "shared.extensionFields.uneditable")}</span>
                  <code className="mt-1 block break-all text-xs">{JSON.stringify(current[field.name])}</code>
                </Callout>
              );
            }
            if (field.kind === "string-map") {
              return (
                <StringMapField
                  key={field.name}
                  groupIndex={groupIndex}
                  fieldIndex={fieldIndex}
                  member={field.name}
                />
              );
            }
            if (field.kind === "string") {
              return (
                <Field key={field.name} label={<code>{field.name}</code>}>
                  {(props) => (
                    <Input
                      {...props}
                      {...register(`extensionStrings.${groupIndex}.${fieldIndex}` as const)}
                    />
                  )}
                </Field>
              );
            }
            return null;
          })}
        </fieldset>
      ))}
    </div>
  );
}

function ExtensionValue({ value }: { value: unknown }) {
  if (value === undefined) return <Nothing>{t("common.notGiven")}</Nothing>;
  return <code className="break-all text-xs">{JSON.stringify(value)}</code>;
}

function ExtensionMapValue({ value }: { value: unknown }) {
  if (value === undefined || (isJsonObject(value) && Object.keys(value).length === 0)) {
    return <Nothing>{t("common.notGiven")}</Nothing>;
  }
  if (!isJsonObject(value) || !Object.values(value).every((entry) => typeof entry === "string")) {
    return <code className="break-all text-xs">{JSON.stringify(value)}</code>;
  }

  return (
    <table className="w-full table-fixed text-left text-sm">
      <tbody className="divide-y divide-border">
        {Object.entries(value).map(([key, entry]) => (
          <tr key={key} className="align-top">
            <th scope="row" className="w-1/3 break-all py-1 pr-3 font-medium"><code>{key}</code></th>
            <td className="break-all py-1"><code className="text-xs">{String(entry)}</code></td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}

/** Extension-owned object members in the info view, each group headed by its server-advertised extension name. */
export function ExtensionDetailRows({
  groups,
  object,
}: {
  groups: readonly ExtensionObjectFieldGroup[];
  object: Record<string, unknown>;
}) {
  return groups.map((group) => (
    <DefinitionRow key={group.id} term={group.name}>
      <div className="flex flex-col gap-2">
        {group.fields.map((field) => (
          field.kind === "string-map" ? (
            <ExtensionMapValue key={field.name} value={object[field.name]} />
          ) : (
            <dl key={field.name} className="grid grid-cols-[minmax(0,1fr)_minmax(0,2fr)] gap-x-4">
              <dt><code>{field.name}</code></dt>
              <dd><ExtensionValue value={object[field.name]} /></dd>
            </dl>
          )
        ))}
      </div>
    </DefinitionRow>
  ));
}

export function ExtensionFieldsStatus({ status, note }: { status: "ready" | "loading" | "failed"; note: string | undefined }) {
  if (status === "loading") {
    return (
      <Callout tone="info" title={t("shared.extensionFields.readingTitle")}>
        {t("shared.extensionFields.readingDescription")}
      </Callout>
    );
  }
  if (status === "failed") {
    return (
      <Callout tone="warning" title={t("shared.extensionFields.unavailableTitle")}>
        {t("shared.extensionFields.unavailableDescription", { reason: note ?? t("common.notGiven") })}
      </Callout>
    );
  }
  return null;
}
