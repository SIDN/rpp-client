import { useId } from "react";
import { Select } from "@/components/ui/field";
import { PRESET_DEFAULT, PRESET_MISSING, presetLabel, presetValue, usePresetChoice } from "@/features/connection/presetChoice";
import type { CapabilitySnapshot } from "@/rpp/discovery/capability-types";
import { cn } from "@/lib/utils";
import { t } from "@/i18n";
import { useConnection } from "./connection-context";
import { useDiscoveryState } from "./discovery-context";

function Switch({ snapshot }: { snapshot: CapabilitySnapshot }) {
  const id = useId();
  const { presetSettings, resolvedPreset } = useConnection();
  const { value, matched, serverDefault, choose } = usePresetChoice(snapshot);
  const { selection, signalling } = presetSettings;
  const offered = snapshot.presets;
  const notSignalled = signalling === "none";
  // The identifier is kept out of the way, but stays at hand on the control.
  const inEffect = matched ?? (value === PRESET_DEFAULT ? serverDefault : undefined);
  const detail = notSignalled
    ? t("ui.preset.notSignalled")
    : (resolvedPreset.problem ?? (inEffect ? t("ui.preset.identifier", { id: inEffect.id, version: inEffect.version }) : undefined));

  return (
    <div className="flex items-center gap-2">
      <label htmlFor={id} className="hidden text-sm text-muted-foreground md:inline">
        {t("connection.preset.title")}
      </label>
      <Select
        id={id}
        aria-label={t("ui.preset.label")}
        title={detail}
        value={value}
        disabled={notSignalled}
        onChange={(event) => choose(event.target.value)}
        className={cn("h-8 w-auto max-w-[9rem] truncate px-2 sm:max-w-[14rem]", resolvedPreset.problem && !notSignalled && "border-warning-ink")}
      >
        <option value={PRESET_DEFAULT}>
          {serverDefault ? t("ui.preset.defaultNamed", { name: presetLabel(serverDefault, offered) }) : t("connection.preset.serverDefault")}
        </option>
        {offered.map((preset) => (
          <option key={presetValue(preset)} value={presetValue(preset)}>
            {presetLabel(preset, offered)}
          </option>
        ))}
        {value === PRESET_MISSING && selection !== PRESET_DEFAULT && (
          <option value={PRESET_MISSING} disabled>
            {t("ui.preset.notOffered", { id: selection.id })}
          </option>
        )}
      </Select>
    </div>
  );
}

/**
 * The preset requests are made under, switchable on every screen. Screens keep what was typed in; forms generated from
 * the Preset Schema follow the newly chosen preset. Shown once the server's presets are known.
 */
export function PresetSwitch() {
  const discovery = useDiscoveryState();
  if (discovery.status !== "ready" && discovery.status !== "partial") return null;
  if (discovery.snapshot.presets.length === 0) return null;
  return <Switch snapshot={discovery.snapshot} />;
}
