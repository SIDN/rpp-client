import { parseResultCode } from "@/rpp/core/status/resultCodes";
import { describeStatus, type StatusType } from "@/rpp/core/status/statuses";
import { Badge } from "@/components/ui/badge";
import { t } from "@/i18n";
import { RPP_ERROR_TYPE } from "@/rpp/errors/problem";
import type { RppProblem } from "@/rpp/errors/problem";
import type { ParsedResultCode } from "@/rpp/core/status/resultCodes";

/** An RPP result code as received, with what core §18 says it means. The raw code is always shown. */
export function ResultCodeChip({ code, className }: { code: string; className?: string }) {
  const parsed = parseResultCode(code);
  const tone = !parsed.wellFormed ? "warning" : parsed.outcome === "success" ? "success" : "danger";
  return (
    <Badge tone={tone} dot className={className} title={parsed.description}>
      <code className="font-medium">{code === "" ? t("protocol.resultCode.none") : code}</code>
      <span className="sr-only">{parsed.description}</span>
    </Badge>
  );
}

export function ProblemErrorType({ type }: { type: string }) {
  const standard = type === RPP_ERROR_TYPE;
  return (
    <span className="inline-flex min-w-0 flex-wrap items-center gap-1">
      <Badge tone={standard ? "neutral" : "info"}>{t(standard ? "protocol.failure.standardError" : "protocol.failure.extensionError")}</Badge>
      <code className="break-all text-xs">{type || t("protocol.failure.unknownErrorType")}</code>
    </span>
  );
}

export function ProblemResultCode({ type, code }: { type: string; code: string }) {
  if (type === RPP_ERROR_TYPE) return <ResultCodeChip code={code} />;
  return (
    <Badge tone="info" dot>
      <code className="font-medium">{code === "" ? t("protocol.resultCode.none") : code}</code>
    </Badge>
  );
}

export function ProblemResultCodes({ resultCode, problem }: { resultCode: ParsedResultCode | undefined; problem: RppProblem | undefined }) {
  const codes: { type: string; code: string }[] = [];
  const add = (type: string, code: string) => {
    if (code && !codes.some((candidate) => candidate.type === type && candidate.code === code)) codes.push({ type, code });
  };
  if (resultCode) add(RPP_ERROR_TYPE, resultCode.raw);
  for (const error of problem?.errors ?? []) add(error.type, error.result.raw);
  if (codes.length === 0) return null;
  return (
    <span className="inline-flex flex-wrap items-center gap-x-4 gap-y-1">
      {codes.map(({ type, code }) => (
        <span key={JSON.stringify([type, code])} className="inline-flex flex-wrap items-center gap-1">
          <ProblemErrorType type={type} />
          <ProblemResultCode type={type} code={code} />
        </span>
      ))}
    </span>
  );
}

/** A status label as the server sent it. An unknown label is marked, never replaced by a known one. */
export function StatusLabel({ type, label, className }: { type: StatusType; label: string; className?: string }) {
  const status = describeStatus(type, label);
  return (
    <Badge tone={status.known ? "neutral" : "warning"} className={className} title={status.description}>
      <code className="font-medium">{status.label}</code>
      {!status.known && <span className="font-normal">{t("protocol.status.notDefined")}</span>}
    </Badge>
  );
}
