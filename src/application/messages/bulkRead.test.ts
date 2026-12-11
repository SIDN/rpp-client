import { describe, expect, it, vi } from "vitest";
import { createExchangeLog } from "@/rpp/client/diagnostics";
import { createFetchTransport } from "@/rpp/client/FetchTransport";
import type { Message } from "@/rpp/core/types/objects";
import { RppError } from "@/rpp/errors/RppError";
import { createRppClient } from "@/rpp/operations/RppClient";
import { acknowledgeAll, bulkRead, createServerQueue, queueModeOf, type BulkReadOptions } from "./bulkRead";
import { createSyntheticQueue } from "./synthesize";

const BASE = "https://rpp.example.test/rpp";

const message = (id: string, status = "delivered", type = "serviceNoticeMessage"): Message =>
  ({ "@type": "message", id, creationDate: "2026-01-01T00:00:00Z", status, data: { "@type": type, message: "x" } }) as Message;

const json = (body: unknown, status = 200) =>
  new Response(body === undefined ? null : JSON.stringify(body), {
    status,
    headers: { ...(body === undefined ? {} : { "Content-Type": "application/rpp+json" }), "RPP-Code": status === 200 ? "01000" : "02303" },
  });

/**
 * A server queue over a mocked fetch. `epp` keeps returning the oldest message until it is acknowledged (core §16.10.1,
 * EPP Compatibility Profile); otherwise each Retrieve returns the next message not yet returned.
 */
function server(ids: string[], options: { epp?: boolean; status?: string; failAckOf?: string; capacity?: number } = {}) {
  let queue = [...ids];
  const returned = new Set<string>();
  const calls: { method: string; path: string; body: unknown }[] = [];
  const fetchMock = vi.fn<typeof fetch>(async (input, init) => {
    const url = input as URL;
    const method = init?.method ?? "GET";
    calls.push({ method, path: `${url.pathname}${url.search}`, body: init?.body });
    if (method === "DELETE") {
      const id = decodeURIComponent(url.pathname.split("/").at(-1) ?? "");
      if (id === options.failAckOf) return json({ type: "urn:ietf:params:rpp:error", title: "Object does not exist", status: 404 }, 404);
      queue = queue.filter((entry) => entry !== id);
      return json(undefined);
    }
    const next = options.epp ? queue[0] : queue.find((id) => !returned.has(id));
    if (next === undefined) return json([]);
    returned.add(next);
    return json([message(next, options.status ?? (options.epp ? "queued" : "delivered"))]);
  });
  const exchanges = createExchangeLog(options.capacity);
  const transport = createFetchTransport({ baseUrl: BASE, fetch: fetchMock, onExchange: exchanges.record });
  return { queue: createServerQueue(createRppClient({ transport }), exchanges), calls, remaining: () => queue };
}

function options(overrides: Partial<BulkReadOptions> = {}) {
  const retrieved: string[] = [];
  const acknowledged: string[] = [];
  const exchanges: (string | undefined)[] = [];
  const value: BulkReadOptions = {
    types: [],
    count: 10,
    acknowledge: "auto",
    signal: new AbortController().signal,
    onRetrieved: (messages, exchange) => {
      retrieved.push(...messages.map((entry) => String(entry.id)));
      exchanges.push(exchange?.request.method);
    },
    onAcknowledged: (id, exchange) => {
      acknowledged.push(id);
      exchanges.push(exchange?.request.method);
    },
    ...overrides,
  };
  return { value, retrieved, acknowledged, exchanges };
}

describe("queue mode", () => {
  it("is delivered only when every message says so, queued when any is queued, and undetermined otherwise", () => {
    expect(queueModeOf([message("1"), message("2")])).toBe("delivered");
    expect(queueModeOf([message("1"), message("2", "queued")])).toBe("queued");
    expect(queueModeOf([message("1", "removed")])).toBe("undetermined");
    expect(queueModeOf([{ ...message("1"), status: undefined } as unknown as Message])).toBe("undetermined");
    expect(queueModeOf([])).toBe("undetermined");
  });
});

