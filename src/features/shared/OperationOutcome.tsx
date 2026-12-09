import type { ReactNode } from "react";
import { ExchangeLinks } from "@/components/protocol/ExchangeLinks";
import { FailureView } from "@/components/protocol/FailureView";
import { ResultCodeChip } from "@/components/protocol/protocol-badges";
import { latestOf } from "./useOperation";
import { RequestProgress } from "@/components/protocol/RequestProgress";
import { Badge } from "@/components/ui/badge";
import { Callout } from "@/components/ui/callout";
import type { ResponseMeta } from "@/rpp/operations/types";
import type { Operation } from "./useOperation";
import { t } from "@/i18n";
import { OperationExchanges } from "@/features/exchanges/OperationExchanges";

function Meta({ meta, exchangeIds }: { meta: ResponseMeta; exchangeIds: readonly string[] }) {
  const invalid = meta.validation.response?.status === "invalid" ? meta.validation.response : undefined;
  const pending = meta.status === 202 || meta.resultCode?.raw === "01001";
  return (
    <div className="flex flex-col gap-3">
      <p className="flex flex-wrap items-center gap-x-4 gap-y-2 text-sm">
        {meta.resultCode && <ResultCodeChip code={meta.resultCode.raw} />}
        <Badge tone="neutral">HTTP {meta.status}</Badge>
        {meta.correlation.serverTransactionId && (
          <span>
            RPP-Svtrid <code>{meta.correlation.serverTransactionId}</code>
          </span>
        )}
        <ExchangeLinks ids={exchangeIds} />
        {meta.queueSize !== undefined && <span>{t("shared.outcome.queue", { count: meta.queueSize })}</span>}
      </p>
      {pending && (
        <Callout tone="warning" title={t("shared.outcome.notFinished")}>
          {t("shared.outcome.notFinishedHelp")}
        </Callout>
      )}
      {meta.processes.length > 0 && (
        <p className="text-sm">
          {t("shared.outcome.processesStarted")}{" "}
          {meta.processes.map((process) => (
            <code key={process.url} className="mr-2">
              {process.process}
              {process.processId ? ` ${process.processId}` : ""}
            </code>
          ))}
        </p>
      )}
      {meta.warnings.length > 0 && (
        <Callout tone="warning" title={t("shared.outcome.deviates")}>
          <ul className="list-disc pl-5">
            {meta.warnings.map((warning) => (
              <li key={warning}>{warning}</li>
            ))}
          </ul>
        </Callout>
      )}
      {invalid && (
        <Callout tone="warning" title={t("shared.outcome.schemaMismatch")}>
          <ul className="list-disc pl-5">
            {invalid.issues.slice(0, 6).map((issue, index) => (
              <li key={index}>
                <code>{issue.instancePath || "/"}</code> {issue.message}
              </li>
            ))}
          </ul>
        </Callout>
      )}
    </div>
  );
}

/**
 * Where an operation shows itself: the progress of its requests while it runs, then why it failed or what it
 * achieved with the registry's own result code and ids. `children` shows the data of a success.
 */
export function OperationOutcome<Variables, Data>({
  operation,
  success,
  children,
  among,
}: {
  operation: Operation<Variables, Data>;
  /** One sentence, in the tense of a thing that is done. */
  success: string;
  children?: (data: Data) => ReactNode;
  /**
   * The operations of the screen whose outcomes take the same place: only the one started last is shown, so that two
   * results are never on the screen at once.
   */
  among?: readonly { order: number | undefined }[];
}) {
  const { activity, pending, failure, cancelled, result } = operation;
  if (!pending && !activity && !failure && !cancelled && !result) return null;
  if (among && latestOf(...among)?.order !== operation.order) return null;
  // The exchange the answer names is always linked, also when the activity log no longer holds it.
  const named = result?.meta.exchangeId ?? (failure && "exchangeId" in failure ? failure.exchangeId : undefined);
  const exchangeIds = named === undefined || operation.exchangeIds.includes(named) ? operation.exchangeIds : [...operation.exchangeIds, named];

  return (
    <div className="flex flex-col gap-4">
      <RequestProgress activity={activity} pending={pending} onCancel={operation.cancel} />
      {cancelled && (
        <Callout tone="info" title={t("shared.outcome.stoppedWaiting")}>
          {t("shared.outcome.stoppedWaitingHelp")}
          {exchangeIds.length > 0 && (
            <p className="mt-2 text-xs">
              <ExchangeLinks ids={exchangeIds} />
            </p>
          )}
        </Callout>
      )}
      {failure && <FailureView failure={failure} exchangeIds={exchangeIds} />}
      {result && !pending && !failure && (
        <>
          <Callout tone="success" title={success} />
          <Meta meta={result.meta} exchangeIds={exchangeIds} />
          {result.data !== undefined && children?.(result.data)}
        </>
      )}
      {!pending && <OperationExchanges ids={exchangeIds} />}
    </div>
  );
}
