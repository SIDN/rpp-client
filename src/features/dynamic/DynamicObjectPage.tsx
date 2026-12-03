import { useState, type ReactNode } from "react";
import { Link, useParams, useSearchParams } from "react-router-dom";
import { PageHeader } from "@/components/common/layout";
import { NotConnected } from "@/components/common/NotConnected";
import { WorkflowTabs } from "@/components/common/WorkflowTabs";
import { Badge } from "@/components/ui/badge";
import { Callout } from "@/components/ui/callout";
import { humanizeIdentifier } from "@/lib/humanize";
import { toFailure } from "@/rpp/errors/RppError";
import { t } from "@/i18n";
import { useDraftState } from "../shared/drafts";
import { DynamicObjectContext, useDynamicObjectState, type DynamicObjectContextValue } from "./dynamicHooks";
import { ChangePanel, CheckPanel, CreatePanel, DeletePanel, InfoPanel } from "./DynamicPanels";
import { ProcessPanel } from "./ProcessPanel";
import { PROCESS_TAB_PREFIX } from "./FurtherProcesses";
import { processLabelOf, processOriginOf } from "@/application/dynamic/dynamicObjects";

/** A workflow, or the tab of one process (`process.{element}`). */
type WorkflowId = string;
const WORKFLOW_IDS: readonly string[] = ["info", "check", "create", "change", "delete"];

function Workflows({ context }: { context: DynamicObjectContextValue }) {
  const { type, workflows, document } = context;
  const model = workflows.model;
  const [params] = useSearchParams();
  const [workflow, setWorkflow] = useDraftState<WorkflowId>(
    `objects/${type}/workflow`,
    "info",
    WORKFLOW_IDS.find((id) => id === params.get("tab")) ?? (params.get("tab")?.startsWith(PROCESS_TAB_PREFIX) ? (params.get("tab") ?? undefined) : undefined),
  );
  // A link names the object as the other screens' links do (`name`), and asks for it at once with `run=1`.
  const [id, setId] = useDraftState(`objects/${type}/id`, "", params.get("name") ?? params.get("id") ?? undefined);
  const [lookUpAtOnce] = useState(() => params.get("run") === "1");
  const identifier = { id, onIdChange: setId };

  const available: {
    id: WorkflowId;
    label: string;
    origin?: string;
    description: string;
    panel: ReactNode;
  }[] = [
    {
      id: "info",
      label: t("dynamic.tabs.info"),
      description: t("dynamic.tabs.infoDescription"),
      panel: <InfoPanel {...identifier} startNow={lookUpAtOnce} />,
    },
  ];
  if (model.availabilityType) {
    available.push({
      id: "check",
      label: t("dynamic.tabs.check"),
      description: t("dynamic.tabs.checkDescription"),
      panel: <CheckPanel {...identifier} onCreate={model.definitions.create ? () => setWorkflow("create") : undefined} />,
    });
  }
  if (model.definitions.create) {
    available.push({
      id: "create",
      label: t("dynamic.tabs.create"),
      description: t("dynamic.tabs.createDescription"),
      panel: <CreatePanel definition={model.definitions.create} />,
    });
  }
  if (model.definitions.update) {
    available.push({
      id: "change",
      label: t("dynamic.tabs.change"),
      description: t("dynamic.tabs.changeDescription"),
      panel: <ChangePanel {...identifier} definition={model.definitions.update} />,
    });
  }
  available.push({
    id: "delete",
    label: t("dynamic.tabs.delete"),
    description: t("dynamic.tabs.deleteDescription"),
    panel: <DeletePanel {...identifier} />,
  });
  // Each process has a tab of its own, as on the screens made for an object type.
  for (const process of model.processes) {
    available.push({
      id: `${PROCESS_TAB_PREFIX}${process.element}`,
      label: processLabelOf(process.element),
      origin: processOriginOf(process),
      description: t("dynamic.tabs.processDescription", { process: process.element }),
      panel: <ProcessPanel {...identifier} element={process.element} />,
    });
  }

  const selected = available.some((entry) => entry.id === workflow) ? workflow : "info";
  const descriptions = Object.fromEntries(available.map((entry) => [entry.id, entry.description])) as Record<WorkflowId, string>;
  const panels = Object.fromEntries(available.map((entry) => [entry.id, entry.panel])) as Record<WorkflowId, ReactNode>;

  return (
    <DynamicObjectContext.Provider value={context}>
      {document === undefined && (
        <Callout tone="warning" title={t("dynamic.page.noSchemaTitle")}>
          {t("dynamic.page.noSchema")}
        </Callout>
      )}
      <WorkflowTabs
        label={t("dynamic.tabs.label", { type })}
        workflows={available.map(({ id: key, label, origin }) => ({ id: key, label, origin }))}
        descriptions={descriptions}
        panels={panels}
        selected={selected}
        onSelect={setWorkflow}
      />
    </DynamicObjectContext.Provider>
  );
}

/**
 * The screen of an object type the server offers and this client has no screen for. Its workflows and forms are built
 * from the Preset Schema at run time (see `describeObjectType`), so a new object type, an extension's members or a new
 * process work without code for them.
 */
export function DynamicObjectPage() {
  const { type = "" } = useParams();
  const state = useDynamicObjectState(type);
  const header = (
    <PageHeader
      title={
        <span className="flex flex-wrap items-baseline gap-3">
          {humanizeIdentifier(type)}
          <code className="text-base font-normal text-muted-foreground">{type}</code>
        </span>
      }
      description={t("dynamic.page.description")}
      actions={<Badge tone="info">{t("dynamic.page.generated")}</Badge>}
    />
  );

  let body: ReactNode;
  switch (state.status) {
    case "not-connected":
      body = <NotConnected />;
      break;
    case "discovering":
      body = <Callout tone="info" title={t("dynamic.page.discovering")} />;
      break;
    case "discovery-failed":
      body = (
        <Callout tone="warning" title={t("dynamic.page.discoveryFailed")}>
          {state.message}
        </Callout>
      );
      break;
    case "not-generic":
      body = (
        <Callout tone="warning" title={state.listed ? t("dynamic.page.knownTitle") : t("dynamic.page.notOfferedTitle", { type })}>
          {state.listed ? t("dynamic.page.known") : t("dynamic.page.notOffered")}{" "}
          <Link to="/developer/capabilities" className="underline">
            {t("dynamic.page.capabilitiesLink")}
          </Link>
        </Callout>
      );
      break;
    case "schema-loading":
      body = <Callout tone="info" title={t("dynamic.page.loadingSchema")} />;
      break;
    case "ready":
      body = (
        <>
          {state.schemaFailure !== undefined && (
            <Callout tone="warning" title={t("dynamic.page.schemaFailed")}>
              {toFailure(state.schemaFailure).message}
            </Callout>
          )}
          <Workflows key={type} context={state.context} />
        </>
      );
      break;
  }
  return (
    <>
      {header}
      {body}
    </>
  );
}
