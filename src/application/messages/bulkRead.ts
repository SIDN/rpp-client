import type { ExchangeLog, ExchangeRecord } from "@/rpp/client/diagnostics";
import type { Message } from "@/rpp/core/types/objects";
import type { RppClient } from "@/rpp/operations/RppClient";
import type { ResponseMeta } from "@/rpp/operations/types";
import { asMessages } from "./messages";

/*
 * Reading many messages from a queue that returns one per Retrieve (core §16.10.1).
 *
 * A server that follows the message lifecycle (core §16.10) marks a retrieved message `delivered` and returns the next
 * queued one to the next Retrieve, so a client can read ahead without acknowledging. In the EPP Compatibility Profile the
 * messages "remain in the queued state" and every Retrieve returns the same, oldest message until it is acknowledged: the
 * queue can only be read through by acknowledging, which removes each message from the server. The status of the first
 * message read tells the two apart; a status that is neither is treated like `queued`, so nothing is acknowledged
 * without the person's consent.
 */

/** One step of the queue: what a Retrieve or an Acknowledge got, with its exchange record when there was a server. */
export interface QueueStep {
  exchange: ExchangeRecord | undefined;
  /** Undefined only for a queue this client makes up. */
  meta: ResponseMeta | undefined;
}

/** The two requests of the message queue that a bulk read needs. */
export interface MessageQueue {
  retrieve(types: readonly string[], signal: AbortSignal): Promise<QueueStep & { messages: Message[] }>;
  acknowledge(id: string, signal: AbortSignal): Promise<QueueStep>;
}

/** How the server treats a retrieved message, by the statuses of the first ones read. */
export type QueueMode = "delivered" | "queued" | "undetermined";

export function queueModeOf(messages: readonly Message[]): QueueMode {
  const statuses = messages.map((message) => message.status);
  if (statuses.some((status) => status === "queued")) return "queued";
  if (statuses.length > 0 && statuses.every((status) => status === "delivered")) return "delivered";
  return "undetermined";
}

export type BulkStop =
  /** As many messages as asked for were read. */
  | { reason: "count" }
  /** The server returned no message. */
  | { reason: "empty" }
  /** The server returned a message again that this run had read (or acknowledged) already. */
  | { reason: "repeated"; id: string }
  /** The queue cannot be read on without acknowledging; `pending` were read and are not acknowledged. */
  | { reason: "needs-confirmation"; mode: Exclude<QueueMode, "delivered">; pending: readonly Message[] };

export interface BulkReadResult {
  /** Messages retrieved in this run, including those carried over. */
  read: number;
  acknowledged: number;
  stop: BulkStop;
  /** Of the last response; undefined only for a queue this client makes up. */
  meta: ResponseMeta | undefined;
}

export interface BulkReadOptions {
  types: readonly string[];
  /** How many messages to read at most. */
  count: number;
  /**
   * `auto` reads the first message and goes on without acknowledging when the server marks it delivered, and stops to
   * ask otherwise. `acknowledge` acknowledges every message read, starting with `carryOver`.
   */
  acknowledge: "auto" | "acknowledge";
  /** Messages read before and not acknowledged, such as those of a run that stopped to ask. */
  carryOver?: readonly Message[];
  signal: AbortSignal;
  onRetrieved(messages: readonly Message[], exchange: ExchangeRecord | undefined): void;
  onAcknowledged(id: string, exchange: ExchangeRecord | undefined): void;
}

const idOf = (message: Message): string => (typeof message.id === "string" ? message.id : "");

/**
 * Reads up to `count` messages, one Retrieve after another. Every request is reported as it completes, so what was read
 * is kept even when a later request fails (the error is thrown) or the run is stopped (the abort is thrown).
 */
