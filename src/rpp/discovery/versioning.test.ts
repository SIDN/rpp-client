import { describe, expect, it } from "vitest";
import { bestImplementedVersion, compareVersions, findCompatibleReference, isCompatibleVersion, matchVersion, parseVersion } from "./versioning";

describe("version parsing", () => {
  it("reads MAJOR.MINOR[.PATCH] with optional pre-release and build parts", () => {
    expect(parseVersion("1.0")).toEqual({ major: 1, minor: 0, patch: 0, preRelease: undefined });
    expect(parseVersion("0.4.2")).toEqual({ major: 0, minor: 4, patch: 2, preRelease: undefined });
    expect(parseVersion("2.1.0-alpha.1+build.5")).toEqual({ major: 2, minor: 1, patch: 0, preRelease: "alpha.1" });
  });

  it("rejects what is not a version", () => {
    for (const bad of ["", "1", "v1.0", "1.0.0.0", "01.0", "1.x", "latest", " 1.0"]) expect(parseVersion(bad)).toBeUndefined();
  });
});

describe("version compatibility (core §12, Semantic Versioning)", () => {
  it("accepts the same version and later minor or patch versions of the same major version", () => {
    expect(matchVersion("0.2.0", "0.2.0")).toEqual({ kind: "exact" });
    expect(matchVersion("1.0", "1.0.0")).toEqual({ kind: "exact" });
    expect(matchVersion("0.2.0", "0.4.0")).toEqual({ kind: "compatible", implemented: "0.2.0" });
    expect(matchVersion("0.2.0", "0.2.3")).toEqual({ kind: "compatible", implemented: "0.2.0" });
    expect(matchVersion("1.0", "1.1")).toEqual({ kind: "compatible", implemented: "1.0" });
    expect(matchVersion("0.2.1", "0.2.0")).toEqual({ kind: "compatible", implemented: "0.2.1" });
  });

  it("refuses another major version and earlier minor versions", () => {
    expect(isCompatibleVersion("0.2.0", "1.0.0")).toBe(false);
    expect(isCompatibleVersion("1.0", "2.0")).toBe(false);
    expect(isCompatibleVersion("0.2.0", "0.1.0")).toBe(false);
    expect(isCompatibleVersion("1.2", "1.1")).toBe(false);
  });

  it("matches pre-release and unparsable versions exactly only", () => {
    expect(isCompatibleVersion("1.0.0-rc.1", "1.0.0-rc.1")).toBe(true);
    expect(isCompatibleVersion("1.0.0-rc.1", "1.1.0")).toBe(false);
    expect(isCompatibleVersion("1.0.0", "1.1.0-rc.1")).toBe(false);
    expect(isCompatibleVersion("draft-03", "draft-03")).toBe(true);
    expect(isCompatibleVersion("draft-03", "draft-04")).toBe(false);
  });

  it("orders versions numerically", () => {
    expect(["0.10.0", "0.2.0", "1.0", "0.4.1"].sort(compareVersions)).toEqual(["0.2.0", "0.4.1", "0.10.0", "1.0"]);
  });

  it("prefers an exact implementation, else the highest compatible one", () => {
    expect(bestImplementedVersion(["0.2.0", "0.3.0"], "0.3.0")).toEqual({ kind: "exact" });
    expect(bestImplementedVersion(["0.2.0", "0.3.0"], "0.5.0")).toEqual({ kind: "compatible", implemented: "0.3.0" });
    expect(bestImplementedVersion(["0.2.0"], "0.1.0")).toBeUndefined();
    expect(bestImplementedVersion([], "0.1.0")).toBeUndefined();
  });

  it("finds a reference by exact version first, else the highest compatible one of the same identifier", () => {
    const offered = [
      { id: "p", version: "1.1" },
      { id: "p", version: "1.3" },
      { id: "p", version: "2.0" },
      { id: "q", version: "1.5" },
    ];
    expect(findCompatibleReference(offered, { id: "p", version: "1.1" })).toBe(offered[0]);
    expect(findCompatibleReference(offered, { id: "p", version: "1.0" })).toBe(offered[1]);
    expect(findCompatibleReference(offered, { id: "p", version: "1.4" })).toBeUndefined();
    expect(findCompatibleReference(offered, { id: "q", version: "2.0" })).toBeUndefined();
  });
});
