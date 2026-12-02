import { describe, expect, it } from "vitest";
import { rawEntryOf } from "./rawEntries";

const DOCUMENT = {
  profiles: [{ id: "eu", version: "1.0", future: { a: 1 } }, { id: "eu", version: "2.0" }, "bare"],
  presets: [
    { id: "p", version: "1.0", extensions: [{ id: "nested", version: "1.0", extra: true }] },
  ],
  extensions: [{ id: "secDNS", version: "1.0", name: "DNSSEC", unknown: "kept" }],
};

describe("rawEntryOf", () => {
  it("returns each kind verbatim, including unknown members", () => {
    expect(rawEntryOf(DOCUMENT, "profile", { id: "eu", version: "1.0" })).toEqual({ id: "eu", version: "1.0", future: { a: 1 } });
    expect(rawEntryOf(DOCUMENT, "preset", { id: "p", version: "1.0" })).toBe(DOCUMENT.presets[0]);
    expect(rawEntryOf(DOCUMENT, "extension", { id: "secDNS", version: "1.0" })).toBe(DOCUMENT.extensions[0]);
  });

  it("distinguishes versions of the same identifier", () => {
    expect(rawEntryOf(DOCUMENT, "profile", { id: "eu", version: "2.0" })).toEqual({ id: "eu", version: "2.0" });
  });

  it("finds an extension listed only inside a preset", () => {
    expect(rawEntryOf(DOCUMENT, "extension", { id: "nested", version: "1.0" })).toEqual({ id: "nested", version: "1.0", extra: true });
  });

  it("is undefined when absent or the document is not an object", () => {
    expect(rawEntryOf(DOCUMENT, "profile", { id: "x", version: "1.0" })).toBeUndefined();
    expect(rawEntryOf(DOCUMENT, "preset", { id: "nested", version: "1.0" })).toBeUndefined();
    expect(rawEntryOf("text", "profile", { id: "eu", version: "1.0" })).toBeUndefined();
    expect(rawEntryOf({ profiles: "nope" }, "profile", { id: "eu", version: "1.0" })).toBeUndefined();
  });
});
