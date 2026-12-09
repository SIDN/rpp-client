import { describe, expect, it } from "vitest";
import { createStatusSupport } from "./createStatusSupport";

const withStatus = (labels?: string[]) => ({
  $defs: {
    "host.create": { type: "object", properties: { hostName: { type: "string" }, status: { type: "array", items: { $ref: "#/$defs/hostStatus.create" } } } },
    "hostStatus.create": { type: "object", properties: { label: labels ? { enum: labels } : { type: "string" }, reason: { type: "string" } } },
    "contact.create": { type: "object", properties: { id: { type: "string" } } },
  },
});

describe("createStatusSupport", () => {
  it("is available where the create view declares status", () => {
    expect(createStatusSupport(withStatus(), "host")).toEqual({ status: "available", labels: ["clientDeleteProhibited", "clientUpdateProhibited"] });
  });

  it("is unavailable where it does not", () => {
    expect(createStatusSupport(withStatus(), "contact")).toEqual({ status: "unavailable" });
  });

  it("is unknown without a schema", () => {
    expect(createStatusSupport(undefined, "host")).toEqual({ status: "unknown" });
  });

  it("narrows the labels to the ones the schema lists and never adds one", () => {
    expect(createStatusSupport(withStatus(["clientUpdateProhibited", "serverHold"]), "host")).toEqual({ status: "available", labels: ["clientUpdateProhibited"] });
  });
});
