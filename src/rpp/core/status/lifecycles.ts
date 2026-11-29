// The status state diagrams of the data objects draft (draft-ietf-rpp-data-objects, sections 9.3 to 9.8, figures 4 to
// 10), transcribed as data. Step numbers are the numbers of the draft's state descriptions, so a reader can follow
// along in the draft. Only what the figures show is here: no transitions are added or inferred.
import type { StatusType } from "./statuses";

/** Who starts a transition: a client by an operation, the server, or either of them. */
export type LifecycleActor = "client" | "server" | "either";

/** How the statuses of a state hold together: all at once, exactly one of them, or one or more of them. */
export type StatusCombination = "all" | "oneOf" | "anyOf";

export type LifecycleStateKind = "pending" | "operational" | "end" | "continued" | "group";

export interface LifecycleState {
  id: string;
  kind: LifecycleStateKind;
  /** Status labels as the draft writes them; empty for a state without a status, such as purged. */
  statuses: readonly string[];
  combination: StatusCombination;
  /** Statuses that come with every combination, such as linked next to a link prohibition. */
  with?: readonly string[];
  /** The draft's state description, where the figure numbers the state. */
  step?: number;
  /** For a group: the states inside it. */
  members?: readonly string[];
}

export interface LifecycleTransition {
  from: string | "start";
  to: string;
  actor: LifecycleActor;
  step?: number;
}

export interface LifecycleDiagram {
  id: string;
  /** The figure of the draft, and the section that holds it. */
  figure: number;
  section: string;
  /** The step numbers of the draft's state descriptions, in order. */
  steps: readonly number[];
  states: readonly LifecycleState[];
  transitions: readonly LifecycleTransition[];
}

export type LifecycleSubject = "domainName" | "contact" | "host" | "organisation" | "organisationRole" | "user";

export interface ObjectLifecycle {
  subject: LifecycleSubject;
  statusType: StatusType;
  diagrams: readonly LifecycleDiagram[];
  /** Statuses the draft calls additive flags: they combine with the states and are not drawn as states. */
  flags: readonly string[];
}

const range = (count: number) => Array.from({ length: count }, (_, index) => index + 1);

const state = (id: string, kind: LifecycleStateKind, statuses: readonly string[], step?: number, combination: StatusCombination = "all"): LifecycleState => ({
  id,
  kind,
  statuses,
  combination,
  step,
});

const PURGED = (step?: number) => state("purged", "end", [], step);

/** Figure 4, section 9.3.2. */
const DOMAIN: LifecycleDiagram = {
  id: "domainName",
  figure: 4,
  section: "9.3.2",
  steps: range(10),
  states: [
    state("pendingCreate", "pending", ["pendingCreate"], 1),
    state("ok", "operational", ["ok", "inactive"], 3, "oneOf"),
    state("pendingUpdate", "pending", ["pendingUpdate"], 4),
    state("pendingRenew", "pending", ["pendingRenew"], 5),
    state("pendingTransfer", "pending", ["pendingTransfer"], 6),
    state("pendingDelete", "pending", ["pendingDelete"], 8),
    PURGED(10),
    state("redemption", "continued", ["pendingDelete", "rgpRedemptionPeriod"], 10),
  ],
  transitions: [
    { from: "start", to: "pendingCreate", actor: "client", step: 1 },
    { from: "pendingCreate", to: "ok", actor: "server", step: 2 },
    { from: "ok", to: "pendingUpdate", actor: "client", step: 4 },
    { from: "ok", to: "pendingRenew", actor: "client", step: 5 },
    { from: "ok", to: "pendingTransfer", actor: "client", step: 6 },
    { from: "pendingUpdate", to: "ok", actor: "server", step: 7 },
    { from: "pendingRenew", to: "ok", actor: "server", step: 7 },
    { from: "pendingTransfer", to: "ok", actor: "server", step: 7 },
    { from: "ok", to: "pendingDelete", actor: "client", step: 8 },
    { from: "pendingDelete", to: "purged", actor: "server", step: 9 },
    { from: "pendingDelete", to: "redemption", actor: "server", step: 9 },
  ],
};

