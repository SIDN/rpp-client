/*
 * Finds XML and JSON in text (a body, or log lines that quote protocol messages), pretty-prints them and splits the
 * result into tokens for colouring. Pure; used by the developer views.
 *
 * Values are never rewritten: XML text, attribute values, entities and the declaration, and JSON strings and numbers are
 * kept as received. Only whitespace between XML tags and between JSON tokens changes. Anything that is not complete,
 * well-formed XML or valid JSON stays plain text, so a cut-off log simply ends in text.
 */

export type TokenKind =
  | "plain"
  | "punct"
  | "tag"
  | "attr"
  | "value"
  | "decl"
  | "comment"
  | "key"
  | "string"
  | "number"
  | "literal"
  | "redacted"
  | "timestamp"
  | "logger"
  | "level-debug"
  | "level-info"
  | "level-warning"
  | "level-error";

export interface Token {
  kind: TokenKind;
  text: string;
}

export interface Segment {
  kind: "text" | "xml" | "json";
  text: string;
}

const INDENT = "  ";
/** A structured part shorter than this, on one line and within other text, is coloured where it is, not laid out. */
const INLINE_MAX = 80;
/** Text longer than this is not searched for XML and JSON. */
const MAX_SEARCHED = 200_000;
/** What the proxy writes in place of a secret in its log, and what the client writes in its diagnostics. */
const REDACTION_MARKS = ["***", "[REDACTED]"];

// ---------------------------------------------------------------------------------------------------------------- XML

type XmlNode =
  | { type: "element"; name: string; attrs: string; selfClosing: boolean; children: XmlNode[] }
  | { type: "text"; text: string }
  | { type: "cdata"; text: string }
  | { type: "other"; kind: "decl" | "comment"; text: string };

const NAME = /^[A-Za-z_][\w.:-]*/;

