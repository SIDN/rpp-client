import { Plus, RotateCcw } from "lucide-react";
import { useWatch, type FieldValues } from "react-hook-form";
import { Button } from "@/components/ui/button";
import { sameValues, type DraftForm } from "./drafts";

/**
 * Puts the form back to `to`: empty for a new object, the object as loaded for a change. Disabled while it is so already.
 * `dirty` and `onReset` cover what lives outside the form (the identifier typed, the outcome shown).
 */
export function ResetButton<T extends FieldValues>({
  draft,
  to,
  dirty = false,
  onReset,
  children,
}: {
  draft: DraftForm<T>;
  to: T;
  dirty?: boolean;
  onReset?: () => void;
  children: string;
}) {
  // Watched only so that the button follows what is typed.
  useWatch({ control: draft.form.control });
  const unchanged = sameValues(draft.form.getValues(), to) && draft.source === undefined && !dirty;
  return (
    <Button
      variant="ghost"
      disabled={unchanged}
      onClick={() => {
        draft.resetTo(to);
        onReset?.();
      }}
    >
      <RotateCcw aria-hidden />
      {children}
    </Button>
  );
}

/** Offered under a form that created its object: starts over with an empty form and no outcome. */
export function AnotherButton({ onClick, children }: { onClick: () => void; children: string }) {
  return (
    <div>
      <Button variant="secondary" onClick={onClick}>
        <Plus aria-hidden />
        {children}
      </Button>
    </div>
  );
}
