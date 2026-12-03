import { useConnection } from "@/app/connection-context";
import type { CapabilitySnapshot, PresetCapability } from "@/rpp/discovery/capability-types";
import { defaultPreset, findPreset } from "@/rpp/discovery/capabilities";

/** The option values of a preset choice; a preset's own value is `id@version`. */
export const PRESET_DEFAULT = "default";
export const PRESET_MISSING = "missing";

export function presetValue(preset: PresetCapability): string {
  return `${preset.id}@${preset.version}`;
}

/**
 * A short label for a preset: its name as the server gives it, else its identifier. The version is added when another
 * offered preset would get the same label.
 */
export function presetLabel(preset: PresetCapability, offered: readonly PresetCapability[]): string {
  const label = preset.name?.trim() || preset.id;
  const shared = offered.some((other) => other !== preset && (other.name?.trim() || other.id) === label);
  return shared ? `${label} ${preset.version}` : label;
}

export interface PresetChoice {
  /** The value of the option chosen: `PRESET_DEFAULT`, a preset's value, or `PRESET_MISSING` when the saved one is not offered. */
  value: string;
  /** The offered preset the saved choice comes to; also a backwards-compatible later version of it. */
  matched: PresetCapability | undefined;
  serverDefault: PresetCapability | undefined;
  /** Applies an option value from the next request on; `PRESET_MISSING` changes nothing. */
  choose(value: string): void;
}

/** The preset choice of the connection, as the Connection screen and the switch at the top of every screen offer it. */
export function usePresetChoice(snapshot: CapabilitySnapshot): PresetChoice {
  const { presetSettings, updatePresetSettings } = useConnection();
  const { selection } = presetSettings;
  // The saved choice may name an earlier, backwards-compatible version of what the server offers now.
  const matched = selection === PRESET_DEFAULT ? undefined : findPreset(snapshot, selection.id, selection.version);
  return {
    value: selection === PRESET_DEFAULT ? PRESET_DEFAULT : matched ? presetValue(matched) : PRESET_MISSING,
    matched,
    serverDefault: defaultPreset(snapshot),
    choose(next) {
      if (next === PRESET_MISSING) return;
      if (next === PRESET_DEFAULT) return updatePresetSettings({ ...presetSettings, selection: PRESET_DEFAULT });
      const preset = snapshot.presets.find((candidate) => presetValue(candidate) === next);
      if (preset) updatePresetSettings({ ...presetSettings, selection: { id: preset.id, version: preset.version } });
    },
  };
}
