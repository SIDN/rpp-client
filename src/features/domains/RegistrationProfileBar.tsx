import { useId, useState } from "react";
import { useFormContext } from "react-hook-form";
import { Button } from "@/components/ui/button";
import { Input, Select } from "@/components/ui/field";
import {
  findProfileByName,
  hasSettings,
  loadRegistrationProfiles,
  profileNameProblem,
  removeRegistrationProfile,
  saveRegistrationProfiles,
  settingsOf,
  storeRegistrationProfile,
  type RegistrationProfile,
} from "@/config/registrationProfiles";
import { t } from "@/i18n";
import type { DomainDataValues, PeriodValues } from "./parts";

type Mode = { kind: "idle" } | { kind: "naming" } | { kind: "overwrite"; name: string } | { kind: "delete" };

/**
 * Above the register form: pick a registration profile to fill in the contacts, name servers and period,
 * save what is in the form as a profile, or delete the picked one after confirming. Profiles live in this browser only.
 */
export function RegistrationProfileBar() {
  const id = useId();
  const form = useFormContext<DomainDataValues & PeriodValues>();
  const [profiles, setProfiles] = useState<RegistrationProfile[]>(() => loadRegistrationProfiles());
  const [pickedId, setPickedId] = useState<string>();
  const [mode, setMode] = useState<Mode>({ kind: "idle" });
  const [name, setName] = useState("");
  const [problem, setProblem] = useState<string>();
  const [notice, setNotice] = useState<string>();
  const picked = profiles.find((profile) => profile.id === pickedId);

  const update = (next: RegistrationProfile[]) => {
    setProfiles(next);
    saveRegistrationProfiles(next);
  };

  const apply = (profile: RegistrationProfile) => {
    form.reset({
      ...form.getValues(),
      contacts: profile.contacts.map((contact) => ({ ...contact })),
      nameservers: profile.nameservers.map((host) => ({ host })),
      periodValue: profile.period ? String(profile.period.value) : "",
      periodUnit: profile.period?.unit ?? "y",
    });
    setNotice(t("domains.profile.applied", { name: profile.name }));
  };

  const pick = (value: string) => {
    setMode({ kind: "idle" });
    setNotice(undefined);
    const profile = profiles.find((known) => known.id === value);
    setPickedId(profile?.id);
    if (profile) apply(profile);
  };

  const store = (profileName: string) => {
    const { profiles: next, saved } = storeRegistrationProfile(profiles, { name: profileName, ...settingsOf(form.getValues()) });
    update(next);
    setPickedId(saved.id);
    setMode({ kind: "idle" });
    setNotice(t("domains.profile.saved", { name: saved.name }));
  };

  const startNaming = () => {
    setName(picked?.name ?? "");
    setProblem(undefined);
    setNotice(undefined);
    setMode({ kind: "naming" });
  };

  const submitName = () => {
    const trimmed = name.trim();
    const nameProblem = profileNameProblem(trimmed) ?? (hasSettings(settingsOf(form.getValues())) ? undefined : t("domains.profile.nothingToSave"));
    setProblem(nameProblem);
    if (nameProblem) return;
    const existing = findProfileByName(profiles, trimmed);
    if (existing && existing.id !== picked?.id) setMode({ kind: "overwrite", name: trimmed });
    else store(trimmed);
  };

  const remove = (profile: RegistrationProfile) => {
    update(removeRegistrationProfile(profiles, profile.id));
    setPickedId(undefined);
    setMode({ kind: "idle" });
    setNotice(t("domains.profile.deleted", { name: profile.name }));
  };

  return (
    <div role="group" aria-label={t("domains.profile.toolbar")} className="flex flex-col gap-3 rounded-md border border-border bg-muted/50 px-4 py-3">
      <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
        <label htmlFor={`${id}-select`} className="text-sm font-medium">
          {t("domains.profile.label")}
        </label>
        <Select id={`${id}-select`} value={picked?.id ?? ""} disabled={profiles.length === 0} onChange={(event) => pick(event.target.value)} className="w-full min-w-48 sm:w-72">
          <option value="">{profiles.length === 0 ? t("domains.profile.empty") : t("domains.profile.choose")}</option>
          {profiles.map((profile) => (
            <option key={profile.id} value={profile.id}>
              {profile.name}
            </option>
          ))}
        </Select>
        <div className="flex flex-wrap gap-2">
          <Button variant="secondary" onClick={startNaming}>
            {t("domains.profile.save")}
          </Button>
          <Button variant="secondary" disabled={!picked} onClick={() => setMode({ kind: "delete" })}>
            {t("domains.profile.delete")}
          </Button>
        </div>
      </div>

      {mode.kind === "naming" && (
        <div
          className="flex flex-col gap-2"
          onKeyDown={(event) => {
            if (event.key === "Enter") {
              event.preventDefault();
              submitName();
            }
          }}
        >
          <label htmlFor={`${id}-name`} className="text-sm font-medium">
            {t("domains.profile.name")}
          </label>
          <div className="flex flex-wrap gap-2">
            <Input
              id={`${id}-name`}
              value={name}
              autoFocus
              autoComplete="off"
              aria-invalid={problem ? true : undefined}
              aria-describedby={`${id}-hint`}
              onChange={(event) => setName(event.target.value)}
              className="w-full sm:w-72"
            />
            <Button onClick={submitName}>{t("domains.profile.saveNamed")}</Button>
            <Button variant="secondary" onClick={() => setMode({ kind: "idle" })}>
              {t("domains.profile.cancel")}
            </Button>
          </div>
          <p id={`${id}-hint`} className="text-sm text-muted-foreground">
            {t("domains.profile.saveExplanation")}
          </p>
          {problem && <p className="text-sm font-medium text-danger-ink">{problem}</p>}
        </div>
      )}

      {mode.kind === "overwrite" && (
        <div role="group" aria-labelledby={`${id}-overwrite`} className="flex max-w-xl flex-col gap-3 rounded-md border-2 border-danger bg-background p-4">
          <h4 id={`${id}-overwrite`} className="font-semibold">
            {t("domains.profile.confirmOverwrite", { name: mode.name })}
          </h4>
          <p className="text-sm">{t("domains.profile.overwriteExplanation")}</p>
          <div className="flex flex-wrap gap-2">
            <Button variant="destructive" onClick={() => store(mode.name)}>
              {t("domains.profile.overwrite", { name: mode.name })}
            </Button>
            <Button variant="secondary" onClick={() => setMode({ kind: "idle" })}>
              {t("domains.profile.cancelOverwrite")}
            </Button>
          </div>
        </div>
      )}

      {picked && mode.kind === "delete" && (
        <div role="group" aria-labelledby={`${id}-delete`} className="flex max-w-xl flex-col gap-3 rounded-md border-2 border-danger bg-background p-4">
          <h4 id={`${id}-delete`} className="font-semibold">
            {t("domains.profile.confirmDelete", { name: picked.name })}
          </h4>
          <p className="text-sm">{t("domains.profile.deleteExplanation")}</p>
          <div className="flex flex-wrap gap-2">
            <Button variant="destructive" onClick={() => remove(picked)}>
              {t("domains.profile.confirmDeleteButton", { name: picked.name })}
            </Button>
            <Button variant="secondary" onClick={() => setMode({ kind: "idle" })}>
              {t("domains.profile.cancelDelete")}
            </Button>
          </div>
        </div>
      )}

      <p role="status" className="text-sm text-muted-foreground">
        {notice ?? (profiles.length === 0 ? t("domains.profile.hintEmpty") : t("domains.profile.hint"))}
      </p>
    </div>
  );
}
