import { useCallback, useSyncExternalStore } from "react";
import { useConnection } from "@/app/connection-context";
import { draftKey, useDraftStore } from "@/app/draft-context";
import type { MessageCache } from "@/application/messages/messageCache";

const EMPTY: MessageCache = [];

/**
 * The messages a bulk read kept, for the connection. They live in the in-memory draft store, so they survive leaving
 * the screen and are dropped with the connection; nothing is written to browser storage.
 */
export function useMessageCache(): { cache: MessageCache; update(change: (cache: MessageCache) => MessageCache): void } {
  const { session } = useConnection();
  const store = useDraftStore();
  const key = draftKey(session?.id, "messages:cache");
  const subscribe = useCallback((listener: () => void) => store.subscribe(key, listener), [store, key]);
  const cache = useSyncExternalStore(subscribe, () => (store.get(key) as MessageCache | undefined) ?? EMPTY);
  // Reads the store when called, so changes reported one after another during a run build on each other.
  const update = useCallback(
    (change: (current: MessageCache) => MessageCache) => store.set(key, change((store.get(key) as MessageCache | undefined) ?? EMPTY)),
    [store, key],
  );
  return { cache, update };
}