export async function bulkRead(queue: MessageQueue, options: BulkReadOptions): Promise<BulkReadResult> {
  const { signal } = options;
  const retrieve = async () => {
    signal.throwIfAborted();
    const step = await queue.retrieve(options.types, signal);
    meta = step.meta ?? meta;
    return step;
  };
  let meta: ResponseMeta | undefined;
  let read = options.carryOver?.length ?? 0;

  if (options.acknowledge === "auto") {
    const first = await retrieve();
    if (first.messages.length === 0) return { read, acknowledged: 0, stop: { reason: "empty" }, meta };
    options.onRetrieved(first.messages, first.exchange);
    read += first.messages.length;
    const mode = queueModeOf(first.messages);
    if (mode !== "delivered") return { read, acknowledged: 0, stop: { reason: "needs-confirmation", mode, pending: first.messages }, meta };

    const seen = new Set(first.messages.map(idOf));
    while (read < options.count) {
      const step = await retrieve();
      if (step.messages.length === 0) return { read, acknowledged: 0, stop: { reason: "empty" }, meta };
      const repeated = step.messages.find((message) => seen.has(idOf(message)));
      if (repeated) return { read, acknowledged: 0, stop: { reason: "repeated", id: idOf(repeated) }, meta };
      options.onRetrieved(step.messages, step.exchange);
      step.messages.forEach((message) => seen.add(idOf(message)));
      read += step.messages.length;
    }
    return { read, acknowledged: 0, stop: { reason: "count" }, meta };
  }

  const done = new Set<string>();
  let pending: readonly Message[] = options.carryOver ?? [];
  for (;;) {
    for (const message of pending) {
      if (done.size >= options.count) return { read, acknowledged: done.size, stop: { reason: "count" }, meta };
      signal.throwIfAborted();
      const id = idOf(message);
      const step = await queue.acknowledge(id, signal);
      meta = step.meta ?? meta;
      done.add(id);
      options.onAcknowledged(id, step.exchange);
    }
    if (done.size >= options.count) return { read, acknowledged: done.size, stop: { reason: "count" }, meta };
    const step = await retrieve();
    if (step.messages.length === 0) return { read, acknowledged: done.size, stop: { reason: "empty" }, meta };
    // A message acknowledged in this run must be gone; acknowledging it again would loop for ever.
    const repeated = step.messages.find((message) => done.has(idOf(message)));
    if (repeated) return { read, acknowledged: done.size, stop: { reason: "repeated", id: idOf(repeated) }, meta };
    options.onRetrieved(step.messages, step.exchange);
    read += step.messages.length;
    pending = step.messages;
  }
}

/**
 * Acknowledges the messages one after another (DELETE, core §16.10.2), stopping at the first failure, which is thrown
 * after the ones before it were reported.
 */
export async function acknowledgeAll(
  queue: MessageQueue,
  ids: readonly string[],
  options: { signal: AbortSignal; onAcknowledged(id: string, exchange: ExchangeRecord | undefined): void },
): Promise<{ acknowledged: number; meta: ResponseMeta | undefined }> {
  let meta: ResponseMeta | undefined;
  for (const id of ids) {
    options.signal.throwIfAborted();
    const step = await queue.acknowledge(id, options.signal);
    meta = step.meta ?? meta;
    options.onAcknowledged(id, step.exchange);
  }
  return { acknowledged: ids.length, meta };
}

/** The queue of the server, with the exchange record of every request copied from the session's log right away. */
export function createServerQueue(client: RppClient, exchanges: ExchangeLog): MessageQueue {
  const recordOf = (id: string) => exchanges.entries().find((record) => record.id === id);
  return {
    async retrieve(types, signal) {
      const result = await client.messages.query({ signal, ...(types.length > 0 && { types }) });
      return { messages: asMessages(result.data), exchange: recordOf(result.meta.exchangeId), meta: result.meta };
    },
    async acknowledge(id, signal) {
      const result = await client.messages.acknowledge(id, { signal });
      return { exchange: recordOf(result.meta.exchangeId), meta: result.meta };
    },
  };
}
