import { describe, expect, it, vi } from "vitest";
import { createDebugLog } from "./debugLog";

describe("debug log", () => {
  it("keeps entries in order, bounded, and tells subscribers", () => {
    const log = createDebugLog(2);
    const listener = vi.fn();
    log.subscribe(listener);
    log.add({ source: "dns", summary: "a", details: undefined });
    log.add({ source: "dns", summary: "b", details: "x" });
    log.add({ source: "dns", summary: "c", details: undefined });
    expect(log.entries().map((entry) => entry.summary)).toEqual(["b", "c"]);
    expect(log.entries().map((entry) => entry.seq)).toEqual([2, 3]);
    log.clear();
    expect(log.entries()).toEqual([]);
    expect(listener).toHaveBeenCalledTimes(4);
  });
});
