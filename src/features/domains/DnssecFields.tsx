import { useState } from "react";
import { t } from "@/i18n";
import { Download, Plus, X } from "lucide-react";
import { useFieldArray, useFormContext } from "react-hook-form";
import type { DnskeyRdata, DnssecInput, DsRdata } from "@/application/domains/domainWorkflows";
import { useSettings } from "@/app/settings-context";
import { Callout } from "@/components/ui/callout";
import { debugLog } from "@/lib/debugLog";
import { lookupDnskeys, type DnskeyTrace } from "@/rpp/discovery/lookupDnskey";
import { Button } from "@/components/ui/button";
import { Field, Input } from "@/components/ui/field";

export interface DnssecValues {
  dsRecords: DsRdata[];
  keyRecords: DnskeyRdata[];
  /** Seconds; empty to leave it to the server. */
  maxSigLife: string;
}

export const DNSSEC_DEFAULTS: DnssecValues = { dsRecords: [], keyRecords: [], maxSigLife: "" };

const EMPTY_DS: DsRdata = { keyTag: "", algorithm: "", digestType: "", digest: "" };
const EMPTY_KEY: DnskeyRdata = { flags: "", protocol: "", algorithm: "", publicKey: "" };

const trimmed = (record: Record<string, string>) => Object.fromEntries(Object.entries(record).map(([key, value]) => [key, value.trim()]));
const isFilled = (record: Record<string, string>) => Object.values(record).some((value) => value.trim() !== "");

/** Only one kind is sent: the form does not let both be entered. Rows left empty are not sent. */
export function dnssecOf(values: DnssecValues): DnssecInput | undefined {
  const ds = values.dsRecords.filter(isFilled).map((record) => trimmed(record) as DsRdata);
  const keys = values.keyRecords.filter(isFilled).map((record) => trimmed(record) as DnskeyRdata);
  const seconds = values.maxSigLife.trim();
  const maxSigLife = seconds === "" ? {} : { maxSigLife: Number(seconds) };
  if (ds.length > 0) return { type: "ds", records: ds, ...maxSigLife };
  return keys.length > 0 ? { type: "dnskey", records: keys, ...maxSigLife } : undefined;
}

function logLookup(domain: string, trace: DnskeyTrace) {
  const outcome = trace.error ?? t("domains.dnssec.import.debugKeys", { count: trace.keys });
  debugLog.add({
    source: "dns",
    summary: t("domains.dnssec.import.debugSummary", { domain, outcome }),
    details: JSON.stringify({ query: trace.url, httpStatus: trace.httpStatus, rcode: trace.rcode, authenticated: trace.authenticated, durationMs: trace.durationMs, answers: trace.answers, error: trace.error }, null, 2),
  });
}

const integer = (labelKey: string) => (value: string) => (/^\d{1,5}$/.test(value.trim()) ? true : t("domains.dnssec.integerError", { label: t(labelKey) }));

interface Column {
  name: string;
  labelKey: string;
  width: string;
  check: (value: string) => true | string;
}

const DS_COLUMNS: Column[] = [
  { name: "keyTag", labelKey: "domains.dnssec.keyTag", width: "w-24", check: integer("domains.dnssec.keyTag") },
  { name: "algorithm", labelKey: "domains.dnssec.algorithm", width: "w-24", check: integer("domains.dnssec.algorithm") },
  { name: "digestType", labelKey: "domains.dnssec.digestType", width: "w-28", check: integer("domains.dnssec.digestType") },
  { name: "digest", labelKey: "domains.dnssec.digest", width: "min-w-0 flex-1", check: (value) => (/^[0-9a-fA-F]+$/.test(value.trim()) ? true : t("domains.dnssec.digestError")) },
];

const KEY_COLUMNS: Column[] = [
  { name: "flags", labelKey: "domains.dnssec.flags", width: "w-24", check: integer("domains.dnssec.flags") },
  { name: "protocol", labelKey: "domains.dnssec.protocol", width: "w-24", check: integer("domains.dnssec.protocol") },
  { name: "algorithm", labelKey: "domains.dnssec.algorithm", width: "w-24", check: integer("domains.dnssec.algorithm") },
  { name: "publicKey", labelKey: "domains.dnssec.publicKey", width: "min-w-0 flex-1", check: (value) => value.trim() !== "" || t("domains.dnssec.publicKeyError") },
];

function Records({ kind, fields, onRemove }: { kind: "ds" | "dnskey"; fields: { id: string }[]; onRemove(index: number): void }) {
  const {
    register,
    formState: { errors },
  } = useFormContext<DnssecValues>();
  const arrayName = kind === "ds" ? "dsRecords" : "keyRecords";
  const columns = kind === "ds" ? DS_COLUMNS : KEY_COLUMNS;
  const nounKey = kind === "ds" ? "domains.dnssec.dsRecord" : "domains.dnssec.dnskeyRecord";
  return (
    <>
      {fields.map((field, index) => {
        const rowErrors = errors[arrayName]?.[index] as Record<string, { message?: string }> | undefined;
        const problem = Object.values(rowErrors ?? {}).find((error) => error?.message)?.message;
        return (
          <div key={field.id} role="group" aria-label={t("domains.dnssec.recordGroup", { record: t(nounKey), number: index + 1 })} className="flex flex-col">
            <div className="flex items-start gap-2">
              {columns.map((column) => (
                <Field key={column.name} label={t(column.labelKey)} className={column.width}>
                  {(control) => (
                    <Input
                      {...control}
                      autoComplete="off"
                      spellCheck={false}
                      className="font-mono"
                      {...register(`${arrayName}.${index}.${column.name}` as `dsRecords.${number}.keyTag`, { validate: column.check })}
                    />
                  )}
                </Field>
              ))}
              <Button variant="ghost" size="icon" aria-label={t("domains.dnssec.removeRecord", { record: t(nounKey), number: index + 1 })} className="mt-7 shrink-0" onClick={() => onRemove(index)}>
                <X aria-hidden />
              </Button>
            </div>
            {problem && <p className="text-sm font-medium text-danger-ink">{problem}</p>}
          </div>
        );
      })}
    </>
  );
}

