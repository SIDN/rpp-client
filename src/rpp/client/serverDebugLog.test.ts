import { describe, expect, it, vi } from "vitest";
import { TransportError } from "../errors/TransportError";
import { createFetchTransport } from "./FetchTransport";
import type { TransportConfig } from "./RppTransport";
import {
  buildDebugHeaderValue,
  decodeDebugLog,
  isStructuredFieldToken,
  parseDebugLogField,
} from "./serverDebugLog";

const BASE = "https://rpp.example.test/rpp/v1";
const OTHER = "https://other.example.test";

async function gzip(bytes: Uint8Array): Promise<Uint8Array> {
  const stream = (new Response(bytes as BodyInit).body as ReadableStream<BufferSource>).pipeThrough(new CompressionStream("gzip"));
  return new Uint8Array(await new Response(stream).arrayBuffer());
}
const base64 = (bytes: Uint8Array) => btoa(String.fromCharCode(...bytes));
const gzippedField = async (bytes: Uint8Array, params = "") => `:${base64(await gzip(bytes))}:${params}`;
const field = (text: string, params = "") => gzippedField(new TextEncoder().encode(text), params);

function setup(config: Partial<TransportConfig>, response: () => Response = () => new Response(null, { status: 204 })) {
  const fetchMock = vi.fn<typeof fetch>(async () => response());
  const transport = createFetchTransport({ baseUrl: BASE, fetch: fetchMock, allowedOrigins: [OTHER], ...config });
  const sentHeaders = (index = 0) => new Headers(fetchMock.mock.calls[index]?.[1]?.headers);
  return { transport, fetchMock, sentHeaders };
}

describe("RPP-Debug request header", () => {
  it("builds a list of tokens, each once", () => {
    expect(buildDebugHeaderValue([])).toBeUndefined();
    expect(buildDebugHeaderValue(["wire"])).toBe("wire");
    expect(buildDebugHeaderValue(["wire", "proxy", "wire"])).toBe("wire, proxy");
    expect(isStructuredFieldToken("a:b/c*")).toBe(true);
    for (const bad of ["", "1wire", "wi re", "wire,proxy", '"wire"', "wíre"]) {
      expect(isStructuredFieldToken(bad)).toBe(false);
      expect(() => buildDebugHeaderValue([bad])).toThrow(TypeError);
    }
  });

  it("is sent to the server origin with the configured categories, read for every request", async () => {
    let categories: readonly string[] | undefined = ["wire"];
    const { transport, sentHeaders } = setup({ debugLogCategories: () => categories });
    await transport.send({ method: "GET", target: "domainNames/example.test" });
    expect(sentHeaders(0).get("RPP-Debug")).toBe("wire");
    categories = ["wire", "proxy"];
    await transport.send({ method: "GET", target: "domainNames/example.test" });
    expect(sentHeaders(1).get("RPP-Debug")).toBe("wire, proxy");
    categories = [];
    await transport.send({ method: "GET", target: "domainNames/example.test" });
    expect(sentHeaders(2).has("RPP-Debug")).toBe(false);
    categories = undefined;
    await transport.send({ method: "GET", target: "domainNames/example.test" });
    expect(sentHeaders(3).has("RPP-Debug")).toBe(false);
  });

  it("is recorded in the diagnostics", async () => {
    const records: string[] = [];
    const { transport } = setup({ debugLogCategories: ["proxy"], onExchange: (record) => records.push(record.request.headers["rpp-debug"] ?? "") });
    await transport.send({ method: "GET", target: "a" });
    expect(records).toEqual(["proxy"]);
  });

  it("is not sent to another origin", async () => {
    const { transport, sentHeaders } = setup({ debugLogCategories: ["wire"] });
    await transport.send({ method: "GET", target: `${OTHER}/a` });
    expect(sentHeaders().has("RPP-Debug")).toBe(false);
  });

  it("leaves a header the request sets itself", async () => {
    const { transport, sentHeaders } = setup({ debugLogCategories: ["wire"] });
    await transport.send({ method: "GET", target: "a", headers: { "RPP-Debug": "proxy" } });
    expect(sentHeaders().get("RPP-Debug")).toBe("proxy");
  });

  it("refuses a category that is no token instead of sending a field the server ignores", async () => {
    const { transport, fetchMock } = setup({ debugLogCategories: ["wire proxy"] });
    const error = await transport.send({ method: "GET", target: "a" }).catch((e: unknown) => e);
    expect(error).toBeInstanceOf(TransportError);
    expect((error as TransportError).kind).toBe("invalid-request");
    expect(fetchMock).not.toHaveBeenCalled();
  });
});

