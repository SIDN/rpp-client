import { useEffect, useRef, useState } from "react";
import { Check, Copy } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Callout } from "@/components/ui/callout";
import { t } from "@/i18n";
import { cn } from "@/lib/utils";
import type { UpdatePlan } from "./useObjectUpdate";

/**
 * The configured update method and what it sends: the body, what the read showed that is not part of the update view,
 * and the members it leaves without a value. Goes inside the summary of a form.
 */
export function UpdatePreview({ plan }: { plan: UpdatePlan }) {
  const { full } = plan;
  return (
    <div className="flex flex-col gap-3">
      <p className="text-sm text-muted-foreground">
        {t("updates.mode.connectionSetting", { mode: t(plan.mode === "partial" ? "updates.mode.partial" : "updates.mode.full") })}
      </p>
      {plan.mode === "partial" && plan.operations.length > 0 && (
        <BodyDetails summary={t("updates.partial.showBody")} label={t("updates.partial.bodyLabel")} body={plan.operations} />
      )}
      {full?.status === "loading" && <p className="text-sm text-muted-foreground">{t("updates.full.loading")}</p>}
      {full?.status === "unavailable" && (
        <Callout tone="warning" title={t("updates.full.unavailable")}>
          {full.reason}
        </Callout>
      )}
      {full?.status === "ready" && plan.operations.length > 0 && (
        <div className="flex flex-col gap-2 text-sm">
          {full.includeElements.length > 0 && (
            <p className="text-muted-foreground">
              {t("updates.full.includeElements")} <code>?includeElements={full.includeElements.join("&includeElements=")}</code>
            </p>
          )}
          {full.cleared.length > 0 && (
            <Callout tone="warning" title={t("updates.full.clearedTitle")}>
              {t("updates.full.cleared")} {full.cleared.map((member, index) => (
                <span key={member}>
                  {index > 0 && ", "}
                  <code>{member}</code>
                </span>
              ))}
            </Callout>
          )}
          {full.dropped.length > 0 && (
            <p className="text-muted-foreground">
              {t("updates.full.dropped")} {full.dropped.map((pointer, index) => (
                <span key={pointer}>
                  {index > 0 && ", "}
                  <code>{pointer}</code>
                </span>
              ))}
            </p>
          )}
          <BodyDetails summary={t("updates.full.showBody")} label={t("updates.full.bodyLabel")} body={full.body} />
        </div>
      )}
    </div>
  );
}

const COPIED_FOR_MS = 2000;

function BodyDetails({ summary, label, body }: { summary: string; label: string; body: unknown }) {
  const text = JSON.stringify(redacted(body), null, 2);
  const [copy, setCopy] = useState<"idle" | "copied" | "failed">("idle");
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);
  useEffect(() => () => clearTimeout(timer.current), []);

  const copyText = async () => {
    clearTimeout(timer.current);
    try {
      // Unavailable outside a secure context, and the browser may refuse permission.
      if (!navigator.clipboard) throw new Error("Clipboard API unavailable");
      await navigator.clipboard.writeText(text);
      setCopy("copied");
      timer.current = setTimeout(() => setCopy("idle"), COPIED_FOR_MS);
    } catch {
      setCopy("failed");
    }
  };

  return (
    <details className="rounded-md border border-border text-sm">
      <summary className="cursor-pointer px-3 py-2 font-medium">{summary}</summary>
      <div className="flex items-start gap-2 border-t border-border">
        <pre tabIndex={0} aria-label={label} className="max-h-[28rem] min-w-0 flex-1 overflow-auto p-3 font-mono text-xs">
          {text}
        </pre>
        <div className="flex shrink-0 flex-col items-end gap-1 p-2">
          <Button type="button" variant="secondary" size="sm" onClick={() => void copyText()}>
            {copy === "copied" ? <Check aria-hidden /> : <Copy aria-hidden />}
            {t("updates.copy.button")}
          </Button>
          <p aria-live="polite" className={cn("max-w-48 text-right text-xs", copy === "failed" ? "text-destructive" : "text-muted-foreground")}>
            {copy === "copied" ? t("updates.copy.copied") : copy === "failed" ? t("updates.copy.failed") : ""}
          </p>
        </div>
      </div>
    </details>
  );
}

/**
 * The body as shown: a password in it is not displayed, whether it is the `authdata` of an object (a full update, or the
 * value of a patch operation) or the value of an operation on `…/authdata`.
 */
function redacted(value: unknown): unknown {
  if (Array.isArray(value)) return value.map(redacted);
  if (typeof value !== "object" || value === null) return value;
  const entries = Object.entries(value).map(([key, member]) => [key, key === "authdata" ? t("updates.full.hidden") : redacted(member)] as const);
  const result = Object.fromEntries(entries);
  if (typeof result.path === "string" && result.path.endsWith("/authdata") && "value" in result) result.value = t("updates.full.hidden");
  return result;
}
