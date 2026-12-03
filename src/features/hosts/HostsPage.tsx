import { useState, type ReactNode } from "react";
import { useDraftState } from "../shared/drafts";
import { PROCESS_TAB_PREFIX, WorkflowTabsWithProcesses } from "../dynamic/FurtherProcesses";
import { useFurtherProcesses } from "../dynamic/dynamicHooks";
import { RESOURCES } from "@/rpp/operations/definitions";
import { useSearchParams } from "react-router-dom";
import { objectSupport } from "@/application/capability";
import { useConnection } from "@/app/connection-context";
import { useDiscoveryState } from "@/app/discovery-context";
import { PageHeader } from "@/components/common/layout";
import { NotConnected } from "@/components/common/NotConnected";
import { Callout } from "@/components/ui/callout";
import { t } from "@/i18n";
import { ChangePanel } from "./ChangePanel";
import { CheckPanel } from "./CheckPanel";
import { CreatePanel, type CreateClone } from "./CreatePanel";
import { DeletePanel } from "./DeletePanel";
import { InfoPanel } from "./InfoPanel";

const WORKFLOW_IDS = ["info", "check", "create", "change", "delete"] as const;

/** The processes (Direct Access elements of `processes`) this screen has workflows of its own for. */
const HANDLED_PROCESSES: string[] = [];
type WorkflowId = (typeof WORKFLOW_IDS)[number];

/** The tab a link names: a workflow of the screen, or one of the further processes. */
const tabOf = (tab: string | null) => (WORKFLOW_IDS as readonly string[]).includes(tab ?? "") || tab?.startsWith(PROCESS_TAB_PREFIX) ? (tab ?? undefined) : undefined;

export function HostsPage() {
  const discovery = useDiscoveryState();
  const { session } = useConnection();
  const support = objectSupport(discovery, "host");
  const [params] = useSearchParams();
  // Kept for the connection, so that the screen is as it was left; a link that names a tab or a name wins.
  const [workflow, setWorkflow] = useDraftState<string>("hosts/workflow", "info", tabOf(params.get("tab")));
  const [name, setName] = useDraftState("hosts/name", "", params.get("name") ?? undefined);
  // The name to create is its own: it is never taken from what the other screens work on.
  const [createName, setCreateName] = useDraftState("hosts/create.name", "");
  const [clone, setClone] = useDraftState<CreateClone | undefined>("hosts/clone", undefined);
  const [lookUpAtOnce] = useState(() => params.get("run") === "1");
  const further = useFurtherProcesses(RESOURCES.host, HANDLED_PROCESSES);

  const workflows: { id: WorkflowId; label: string }[] = [
    { id: "info", label: t("hosts.tabs.info") },
    { id: "check", label: t("hosts.tabs.check") },
    { id: "create", label: t("hosts.tabs.create") },
    { id: "change", label: t("hosts.tabs.change") },
    { id: "delete", label: t("hosts.tabs.delete") },
  ];
  const descriptions: Record<WorkflowId, string> = {
    info: t("hosts.tabs.infoDescription"),
    check: t("hosts.tabs.checkDescription"),
    create: t("hosts.tabs.createDescription"),
    change: t("hosts.tabs.changeDescription"),
    delete: t("hosts.tabs.deleteDescription"),
  };
  const header = <PageHeader title={t("hosts.page.title")} description={t("hosts.page.description")} />;

  if (discovery.status === "not-started") {
    return (
      <>
        {header}
        <NotConnected />
      </>
    );
  }
  if (discovery.status === "loading") {
    return (
      <>
        {header}
        <Callout tone="info" title={t("hosts.page.readingCapabilities")} />
      </>
    );
  }
  if (support !== "offered" || !session) {
    return (
      <>
        {header}
        <Callout tone="warning" title={discovery.status === "failed" ? t("hosts.page.capabilitiesFailed") : support !== "offered" ? t("hosts.page.notOffered") : t("hosts.page.noConnection")}>
          {discovery.status === "failed"
            ? discovery.error.message
            : support !== "offered"
              ? t("hosts.page.notOfferedDescription")
              : t("hosts.page.connectionRequired")}
        </Callout>
      </>
    );
  }

  const panelProps = { name, onNameChange: setName };
  const panels: Record<WorkflowId, ReactNode> = {
    info: (
      <InfoPanel
        {...panelProps}
        startNow={lookUpAtOnce}
        onClone={(host, values) => {
          setClone({ serial: (clone?.serial ?? 0) + 1, from: host.hostName, values });
          setCreateName("");
          setWorkflow("create");
        }}
      />
    ),
    check: <CheckPanel {...panelProps} onCreate={() => {
      setCreateName(name);
      setWorkflow("create");
    }} />,
    create: <CreatePanel name={createName} onNameChange={setCreateName} clone={clone} onClearClone={() => setClone(undefined)} />,
    change: <ChangePanel {...panelProps} />,
    delete: <DeletePanel {...panelProps} />,
  };

  return (
    <>
      {header}
      <WorkflowTabsWithProcesses label={t("hosts.tabs.label")} workflows={workflows} descriptions={descriptions} panels={panels} selected={workflow} onSelect={setWorkflow} further={further} id={name} onIdChange={setName} />
    </>
  );
}
