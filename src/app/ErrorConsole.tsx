import { ChevronUp, Terminal, Trash2, X } from "lucide-react";
import { useId, useRef, useState, useSyncExternalStore, type KeyboardEvent } from "react";
import { ProblemErrorType, ProblemResultCode, ProblemResultCodes } from "@/components/protocol/protocol-badges";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { debugLog, type DebugEntry } from "@/lib/debugLog";
import { useSettings } from "./settings-context";
import { t } from "@/i18n";
import { formatBody, targetOf } from "@/features/exchanges/exchangeView";
import type { ErrorEntry, ErrorLog } from "@/rpp/errors/errorLog";
import { useConnection } from "./connection-context";

const NONE: readonly ErrorEntry[] = [];
const noSubscription = () => () => {};
const NO_DEBUG: readonly DebugEntry[] = [];

const timeOf = (iso: string) => {
  const date = new Date(iso);
  return Number.isNaN(date.getTime()) ? iso : date.toLocaleTimeString();
};

function Body({ label, text, truncated = false }: { label: string; text: string | undefined; truncated?: boolean }) {
  if (text === undefined) return null;
  const body = formatBody(text);
  return (
    <div className="flex flex-col gap-1">
      <p className="text-xs text-sidebar-muted">
        {label}
        {truncated && t("errors.console.cutOff")}
      </p>
      <pre tabIndex={0} aria-label={label} className="max-h-48 overflow-auto rounded-sm border border-sidebar-border bg-black/20 p-2 font-mono text-xs">
        {body.text}
      </pre>
    </div>
  );
}

function ErrorRow({ entry }: { entry: ErrorEntry }) {
  const { problem } = entry;
  return (
    <details className="group border-b border-sidebar-border">
      <summary className="grid cursor-pointer list-none grid-cols-[auto_minmax(0,1fr)] items-center gap-x-3 gap-y-1 px-4 py-2 hover:bg-sidebar-active sm:grid-cols-[6rem_6rem_minmax(0,1fr)_auto]">
        <span className="font-mono text-xs text-sidebar-muted">{timeOf(entry.at)}</span>
        <span>
          <Badge tone="danger" dot>
            {entry.status === undefined ? t("errors.console.noResponse") : entry.status}
          </Badge>
        </span>
        <span className="col-span-2 min-w-0 sm:col-span-1">
          <span className="block truncate">
            <code className="font-semibold">{entry.method}</code> <code className="text-sidebar-muted">{targetOf(entry.url)}</code>
          </span>
          <span className="block truncate text-sm">{entry.summary}</span>
        </span>
        <span className="hidden sm:block">
          <ProblemResultCodes resultCode={entry.resultCode} problem={entry.problem} />
        </span>
      </summary>

      <div className="flex flex-col gap-3 px-4 pt-1 pb-4 text-sm sm:pl-[calc(6rem+1.75rem)]">
        {problem?.detail && <p>{problem.detail}</p>}
        {problem && problem.errors.length > 0 && (
          <ul className="grid grid-cols-[max-content_1fr] gap-x-3 gap-y-1.5">
            {problem.errors.map((error, index) => (
              <li key={index} className="col-span-2 grid grid-cols-subgrid items-baseline">
                <span className="flex flex-wrap items-center gap-1 justify-self-start">
                  <ProblemErrorType type={error.type} />
                  <ProblemResultCode type={error.type} code={error.result.raw} />
                </span>
                <span className="flex flex-wrap items-baseline gap-x-2">
                  <span>{error.reason || (error.nonStandard ? "" : error.result.description)}</span>
                  {error.paths.map((path) => (
                    <code key={path} className="text-xs text-sidebar-muted">
                      {path}
                    </code>
                  ))}
                </span>
              </li>
            ))}
          </ul>
        )}
        <dl className="grid grid-cols-[max-content_minmax(0,1fr)] gap-x-4 gap-y-0.5 text-xs">
          <dt className="text-sidebar-muted">{t("errors.console.address")}</dt>
          <dd>
            <code className="break-all">{entry.url}</code>
          </dd>
          {entry.clientTransactionId && (
            <>
              <dt className="text-sidebar-muted">RPP-Cltrid</dt>
              <dd>
                <code>{entry.clientTransactionId}</code>
              </dd>
            </>
          )}
          {entry.serverTransactionId && (
            <>
              <dt className="text-sidebar-muted">RPP-Svtrid</dt>
              <dd>
                <code>{entry.serverTransactionId}</code>
              </dd>
            </>
          )}
          <dt className="text-sidebar-muted">{t("protocol.exchange.label")}</dt>
          <dd>
            <code>{entry.exchangeId}</code> {t("errors.console.exchangeAfter", { duration: Math.round(entry.durationMs) })}
          </dd>
        </dl>
        <Body label={t("errors.console.requestBody")} text={entry.requestBody} />
        <Body label={t("errors.console.responseBody")} text={entry.responseBody} truncated={entry.responseBodyTruncated} />
      </div>
    </details>
  );
}

