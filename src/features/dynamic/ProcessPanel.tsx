import { useId } from "react";
import { Button } from "@/components/ui/button";
import { Callout } from "@/components/ui/callout";
import { Field, Input, Select } from "@/components/ui/field";
import type { DynamicProcessModel } from "@/rpp/dynamic/objectModel";
import { t } from "@/i18n";
import { ConfirmAction } from "../shared/ConfirmAction";
import { useDraftState } from "../shared/drafts";
import { OperationOutcome } from "../shared/OperationOutcome";
import { useOperation } from "../shared/useOperation";
import { useDynamicObject } from "./dynamicHooks";
import { DefinitionForm, IdentifierField, type IdentifierProps } from "./DynamicPanels";
import { ObjectView } from "./ObjectView";
import { useSchemaForm } from "./useSchemaForm";

function StartProcess({ id, process }: { id: string; process: DynamicProcessModel }) {
  const { type, workflows, document, validator } = useDynamicObject();
  const key = `objects/${type}/process.${process.element}`;
  const definition = process.definitions.create;
  const form = useSchemaForm({
    draftKey: `${key}.create`,
    document,
    definition: definition ?? "",
    validator,
    rootLabel: process.objectType,
  });
  const start = useOperation(
    (variables: { id: string; body: unknown }, signal) => {
      const operations = workflows.process(process.element);
      if (!operations) throw new Error(`No operations for ${process.element}`);
      return operations.create(variables.id, variables.body, { signal });
    },
    undefined,
    { keep: `${key}.start` },
  );
  const owner = id.trim();
  return (
    <section aria-labelledby={`${key}-start`} className="flex flex-col gap-4">
      <h3 id={`${key}-start`}>{t("dynamic.process.startTitle")}</h3>
      {definition ? (
        <DefinitionForm
          form={form}
          definition={definition}
          idPrefix={`objects-${type}-${process.element}-create`}
          submitLabel={t("dynamic.process.start", { process: process.element })}
          pending={start.pending || owner === ""}
          onSend={(body) => start.start({ id: owner, body })}
        />
      ) : (
        <div>
          <Button disabled={start.pending || owner === ""} onClick={() => start.start({ id: owner, body: undefined })}>
            {t("dynamic.process.start", { process: process.element })}
          </Button>
        </div>
      )}
      <OperationOutcome
        operation={start}
        success={t("dynamic.process.started", {
          process: process.element,
          id: start.variables?.id ?? "",
        })}
      >
        {(data) => <ObjectView document={document} definition={process.definitions.read} value={data} />}
      </OperationOutcome>
    </section>
  );
}

type Action = "read" | "list" | "delete";

function ProcessActions({ id, process }: { id: string; process: DynamicProcessModel }) {
  const { type, workflows, document } = useDynamicObject();
  const key = `objects/${type}/process.${process.element}`;
  const action = useOperation(
    (variables: { id: string; action: Action }, signal) => {
      const operations = workflows.process(process.element);
      if (!operations) throw new Error(`No operations for ${process.element}`);
      if (variables.action === "list") return operations.list(variables.id, { signal });
      if (variables.action === "delete") return operations.delete(variables.id, "latest", { signal });
      return operations.read(variables.id, "latest", { signal });
    },
    undefined,
    { keep: `${key}.action` },
  );
  const owner = id.trim();
  const path = `/${workflows.model.collection}/${owner}/processes/${process.segment}`;
  const done: Record<Action, string> = {
    read: t("dynamic.process.readDone", { process: process.element }),
    list: t("dynamic.process.listDone", { process: process.element }),
    delete: t("dynamic.process.deleteDone", { process: process.element }),
  };
  return (
    <section aria-labelledby={`${key}-actions`} className="flex flex-col gap-4">
      <h3 id={`${key}-actions`}>{t("dynamic.process.actionsTitle")}</h3>
      <div className="flex flex-wrap items-start gap-2">
        <Button variant="secondary" disabled={action.pending || owner === ""} onClick={() => action.start({ id: owner, action: "read" })}>
          {t("dynamic.process.read")}
        </Button>
        <Button variant="secondary" disabled={action.pending || owner === ""} onClick={() => action.start({ id: owner, action: "list" })}>
          {t("dynamic.process.list")}
        </Button>
        <ConfirmAction
          destructive
          disabled={owner === ""}
          trigger={t("dynamic.process.delete")}
          title={t("dynamic.process.deleteTitle", {
            process: process.element,
            id: owner,
          })}
          confirmLabel={t("dynamic.process.delete")}
          pending={action.pending}
          onConfirm={() => action.start({ id: owner, action: "delete" })}
        >
          <code>DELETE {path}/latest</code>
        </ConfirmAction>
      </div>
      <OperationOutcome operation={action} success={action.variables ? done[action.variables.action] : ""}>
        {(data) => <ObjectView document={document} definition={action.variables?.action === "read" ? process.definitions.read : undefined} value={data} />}
      </OperationOutcome>
    </section>
  );
}

