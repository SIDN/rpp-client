import { describe, expect, it, vi } from "vitest";
import planets from "@/test/fixtures/planets-preset-schema.json";
import rri from "@/test/fixtures/rri-0.4-preset-schema.json";
import { createFetchTransport } from "../client/FetchTransport";
import { RppError } from "../errors/RppError";
import { createRppClient } from "../operations/RppClient";
import { createSchemaRegistry } from "../schemas/SchemaRegistry";
import { bareObjectModel, describeObjectType, messageTypesOf, pluralOf, readDefinitionOf, resourceDefinitionOf, schemaPrefixOf } from "./objectModel";

// The Preset Schema of the planets demo of ietf-rpp-api-epp-proxy-python (preset org.example.rpp.preset.planets-complete
// 1.0), as that server sent it: two object types this client has no code for, each with an extension's members.
const PRESET = { id: "org.example.rpp.preset.planets-complete", version: "1.0" };

describe("pluralOf (core Rule 1)", () => {
  it.each([
    ["domainName", "domainNames"],
    ["planet", "planets"],
    ["satellite", "satellites"],
    ["transferProcess", "transferProcesses"],
    ["box", "boxes"],
    ["match", "matches"],
    ["wish", "wishes"],
    ["quiz", "quizes"],
  ])("%s → %s", (identifier, plural) => {
    expect(pluralOf(identifier)).toBe(plural);
  });

  it("takes an irregular plural the caller knows", () => {
    expect(pluralOf("person", { person: "people" })).toBe("people");
  });
});

describe("describeObjectType", () => {
  it("works out the operations, identifier and processes of an unknown object from the schema", () => {
    const model = describeObjectType(planets, "planet");
    expect(model).toMatchObject({
      type: "planet",
      collection: "planets",
      identifierMember: "id",
      definitions: { create: "planet.create", read: "planet.read", update: "planet.update", reference: "planet.reference" },
      availabilityType: "planetAvailability",
    });
    const transfer = model.processes.find((process) => process.element === "transferProcess");
    expect(transfer).toEqual({
      element: "transferProcess",
      segment: "transferProcesses",
      objectType: "transferProcess",
      schemaPrefix: "transferProcess",
      definitions: { create: "transferProcess.create", read: "transferProcess.read", update: undefined },
      extendedOperations: [{ id: "transferReject", definition: "transferProcess.transferReject" }],
    });
    expect(model.processes.map((process) => process.element).sort()).toEqual(["createProcess", "renewProcess", "restoreProcess", "transferProcess"]);
  });

  it("offers no processes for an object whose read view has none", () => {
    const model = describeObjectType(planets, "satellite");
    expect(model.collection).toBe("satellites");
    expect(model.processes).toEqual([]);
  });

  it("knows nothing beyond the identifier for a type the schema does not define", () => {
    expect(describeObjectType(planets, "comet")).toEqual({ ...bareObjectModel("comet") });
  });

  it("gives every process operation to the generic definition, update only with an update view", () => {
    const definition = resourceDefinitionOf(describeObjectType(planets, "planet"));
    expect(definition.dynamicProcesses?.transferProcess?.operations).toEqual(["list", "create", "read", "delete", "extended"]);
    expect(definition.dynamicProcesses?.restoreProcess?.operations).toContain("update");
    expect(definition.aLabelIdentifier).toBe(false);
  });
});

