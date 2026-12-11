import { Download } from "lucide-react";
import { useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { t } from "@/i18n";
import { useConnection } from "@/app/connection-context";
import { useDiscoveryState } from "@/app/discovery-context";
import { useSettings } from "@/app/settings-context";
import {
  DEFAULT_PAGE_SIZE,
  defaultFieldIds,
  listAllDomains,
  listPortfolio,
  PAGE_SIZES,
  PORTFOLIO_FIELDS,
  portfolioCsv,
} from "@/application/portfolio/portfolio";
import { valuesAt } from "@/application/search/evaluate";
import { Nothing } from "@/components/common/definition";
import { EmptyState, PageHeader, Section } from "@/components/common/layout";
import { NotConnected } from "@/components/common/NotConnected";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Callout } from "@/components/ui/callout";
import { Choice } from "@/components/ui/choice";
import { Field, Select } from "@/components/ui/field";
import { formatDateTime } from "@/lib/dateTime";
import { WorkflowTabs } from "@/components/common/WorkflowTabs";
import { CheckPortfolio } from "./CheckPortfolio";
import { SelectAllBox } from "./SelectAllBox";
import { download } from "@/lib/download";

const header = () => <PageHeader title={t("portfolio.page.title")} description={t("portfolio.page.description")} />;

export function PortfolioPage() {
  const discovery = useDiscoveryState();
  const { session } = useConnection();
  if (discovery.status === "not-started" || !session) {
    return (
      <>
        {header()}
        <NotConnected />
      </>
    );
  }
  const tld = discovery.status === "ready" || discovery.status === "partial" ? discovery.snapshot.tlds[0] : undefined;
  return (
    <>
      {header()}
      <Portfolio tld={tld} />
    </>
  );
}

type PortfolioTab = "overview" | "check";
const TABS: readonly { id: PortfolioTab; label: string }[] = [
  { id: "overview", label: "portfolio.tabs.overview.label" },
  { id: "check", label: "portfolio.tabs.check.label" },
];

