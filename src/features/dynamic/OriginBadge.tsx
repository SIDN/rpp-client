import { Puzzle } from "lucide-react";
import { t } from "@/i18n";

/** Marks a member an extension adds to an object, with the definition it comes from (such as `ext.verification.contact.read`). */
export function OriginBadge({ origin }: { origin: unknown }) {
  if (typeof origin !== "string") return null;
  return (
    <span
      className="inline-flex items-center gap-1 rounded-sm bg-info-soft px-1.5 py-0.5 text-xs font-normal text-info-ink"
      title={t("dynamic.form.originTitle", { definition: origin })}
    >
      <Puzzle aria-hidden className="size-3" />
      <span className="sr-only">{t("dynamic.form.originPrefix")}</span>
      <code>{origin}</code>
    </span>
  );
}
