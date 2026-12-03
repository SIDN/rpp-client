import { describe, expect, it } from "vitest";
import planets from "@/test/fixtures/planets-preset-schema.json";
import { createSchemaRegistry } from "./SchemaRegistry";
import {
  completeMembers,
  completeValue,
  formSchemaForMembers,
  formSchemaOf,
  inputMembers,
  issueKeys,
  locationOf,
  memberOrigins,
  MEMBER_KEYWORD,
  relevantIssues,
} from "./formSchema";
import type { ValidationIssue } from "./validation";

const PRESET = { id: "org.example.rpp.preset.planets-complete", version: "1.0" };

describe("formSchemaOf", () => {
  const schema = formSchemaOf(planets, "planet.create", { label: (key) => `Label ${key}` });
  const defs = schema.$defs as Record<string, { properties?: Record<string, Record<string, unknown>>; required?: string[]; allOf?: unknown[] }>;

  it("refers to the definition and leaves the server's document unchanged", () => {
    expect(schema.$ref).toBe("#/$defs/planet.create");
    expect(JSON.stringify(planets)).not.toContain(MEMBER_KEYWORD);
  });

  it("takes @type out of the form, as the schema fixes it", () => {
    expect(defs.atmosphere?.properties).not.toHaveProperty("@type");
    expect(defs.atmosphere?.required).toEqual(["pressure"]);
  });

  it("leaves read-only members out and names every member", () => {
    expect(defs["planet.read"]?.allOf).toBeDefined();
    const readBase = (defs["planet.read"]?.allOf?.[0] ?? {}) as { properties: Record<string, unknown> };
    expect(readBase.properties).not.toHaveProperty("provMetadata");
    expect(defs.atmosphere?.properties?.pressure).toMatchObject({ [MEMBER_KEYWORD]: "pressure", title: "Label pressure" });
  });

  it("throws for a definition the schema does not have", () => {
    expect(() => formSchemaOf(planets, "comet.create")).toThrow(/comet.create/);
  });
});

describe("memberOrigins and inputMembers", () => {
  it("names the extension's definition for the members it adds", () => {
    expect(Object.fromEntries(memberOrigins(planets, "planet.create"))).toEqual({ atmosphere: "ext.atmosphere.planet.create" });
    expect(Object.fromEntries(memberOrigins(planets, "satellite.create"))).toEqual({ orbit: "ext.orbit.satellite.create" });
  });

  it("lists the input members without @type", () => {
    expect(inputMembers(planets, "planet.create").sort()).toEqual(["atmosphere", "authInfo", "id", "mass", "radius", "type"]);
  });
});

describe("completeValue", () => {
  it("writes @type into the value and every object that holds something, and drops what is empty", () => {
    const value = completeValue(planets, "satellite.create", {
      id: "moon",
      planet: { id: "earth" },
      orbit: { semiMajorAxis: 384400, eccentricity: undefined },
      orbitalPeriod: undefined,
    });
    expect(value).toEqual({
      "@type": "satellite",
      id: "moon",
      planet: { "@type": "planet", id: "earth" },
      orbit: { "@type": "orbit", semiMajorAxis: 384400 },
    });
  });

  it("leaves out an optional group left empty, so that it is not sent half-made", () => {
    expect(completeValue(planets, "planet.create", { id: "x", atmosphere: {} })).toEqual({ "@type": "planet", id: "x" });
  });

  it("keeps a @type the value already has and members the schema does not know", () => {
    expect(completeValue(planets, "planet.create", { "@type": "planet", rings: 3 })).toEqual({ "@type": "planet", rings: 3 });
  });

  it("gives a value that validates against the server's definition", () => {
    const registry = createSchemaRegistry();
    registry.addPresetSchema(planets, PRESET);
    const value = completeValue(planets, "planet.create", {
      id: "kepler",
      type: "rocky",
      authInfo: { method: "authinfo", authdata: "secret" },
      atmosphere: { pressure: 0.5 },
    });
    expect(registry.validate(PRESET, "planet.create", value)).toEqual({ status: "valid" });
  });
});

describe("formSchemaForMembers and completeMembers", () => {
  it("builds a form of only the members a screen leaves out, required kept", () => {
    const schema = formSchemaForMembers(planets, "satellite.create", ["orbit"]);
    expect(schema?.properties).toHaveProperty("orbit");
    expect(schema?.properties).not.toHaveProperty("id");
    expect(schema?.required).toEqual([]);
    expect(formSchemaForMembers(planets, "satellite.create", ["nothing"])).toBeUndefined();
  });

  it("completes the members as members of the object", () => {
    expect(completeMembers(planets, "satellite.create", { orbit: { semiMajorAxis: 1 } })).toEqual({ orbit: { "@type": "orbit", semiMajorAxis: 1 } });
    expect(completeMembers(planets, "satellite.create", { orbit: {} })).toEqual({});
  });
});

describe("issues", () => {
  const registry = createSchemaRegistry();
  registry.addPresetSchema(planets, PRESET);
  const issuesOf = (value: unknown) => {
    const result = registry.validate(PRESET, "satellite.create", value);
    return result.status === "invalid" ? result.issues : [];
  };

  it("leads to the member a missing or wrong value is about", () => {
    const issues = relevantIssues(issuesOf(completeValue(planets, "satellite.create", { id: "moon", planet: { id: "earth" }, orbit: { eccentricity: 2 } })));
    expect(issues.map((issue) => issueKeys(issue).join("/")).sort()).toEqual(["orbit/eccentricity", "orbit/semiMajorAxis"]);
    expect(locationOf(planets, "satellite.create", ["orbit", "semiMajorAxis"])).toEqual([
      { kind: "member", key: "orbit", title: undefined },
      { kind: "member", key: "semiMajorAxis", title: undefined },
    ]);
  });

  it("names an array element by its position", () => {
    expect(locationOf(planets, "planet.read", ["satellite", "1", "id"])).toEqual([
      { kind: "member", key: "satellite", title: undefined },
      { kind: "element", index: 1, title: undefined },
      { kind: "member", key: "id", title: undefined },
    ]);
  });

  it("drops the noise of failed alternatives that another issue explains, and repeated issues", () => {
    const issue = (keyword: string, instancePath: string, message = keyword): ValidationIssue => ({ keyword, instancePath, schemaPath: "", params: {}, message });
    const filtered = relevantIssues([
      issue("type", "/a"),
      issue("oneOf", "/a"),
      issue("minimum", "/a/b"),
      issue("minimum", "/a/b"),
      issue("if", "/c"),
      issue("type", "/d"),
    ]);
    expect(filtered.map((entry) => `${entry.keyword} ${entry.instancePath}`)).toEqual(["minimum /a/b", "type /d"]);
  });
});
