import { useEffect, useState } from "react";
import { Check, Copy } from "lucide-react";
import { Section } from "@/components/common/layout";
import { Button } from "@/components/ui/button";
import { StructuredText } from "@/components/protocol/StructuredText";
import { Callout } from "@/components/ui/callout";
import { t } from "@/i18n";
import type { ExchangeRecord } from "@/rpp/client/diagnostics";
import { askedFor, hasServerDebugLog, logValue } from "./exchangeView";
import { DEBUG_REQUEST_HEADER, decodeDebugLog, type DecodedDebugLog } from "@/rpp/client/serverDebugLog";

type DecodeState = { value: string; result: DecodedDebugLog } | undefined;

/** Decodes the header when it is shown; the recorded exchange keeps the encoded value. */
function useDecodedDebugLog(value: string | undefined): DecodedDebugLog | undefined {
  const [state, setState] = useState<DecodeState>();
  useEffect(() => {
    if (value === undefined) return;
    let current = true;
    void decodeDebugLog(value).then((result) => {
      if (current) setState({ value, result });
    });
    return () => {
      current = false;
    };
  }, [value]);
  return state !== undefined && state.value === value ? state.result : undefined;
}

/**
 * The server's log of this request (`RPP-Debug-Log`, a convention of the proxy server, not RPP). Shown when the request
 * asked for it or the response carries one.
 */
export function ServerDebugLog({ record }: { record: ExchangeRecord }) {
  if (!hasServerDebugLog(record)) return null;
  return (
    <Section id="server-debug-log" title={t("exchanges.serverDebug.title")} description={t("exchanges.serverDebug.description")}>
      <ServerDebugLogContent record={record} />
    </Section>
  );
}

/** The log of one exchange, without a heading of its own. */
export function ServerDebugLogContent({ record }: { record: ExchangeRecord }) {
  const asked = askedFor(record);
  const value = logValue(record);
  const decoded = useDecodedDebugLog(value);
  return (
    <div className="flex flex-col gap-3">
      {asked !== undefined && (
        <p className="text-sm text-muted-foreground">
          {t("exchanges.serverDebug.asked")} <code>{DEBUG_REQUEST_HEADER}: {asked}</code>
        </p>
      )}
      {record.outcome.kind === "error" ? (
        <p className="text-sm text-muted-foreground">{t("exchanges.serverDebug.noResponse")}</p>
      ) : value === undefined ? (
        <Callout tone="info" title={t("exchanges.serverDebug.absentTitle")}>
          {t("exchanges.serverDebug.absent")}
        </Callout>
      ) : decoded === undefined ? (
        <p className="text-sm text-muted-foreground" aria-live="polite">{t("exchanges.serverDebug.decoding")}</p>
      ) : decoded.kind === "invalid" ? (
        <Callout tone="danger" title={t("exchanges.serverDebug.invalidTitle")}>
          {decoded.reason}
        </Callout>
      ) : decoded.kind === "decoded" ? (
        <div className="flex flex-col gap-2">
          {decoded.truncated && (
            <Callout tone="warning" title={t("exchanges.serverDebug.truncatedTitle")}>
              {t("exchanges.serverDebug.truncated")}
            </Callout>
          )}
          {decoded.text === "" ? (
            <p className="text-sm text-muted-foreground">{t("exchanges.serverDebug.empty")}</p>
          ) : (
            <StructuredText key={record.id} text={decoded.text} label={t("exchanges.serverDebug.title")} actions={(shown) => <CopyLog text={shown} />} />
          )}
        </div>
      ) : null}
    </div>
  );
}

function CopyLog({ text }: { text: string }) {
  const [state, setState] = useState<"idle" | "copied" | "failed">("idle");
  useEffect(() => {
    if (state !== "copied") return;
    const timer = setTimeout(() => setState("idle"), 2000);
    return () => clearTimeout(timer);
  }, [state]);
  const copy = async () => {
    try {
      // Unavailable outside a secure context, and the browser may refuse permission.
      if (!navigator.clipboard) throw new Error("Clipboard API unavailable");
      await navigator.clipboard.writeText(text);
      setState("copied");
    } catch {
      setState("failed");
    }
  };
  return (
    <div className="flex flex-wrap items-center gap-2">
      <Button variant="secondary" size="sm" onClick={() => void copy()}>
        {state === "copied" ? <Check aria-hidden /> : <Copy aria-hidden />}
        {t("exchanges.serverDebug.copy")}
      </Button>
      <span aria-live="polite" className={state === "failed" ? "text-sm text-destructive" : "text-sm text-muted-foreground"}>
        {state === "copied" ? t("exchanges.copy.copied") : state === "failed" ? t("exchanges.copy.failed") : ""}
      </span>
    </div>
  );
}
