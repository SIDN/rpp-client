import { describe, expect, it, vi } from "vitest";
import { lookupDnskeys } from "./lookupDnskey";

const doh = (body: unknown, status = 200) => vi.fn<typeof fetch>(async () => new Response(JSON.stringify(body), { status }));

describe("lookupDnskeys", () => {
  it("asks for the DNSKEY records of the domain", async () => {
    const fetchMock = doh({ Status: 0, AD: true, Answer: [{ type: 48, data: "257 3 13 AAAA BBBB" }] });
    await lookupDnskeys("example.test.", { fetch: fetchMock });
    const url = new URL(String(fetchMock.mock.calls[0]?.[0]));
    expect(url.searchParams.get("name")).toBe("example.test");
    expect(url.searchParams.get("type")).toBe("DNSKEY");
  });

  it("returns the keys with the secure entry point flag, in presentation format", async () => {
    const fetchMock = doh({
      Status: 0,
      AD: true,
      Answer: [{ type: 48, data: "256 3 13 ZZZZ" }, { type: 48, data: "257 3 13 AAAA BBBB" }, { type: 46, data: "x" }],
    });
    expect(await lookupDnskeys("example.test", { fetch: fetchMock })).toEqual({
      keys: [{ flags: "257", protocol: "3", algorithm: "13", publicKey: "AAAABBBB" }],
      authenticated: true,
      allKeys: false,
    });
  });

  it("reads the wire format and falls back to all keys without a secure entry point", async () => {
    // flags 256, protocol 3, algorithm 8, key bytes 01 02 03
    const fetchMock = doh({ Status: 0, Answer: [{ type: 48, data: "\\# 7 0100 03 08 010203" }] });
    expect(await lookupDnskeys("example.test", { fetch: fetchMock })).toEqual({
      keys: [{ flags: "256", protocol: "3", algorithm: "8", publicKey: "AQID" }],
      authenticated: false,
      allKeys: true,
    });
  });

  it("rejects when there are no keys, on a failing resolver and on an HTTP error", async () => {
    await expect(lookupDnskeys("a.test", { fetch: doh({ Status: 0 }) })).rejects.toThrow("NO_DNSKEY");
    await expect(lookupDnskeys("a.test", { fetch: doh({ Status: 2 }) })).rejects.toThrow("response code 2");
    await expect(lookupDnskeys("a.test", { fetch: doh({}, 500) })).rejects.toThrow("HTTP status 500");
  });

  it("reports a trace of the lookup, also when it fails", async () => {
    const trace = vi.fn();
    await lookupDnskeys("example.test", { fetch: doh({ Status: 0, AD: true, Answer: [{ type: 48, data: "257 3 13 AAAA" }] }), trace });
    expect(trace).toHaveBeenLastCalledWith(expect.objectContaining({ httpStatus: 200, rcode: 0, authenticated: true, keys: 1, error: undefined }));
    await expect(lookupDnskeys("example.test", { fetch: doh({ Status: 2 }), trace })).rejects.toThrow();
    expect(trace).toHaveBeenLastCalledWith(expect.objectContaining({ rcode: 2, keys: 0, error: expect.stringContaining("response code 2") }));
  });
});