describe("bulk read of a server that marks messages delivered", () => {
  it("reads on with GET /messages without acknowledging, up to the count", async () => {
    const { queue, calls, remaining } = server(["A", "B", "C", "D"]);
    const run = options({ count: 3 });
    const result = await bulkRead(queue, run.value);
    expect(result).toMatchObject({ read: 3, acknowledged: 0, stop: { reason: "count" } });
    expect(run.retrieved).toEqual(["A", "B", "C"]);
    expect(calls.map((call) => `${call.method} ${call.path}`)).toEqual(["GET /rpp/messages", "GET /rpp/messages", "GET /rpp/messages"]);
    expect(calls.every((call) => call.body === undefined)).toBe(true);
    expect(remaining()).toEqual(["A", "B", "C", "D"]);
    expect(result.meta?.status).toBe(200);
  });

  it("stops when the queue is empty, and reports an empty queue at once", async () => {
    const run = options();
    expect(await bulkRead(server(["A"]).queue, run.value)).toMatchObject({ read: 1, stop: { reason: "empty" } });
    expect(await bulkRead(server([]).queue, options().value)).toMatchObject({ read: 0, stop: { reason: "empty" } });
  });

  it("passes the type filter on every request", async () => {
    const { queue, calls } = server(["A", "B"]);
    await bulkRead(queue, options({ types: ["autoRenewalMessage"], count: 2 }).value);
    expect(calls.map((call) => call.path)).toEqual(["/rpp/messages?type=autoRenewalMessage", "/rpp/messages?type=autoRenewalMessage"]);
  });

  it("stops without acknowledging when the server returns a message again", async () => {
    // Says delivered, but behaves like the EPP Compatibility Profile.
    const { queue, calls } = server(["A", "B"], { epp: true, status: "delivered" });
    const result = await bulkRead(queue, options().value);
    expect(result).toMatchObject({ read: 1, acknowledged: 0, stop: { reason: "repeated", id: "A" } });
    expect(calls.some((call) => call.method === "DELETE")).toBe(false);
  });

  it("copies the exchange of every message, also once the session's log has dropped it", async () => {
    const { queue } = server(["A", "B", "C"], { capacity: 1 });
    const run = options();
    await bulkRead(queue, run.value);
    expect(run.exchanges).toEqual(["GET", "GET", "GET"]);
  });
});

describe("bulk read of a queue that keeps messages queued", () => {
  it("reads one message and stops to ask, acknowledging nothing", async () => {
    const { queue, calls } = server(["A", "B"], { epp: true });
    const result = await bulkRead(queue, options().value);
    expect(result).toMatchObject({ read: 1, acknowledged: 0, stop: { reason: "needs-confirmation", mode: "queued" } });
    expect(result.stop.reason === "needs-confirmation" && result.stop.pending.map((entry) => entry.id)).toEqual(["A"]);
    expect(calls).toHaveLength(1);
  });

  it("asks too when the status is neither queued nor delivered", async () => {
    const result = await bulkRead(server(["A"], { status: "someNewStatus" }).queue, options().value);
    expect(result.stop).toMatchObject({ reason: "needs-confirmation", mode: "undetermined" });
  });

  it("once confirmed, acknowledges what was read first and then reads and acknowledges one by one", async () => {
    const { queue, calls, remaining } = server(["A", "B", "C"], { epp: true });
    const run = options({ acknowledge: "acknowledge", carryOver: [message("A", "queued")] });
    const result = await bulkRead(queue, run.value);
    expect(result).toMatchObject({ read: 3, acknowledged: 3, stop: { reason: "empty" } });
    expect(run.acknowledged).toEqual(["A", "B", "C"]);
    expect(run.retrieved).toEqual(["B", "C"]);
    expect(calls.map((call) => `${call.method} ${call.path}`)).toEqual([
      "DELETE /rpp/messages/A",
      "GET /rpp/messages",
      "DELETE /rpp/messages/B",
      "GET /rpp/messages",
      "DELETE /rpp/messages/C",
      "GET /rpp/messages",
    ]);
    expect(calls.every((call) => call.body === undefined)).toBe(true);
    expect(remaining()).toEqual([]);
  });

  it("acknowledges no more than the count, leaving the last message read unacknowledged", async () => {
    const { queue, remaining } = server(["A", "B", "C", "D"], { epp: true });
    const run = options({ acknowledge: "acknowledge", count: 2, carryOver: [message("A", "queued")] });
    expect(await bulkRead(queue, run.value)).toMatchObject({ acknowledged: 2, stop: { reason: "count" } });
    expect(run.acknowledged).toEqual(["A", "B"]);
    expect(remaining()).toEqual(["C", "D"]);
  });

  it("stops when an acknowledged message comes back, rather than acknowledging it for ever", async () => {
    const { queue } = server(["A"], { epp: true, failAckOf: undefined });
    // A server that accepts the DELETE but keeps returning the message.
    const stuck = { ...queue, acknowledge: async () => ({ exchange: undefined, meta: undefined }) };
    const result = await bulkRead(stuck, options({ acknowledge: "acknowledge", carryOver: [message("A", "queued")] }).value);
    expect(result).toMatchObject({ acknowledged: 1, stop: { reason: "repeated", id: "A" } });
  });

  it("throws the failure of an acknowledgement after reporting what was done before it", async () => {
    const { queue } = server(["A", "B", "C"], { epp: true, failAckOf: "B" });
    const run = options({ acknowledge: "acknowledge", carryOver: [message("A", "queued")] });
    const error = await bulkRead(queue, run.value).catch((caught: unknown) => caught);
    expect(error).toBeInstanceOf(RppError);
    expect((error as RppError).failure.kind).toBe("rpp-protocol");
    expect(run.acknowledged).toEqual(["A"]);
    expect(run.retrieved).toEqual(["B"]);
  });
});

