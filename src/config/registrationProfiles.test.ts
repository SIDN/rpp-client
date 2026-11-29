import { describe, expect, it } from "vitest";
import { loadRegistrationProfiles, removeRegistrationProfile, settingsOf, storeRegistrationProfile } from "./registrationProfiles";

const store = (raw: unknown) => ({ getItem: () => JSON.stringify(raw) });
const settings = { contacts: [{ label: "tech", id: "C-2" }], nameservers: ["ns1.example.test"], period: { value: 2, unit: "y" as const } };

describe("registration profiles", () => {
  it("drops invalid entries and duplicate names when loading", () => {
    const loaded = loadRegistrationProfiles(
      store([
        { id: "a", name: "Standard", ...settings },
        { id: "b", name: "standard", ...settings },
        { id: "c", name: "Bad period", ...settings, period: { value: 0, unit: "y" } },
        { id: "d", name: "Bad contacts", ...settings, contacts: [1] },
        "nope",
      ]),
    );
    expect(loaded.map((profile) => profile.id)).toEqual(["a"]);
  });

  it("replaces a profile of the same name and removes by id", () => {
    const first = storeRegistrationProfile([], { name: "Std", ...settings });
    const second = storeRegistrationProfile(first.profiles, { name: " std ", ...settings, nameservers: ["ns9.example.test"] });
    expect(second.profiles).toHaveLength(1);
    expect(second.saved.id).toBe(first.saved.id);
    expect(second.profiles[0]?.nameservers).toEqual(["ns9.example.test"]);
    expect(removeRegistrationProfile(second.profiles, second.saved.id)).toEqual([]);
  });

  it("keeps only complete rows and a valid period from the form", () => {
    expect(
      settingsOf({
        contacts: [{ label: "tech", id: "C-2" }, { label: "admin", id: " " }],
        nameservers: [{ host: " ns1.example.test " }, { host: "" }],
        periodValue: "1.5",
        periodUnit: "m",
      }),
    ).toEqual({ contacts: [{ label: "tech", id: "C-2" }], nameservers: ["ns1.example.test"], period: undefined });
  });
});
