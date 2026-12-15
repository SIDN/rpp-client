import type { ExchangeRecord } from "@/rpp/client/diagnostics";
import type { Message } from "@/rpp/core/types/objects";

/**
 * A message as this client keeps it after a bulk read: what the server sent, and the redacted exchanges that carried it
 * (with the server's debug log, when the response had one). Once a message is acknowledged it is gone from the server,
 * and this copy is all there is; it is kept in memory for the connection only.
 */
export interface CachedMessage {
  message: Message;
  /** When the client last received it. */
  retrievedAt: string;
  /** Set once the server accepted the acknowledgement: the message is no longer on the server. */
  acknowledgedAt?: string;
  /** The exchanges of its retrieval and acknowledgement, in order; copied so they outlive the bounded exchange log. */
  exchanges: readonly ExchangeRecord[];
}

export type MessageCache = readonly CachedMessage[];

const idOf = (message: Message): string => (typeof message.id === "string" ? message.id : "");

const withExchange = (exchanges: readonly ExchangeRecord[], exchange: ExchangeRecord | undefined) =>
  exchange === undefined || exchanges.some((record) => record.id === exchange.id) ? exchanges : [...exchanges, exchange];

/** Adds the messages of one response, in order. A message already kept takes the newer copy and keeps its history. */
export function addRetrieved(cache: MessageCache, messages: readonly Message[], exchange: ExchangeRecord | undefined, at: string): MessageCache {
  let next = [...cache];
  for (const message of messages) {
    const id = idOf(message);
    const index = id === "" ? -1 : next.findIndex((entry) => idOf(entry.message) === id);
    if (index === -1) {
      next = [...next, { message, retrievedAt: at, exchanges: exchange ? [exchange] : [] }];
    } else {
      const entry = next[index] as CachedMessage;
      next[index] = { ...entry, message, retrievedAt: at, exchanges: withExchange(entry.exchanges, exchange) };
    }
  }
  return next;
}

/** Marks a kept message as acknowledged at the server; an identifier not kept leaves the cache as it is. */
export function markAcknowledged(cache: MessageCache, id: string, exchange: ExchangeRecord | undefined, at: string): MessageCache {
  return cache.map((entry) =>
    idOf(entry.message) === id ? { ...entry, acknowledgedAt: at, exchanges: withExchange(entry.exchanges, exchange) } : entry,
  );
}

export const cachedId = (entry: CachedMessage): string => idOf(entry.message);

/** The cache as a JSON document to download: the messages, when they were received and acknowledged, and their exchanges. */
export function exportCache(cache: MessageCache, exportedAt: string): string {
  return JSON.stringify(
    {
      exportedAt,
      note: "Messages read by the RPP client. Exchanges are redacted as recorded; acknowledged messages are no longer on the server.",
      messages: cache,
    },
    null,
    2,
  );
}