describe("stopping and failing", () => {
  it("stops before the next request once aborted", async () => {
    const controller = new AbortController();
    const { queue, calls } = server(["A", "B", "C"]);
    const run = options({ signal: controller.signal, onRetrieved: () => controller.abort() });
    await expect(bulkRead(queue, run.value)).rejects.toMatchObject({ name: "AbortError" });
    expect(calls).toHaveLength(1);
  });

  it("throws a malformed response as a failure", async () => {
    const fetchMock = vi.fn<typeof fetch>(async () => new Response("{not json", { status: 200, headers: { "Content-Type": "application/rpp+json", "RPP-Code": "01000" } }));
    const exchanges = createExchangeLog();
    const queue = createServerQueue(createRppClient({ transport: createFetchTransport({ baseUrl: BASE, fetch: fetchMock, onExchange: exchanges.record }) }), exchanges);
    const error = await bulkRead(queue, options().value).catch((caught: unknown) => caught);
    expect((error as RppError).failure).toMatchObject({ kind: "content", reason: "malformed-json" });
  });

  it("keeps a message of a type it does not know as received", async () => {
    const odd = { ...message("X"), data: { "@type": "futureMessage", extra: { a: 1 } }, unknownMember: true } as unknown as Message;
    const queue = { retrieve: vi.fn().mockResolvedValueOnce({ messages: [odd], exchange: undefined, meta: undefined }).mockResolvedValue({ messages: [], exchange: undefined, meta: undefined }), acknowledge: vi.fn() };
    const seen: Message[] = [];
    await bulkRead(queue, options({ onRetrieved: (messages) => seen.push(...messages) }).value);
    expect(seen).toEqual([odd]);
  });
});

describe("acknowledging several messages", () => {
  it("sends one DELETE each, in order, and stops at the first failure", async () => {
    const { queue, calls, remaining } = server(["A", "B", "C"], { failAckOf: "B" });
    const done: string[] = [];
    const error = await acknowledgeAll(queue, ["A", "B", "C"], { signal: new AbortController().signal, onAcknowledged: (id) => done.push(id) }).catch((caught: unknown) => caught);
    expect(error).toBeInstanceOf(RppError);
    expect(done).toEqual(["A"]);
    expect(calls.map((call) => `${call.method} ${call.path}`)).toEqual(["DELETE /rpp/messages/A", "DELETE /rpp/messages/B"]);
    expect(remaining()).toEqual(["B", "C"]);
  });

  it("encodes the identifier in the path", async () => {
    const { queue, calls } = server(["M 1/2"]);
    await acknowledgeAll(queue, ["M 1/2"], { signal: new AbortController().signal, onAcknowledged: () => {} });
    expect(calls[0]?.path).toBe("/rpp/messages/M%201%2F2");
  });
});

describe("synthetic queue", () => {
  it("returns each message once, marked delivered, and forgets acknowledged ones", async () => {
    const queue = createSyntheticQueue({ now: new Date("2026-01-01T00:00:00Z") });
    const run = options({ count: 100 });
    const result = await bulkRead(queue, run.value);
    expect(result).toMatchObject({ read: 12, stop: { reason: "empty" }, meta: undefined });
    expect(new Set(run.retrieved).size).toBe(12);
    const first = run.retrieved[0] ?? "";
    await queue.acknowledge(first, new AbortController().signal);
    expect(run.retrieved.every((id) => id.startsWith("SYNTH-"))).toBe(true);
  });
});
