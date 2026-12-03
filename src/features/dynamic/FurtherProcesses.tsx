import { DynamicObjectContext, type DynamicObjectContextValue } from "./dynamicHooks";
import { ProcessPanel } from "./ProcessPanel";

/** The generic process workflows (see `ProcessPanel`) for an object of a screen made for its type. */
export function FurtherProcessesPanel({ context, id, onIdChange }: { context: DynamicObjectContextValue; id: string; onIdChange(id: string): void }) {
  return (
    <DynamicObjectContext.Provider value={context}>
      <ProcessPanel id={id} onIdChange={onIdChange} />
    </DynamicObjectContext.Provider>
  );
}