// The Preset Schema of the RRI preset of ietf-rpp-api-epp-proxy-python (de.denic.rpp.preset.rri 1.0), whose extensions
// add processes (release, authinfo, verification) with definitions under their own prefix.
describe("objects and processes an extension defines", () => {
  it("finds the processes of extensions, with their @type and the prefix of their definitions", () => {
    const model = describeObjectType(rri, "domainName");
    expect(model.processes.map((process) => process.element).sort()).toEqual([
      "authInfoIssueProcess",
      "authInfoProcess",
      "createProcess",
      "releaseProcess",
      "renewProcess",
      "restoreProcess",
      "transferProcess",
      "verificationProcess",
    ]);
    expect(model.processes.find((process) => process.element === "releaseProcess")).toEqual({
      element: "releaseProcess",
      segment: "releaseProcesses",
      objectType: "releaseProcess",
      schemaPrefix: "ext.release.releaseProcess",
      definitions: { create: "ext.release.releaseProcess.create", read: "ext.release.releaseProcess.read", update: undefined },
      extendedOperations: [],
    });
    expect(model.processes.find((process) => process.element === "verificationProcess")?.definitions).toEqual({
      create: undefined,
      read: "ext.verification.verificationProcess.read",
      update: undefined,
    });
  });

  it("names an extension's object by the definitions that fix its @type, not those of another extension adding to it", () => {
    expect(schemaPrefixOf(rri, "releaseProcess")).toBe("ext.release.releaseProcess");
    expect(schemaPrefixOf(rri, "requestContact")).toBe("ext.rri.requestContact");
    expect(schemaPrefixOf(rri, "contact")).toBe("contact");
    expect(describeObjectType(rri, "requestContact")).toMatchObject({
      schemaPrefix: "ext.rri.requestContact",
      definitions: { create: "ext.rri.requestContact.create", read: "ext.rri.requestContact.read", reference: "ext.rri.requestContact.reference" },
    });
  });

  it("lists the message types the schema allows as the data of a message, those of extensions included", () => {
    const types = messageTypesOf(rri);
    expect(types).toContain("transferRequestMessage");
    expect(types).toContain("domainStatusMessage");
    expect(types).not.toContain("baseMessage");
    expect(readDefinitionOf(rri, "domainStatusMessage")).toBe("ext.verification.domainStatusMessage.read");
    expect(messageTypesOf({ $defs: {} })).toEqual([]);
  });

  it("starts an extension's process at its collection and checks the body against the extension's definition", async () => {
    const fetchMock = vi.fn<typeof fetch>(async (_input, init) => reply(new Headers(init?.headers), 201, { "@type": "releaseProcess", processId: "R-1" }));
    const registry = createSchemaRegistry();
    const key = registry.addPresetSchema(rri, { id: "de.denic.rpp.preset.rri", version: "1.0" });
    const transport = createFetchTransport({ baseUrl: "https://rpp.example.test/rpp", fetch: fetchMock });
    const client = createRppClient({ transport, validation: { registry, preset: key } });
    const release = client.objects(resourceDefinitionOf(describeObjectType(rri, "domainName"))).dynamicProcesses.releaseProcess;

    const refused = await release?.create("example.de", { "@type": "releaseProcess", keepNameservers: "yes" }).then(() => undefined, (e: unknown) => e);
    expect((refused as RppError).failure).toMatchObject({ kind: "schema-validation", definition: "ext.release.releaseProcess.create" });
    expect(fetchMock).not.toHaveBeenCalled();

    await release?.create("example.de", { "@type": "releaseProcess", keepNameservers: true });
    const [url, init] = fetchMock.mock.calls[0] ?? [];
    expect((url as URL).pathname).toBe("/rpp/domainNames/example.de/processes/releaseProcesses");
    expect(init?.method).toBe("POST");
    expect(JSON.parse(init?.body as string)).toEqual({ "@type": "releaseProcess", keepNameservers: true });
  });
});

function setup(respond: (url: URL, init: RequestInit, headers: Headers) => Response) {
  const fetchMock = vi.fn<typeof fetch>(async (input, init) => respond(input as URL, init ?? {}, new Headers(init?.headers)));
  const registry = createSchemaRegistry();
  registry.addPresetSchema(planets, PRESET);
  const transport = createFetchTransport({ baseUrl: "https://rpp.example.test/rpp", fetch: fetchMock });
  const client = createRppClient({ transport, validation: { registry, preset: PRESET } });
  const objects = client.objects(resourceDefinitionOf(describeObjectType(planets, "planet")));
  return { objects, fetchMock };
}

const reply = (headers: Headers, status: number, body?: unknown) =>
  new Response(body === undefined ? null : JSON.stringify(body), {
    status,
    headers: { ...(body === undefined ? {} : { "Content-Type": "application/rpp+json" }), "RPP-Cltrid": headers.get("RPP-Cltrid") ?? "", "RPP-Code": status < 300 ? "01000" : "02303" },
  });

