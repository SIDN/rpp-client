import type { CapabilitySnapshot, PresetCapability, ServerExtension, ServerVersion, VersionedReference } from "./capability-types";
import { findCompatibleReference } from "./versioning";

const sameReference = (a: VersionedReference, b: VersionedReference) => a.id === b.id && a.version === b.version;

/** The extensions the document lists plus those only its presets list, once per identifier and version. */
export function advertisedExtensions(snapshot: CapabilitySnapshot): ServerExtension[] {
  const result = [...snapshot.extensions];
  for (const extension of snapshot.presets.flatMap((preset) => preset.extensions)) {
    if (!result.some((known) => sameReference(known, extension))) result.push(extension);
  }
  return result;
}

/**
 * Without a version, the first preset of that identifier. With one, the preset of exactly that version, else the
 * highest version the server offers that is backwards compatible with it (core §12, see `versioning.ts`), so that a
 * choice of 1.0 still applies when the server has moved to 1.1. Requests then name the version the server offers.
 */
export function findPreset(snapshot: CapabilitySnapshot, id: string, version?: string): PresetCapability | undefined {
  if (version === undefined) return snapshot.presets.find((preset) => preset.id === id);
  return findCompatibleReference(snapshot.presets, { id, version });
}

/** Undefined unless the document marks exactly one preset as default. */
export function defaultPreset(snapshot: CapabilitySnapshot): PresetCapability | undefined {
  const defaults = snapshot.presets.filter((preset) => preset.isDefault);
  return defaults.length === 1 ? defaults[0] : undefined;
}

/**
 * The extensions in effect under a preset (matched as by `findPreset`), or the default preset when none is given.
 * Undefined when the server does not offer that preset.
 */
export function extensionsOfPreset(snapshot: CapabilitySnapshot, preset?: VersionedReference): ServerExtension[] | undefined {
  const offered = preset ? findPreset(snapshot, preset.id, preset.version) : defaultPreset(snapshot);
  return offered?.extensions;
}

export function supportsObject(snapshot: CapabilitySnapshot, objectType: string): boolean {
  return snapshot.objects.includes(objectType);
}

export function findVersion(snapshot: CapabilitySnapshot, version: string): ServerVersion | undefined {
  return snapshot.versions.find((entry) => entry.version === version);
}

export type ExtensionEffect =
  | { status: "in-effect" }
  /** Not applied: the preset in effect (`preset`) does not include it, or no preset is in effect. */
  | { status: "not-in-effect"; preset: VersionedReference | undefined };

/**
 * Whether the server applies an extension, as it advertises it (exact identifier and version), to requests made under
 * `preset` (else its default preset). A server without presets applies what its `extensions` list (json, Presets).
 * This says nothing about whether this client implements the extension; see `activationOf` for that.
 */
export function extensionEffect(snapshot: CapabilitySnapshot, extension: VersionedReference, preset?: VersionedReference): ExtensionEffect {
  if (snapshot.presets.length === 0) {
    return snapshot.extensions.some((listed) => sameReference(listed, extension)) ? { status: "in-effect" } : { status: "not-in-effect", preset: undefined };
  }
  const inEffect = preset ? findPreset(snapshot, preset.id, preset.version) : defaultPreset(snapshot);
  if (inEffect?.extensions.some((listed) => sameReference(listed, extension))) return { status: "in-effect" };
  return { status: "not-in-effect", preset: inEffect && { id: inEffect.id, version: inEffect.version } };
}
