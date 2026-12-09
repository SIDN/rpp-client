/*
 * The debug log of a request, a convention of the ietf-rpp-api-epp-proxy-python server (its #294), not of RPP.
 *
 * - Request header `RPP-Debug`: a Structured Field List of tokens (RFC 9651 §3.1, §3.3.4), each a category of log the
 *   client asks for. The server maps categories to loggers by its configuration (by default `wire`, the exchanges with the
 *   registry, and `proxy`, everything it logs) and ignores the ones it does not know.
 * - Response header `RPP-Debug-Log`: a Structured Field Item, a Byte Sequence (§3.3.5) holding the gzip of the log lines
 *   joined by "\n", with the Boolean parameter `truncated` when the server cut the log to its size limit.
 *
 * The server sends the log only when its operator enabled it, and it is not advertised in discovery: a request that asks
 * for it may get none. The server redacts the registry protocols' secrets; the log may still hold personal data.
 */

export const DEBUG_REQUEST_HEADER = "RPP-Debug";
export const DEBUG_LOG_HEADER = "RPP-Debug-Log";

/** The categories the proxy configures by default. A server can configure others. */
export const DEFAULT_DEBUG_CATEGORIES = ["wire", "proxy"] as const;

// RFC 9651 §3.3.4: sf-token = ( ALPHA / "*" ) *( tchar / ":" / "/" )
const TOKEN = /^[A-Za-z*][!#$%&'*+\-.^_`|~0-9A-Za-z:/]*$/;

export const isStructuredFieldToken = (value: string): boolean => TOKEN.test(value);

/**
 * The `RPP-Debug` field value of the categories, each once and in order; undefined for none.
 * Throws TypeError for a category that is no token, since the server would ignore the whole field.
 */
export function buildDebugHeaderValue(categories: readonly string[]): string | undefined {
  const unique: string[] = [];
  for (const category of categories) {
    if (!isStructuredFieldToken(category)) throw new TypeError(`Debug log category is not a token: ${JSON.stringify(category)}`);
    if (!unique.includes(category)) unique.push(category);
  }
  return unique.length === 0 ? undefined : unique.join(", ");
}

export type DebugLogField =
  | { kind: "absent" }
  | { kind: "invalid"; reason: string }
  | { kind: "encoded"; bytes: Uint8Array; truncated: boolean };

type BareItem = boolean | number | string | Uint8Array | { token: string };

class ParseError extends Error {}

/** A strict parser of one Structured Field Item (RFC 9651 §4.2.3), enough for the parameters a server may add. */
class ItemParser {
  private index = 0;
  private readonly input: string;
  constructor(input: string) {
    this.input = input;
  }

  parseItem(): { value: BareItem; params: Map<string, BareItem> } {
    this.skip(" ");
    const value = this.bareItem();
    const params = this.parameters();
    this.skip(" ");
    if (this.index !== this.input.length) throw new ParseError(`Unexpected character at position ${this.index}`);
    return { value, params };
  }

  private peek(): string | undefined {
    return this.input[this.index];
  }

  private skip(chars: string): void {
    while (this.index < this.input.length && chars.includes(this.input[this.index] as string)) this.index++;
  }

  private bareItem(): BareItem {
    const char = this.peek();
    if (char === undefined) throw new ParseError("Empty field value");
    if (char === "-" || (char >= "0" && char <= "9")) return this.number();
    if (char === '"') return this.string();
    if (char === ":") return this.byteSequence();
    if (char === "?") return this.boolean();
    if (/[A-Za-z*]/.test(char)) return { token: this.match(/^[A-Za-z*][!#$%&'*+\-.^_`|~0-9A-Za-z:/]*/) };
    throw new ParseError(`Unsupported item at position ${this.index}`);
  }

  private match(pattern: RegExp): string {
    const found = pattern.exec(this.input.slice(this.index));
    if (!found) throw new ParseError(`Unexpected character at position ${this.index}`);
    this.index += found[0].length;
    return found[0];
  }

  private number(): number {
    const text = this.match(/^-?\d{1,15}(\.\d{1,3})?/);
    return Number(text);
  }

  private string(): string {
    this.index++;
    let result = "";
    for (;;) {
      const char = this.input[this.index++];
      if (char === undefined) throw new ParseError("Unterminated string");
      if (char === '"') return result;
      if (char === "\\") {
        const escaped = this.input[this.index++];
        if (escaped !== '"' && escaped !== "\\") throw new ParseError("Invalid escape in string");
        result += escaped;
      } else if (char < " " || char > "~") {
        throw new ParseError("Invalid character in string");
      } else {
        result += char;
      }
    }
  }

  private byteSequence(): Uint8Array {
    this.index++;
    const end = this.input.indexOf(":", this.index);
    if (end < 0) throw new ParseError("Unterminated byte sequence");
    const encoded = this.input.slice(this.index, end);
    this.index = end + 1;
    if (!/^[A-Za-z0-9+/]*={0,2}$/.test(encoded)) throw new ParseError("Byte sequence is not base64");
    let binary: string;
    try {
      binary = atob(encoded);
    } catch {
      throw new ParseError("Byte sequence is not base64");
    }
    return Uint8Array.from(binary, (char) => char.charCodeAt(0));
  }

  private boolean(): boolean {
    const text = this.match(/^\?[01]/);
    return text === "?1";
  }

  private parameters(): Map<string, BareItem> {
    const params = new Map<string, BareItem>();
    while (this.peek() === ";") {
      this.index++;
      this.skip(" ");
      const key = this.match(/^[a-z*][a-z0-9_\-.*]*/);
      let value: BareItem = true;
      if (this.peek() === "=") {
        this.index++;
        value = this.bareItem();
      }
      params.set(key, value);
    }
    return params;
  }
}

/** Reads the `RPP-Debug-Log` field value; null or undefined is `absent`. Does not decompress. */
export function parseDebugLogField(value: string | null | undefined): DebugLogField {
  if (value === null || value === undefined) return { kind: "absent" };
  let item: ReturnType<ItemParser["parseItem"]>;
  try {
    item = new ItemParser(value).parseItem();
  } catch (error) {
    return { kind: "invalid", reason: error instanceof Error ? error.message : String(error) };
  }
  if (!(item.value instanceof Uint8Array)) return { kind: "invalid", reason: "The field is not a byte sequence" };
  return { kind: "encoded", bytes: item.value, truncated: item.params.get("truncated") === true };
}

export type DecodedDebugLog =
  | { kind: "absent" }
  | { kind: "invalid"; reason: string }
  | { kind: "decoded"; text: string; truncated: boolean };

type DecompressionStreamConstructor = new (format: "gzip") => TransformStream<Uint8Array, Uint8Array>;

export interface DecodeOptions {
  /** Default: the platform's `DecompressionStream`. */
  decompressionStream?: DecompressionStreamConstructor;
}

async function gunzip(bytes: Uint8Array, Decompression: DecompressionStreamConstructor): Promise<Uint8Array> {
  const body = new Response(bytes as BodyInit).body;
  if (!body) throw new Error("No body");
  const stream = body.pipeThrough(new Decompression("gzip"));
  return new Uint8Array(await new Response(stream).arrayBuffer());
}

/** Reads, decompresses and decodes the `RPP-Debug-Log` field value. Never rejects; a broken value is `invalid`. */
export async function decodeDebugLog(value: string | null | undefined, options: DecodeOptions = {}): Promise<DecodedDebugLog> {
  const field = parseDebugLogField(value);
  if (field.kind !== "encoded") return field;
  // The server sends an empty byte sequence for an empty log.
  if (field.bytes.length === 0) return { kind: "decoded", text: "", truncated: field.truncated };
  const Decompression =
    options.decompressionStream ??
    (globalThis as { DecompressionStream?: DecompressionStreamConstructor }).DecompressionStream;
  if (!Decompression) return { kind: "invalid", reason: "This browser cannot decompress gzip" };
  let raw: Uint8Array;
  try {
    raw = await gunzip(field.bytes, Decompression);
  } catch {
    return { kind: "invalid", reason: "The byte sequence is not valid gzip" };
  }
  try {
    return { kind: "decoded", text: new TextDecoder("utf-8", { fatal: true }).decode(raw), truncated: field.truncated };
  } catch {
    return { kind: "invalid", reason: "The log is not valid UTF-8" };
  }
}
