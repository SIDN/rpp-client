import { describe, expect, it } from "vitest";
import { DEFAULT_LIFECYCLE_SUBJECT, isLifecycleSubject, LIFECYCLES, lifecycleOf } from "./lifecycles";
import { STATUS_VOCABULARIES } from "./statuses";

describe("status lifecycles", () => {
  it("draws every transition between states of its own diagram", () => {
    for (const { diagrams } of LIFECYCLES) {
      for (const diagram of diagrams) {
        const ids = new Set(diagram.states.map((state) => state.id));
        for (const transition of diagram.transitions) {
          if (transition.from !== "start") expect(ids, `${diagram.id}: ${transition.from}`).toContain(transition.from);
          expect(ids, `${diagram.id}: ${transition.to}`).toContain(transition.to);
        }
        for (const state of diagram.states) {
          for (const member of state.members ?? []) expect(ids, `${diagram.id}: ${member}`).toContain(member);
        }
      }
    }
  });

  it("numbers only steps the diagram describes, and describes each one", () => {
    for (const { diagrams } of LIFECYCLES) {
      for (const diagram of diagrams) {
        const used = [
          ...diagram.states.flatMap((state) => (state.step === undefined ? [] : [state.step])),
          ...diagram.transitions.flatMap((transition) => (transition.step === undefined ? [] : [transition.step])),
        ];
        for (const step of used) expect(diagram.steps, `${diagram.id}: ${step}`).toContain(step);
        for (const step of diagram.steps) expect(used, `${diagram.id}: ${step}`).toContain(step);
      }
    }
  });

  it("uses only labels of the object's status vocabulary, and keeps flags out of the states", () => {
    for (const { subject, statusType, diagrams, flags } of LIFECYCLES) {
      const vocabulary: readonly string[] = STATUS_VOCABULARIES[statusType].read;
      for (const flag of flags) expect(vocabulary, `${subject}: ${flag}`).toContain(flag);
      for (const state of diagrams[0]?.states ?? []) {
        for (const status of state.statuses) expect(vocabulary, `${subject}: ${status}`).toContain(status);
      }
      expect(flags.some((flag) => flag.startsWith("pending"))).toBe(false);
    }
  });

  it("defaults to the domain name and rejects unknown subjects", () => {
    expect(lifecycleOf(DEFAULT_LIFECYCLE_SUBJECT).diagrams.map((diagram) => diagram.figure)).toEqual([4, 5]);
    expect(isLifecycleSubject("user")).toBe(true);
    expect(isLifecycleSubject("registrar")).toBe(false);
    expect(isLifecycleSubject(null)).toBe(false);
  });
});
