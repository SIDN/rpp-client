import { describe, expect, it } from "vitest";
import { LIFECYCLES } from "@/rpp/core/status/lifecycles";
import { en } from "@/i18n/locales/en";
import { placeDiagram, stateLines, type Box } from "./lifecycleLayout";

const DIAGRAMS = LIFECYCLES.flatMap((lifecycle) => lifecycle.diagrams);

const overlaps = (a: Box, b: Box) =>
  a.x < b.x + b.width && b.x < a.x + a.width && a.y < b.y + b.height && b.y < a.y + a.height;

const contains = (outer: Box, inner: Box) =>
  inner.x >= outer.x && inner.y >= outer.y && inner.x + inner.width <= outer.x + outer.width && inner.y + inner.height <= outer.y + outer.height;

describe("lifecycle layout", () => {
  it.each(DIAGRAMS.map((diagram) => [diagram.id, diagram] as const))("places %s inside its canvas without overlaps", (_, diagram) => {
    const placed = placeDiagram(diagram);
    const canvas = { x: 0, y: 0, width: placed.width, height: placed.height };
    for (const { box } of placed.states) expect(contains(canvas, box)).toBe(true);

    const members = new Set(diagram.states.flatMap((state) => state.members ?? []));
    const free = placed.states.filter(({ state }) => state.kind !== "group" && !members.has(state.id));
    for (const [i, a] of free.entries()) {
      for (const b of free.slice(i + 1)) expect(overlaps(a.box, b.box), `${a.state.id} / ${b.state.id}`).toBe(false);
    }
    for (const { state, box } of placed.states.filter(({ state }) => state.kind === "group")) {
      for (const member of placed.states.filter(({ state: inner }) => state.members?.includes(inner.id))) {
        expect(contains(box, member.box), member.state.id).toBe(true);
      }
    }
    expect(placed.transitions).toHaveLength(diagram.transitions.length);
  });

  it("has a description for every numbered step", () => {
    for (const diagram of DIAGRAMS) {
      for (const step of diagram.steps) expect(en, `${diagram.id}.${step}`).toHaveProperty([`start.step.${diagram.id}.${step}`]);
    }
  });

  it("puts the joiner between statuses on their own lines", () => {
    expect(stateLines({ id: "x", kind: "operational", statuses: ["ok", "inactive"], combination: "oneOf" })).toEqual([
      { joiner: undefined, status: "ok" },
      { joiner: "oneOf", status: "inactive" },
    ]);
  });

  it("refuses a diagram without a placement", () => {
    expect(() => placeDiagram({ id: "unknown", figure: 0, section: "0", steps: [], states: [], transitions: [] })).toThrow();
  });
});
