/**
 * Version compatibility of extensions, presets and profiles.
 *
 * Core §12 (Versioning) uses Semantic Versioning, "where major version number is used to indicate breaking changes".
 * A higher minor or patch version of the same major version is therefore read as backwards compatible: what a client
 * implements for 0.2.0 still works with a server that advertises 0.4.0, and a saved choice of preset 1.0 still applies
 * to 1.1 on the server. The reverse is not true: a server at a lower minor version may lack what the client relies on.
 *
 * Project assumption (documented in docs/agents/implementation-status.md): the rule is applied to major version 0 as
 * well, although SemVer 2.0.0 §4 allows anything to change there, because the drafts and the extensions they define
 * are all still at 0.x. Versions with a pre-release part, and anything that is not a SemVer-like version, are matched
 * exactly only. Versions such as `1.0` (core §14, `1*DIGIT "." 1*DIGIT`) are read with patch 0.
 */

export interface ParsedVersion {
  major: number;
  minor: number;
  patch: number;
  /** Set when the version has a pre-release part (`-alpha.1`); such versions only match exactly. */
  preRelease: string | undefined;
}

const VERSION = /^(0|[1-9]\d*)\.(0|[1-9]\d*)(?:\.(0|[1-9]\d*))?(?:-([0-9A-Za-z.-]+))?(?:\+[0-9A-Za-z.-]+)?$/;

/** Undefined for anything that is not `MAJOR.MINOR[.PATCH][-PRE][+BUILD]`. */
export function parseVersion(version: string): ParsedVersion | undefined {
  const match = VERSION.exec(version);
  if (!match) return undefined;
  const [, major, minor, patch, preRelease] = match;
  return { major: Number(major), minor: Number(minor), patch: patch === undefined ? 0 : Number(patch), preRelease };
}

/** How an advertised version relates to one the client implements or asked for. */
export type VersionMatch =
  | { kind: "exact" }
  /** Same major version, advertised minor version at least the implemented one. */
  | { kind: "compatible"; implemented: string };

/**
 * Whether a server that advertises `advertised` can be used by a client that implements (or chose) `implemented`.
 * Undefined when it cannot.
 */
export function matchVersion(implemented: string, advertised: string): VersionMatch | undefined {
  if (implemented === advertised) return { kind: "exact" };
  const own = parseVersion(implemented);
  const offered = parseVersion(advertised);
  if (!own || !offered || own.preRelease !== undefined || offered.preRelease !== undefined) return undefined;
  if (own.major !== offered.major || offered.minor < own.minor) return undefined;
  if (offered.minor === own.minor && offered.patch === own.patch) return { kind: "exact" };
  return { kind: "compatible", implemented };
}

export function isCompatibleVersion(implemented: string, advertised: string): boolean {
  return matchVersion(implemented, advertised) !== undefined;
}

/** Orders by major, minor and patch; versions that do not parse sort first. */
export function compareVersions(a: string, b: string): number {
  const left = parseVersion(a);
  const right = parseVersion(b);
  if (!left || !right) return left ? 1 : right ? -1 : 0;
  return left.major - right.major || left.minor - right.minor || left.patch - right.patch;
}

/**
 * The implemented version an advertised one matches best: an exact match, else the highest compatible one.
 * Undefined when none is compatible.
 */
export function bestImplementedVersion(implemented: readonly string[], advertised: string): VersionMatch | undefined {
  const matches = implemented
    .filter((version) => isCompatibleVersion(version, advertised))
    .sort((a, b) => compareVersions(b, a))
    .map((version) => matchVersion(version, advertised))
    .filter((match): match is VersionMatch => match !== undefined);
  return matches.find((match) => match.kind === "exact") ?? matches[0];
}

/**
 * The entry of `offered` that `wanted` refers to: the exact identifier and version, else the highest version of the
 * same identifier that is compatible with it.
 */
export function findCompatibleReference<T extends { id: string; version: string }>(
  offered: readonly T[],
  wanted: { id: string; version: string },
): T | undefined {
  const sameId = offered.filter((entry) => entry.id === wanted.id);
  return (
    sameId.find((entry) => entry.version === wanted.version) ??
    sameId.filter((entry) => isCompatibleVersion(wanted.version, entry.version)).sort((a, b) => compareVersions(b.version, a.version))[0]
  );
}