/** Figure 5, section 9.3.5.1: the domain once the server supports the Redemption Grace Period. */
const DOMAIN_RGP: LifecycleDiagram = {
  id: "domainNameRgp",
  figure: 5,
  section: "9.3.5.1",
  steps: range(12),
  states: [
    state("ok", "operational", ["ok"], 1),
    state("redemption", "pending", ["pendingDelete", "rgpRedemptionPeriod"], 3),
    state("pendingRestore", "pending", ["pendingDelete", "rgpPendingRestore"], 6),
    state("rgpPendingDelete", "pending", ["pendingDelete", "rgpPendingDelete"], 10),
    PURGED(12),
  ],
  transitions: [
    { from: "ok", to: "redemption", actor: "client", step: 2 },
    { from: "redemption", to: "pendingRestore", actor: "client", step: 4 },
    { from: "redemption", to: "ok", actor: "client", step: 5 },
    { from: "pendingRestore", to: "redemption", actor: "server", step: 7 },
    { from: "pendingRestore", to: "ok", actor: "client", step: 8 },
    { from: "redemption", to: "rgpPendingDelete", actor: "server", step: 9 },
    { from: "rgpPendingDelete", to: "purged", actor: "server", step: 11 },
  ],
};

/** Figures 6 and 7: host and contact share a shape; a host's transfer follows its superordinate domain's. */
const hostOrContact = (id: "host" | "contact", figure: number, section: string, transferBy: LifecycleActor): LifecycleDiagram => ({
  id,
  figure,
  section,
  steps: range(9),
  states: [
    state("pendingCreate", "pending", ["pendingCreate"], 1),
    state("ok", "operational", ["ok"], 3),
    state("pendingUpdate", "pending", ["pendingUpdate"], 4),
    state("pendingTransfer", "pending", ["pendingTransfer"], 5),
    state("pendingDelete", "pending", ["pendingDelete"], 7),
    PURGED(9),
  ],
  transitions: [
    { from: "start", to: "pendingCreate", actor: "client", step: 1 },
    { from: "pendingCreate", to: "ok", actor: "server", step: 2 },
    { from: "ok", to: "pendingUpdate", actor: "client", step: 4 },
    { from: "ok", to: "pendingTransfer", actor: transferBy, step: 5 },
    { from: "pendingUpdate", to: "ok", actor: "server", step: 6 },
    { from: "pendingTransfer", to: "ok", actor: "server", step: 6 },
    { from: "ok", to: "pendingDelete", actor: "client", step: 7 },
    { from: "pendingDelete", to: "purged", actor: "server", step: 8 },
  ],
});

/** Figure 8, section 9.6.2. The figure numbers the transitions only. */
const ORGANISATION_ROLE: LifecycleDiagram = {
  id: "organisationRole",
  figure: 8,
  section: "9.6.2",
  steps: range(5),
  states: [
    state("ok", "operational", ["ok"]),
    state("prohibited", "operational", ["clientLinkProhibited", "serverLinkProhibited"], undefined, "anyOf"),
    state("okLinked", "operational", ["ok", "linked"]),
    { ...state("prohibitedLinked", "operational", ["clientLinkProhibited", "serverLinkProhibited"], undefined, "anyOf"), with: ["linked"] },
  ],
  transitions: [
    { from: "start", to: "ok", actor: "client", step: 1 },
    { from: "ok", to: "prohibited", actor: "either", step: 2 },
    { from: "prohibited", to: "ok", actor: "either", step: 3 },
    { from: "okLinked", to: "prohibitedLinked", actor: "either", step: 2 },
    { from: "prohibitedLinked", to: "okLinked", actor: "either", step: 3 },
    { from: "ok", to: "okLinked", actor: "server", step: 4 },
    { from: "okLinked", to: "ok", actor: "server", step: 5 },
    { from: "prohibited", to: "prohibitedLinked", actor: "server", step: 4 },
    { from: "prohibitedLinked", to: "prohibited", actor: "server", step: 5 },
  ],
};

