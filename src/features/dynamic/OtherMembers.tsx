import { useMemo, type ReactNode } from "react";
import { createFormValidator } from "@/application/dynamic/dynamicObjects";
import { memberPatch } from "@/application/dynamic/memberPatch";
import { RemoveUnknownButton, UnknownDataNotice } from "./FormDataTools";
import type { PatchOperation } from "@/rpp/operations/patch";
import { projectToDefinition } from "@/rpp/schemas/projection";
import { humanizeIdentifier } from "@/lib/humanize";
import { isJsonObject } from "@/rpp/core/types/json";
import { BUNDLED_EXTENSIONS } from "@/rpp/extensions/ExtensionRegistry";
import { completeMembers, formSchemaForMembers, inputMembers } from "@/rpp/schemas/formSchema";
import { t } from "@/i18n";
import { usePresetSchema } from "../shared/presetSchema";
import { originUiSchema } from "./uiSchema";
import { IssueSummary } from "./IssueSummary";
import { SchemaForm } from "./SchemaForm";
import { useSchemaForm } from "./useSchemaForm";

export interface OtherMembers {
  /** The fields, or nothing when the definition has no member the screen leaves out. */
  section: ReactNode;
  /** Records an attempt to send; the members to add to the request, or `ok: false` while one of them has a problem. */
  submit(): { ok: true; members: Record<string, unknown> | undefined } | { ok: false };
  /** With `current`: the patch operations that the fields come to, against the object as loaded. */
  operations: readonly PatchOperation[];
  /** Whether the fields hold anything but what they started with (empty, or the object as loaded). */
  dirty: boolean;
  /** Puts the fields back to what they started with; for the screen's Clear form. */
  reset(): void;
  /** For next to the screen's Clear form: removes what the schema in use does not declare, shown only while there is any. */
  removeUnknown: ReactNode;
}

/** The members of a base object that the bundled extension modules handle on their own screens' fields. */
const handledByModules = (type: string) => BUNDLED_EXTENSIONS.flatMap((module) => module.addedMembers[type] ?? []);

/** A short, stable name for a value, so that a draft is kept for one state of an object only. */
function fingerprint(value: unknown): string {
  const text = JSON.stringify(value) ?? "";
  let hash = 5381;
  for (let index = 0; index < text.length; index++) hash = (hash * 33) ^ text.charCodeAt(index);
  return (hash >>> 0).toString(36);
}

/** A line for one of the operations of `OtherMembers.operations`. */
export function describeMemberOperation(operation: PatchOperation): string {
  const member = operation.path.slice(1).replaceAll("~1", "/").replaceAll("~0", "~");
  return t(`dynamic.other.${operation.op}`, { member });
}

const NO_OPERATIONS: readonly PatchOperation[] = [];

/** The members of an object as the definition has them, those of `members` only. */
function loadedMembers(document: unknown, definition: string, current: object | undefined, members: readonly string[]): Record<string, unknown> | undefined {
  if (current === undefined || document === undefined) return undefined;
  let projected: unknown = current;
  try {
    projected = projectToDefinition(document, definition, current).value;
  } catch {
    // The definition is missing: the members are taken as they are.
  }
  const source = isJsonObject(projected) ? projected : {};
  return Object.fromEntries(members.filter((member) => Object.hasOwn(source, member)).map((member) => [member, source[member]]));
}

/**
 * The input members of a definition that a screen made for the object has no fields for, such as those an extension
 * the client does not implement adds (json §7), as a form generated from the Preset Schema. What is filled in is sent
 * with the request; members left empty are not sent. Without a schema there is nothing to offer.
 *
 * With `current`, the object being changed, the fields start from its members, and `operations` gives the patch
 * operations for what was changed in them.
 */
export function useOtherMembers(options: { draftKey: string; type: string; definition: string; handled: readonly string[]; current?: object }): OtherMembers {
  const { type, definition, handled, current } = options;
  const { query } = usePresetSchema();
  const document = query.data?.document;
  const members = useMemo(() => {
    if (document === undefined) return [];
    const known = new Set([...handled, ...handledByModules(type)]);
    return inputMembers(document, definition).filter((member) => !known.has(member));
  }, [document, definition, handled, type]);
  const validator = useMemo(() => (document === undefined ? undefined : createFormValidator(document, undefined)), [document]);
  const schema = useMemo(
    () =>
      document === undefined || members.length === 0
        ? undefined
        : formSchemaForMembers(document, definition, members, {
            label: humanizeIdentifier,
          }),
    [document, definition, members],
  );
  const uiSchema = useMemo(() => (document === undefined ? {} : originUiSchema(document, definition)), [document, definition]);
  const loaded = useMemo(() => loadedMembers(document, definition, current, members), [document, definition, current, members]);
  // A draft typed for another object, or another state of it, is not given back.
  const draftKey = loaded === undefined ? options.draftKey : `${options.draftKey}@${fingerprint(loaded)}`;
  const form = useSchemaForm({
    draftKey,
    document,
    definition,
    validator,
    rootLabel: type,
    members,
    initial: loaded,
  });
  const idPrefix = options.draftKey.replace(/[^A-Za-z0-9-]/g, "-");
  const written = form.written;
  const operations = useMemo(() => {
    if (loaded === undefined || members.length === 0) return NO_OPERATIONS;
    const after = isJsonObject(written) ? written : {};
    return memberPatch(completeMembers(document, definition, loaded), after, members);
  }, [loaded, members, written, document, definition]);

  const section = schema ? (
    <section aria-labelledby={`${idPrefix}-title`} className="flex flex-col gap-4 rounded-md border border-dashed border-input p-4">
      <div>
        <h3 id={`${idPrefix}-title`} className="text-base">
          {t("dynamic.other.title")}
        </h3>
        <p className="mt-1 text-sm text-muted-foreground">
          {t("dynamic.other.description")} <code>{definition}</code>
        </p>
      </div>
      <UnknownDataNotice form={form} />
      {form.attempted && <IssueSummary issues={form.issues} idPrefix={idPrefix} focusKey={form.attempt} />}
      <SchemaForm
        embedded
        schema={schema}
        uiSchema={uiSchema}
        idPrefix={idPrefix}
        value={form.value}
        onChange={form.setValue}
        issues={form.issues}
        showIssues={form.attempted}
        attempt={form.attempt}
        onSubmit={() => undefined}
      />
    </section>
  ) : null;

  const dirty = schema !== undefined && JSON.stringify(form.value ?? {}) !== JSON.stringify(loaded ?? {});

  return {
    section,
    operations,
    dirty,
    reset: () => form.reset(),
    removeUnknown: schema ? <RemoveUnknownButton form={form} /> : null,
    submit() {
      if (!schema) return { ok: true, members: undefined };
      const result = form.submit();
      if (!result.ok) return { ok: false };
      const value = isJsonObject(result.value) ? result.value : {};
      return {
        ok: true,
        members: Object.keys(value).length > 0 ? value : undefined,
      };
    },
  };
}

/**
 * The members a screen handles together with those the generic extension fields of the screen fill in
 * (`usePresetObjectExtensionFields`), so that the generated fields do not offer them a second time.
 */
export function useHandledMembers(handled: readonly string[], groups: readonly { fields: readonly { name: string }[] }[]): readonly string[] {
  return useMemo(() => [...handled, ...groups.flatMap((group) => group.fields.map((field) => field.name))], [handled, groups]);
}
