import { RotateCcw } from "lucide-react";
import { useEffect, useMemo, useRef, type ReactNode } from "react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Callout } from "@/components/ui/callout";
import { Field, Input } from "@/components/ui/field";
import { humanizeIdentifier } from "@/lib/humanize";
import { formSchemaOf } from "@/rpp/schemas/formSchema";
import { projectToDefinition } from "@/rpp/schemas/projection";
import { t } from "@/i18n";
import { ConfirmAction } from "../shared/ConfirmAction";
import { useDraftState } from "../shared/drafts";
import { OperationOutcome } from "../shared/OperationOutcome";
import { SubmitButton } from "../shared/SubmitButton";
import { useOperation } from "../shared/useOperation";
import { useDynamicObject } from "./dynamicHooks";
import { EditableJson, RemoveUnknownButton, UnknownDataNotice } from "./FormDataTools";
import { ObjectView } from "./ObjectView";
import { SchemaForm } from "./SchemaForm";
import { originUiSchema } from "./uiSchema";
import { useSchemaForm, type SchemaFormState } from "./useSchemaForm";

export interface IdentifierProps {
  id: string;
  onIdChange(id: string): void;
}

/** The identifier of the object every workflow but Create starts with, named by the member that holds it. */
export function IdentifierField({ id, onIdChange }: IdentifierProps) {
  const { workflows } = useDynamicObject();
  const member = workflows.model.identifierMember;
  return (
    <Field
      label={t("dynamic.identifier.label")}
      hint={
        member ? (
          <>
            {t("dynamic.identifier.hintMember")} <code>{member}</code>. {t("dynamic.identifier.hintPath")} <code>/{workflows.model.collection}/…</code>
          </>
        ) : (
          <>
            {t("dynamic.identifier.hintPath")} <code>/{workflows.model.collection}/…</code>
          </>
        )
      }
    >
      {(control) => (
        <Input
          {...control}
          value={id}
          onChange={(event) => onIdChange(event.target.value)}
          autoComplete="off"
          autoCapitalize="none"
          spellCheck={false}
          className="font-mono"
        />
      )}
    </Field>
  );
}

/** The generated form of a definition, with its buttons and the request it makes. */
export function DefinitionForm({
  form,
  definition,
  idPrefix,
  submitLabel,
  pending,
  onSend,
  extraActions,
}: {
  form: SchemaFormState;
  definition: string;
  idPrefix: string;
  submitLabel: string;
  pending: boolean;
  onSend(value: unknown): void;
  extraActions?: ReactNode;
}) {
  const { document, validator } = useDynamicObject();
  const schema = useMemo(() => formSchemaOf(document, definition, { label: humanizeIdentifier }), [document, definition]);
  const uiSchema = useMemo(() => originUiSchema(document, definition), [document, definition]);
  return (
    <div className="flex flex-col gap-5">
      <p className="flex flex-wrap items-center gap-2 text-sm text-muted-foreground">
        {t("dynamic.form.generatedFrom")} <Badge tone="info">{definition}</Badge>
      </p>
      {validator?.problem && (
        <Callout tone="warning" title={t("dynamic.form.noCheckTitle")}>
          {validator.problem}
        </Callout>
      )}
      <SchemaForm
        schema={schema}
        uiSchema={uiSchema}
        idPrefix={idPrefix}
        value={form.value}
        onChange={form.setValue}
        issues={form.issues}
        showIssues={form.attempted}
        attempt={form.attempt}
        disabled={pending}
        onSubmit={() => {
          const result = form.submit();
          if (result.ok) onSend(result.value);
        }}
      >
        <UnknownDataNotice form={form} />
        <div className="flex flex-wrap gap-2">
          <SubmitButton pending={pending}>{submitLabel}</SubmitButton>
          {extraActions}
          <RemoveUnknownButton form={form} disabled={pending} />
        </div>
      </SchemaForm>
      <EditableJson form={form} label={t("dynamic.form.requestBody")} disabled={pending} />
    </div>
  );
}

