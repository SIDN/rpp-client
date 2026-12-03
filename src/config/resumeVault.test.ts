import { describe, expect, it } from "vitest";
import { loadResumable, markResumableUsed, resumableLastUsed } from "./resumeVault";

describe("resume vault", () => {
  it("has nothing to resume when nothing was kept", async () => {
    expect(resumableLastUsed()).toBeUndefined();
    await expect(loadResumable(60_000)).resolves.toBeUndefined();
  });

  it("wipes an entry that is unreadable or idle for too long", async () => {
    sessionStorage.setItem("rpp-client.resume", JSON.stringify({ iv: "AAAA", data: "AAAA" }));
    markResumableUsed(1000);
    expect(resumableLastUsed()).toBe(1000);
    await expect(loadResumable(60_000, 1000 + 60_001)).resolves.toBeUndefined();
    expect(sessionStorage.getItem("rpp-client.resume")).toBeNull();
    expect(resumableLastUsed()).toBeUndefined();
  });
});
