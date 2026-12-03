import type { RppExtensionModule } from "../../ExtensionModule";

const SIDN_OBJECTS = ["domainName", "contact", "host"] as const;
const SIDN_PROPERTIES = ["properties"] as const;

/** The CIRA Fury-2.1 properties carried by the SIDN EPP extension. */
export const SIDN_EPP: RppExtensionModule = {
  id: "nl.sidn.rpp.epp",
  displayName: "RPP SIDN EPP",
  supportedVersions: ["0.1.0"],
  objects: [],
  addedMembers: Object.fromEntries(SIDN_OBJECTS.map((objectType) => [objectType, SIDN_PROPERTIES])),
  schemaDefinitions: Object.fromEntries(
    SIDN_OBJECTS.map((objectType) => [
      objectType,
      {
        create: "ext.sidn-epp.object.create",
        read: "ext.sidn-epp.object.read",
        update: "ext.sidn-epp.object.update",
      },
    ]),
  ),
  specification: "https://github.com/pawel-kow/ietf-rpp-api-epp-proxy-python/blob/main/docs/extensions/sidn-epp-extension.md",
  schemaId: "https://github.com/pawel-kow/ietf-rpp-api-epp-proxy-python/blob/main/.spec/sidn-epp-extension.schema.json",
};