/**
 * The DNS Data of a registration, holding either DS records or DNSKEY records, never both. `kinds` limits what can be
 * added, for a request that takes only one of them; `controls` offers the maximum signature life (`dns.controls`).
 */
export function DnssecFields({ kinds = ["ds", "dnskey"], controls = true, domainName }: { kinds?: readonly ("ds" | "dnskey")[]; controls?: boolean; domainName?: string } = {}) {
  const { control, register } = useFormContext<DnssecValues>();
  const { settings } = useSettings();
  const [lookup, setLookup] = useState<{ status: "idle" | "busy" } | { status: "done"; count: number; authenticated: boolean; allKeys: boolean } | { status: "failed"; message: string }>({ status: "idle" });
  const importKeys = async () => {
    if (!domainName) return;
    setLookup({ status: "busy" });
    try {
      const result = await lookupDnskeys(domainName, { endpoint: settings.dohEndpoint, trace: settings.debugMode ? (trace) => logLookup(domainName, trace) : undefined });
      keys.replace(result.keys);
      setLookup({ status: "done", count: result.keys.length, authenticated: result.authenticated, allKeys: result.allKeys });
    } catch (error) {
      const message = error instanceof Error && error.message === "NO_DNSKEY" ? t("domains.dnssec.import.none", { name: domainName }) : error instanceof Error ? error.message : t("domains.dnssec.import.failed");
      setLookup({ status: "failed", message });
    }
  };
  const ds = useFieldArray({ control, name: "dsRecords" });
  const keys = useFieldArray({ control, name: "keyRecords" });
  const hasDs = ds.fields.length > 0;
  const hasKeys = keys.fields.length > 0;
  return (
    <fieldset className="flex flex-col gap-2">
      <legend className="mb-1 text-sm font-medium">DNSSEC</legend>
      {!hasDs && !hasKeys && <p className="text-sm text-muted-foreground">{t("domains.dnssec.none")}</p>}
      <Records kind="ds" fields={ds.fields} onRemove={ds.remove} />
      <Records kind="dnskey" fields={keys.fields} onRemove={keys.remove} />
      <div className="flex flex-wrap gap-2">
        {kinds.includes("ds") && (
          <Button variant="secondary" size="sm" disabled={hasKeys} onClick={() => ds.append(EMPTY_DS)}>
            <Plus aria-hidden />
            {t("domains.dnssec.addDs")}
          </Button>
        )}
        {kinds.includes("dnskey") && (
          <Button variant="secondary" size="sm" disabled={hasDs} onClick={() => keys.append(EMPTY_KEY)}>
            <Plus aria-hidden />
            {t("domains.dnssec.addDnskey")}
          </Button>
        )}
        {domainName !== undefined && (
          <Button variant="secondary" size="sm" disabled={hasDs || domainName === "" || lookup.status === "busy"} onClick={() => void importKeys()}>
            <Download aria-hidden />
            {lookup.status === "busy" ? t("domains.dnssec.import.busy") : t("domains.dnssec.import.button")}
          </Button>
        )}
      </div>
      {domainName !== undefined && (
        <p className="text-sm text-muted-foreground">{t("domains.dnssec.import.hint")}</p>
      )}
      <div role="status">
        {lookup.status === "done" && (
          <Callout tone={lookup.authenticated ? "success" : "warning"} title={t("domains.dnssec.import.done", { count: lookup.count })}>
            {lookup.authenticated ? t("domains.dnssec.import.validated") : t("domains.dnssec.import.notValidated")}
            {lookup.allKeys && ` ${t("domains.dnssec.import.allKeys")}`}
          </Callout>
        )}
        {lookup.status === "failed" && (
          <Callout tone="danger" title={t("domains.dnssec.import.failed")}>
            {lookup.message}
          </Callout>
        )}
      </div>
      {controls && (hasDs || hasKeys) && (
        <Field label={t("domains.dnssec.maxSigLife")} hint={t("domains.dnssec.maxSigLifeHint")} className="max-w-64">
          {(control) => (
            <Input
              {...control}
              inputMode="numeric"
              autoComplete="off"
              {...register("maxSigLife", { validate: (value) => value.trim() === "" || (/^[1-9]\d{0,9}$/.test(value.trim()) ? true : t("domains.dnssec.maxSigLifeError")) })}
            />
          )}
        </Field>
      )}
      {kinds.length > 1 && (hasDs || hasKeys) && (
        <p className="text-sm text-muted-foreground">
          {hasDs ? t("domains.dnssec.removeDsToAddDnskey") : t("domains.dnssec.removeDnskeyToAddDs")}
        </p>
      )}
    </fieldset>
  );
}
