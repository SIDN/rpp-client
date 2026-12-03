import type { ServerExtension } from "./capability-types";
import { bestImplementedVersion, type VersionMatch } from "./versioning";

/** What the client has implemented for one extension; an extension module declares at least this. */
export interface LocalExtensionSupport {
  id: string;
  /**
   * The versions implemented. An advertised version of the same major version and a higher minor version is
   * backwards compatible (core §12, Semantic Versioning) and is supported too; see `versioning.ts`.
   */
  supportedVersions: readonly string[];
}

export type ExtensionAvailability =
  /** `match` tells whether the client implements the advertised version itself or an older compatible one. */
  | { status: "available"; advertised: ServerExtension; match: VersionMatch }
  /** The client implements the extension, but in no version compatible with the one the server advertises. */
  | { status: "version-mismatch"; advertised: ServerExtension; supportedVersions: readonly string[] }
  /** Advertised, but the client has no implementation. Stays visible for diagnostics. */
  | { status: "unrecognized"; advertised: ServerExtension };

export interface ExtensionDetection {
  /** One entry per advertised extension, in the order given. */
  advertised: ExtensionAvailability[];
  /** Implemented locally, but the server advertises no version of it. */
  notAdvertised: LocalExtensionSupport[];
}

/** Classifies advertised extensions against the local implementations. Having code for an extension never makes it available. */
export function detectExtensions(
  advertised: readonly ServerExtension[],
  local: readonly LocalExtensionSupport[],
): ExtensionDetection {
  const localById = new Map(local.map((support) => [support.id, support]));
  return {
    advertised: advertised.map((extension): ExtensionAvailability => {
      const support = localById.get(extension.id);
      if (!support) return { status: "unrecognized", advertised: extension };
      const match = bestImplementedVersion(support.supportedVersions, extension.version);
      if (match) return { status: "available", advertised: extension, match };
      return { status: "version-mismatch", advertised: extension, supportedVersions: support.supportedVersions };
    }),
    notAdvertised: local.filter((support) => !advertised.some((extension) => extension.id === support.id)),
  };
}
