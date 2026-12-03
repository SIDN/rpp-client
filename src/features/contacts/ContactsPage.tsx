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
import { TransferPanel } from "./TransferPanel";

const WORKFLOW_IDS = ["info", "check", "create", "change", "transfer", "delete"] as const;

/** The processes (Direct Access elements of `processes`) this screen has workflows of its own for. */
const HANDLED_PROCESSES: string[] = ["transferProcess"];
type WorkflowId = (typeof WORKFLOW_IDS)[number];

/** The tab a link names: a workflow of the screen, or one of the further processes. */
const tabOf = (tab: string | null) => (WORKFLOW_IDS as readonly string[]).includes(tab ?? "") || tab?.startsWith(PROCESS_TAB_PREFIX) ? (tab ?? undefined) : undefined;

export function ContactsPage() {
  const discovery = useDiscoveryState();
  const { session } = useConnection();
  const support = objectSupport(discovery, "contact");
  const [params] = useSearchParams();
  // Kept for the connection, so that the screen is as it was left; a link that names a tab or an identifier wins.
  const [workflow, setWorkflow] = useDraftState<string>("contacts/workflow", "info", tabOf(params.get("tab")));
  const [id, setId] = useDraftState("contacts/id", "", params.get("name") ?? undefined);
  // The identifier to create is its own: it is never taken from what the other screens work on.
  const [createId, setCreateId] = useDraftState("contacts/create.id", "");
  const [clone, setClone] = useDraftState<CreateClone | undefined>("contacts/clone", undefined);
  const [lookUpAtOnce] = useState(() => params.get("run") === "1");
  const further = useFurtherProcesses(RESOURCES.contact, HANDLED_PROCESSES);

  const workflows: { id: WorkflowId; label: string }[] = [
    { id: "info", label: t("contacts.tabs.info") },
    { id: "check", label: t("contacts.tabs.check") },
    { id: "create", label: t("contacts.tabs.create") },
    { id: "change", label: t("contacts.tabs.change") },
    { id: "transfer", label: t("contacts.tabs.transfer") },
    { id: "delete", label: t("contacts.tabs.delete") },
  ];
  const descriptions: Record<WorkflowId, string> = {
    info: t("contacts.tabs.infoDescription"),
    check: t("contacts.tabs.checkDescription"),
    create: t("contacts.tabs.createDescription"),
    change: t("contacts.tabs.changeDescription"),
    transfer: t("contacts.tabs.transferDescription"),
    delete: t("contacts.tabs.deleteDescription"),
  };
  const header = <PageHeader title={t("contacts.page.title")} description={t("contacts.page.description")} />;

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
        <Callout tone="info" title={t("contacts.page.readingCapabilities")} />
      </>
    );
  }
  if (support !== "offered" || !session) {
    return (
      <>
        {header}
        <Callout tone="warning" title={discovery.status === "failed" ? t("contacts.page.capabilitiesFailed") : support !== "offered" ? t("contacts.page.notOffered") : t("contacts.page.noConnection")}>
          {discovery.status === "failed"
            ? discovery.error.message
            : support !== "offered"
              ? t("contacts.page.notOfferedDescription")
              : t("contacts.page.connectionRequired")}
        </Callout>
      </>
    );
  }

  const panelProps = { id, onIdChange: setId };
  const panels: Record<WorkflowId, ReactNode> = {
    info: (
      <InfoPanel
        {...panelProps}
        startNow={lookUpAtOnce}
        onClone={(contact, values) => {
          setClone({ serial: (clone?.serial ?? 0) + 1, from: contact.id, values });
          setCreateId("");
          setWorkflow("create");
        }}
      />
    ),
    check: <CheckPanel {...panelProps} onCreate={() => {
      setCreateId(id);
      setWorkflow("create");
    }} />,
    create: <CreatePanel id={createId} onIdChange={setCreateId} clone={clone} onClearClone={() => setClone(undefined)} />,
    change: <ChangePanel {...panelProps} />,
    transfer: <TransferPanel {...panelProps} />,
    delete: <DeletePanel {...panelProps} />,
  };

  return (
    <>
      {header}
      <WorkflowTabsWithProcesses label={t("contacts.tabs.label")} workflows={workflows} descriptions={descriptions} panels={panels} selected={workflow} onSelect={setWorkflow} further={further} id={id} onIdChange={setId} />
    </>
  );
}