/** `startNow` reads the object as soon as the panel is shown, as when a link leads here. */
export function InfoPanel({ id, onIdChange, startNow = false }: IdentifierProps & { startNow?: boolean }) {
  const { type, workflows, document } = useDynamicObject();
  const info = useOperation((variables: string, signal) => workflows.operations.read(variables.trim(), { signal }), undefined, {
    keep: `objects/${type}/info.read`,
  });
  const started = useRef(false);
  const { start } = info;
  useEffect(() => {
    if (!startNow || started.current || id.trim() === "") return;
    started.current = true;
    start(id);
  }, [startNow, id, start]);
  return (
    <div className="flex flex-col gap-6">
      <form
        onSubmit={(event) => {
          event.preventDefault();
          info.start(id);
        }}
        className="flex max-w-xl flex-col gap-5"
      >
        <IdentifierField id={id} onIdChange={onIdChange} />
        <div>
          <SubmitButton pending={info.pending} disabled={id.trim() === ""}>
            {t("dynamic.info.submit")}
          </SubmitButton>
        </div>
      </form>
      <OperationOutcome
        operation={info}
        success={t("dynamic.info.success", {
          type,
          id: info.variables?.trim() ?? "",
        })}
      >
        {(data) => <ObjectView document={document} definition={workflows.model.definitions.read} value={data} />}
      </OperationOutcome>
    </div>
  );
}

export function CheckPanel({ id, onIdChange, onCreate }: IdentifierProps & { onCreate?(): void }) {
  const { type, workflows } = useDynamicObject();
  const check = useOperation(
    async (variables: string, signal) => {
      const { available, details, meta } = await workflows.operations.availability(variables.trim(), { signal });
      return { data: { available, reason: details?.reason }, meta };
    },
    undefined,
    { keep: `objects/${type}/check.availability` },
  );
  return (
    <div className="flex flex-col gap-6">
      <form
        onSubmit={(event) => {
          event.preventDefault();
          check.start(id);
        }}
        className="flex max-w-xl flex-col gap-5"
      >
        <IdentifierField id={id} onIdChange={onIdChange} />
        <div>
          <SubmitButton pending={check.pending} disabled={id.trim() === ""}>
            {t("dynamic.check.submit")}
          </SubmitButton>
        </div>
      </form>
      <OperationOutcome operation={check} success={t("dynamic.check.success")}>
        {({ available, reason }) => (
          <div className="flex flex-col items-start gap-3">
            <p className="flex flex-wrap items-center gap-3 text-lg">
              <code>{check.variables?.trim()}</code>
              <Badge tone={available ? "success" : "danger"} dot>
                {available ? t("dynamic.check.available") : t("dynamic.check.notAvailable")}
              </Badge>
            </p>
            {reason && <p className="max-w-[62ch]">{reason}</p>}
            {available && onCreate && (
              <Button variant="secondary" onClick={onCreate}>
                {t("dynamic.check.create", { type })}
              </Button>
            )}
          </div>
        )}
      </OperationOutcome>
    </div>
  );
}

export function CreatePanel({ definition }: { definition: string }) {
  const { type, workflows, document, validator } = useDynamicObject();
  const form = useSchemaForm({
    draftKey: `objects/${type}/create`,
    document,
    definition,
    validator,
    rootLabel: type,
  });
  const create = useOperation((body: unknown, signal) => workflows.operations.create(body, { signal }), undefined, { keep: `objects/${type}/create.create` });
  return (
    <div className="flex flex-col gap-6">
      <DefinitionForm
        form={form}
        definition={definition}
        idPrefix={`objects-${type}-create`}
        submitLabel={t("dynamic.create.submit", { type })}
        pending={create.pending}
        onSend={(body) => create.start(body)}
        extraActions={
          <Button variant="ghost" onClick={() => form.reset({})}>
            <RotateCcw aria-hidden />
            {t("shared.form.clear")}
          </Button>
        }
      />
      <OperationOutcome operation={create} success={t("dynamic.create.success", { type })}>
        {(data) => <ObjectView document={document} definition={workflows.model.definitions.read} value={data} />}
      </OperationOutcome>
    </div>
  );
}

/**
 * A full update (PUT, core Rule 2): the object is read, projected onto the update view (read-only members and what the
 * update view does not hold are left out) and edited in the generated form; the form's value replaces the object.
 */
