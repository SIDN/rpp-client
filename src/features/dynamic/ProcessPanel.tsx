import { useId, type ReactNode } from "react";
import { processLabelOf } from "@/application/dynamic/dynamicObjects";
import { Button } from "@/components/ui/button";
import { OriginBadge } from "@/components/common/OriginBadge";
import { Callout } from "@/components/ui/callout";
import { Field, Input } from "@/components/ui/field";
import { humanizeIdentifier } from "@/lib/humanize";
import type { DynamicProcessModel } from "@/rpp/dynamic/objectModel";
import { t } from "@/i18n";
import { ConfirmAction } from "../shared/ConfirmAction";
import { useDraftState } from "../shared/drafts";
import { OperationOutcome } from "../shared/OperationOutcome";
import { useOperation, type Operation } from "../shared/useOperation";
import { useDynamicObject } from "./dynamicHooks";
import { DefinitionForm, IdentifierField, type IdentifierProps } from "./DynamicPanels";
import { ObjectView } from "./ObjectView";
import { useSchemaForm } from "./useSchemaForm";

/** What the panel shows below its commands: the form of the command chosen, or nothing. */
type Mode = "none" | "start" | "delete" | "other" | `operation:${string}`;

/** A command's form below the commands, with the way to close it. */
function CommandSection({ title, onClose, children }: { title: string; onClose(): void; children: ReactNode }) {
  const id = useId();
  return (
    <section aria-labelledby={id} className="flex max-w-xl flex-col gap-4 rounded-md border border-border p-4">
      <div className="flex items-start justify-between gap-4">
        <h3 id={id} className="text-base">
          {title}
        </h3>
        <Button variant="ghost" size="sm" onClick={onClose}>
          {t("dynamic.process.close")}
        </Button>
      </div>
      {children}
    </section>
  );
}


/** The form to start a process; its outcome is shown by the panel, as the form closes once the process is started. */
function StartProcess({ id, process, command, onClose }: { id: string; process: DynamicProcessModel; command: Operation<Command, unknown>; onClose(): void }) {
  const { type, document, validator } = useDynamicObject();
  const key = `objects/${type}/process.${process.element}`;
  const definition = process.definitions.create;
  const form = useSchemaForm({ draftKey: `${key}.create`, document, definition: definition ?? "", validator, rootLabel: process.objectType });
  const owner = id.trim();
  const label = t("dynamic.process.start", { process: process.element });
  return (
    <CommandSection title={t("dynamic.process.startHeading", { process: processLabelOf(process.element) })} onClose={onClose}>
      {definition ? (
        <DefinitionForm
          form={form}
          definition={definition}
          idPrefix={`objects-${type}-${process.element}-create`}
          submitLabel={label}
          pending={command.pending || owner === ""}
          onSend={(body) => command.start({ command: "start", id: owner, body })}
        />
      ) : (
        <>
          <p className="text-sm text-muted-foreground">{t("dynamic.process.noData")}</p>
          <div>
            <Button disabled={command.pending || owner === ""} onClick={() => command.start({ command: "start", id: owner, body: undefined })}>
              {label}
            </Button>
          </div>
        </>
      )}
    </CommandSection>
  );
}

/** An extended operation (core Rule 5) on the latest process: a known one, or (`operation` undefined) one typed in. */
function ExtendedOperation({
  id,
  process,
  operation,
  command,
  onClose,
}: {
  id: string;
  process: DynamicProcessModel;
  operation: string | undefined;
  command: Operation<Command, unknown>;
  onClose(): void;
}) {
  const { type, workflows, document, validator } = useDynamicObject();
  const key = `objects/${type}/process.${process.element}`;
  const [typed, setTyped] = useDraftState(`${key}.extended.name`, "");
  const name = (operation ?? typed).trim();
  const definition = process.extendedOperations.find((candidate) => candidate.id === name)?.definition;
  const form = useSchemaForm({ draftKey: `${key}.extended.${name}`, document, definition: definition ?? "", validator, rootLabel: process.objectType });
  const owner = id.trim();
  const path = (
    <code>
      POST /{workflows.model.collection}/{owner || "…"}/processes/{process.segment}/latest/{name || "…"}
    </code>
  );
  return (
    <CommandSection title={operation ? humanizeIdentifier(operation) : t("dynamic.process.extendedTitle")} onClose={onClose}>
      {operation === undefined ? (
        <Field label={t("dynamic.process.operation")} hint={<>{t("dynamic.process.extendedHint")} {path}</>}>
          {(control) => (
            <Input {...control} value={typed} onChange={(event) => setTyped(event.target.value)} autoComplete="off" spellCheck={false} className="font-mono" />
          )}
        </Field>
      ) : (
        <p className="text-sm text-muted-foreground">{path}</p>
      )}
      {definition ? (
        <DefinitionForm
          key={definition}
          form={form}
          definition={definition}
          idPrefix={`objects-${type}-${process.element}-${name}`}
          submitLabel={t("dynamic.process.run", { operation: name })}
          pending={command.pending || owner === ""}
          onSend={(body) => command.start({ command: "extended", id: owner, operation: name, body })}
        />
      ) : (
        <div>
          <Button disabled={command.pending || owner === "" || name === ""} onClick={() => command.start({ command: "extended", id: owner, operation: name, body: undefined })}>
            {t("dynamic.process.run", { operation: name || "…" })}
          </Button>
        </div>
      )}
    </CommandSection>
  );
}

