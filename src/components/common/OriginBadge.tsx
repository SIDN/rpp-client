import { Puzzle } from "lucide-react";
import { cn } from "@/lib/utils";
import { t } from "@/i18n";

/**
 * Marks what an extension contributes, with the schema definition it comes from (such as
 * `ext.verification.contact.read`). `member`: a member the extension adds to an object; otherwise something the
 * extension defines as a whole, such as a process or a message type. `compact` shows only the icon, with the full text
 * as its tooltip and for screen readers, where a badge does not fit (a tab, a table cell).
 */
export function OriginBadge({ origin, compact = false, member = true, className }: { origin: unknown; compact?: boolean; member?: boolean; className?: string }) {
  if (typeof origin !== "string") return null;
  const title = member ? t("dynamic.form.originTitle", { definition: origin }) : t("dynamic.form.originDefined", { definition: origin });
  if (compact) {
    return (
      <span title={title} className={cn("inline-flex shrink-0 items-center rounded-sm bg-info-soft p-0.5 align-middle text-info-ink", className)}>
        <Puzzle aria-hidden className="size-3" />
        <span className="sr-only">{title}</span>
      </span>
    );
  }
  return (
    <span
      className={cn("inline-flex max-w-full items-start gap-1 rounded-sm bg-info-soft px-1.5 py-0.5 text-xs font-normal text-info-ink", className)}
      title={title}
    >
      <Puzzle aria-hidden className="mt-px size-3 shrink-0" />
      <span className="sr-only">{t("dynamic.form.originPrefix")}</span>
      <code className="min-w-0 break-all">{origin}</code>
    </span>
  );
}
