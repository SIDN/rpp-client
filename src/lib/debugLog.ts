/** One thing the client did that is not an RPP request, kept for the console at the bottom of the screen. */
export interface DebugEntry {
  /** Rises with every entry, also after the log was cleared. */
  seq: number;
  /** ISO 8601, client clock. */
  at: string;
  /** What produced the entry, such as `dns`. */
  source: string;
  /** One line. */
  summary: string;
  /** Pretty-printed detail; never holds secrets. */
  details: string | undefined;
}

/** In-memory, bounded history of debug entries; shaped for `useSyncExternalStore`. */
export interface DebugLog {
  add(entry: Omit<DebugEntry, "seq" | "at">): void;
  /** Oldest first. */
  entries(): readonly DebugEntry[];
  subscribe(listener: () => void): () => void;
  clear(): void;
}

export function createDebugLog(capacity = 200): DebugLog {
  let entries: readonly DebugEntry[] = [];
  let sequence = 0;
  const listeners = new Set<() => void>();
  const notify = () => listeners.forEach((listener) => listener());
  return {
    add(entry) {
      entries = [...entries, { ...entry, seq: ++sequence, at: new Date().toISOString() }].slice(-capacity);
      notify();
    },
    entries: () => entries,
    subscribe(listener) {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
    clear() {
      entries = [];
      notify();
    },
  };
}

/** The client's debug log. Only written to while debug mode is on. */
export const debugLog = createDebugLog();
