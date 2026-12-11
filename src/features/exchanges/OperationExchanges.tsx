import { useState, useSyncExternalStore, type ReactNode } from "react";
import { Link } from "react-router-dom";
import { useConnection } from "@/app/connection-context";
import { exchangeHref } from "@/components/protocol/exchangeHref";
import { Badge } from "@/components/ui/badge";
import { Callout } from "@/components/ui/callout";
import { t } from "@/i18n";
import type { ExchangeLog, ExchangeRecord } from "@/rpp/client/diagnostics";
import { Body, HeadersTable } from "./ExchangeParts";
import { hasServerDebugLog, summarize } from "./exchangeView";
import { ServerDebugLogContent } from "./ServerDebugLog";

const NONE: readonly ExchangeRecord[] = [];
const noSubscription = () => () => {};

function useExchanges(log: ExchangeLog | undefined): readonly ExchangeRecord[] {
  return useSyncExternalStore(log ? log.subscribe : noSubscription, () => (log ? log.entries() : NONE));
}

/** One line naming the exchange, with a link to it on the Exchanges screen. */
function Caption({ record }: { record: ExchangeRecord }) {
  const summary = summarize(record);
  return (
    <p className="flex flex-wrap items-center gap-2 text-sm">
      <span className="font-mono font-medium">{summary.method}</span>
      <code className="min-w-0 break-all">{summary.target}</code>
      <Badge tone={summary.tone} dot>
        {summary.outcome}
      </Badge>
      <Link to={exchangeHref(record.id)} className="ml-auto underline underline-offset-2 hover:text-foreground">
        {t("shared.exchanges.open")}
      </Link>
    </p>
  );
}

function InlineExchange({ record }: { record: ExchangeRecord }) {
  const { request, outcome } = record;
  return (
    <div className="flex flex-col gap-3">
      <Caption record={record} />
      <p className="text-sm font-medium">{t("exchanges.detail.request")}</p>
      <HeadersTable label={t("exchanges.detail.requestHeaders")} headers={request.headers} />
      <Body label={t("exchanges.detail.requestBody")} text={request.body} emptyText={t("exchanges.detail.requestBodyEmpty")} />
      <p className="text-sm font-medium">{t("exchanges.detail.response")}</p>
      {outcome.kind === "error" ? (
        <Callout tone="danger" title={t("exchanges.detail.noResponse", { errorKind: outcome.errorKind })}>
          {outcome.message}
        </Callout>
      ) : (
        <>
          <HeadersTable label={t("exchanges.detail.responseHeaders")} headers={outcome.headers} />
          <Body label={t("exchanges.detail.responseBody")} text={outcome.body} truncated={outcome.bodyTruncated} emptyText={t("exchanges.detail.responseBodyEmpty")} />
        </>
      )}
    </div>
  );
}

/** Like "Show the JSON"; the content is only built once opened, as formatting bodies and logs takes work. */
function Disclosure({ summary, children }: { summary: string; children: () => ReactNode }) {
  const [open, setOpen] = useState(false);
  return (
    <details className="rounded-md border border-border" onToggle={(event) => setOpen(event.currentTarget.open)}>
      <summary className="cursor-pointer px-3 py-2 font-medium">{summary}</summary>
      {open && <div className="flex flex-col gap-6 border-t border-border p-3">{children()}</div>}
    </details>
  );
}

/**
 * The exchanges an action made, and the server's log of them, each behind a disclosure like "Show the JSON". Read from
 * the session's exchange log, so they are the same redacted records as on the Exchanges screen.
 */
export function OperationExchanges({ ids }: { ids: readonly string[] }) {
  const { session } = useConnection();
  const records = useExchanges(session?.exchanges);
  if (!session || ids.length === 0) return null;
  const found = ids.map((id) => records.find((record) => record.id === id)).filter((record): record is ExchangeRecord => record !== undefined);
  return <ExchangeRecords records={found} gone={ids.length - found.length} />;
}

/** Exchange records held elsewhere than the session's log, such as the copies kept with messages already acknowledged. */
export function ExchangeRecords({ records: found, gone = 0 }: { records: readonly ExchangeRecord[]; gone?: number }) {
  if (found.length === 0 && gone === 0) return null;
  const total = found.length + gone;
  const logged = found.filter(hasServerDebugLog);

  return (
    <div className="flex flex-col gap-3">
      <Disclosure summary={t(total === 1 ? "shared.exchanges.show.one" : "shared.exchanges.show.other", { count: total })}>
        {() => (
          <>
        {found.map((record) => (
          <InlineExchange key={record.id} record={record} />
        ))}
        {gone > 0 && <p className="text-sm text-muted-foreground">{t(gone === 1 ? "shared.exchanges.gone.one" : "shared.exchanges.gone.other", { count: gone })}</p>}
          </>
        )}
      </Disclosure>
      {logged.length > 0 && (
        <Disclosure summary={t("shared.exchanges.showServerLog")}>
          {() => logged.map((record) => (
            <div key={record.id} className="flex flex-col gap-3">
              <Caption record={record} />
              <ServerDebugLogContent record={record} />
            </div>
          ))}
        </Disclosure>
      )}
    </div>
  );
}
