import { describe, expect, it } from "vitest";
import { clientLabelsOf, statusMembersOf, statusRowProblems, validateStatusEntries, type StatusEntryInput } from "./createStatus";

const entry = (label: string, reason = "", due = ""): StatusEntryInput => ({ label, reason, due });

describe("statusMembersOf", () => {
  it("builds one typed member per entry", () => {
    expect(statusMembersOf("domainName", [entry("clientHold", "Dispute"), entry("clientUpdateProhibited")])).toEqual([
      { "@type": "domainStatus", label: "clientHold", reason: "Dispute" },
      { "@type": "domainStatus", label: "clientUpdateProhibited" },
    ]);
  });

  it("gives nothing when no entry was filled in", () => {
    expect(statusMembersOf("host", undefined)).toBeUndefined();
    expect(statusMembersOf("host", [])).toBeUndefined();
    expect(statusMembersOf("host", [entry("")])).toBeUndefined();
  });

  it("sends the due date as RFC 3339 and leaves an empty one out", () => {
    const [member] = statusMembersOf("contact", [entry("clientDeleteProhibited", "", "2027-01-31T12:00")]) ?? [];
    expect(member?.due).toBe(new Date("2027-01-31T12:00").toISOString());
    expect(member).not.toHaveProperty("reason");
  });

  it("types the member by object", () => {
    expect(statusMembersOf("organisation", [entry("hold")])?.[0]?.["@type"]).toBe("organisationStatus");
  });
});

describe("validateStatusEntries", () => {
  it("accepts client-settable labels once", () => {
    expect(validateStatusEntries("domainName", [entry("clientHold"), entry("clientRenewProhibited")])).toEqual([{}, {}]);
  });

  it("refuses a label the client may not set, an empty label with other values, and a duplicate", () => {
    const errors = validateStatusEntries("host", [entry("serverDeleteProhibited"), entry("", "why"), entry("clientDeleteProhibited"), entry("clientDeleteProhibited")]);
    expect(errors.map((error) => error.label)).toEqual(["notAllowed", "required", undefined, "duplicate"]);
  });

  it("refuses a due date that is not a date", () => {
    expect(validateStatusEntries("contact", [entry("clientUpdateProhibited", "", "soon")])[0]?.due).toBe("invalidDate");
  });

  it("lets a schema narrow the labels", () => {
    expect(validateStatusEntries("domainName", [entry("clientHold")], ["clientRenewProhibited"])[0]?.label).toBe("notAllowed");
  });

  it("knows the client-settable labels of each object", () => {
    expect(clientLabelsOf("host")).toEqual(["clientDeleteProhibited", "clientUpdateProhibited"]);
  });
});

describe("statusRowProblems", () => {
  it("groups server reasons by the status row their path names", () => {
    const rows = statusRowProblems([
      { paths: ["$.status[1].label", "$.status[1]"], reason: "Not allowed" },
      { paths: ["$.status[0].due"], reason: "Due not supported" },
      { paths: ["$.hostName"], reason: "other" },
    ]);
    expect(rows.get(1)).toEqual(["Not allowed"]);
    expect(rows.get(0)).toEqual(["Due not supported"]);
    expect(rows.size).toBe(2);
  });
});
