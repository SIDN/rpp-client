import { describe, expect, it } from "vitest";
import { defaultFieldIds, listAllDomains, listPortfolio, PORTFOLIO_FIELDS, portfolioCsv } from "./portfolio";

const source = { now: new Date("2026-01-01T00:00:00Z"), tld: "test", seed: 7 };
const fields = (...ids: string[]) => PORTFOLIO_FIELDS.filter((field) => ids.includes(field.id));

describe("portfolio listing", () => {
  it("pages through the whole portfolio by cursor, sorted by name", () => {
    const first = listPortfolio(source, 10);
    expect(first.domains).toHaveLength(10);
    expect(first.nextCursor).toBeDefined();
    const names = listAllDomains(source, 10).map((domain) => String((domain as unknown as { name: string }).name));
    expect(names).toHaveLength(first.total);
    expect(names).toEqual([...names].sort());
    expect(new Set(names).size).toBe(names.length);
    expect(listPortfolio(source, 10, first.nextCursor).domains[0]).not.toEqual(first.domains[0]);
  });

  it("has no last cursor and names no registrar", () => {
    const all = listPortfolio(source, 100);
    expect(all.nextCursor).toBeUndefined();
    expect(JSON.stringify(all.domains)).not.toMatch(/ClientId/);
  });
});

describe("portfolio CSV", () => {
  it("writes the chosen fields with a header and several values joined", () => {
    const domains = listPortfolio(source, 2).domains;
    const csv = portfolioCsv(domains, fields("name", "contacts", "nameservers"), ["Name", "Contacts", "Name servers"]);
    const lines = csv.trimEnd().split("\r\n");
    expect(lines[0]).toBe("Name,Contacts,Name servers");
    expect(lines).toHaveLength(3);
    expect(lines[1]).toMatch(/^name-\d+\.test,admin:contact-\d+; tech:contact-\d+,ns1\.name-\d+\.test; ns2\.name-\d+\.test$/);
  });

  it("quotes commas, quotes and newlines, and defuses formulas", () => {
    const domain = { "@type": "domainName", name: '=1+1,"x"', status: [{ label: "a\nb" }] } as never;
    expect(portfolioCsv([domain], fields("name", "status"), ["n", "s"])).toBe('n,s\r\n"\'=1+1,""x""","a\nb"\r\n');
  });

  it("preselects name, status and expiry", () => {
    expect(defaultFieldIds()).toEqual(["name", "status", "expiryDate"]);
  });
});
