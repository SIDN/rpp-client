import type { ReactNode } from "react";
import { processLabelOf, processOriginOf } from "@/application/dynamic/dynamicObjects";
import { WorkflowTabs } from "@/components/common/WorkflowTabs";
import { t } from "@/i18n";
import { DynamicObjectContext, type DynamicObjectContextValue } from "./dynamicHooks";
import { ProcessPanel } from "./ProcessPanel";

/** The tab of a process, such as `process.releaseProcess`. */
export const PROCESS_TAB_PREFIX = "process.";

/**
 * The tabs of a screen made for an object type, followed by one tab for each process of the Preset Schema the screen
 * has no workflow for (see `useFurtherProcesses`), like its own Transfer or Restore tabs. A selected tab that is not
 * there (any more) falls back to the first.
 */
export function WorkflowTabsWithProcesses({
  label,
  workflows,
  descriptions,
  panels,
  selected,
  onSelect,
  further,
  id,
  onIdChange,
}: {
  label: string;
  workflows: readonly { id: string; label: string; origin?: string }[];
  descriptions: Readonly<Record<string, string>>;
  panels: Readonly<Record<string, ReactNode>>;
  selected: string;
  onSelect(id: string): void;
  further: DynamicObjectContextValue | undefined;
  id: string;
  onIdChange(id: string): void;
}) {
  const processes = further?.workflows.model.processes ?? [];
  const tabs = [...workflows, ...processes.map((process) => ({ id: `${PROCESS_TAB_PREFIX}${process.element}`, label: processLabelOf(process.element), origin: processOriginOf(process) }))];
  const allDescriptions: Record<string, string> = { ...descriptions };
  const allPanels: Record<string, ReactNode> = { ...panels };
  for (const process of processes) {
    const tab = `${PROCESS_TAB_PREFIX}${process.element}`;
    allDescriptions[tab] = t("dynamic.tabs.processDescription", { process: process.element });
    allPanels[tab] = further && (
      <DynamicObjectContext.Provider value={further}>
        <ProcessPanel element={process.element} id={id} onIdChange={onIdChange} />
      </DynamicObjectContext.Provider>
    );
  }
  const current = tabs.some((tab) => tab.id === selected) ? selected : (tabs[0]?.id ?? selected);
  return <WorkflowTabs label={label} workflows={tabs} descriptions={allDescriptions} panels={allPanels} selected={current} onSelect={onSelect} />;
}