describe("RPP-Debug-Log response header", () => {
  it("is absent when the response has none", async () => {
    expect(parseDebugLogField(null)).toEqual({ kind: "absent" });
    expect(await decodeDebugLog(undefined)).toEqual({ kind: "absent" });
  });

  it("decodes the gzip of the lines", async () => {
    const text = "DEBUG registry_adapter.common.transport.tcp_client sent <pw>***</pw>\nDEBUG received <result code=\"1000\"/>";
    expect(await decodeDebugLog(await field(text))).toEqual({ kind: "decoded", text, truncated: false });
  });

  it("keeps non-ASCII text", async () => {
    expect(await decodeDebugLog(await field("Müller – 例え"))).toMatchObject({ kind: "decoded", text: "Müller – 例え" });
  });

  it("reads the truncated parameter", async () => {
    expect(await decodeDebugLog(await field("a", ";truncated"))).toEqual({ kind: "decoded", text: "a", truncated: true });
    expect(await decodeDebugLog(await field("a", ";truncated=?1"))).toMatchObject({ truncated: true });
    expect(await decodeDebugLog(await field("a", ";truncated=?0"))).toMatchObject({ truncated: false });
    expect(await decodeDebugLog(await field("a", ";other=1;x=\"y\";t=tok"))).toMatchObject({ kind: "decoded", truncated: false });
  });

  it("reads an empty byte sequence as an empty log", async () => {
    expect(await decodeDebugLog("::")).toEqual({ kind: "decoded", text: "", truncated: false });
    expect(await decodeDebugLog("::;truncated")).toEqual({ kind: "decoded", text: "", truncated: true });
  });

  it("tolerates surrounding spaces", async () => {
    expect(await decodeDebugLog(` ${await field("a")} `)).toMatchObject({ kind: "decoded", text: "a" });
  });

  it.each([
    ["not a byte sequence", "wire"],
    ["a string", '"text"'],
    ["unterminated", ":abc"],
    ["not base64", ":ab$c:"],
    ["trailing garbage", "::x"],
    ["a list", "::, ::"],
    ["an empty value", ""],
    ["a broken parameter", "::;Truncated"],
  ])("reports %s as invalid", async (_name, value) => {
    expect(await decodeDebugLog(value)).toMatchObject({ kind: "invalid" });
  });

  it("reports bytes that are not gzip", async () => {
    expect(await decodeDebugLog(`:${btoa("plain text")}:`)).toEqual({ kind: "invalid", reason: "The byte sequence is not valid gzip" });
  });

  it("reports text that is not UTF-8", async () => {
    const value = await gzippedField(new Uint8Array([0xff, 0xfe, 0x41]));
    expect(await decodeDebugLog(value)).toEqual({ kind: "invalid", reason: "The log is not valid UTF-8" });
  });

  it("reports a browser without gzip decompression", async () => {
    expect(await decodeDebugLog(await field("a"), { decompressionStream: undefined })).toMatchObject({ kind: "decoded" });
    const original = globalThis.DecompressionStream;
    try {
      // @ts-expect-error simulating a platform without it
      delete globalThis.DecompressionStream;
      expect(await decodeDebugLog(await field("a"))).toEqual({ kind: "invalid", reason: "This browser cannot decompress gzip" });
    } finally {
      globalThis.DecompressionStream = original;
    }
  });

  it("is kept unchanged in the recorded response headers, also of an error response", async () => {
    const value = await field("ERROR something failed");
    const recorded: (string | undefined)[] = [];
    const { transport } = setup(
      { onExchange: (record) => recorded.push(record.outcome.kind === "response" ? record.outcome.headers["rpp-debug-log"] : undefined) },
      () => new Response(JSON.stringify({ type: "about:blank", status: 500 }), { status: 500, headers: { "Content-Type": "application/problem+json", "RPP-Debug-Log": value } }),
    );
    const response = await transport.send({ method: "GET", target: "a" });
    expect(recorded).toEqual([value]);
    expect(await decodeDebugLog(response.headers.get("RPP-Debug-Log"))).toMatchObject({ kind: "decoded", text: "ERROR something failed" });
  });
});
