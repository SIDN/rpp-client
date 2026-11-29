import { sameName } from "./bookmarks";
import { t } from "@/i18n";

/**
 * Preferred settings for new domain names, kept in this browser: the contacts, the name servers
 * and the registration period. Contact identifiers and host names are not secrets, so nothing here needs protecting;
 * the profile holds no password and no transfer code.
 */
export interface RegistrationProfile {
  id: string;
  /** Identifies the profile: no two profiles have the same one, capitals aside. */
  name: string;
  contacts: { label: string; id: string }[];
  nameservers: string[];
  /** Absent when the registry's default period applies. */
  period?: { value: number; unit: "y" | "m" };
}

/** What a profile holds, without the identity. */
export type RegistrationSettings = Omit<RegistrationProfile, "id" | "name">;

export const PROFILE_NAME_MAX = 60;

const STORAGE_KEY = "rpp-client.registration-profiles";

const isRecord = (value: unknown): value is Record<string, unknown> => typeof value === "object" && value !== null && !Array.isArray(value);

/** What is wrong with a name, or undefined when it is fine. */
export function profileNameProblem(name: string): string | undefined {
  const trimmed = name.trim();
  if (trimmed === "") return t("domains.profile.nameRequired");
  if (trimmed.length > PROFILE_NAME_MAX) return t("domains.profile.nameTooLong", { max: PROFILE_NAME_MAX });
  return undefined;
}

export const hasSettings = (settings: RegistrationSettings): boolean =>
  settings.contacts.length > 0 || settings.nameservers.length > 0 || settings.period !== undefined;

/** Trims what the form holds and leaves out rows that are not complete, so that a profile never holds half a contact. */
export function settingsOf(values: {
  contacts: readonly { label: string; id: string }[];
  nameservers: readonly { host: string }[];
  periodValue: string;
  periodUnit: "y" | "m";
}): RegistrationSettings {
  const value = Number(values.periodValue.trim());
  return {
    contacts: values.contacts.filter((contact) => contact.label !== "" && contact.id.trim() !== "").map((contact) => ({ label: contact.label, id: contact.id.trim() })),
    nameservers: values.nameservers.map((server) => server.host.trim()).filter((host) => host !== ""),
    period: Number.isInteger(value) && value >= 1 && value <= 999 ? { value, unit: values.periodUnit } : undefined,
  };
}

function parseSettings(entry: Record<string, unknown>): RegistrationSettings | undefined {
  if (!Array.isArray(entry.contacts) || !Array.isArray(entry.nameservers)) return undefined;
  const contacts: RegistrationSettings["contacts"] = [];
  for (const contact of entry.contacts as unknown[]) {
    if (!isRecord(contact) || typeof contact.label !== "string" || typeof contact.id !== "string") return undefined;
    contacts.push({ label: contact.label, id: contact.id });
  }
  if (!(entry.nameservers as unknown[]).every((host) => typeof host === "string")) return undefined;
  let period: RegistrationSettings["period"];
  if (entry.period !== undefined) {
    const stored = entry.period;
    if (!isRecord(stored) || !Number.isInteger(stored.value) || (stored.value as number) < 1 || (stored.value as number) > 999 || (stored.unit !== "y" && stored.unit !== "m")) return undefined;
    period = { value: stored.value as number, unit: stored.unit };
  }
  return { contacts, nameservers: entry.nameservers as string[], period };
}

/** The stored profiles. An entry that is not a profile, or whose name is taken, is left out. */
export function loadRegistrationProfiles(storage: Pick<Storage, "getItem"> = localStorage): RegistrationProfile[] {
  try {
    const raw = storage.getItem(STORAGE_KEY);
    const parsed: unknown = raw === null ? [] : JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    const profiles: RegistrationProfile[] = [];
    for (const entry of parsed as unknown[]) {
      if (!isRecord(entry) || typeof entry.id !== "string" || typeof entry.name !== "string" || profileNameProblem(entry.name)) continue;
      const settings = parseSettings(entry);
      const name = entry.name.trim();
      if (settings && !profiles.some((known) => known.id === entry.id || sameName(known.name, name))) profiles.push({ id: entry.id, name, ...settings });
    }
    return profiles;
  } catch {
    return [];
  }
}

export function saveRegistrationProfiles(profiles: readonly RegistrationProfile[], storage: Pick<Storage, "setItem"> = localStorage): void {
  try {
    storage.setItem(STORAGE_KEY, JSON.stringify(profiles));
  } catch {
    // Storage can be unavailable or full; the profiles still work until the page is reloaded.
  }
}

function newProfileId(): string {
  return `rp-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;
}

export const findProfileByName = (profiles: readonly RegistrationProfile[], name: string): RegistrationProfile | undefined =>
  profiles.find((known) => sameName(known.name, name));

/** Stores a profile under its name; a profile of that name is replaced. */
export function storeRegistrationProfile(
  profiles: readonly RegistrationProfile[],
  entry: { name: string } & RegistrationSettings,
): { profiles: RegistrationProfile[]; saved: RegistrationProfile } {
  const name = entry.name.trim();
  const saved: RegistrationProfile = { ...entry, name, id: findProfileByName(profiles, name)?.id ?? newProfileId() };
  const exists = profiles.some((known) => known.id === saved.id);
  return { profiles: exists ? profiles.map((known) => (known.id === saved.id ? saved : known)) : [...profiles, saved], saved };
}

export const removeRegistrationProfile = (profiles: readonly RegistrationProfile[], id: string): RegistrationProfile[] => profiles.filter((known) => known.id !== id);
