import { Download, Play, Square } from "lucide-react";
import { useId, useRef, useState } from "react";
import { t } from "@/i18n";
import { PORTFOLIO_FIELDS } from "@/application/portfolio/portfolio";
import { checkCsv, checkDomains, parseDomainList, type CheckResult, type DomainList } from "@/application/portfolio/portfolioCheck";
import { Section } from "@/components/common/layout";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Callout } from "@/components/ui/callout";
import { Choice } from "@/components/ui/choice";
import { SelectAllBox } from "./SelectAllBox";
import { useDomainWorkflows } from "../domains/useDomainWorkflows";
import { download } from "@/lib/download";

/** The domain info that can be added to the result file; the name as listed is always in it. */
const FIELDS = PORTFOLIO_FIELDS.filter((field) => field.id !== "name");

const outcomeLabel = (outcome: CheckResult["outcome"]) => {
  switch (outcome) {
    case "found": return t("portfolio.check.outcome.found");
    case "not-found": return t("portfolio.check.outcome.notFound");
    case "error": return t("portfolio.check.outcome.error");
  }
};

export function CheckPortfolio() {
  const workflows = useDomainWorkflows();
  const fileId = useId();
  const [list, setList] = useState<DomainList>();
  const [fileName, setFileName] = useState("");
  const [results, setResults] = useState<CheckResult[]>([]);
  const [running, setRunning] = useState(false);
  const [fieldIds, setFieldIds] = useState<string[]>(["status", "expiryDate"]);
  // The rows left out of the export; every result is in it until it is unticked.
  const [left, setLeft] = useState<ReadonlySet<string>>(new Set());
  const controller = useRef<AbortController | undefined>(undefined);

  const total = list?.names.length ?? 0;
  const done = results.length;
  const selected = results.filter((result) => !left.has(result.name));
  const count = (outcome: CheckResult["outcome"]) => results.filter((result) => result.outcome === outcome).length;

  const load = async (file: File | undefined) => {
    if (!file) return;
    setFileName(file.name);
    setList(parseDomainList(await file.text()));
    setResults([]);
    setLeft(new Set());
  };

  const run = async () => {
    if (!list || running) return;
    const abort = new AbortController();
    controller.current = abort;
    setResults([]);
    setLeft(new Set());
    setRunning(true);
    try {
      await checkDomains(list.names, (name, options) => workflows.info(name, options), {
        signal: abort.signal,
        onResult: (result) => setResults((current) => [...current, result]),
      });
    } finally {
      setRunning(false);
    }
  };

  const exportCsv = () => {
    const fields = FIELDS.filter((field) => fieldIds.includes(field.id));
    download(
      "portfolio-check.csv",
      checkCsv(selected, fields, {
        name: t("portfolio.check.column.name"),
        result: t("portfolio.check.column.result"),
        error: t("portfolio.check.column.error"),
        outcomes: { found: outcomeLabel("found"), "not-found": outcomeLabel("not-found"), error: outcomeLabel("error") },
        fields: fields.map((field) => t(field.labelKey)),
      }),
    );
  };

  return (
    <Section id="portfolio-check" title={t("portfolio.check.title")} description={t("portfolio.check.description")}>
      <div className="flex max-w-xl flex-col gap-1.5">
        <label htmlFor={fileId} className="text-sm font-medium">{t("portfolio.check.file")}</label>
        <input
          id={fileId}
          type="file"
          accept=".csv,.txt,text/csv,text/plain"
          disabled={running}
          onChange={(event) => void load(event.target.files?.[0])}
          className="text-sm file:mr-3 file:rounded-md file:border file:border-border file:bg-surface file:px-3 file:py-1.5"
        />
        <p className="text-sm text-muted-foreground">{t("portfolio.check.fileHint")}</p>
      </div>

      {list && (
        <p className="text-sm" data-testid="portfolio-check-list">
          {t("portfolio.check.loaded", { file: fileName, count: total })}
          {list.duplicates > 0 && <> {t("portfolio.check.duplicates", { count: list.duplicates })}</>}
          {list.skipped > 0 && <> {t("portfolio.check.skipped", { count: list.skipped })}</>}
        </p>
      )}
      {list && total === 0 && <Callout tone="warning" title={t("portfolio.check.noNames")} />}

      <div className="flex gap-2">
        <Button disabled={total === 0 || running} onClick={() => void run()}>
          <Play aria-hidden /> {t("portfolio.check.start")}
        </Button>
        {running && (
          <Button variant="secondary" onClick={() => controller.current?.abort()}>
            <Square aria-hidden /> {t("portfolio.check.stop")}
          </Button>
        )}
      </div>

      {(running || done > 0) && (
        <div className="flex flex-col gap-2 rounded-md border border-border bg-surface p-4">
          <div className="flex flex-wrap items-baseline justify-between gap-2 text-sm">
            <span role="status" data-testid="portfolio-check-progress" className="font-medium">{t("portfolio.check.progress", { done, total })}</span>
            <span className="text-muted-foreground">
              {t("portfolio.check.counts", { found: count("found"), notFound: count("not-found"), errors: count("error") })}
            </span>
          </div>
          <div
            role="progressbar"
            aria-label={t("portfolio.check.progressLabel")}
            aria-valuemin={0}
            aria-valuemax={total}
            aria-valuenow={done}
            className="h-3 w-full overflow-hidden rounded-full bg-muted"
          >
            <div className="h-full bg-primary transition-[width]" style={{ width: `${total === 0 ? 0 : (done / total) * 100}%` }} />
          </div>
          {!running && done < total && <p className="text-sm text-muted-foreground">{t("portfolio.check.stopped")}</p>}
        </div>
      )}

      {done > 0 && (
        <>
          <div className="max-h-96 overflow-auto rounded-md border border-border">
            <table className="w-full text-sm">
              <caption className="sr-only">{t("portfolio.check.caption")}</caption>
              <thead className="sticky top-0 bg-muted text-left">
                <tr>
                  <th scope="col" className="w-10 px-3 py-2">
                    <SelectAllBox checked={selected.length === done} some={selected.length > 0} label={t("portfolio.check.select.all")} onChange={(on) => setLeft(on ? new Set() : new Set(results.map((result) => result.name)))} />
                  </th>
                  <th scope="col" className="px-3 py-2 font-medium">{t("portfolio.check.column.name")}</th>
                  <th scope="col" className="px-3 py-2 font-medium">{t("portfolio.check.column.result")}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border">
                {results.map((result) => (
                  <tr key={result.name}>
                    <td className="px-3 py-2">
                      <input
                        type="checkbox"
                        className="size-4 accent-primary"
                        aria-label={t("portfolio.select.row", { name: result.name })}
                        checked={!left.has(result.name)}
                        onChange={(event) =>
                          setLeft((current) => {
                            const next = new Set(current);
                            if (event.target.checked) next.delete(result.name);
                            else next.add(result.name);
                            return next;
                          })
                        }
                      />
                    </td>
                    <td className="px-3 py-2 font-mono break-all">{result.name}</td>
                    <td className="px-3 py-2">
                      <Badge tone={result.outcome === "error" ? "danger" : "neutral"}>{outcomeLabel(result.outcome)}</Badge>
                      {result.outcome === "error" && <span className="ml-2 text-danger-ink">{result.message}</span>}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          <fieldset className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3" disabled={running}>
            <legend className="mb-2 text-sm font-medium">{t("portfolio.check.fields")}</legend>
            {FIELDS.map((field) => (
              <Choice
                key={field.id}
                type="checkbox"
                checked={fieldIds.includes(field.id)}
                onChange={(event) => setFieldIds((current) => (event.target.checked ? [...current, field.id] : current.filter((id) => id !== field.id)))}
                label={t(field.labelKey)}
              />
            ))}
          </fieldset>
          <div>
            <Button disabled={running || selected.length === 0} onClick={exportCsv}>
              <Download aria-hidden /> {t("portfolio.check.export", { count: selected.length })}
            </Button>
          </div>
        </>
      )}
    </Section>
  );
}
