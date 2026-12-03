// @vitest-environment jsdom
import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { describe, expect, it } from "vitest";
import { ConnectionContext, type ConnectionApi } from "@/app/connection-context";
import { DiscoveryContext } from "@/app/discovery-context";
import { Providers } from "@/app/providers";
import { resolvePreset } from "@/application/connection/preset";
import { createSession } from "@/application/connection/session";
import { DEFAULT_PRESET_SETTINGS } from "@/config/connectionProfile";
import type { DiscoveryState } from "@/rpp/discovery/capability-types";
import { parseDiscoveryDocument } from "@/rpp/discovery/parseDiscoveryDocument";
import { HostsPage } from "../hosts/HostsPage";

const PROFILE = {
  baseUrl: "https://rpp.example.test/rpp",
  allowInsecureHttp: false,
  auth: { type: "none" },
  preset: DEFAULT_PRESET_SETTINGS,
  updateMode: "partial",
} as const;
const PRESET = { id: "p", version: "1.0" };

// A host extended by an extension this client has no code for: it adds a required `location` with a `rack`.
const SCHEMA = {
  $schema: "https://json-schema.org/draft/2020-12/schema",
  "rpp:preset": PRESET,
  $defs: {
    "host.create": {
      allOf: [
        {
          type: "object",
          properties: {
            "@type": { const: "host" },
            hostName: { type: "string" },
            dns: { type: "object" },
          },
          required: ["@type", "hostName"],
        },
        { $ref: "#/$defs/ext.dc.host.create" },
      ],
    },
    "host.update": {
      allOf: [
        { type: "object", properties: { "@type": { const: "host" }, dns: { type: "object" }, status: { type: "array" } }, required: ["@type"] },
        { $ref: "#/$defs/ext.dc.host.update" },
      ],
    },
    "host.read": {
      allOf: [
        {
          type: "object",
          properties: {
            "@type": { const: "host", readOnly: true },
            hostName: { type: "string" },
            processes: { $ref: "#/$defs/processes.read", readOnly: true },
          },
        },
        { $ref: "#/$defs/ext.dc.host.update" },
      ],
    },
    "processes.read": {
      allOf: [{ type: "object", properties: { "@type": { const: "processes" } } }, { $ref: "#/$defs/ext.dc.processes.read" }],
    },
    // A process the extension defines, under its own prefix.
    "ext.dc.processes.read": {
      type: "object",
      properties: { rackMoveProcess: { type: "array", items: { $ref: "#/$defs/ext.dc.rackMoveProcess.reference" }, readOnly: true } },
    },
    "ext.dc.rackMoveProcess.reference": {
      type: "object",
      properties: { "@type": { const: "rackMoveProcess" }, processId: { type: "string" } },
      required: ["@type", "processId"],
    },
    "ext.dc.rackMoveProcess.create": {
      type: "object",
      properties: { "@type": { const: "rackMoveProcess" }, toRack: { type: "string", minLength: 2 } },
      required: ["@type", "toRack"],
    },
    "ext.dc.host.update": {
      type: "object",
      properties: { location: { $ref: "#/$defs/location" } },
    },
    "ext.dc.host.create": {
      type: "object",
      properties: { location: { $ref: "#/$defs/location" } },
      required: ["location"],
    },
    location: {
      type: "object",
      properties: {
        "@type": { const: "location" },
        rack: { type: "string", minLength: 2 },
      },
      required: ["@type", "rack"],
    },
  },
};

const discovery: DiscoveryState = {
  status: "ready",
  snapshot: parseDiscoveryDocument(
    {
      "@type": "discovery",
      versions: [{ version: "1.0", baseUrl: PROFILE.baseUrl }],
      environment: { name: "test", status: "stable" },
      tlds: ["test"],
      presets: [{ ...PRESET, defaultPreset: true, extensions: [] }],
      objects: ["host"],
      datetime: "2026-01-01T00:00:00Z",
    },
    {
      url: "https://rpp.example.test/.well-known/rpp",
      retrievedAt: "2026-01-01T00:00:00.000Z",
      exchangeId: "x-1",
      correlation: {
        clientTransactionId: null,
        serverTransactionId: null,
        resultCode: null,
      },
    },
  ).snapshot,
};

