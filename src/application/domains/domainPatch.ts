import { t } from "@/i18n";
import { STATUS_VOCABULARIES } from "@/rpp/core/status/statuses";
import type { DnsData, DnsRecord, DomainName } from "@/rpp/core/types/objects";
import type { PatchOperation } from "@/rpp/operations/patch";
import { dnsRecordInputOf, dnsRecordOf, describeRecord, editableRecordsOf, recordProblems, sameRecord, type DnsRecordInput } from "./dnsRecords";

export type AuthInfoEdit = { action: "keep" } | { action: "set"; value: string } | { action: "remove" };

export type DnssecKind = "ds" | "dnskey";

/** The DNSSEC data of a domain as the form edits it: the rdata of its DS and DNSKEY records, and the maximum signature life in seconds. */
export interface DnssecEdit {
  ds: Record<string, string>[];
  keys: Record<string, string>[];
  /** Empty for none; whole seconds otherwise. */
  maxSigLife: string;
}

/** What the Change form edits of a domain: the members a client may change, in the form they have there. */
export interface DomainEdit {
  /** Empty for none. */
  registrant: string;
  contacts: { label: string; id: string }[];
  nameservers: string[];
  /** The client statuses the domain should have; statuses set by the server are not part of it. */
  clientStatuses: string[];
  authInfo: AuthInfoEdit;
  /** The NS, A, AAAA and MX records of the DNS data; DS and DNSKEY records are in `dnssec`, and other records stay. */
  records: DnsRecordInput[];
  /** Left alone when undefined. */
  dnssec?: DnssecEdit;
}

export const CLIENT_STATUSES: readonly string[] = STATUS_VOCABULARIES.domainStatus.clientSettable;

const DNSSEC_KINDS: readonly DnssecKind[] = ["ds", "dnskey"];

const rdataOf = (record: DnsRecord): Record<string, string> =>
  Object.fromEntries(Object.entries(record.rdata ?? {}).map(([key, value]) => [key, String(value)]));

const dnssecRecords = (dns: DnsData | undefined, kind: DnssecKind) => (dns?.records ?? []).filter((record) => record.type.toLowerCase() === kind);

const maxSigLifetimeOf = (dns: DnsData | undefined): Record<string, number> => {
  const value = (dns?.controls as { maxSigLifetime?: unknown } | undefined)?.maxSigLifetime;
  return typeof value === "object" && value !== null ? (value as Record<string, number>) : {};
};

export function dnssecEditOf(domain: DomainName): DnssecEdit {
  const lifetime = maxSigLifetimeOf(domain.dns);
  const seconds = lifetime.ds ?? lifetime.dnskey;
  return {
    ds: dnssecRecords(domain.dns, "ds").map(rdataOf),
    keys: dnssecRecords(domain.dns, "dnskey").map(rdataOf),
    maxSigLife: seconds === undefined ? "" : String(seconds),
  };
}

export function editOf(domain: DomainName): DomainEdit {
  return {
    registrant: domain.registrant?.id ?? "",
    contacts: (domain.contacts ?? []).map(({ label, object }) => ({ label, id: object.id })),
    nameservers: (domain.nameservers ?? []).map((host) => host.hostName),
    clientStatuses: domain.status.map((status) => status.label).filter((label) => CLIENT_STATUSES.includes(label)),
    authInfo: { action: "keep" },
    records: editableRecordsOf(domain.dns?.records),
    dnssec: dnssecEditOf(domain),
  };
}

const sameRdata = (a: Record<string, string>, b: Record<string, string>) => {
  const keys = new Set([...Object.keys(a), ...Object.keys(b)]);
  return [...keys].every((key) => a[key] === b[key]);
};

const clean = (rdata: Record<string, string>) => Object.fromEntries(Object.entries(rdata).map(([key, value]) => [key, value.trim()]));
const filledRdata = (rdata: Record<string, string>) => Object.values(rdata).some((value) => value.trim() !== "");

/**
 * The operations that add and remove the DS or DNSKEY records of a domain and set its maximum signature life. Records
 * of other types stay as they are. A domain without DNS data gets it added whole; otherwise each record is one operation.
 */
