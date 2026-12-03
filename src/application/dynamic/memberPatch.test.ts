import { describe, expect, it } from "vitest";
import { memberPatch } from "./memberPatch";

describe("memberPatch", () => {
  const verification = { "@type": "verificationInformation", method: "email" };

  it("adds, replaces and removes members, and leaves alone what did not change or is not compared", () => {
    expect(
      memberPatch(
        { verifications: [verification], disclose: { "@type": "disclose", flag: false }, keep: 1, other: "x" },
        { verifications: [verification, { ...verification, method: "phone" }], keep: 1, note: "n", other: "y" },
        ["verifications", "disclose", "keep", "note"],
      ),
    ).toEqual([
      { op: "replace", path: "/verifications", value: [verification, { ...verification, method: "phone" }] },
      { op: "remove", path: "/disclose" },
      { op: "add", path: "/note", value: "n" },
    ]);
  });

  it("compares objects member by member, in any order", () => {
    expect(memberPatch({ a: { x: 1, y: [1, 2] } }, { a: { y: [1, 2], x: 1 } }, ["a"])).toEqual([]);
  });

  it("escapes the member name in the pointer (RFC 6901)", () => {
    expect(memberPatch({}, { "a/b~c": 1 }, ["a/b~c"])).toEqual([{ op: "add", path: "/a~1b~0c", value: 1 }]);
  });
});