const answer = (body: unknown, status = 200, type = "application/rpp+json") =>
  new Response(JSON.stringify(body), {
    status,
    headers: { "Content-Type": type, "RPP-Code": "01000", "RPP-Svtrid": "S-1" },
  });

type Call = { method: string; path: string; body: unknown };

function renderPage(entry = "/hosts?tab=create", respond?: (call: Call) => Response) {
  const calls: { method: string; path: string; body: unknown }[] = [];
  const session = createSession(PROFILE, undefined, {
    fetch: async (input, init) => {
      const url = input as URL;
      if (url.pathname.endsWith("/schema")) return answer(SCHEMA, 200, "application/schema+json");
      const body = init?.body === undefined ? undefined : (JSON.parse(init.body as string) as unknown);
      const call = { method: init?.method ?? "GET", path: url.pathname.replace("/rpp", ""), body };
      calls.push(call);
      if (respond) return respond(call);
      return answer(
        {
          ...(body as object),
          status: [],
          provMetadata: { "@type": "provMetadata", spClientId: "A" },
        },
        201,
      );
    },
  });
  const snapshot = discovery.status === "ready" ? discovery.snapshot : undefined;
  render(
    <Providers>
      <MemoryRouter initialEntries={[entry]}>
        <ConnectionContext.Provider
          value={
            {
              session,
              resolvedPreset: resolvePreset(DEFAULT_PRESET_SETTINGS, snapshot),
            } as ConnectionApi
          }
        >
          <DiscoveryContext.Provider value={discovery}>
            <HostsPage />
          </DiscoveryContext.Provider>
        </ConnectionContext.Provider>
      </MemoryRouter>
    </Providers>,
  );
  return { calls };
}

describe("members a screen has no fields for", () => {
  it("are emptied with the screen's Clear form", async () => {
    renderPage();
    const section = within(await screen.findByRole("region", { name: "Further data elements" }));
    const clear = within(screen.getByRole("tabpanel")).getByRole("button", { name: "Clear form" });
    expect(clear).toBeDisabled();
    fireEvent.change(section.getByLabelText(/^Rack/), { target: { value: "R12" } });
    // Only the generated fields hold anything, and that is enough to clear the form.
    expect(clear).toBeEnabled();
    fireEvent.click(clear);
    await waitFor(() => expect(section.getByLabelText(/^Rack/)).toHaveValue(""));
    expect(clear).toBeDisabled();
  });

  it("are offered as a generated form, checked before sending and sent with the request", async () => {
    const { calls } = renderPage();
    const section = within(await screen.findByRole("region", { name: "Further data elements" }));
    expect(section.queryByLabelText(/^Host name/)).toBeNull();
    // The name to create is never taken from a link (or the other tabs); it is typed.
    fireEvent.change(within(screen.getByRole("tabpanel")).getByLabelText("Host name"), { target: { value: "ns1.example.test" } });

    fireEvent.click(screen.getByRole("button", { name: "Create host" }));
    const summary = within(
      await section.findByRole("region", {
        name: /problem stops this request/,
      }),
    );
    expect(summary.getByRole("navigation", { name: "Where" })).toHaveTextContent("host›Location");
    expect(calls).toHaveLength(0);

    fireEvent.change(section.getByLabelText(/^Rack/), {
      target: { value: "R12" },
    });
    fireEvent.click(screen.getByRole("button", { name: "Create host" }));
    await waitFor(() => expect(calls).toHaveLength(1));
    expect(calls[0]?.body).toMatchObject({
      "@type": "host",
      hostName: "ns1.example.test",
      location: { "@type": "location", rack: "R12" },
    });
  });
});

const HOST = {
  "@type": "host",
  hostName: "ns1.example.test",
  status: [{ "@type": "hostStatus", label: "ok" }],
  provMetadata: { "@type": "provMetadata", spClientId: "A" },
  location: { "@type": "location", rack: "R1" },
};