function dnssecOperations(current: DomainName, wanted: DnssecEdit): PatchOperation[] {
  const before = dnssecEditOf(current);
  const hasDns = current.dns !== undefined;
  const added: DnsRecord[] = [];
  const removed: PatchOperation[] = [];

  for (const kind of DNSSEC_KINDS) {
    const old = kind === "ds" ? before.ds : before.keys;
    const next = (kind === "ds" ? wanted.ds : wanted.keys).filter(filledRdata).map(clean);
    for (const rdata of old) {
      if (!next.some((candidate) => sameRdata(candidate, rdata))) removed.push({ op: "remove", path: "/dns/records", match: { type: kind, rdata } });
    }
    for (const rdata of next) {
      if (!old.some((known) => sameRdata(known, rdata))) added.push({ "@type": "dnsRecord", name: "@", type: kind, rdata });
    }
  }

  const kind: DnssecKind | undefined = wanted.ds.some(filledRdata) ? "ds" : wanted.keys.some(filledRdata) ? "dnskey" : undefined;
  const seconds = Number(wanted.maxSigLife.trim());
  const lifetime = { ...maxSigLifetimeOf(current.dns) };
  for (const known of DNSSEC_KINDS) delete lifetime[known];
  if (kind && wanted.maxSigLife.trim() !== "" && Number.isInteger(seconds)) lifetime[kind] = seconds;
  const currentLifetime = maxSigLifetimeOf(current.dns);
  const lifetimeChanged =
    Object.keys(lifetime).length !== Object.keys(currentLifetime).length || Object.entries(lifetime).some(([key, value]) => currentLifetime[key] !== value);

  const controlsBefore = current.dns?.controls;
  const { maxSigLifetime: _dropped, ...otherControls } = (controlsBefore ?? {}) as Record<string, unknown>;
  void _dropped;
  const controls = { "@type": "dnsControls", ...otherControls, ...(Object.keys(lifetime).length > 0 && { maxSigLifetime: lifetime }) };
  const controlsEmpty = Object.keys(controls).length === 1;

  if (!hasDns) {
    if (added.length === 0 && !(lifetimeChanged && !controlsEmpty)) return [];
    return [{ op: "add", path: "/dns", value: { "@type": "dnsData", ...(added.length > 0 && { records: added }), ...(!controlsEmpty && { controls }) } }];
  }
  const operations: PatchOperation[] = [...removed, ...added.map((value): PatchOperation => ({ op: "add", path: "/dns/records", value }))];
  if (lifetimeChanged) {
    if (controlsEmpty) operations.push({ op: "remove", path: "/dns/controls" });
    else operations.push({ op: controlsBefore === undefined ? "add" : "replace", path: "/dns/controls", value: controls });
  }
  return operations;
}

const sameContact = (a: { label: string; id: string }, b: { label: string; id: string }) => a.label === b.label && a.id === b.id;

/**
 * The JSON Patch (json §5.2) that turns `current` into `edit`: one operation per element added or removed, so what
 * the form does not touch stays as the server has it. Empty when nothing changed.
 */
