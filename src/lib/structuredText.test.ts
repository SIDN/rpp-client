import { describe, expect, it } from "vitest";
import { formatStructured, segment, tokensText, type Token } from "./structuredText";

const formatted = (text: string) => tokensText(formatStructured(text).tokens);
const kinds = (text: string, kind: Token["kind"]) => formatStructured(text).tokens.filter((token) => token.kind === kind).map((token) => token.text);

const LOG = `2026-12-06 18:07:46,545 INFO registry_adapter.common.transport.tcp_client: Connected to rri.test.example:51131
2026-12-06 18:07:46,550 DEBUG registry_adapter.common.transport.tcp_client: Sent message: <?xml version="1.0" encoding="UTF-8"?>
<registry-request xmlns="http://registry.example/global/5.0" xmlns:tr="http://registry.example/transaction/5.0"><login><user>REG-1</user><password>***</password></login></registry-request>
2026-12-06 18:07:46,580 DEBUG registry_adapter.common.transport.tcp_client: Received message: <?xml version="1.0" encoding="UTF-8"?>

<registry-response xmlns="http://registry.example/global/5.0">
  <tr:transaction>
    <tr:result>success</tr:result>
    <tr:message level="info" code="13000000011">
      <tr:text>Request was processed in test environment</tr:text>
    </tr:message>
  </tr:transaction>
</registry-response>

2026-12-06 18:07:46,590 WARNING rpp.http.headers: odd`;

describe("segment", () => {
  it("finds XML documents and JSON values in text, and joined they are the text", () => {
    const text = 'a <x a="1"><y/>t</x> b {"k": [1, {"z": null}]} c [not json] <unclosed> d';
    const parts = segment(text);
    expect(parts.map((part) => part.kind)).toEqual(["text", "xml", "text", "json", "text"]);
    expect(parts[1]?.text).toBe('<x a="1"><y/>t</x>');
    expect(parts[3]?.text).toBe('{"k": [1, {"z": null}]}');
    expect(parts.map((part) => part.text).join("")).toBe(text);
  });

  it("leaves what is not complete or well-formed as text", () => {
    for (const text of ["<a><b></a>", "<a>", '{"a": 1', "{a: 1}", "<a></a><b></b>trailing <c", "a < b and c > d", "<?xml version=\"1.0\"?>"]) {
      expect(segment(text).filter((part) => part.kind !== "text").map((part) => part.text).join("")).not.toBe(text);
    }
    expect(segment("<a><b></a>")).toEqual([{ kind: "text", text: "<a><b></a>" }]);
    expect(segment("")).toEqual([]);
  });

  it("takes an XML document with its declaration, comments and CDATA", () => {
    const xml = '<?xml version="1.0"?>\n<!-- c --><a><![CDATA[<b>]]></a>';
    expect(segment(xml)).toEqual([{ kind: "xml", text: xml }]);
  });
});

describe("formatStructured", () => {
  it("lays out a JSON body as received, apart from whitespace", () => {
    expect(formatted('{"a":1,"b":[1.50,true,{}],"c":"x\\"y","d":[]}')).toBe(
      '{\n  "a": 1,\n  "b": [\n    1.50,\n    true,\n    {}\n  ],\n  "c": "x\\"y",\n  "d": []\n}',
    );
    expect(formatted('  {"a":1}\n')).toBe('{\n  "a": 1\n}\n');
    expect(formatStructured('{"a":1}').structured).toBe(true);
  });

  it("keeps text that is neither XML nor JSON as it is", () => {
    for (const text of ['{"a":', "plain text\nwith lines", "<html><body>unclosed"]) {
      expect(formatted(text)).toBe(text);
      expect(formatStructured(text).structured).toBe(false);
    }
  });

  it("indents XML, keeping text, attributes and the declaration", () => {
    expect(formatted('<?xml version="1.0"?><a x = "1"  y=\'2\'><b>  t &amp; u </b><c/><d></d></a>')).toBe(
      `<?xml version="1.0"?>\n<a x="1" y='2'>\n  <b>  t &amp; u </b>\n  <c/>\n  <d></d>\n</a>`,
    );
  });

  it("puts the XML of a log line on lines of its own and drops the blank lines around it", () => {
    const result = formatted(LOG);
    expect(result).toContain("Sent message:\n<?xml version=\"1.0\" encoding=\"UTF-8\"?>\n<registry-request");
    expect(result).toContain("  <login>\n    <user>REG-1</user>\n    <password>***</password>\n  </login>\n</registry-request>\n2026-12-06 18:07:46,580");
    expect(result).toContain('Received message:\n<?xml version="1.0" encoding="UTF-8"?>\n<registry-response');
    expect(result).toContain("    <tr:message level=\"info\" code=\"13000000011\">\n      <tr:text>Request was processed in test environment</tr:text>\n");
    expect(result).toContain("</registry-response>\n2026-12-06 18:07:46,590 WARNING");
  });

  it("colours a short part on one line where it stands", () => {
    expect(formatted("DEBUG sent <pw>***</pw> to the server")).toBe("DEBUG sent <pw>***</pw> to the server");
    expect(kinds("DEBUG sent <pw>***</pw> to the server", "tag")).toEqual(["pw", "pw"]);
    expect(formatted('got {"a":1} back')).toBe('got {"a": 1} back');
  });

  it("marks the parts of XML and JSON", () => {
    const xml = '<a x="1">t</a>';
    expect(kinds(xml, "tag")).toEqual(["a", "a"]);
    expect(kinds(xml, "attr")).toEqual(["x"]);
    expect(kinds(xml, "value")).toEqual(['"1"']);
    const json = '{"k":"v","n":-1.5e3,"b":false}';
    expect(kinds(json, "key")).toEqual(['"k"', '"n"', '"b"']);
    expect(kinds(json, "string")).toEqual(['"v"']);
    expect(kinds(json, "number")).toEqual(["-1.5e3"]);
    expect(kinds(json, "literal")).toEqual(["false"]);
  });

  it("marks redacted values in text, XML and JSON", () => {
    expect(kinds("pw=*** and <p>***</p>", "redacted")).toEqual(["***", "***"]);
    expect(kinds('{"authInfo":"[REDACTED]"}', "redacted")).toEqual(['"[REDACTED]"']);
  });

  it("picks out the prefix of lines in the proxy's log format", () => {
    expect(kinds(LOG, "timestamp")).toHaveLength(4);
    expect(kinds(LOG, "level-info")).toEqual(["INFO"]);
    expect(kinds(LOG, "level-debug")).toEqual(["DEBUG", "DEBUG"]);
    expect(kinds(LOG, "level-warning")).toEqual(["WARNING"]);
    expect(kinds(LOG, "logger")).toContain("rpp.http.headers");
    expect(kinds("x 2026-12-06 18:07:46,545 ERROR a.b: y", "level-error")).toEqual([]);
    expect(kinds("2026-12-06 18:07:46,545 CRITICAL a.b: y", "level-error")).toEqual(["CRITICAL"]);
  });

  it("does not search very long text", () => {
    const long = `{"a":1}${" ".repeat(200_001)}`;
    expect(formatStructured(long).structured).toBe(false);
  });
});
