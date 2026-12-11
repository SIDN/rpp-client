import { describe, expect, it } from "vitest";
import type { ExchangeRecord } from "@/rpp/client/diagnostics";
import type { Message } from "@/rpp/core/types/objects";
import { addRetrieved, exportCache, markAcknowledged } from "./messageCache";

const message = (id: string, extra: Record<string, unknown> = {}) =>
  ({ "@type": "message", id, status: "delivered", data: { "@type": "serviceNoticeMessage" }, ...extra }) as Message;

const record = (id: string, method = "GET"): ExchangeRecord => ({
  id,
  startedAt: "2026-01-01T00:00:00Z",
  durationMs: 1,
  request: { method, url: "https://rpp.example.test/messages", headers: { authorization: "[redacted]" }, body: undefined },
  outcome: { kind: "response", status: 200, statusText: "OK", url: "", redirected: false, headers: { "rpp-debug-log": ":AA==:" }, body: "[]", bodyTruncated: false },
});

describe("message cache", () => {
  it("keeps messages in the order read, with the exchange that carried them", () => {
    const cache = addRetrieved(addRetrieved([], [message("A"), message("B")], record("x1"), "t1"), [message("C")], record("x2"), "t2");
    expect(cache.map((entry) => entry.message.id)).toEqual(["A", "B", "C"]);
    expect(cache[0]?.exchanges.map((entry) => entry.id)).toEqual(["x1"]);
    expect(cache[2]).toMatchObject({ retrievedAt: "t2" });
  });

  it("updates a message read again, keeping its history and any acknowledgement", () => {
    let cache = addRetrieved([], [message("A")], record("x1"), "t1");
    cache = markAcknowledged(cache, "A", record("x2", "DELETE"), "t2");
    cache = addRetrieved(cache, [message("A", { unknownMember: 1 })], record("x3"), "t3");
    expect(cache).toHaveLength(1);
    expect(cache[0]).toMatchObject({ acknowledgedAt: "t2", retrievedAt: "t3", message: { unknownMember: 1 } });
    expect(cache[0]?.exchanges.map((entry) => entry.id)).toEqual(["x1", "x2", "x3"]);
  });

  it("marks only the message named, and adds no exchange twice", () => {
    let cache = addRetrieved([], [message("A"), message("B")], record("x1"), "t1");
    cache = markAcknowledged(cache, "B", record("x1"), "t2");
    expect(cache[0]?.acknowledgedAt).toBeUndefined();
    expect(cache[1]?.exchanges).toHaveLength(1);
    expect(markAcknowledged(cache, "Z", undefined, "t3")).toEqual(cache);
  });

  it("exports the messages and their redacted exchanges as JSON", () => {
    const cache = addRetrieved([], [message("A")], record("x1"), "t1");
    const exported = JSON.parse(exportCache(cache, "now")) as { exportedAt: string; messages: unknown[] };
    expect(exported.exportedAt).toBe("now");
    expect(exported.messages).toEqual(JSON.parse(JSON.stringify(cache)));
    expect(JSON.stringify(exported)).toContain("[redacted]");
  });
});
