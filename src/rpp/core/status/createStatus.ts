import { STATUS_VOCABULARIES, type StatusType } from "./statuses";

/** The objects whose create request can carry statuses; the name is the one of its `{name}.create` definition. */
export const CREATE_STATUS_OBJECTS = {
  domainName: "domainStatus",
  host: "hostStatus",
  contact: "contactStatus",
  organisation: "organisationStatus",
} as const satisfies Record<string, StatusType>;

export type CreateStatusObject = keyof typeof CREATE_STATUS_OBJECTS;

/** One status as typed in a form: `due` is a `datetime-local` text, empty when not set. */
export interface StatusEntryInput {
  label: string;
  reason: string;
  due: string;
}

export type StatusMember<Type extends StatusType = StatusType> = {
  "@type": Type;
  label: string;
  reason?: string;
  due?: string;
};

export type StatusEntryErrors = Partial<Record<keyof StatusEntryInput, "required" | "notAllowed" | "duplicate" | "invalidDate">>;

export const EMPTY_STATUS_ENTRY: StatusEntryInput = { label: "", reason: "", due: "" };

/** The labels a client may set at creation, from the data objects draft. */
export function clientLabelsOf(object: CreateStatusObject): readonly string[] {
  return STATUS_VOCABULARIES[CREATE_STATUS_OBJECTS[object]].clientSettable;
}

/** A row the person has not started on does not count. */
export const isBlankEntry = (entry: StatusEntryInput): boolean =>
  entry.label.trim() === "" && entry.reason.trim() === "" && entry.due.trim() === "";

/** `datetime-local` gives a local time without zone; the protocol takes an RFC 3339 time. */
export function dueTimestamp(local: string): string | undefined {
  const text = local.trim();
  const date = new Date(text);
  return text === "" || Number.isNaN(date.getTime()) ? undefined : date.toISOString();
}

/** The problems of each entry, by position. A blank entry has none. `allowed` narrows the labels. */
export function validateStatusEntries(
  object: CreateStatusObject,
  entries: readonly StatusEntryInput[],
  allowed: readonly string[] = clientLabelsOf(object),
): StatusEntryErrors[] {
  const seen = new Set<string>();
  return entries.map((entry) => {
    const errors: StatusEntryErrors = {};
    if (isBlankEntry(entry)) return errors;
    const label = entry.label.trim();
    if (label === "") errors.label = "required";
    else if (!allowed.includes(label)) errors.label = "notAllowed";
    else if (seen.has(label)) errors.label = "duplicate";
    else seen.add(label);
    if (entry.due.trim() !== "" && dueTimestamp(entry.due) === undefined) errors.due = "invalidDate";
    return errors;
  });
}

/** The `status` member of a create body, or `undefined` when nothing was entered. Values are sent as typed apart from empties. */
export function statusMembersOf<Object extends CreateStatusObject>(
  object: Object,
  entries: readonly StatusEntryInput[] | undefined,
): StatusMember<(typeof CREATE_STATUS_OBJECTS)[Object]>[] | undefined {
  const type = CREATE_STATUS_OBJECTS[object];
  const members = (entries ?? []).filter((entry) => !isBlankEntry(entry)).map((entry): StatusMember<(typeof CREATE_STATUS_OBJECTS)[Object]> => {
    const due = dueTimestamp(entry.due);
    return {
      "@type": type,
      label: entry.label.trim(),
      ...(entry.reason.trim() !== "" && { reason: entry.reason }),
      ...(due !== undefined && { due }),
    };
  });
  return members.length > 0 ? members : undefined;
}

const STATUS_PATH = /^\$(?:\.status|\['status'\]|\["status"\])\[(\d+)\]/;

/** The reasons a server gave for each status row, by position, from the JSONPaths of its error entries. */
export function statusRowProblems(errors: readonly { paths: readonly string[]; reason: string }[]): Map<number, string[]> {
  const rows = new Map<number, string[]>();
  for (const error of errors) {
    for (const path of error.paths) {
      const match = STATUS_PATH.exec(path);
      if (!match) continue;
      const row = Number(match[1]);
      const reasons = rows.get(row) ?? [];
      if (!reasons.includes(error.reason)) reasons.push(error.reason);
      rows.set(row, reasons);
    }
  }
  return rows;
}