function DebugRow({ entry }: { entry: DebugEntry }) {
  return (
    <details className="group border-b border-sidebar-border">
      <summary className="grid cursor-pointer list-none grid-cols-[auto_minmax(0,1fr)] items-center gap-x-3 gap-y-1 px-4 py-2 hover:bg-sidebar-active sm:grid-cols-[6rem_6rem_minmax(0,1fr)]">
        <span className="font-mono text-xs text-sidebar-muted">{timeOf(entry.at)}</span>
        <span>
          <Badge tone="neutral" className="bg-sidebar-active text-sidebar-foreground">
            {t("errors.console.debugBadge", { source: entry.source })}
          </Badge>
        </span>
        <span className="col-span-2 block min-w-0 truncate text-sm sm:col-span-1">{entry.summary}</span>
      </summary>
      {entry.details !== undefined && (
        <div className="px-4 pt-1 pb-4 sm:pl-[calc(6rem+1.75rem)]">
          <Body label={t("errors.console.details")} text={entry.details} />
        </div>
      )}
    </details>
  );
}

function Console({ log }: { log: ErrorLog | undefined }) {
  const entries = useSyncExternalStore(log ? log.subscribe : noSubscription, () => (log ? log.entries() : NONE));
  const { settings, update } = useSettings();
  const debugEntries = useSyncExternalStore(debugLog.subscribe, debugLog.entries);
  const [showErrors, setShowErrors] = useState(true);
  const debugOn = settings.debugMode;
  const shownDebug = debugOn ? debugEntries : NO_DEBUG;
  const shownErrors = showErrors ? entries : NONE;
  const rows = [
    ...shownErrors.map((entry) => ({ at: entry.at, key: `e${entry.seq}`, node: <ErrorRow entry={entry} /> })),
    ...shownDebug.map((entry) => ({ at: entry.at, key: `d${entry.seq}`, node: <DebugRow entry={entry} /> })),
  ].sort((a, b) => (a.at < b.at ? 1 : a.at > b.at ? -1 : a.key < b.key ? 1 : -1));
  const [open, setOpen] = useState(false);
  const [seen, setSeen] = useState(0);
  const toggle = useRef<HTMLButtonElement>(null);
  const panelId = useId();

  const lastSeq = entries.at(-1)?.seq ?? 0;
  const unread = open ? 0 : entries.filter((entry) => entry.seq > seen).length;
  const latest = entries.at(-1);
  const errorCount = t(entries.length === 1 ? "errors.console.aria.one" : "errors.console.aria.other", { count: entries.length });
  const entryCount = debugOn ? `${errorCount}, ${t("errors.console.aria.debug", { count: debugEntries.length })}` : errorCount;
  const unreadCount = unread > 0 ? t(unread === 1 ? "errors.console.unread.one" : "errors.console.unread.other", { count: unread }) : undefined;
  const badgeLabel = unread > 0 ? t(unread === 1 ? "errors.console.new.one" : "errors.console.new.other", { count: unread }) : entries.length;

  const flip = () => {
    setOpen(!open);
    setSeen(lastSeq);
  };
  const onKeyDown = (event: KeyboardEvent) => {
    if (event.key !== "Escape" || !open) return;
    setOpen(false);
    setSeen(lastSeq);
    toggle.current?.focus();
  };

  return (
    <>
      {/* The console is fixed over the page, so the page gets its height as room to scroll the last of a screen above it. */}
      <div
        aria-hidden
        data-console-spacer={open ? "open" : "closed"}
        className={cn("transition-[height] duration-300 ease-out lg:col-span-2", open ? "h-[calc(40dvh+2.25rem+1px)]" : "h-0")}
      />
      <section
        aria-label={t("errors.console.regionLabel")}
        onKeyDown={onKeyDown}
        className="fixed inset-x-0 bottom-0 z-20 border-t border-sidebar-border bg-sidebar text-sidebar-foreground shadow-[0_-8px_24px_-12px_rgb(0_0_0/0.5)] lg:left-[var(--sidebar-width,18rem)]"
      >
        <button
          ref={toggle}
          type="button"
          aria-expanded={open}
          aria-controls={panelId}
          aria-label={`${entryCount}${unreadCount ? `, ${unreadCount}` : ""}`}
          onClick={flip}
          className="flex h-9 w-full items-center gap-3 px-4 text-left text-sm hover:bg-sidebar-active"
        >
          <Terminal aria-hidden className="size-4 shrink-0" />
          <span className="font-medium">{t("errors.console.title")}</span>
          <Badge tone={unread > 0 ? "danger" : "neutral"} className={unread > 0 ? undefined : "bg-sidebar-active text-sidebar-foreground"}>
            {badgeLabel}
          </Badge>
          {!open && latest && <span className="min-w-0 flex-1 truncate text-sidebar-muted">{latest.summary}</span>}
          <ChevronUp aria-hidden className={cn("ml-auto size-4 shrink-0 transition-transform duration-300", open && "rotate-180")} />
        </button>

        <div id={panelId} inert={!open} className={cn("overflow-hidden transition-[height] duration-300 ease-out", open ? "h-[40dvh]" : "h-0")}>
          <div className="flex h-[40dvh] flex-col">
            <div className="flex items-center gap-2 border-y border-sidebar-border px-4 py-1.5">
              <h2 className="text-sm font-semibold">{t("errors.console.heading")}</h2>
              <fieldset className="ml-4 flex items-center gap-4 text-sm">
                <legend className="sr-only">{t("errors.console.filter")}</legend>
                <label className="flex items-center gap-1.5">
                  <input type="checkbox" checked={showErrors} onChange={(event) => setShowErrors(event.target.checked)} />
                  {t("errors.console.filterErrors")}
                </label>
                <label className="flex items-center gap-1.5">
                  <input type="checkbox" checked={debugOn} onChange={(event) => update({ debugMode: event.target.checked })} />
                  {t("errors.console.filterDebug")}
                </label>
              </fieldset>
              <div className="ml-auto flex gap-1">
                <Button
                  variant="ghost"
                  size="sm"
                  disabled={entries.length === 0 && debugEntries.length === 0}
                  onClick={() => {
                    log?.clear();
                    debugLog.clear();
                  }} className="text-sidebar-foreground hover:bg-sidebar-active">
                  <Trash2 aria-hidden />
                  {t("errors.console.clear")}
                </Button>
                <Button variant="ghost" size="sm" aria-label={t("errors.console.close")} onClick={flip} className="text-sidebar-foreground hover:bg-sidebar-active">
                  <X aria-hidden />
                </Button>
              </div>
            </div>
            <div className="min-h-0 flex-1 overflow-y-auto">
              {rows.length === 0 ? (
                <p className="px-4 py-6 text-sidebar-muted">{entries.length === 0 && !debugOn ? t("errors.console.empty") : t("errors.console.emptyFiltered")}</p>
              ) : (
                rows.map((row) => <div key={row.key}>{row.node}</div>)
              )}
            </div>
          </div>
        </div>
      </section>
    </>
  );
}

/** A console at the bottom of the screen that slides up to the history of the errors of this connection. */
export function ErrorConsole() {
  const { session } = useConnection();
  // A new connection starts a new history.
  return <Console key={session?.id ?? 0} log={session?.errors} />;
}