export function buildDomainPatch(current: DomainName, edit: DomainEdit): PatchOperation[] {
  const before = editOf(current);
  const operations: PatchOperation[] = [];

  const registrant = edit.registrant.trim();
  if (registrant !== before.registrant) {
    if (registrant === "") operations.push({ op: "remove", path: "/registrant" });
    else {
      const value = { "@type": "contact", id: registrant };
      operations.push(before.registrant === "" ? { op: "add", path: "/registrant", value } : { op: "replace", path: "/registrant", value });
    }
  }

  const wantedContacts = edit.contacts.map(({ label, id }) => ({ label: label.trim(), id: id.trim() })).filter(({ label, id }) => label && id);
  for (const contact of before.contacts) {
    if (!wantedContacts.some((wanted) => sameContact(wanted, contact))) {
      operations.push({ op: "remove", path: "/contacts", match: { label: contact.label, object: { id: contact.id } } });
    }
  }
  for (const contact of wantedContacts) {
    if (!before.contacts.some((known) => sameContact(known, contact))) {
      operations.push({ op: "add", path: "/contacts", value: { label: contact.label, object: { "@type": "contact", id: contact.id } } });
    }
  }

  const wantedHosts = [...new Set(edit.nameservers.map((host) => host.trim()).filter(Boolean))];
  for (const hostName of before.nameservers) {
    if (!wantedHosts.includes(hostName)) operations.push({ op: "remove", path: "/nameservers", match: { hostName } });
  }
  for (const hostName of wantedHosts) {
    if (!before.nameservers.includes(hostName)) operations.push({ op: "add", path: "/nameservers", value: { "@type": "host", hostName } });
  }

  for (const label of before.clientStatuses) {
    if (!edit.clientStatuses.includes(label)) operations.push({ op: "remove", path: "/status", match: { label } });
  }
  for (const label of edit.clientStatuses) {
    if (!before.clientStatuses.includes(label)) operations.push({ op: "add", path: "/status", value: { "@type": "domainStatus", label } });
  }

  operations.push(...mergeDnsAdds([...recordOperations(current, edit.records), ...(edit.dnssec ? dnssecOperations(current, edit.dnssec) : [])]));

  if (edit.authInfo.action === "set") {
    operations.push({ op: "add", path: "/authInfo", value: { "@type": "authInfo", method: "authinfo", authdata: edit.authInfo.value } });
  } else if (edit.authInfo.action === "remove") {
    operations.push({ op: "remove", path: "/authInfo" });
  }

  return operations;
}

/**
 * One `remove` per editable record that goes, matched by its type, name and RDATA as the server gave them, and one `add`
 * per record that comes. When the domain has no DNS data yet, the new records are added as the whole element. Records
 * with a problem are left out, for the form to flag.
 */
function recordOperations(current: DomainName, records: readonly DnsRecordInput[]): PatchOperation[] {
  const operations: PatchOperation[] = [];
  const had = current.dns?.records ?? [];
  const wanted = records.filter((record) => Object.keys(recordProblems(record, current.name)).length === 0);
  for (const record of had) {
    const input = dnsRecordInputOf(record);
    if (input && !wanted.some((entry) => sameRecord(entry, input))) {
      operations.push({ op: "remove", path: "/dns/records", match: { type: record.type, name: record.name, rdata: record.rdata } });
    }
  }
  const before = editableRecordsOf(had);
  const added: DnsRecordInput[] = [];
  for (const record of wanted) {
    if (!before.some((known) => sameRecord(known, record)) && !added.some((known) => sameRecord(known, record))) added.push(record);
  }
  if (added.length === 0) return operations;
  if (current.dns === undefined) {
    operations.push({ op: "add", path: "/dns", value: { "@type": "dnsData", records: added.map(dnsRecordOf) } });
  } else {
    for (const record of added) operations.push({ op: "add", path: "/dns/records", value: dnsRecordOf(record) });
  }
  return operations;
}

/**
 * The record operations and the DNSSEC operations each add the whole DNS data element when the domain has none; a
 * second `add /dns` would replace the first, so they become one, holding the records of both.
 */
function mergeDnsAdds(operations: PatchOperation[]): PatchOperation[] {
  const adds = operations.filter((operation) => operation.op === "add" && operation.path === "/dns");
  if (adds.length < 2) return operations;
  const merged: Record<string, unknown> = { "@type": "dnsData" };
  const records: unknown[] = [];
  for (const add of adds) {
    const value = asRecord("value" in add ? add.value : undefined);
    if (Array.isArray(value.records)) records.push(...(value.records as unknown[]));
    if (value.controls !== undefined) merged.controls = value.controls;
  }
  if (records.length > 0) merged.records = records;
  const first = operations.indexOf(adds[0] as PatchOperation);
  return operations.flatMap((operation, index) =>
    index === first ? [{ op: "add", path: "/dns", value: merged } as PatchOperation] : adds.includes(operation) ? [] : [operation],
  );
}

const DNSSEC_FIELDS: Record<string, readonly (readonly [string, string])[]> = {
  ds: [["keyTag", "domains.dnssec.keyTag"], ["algorithm", "domains.dnssec.algorithm"], ["digestType", "domains.dnssec.digestType"], ["digest", "domains.dnssec.digest"]],
  dnskey: [["flags", "domains.dnssec.flags"], ["protocol", "domains.dnssec.protocol"], ["algorithm", "domains.dnssec.algorithm"], ["publicKey", "domains.dnssec.publicKey"]],
};

