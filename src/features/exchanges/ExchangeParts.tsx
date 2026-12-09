import { useState } from "react";
import { StructuredText } from "@/components/protocol/StructuredText";
import { Callout } from "@/components/ui/callout";
import { t } from "@/i18n";
import { REDACTED } from "@/rpp/client/redaction";

const SHORT_VALUE = 120;

/** A long value (such as the server's debug log) shows its start; activating it shows all of it, and again shortens it. */
function HeaderValue({ name, value }: { name: string; value: string }) {
  const [open, setOpen] = useState(false);
  if (value.length <= SHORT_VALUE) return <>{value}</>;
  return (
    <button
      type="button"
      aria-expanded={open}
      aria-label={t(open ? "exchanges.detail.collapseValue" : "exchanges.detail.expandValue", { name })}
      title={t(open ? "exchanges.detail.collapseValue" : "exchanges.detail.expandValue", { name })}
      onClick={() => setOpen(!open)}
      className="w-full cursor-pointer text-left font-mono break-all hover:underline"
    >
      {open ? value : `${value.slice(0, SHORT_VALUE)}…`}
    </button>
  );
}

export function HeadersTable({ label, headers }: { label: string; headers: Record<string, string> }) {
  const entries = Object.entries(headers);
  if (entries.length === 0) return <p className="text-sm text-muted-foreground">{t("exchanges.detail.noHeaders")}</p>;
  return (
    <table className="w-full table-fixed border-y border-border text-sm">
      <caption className="sr-only">{label}</caption>
      <thead className="sr-only">
        <tr>
          <th scope="col">{t("exchanges.detail.name")}</th>
          <th scope="col">{t("exchanges.detail.value")}</th>
        </tr>
      </thead>
      <tbody className="divide-y divide-border">
        {entries.map(([name, value]) => (
          <tr key={name} className="align-top">
            <th scope="row" className="w-2/5 py-1.5 pr-4 text-left font-mono text-xs font-medium break-all">
              {name}
            </th>
            <td className="py-1.5 font-mono text-xs break-all">
              {value === REDACTED ? <span className="italic text-muted-foreground">{value}</span> : <HeaderValue name={name} value={value} />}
            </td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}

export function Body({ label, text, truncated = false, emptyText }: { label: string; text: string | undefined; truncated?: boolean; emptyText: string }) {
  if (text === undefined) return <p className="text-sm text-muted-foreground">{emptyText}</p>;
  return (
    <div className="flex flex-col gap-2">
      {truncated && (
        <Callout tone="warning" title={t("exchanges.detail.bodyTruncated")}>
          {t("exchanges.detail.bodyTruncatedDescription")}
        </Callout>
      )}
      <StructuredText text={text} label={label} />
    </div>
  );
}
