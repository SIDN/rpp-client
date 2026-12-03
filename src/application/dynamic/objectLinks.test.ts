import { describe, expect, it } from "vitest";
import planets from "@/test/fixtures/planets-preset-schema.json";
import { objectLinkOf } from "./objectLinks";
import { unknownObjectTypes } from "./dynamicObjects";
import type { CapabilitySnapshot } from "@/rpp/discovery/capability-types";

const offered = ["planet", "satellite", "host", "domainName"];

describe("objectLinkOf", () => {
  it("links an object of an unknown type by the identifier of its reference view", () => {
    expect(objectLinkOf({ "@type": "planet", id: "Mars" }, { offered, schema: planets })).toEqual({
      type: "planet",
      member: "id",
      identifier: "Mars",
      to: "/objects/planet?name=Mars&tab=info&run=1",
    });
  });

  it("links a known resource to its own screen, without needing a schema", () => {
    expect(objectLinkOf({ "@type": "host", hostName: "ns1.example" }, { offered, schema: undefined })?.to).toBe("/hosts?name=ns1.example&tab=info&run=1");
  });

  it("links nothing the server does not offer, nothing without @type and nothing without its identifier", () => {
    expect(objectLinkOf({ "@type": "contact", id: "C-1" }, { offered, schema: planets })).toBeUndefined();
    expect(objectLinkOf({ id: "Mars" }, { offered, schema: planets })).toBeUndefined();
    expect(objectLinkOf({ "@type": "planet" }, { offered, schema: planets })).toBeUndefined();
    expect(objectLinkOf({ "@type": "planet", id: "Mars" }, { offered, schema: undefined })).toBeUndefined();
  });
});

describe("unknownObjectTypes", () => {
  it("leaves out the resources of the drafts and the objects of bundled extensions", () => {
    const snapshot = { objects: ["domainName", "message", "requestContact", "planet", "satellite"] } as CapabilitySnapshot;
    expect(unknownObjectTypes(snapshot)).toEqual(["planet", "satellite"]);
  });
});
