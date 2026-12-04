import { afterEach, describe, expect, it, vi } from "vitest";
import { extensionSchemaUrl, fetchExtensionSchema } from "./fetchExtensionSchema";

const BLOB = "https://github.com/o/r/blob/main/.spec/x.schema.json";
const RAW = "https://raw.githubusercontent.com/o/r/main/.spec/x.schema.json";

afterEach(() => vi.unstubAllGlobals());

describe("extensionSchemaUrl", () => {
  it("maps GitHub blob pages to the raw file", () => expect(extensionSchemaUrl(BLOB)).toBe(RAW));
  it("keeps other https addresses", () => expect(extensionSchemaUrl("https://example.test/s.json")).toBe("https://example.test/s.json"));
  it("rejects non-https and invalid addresses", () => {
    expect(extensionSchemaUrl("http://example.test/s.json")).toBeUndefined();
    expect(extensionSchemaUrl("not a url")).toBeUndefined();
  });
});

describe("fetchExtensionSchema", () => {
  it("loads the document without credentials", async () => {
    const fetchMock = vi.fn().mockResolvedValue(new Response('{"title":"x"}', { status: 200 }));
    vi.stubGlobal("fetch", fetchMock);
    await expect(fetchExtensionSchema(BLOB)).resolves.toEqual({ status: "loaded", url: RAW, document: { title: "x" } });
    expect(fetchMock.mock.calls[0]?.[0]).toBe(RAW);
    expect(fetchMock.mock.calls[0]?.[1]).toMatchObject({ credentials: "omit", redirect: "error" });
  });

  it("reports HTTP errors, malformed JSON and network failures", async () => {
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(new Response("nope", { status: 404 })));
    await expect(fetchExtensionSchema(BLOB)).resolves.toMatchObject({ status: "failed", reason: "HTTP 404" });
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(new Response("<html>", { status: 200 })));
    await expect(fetchExtensionSchema(BLOB)).resolves.toMatchObject({ status: "failed", reason: "The response is not valid JSON." });
    vi.stubGlobal("fetch", vi.fn().mockRejectedValue(new TypeError("Failed to fetch")));
    await expect(fetchExtensionSchema(BLOB)).resolves.toMatchObject({ status: "failed", reason: "Failed to fetch" });
  });

  it("rethrows when aborted", async () => {
    const controller = new AbortController();
    controller.abort();
    vi.stubGlobal("fetch", vi.fn().mockRejectedValue(new DOMException("Aborted", "AbortError")));
    await expect(fetchExtensionSchema(BLOB, controller.signal)).rejects.toThrow();
  });
});