const PLANET = {
  "@type": "planet",
  id: "kepler-22b",
  type: "rocky",
  provMetadata: { "@type": "provMetadata", spClientId: "demo-a" },
  atmosphere: { "@type": "atmosphere", pressure: 1 },
  rings: 3,
};

describe("generic operations of an unknown object type", () => {
  it("reads at the collection Rule 1 gives, and keeps members the schema does not know", async () => {
    const { objects, fetchMock } = setup((_url, _init, headers) => reply(headers, 200, PLANET));
    const result = await objects.read("kepler-22b");
    const [url, init] = fetchMock.mock.calls[0] ?? [];
    expect((url as URL).href).toBe("https://rpp.example.test/rpp/planets/kepler-22b");
    expect(init?.method).toBe("GET");
    expect(result.data).toEqual(PLANET);
    expect(result.meta.validation.response).toMatchObject({ status: "invalid" });
  });

  it("creates with POST and refuses a body the create view does not allow, before sending", async () => {
    const { objects, fetchMock } = setup((_url, _init, headers) => reply(headers, 201, PLANET));
    const error = await objects.create({ "@type": "planet", id: "x", type: "comet" }).then(() => undefined, (e: unknown) => e);
    expect(error).toBeInstanceOf(RppError);
    expect((error as RppError).failure).toMatchObject({ kind: "schema-validation", definition: "planet.create" });
    expect(fetchMock).not.toHaveBeenCalled();

    await objects.create({ "@type": "planet", id: "x", type: "rocky", authInfo: { "@type": "authInfo", method: "authinfo", authdata: "s" } });
    const [url, init] = fetchMock.mock.calls[0] ?? [];
    expect((url as URL).pathname).toBe("/rpp/planets");
    expect(init?.method).toBe("POST");
  });

  it("answers availability with a 404 as not available", async () => {
    const { objects } = setup((_url, _init, headers) => reply(headers, 404, { "@type": "planetAvailability", available: false, reason: "taken" }));
    const result = await objects.availability("earth");
    expect(result.available).toBe(false);
    expect(result.details?.reason).toBe("taken");
  });

  it("starts a process and sends an extended operation by its identifier (Rules 4 and 5)", async () => {
    const { objects, fetchMock } = setup((_url, _init, headers) => reply(headers, 200, { "@type": "transferProcess", trStatus: "pending" }));
    const transfer = objects.dynamicProcesses.transferProcess;
    expect(transfer).toBeDefined();
    await transfer?.create("earth", { "@type": "transferProcess" });
    await transfer?.extended("earth", "latest", "transferApprove");
    await transfer?.extended("earth", { processId: "P-1" }, "transferReject", { "@type": "transferProcess", reason: "no" });
    const paths = fetchMock.mock.calls.map(([url, init]) => `${init?.method} ${(url as URL).pathname}`);
    expect(paths).toEqual([
      "POST /rpp/planets/earth/processes/transferProcesses",
      "POST /rpp/planets/earth/processes/transferProcesses/latest/transferApprove",
      "POST /rpp/planets/earth/processes/transferProcesses/P-1/transferReject",
    ]);
    expect(fetchMock.mock.calls[1]?.[1]?.body).toBeUndefined();
  });

  it("refuses an extended operation identifier that would change the path", async () => {
    const { objects, fetchMock } = setup((_url, _init, headers) => reply(headers, 200));
    const error = await objects.dynamicProcesses.transferProcess?.extended("earth", "latest", "../delete").then(() => undefined, (e: unknown) => e);
    expect(error).toBeInstanceOf(RppError);
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("refuses extended operations of a process whose definition does not allow them", async () => {
    const transport = createFetchTransport({ baseUrl: "https://rpp.example.test/rpp", fetch: vi.fn<typeof fetch>() });
    const client = createRppClient({ transport });
    const error = await client.domains.processes.renew?.extended("example.test", "latest", "anything").then(() => undefined, (e: unknown) => e);
    expect(error).toBeInstanceOf(RppError);
  });
});
