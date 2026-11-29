import type { LifecycleActor, LifecycleDiagram, LifecycleState, LifecycleTransition } from "@/rpp/core/status/lifecycles";

export interface Point {
  x: number;
  y: number;
}

export interface Box {
  /** Top left corner. */
  x: number;
  y: number;
  width: number;
  height: number;
}

interface DiagramPlacement {
  width: number;
  height: number;
  nodeWidth: number;
  /** Centres of the states; a group gives its whole box instead. */
  at: Readonly<Record<string, Point | Box>>;
}

const hostOrContact = (): DiagramPlacement => ({
  width: 670,
  height: 540,
  nodeWidth: 176,
  at: {
    pendingCreate: { x: 300, y: 100 },
    ok: { x: 300, y: 230 },
    pendingUpdate: { x: 560, y: 170 },
    pendingTransfer: { x: 560, y: 290 },
    pendingDelete: { x: 300, y: 370 },
    purged: { x: 300, y: 490 },
  },
});

// Hand placed after the draft's own figures, so the drawing reads like the one in the draft.
const PLACEMENTS: Readonly<Record<string, DiagramPlacement>> = {
  domainName: {
    width: 680,
    height: 580,
    nodeWidth: 176,
    at: {
      pendingCreate: { x: 300, y: 100 },
      ok: { x: 300, y: 240 },
      pendingUpdate: { x: 570, y: 140 },
      pendingRenew: { x: 570, y: 240 },
      pendingTransfer: { x: 570, y: 340 },
      pendingDelete: { x: 300, y: 390 },
      purged: { x: 160, y: 520 },
      redemption: { x: 440, y: 520 },
    },
  },
  domainNameRgp: {
    width: 640,
    height: 450,
    nodeWidth: 196,
    at: {
      ok: { x: 120, y: 80 },
      redemption: { x: 510, y: 80 },
      pendingRestore: { x: 270, y: 250 },
      rgpPendingDelete: { x: 510, y: 250 },
      purged: { x: 510, y: 400 },
    },
  },
  host: hostOrContact(),
  contact: hostOrContact(),
  organisationRole: {
    width: 680,
    height: 360,
    nodeWidth: 224,
    at: {
      ok: { x: 140, y: 100 },
      prohibited: { x: 530, y: 100 },
      okLinked: { x: 140, y: 290 },
      prohibitedLinked: { x: 530, y: 290 },
    },
  },
  organisation: {
    width: 660,
    height: 690,
    nodeWidth: 150,
    at: {
      pendingCreate: { x: 330, y: 90 },
      operational: { x: 40, y: 160, width: 580, height: 250 },
      ok: { x: 180, y: 250 },
      hold: { x: 480, y: 250 },
      terminated: { x: 330, y: 360 },
      pendingUpdate: { x: 180, y: 520 },
      pendingDelete: { x: 480, y: 520 },
      purged: { x: 480, y: 640 },
    },
  },
  user: {
    width: 660,
    height: 540,
    nodeWidth: 176,
    at: {
      pending: { x: 330, y: 90 },
      active: { x: 170, y: 230 },
      suspended: { x: 490, y: 230 },
      deactivated: { x: 330, y: 370 },
      purged: { x: 330, y: 490 },
    },
  },
};

export const LINE_HEIGHT = 18;
const PADDING = 22;
const START_GAP = 40;
/** How far apart the lines of a transition and its reverse run. */
const LANE = 7;
const ARROW = 9;

export type LineJoiner = "with" | "all" | "oneOf" | "anyOf";

/** The text lines of a state: the statuses that always come along, then the combination of the others. */
export function stateLines(state: LifecycleState): { joiner: LineJoiner | undefined; status: string }[] {
  const lines: { joiner: LineJoiner | undefined; status: string }[] = (state.with ?? []).map((status) => ({ joiner: undefined, status }));
  state.statuses.forEach((status, index) => {
    lines.push({ joiner: index === 0 ? (lines.length > 0 ? "with" : undefined) : state.combination, status });
  });
  return lines;
}

/** A state box holds its statuses, or a name, and a note where the state goes on in another figure. */
const lineCount = (state: LifecycleState) => Math.max(1, stateLines(state).length) + (state.kind === "continued" ? 1 : 0);

export interface PlacedState {
  state: LifecycleState;
  box: Box;
}

export interface PlacedTransition {
  transition: LifecycleTransition;
  from: Point;
  /** Where the line stops and the arrow head starts. */
  to: Point;
  arrow: readonly [Point, Point, Point];
  /** Where the step number sits, on the line. */
  label: Point;
}