/** Every command of the panel; one operation runs them all, so only the latest result is on the screen. */
type Command =
  | { command: "start"; id: string; body: unknown }
  | { command: "read" | "list" | "delete"; id: string }
  | { command: "extended"; id: string; operation: string; body: unknown };

/**
 * One process of an object (core Rules 3 to 6), as the schema describes it. Every command is a button on one row; the
 * one that needs input (start, an extended operation, cancelling) opens its form below, which is sent with the button
 * under it and closes once that succeeded. One result is shown, that of the latest command. Which process a server
 * offers for this object type is not in the schema: the request is made, and the answer says.
 */
export function ProcessPanel({ id, onIdChange, element }: IdentifierProps & { element: string }) {
  const { type, workflows, document } = useDynamicObject();
  const process = workflows.model.processes.find((candidate) => candidate.element === element);
  const key = `objects/${type}/process.${element}`;
  const [mode, setMode] = useDraftState<Mode>(`${key}.mode`, "none");
  const command = useOperation(
    (variables: Command, signal) => {
      const operations = workflows.process(element);
      if (!operations) throw new Error(`No operations for ${element}`);
      switch (variables.command) {
        case "start":
          return operations.create(variables.id, variables.body, { signal });
        case "extended":
          return operations.extended(variables.id, "latest", variables.operation, variables.body, { signal });
        case "list":
          return operations.list(variables.id, { signal });
        case "delete":
          return operations.delete(variables.id, "latest", { signal });
        case "read":
          return operations.read(variables.id, "latest", { signal });
      }
    },
    (_result, variables) => {
      if (variables.command === "start" || variables.command === "extended") setMode("none");
    },
    { keep: `${key}.command` },
  );
  if (!process) return null;
  const owner = id.trim();
  const close = () => setMode("none");
  const toggle = (next: Mode) => setMode(mode === next ? "none" : next);
  const pending = command.pending;
  const last = command.variables;
  const success =
    last === undefined
      ? ""
      : last.command === "start"
        ? t("dynamic.process.started", { process: element, id: last.id })
        : last.command === "extended"
          ? t("dynamic.process.ran", { operation: last.operation })
          : t(`dynamic.process.${last.command}Done`, { process: element });
  const operation = mode.startsWith("operation:") ? mode.slice("operation:".length) : undefined;

  return (
    <div className="flex flex-col gap-6">
      <form onSubmit={(event) => event.preventDefault()} className="flex max-w-xl flex-col gap-5">
        <IdentifierField id={id} onIdChange={onIdChange} />
      </form>
      <Callout tone="info" title={t("dynamic.process.unconfirmedTitle")}>
        {t("dynamic.process.unconfirmed")}
      </Callout>

      <div role="group" aria-label={t("dynamic.process.commands", { process: element })} className="flex flex-wrap items-start gap-2">
        <Button aria-expanded={mode === "start"} onClick={() => toggle("start")}>
          {t("dynamic.process.startOpen")}
        </Button>
        <Button variant="secondary" disabled={pending || owner === ""} onClick={() => command.start({ command: "read", id: owner })}>
          {t("dynamic.process.read")}
        </Button>
        <Button variant="secondary" disabled={pending || owner === ""} onClick={() => command.start({ command: "list", id: owner })}>
          {t("dynamic.process.list")}
        </Button>
        {process.extendedOperations.map((candidate) => (
          <Button
            key={candidate.id}
            variant="secondary"
            aria-expanded={mode === `operation:${candidate.id}`}
            onClick={() => toggle(`operation:${candidate.id}`)}
          >
            {humanizeIdentifier(candidate.id)}
            <OriginBadge compact member={false} origin={candidate.definition.startsWith("ext.") ? candidate.definition : undefined} className="ml-1.5" />
          </Button>
        ))}
        <Button variant="secondary" aria-expanded={mode === "other"} onClick={() => toggle("other")}>
          {t("dynamic.process.otherOperation")}
        </Button>
        <Button variant="destructive" aria-expanded={mode === "delete"} disabled={pending || owner === ""} onClick={() => toggle("delete")}>
          {t("dynamic.process.delete")}
        </Button>
      </div>

      {mode === "start" && <StartProcess id={id} process={process} command={command} onClose={close} />}
      {operation !== undefined && <ExtendedOperation key={operation} id={id} process={process} operation={operation} command={command} onClose={close} />}
      {mode === "other" && <ExtendedOperation id={id} process={process} operation={undefined} command={command} onClose={close} />}
      {mode === "delete" && (
        <ConfirmAction
          startOpen
          destructive
          trigger={t("dynamic.process.delete")}
          title={t("dynamic.process.deleteTitle", { process: element, id: owner })}
          confirmLabel={t("dynamic.process.delete")}
          pending={pending}
          onConfirm={() => {
            close();
            command.start({ command: "delete", id: owner });
          }}
          onCancel={close}
        >
          <code>
            DELETE /{workflows.model.collection}/{owner}/processes/{process.segment}/latest
          </code>
        </ConfirmAction>
      )}

      <OperationOutcome operation={command} success={success}>
        {(data) => <ObjectView document={document} definition={last?.command === "read" || last?.command === "start" ? process.definitions.read : undefined} value={data} />}
      </OperationOutcome>
    </div>
  );
}