/** `DS (key tag 11261, algorithm 13, ...)`: the fields named and in the order of the record, not as JSON. Unknown fields keep their own name. */
function describeDnssecRecord(record: Record<string, unknown>): string {
  const type = String(record.type ?? "").toUpperCase();
  const rdata = asRecord(record.rdata);
  const known = DNSSEC_FIELDS[type.toLowerCase()] ?? [];
  const names = new Set(known.map(([field]) => field));
  const parts = [
    ...known.filter(([field]) => field in rdata).map(([field, label]) => `${t(label).toLowerCase()} ${String(rdata[field])}`),
    ...Object.entries(rdata).filter(([field]) => !names.has(field)).map(([field, value]) => `${field} ${String(value)}`),
  ];
  return parts.length > 0 ? `${type} (${parts.join(", ")})` : type;
}

const isDnssecRecord = (value: unknown): boolean => (DNSSEC_KINDS as readonly string[]).includes(String(asRecord(value).type ?? "").toLowerCase());

const asRecord = (value: unknown): Record<string, unknown> => (typeof value === "object" && value !== null ? (value as Record<string, unknown>) : {});

/** One operation as a line a registrar can read before sending it. The password itself is never part of it. */
export function describePatchOperation(operation: PatchOperation): string {
  const subjects: Record<string, string> = {
    "/registrant": t("domains.patch.subject.registrant"),
    "/contacts": t("domains.patch.subject.contact"),
    "/nameservers": t("domains.patch.subject.nameServer"),
    "/status": t("domains.patch.subject.status"),
    "/authInfo": t("domains.patch.subject.transferPassword"),
    "/dns/records": t("domains.patch.subject.dnssecRecord"),
    "/dns/controls": t("domains.patch.subject.dnsControls"),
    "/dns": t("domains.patch.subject.dnsData"),
  };
  const touched = operation.op === "remove" ? operation.match : operation.value;
  const dnssecRecord = operation.path === "/dns/records" && isDnssecRecord(touched);
  const subject = operation.path === "/dns/records" && !dnssecRecord ? t("domains.patch.subject.dnsRecord") : (subjects[operation.path] ?? operation.path);
  const detail = (source: unknown): string => {
    const record = asRecord(source);
    switch (operation.path) {
      case "/registrant":
        return String(record.id ?? "");
      case "/contacts":
        return `${String(record.label ?? "")} ${String(asRecord(record.object).id ?? "")}`.trim();
      case "/nameservers":
        return String(record.hostName ?? "");
      case "/status":
        return String(record.label ?? "");
      case "/dns/records":
        return dnssecRecord ? describeDnssecRecord(record) : recordText(record);
      case "/dns":
        return (Array.isArray(record.records) ? record.records : []).map((entry) => (isDnssecRecord(entry) ? describeDnssecRecord(asRecord(entry)) : recordText(entry))).join(", ");
      default:
        return "";
    }
  };
  switch (operation.op) {
    case "add":
      return operation.path === "/authInfo" ? t("domains.patch.setTransferPassword") : t("domains.patch.add", { subject, detail: detail(operation.value) }).trim();
    case "replace":
      return t("domains.patch.replace", { subject, detail: detail(operation.value) }).trim();
    case "remove":
      return operation.path === "/authInfo"
        ? t("domains.patch.removeTransferPassword")
        : operation.path === "/registrant"
          ? t("domains.patch.removeRegistrant")
          : t("domains.patch.remove", { subject, detail: detail(operation.match) }).trim();
  }
}

const recordInputOfJson = (value: unknown) => {
  const record = asRecord(value);
  return dnsRecordInputOf({ "@type": "dnsRecord", name: String(record.name ?? ""), type: String(record.type ?? ""), rdata: asRecord(record.rdata) });
};

/** An NS, A, AAAA or MX record as a presentation line; any other record as its type and RDATA. */
const recordText = (value: unknown): string => {
  const input = recordInputOfJson(value);
  if (input) return describeRecord(input);
  const record = asRecord(value);
  return `${String(record.type ?? "").toUpperCase()} ${JSON.stringify(record.rdata ?? {})}`.trim();
};
