/** DNS-over-HTTPS endpoint with a JSON API; browsers cannot query DNS directly. */
export const DEFAULT_DOH_ENDPOINT = "https://cloudflare-dns.com/dns-query";

export interface DohOptions {
  fetch?: typeof fetch;
  endpoint?: string;
  signal?: AbortSignal;
}

export interface DohAnswer {
  /** The DNS response code. */
  status: unknown;
  answers: unknown;
  /** Whether the resolver validated the answer with DNSSEC. */
  authenticated: boolean;
}

/** Asks the DoH endpoint for one record type. `observe` sees the request address and HTTP status as soon as they are known. */
export async function queryDoh(
  name: string,
  type: string,
  options: DohOptions,
  observe?: (info: { url?: string; httpStatus?: number }) => void,
): Promise<DohAnswer> {
  const doFetch = options.fetch ?? fetch;
  const url = new URL(options.endpoint ?? DEFAULT_DOH_ENDPOINT);
  url.searchParams.set("name", name.replace(/\.$/, ""));
  url.searchParams.set("type", type);
  observe?.({ url: url.toString() });

  const response = await doFetch(url, { headers: { Accept: "application/dns-json" }, credentials: "omit", signal: options.signal });
  observe?.({ httpStatus: response.status });
  if (!response.ok) throw new Error(`The DNS lookup answered with HTTP status ${response.status}`);
  const body: unknown = await response.json();
  if (typeof body !== "object" || body === null) throw new Error("The DNS lookup did not return a usable answer");
  const { Status: status, Answer: answers, AD: ad } = body as { Status?: unknown; Answer?: unknown; AD?: unknown };
  return { status, answers, authenticated: ad === true };
}
