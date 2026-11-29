import { valuesAt } from "@/application/search/evaluate";
import { synthesizeSearchResults } from "@/application/search/synthesize";
import type { RppObject } from "@/rpp/core/types/objects";

/*
 * The portfolio lists every domain name of the registrar through the collection listing of draft-ietf-rpp-data-objects
 * issue 210 (`QUERY /domainNames` with a limit and a cursor, and no filter). No server supports that yet, so the pages
 * come from the synthesizer of the Search screen. `listPortfolio` is the one place to replace by a call to
 * `client.domains.query` once a server offers it.
 */

export const PAGE_SIZES = [10, 25, 50, 100] as const;
export const DEFAULT_PAGE_SIZE = 25;
/** The most pages an export follows, so that a server that never stops cannot keep it going. */
export const MAX_EXPORT_PAGES = 1000;

export interface PortfolioSource {
  now: Date;
  tld: string | undefined;
  seed: number;
}

export interface PortfolioPage {
  domains: RppObject[];
  /** Over the whole portfolio. */
  total: number;
  /** The cursor of the next page; absent on the last one. */
  nextCursor: string | undefined;
}

export function listPortfolio(source: PortfolioSource, limit: number, cursor?: string): PortfolioPage {
  const page = synthesizeSearchResults("domainName", { limit, sort: [{ element: "name" }], ...(cursor !== undefined && { cursor }) }, source);
  return { domains: page.results, total: page.total ?? page.results.length, nextCursor: page.nextCursor };
}

/** Every domain name: the pages of the listing, followed by cursor until the last. */
export function listAllDomains(source: PortfolioSource, pageSize = 100): RppObject[] {
  const domains: RppObject[] = [];
  let cursor: string | undefined;
  for (let pages = 0; pages < MAX_EXPORT_PAGES; pages++) {
    const page = listPortfolio(source, pageSize, cursor);
    domains.push(...page.domains);
    if (page.nextCursor === undefined) break;
    cursor = page.nextCursor;
  }
  return domains;
}

export interface PortfolioField {
  id: string;
  labelKey: string;
  /** Selected when the export is first offered. */
  byDefault: boolean;
  /** The values of the field in a domain; several when the domain has several. */
  values(domain: RppObject): string[];
}

const strings = (domain: RppObject, path: string) => valuesAt(domain, path).map(String);

const contacts = (domain: RppObject): string[] => {
  const list: unknown = (domain as Record<string, unknown>).contacts;
  if (!Array.isArray(list)) return [];
  return list.map((entry: { label?: unknown; object?: { id?: unknown } }) => `${String(entry?.label ?? "")}:${String(entry?.object?.id ?? "")}`);
};

const dnssec = (domain: RppObject): string[] => {
  const records: unknown = (domain as { dns?: { records?: unknown } }).dns?.records;
  if (!Array.isArray(records)) return [];
  return records
    .filter((record: { type?: unknown }) => ["ds", "dnskey"].includes(String(record?.type).toLowerCase()))
    .map((record: { type?: unknown; rdata?: Record<string, unknown> }) => [String(record.type).toUpperCase(), ...Object.values(record.rdata ?? {}).map(String)].join(" "));
};

export const PORTFOLIO_FIELDS: readonly PortfolioField[] = [
  { id: "name", labelKey: "portfolio.field.name", byDefault: true, values: (domain) => strings(domain, "name") },
  { id: "uName", labelKey: "portfolio.field.uName", byDefault: false, values: (domain) => strings(domain, "uName") },
  { id: "status", labelKey: "portfolio.field.status", byDefault: true, values: (domain) => strings(domain, "status.label") },
  { id: "registrant", labelKey: "portfolio.field.registrant", byDefault: false, values: (domain) => strings(domain, "registrant.id") },
  { id: "contacts", labelKey: "portfolio.field.contacts", byDefault: false, values: contacts },
  { id: "nameservers", labelKey: "portfolio.field.nameservers", byDefault: false, values: (domain) => strings(domain, "nameservers.hostName") },
  { id: "dnssec", labelKey: "portfolio.field.dnssec", byDefault: false, values: dnssec },
  { id: "expiryDate", labelKey: "portfolio.field.expiryDate", byDefault: true, values: (domain) => strings(domain, "expiryDate") },
  { id: "crDate", labelKey: "portfolio.field.crDate", byDefault: false, values: (domain) => strings(domain, "provMetadata.crDate") },
  { id: "upDate", labelKey: "portfolio.field.upDate", byDefault: false, values: (domain) => strings(domain, "provMetadata.upDate") },
  { id: "trDate", labelKey: "portfolio.field.trDate", byDefault: false, values: (domain) => strings(domain, "provMetadata.trDate") },
  { id: "repositoryId", labelKey: "portfolio.field.repositoryId", byDefault: false, values: (domain) => strings(domain, "provMetadata.repositoryId") },
];

export const defaultFieldIds = (): string[] => PORTFOLIO_FIELDS.filter((field) => field.byDefault).map((field) => field.id);

/** Separates the values of a field that has several. */
export const VALUE_SEPARATOR = "; ";

/** A cell that a spreadsheet would read as a formula gets a leading apostrophe, so that opening the file runs nothing. */
const FORMULA_START = /^[=+\-@\t\r]/;

function cell(text: string): string {
  const safe = FORMULA_START.test(text) ? `'${text}` : text;
  return /[",\r\n]/.test(safe) ? `"${safe.replace(/"/g, '""')}"` : safe;
}

/** RFC 4180 CSV of the rows of text, the first of which is normally the header. */
export function csvText(rows: readonly (readonly string[])[]): string {
  return rows.map((row) => row.map(cell).join(",")).join("\r\n") + "\r\n";
}

/** RFC 4180 CSV: a header row of `headers`, then one row per domain with the values of the chosen fields. */
export function portfolioCsv(domains: readonly RppObject[], fields: readonly PortfolioField[], headers: readonly string[]): string {
  return csvText([headers, ...domains.map((domain) => fields.map((field) => field.values(domain).join(VALUE_SEPARATOR)))]);
}
