/**
 * Where the JSON Schema of a bundled extension can be downloaded from.
 *
 * A GitHub `blob` page returns HTML, so it is mapped to the raw file. Any other https address is used as given.
 * Returns `undefined` for anything else.
 */
export function extensionSchemaUrl(schemaId: string): string | undefined {
  let url: URL;
  try {
    url = new URL(schemaId);
  } catch {
    return undefined;
  }
  if (url.protocol !== "https:") return undefined;
  if (url.hostname === "github.com") {
    const match = /^\/([^/]+)\/([^/]+)\/blob\/(.+)$/.exec(url.pathname);
    return match ? `https://raw.githubusercontent.com/${match[1]}/${match[2]}/${match[3]}` : undefined;
  }
  return url.href;
}

export type ExtensionSchemaResult =
  | { readonly status: "loaded"; readonly url: string; readonly document: unknown }
  | { readonly status: "failed"; readonly url: string | undefined; readonly reason: string };

/**
 * Downloads the extension's JSON Schema. The address comes from the client's own module, never from a server.
 * No credentials are sent and the response is only parsed as data.
 */
export async function fetchExtensionSchema(schemaId: string, signal?: AbortSignal): Promise<ExtensionSchemaResult> {
  const url = extensionSchemaUrl(schemaId);
  if (url === undefined) return { status: "failed", url, reason: "No https address to download the schema from." };
  try {
    const response = await fetch(url, { signal, credentials: "omit", redirect: "error", headers: { Accept: "application/json" } });
    if (!response.ok) return { status: "failed", url, reason: `HTTP ${response.status}` };
    return { status: "loaded", url, document: JSON.parse(await response.text()) as unknown };
  } catch (error) {
    if (signal?.aborted) throw error;
    return { status: "failed", url, reason: error instanceof SyntaxError ? "The response is not valid JSON." : error instanceof Error ? error.message : "Unknown error" };
  }
}
