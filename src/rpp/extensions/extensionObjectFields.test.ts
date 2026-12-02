import { describe, expect, it } from "vitest";
import sidnPresetSchema from "@/test/fixtures/sidn-epp-preset-schema.json";
import type { ServerExtension } from "../discovery/capability-types";
import {
  buildExtensionFieldPatch,
  extensionCreateMembers,
  extensionFormValuesOf,
  extensionObjectFields,
} from "./extensionObjectFields";

const activeSidn: ServerExtension = {
  id: "nl.sidn.rpp.epp",
  version: "0.1.0",
  name: "RPP SIDN EPP",
  url: undefined,
};

describe("schema-backed extension object fields", () => {
  it("uses only the active extension's own schema members for each object view", () => {
    for (const objectType of ["domainName", "contact", "host"]) {
      expect(extensionObjectFields(sidnPresetSchema, objectType, "create", [activeSidn])).toEqual([
        {
          id: activeSidn.id,
          name: "RPP SIDN EPP",
          fields: [{ name: "properties", kind: "string-map" }],
        },
      ]);
      expect(extensionObjectFields(sidnPresetSchema, objectType, "read", [activeSidn])).toEqual([
        {
          id: activeSidn.id,
          name: "RPP SIDN EPP",
          fields: [{ name: "properties", kind: "string-map" }],
        },
      ]);
    }

    expect(extensionObjectFields(sidnPresetSchema, "domainName", "create", [])).toEqual([]);
    expect(
      extensionObjectFields(sidnPresetSchema, "domainName", "create", [{ ...activeSidn, version: "0.2.0" }]),
    ).toEqual([]);
    expect(extensionObjectFields(sidnPresetSchema, "domainName", "update", [])).toEqual([]);
    expect(
      extensionObjectFields(sidnPresetSchema, "domainName", "update", [{ ...activeSidn, version: "0.2.0" }]),
    ).toEqual([]);
  });

  it("serializes populated create fields as extension-owned object members", () => {
    const groups = extensionObjectFields(sidnPresetSchema, "contact", "create", [activeSidn]);
    const values = extensionFormValuesOf({}, groups);
    expect(extensionCreateMembers(groups, values)).toEqual({});

    values.extensionMaps[0]![0] = [
      { key: "category", value: "premium" },
      { key: "region", value: "north" },
    ];
    expect(extensionCreateMembers(groups, values)).toEqual({
      properties: { category: "premium", region: "north" },
    });

    values.extensionMaps[0]![0] = [
      { key: "duplicate", value: "one" },
      { key: "duplicate", value: "two" },
    ];
    expect(() => extensionCreateMembers(groups, values)).toThrow("Duplicate property name");
  });

  it("builds add, replace and remove operations for extension property maps", () => {
    const groups = extensionObjectFields(sidnPresetSchema, "domainName", "update", [activeSidn]);
    const current = { properties: { class: "old" } };
    const values = extensionFormValuesOf(current, groups);
    values.extensionMaps[0]![0] = [
      { key: "class", value: "new" },
      { key: "tier", value: "premium" },
    ];

    expect(buildExtensionFieldPatch(current, groups, values)).toEqual([
      { op: "replace", path: "/properties", value: { class: "new", tier: "premium" } },
    ]);
    expect(buildExtensionFieldPatch({}, groups, values)).toEqual([
      { op: "add", path: "/properties", value: { class: "new", tier: "premium" } },
    ]);

    values.extensionMaps[0]![0] = [];
    expect(buildExtensionFieldPatch(current, groups, values)).toEqual([{ op: "remove", path: "/properties" }]);
  });

  it("does not rewrite malformed server values or collapse duplicate property names", () => {
    const groups = extensionObjectFields(sidnPresetSchema, "host", "update", [activeSidn]);
    const malformed = { properties: { unexpected: 42 } };
    const malformedValues = extensionFormValuesOf(malformed, groups);
    expect(malformedValues.extensionDisabled[0]?.[0]).toBe(true);
    expect(buildExtensionFieldPatch(malformed, groups, malformedValues)).toEqual([]);

    const duplicateValues = extensionFormValuesOf({}, groups);
    duplicateValues.extensionMaps[0]![0] = [
      { key: "same", value: "one" },
      { key: "same", value: "two" },
    ];
    expect(buildExtensionFieldPatch({}, groups, duplicateValues)).toEqual([]);
  });
});
