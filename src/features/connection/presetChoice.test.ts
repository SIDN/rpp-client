import { describe, expect, it } from "vitest";
import type { PresetCapability } from "@/rpp/discovery/capability-types";
import { presetLabel } from "./presetChoice";

const preset = (id: string, version: string, name?: string): PresetCapability => ({
  id,
  version,
  name,
  description: undefined,
  rppVersion: undefined,
  url: undefined,
  extensions: [],
  profiles: [],
  boundProfiles: [],
  basePresets: [],
  isDefault: false,
});

describe("presetLabel", () => {
  it("uses the name the server gives, else the identifier", () => {
    const named = preset("urn:ietf:params:rpp:preset:epp-compatible", "1.0", "EPP compatible");
    const unnamed = preset("org.example.preset", "1.0");
    const blank = preset("org.example.blank", "1.0", "  ");
    const offered = [named, unnamed, blank];
    expect(presetLabel(named, offered)).toBe("EPP compatible");
    expect(presetLabel(unnamed, offered)).toBe("org.example.preset");
    expect(presetLabel(blank, offered)).toBe("org.example.blank");
  });

  it("adds the version when two offered presets would read the same", () => {
    const first = preset("urn:example:a", "1.0", "Planets");
    const second = preset("urn:example:a", "2.0", "Planets");
    const other = preset("urn:example:b", "1.0", "Moons");
    const offered = [first, second, other];
    expect(presetLabel(first, offered)).toBe("Planets 1.0");
    expect(presetLabel(second, offered)).toBe("Planets 2.0");
    expect(presetLabel(other, offered)).toBe("Moons");
  });
});
