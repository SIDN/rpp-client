import { useConnection } from "@/app/connection-context";
import { Callout } from "@/components/ui/callout";
import { Field, Select } from "@/components/ui/field";
import type { CapabilitySnapshot } from "@/rpp/discovery/capability-types";
import { t } from "@/i18n";
import { PRESET_DEFAULT, PRESET_MISSING, presetValue, usePresetChoice } from "./presetChoice";

/**
 * Which preset the requests name, chosen from what the server offers. It applies from the next request on; how it is
 * named (signalling) is chosen in the connection form.
 */
export function PresetPanel({ snapshot }: { snapshot: CapabilitySnapshot }) {
  const { presetSettings, resolvedPreset } = useConnection();
  const { selection } = presetSettings;
  const { value, matched, serverDefault, choose } = usePresetChoice(snapshot);

  return (
    <div className="flex max-w-xl flex-col gap-6">
      <Field label={t("connection.preset.title")} hint={t("connection.preset.fieldHint")}>
        {(control) => (
          <Select
            {...control}
            value={value}
            onChange={(event) => choose(event.target.value)}
          >
            <option value={PRESET_DEFAULT}>{serverDefault ? t("connection.preset.serverDefaultNamed", { id: serverDefault.id }) : t("connection.preset.serverDefault")}</option>
            {snapshot.presets.map((preset) => (
              <option key={presetValue(preset)} value={presetValue(preset)}>
                {preset.id}, {t("connection.preset.version", { version: preset.version })}
              </option>
            ))}
            {value === PRESET_MISSING && selection !== PRESET_DEFAULT && (
              <option value={PRESET_MISSING} disabled>
                {t("connection.preset.notOffered", { id: selection.id, version: selection.version })}
              </option>
            )}
          </Select>
        )}
      </Field>

      {selection !== PRESET_DEFAULT && matched && matched.version !== selection.version && (
        <p className="text-muted-foreground">
          {t("connection.preset.compatibleVersion", { id: selection.id, saved: selection.version, version: matched.version })}
        </p>
      )}
      {resolvedPreset.problem && (
        <Callout tone="warning" title={t("connection.preset.notSent")}>
          {resolvedPreset.problem}
        </Callout>
      )}
      {resolvedPreset.sent && (
        <p>
          {t("connection.preset.requestsCarry")} <code className="break-all">{resolvedPreset.sent}</code>
        </p>
      )}
      {!resolvedPreset.sent && !resolvedPreset.problem && <p className="text-muted-foreground">{t("connection.preset.noPresetCarried")}</p>}
    </div>
  );
}