describe("members a Change screen has no fields for", () => {
  it("start from the object as loaded and are sent as patch operations when changed", async () => {
    const { calls } = renderPage("/hosts?tab=change&name=ns1.example.test", (call) => answer(call.method === "PATCH" ? { ...HOST, location: { "@type": "location", rack: "R22" } } : HOST));
    fireEvent.click(screen.getByRole("button", { name: "Load the host" }));
    const section = within(await screen.findByRole("region", { name: "Further data elements" }));
    expect(section.getByLabelText(/^Rack/)).toHaveValue("R1");
    const changes = screen.getByRole("region", { name: "Changes to send" });
    expect(changes).toHaveTextContent("Nothing has been changed yet.");

    fireEvent.change(section.getByLabelText(/^Rack/), { target: { value: "R22" } });
    await waitFor(() => expect(changes).toHaveTextContent("Change location"));
    fireEvent.click(screen.getByRole("button", { name: "Save changes" }));
    await waitFor(() => expect(calls.at(-1)?.method).toBe("PATCH"));
    expect(calls.at(-1)).toEqual({
      method: "PATCH",
      path: "/hosts/ns1.example.test",
      body: [{ op: "replace", path: "/location", value: { "@type": "location", rack: "R22" } }],
    });
  });
});

describe("processes a screen made for the object has no workflow for", () => {
  it("each have a tab of their own, whose Start opens the form that is then sent", async () => {
    const { calls } = renderPage("/hosts?tab=process.rackMoveProcess&name=ns1.example.test", () => answer({ "@type": "rackMoveProcess", processId: "M-1" }, 201));
    const tab = await screen.findByRole("tab", { name: /^Rack move/ });
    expect(tab).toHaveAttribute("aria-selected", "true");
    // The process comes from an extension: the tab says so with a small mark, its tooltip naming the definition.
    expect(tab.querySelector("[title]")).toHaveAttribute("title", "Defined by an extension, in the schema definition ext.dc.rackMoveProcess");
    const panel = within(screen.getByRole("tabpanel"));
    const commands = within(panel.getByRole("group", { name: "Commands for rackMoveProcess" }));
    expect(commands.getAllByRole("button").map((button) => button.textContent)).toEqual(["Start…", "Read the latest", "List all", "Other operation…", "Cancel the latest"]);
    expect(panel.queryByLabelText(/^To rack/)).toBeNull();

    fireEvent.click(commands.getByRole("button", { name: "Start…" }));
    fireEvent.change(panel.getByLabelText(/^To rack/), { target: { value: "R9" } });
    fireEvent.click(panel.getByRole("button", { name: "Start rackMoveProcess" }));
    await waitFor(() => expect(calls).toHaveLength(1));
    expect(calls[0]).toEqual({
      method: "POST",
      path: "/hosts/ns1.example.test/processes/rackMoveProcesses",
      body: { "@type": "rackMoveProcess", toRack: "R9" },
    });
    // Once started, the form closes; the outcome stays.
    expect(await panel.findByText("The rackMoveProcess of ns1.example.test was started.")).toBeInTheDocument();
    expect(panel.queryByLabelText(/^To rack/)).toBeNull();
    expect(commands.getByRole("button", { name: "Start…" })).toHaveAttribute("aria-expanded", "false");

    // Only the result of the latest command is shown.
    fireEvent.click(commands.getByRole("button", { name: "Cancel the latest" }));
    fireEvent.click(within(panel.getByRole("group", { name: /Cancel the latest rackMoveProcess/ })).getByRole("button", { name: "Cancel the latest" }));
    expect(await panel.findByText("The latest rackMoveProcess was cancelled.")).toBeInTheDocument();
    expect(panel.queryByText("The rackMoveProcess of ns1.example.test was started.")).toBeNull();
    expect(panel.getAllByRole("region", { name: "Request progress" })).toHaveLength(1);
  });
});
