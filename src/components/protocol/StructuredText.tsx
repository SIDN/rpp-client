import { useMemo, useState, type ReactNode } from "react";
import { t } from "@/i18n";
import { formatStructured, tokensText, type TokenKind } from "@/lib/structuredText";
import { cn } from "@/lib/utils";

export type StructuredView = "formatted" | "received";

const TOKEN_CLASS: Record<TokenKind, string | undefined> = {
  plain: undefined,
  punct: "text-muted-foreground",
  tag: "text-info-ink",
  attr: "text-warning-ink",
  value: "text-success-ink",
  decl: "text-muted-foreground italic",
  comment: "text-muted-foreground italic",
  key: "text-info-ink",
  string: "text-success-ink",
  number: "text-primary",
  literal: "text-primary",
  redacted: "text-muted-foreground italic",
  timestamp: "text-muted-foreground",
  logger: "text-muted-foreground",
  "level-debug": "font-semibold text-muted-foreground",
  "level-info": "font-semibold text-info-ink",
  "level-warning": "font-semibold text-warning-ink",
  "level-error": "font-semibold text-danger-ink",
};

/**
 * Text from the server or the diagnostics, with the XML and JSON in it laid out and coloured (`lib/structuredText.ts`),
 * or as received. The switch is shown only when the two differ. `actions` gets the text being shown, for copying.
 */
export function StructuredText({
  text,
  label,
  actions,
  className,
}: {
  text: string;
  label: string;
  actions?: (shown: string) => ReactNode;
  className?: string;
}) {
  const [view, setView] = useState<StructuredView>("formatted");
  const formatted = useMemo(() => formatStructured(text), [text]);
  const formattedText = useMemo(() => tokensText(formatted.tokens), [formatted]);
  const differs = formatted.tokens.some((token) => token.kind !== "plain") || formattedText !== text;
  const showFormatted = view === "formatted" && differs;
  const shown = showFormatted ? formattedText : text;

  const option = (value: StructuredView, name: string) => (
    <button
      type="button"
      aria-pressed={view === value}
      onClick={() => setView(value)}
      className={cn(
        "h-7 px-2.5 text-xs font-medium transition-colors focus-visible:outline-accent",
        view === value ? "bg-muted text-foreground" : "text-muted-foreground hover:text-foreground",
      )}
    >
      {name}
    </button>
  );

  return (
    <div className="flex flex-col gap-2">
      {(differs || actions) && (
        <div className="flex flex-wrap items-center gap-2">
          {differs && (
            <div role="group" aria-label={t("structuredText.view", { label })} className="inline-flex divide-x divide-border overflow-hidden rounded-md border border-border">
              {option("formatted", t("structuredText.formatted"))}
              {option("received", t("structuredText.received"))}
            </div>
          )}
          {actions?.(shown)}
        </div>
      )}
      <pre
        tabIndex={0}
        aria-label={showFormatted && formatted.structured ? t("structuredText.formattedLabel", { label }) : label}
        className={cn("max-h-[28rem] overflow-auto rounded-md border border-border bg-muted/50 p-3 font-mono text-xs", className)}
      >
        {showFormatted
          ? formatted.tokens.map((token, index) => {
              const tokenClass = TOKEN_CLASS[token.kind];
              return tokenClass ? (
                <span key={index} className={tokenClass}>
                  {token.text}
                </span>
              ) : (
                token.text
              );
            })
          : text}
      </pre>
    </div>
  );
}