export function ChangePanel({ id, onIdChange, definition }: IdentifierProps & { definition: string }) {
  const { type, workflows, document, validator } = useDynamicObject();
  const form = useSchemaForm({
    draftKey: `objects/${type}/change`,
    document,
    definition,
    validator,
    rootLabel: type,
  });
  const [loadedId, setLoadedId] = useDraftState<string | undefined>(`objects/${type}/change.loaded`, undefined);
  const [dropped, setDropped] = useDraftState<string[]>(`objects/${type}/change.dropped`, []);
  const load = useOperation(
    (variables: string, signal) => workflows.operations.read(variables, { signal }),
    (result, variables) => {
      const projection = projectToDefinition(document, definition, result.data);
      form.reset(projection.value);
      setDropped(projection.dropped);
      setLoadedId(variables);
    },
    { keep: `objects/${type}/change.read` },
  );
  const replace = useOperation(
    (variables: { id: string; body: unknown }, signal) => workflows.operations.replace(variables.id, variables.body, { signal }),
    undefined,
    { keep: `objects/${type}/change.replace` },
  );

  return (
    <div className="flex flex-col gap-6">
      <form
        onSubmit={(event) => {
          event.preventDefault();
          load.start(id.trim());
        }}
        className="flex max-w-xl flex-col gap-5"
      >
        <IdentifierField id={id} onIdChange={onIdChange} />
        <div>
          <SubmitButton pending={load.pending} disabled={id.trim() === ""}>
            {t("dynamic.change.load")}
          </SubmitButton>
        </div>
      </form>
      <OperationOutcome among={[load, replace]} operation={load} success={t("dynamic.change.loaded", { type, id: load.variables ?? "" })} />
      {loadedId !== undefined && (
        <>
          <Callout tone="info" title={t("dynamic.change.editing", { type, id: loadedId })}>
            {t("dynamic.change.fullUpdate")}
            {dropped.length > 0 && (
              <span className="mt-1 block">
                {t("dynamic.change.dropped")}{" "}
                {dropped.map((pointer) => (
                  <code key={pointer} className="mr-2">
                    {pointer}
                  </code>
                ))}
              </span>
            )}
          </Callout>
          <DefinitionForm
            form={form}
            definition={definition}
            idPrefix={`objects-${type}-change`}
            submitLabel={t("dynamic.change.submit", { id: loadedId })}
            pending={replace.pending}
            onSend={(body) => replace.start({ id: loadedId, body })}
          />
          <OperationOutcome among={[load, replace]}
            operation={replace}
            success={t("dynamic.change.success", {
              type,
              id: replace.variables?.id ?? loadedId,
            })}
          >
            {(data) => <ObjectView document={document} definition={workflows.model.definitions.read} value={data} />}
          </OperationOutcome>
        </>
      )}
    </div>
  );
}

export function DeletePanel({ id, onIdChange }: IdentifierProps) {
  const { type, workflows } = useDynamicObject();
  const remove = useOperation((variables: string, signal) => workflows.operations.delete(variables, { signal }), undefined, {
    keep: `objects/${type}/delete.delete`,
  });
  const target = id.trim();
  return (
    <div className="flex flex-col gap-6">
      <div className="flex max-w-xl flex-col gap-5">
        <IdentifierField id={id} onIdChange={onIdChange} />
        <div>
          <ConfirmAction
            destructive
            disabled={target === ""}
            trigger={t("dynamic.delete.trigger", { type })}
            title={t("dynamic.delete.confirmTitle", { type, id: target })}
            confirmLabel={t("dynamic.delete.confirmLabel", { id: target })}
            expected={target}
            pending={remove.pending}
            onConfirm={() => target && remove.start(target)}
          >
            <>
              <code>
                DELETE /{workflows.model.collection}/{target}
              </code>
              . {t("dynamic.delete.irreversible")}
            </>
          </ConfirmAction>
        </div>
      </div>
      <OperationOutcome
        operation={remove}
        success={t("dynamic.delete.success", {
          type,
          id: remove.variables ?? "",
        })}
      />
    </div>
  );
}
