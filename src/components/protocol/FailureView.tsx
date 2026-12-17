import type { ReactNode } from "react";
import { Callout } from "@/components/ui/callout";
import { ExchangeLinks } from "@/components/protocol/ExchangeLinks";
import { ProblemResultCode, ProblemResultCodes } from "@/components/protocol/protocol-badges";
import type { RppFailure } from "@/rpp/errors/RppError";
import { t } from "@/i18n";

function titleFor(failure: RppFailure): string {
  if (failure.kind === "transport" && failure.transportKind === "invalid-request") return t("protocol.failure.notSent");
  switch (failure.kind) {
    case "transport": return t("protocol.failure.transport");
    case "authentication": return t("protocol.failure.authentication");
    case "authorization": return t("protocol.failure.authorization");
    case "rpp-protocol": return t("protocol.failure.protocol");
    case "http": return t("protocol.failure.http");
    case "content": return t("protocol.failure.content");
    case "schema-validation": return t("protocol.failure.schemaValidation");
    case "schema-document": return t("protocol.failure.schemaDocument");
    case "discovery": return t("protocol.failure.discovery");
    case "unknown": return t("protocol.failure.unknown");
  }
}

function hint(failure: RppFailure): string | undefined {
  switch (failure.kind) {
    case "transport":
      if (failure.transportKind === "network") {
        return t("protocol.failure.networkHint");
      }
      if (failure.transportKind === "timeout") return t("protocol.failure.timeoutHint");
      return undefined;
    case "authentication":
      return t("protocol.failure.authenticationHint");
    case "authorization":
      return t("protocol.failure.authorizationHint");
    default:
      return undefined;
  }
}

/** The exchange the failure itself names, when it has one. */
function failureExchangeId(failure: RppFailure): string | undefined {
  return "exchangeId" in failure ? failure.exchangeId : undefined;
}

function Reference({ failure, exchangeIds }: { failure: RppFailure; exchangeIds: readonly string[] }) {
  const resultCode = "resultCode" in failure ? failure.resultCode : undefined;
  const correlation = "correlation" in failure ? failure.correlation : undefined;
  const problem = "problem" in failure ? failure.problem : undefined;
  const listed = (failure.kind === "rpp-protocol" || failure.kind === "authentication" || failure.kind === "authorization") && (problem?.errors.length ?? 0) > 0;
  const hasResultCodes = !listed && Boolean(resultCode?.raw || problem?.errors.some((error) => error.result.raw));
  if (exchangeIds.length === 0 && !hasResultCodes && !correlation?.serverTransactionId) return null;
  return (
    <p className="mt-2 flex flex-wrap items-center gap-x-4 gap-y-1 text-xs">
      {!listed && <ProblemResultCodes resultCode={resultCode} problem={problem} />}
      {correlation?.serverTransactionId && (
        <span>
          RPP-Svtrid <code>{correlation.serverTransactionId}</code>
        </span>
      )}
      <ExchangeLinks ids={exchangeIds} />
    </p>
  );
}

function Details({ failure }: { failure: RppFailure }): ReactNode {
  if (failure.kind === "rpp-protocol" || failure.kind === "authentication" || failure.kind === "authorization") {
    const errors = failure.problem?.errors ?? [];
    if (errors.length === 0) return null;
    return (
      <ul className="mt-2 grid grid-cols-[max-content_1fr] gap-x-3 gap-y-2">
        {errors.map((error, index) => (
          <li key={index} className="col-span-2 grid grid-cols-subgrid items-baseline">
            <span className="justify-self-start">
                            <ProblemResultCode type={error.type} code={error.result.raw} />
            </span>
            <span>{error.reason || (error.nonStandard ? "" : error.result.description)}</span>
            {error.paths.length > 0 && (
              <span className="col-start-2 text-xs">
                {t("protocol.failure.at")} {error.paths.map((path) => <code key={path} className="mr-2">{path}</code>)}
              </span>
            )}
          </li>
        ))}
      </ul>
    );
  }
  if (failure.kind === "schema-validation") {
    return (
      <ul className="mt-2 flex flex-col gap-1">
        {failure.issues.slice(0, 8).map((issue, index) => (
          <li key={index}>
            <code>{issue.instancePath || "/"}</code> {issue.message}
          </li>
        ))}
        {failure.issues.length > 8 && <li>{t("protocol.failure.more", { count: failure.issues.length - 8 })}</li>}
      </ul>
    );
  }
  if ((failure.kind === "http" || failure.kind === "content") && failure.body.kind !== "empty") {
    return (
      <pre tabIndex={0} aria-label={t("protocol.failure.answerBody")} className="mt-2 max-h-48 overflow-auto rounded-sm bg-surface/60 p-2 font-mono text-xs">
        {failure.body.text.slice(0, 2000)}
      </pre>
    );
  }
  return null;
}

/**
 * What went wrong in words, with the result code, the problem's own reasons and links to the exchanges. `exchangeIds`
 * names every exchange of the action; without it, the one the failure names is linked.
 */
export function FailureView({ failure, exchangeIds }: { failure: RppFailure; exchangeIds?: readonly string[] }) {
  const id = failureExchangeId(failure);
  const ids = exchangeIds ?? (id === undefined ? [] : [id]);
  const advice = hint(failure);
  const title = titleFor(failure);
  return (
    <Callout tone="danger" title={title}>
      <p>{failure.message}</p>
      <Details failure={failure} />
      {advice && <p className="mt-2">{advice}</p>}
      <Reference failure={failure} exchangeIds={ids} />
    </Callout>
  );
}