function ExtendedOperation({ id, process }: { id: string; process: DynamicProcessModel }) {
  const { type, workflows, document, validator } = useDynamicObject();
  const key = `objects/${type}/process.${process.element}`;
  const listId = useId();
  const [operation, setOperation] = useDraftState(`${key}.extended.name`, process.extendedOperations[0]?.id ?? "");
  const definition = process.extendedOperations.find((candidate) => candidate.id === operation.trim())?.definition;
  const form = useSchemaForm({
    draftKey: `${key}.extended.${operation.trim()}`,
    document,
    definition: definition ?? "",
    validator,
    rootLabel: process.objectType,
  });
  const run = useOperation(
    (variables: { id: string; operation: string; body: unknown }, signal) => {
      const operations = workflows.process(process.element);
      if (!operations) throw new Error(`No operations for ${process.element}`);
      return operations.extended(variables.id, "latest", variables.operation, variables.body, { signal });
    },
    undefined,
    { keep: `${key}.extended` },
  );
  const owner = id.trim();
  const name = operation.trim();
  return (
    <section aria-labelledby={`${key}-extended`} className="flex flex-col gap-4">
      <h3 id={`${key}-extended`}>{t("dynamic.process.extendedTitle")}</h3>
      <p className="max-w-[62ch] text-sm text-muted-foreground">{t("dynamic.process.extendedHint")}</p>
      <Field
        label={t("dynamic.process.operation")}
        hint={
          <code>
            POST /{workflows.model.collection}/{owner || "…"}/processes/
            {process.segment}/latest/{name || "…"}
          </code>
        }
        className="max-w-xl"
      >
        {(control) => (
          <>
            <Input
              {...control}
              list={listId}
              value={operation}
              onChange={(event) => setOperation(event.target.value)}
              autoComplete="off"
              spellCheck={false}
              className="font-mono"
            />
            <datalist id={listId}>
              {process.extendedOperations.map((candidate) => (
                <option key={candidate.id} value={candidate.id} />
              ))}
            </datalist>
          </>
        )}
      </Field>
      {definition ? (
        <DefinitionForm
          key={definition}
          form={form}
          definition={definition}
          idPrefix={`objects-${type}-${process.element}-${name}`}
          submitLabel={t("dynamic.process.run", { operation: name })}
          pending={run.pending || owner === ""}
          onSend={(body) => run.start({ id: owner, operation: name, body })}
        />
      ) : (
        <div>
          <Button disabled={run.pending || owner === "" || name === ""} onClick={() => run.start({ id: owner, operation: name, body: undefined })}>
            {t("dynamic.process.run", { operation: name || "…" })}
          </Button>
        </div>
      )}
      <OperationOutcome
        operation={run}
        success={t("dynamic.process.ran", {
          operation: run.variables?.operation ?? "",
        })}
      >
        {(data) => <ObjectView document={document} definition={undefined} value={data} />}
      </OperationOutcome>
    </section>
  );
}

/**
 * The processes of an object (core Rules 3 to 6), as the schema describes them. Which process a server offers for this
 * object type is not in the schema: the request is made, and the answer says.
 */
export function ProcessPanel({ id, onIdChange }: IdentifierProps) {
  const { type, workflows } = useDynamicObject();
  const processes = workflows.model.processes;
  const [element, setElement] = useDraftState(`objects/${type}/process.element`, processes[0]?.element ?? "");
  const process = processes.find((candidate) => candidate.element === element) ?? processes[0];
  if (!process) return null;
  return (
    <div className="flex flex-col gap-8">
      <form onSubmit={(event) => event.preventDefault()} className="flex max-w-xl flex-col gap-5">
        <IdentifierField id={id} onIdChange={onIdChange} />
        <Field label={t("dynamic.process.kind")} hint={t("dynamic.process.kindHint")}>
          {(control) => (
            <Select {...control} value={process.element} onChange={(event) => setElement(event.target.value)} className="font-mono">
              {processes.map((candidate) => (
                <option key={candidate.element} value={candidate.element}>
                  {candidate.element}
                </option>
              ))}
            </Select>
          )}
        </Field>
      </form>
      <Callout tone="info" title={t("dynamic.process.unconfirmedTitle")}>
        {t("dynamic.process.unconfirmed")}
      </Callout>
      <StartProcess key={`start-${process.element}`} id={id} process={process} />
      <ProcessActions key={`actions-${process.element}`} id={id} process={process} />
      <ExtendedOperation key={`extended-${process.element}`} id={id} process={process} />
    </div>
  );
}
