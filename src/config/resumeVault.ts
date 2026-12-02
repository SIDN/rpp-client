import { z } from "zod";
import { parseProfile, type ConnectionProfile } from "@/config/connectionProfile";

/**
 * Keeps one connection, password included, so a reloaded page can pick it up again without asking.
 *
 * The password is encrypted with AES-GCM. The key is a non-extractable `CryptoKey` in IndexedDB, so script cannot read
 * its bytes; the ciphertext is in `sessionStorage`, which is gone when the tab closes. This keeps the password out of
 * plain sight in browser storage, but it is not safe against XSS: script running in this page could still ask the
 * browser to decrypt. The entry therefore also expires after an idle time and is wiped on disconnect.
 */

const RECORD_KEY = "rpp-client.resume";
const USED_KEY = "rpp-client.resume.used";
const DB_NAME = "rpp-client";
const STORE = "keys";
const KEY_ID = "resume";

const recordSchema = z.object({ iv: z.string(), data: z.string() });
const payloadSchema = z.object({ profile: z.unknown(), password: z.string().optional() });

export interface ResumableConnection {
  profile: ConnectionProfile;
  password: string | undefined;
}

const toBase64 = (bytes: Uint8Array) => btoa(String.fromCharCode(...bytes));
const fromBase64 = (text: string) => Uint8Array.from(atob(text), (c) => c.charCodeAt(0));

function openDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open(DB_NAME, 1);
    request.onupgradeneeded = () => request.result.createObjectStore(STORE);
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
}

async function withStore<T>(mode: IDBTransactionMode, run: (store: IDBObjectStore) => IDBRequest<T>): Promise<T> {
  const db = await openDb();
  try {
    return await new Promise<T>((resolve, reject) => {
      const request = run(db.transaction(STORE, mode).objectStore(STORE));
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => reject(request.error);
    });
  } finally {
    db.close();
  }
}

async function freshKey(): Promise<CryptoKey> {
  const key = await crypto.subtle.generateKey({ name: "AES-GCM", length: 256 }, false, ["encrypt", "decrypt"]);
  await withStore("readwrite", (store) => store.put(key, KEY_ID));
  return key;
}

async function storedKey(): Promise<CryptoKey | undefined> {
  return (await withStore<CryptoKey | undefined>("readonly", (store) => store.get(KEY_ID))) ?? undefined;
}

/** Forgets the connection: the ciphertext, the time of last use and the key. */
export async function clearResumable(): Promise<void> {
  try {
    sessionStorage.removeItem(RECORD_KEY);
    sessionStorage.removeItem(USED_KEY);
    await withStore("readwrite", (store) => store.delete(KEY_ID));
  } catch {
    // Without storage there is nothing kept.
  }
}

/** Keeps the connection for the rest of this tab's life. Returns false when the browser cannot keep it safely. */
export async function saveResumable(connection: ResumableConnection): Promise<boolean> {
  try {
    const key = await freshKey();
    const iv = crypto.getRandomValues(new Uint8Array(12));
    const plain = new TextEncoder().encode(JSON.stringify({ profile: connection.profile, password: connection.password }));
    const data = new Uint8Array(await crypto.subtle.encrypt({ name: "AES-GCM", iv }, key, plain));
    sessionStorage.setItem(RECORD_KEY, JSON.stringify({ iv: toBase64(iv), data: toBase64(data) }));
    markResumableUsed();
    return true;
  } catch {
    await clearResumable();
    return false;
  }
}

/** Records that the connection was used just now, which postpones its expiry. */
export function markResumableUsed(now: number = Date.now()): void {
  try {
    sessionStorage.setItem(USED_KEY, String(now));
  } catch {
    // The connection still works; it may expire sooner after a reload.
  }
}

/** When the kept connection was last used, if there is one. */
export function resumableLastUsed(): number | undefined {
  try {
    const used = Number(sessionStorage.getItem(USED_KEY));
    return sessionStorage.getItem(RECORD_KEY) !== null && Number.isFinite(used) && used > 0 ? used : undefined;
  } catch {
    return undefined;
  }
}

/** The kept connection, unless it has been idle for longer than `maxIdleMs` or cannot be read; those are wiped. */
export async function loadResumable(maxIdleMs: number, now: number = Date.now()): Promise<ResumableConnection | undefined> {
  const used = resumableLastUsed();
  if (used === undefined) return undefined;
  try {
    if (now - used > maxIdleMs) throw new Error("idle");
    const record = recordSchema.parse(JSON.parse(sessionStorage.getItem(RECORD_KEY) ?? ""));
    const key = await storedKey();
    if (!key) throw new Error("no key");
    const plain = await crypto.subtle.decrypt({ name: "AES-GCM", iv: fromBase64(record.iv) }, key, fromBase64(record.data));
    const payload = payloadSchema.parse(JSON.parse(new TextDecoder().decode(plain)));
    const profile = parseProfile(payload.profile);
    if (!profile || (profile.auth.type === "basic" && !payload.password)) throw new Error("invalid");
    return { profile, password: payload.password };
  } catch {
    await clearResumable();
    return undefined;
  }
}
