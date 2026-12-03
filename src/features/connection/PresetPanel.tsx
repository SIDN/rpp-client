import { useConnection } from "@/app/connection-context";
import { Callout } from "@/components/ui/callout";
import { Field, Select } from "@/components/ui/field";
import type { CapabilitySnapshot } from "@/rpp/discovery/capability-types";
import { defaultPreset, findPreset } from "@/rpp/discovery/capabilities";
import { t } from "@/i18n";

const DEFAULT = "default";
const MISSING = "missing";

/**
 * Which preset the requests name, chosen from what the server offers. It applies from the next request on; how it is
 * named (signalling) is chosen in the connection form.
 */
export function PresetPanel({ snapshot }: { snapshot: CapabilitySnapshot }) {
  const { presetSettings, resolvedPreset, updatePresetSettings } = useConnection();
  const { selection } = presetSettings;
  const serverDefault = defaultPreset(snapshot);

  // The saved choice may name an earlier, backwards-compatible version of what the server offers now.
  const matched = selection === DEFAULT ? undefined : findPreset(snapshot, selection.id, selection.version);
  const value = selection === DEFAULT ? DEFAULT : matched ? `${matched.id}@${matched.version}` : MISSING;

  return (
    <div className="flex max-w-xl flex-col gap-6">
      <Field label={t("connection.preset.title")} hint={t("connection.preset.fieldHint")}>
        {(control) => (
          <Select
            {...control}
            value={value}
            onChange={(event) => {
              const next = event.target.value;
              if (next === MISSING) return;
              if (next === DEFAULT) return updatePresetSettings({ ...presetSettings, selection: DEFAULT });
              const preset = snapshot.presets.find((candidate) => `${candidate.id}@${candidate.version}` === next);
              if (preset) updatePresetSettings({ ...presetSettings, selection: { id: preset.id, version: preset.version } });
            }}
          >
            <option value={DEFAULT}>{serverDefault ? t("connection.preset.serverDefaultNamed", { id: serverDefault.id }) : t("connection.preset.serverDefault")}</option>
            {snapshot.presets.map((preset) => (
              <option key={`${preset.id}@${preset.version}`} value={`${preset.id}@${preset.version}`}>
                {preset.id}, {t("connection.preset.version", { version: preset.version })}
              </option>
            ))}
            {selection !== DEFAULT && !matched && (
              <option value={MISSING} disabled>
                {t("connection.preset.notOffered", { id: selection.id, version: selection.version })}
              </option>
            )}
          </Select>
        )}
      </Field>

      {selection !== DEFAULT && matched && matched.version !== selection.version && (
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
