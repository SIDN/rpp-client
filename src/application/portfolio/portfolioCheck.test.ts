import { describe, expect, it, vi } from "vitest";
import { PORTFOLIO_FIELDS } from "./portfolio";
import { checkCsv, checkDomains, parseDomainList } from "./portfolioCheck";
import { RppError } from "@/rpp/errors/RppError";
import type { DomainName } from "@/rpp/core/types/objects";

const domain = (name: string) => ({ "@type": "domainName", name, status: [{ label: "ok" }], expiryDate: "2027-01-01T00:00:00Z" }) as unknown as DomainName;
const failure = (status: number) =>
  new RppError({ kind: "http", status, statusText: "", resultCode: undefined, correlation: {} as never, exchangeId: "x", message: `HTTP ${status}`, warnings: [], body: {} as never });

describe("parseDomainList", () => {
  it("reads the first column, skips a header, empty lines and repeats", () => {
    const list = parseDomainList('\uFEFFdomain,note\r\nexample.nl,a\n\n"quoted.nl",b\nEXAMPLE.nl\n  spaced.nl  ');
    expect(list.names).toEqual(["example.nl", "quoted.nl", "spaced.nl"]);
    expect(list.duplicates).toBe(1);
  });

  it("keeps a first line that is a name", () => {
    expect(parseDomainList("a.nl\nb.nl").names).toEqual(["a.nl", "b.nl"]);
  });
});

describe("checkDomains", () => {
  const info = vi.fn(async (name: string, options: { clientTransactionId: string }) => {
    expect(options.clientTransactionId).toMatch(/^rpp-check-/);
    if (name.startsWith("gone")) throw failure(404);
    if (name.startsWith("bad")) throw failure(500);
    return { data: domain(name) };
  });

  it("reads 404 as a domain that does not exist and keeps other failures as errors", async () => {
    const seen: number[] = [];
    const results = await checkDomains(["a.nl", "gone.nl", "bad.nl"], info, { onResult: (_r, done) => seen.push(done) });
    expect(results.map((r) => r.outcome)).toEqual(["found", "not-found", "error"]);
    expect(results[2]).toMatchObject({ message: "HTTP 500" });
    expect(seen).toEqual([1, 2, 3]);
  });

  it("stops starting requests when aborted", async () => {
    const controller = new AbortController();
    const results = await checkDomains(["a.nl", "b.nl", "c.nl", "d.nl"], info, { signal: controller.signal, concurrency: 1, onResult: () => controller.abort() });
    expect(results).toHaveLength(1);
  });

  it("writes the results with the chosen info", async () => {
    const results = await checkDomains(["a.nl", "gone.nl", "bad.nl"], info);
    const csv = checkCsv(results, PORTFOLIO_FIELDS.filter((f) => f.id === "status"), {
      name: "Domain", result: "Result", error: "Error", outcomes: { found: "Found", "not-found": "Not found", error: "Error" }, fields: ["Status"],
    });
    expect(csv).toBe("Domain,Result,Error,Status\r\na.nl,Found,,ok\r\ngone.nl,Not found,,\r\nbad.nl,Error,HTTP 500,\r\n");
  });
});
