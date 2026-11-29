import { DEFAULT_DOH_ENDPOINT } from "./lookupPort";

const DNSKEY_RR_TYPE = 48;
/** RFC 4034 section 2.1.1: bit 15 of the flags marks a secure entry point (a KSK). */
const SEP_FLAG = 1;

export interface DnskeyRecord {
  flags: string;
  protocol: string;
  algorithm: string;
  publicKey: string;
}

export interface DnskeyLookupResult {
  keys: DnskeyRecord[];
  /** Whether the resolver says it validated the answer (the AD bit). */
  authenticated: boolean;
  /** True when no key has the secure entry point flag and all keys are returned. */
  allKeys: boolean;
}

function parseData(data: string): DnskeyRecord | undefined {
  const wire = /^\\#\s+\d+\s+([0-9a-fA-F\s]*)$/.exec(data);
  if (wire) {
    const hex = (wire[1] ?? "").replace(/\s+/g, "");
    if (hex.length < 10 || hex.length % 2 !== 0 || /[^0-9a-f]/i.test(hex)) return undefined;
    const bytes = Uint8Array.from(hex.match(/../g) ?? [], (pair) => parseInt(pair, 16));
    return {
      flags: String(((bytes[0] ?? 0) << 8) | (bytes[1] ?? 0)),
      protocol: String(bytes[2]),
      algorithm: String(bytes[3]),
      publicKey: btoa(String.fromCharCode(...bytes.subarray(4))),
    };
  }
  const match = /^\s*(\d+)\s+(\d+)\s+(\d+)\s+(\S[\s\S]*)$/.exec(data);
  // The key may be split over several words in presentation format.
  return match ? { flags: match[1] ?? "", protocol: match[2] ?? "", algorithm: match[3] ?? "", publicKey: (match[4] ?? "").replace(/\s+/g, "") } : undefined;
}

/** What a lookup did, for a debug log. The query goes to a public resolver, so nothing in it is secret. */
export interface DnskeyTrace {
  url: string;
  /** Absent when no answer came. */
  httpStatus: number | undefined;
  /** The DNS response code of the JSON answer. */
  rcode: unknown;
  authenticated: boolean | undefined;
  /** The Answer section as the resolver returned it. */
  answers: unknown;
  durationMs: number;
  /** Absent when the lookup went well. */
  error: string | undefined;
  /** How many keys were kept. */
  keys: number;
}

/**
 * Looks up the DNSKEY records at the apex of a zone through DNS-over-HTTPS (JSON API). The resolver gets them from the
 * zone's authoritative servers; a browser cannot ask those directly. Keys with the secure entry point flag are returned,
 * or all keys when none has it. Rejects when the lookup fails or the zone has no DNSKEY records.
 */
export async function lookupDnskeys(
  domain: string,
  options: { fetch?: typeof fetch; endpoint?: string; signal?: AbortSignal; trace?: (trace: DnskeyTrace) => void } = {},
): Promise<DnskeyLookupResult> {
  const started = performance.now();
  const trace: DnskeyTrace = { url: "", httpStatus: undefined, rcode: undefined, authenticated: undefined, answers: undefined, durationMs: 0, error: undefined, keys: 0 };
  try {
    const result = await query(domain, options, trace);
    trace.keys = result.keys.length;
    return result;
  } catch (error) {
    trace.error = error instanceof Error ? error.message : String(error);
    throw error;
  } finally {
    trace.durationMs = Math.round(performance.now() - started);
    options.trace?.(trace);
  }
}

async function query(
  domain: string,
  options: { fetch?: typeof fetch; endpoint?: string; signal?: AbortSignal },
  trace: DnskeyTrace,
): Promise<DnskeyLookupResult> {
  const doFetch = options.fetch ?? fetch;
  const url = new URL(options.endpoint ?? DEFAULT_DOH_ENDPOINT);
  url.searchParams.set("name", domain.replace(/\.$/, ""));
  url.searchParams.set("type", "DNSKEY");

  trace.url = url.toString();
  const response = await doFetch(url, { headers: { Accept: "application/dns-json" }, credentials: "omit", signal: options.signal });
  trace.httpStatus = response.status;
  if (!response.ok) throw new Error(`The DNS lookup answered with HTTP status ${response.status}`);
  const body: unknown = await response.json();
  if (typeof body !== "object" || body === null) throw new Error("The DNS lookup did not return a usable answer");
  const { Status: status, Answer: answers, AD: ad } = body as { Status?: unknown; Answer?: unknown; AD?: unknown };
  trace.rcode = status;
  trace.authenticated = ad === true;
  trace.answers = answers;
  if (status !== 0 && status !== 3) throw new Error(`The DNS lookup failed with response code ${String(status)}`);

  const all = (Array.isArray(answers) ? (answers as { type?: unknown; data?: unknown }[]) : [])
    .filter((answer) => answer.type === DNSKEY_RR_TYPE && typeof answer.data === "string")
    .map((answer) => parseData(answer.data as string))
    .filter((key): key is DnskeyRecord => key !== undefined);
  if (all.length === 0) throw new Error("NO_DNSKEY");
  const entry = all.filter((key) => (Number(key.flags) & SEP_FLAG) !== 0);
  return { keys: entry.length > 0 ? entry : all, authenticated: ad === true, allKeys: entry.length === 0 };
}