export interface PlacedDiagram {
  width: number;
  height: number;
  states: PlacedState[];
  transitions: PlacedTransition[];
  /** The dots where an object comes into being, with the step that starts there. */
  starts: { at: Point; step: number | undefined }[];
}

const isBox = (value: Point | Box): value is Box => "width" in value;

const centreOf = (box: Box): Point => ({ x: box.x + box.width / 2, y: box.y + box.height / 2 });

/** A line to a group leaves it straight towards the other end where it can, not from the middle of the group. */
function anchorOf(box: Box, group: boolean, other: Point): Point {
  const centre = centreOf(box);
  if (!group) return centre;
  const margin = 24;
  return { x: Math.min(Math.max(other.x, box.x + margin), box.x + box.width - margin), y: centre.y };
}

const plus = (a: Point, b: Point, scale = 1): Point => ({ x: a.x + b.x * scale, y: a.y + b.y * scale });

/** Where a ray from a point inside a box leaves it. */
function exit(box: Box, from: Point, direction: Point): Point {
  const limits: number[] = [];
  if (direction.x > 0) limits.push((box.x + box.width - from.x) / direction.x);
  if (direction.x < 0) limits.push((box.x - from.x) / direction.x);
  if (direction.y > 0) limits.push((box.y + box.height - from.y) / direction.y);
  if (direction.y < 0) limits.push((box.y - from.y) / direction.y);
  return plus(from, direction, Math.min(...limits));
}

export function placeDiagram(diagram: LifecycleDiagram): PlacedDiagram {
  const placement = PLACEMENTS[diagram.id];
  if (!placement) throw new Error(`No placement for the ${diagram.id} diagram.`);
  const boxes = new Map<string, Box>();
  const groups = new Set(diagram.states.filter((state) => state.kind === "group").map((state) => state.id));
  const states = diagram.states.map((state): PlacedState => {
    const at = placement.at[state.id];
    if (!at) throw new Error(`No place for the ${state.id} state of the ${diagram.id} diagram.`);
    const height = PADDING + lineCount(state) * LINE_HEIGHT;
    const box = isBox(at) ? at : { x: at.x - placement.nodeWidth / 2, y: at.y - height / 2, width: placement.nodeWidth, height };
    boxes.set(state.id, box);
    return { state, box };
  });

  const starts: PlacedDiagram["starts"] = [];
  const transitions = diagram.transitions.map((transition): PlacedTransition => {
    const target = boxes.get(transition.to);
    const source = transition.from === "start" ? undefined : boxes.get(transition.from);
    if (!target || (transition.from !== "start" && !source)) {
      throw new Error(`The ${diagram.id} diagram has no state for ${transition.from} to ${transition.to}.`);
    }

    const a = source ? anchorOf(source, groups.has(transition.from), centreOf(target)) : { x: centreOf(target).x, y: target.y - START_GAP };
    const b = anchorOf(target, groups.has(transition.to), a);
    const length = Math.hypot(b.x - a.x, b.y - a.y);
    const unit = { x: (b.x - a.x) / length, y: (b.y - a.y) / length };
    const normal = { x: -unit.y, y: unit.x };
    const paired = diagram.transitions.some((other) => other.from === transition.to && other.to === transition.from);
    const lane = paired ? LANE : 0;

    if (!source) starts.push({ at: a, step: transition.step });
    const from = source ? exit(source, plus(a, normal, lane), unit) : plus(a, unit, 6);
    const end = plus(exit(target, plus(b, normal, lane), { x: -unit.x, y: -unit.y }), unit, -2);
    const base = plus(end, unit, -ARROW);
    const arrow = [end, plus(base, normal, ARROW / 2), plus(base, normal, -ARROW / 2)] as const;
    const span = Math.hypot(end.x - from.x, end.y - from.y);
    // A pair of lines carries two numbers; each sits towards its own start, so they do not overlap.
    const label = plus(from, unit, span * (paired ? 0.36 : 0.5));
    return { transition, from, to: base, arrow, label };
  });

  return { width: placement.width, height: placement.height, states, transitions, starts };
}

/** Who acts in a step, as far as the figure tells: the actors of its transitions. */
export const actorsOf = (diagram: LifecycleDiagram, step: number): LifecycleActor[] => [
  ...new Set(diagram.transitions.filter((transition) => transition.step === step).map((transition) => transition.actor)),
];