/** Parses one XML document (or element) starting at `start`; returns the nodes and where it ends, or undefined. */
function parseXmlAt(input: string, start: number): { nodes: XmlNode[]; end: number } | undefined {
  const top: XmlNode[] = [];
  const stack: Extract<XmlNode, { type: "element" }>[] = [];
  let index = start;
  let rootSeen = false;
  const add = (node: XmlNode) => (stack.length > 0 ? (stack[stack.length - 1] as { children: XmlNode[] }).children : top).push(node);

  while (index < input.length) {
    if (rootSeen && stack.length === 0) return { nodes: top, end: index };
    const char = input[index];
    if (char !== "<") {
      const next = input.indexOf("<", index);
      const text = input.slice(index, next < 0 ? input.length : next);
      // Outside the root only whitespace may stand between the prolog and the root element.
      if (stack.length === 0 && text.trim() !== "") return undefined;
      if (stack.length > 0) add({ type: "text", text });
      if (next < 0) return undefined;
      index = next;
      continue;
    }
    const rest = input.slice(index);
    if (rest.startsWith("<?")) {
      const end = input.indexOf("?>", index);
      if (end < 0 || rootSeen) return undefined;
      add({ type: "other", kind: "decl", text: input.slice(index, end + 2) });
      index = end + 2;
    } else if (rest.startsWith("<!--")) {
      const end = input.indexOf("-->", index + 4);
      if (end < 0) return undefined;
      add({ type: "other", kind: "comment", text: input.slice(index, end + 3) });
      index = end + 3;
    } else if (rest.startsWith("<![CDATA[")) {
      const end = input.indexOf("]]>", index);
      if (end < 0 || stack.length === 0) return undefined;
      add({ type: "cdata", text: input.slice(index, end + 3) });
      index = end + 3;
    } else if (rest.startsWith("<!")) {
      const end = input.indexOf(">", index);
      if (end < 0 || rootSeen) return undefined;
      add({ type: "other", kind: "decl", text: input.slice(index, end + 1) });
      index = end + 1;
    } else if (rest.startsWith("</")) {
      const match = /^<\/([A-Za-z_][\w.:-]*)\s*>/.exec(rest);
      const open = stack.pop();
      if (!match || !open || open.name !== match[1]) return undefined;
      index += match[0].length;
    } else {
      const name = NAME.exec(rest.slice(1));
      if (!name || (rootSeen && stack.length === 0)) return undefined;
      const tag = /^<[A-Za-z_][\w.:-]*((?:\s+[^\s=/>]+\s*=\s*(?:"[^"<]*"|'[^'<]*'))*)\s*(\/?)>/.exec(rest);
      if (!tag) return undefined;
      const element = { type: "element" as const, name: name[0], attrs: tag[1] ?? "", selfClosing: tag[2] === "/", children: [] };
      add(element);
      rootSeen = true;
      if (!element.selfClosing) stack.push(element);
      index += tag[0].length;
    }
  }
  return rootSeen && stack.length === 0 ? { nodes: top, end: index } : undefined;
}

function attributeTokens(attrs: string, out: Token[]): void {
  const pattern = /([^\s=/>]+)\s*=\s*("[^"]*"|'[^']*')/g;
  for (const match of attrs.matchAll(pattern)) {
    out.push({ kind: "plain", text: " " }, { kind: "attr", text: match[1] as string }, { kind: "punct", text: "=" }, { kind: "value", text: match[2] as string });
  }
}

function textTokens(text: string, out: Token[], kind: TokenKind = "plain"): void {
  let rest = text;
  for (;;) {
    let at = -1;
    let mark = "";
    for (const candidate of REDACTION_MARKS) {
      const found = rest.indexOf(candidate);
      if (found >= 0 && (at < 0 || found < at)) {
        at = found;
        mark = candidate;
      }
    }
    if (at < 0) break;
    if (at > 0) out.push({ kind, text: rest.slice(0, at) });
    out.push({ kind: "redacted", text: mark });
    rest = rest.slice(at + mark.length);
  }
  if (rest !== "") out.push({ kind, text: rest });
}

function startTag(node: Extract<XmlNode, { type: "element" }>, out: Token[], selfClosing: boolean): void {
  out.push({ kind: "punct", text: "<" }, { kind: "tag", text: node.name });
  attributeTokens(node.attrs, out);
  out.push({ kind: "punct", text: selfClosing ? "/>" : ">" });
}

function endTag(name: string, out: Token[]): void {
  out.push({ kind: "punct", text: "</" }, { kind: "tag", text: name }, { kind: "punct", text: ">" });
}

/** Tokens of the nodes, as received apart from whitespace between attributes. */
function xmlInlineTokens(nodes: XmlNode[], out: Token[]): void {
  for (const node of nodes) {
    if (node.type === "text") textTokens(node.text, out);
    else if (node.type === "cdata") out.push({ kind: "string", text: node.text });
    else if (node.type === "other") out.push({ kind: node.kind, text: node.text });
    else {
      startTag(node, out, node.selfClosing);
      if (!node.selfClosing) {
        xmlInlineTokens(node.children, out);
        endTag(node.name, out);
      }
    }
  }
}

function xmlPrettyTokens(nodes: XmlNode[], depth: number, out: Token[]): void {
  let first = true;
  for (const node of nodes) {
    if (node.type === "text" && node.text.trim() === "") continue;
    if (!first) out.push({ kind: "plain", text: "\n" });
    first = false;
    out.push({ kind: "plain", text: INDENT.repeat(depth) });
    if (node.type === "text") textTokens(node.text.trim(), out);
    else if (node.type === "cdata") out.push({ kind: "string", text: node.text });
    else if (node.type === "other") out.push({ kind: node.kind, text: node.text });
    else if (node.selfClosing) startTag(node, out, true);
    else if (node.children.every((child) => child.type === "text" || child.type === "cdata")) {
      // Text content is kept as it is, including its whitespace.
      startTag(node, out, false);
      xmlInlineTokens(node.children, out);
      endTag(node.name, out);
    } else {
      startTag(node, out, false);
      out.push({ kind: "plain", text: "\n" });
      xmlPrettyTokens(node.children, depth + 1, out);
      out.push({ kind: "plain", text: `\n${INDENT.repeat(depth)}` });
      endTag(node.name, out);
    }
  }
}

// --------------------------------------------------------------------------------------------------------------- JSON

type JsonToken = { kind: "punct" | "string" | "number" | "literal"; text: string };

// Control characters are matched on purpose: JSON strings may not contain them unescaped.
// eslint-disable-next-line no-control-regex
const JSON_LEXEME = /\s*(?:("(?:[^"\\\u0000-\u001f]|\\.)*")|(-?\d+(?:\.\d+)?(?:[eE][+-]?\d+)?)|(true|false|null)|([{}[\],:]))/y;

/** The end of the JSON value starting at `start` (an object or array), or undefined. */
function jsonEnd(input: string, start: number): number | undefined {
  let depth = 0;
  let inString = false;
  for (let index = start; index < input.length; index++) {
    const char = input[index];
    if (inString) {
      if (char === "\\") index++;
      else if (char === '"') inString = false;
    } else if (char === '"') inString = true;
    else if (char === "{" || char === "[") depth++;
    else if (char === "}" || char === "]") {
      depth--;
      if (depth === 0) return index + 1;
    }
  }
  return undefined;
}

function lexJson(text: string): JsonToken[] {
  const tokens: JsonToken[] = [];
  JSON_LEXEME.lastIndex = 0;
  while (JSON_LEXEME.lastIndex < text.length) {
    const match = JSON_LEXEME.exec(text);
    if (!match) break;
    if (match[1] !== undefined) tokens.push({ kind: "string", text: match[1] });
    else if (match[2] !== undefined) tokens.push({ kind: "number", text: match[2] });
    else if (match[3] !== undefined) tokens.push({ kind: "literal", text: match[3] });
    else tokens.push({ kind: "punct", text: match[4] as string });
  }
  return tokens;
}

function jsonValueToken(token: JsonToken, isKey: boolean): Token {
  if (token.kind === "string" && REDACTION_MARKS.includes(token.text.slice(1, -1))) return { kind: "redacted", text: token.text };
  return { kind: isKey ? "key" : token.kind, text: token.text };
}

function jsonTokens(text: string, pretty: boolean, out: Token[]): void {
  const tokens = lexJson(text);
  let depth = 0;
  tokens.forEach((token, index) => {
    const next = tokens[index + 1];
    const isKey = token.kind === "string" && next?.text === ":";
    if (token.kind !== "punct") out.push(jsonValueToken(token, isKey));
    else out.push({ kind: "punct", text: token.text });
    if (token.kind !== "punct") {
      // nothing follows a value but a separator or a closing bracket
    } else if (token.text === ":") out.push({ kind: "plain", text: " " });
    else if (token.text === ",") out.push({ kind: "plain", text: pretty ? `\n${INDENT.repeat(depth)}` : " " });
    else if (token.text === "{" || token.text === "[") {
      depth++;
      const empty = next?.text === "}" || next?.text === "]";
      if (pretty && !empty) out.push({ kind: "plain", text: `\n${INDENT.repeat(depth)}` });
    }
    if (next && (next.text === "}" || next.text === "]")) {
      depth--;
      const empty = token.text === "{" || token.text === "[";
      if (pretty && !empty) out.push({ kind: "plain", text: `\n${INDENT.repeat(depth)}` });
    }
  });
}

// ----------------------------------------------------------------------------------------------------------- segments

/** Splits the text into plain text, XML documents and JSON objects or arrays. Joined, the segments are the text. */
export function segment(text: string): Segment[] {
  // Every "<", "{" and "[" may start a part, so very long text is left as it is rather than searched.
  if (text.length > MAX_SEARCHED) return text === "" ? [] : [{ kind: "text", text }];
  const segments: Segment[] = [];
  let plainStart = 0;
  let index = 0;
  const flush = (end: number) => {
    if (end > plainStart) segments.push({ kind: "text", text: text.slice(plainStart, end) });
  };
  while (index < text.length) {
    const char = text[index];
    if (char === "<" && /^<(\?xml|[A-Za-z_])/.test(text.slice(index, index + 5))) {
      const parsed = parseXmlAt(text, index);
      if (parsed) {
        flush(index);
        segments.push({ kind: "xml", text: text.slice(index, parsed.end) });
        index = plainStart = parsed.end;
        continue;
      }
    } else if (char === "{" || char === "[") {
      const end = jsonEnd(text, index);
      if (end !== undefined) {
        const candidate = text.slice(index, end);
        try {
          JSON.parse(candidate);
          flush(index);
          segments.push({ kind: "json", text: candidate });
          index = plainStart = end;
          continue;
        } catch {
          // not JSON; go on with the next character
        }
      }
    }
    index++;
  }
  flush(text.length);
  return segments;
}

const LOG_PREFIX = /^(\d{4}-\d{2}-\d{2}[ T]\d{2}:\d{2}:\d{2}(?:[,.]\d+)?)( +)(DEBUG|INFO|WARNING|ERROR|CRITICAL)( +)([\w.]+)(:)/;
const LEVEL_KIND: Record<string, TokenKind> = {
  DEBUG: "level-debug",
  INFO: "level-info",
  WARNING: "level-warning",
  ERROR: "level-error",
  CRITICAL: "level-error",
};

/** Plain text, with the prefix of a line in the proxy's default log format picked out. */
function plainTokens(text: string, atLineStart: boolean, out: Token[]): void {
  const lines = text.split("\n");
  lines.forEach((line, index) => {
    if (index > 0) out.push({ kind: "plain", text: "\n" });
    const prefix = atLineStart || index > 0 ? LOG_PREFIX.exec(line) : null;
    if (!prefix) {
      textTokens(line, out);
      return;
    }
    out.push(
      { kind: "timestamp", text: prefix[1] as string },
      { kind: "plain", text: prefix[2] as string },
      { kind: LEVEL_KIND[prefix[3] as string] ?? "plain", text: prefix[3] as string },
      { kind: "plain", text: prefix[4] as string },
      { kind: "logger", text: prefix[5] as string },
      { kind: "punct", text: prefix[6] as string },
    );
    textTokens(line.slice(prefix[0].length), out);
  });
}

function structuredTokens(part: Segment, pretty: boolean): Token[] {
  const out: Token[] = [];
  if (part.kind === "json") jsonTokens(part.text, pretty, out);
  else {
    const parsed = parseXmlAt(part.text, 0);
    if (!parsed) textTokens(part.text, out);
    else if (pretty) xmlPrettyTokens(parsed.nodes, 0, out);
    else xmlInlineTokens(parsed.nodes, out);
  }
  return out;
}

export interface Formatted {
  tokens: Token[];
  /** Whether any XML or JSON was found. */
  structured: boolean;
}

/**
 * The text with its XML and JSON pretty-printed on lines of their own, as coloured tokens. A short part on one line
 * within other text, such as `<pw>***</pw>`, is coloured where it stands. Plain text is kept, apart from blank lines
 * next to a laid-out part.
 */
export function formatStructured(text: string): Formatted {
  const segments = segment(text);
  const out: Token[] = [];
  // A body that is one XML document or JSON value, maybe with whitespace around it, is always laid out.
  const alone = segments.filter((part) => part.kind !== "text" || part.text.trim() !== "").length === 1;
  let structured = false;
  segments.forEach((part, index) => {
    const lineStart = index === 0 || out.at(-1)?.text.endsWith("\n") === true;
    if (part.kind === "text") {
      let body = part.text;
      // Next to a laid-out part, the line break is the layout's, and blank lines around it are dropped.
      if (segments[index - 1]?.kind !== "text" && index > 0 && laidOut(segments[index - 1] as Segment, alone)) body = body.replace(/^[ \t]*(\r?\n[ \t]*)*\r?\n/, "\n");
      const following = segments[index + 1];
      if (following && laidOut(following, alone)) body = body.replace(/[ \t]*(\r?\n[ \t]*)*$/, "");
      plainTokens(body, lineStart, out);
      return;
    }
    structured = true;
    const pretty = laidOut(part, alone);
    if (pretty && out.length > 0 && !lineStart) out.push({ kind: "plain", text: "\n" });
    out.push(...structuredTokens(part, pretty));
    const following = segments[index + 1];
    if (pretty && following && !(following.kind === "text" && following.text.startsWith("\n"))) out.push({ kind: "plain", text: "\n" });
  });
  return { tokens: out, structured };
}

function laidOut(part: Segment, alone: boolean): boolean {
  return part.kind !== "text" && (alone || part.text.includes("\n") || part.text.length > INLINE_MAX);
}

/** The text of the tokens. */
export const tokensText = (tokens: readonly Token[]): string => tokens.map((token) => token.text).join("");
