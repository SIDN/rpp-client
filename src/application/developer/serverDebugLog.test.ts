import { describe, expect, it } from "vitest";
import { categoriesOf, choiceOf, parseCategories } from "./serverDebugLog";

describe("server debug log choice", () => {
  it("shows stored categories as the choice that gives them", () => {
    expect(choiceOf([])).toBe("off");
    expect(choiceOf(["wire"])).toBe("wire");
    expect(choiceOf(["proxy"])).toBe("proxy");
    expect(choiceOf(["wire", "proxy"])).toBe("custom");
    expect(choiceOf(["registry"])).toBe("custom");
    expect(categoriesOf("off")).toEqual([]);
    expect(categoriesOf("wire")).toEqual(["wire"]);
  });

  it("reads typed categories separated by commas or spaces, each once", () => {
    expect(parseCategories("")).toEqual({ ok: true, categories: [] });
    expect(parseCategories(" wire, proxy  wire ")).toEqual({ ok: true, categories: ["wire", "proxy"] });
    expect(parseCategories("wire 1x \"q\"")).toEqual({ ok: false, invalid: ["1x", '"q"'] });
  });
});