function Portfolio({ tld }: { tld: string | undefined }) {
  const { settings } = useSettings();
  const source = useState(() => ({ now: new Date(), tld, seed: 1 }))[0];
  const [pageSize, setPageSize] = useState<number>(DEFAULT_PAGE_SIZE);
  // Cursors of the pages visited, so that Previous can go back.
  const [cursors, setCursors] = useState<(string | undefined)[]>([undefined]);
  const [selected, setSelected] = useState<string>();
  const [chosen, setChosen] = useState<ReadonlySet<string>>(new Set());
  const [tab, setTab] = useState<PortfolioTab>("overview");
  const [fieldIds, setFieldIds] = useState<string[]>(defaultFieldIds);
  const cursor = cursors[cursors.length - 1];
  const page = useMemo(() => listPortfolio(source, pageSize, cursor), [source, pageSize, cursor]);
  const first = cursors.length === 1 ? 1 : (cursors.length - 1) * pageSize + 1;
  const detail = page.domains.find((domain) => valuesAt(domain, "name")[0] === selected);

  const pageNames = page.domains.map((domain) => String(valuesAt(domain, "name")[0]));
  const allOnPage = pageNames.length > 0 && pageNames.every((name) => chosen.has(name));
  const someOnPage = pageNames.some((name) => chosen.has(name));
  const toggle = (names: readonly string[], on: boolean) =>
    setChosen((current) => {
      const next = new Set(current);
      names.forEach((name) => (on ? next.add(name) : next.delete(name)));
      return next;
    });

  const exportCsv = () => {
    const fields = PORTFOLIO_FIELDS.filter((field) => fieldIds.includes(field.id));
    const domains = listAllDomains(source).filter((domain) => chosen.has(String(valuesAt(domain, "name")[0])));
    download("portfolio.csv", portfolioCsv(domains, fields, fields.map((field) => t(field.labelKey))));
  };

  const overview = (
    <div className="flex flex-col gap-8">
      <Callout tone="warning" title={t("portfolio.synthetic.title")}>
        {t("portfolio.synthetic.description")}
      </Callout>

      <Section id="portfolio-domains" title={t("portfolio.table.title")}>
        <div className="flex flex-wrap items-end justify-between gap-4">
          <p role="status" data-testid="portfolio-summary" className="text-sm text-muted-foreground">
            {page.domains.length === 0
              ? t("portfolio.table.none")
              : t("portfolio.table.summary", { from: first, to: first + page.domains.length - 1, total: page.total })}
          </p>
          <Field label={t("portfolio.table.pageSize")} className="w-32">
            {(control) => (
              <Select
                {...control}
                value={pageSize}
                onChange={(event) => {
                  setPageSize(Number(event.target.value));
                  setCursors([undefined]);
                }}
              >
                {PAGE_SIZES.map((size) => (
                  <option key={size} value={size}>{size}</option>
                ))}
              </Select>
            )}
          </Field>
        </div>
        {page.domains.length === 0 ? (
          <EmptyState title={t("portfolio.table.emptyTitle")}>{t("portfolio.table.emptyDescription")}</EmptyState>
        ) : (
          <div className="overflow-x-auto rounded-md border border-border">
            <table className="w-full text-sm">
              <caption className="sr-only">{t("portfolio.table.caption")}</caption>
              <thead className="bg-muted/50 text-left">
                <tr>
                  <th scope="col" className="w-10 px-3 py-2">
                    <SelectAllBox checked={allOnPage} some={someOnPage} label={t("portfolio.select.page")} onChange={(on) => toggle(pageNames, on)} />
                  </th>
                  <th scope="col" className="px-3 py-2 font-medium">{t("portfolio.field.name")}</th>
                  <th scope="col" className="px-3 py-2 font-medium">{t("portfolio.field.status")}</th>
                  <th scope="col" className="px-3 py-2 font-medium">{t("portfolio.field.expiryDate")}</th>
                  <th scope="col" className="px-3 py-2 font-medium"><span className="sr-only">{t("portfolio.table.details")}</span></th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border">
                {page.domains.map((domain) => {
                  const name = String(valuesAt(domain, "name")[0]);
                  const statuses = valuesAt(domain, "status.label");
                  const expiry = valuesAt(domain, "expiryDate")[0];
                  return (
                    <tr key={name} className="align-top">
                      <td className="px-3 py-2">
                        <input type="checkbox" className="size-4 accent-primary" aria-label={t("portfolio.select.row", { name })} checked={chosen.has(name)} onChange={(event) => toggle([name], event.target.checked)} />
                      </td>
                      <td className="px-3 py-2">
                        <Link to={`/domains?name=${encodeURIComponent(name)}&tab=info&run=1`} className="break-all font-mono underline decoration-primary decoration-2 underline-offset-4">
                          {name}
                        </Link>
                      </td>
                      <td className="px-3 py-2">
                        {statuses.length === 0 ? <Nothing>–</Nothing> : (
                          <span className="flex flex-wrap gap-1">
                            {statuses.map((status, index) => <Badge key={index} tone="neutral"><code>{String(status)}</code></Badge>)}
                          </span>
                        )}
                      </td>
                      <td className="px-3 py-2">{expiry === undefined ? <Nothing>–</Nothing> : <time dateTime={String(expiry)}>{formatDateTime(String(expiry), settings.timeDisplay)}</time>}</td>
                      <td className="px-3 py-2 text-right">
                        <Button variant="ghost" size="sm" aria-pressed={selected === name} onClick={() => setSelected(selected === name ? undefined : name)}>
                          {t("portfolio.table.showDetails", { name })}
                        </Button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
        <div className="flex flex-wrap items-center gap-2">
          <Button variant="secondary" disabled={chosen.size >= page.total} onClick={() => toggle(listAllDomains(source).map((domain) => String(valuesAt(domain, "name")[0])), true)}>
            {t("portfolio.select.all", { total: page.total })}
          </Button>
          <Button variant="secondary" disabled={chosen.size === 0} onClick={() => setChosen(new Set())}>{t("portfolio.select.none")}</Button>
          <span role="status" data-testid="portfolio-selected" className="text-sm text-muted-foreground">{t("portfolio.select.count", { count: chosen.size })}</span>
        </div>
        <div className="flex gap-2">
          <Button variant="secondary" disabled={cursors.length === 1} onClick={() => setCursors((current) => current.slice(0, -1))}>
            {t("portfolio.table.previous")}
          </Button>
          <Button variant="secondary" disabled={page.nextCursor === undefined} onClick={() => setCursors((current) => [...current, page.nextCursor])}>
            {t("portfolio.table.next")}
          </Button>
        </div>
      </Section>

      {detail && (
        <Section id="portfolio-detail" title={t("portfolio.detail.title", { name: String(selected) })} description={t("portfolio.detail.description")}>
          <pre className="max-h-96 overflow-auto rounded-md border border-border bg-surface p-3 text-xs">{JSON.stringify(detail, null, 2)}</pre>
        </Section>
      )}

      <Section id="portfolio-export" title={t("portfolio.export.title")} description={t("portfolio.export.description")}>
        <fieldset className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
          <legend className="mb-2 text-sm font-medium">{t("portfolio.export.fields")}</legend>
          {PORTFOLIO_FIELDS.map((field) => (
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
          <Button disabled={fieldIds.length === 0 || chosen.size === 0} onClick={exportCsv}>
            <Download aria-hidden /> {t("portfolio.export.button", { count: chosen.size })}
          </Button>
        </div>
      </Section>

    </div>
  );

  return (
    <WorkflowTabs<PortfolioTab>
      label={t("portfolio.tabs.label")}
      workflows={TABS}
      descriptions={{ overview: "portfolio.tabs.overview.description", check: "portfolio.tabs.check.description" }}
      panels={{ overview, check: <CheckPortfolio /> }}
      selected={tab}
      onSelect={setTab}
    />
  );
}