/** Figure 9, section 9.7.2. The operational state is a group of exactly one of ok, hold and terminated. */
const ORGANISATION: LifecycleDiagram = {
  id: "organisation",
  figure: 9,
  section: "9.7.2",
  steps: range(11),
  states: [
    state("pendingCreate", "pending", ["pendingCreate"], 1),
    { ...state("operational", "group", ["ok", "hold", "terminated"], 3, "oneOf"), members: ["ok", "hold", "terminated"] },
    state("ok", "operational", ["ok"]),
    state("hold", "operational", ["hold"]),
    state("terminated", "operational", ["terminated"]),
    state("pendingUpdate", "pending", ["pendingUpdate"]),
    state("pendingDelete", "pending", ["pendingDelete"]),
    PURGED(),
  ],
  transitions: [
    { from: "start", to: "pendingCreate", actor: "client", step: 1 },
    { from: "pendingCreate", to: "operational", actor: "server", step: 2 },
    { from: "ok", to: "hold", actor: "either", step: 4 },
    { from: "hold", to: "ok", actor: "either", step: 5 },
    { from: "ok", to: "terminated", actor: "either", step: 6 },
    { from: "hold", to: "terminated", actor: "either", step: 6 },
    { from: "operational", to: "pendingUpdate", actor: "client", step: 7 },
    { from: "pendingUpdate", to: "operational", actor: "server", step: 8 },
    { from: "operational", to: "pendingDelete", actor: "client", step: 9 },
    { from: "pendingDelete", to: "operational", actor: "server", step: 10 },
    { from: "pendingDelete", to: "purged", actor: "server", step: 11 },
  ],
};

/** Figure 10, section 9.8.2. A delete can come in any state; like the figure, only the one from deactivated is drawn. */
const USER: LifecycleDiagram = {
  id: "user",
  figure: 10,
  section: "9.8.2",
  steps: range(6),
  states: [
    state("pending", "pending", ["pending"], 1),
    state("active", "operational", ["active"]),
    state("suspended", "operational", ["suspended"]),
    state("deactivated", "operational", ["deactivated"]),
    PURGED(),
  ],
  transitions: [
    { from: "start", to: "pending", actor: "client", step: 1 },
    { from: "pending", to: "active", actor: "server", step: 2 },
    { from: "active", to: "suspended", actor: "either", step: 3 },
    { from: "suspended", to: "active", actor: "either", step: 4 },
    { from: "active", to: "deactivated", actor: "either", step: 5 },
    { from: "suspended", to: "deactivated", actor: "either", step: 5 },
    { from: "deactivated", to: "purged", actor: "client", step: 6 },
  ],
};

export const LIFECYCLES: readonly ObjectLifecycle[] = [
  {
    subject: "domainName",
    statusType: "domainStatus",
    diagrams: [DOMAIN, DOMAIN_RGP],
    flags: [
      "clientHold", "serverHold", "clientDeleteProhibited", "serverDeleteProhibited", "clientRenewProhibited",
      "serverRenewProhibited", "clientTransferProhibited", "serverTransferProhibited", "clientUpdateProhibited",
      "serverUpdateProhibited",
    ],
  },
  {
    subject: "contact",
    statusType: "contactStatus",
    diagrams: [hostOrContact("contact", 7, "9.5.2", "client")],
    flags: [
      "clientDeleteProhibited", "serverDeleteProhibited", "clientTransferProhibited", "serverTransferProhibited",
      "clientUpdateProhibited", "serverUpdateProhibited", "linked",
    ],
  },
  {
    subject: "host",
    statusType: "hostStatus",
    diagrams: [hostOrContact("host", 6, "9.4.2", "server")],
    flags: ["clientDeleteProhibited", "serverDeleteProhibited", "clientUpdateProhibited", "serverUpdateProhibited", "linked"],
  },
  {
    subject: "organisation",
    statusType: "organisationStatus",
    diagrams: [ORGANISATION],
    flags: [
      "linked", "clientLinkProhibited", "serverLinkProhibited", "clientUpdateProhibited", "serverUpdateProhibited",
      "clientDeleteProhibited", "serverDeleteProhibited",
    ],
  },
  { subject: "organisationRole", statusType: "organisationRoleStatus", diagrams: [ORGANISATION_ROLE], flags: [] },
  { subject: "user", statusType: "userStatus", diagrams: [USER], flags: [] },
];

export const DEFAULT_LIFECYCLE_SUBJECT: LifecycleSubject = "domainName";

export const isLifecycleSubject = (value: string | null): value is LifecycleSubject =>
  LIFECYCLES.some((lifecycle) => lifecycle.subject === value);

export const lifecycleOf = (subject: LifecycleSubject): ObjectLifecycle =>
  LIFECYCLES.find((lifecycle) => lifecycle.subject === subject) ?? LIFECYCLES[0];
