// @vitest-environment jsdom
import { fireEvent, render, screen, within } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { afterEach, describe, expect, it, vi } from "vitest";
import { DiscoveryContext } from "@/app/discovery-context";
import { ConnectionContext, type ConnectionApi } from "@/app/connection-context";
import { DiscoveryError } from "@/rpp/errors/DiscoveryError";
import type { DiscoveryState } from "@/rpp/discovery/capability-types";
import { parseDiscoveryDocument } from "@/rpp/discovery/parseDiscoveryDocument";
import { resolvePreset } from "@/application/connection/preset";
import { DEFAULT_PRESET_SETTINGS } from "@/config/connectionProfile";
import { CapabilitiesPage } from "./CapabilitiesPage";
import { unmodelledMembers } from "./capabilityView";

const SOURCE = {
  url: "https://rpp.example.test/.well-known/rpp",
  retrievedAt: "2026-01-01T00:00:00.000Z",
  exchangeId: "x-1",
  correlation: { clientTransactionId: null, serverTransactionId: null, resultCode: null },
};

const EXTENSION = { id: "secDNS", version: "1.0", name: "DNSSEC", url: "https://example.test/secdns" };

const DOCUMENT = {
  "@type": "discovery",
  versions: [{ version: "1.0", baseUrl: "https://elsewhere.example.test/rpp" }],
  environment: { name: "test", status: "stable" },
  tlds: ["example", "test"],
  presets: [
    { id: "planets", version: "1.0", name: "Planets", defaultPreset: true, extensions: [EXTENSION] },
    { id: "moons", version: "2.0", defaultPreset: false, extensions: [] },
  ],
  objects: ["domainName", "spaceship"],
  extensions: [EXTENSION],
  profiles: [{ id: "eu", version: "1.0" }],
  datetime: "2026-01-01T00:00:00Z",
  notices: ["maintenance on friday"],
};

function renderPage(state: DiscoveryState, document: unknown = DOCUMENT) {
  const { snapshot, warnings } = parseDiscoveryDocument(document, SOURCE);
  const discovery = state.status === "ready" ? { status: "ready" as const, snapshot } : state.status === "partial" ? { ...state, snapshot, warnings } : state;
  const api = {
    session: undefined,
    resolvedPreset: resolvePreset(DEFAULT_PRESET_SETTINGS, discovery.status === "ready" || discovery.status === "partial" ? discovery.snapshot : undefined),
  } as ConnectionApi;
  return render(
    <MemoryRouter>
      <ConnectionContext.Provider value={api}>
        <DiscoveryContext.Provider value={discovery}>
          <CapabilitiesPage />
        </DiscoveryContext.Provider>
      </ConnectionContext.Provider>
    </MemoryRouter>,
  );
}

afterEach(() => vi.unstubAllGlobals());

describe("capabilities screen", () => {
  it("downloads and shows the JSON Schema of a bundled extension on request", async () => {
    const fetchMock = vi.fn().mockResolvedValue(new Response('{"title":"RPP SIDN EPP extension"}', { status: 200 }));
    vi.stubGlobal("fetch", fetchMock);
    renderPage({ status: "not-started" });
    expect(fetchMock).not.toHaveBeenCalled();
    const article = screen.getByRole("article", { name: /SIDN EPP/ });
    const summary = within(article).getByText("Show the JSON Schema");
    fireEvent.click(summary);
    fireEvent(summary.closest("details")!, new Event("toggle"));
    expect(await within(article).findByLabelText("JSON Schema of RPP SIDN EPP")).toHaveTextContent("RPP SIDN EPP extension");
    expect(String(fetchMock.mock.calls[0]?.[0])).toContain("raw.githubusercontent.com/pawel-kow/ietf-rpp-api-epp-proxy-python/main/.spec/sidn-epp-extension.schema.json");
  });

  it("asks for a connection before discovery", () => {
    renderPage({ status: "not-started" });
    expect(screen.getByText("Connect to a server first")).toBeInTheDocument();
  });

  it("lists the extensions this client supports at the bottom, also without a connection", () => {
    renderPage({ status: "not-started" });
    const section = screen.getByRole("region", { name: "Extensions supported by this client" });
    expect(section).toHaveTextContent("de.denic.rpp.rri");
    expect(section).toHaveTextContent("nl.sidn.rpp.epp");
    expect(within(screen.getByRole("article", { name: /SIDN EPP/ })).getByText("0.1.0")).toBeInTheDocument();
    expect(section.compareDocumentPosition(screen.getByText("Connect to a server first")) & Node.DOCUMENT_POSITION_PRECEDING).toBeTruthy();
  });

  it("says that reading is in progress", () => {
    renderPage({ status: "loading" });
    expect(screen.getByRole("status")).toHaveTextContent("Reading the capabilities");
  });

  it("shows a failure with its exchange", () => {
    renderPage({ status: "failed", error: new DiscoveryError("http", "The server answered 500", { status: 500, exchangeId: "x-7" }) });
    expect(screen.getByRole("alert")).toHaveTextContent("The server answered 500");
    expect(screen.getByRole("alert")).toHaveTextContent("x-7");
    expect(screen.getByRole("link", { name: "Go to the connection" })).toHaveAttribute("href", "/connection");
  });

  it("shows what the server offers, as received", () => {
    renderPage({ status: "ready", snapshot: undefined as never });
    expect(screen.getByText("test, stable")).toBeInTheDocument();
    expect(screen.getByText("example, test")).toBeInTheDocument();

    const objects = screen.getByRole("region", { name: "Objects" });
    expect(within(objects).getByText("domainName")).toBeInTheDocument();
    expect(objects).toHaveTextContent("spaceship");
    expect(objects).toHaveTextContent("spaceshipgeneric support by this client");
    expect(objects).not.toHaveTextContent("not known");

    const versions = screen.getByRole("region", { name: "Server" });
    expect(versions).toHaveTextContent("https://elsewhere.example.test/rpp");
    expect(versions).toHaveTextContent("other origin, not followed");

    const planets = screen.getByRole("article", { name: "Preset planets 1.0" });
    expect(planets).toHaveTextContent("default");
    expect(planets).toHaveTextContent("sent with requests");
    expect(planets).toHaveTextContent("secDNS 1.0");
    expect(screen.getByRole("article", { name: "Preset moons 2.0" })).not.toHaveTextContent("sent with requests");

    const extensions = screen.getByRole("region", { name: "Extensions" });
    expect(extensions).toHaveTextContent("DNSSEC");
    // An extension without a module of its own is still handled generically, and in effect under the preset in use.
    const dnssec = within(extensions).getByRole("article", { name: /secDNS/ });
    expect(dnssec).toHaveTextContent("generic support by this client");
    expect(dnssec).toHaveTextContent("in effect for requests");
    expect(extensions).not.toHaveTextContent("not supported");
    expect(extensions).toHaveTextContent("In presetsplanets 1.0");
    expect(extensions.querySelector("a")).toBeNull();
  });

  it("tells server-confirmed extensions apart from what this client implements and what is in effect", () => {
    const rri = { id: "de.denic.rpp.rri", version: "0.2.0", name: "DENIC RRI" };
    const document = (rriDefault: boolean, version = "0.2.0") => ({
      ...DOCUMENT,
      objects: ["domainName", "requestContact"],
      extensions: [{ ...rri, version }],
      presets: [
        { id: "base", version: "1.0", defaultPreset: !rriDefault, extensions: [] },
        { id: "rri", version: "1.0", defaultPreset: rriDefault, extensions: [{ ...rri, version }] },
      ],
    });
    const { unmount } = renderPage({ status: "ready", snapshot: undefined as never }, document(true));
    const entry = screen.getByRole("article", { name: "Extension de.denic.rpp.rri 0.2.0" });
    expect(entry).toHaveTextContent("supported by this client");
    expect(entry).toHaveTextContent("in effect for requests");
    expect(screen.getByRole("region", { name: "Objects" })).toHaveTextContent("requestContactdefined by the extension DENIC RRI");
    unmount();

    const other = renderPage({ status: "ready", snapshot: undefined as never }, document(false));
    expect(screen.getByRole("article", { name: "Extension de.denic.rpp.rri 0.2.0" })).toHaveTextContent("not in effect: preset base 1.0 does not include it");
    other.unmount();

    const later = renderPage({ status: "ready", snapshot: undefined as never }, document(true, "0.4.0"));
    const compatible = screen.getByRole("article", { name: "Extension de.denic.rpp.rri 0.4.0" });
    expect(compatible).toHaveTextContent("supported by this client as version 0.2.0 (backwards compatible)");
    expect(compatible).toHaveTextContent("in effect for requests");
    later.unmount();

    renderPage({ status: "ready", snapshot: undefined as never }, document(true, "0.1.0"));
    expect(screen.getByRole("article", { name: "Extension de.denic.rpp.rri 0.1.0" })).toHaveTextContent(
      "generic support by this client; its own support needs version 0.2.0 or a later minor version",
    );
  });

  it("names the extensions this client implements that the server does not advertise", () => {
    renderPage({ status: "ready", snapshot: undefined as never });
    expect(screen.getByRole("region", { name: "Extensions" })).toHaveTextContent("not advertised by this server: de.denic.rpp.rri 0.2.0");
  });

  it("lists remarks and members it does not interpret", () => {
    renderPage({ status: "partial", snapshot: undefined as never, warnings: [] }, { ...DOCUMENT, presets: [] });
    expect(screen.getAllByText(/remark\(s\)/).length).toBeGreaterThan(0);
    expect(screen.getByText("notices")).toBeInTheDocument();
    expect(screen.getByLabelText("Discovery document")).toHaveTextContent('"maintenance on friday"');
  });
});

describe("unmodelledMembers", () => {
  it("names what the document has besides what is interpreted", () => {
    expect(unmodelledMembers({ "@type": "discovery", tlds: [], links: [], idnLgr: {} })).toEqual(["links", "idnLgr"]);
    expect(unmodelledMembers("nope")).toEqual([]);
  });
  it("shows the JSON of a preset, an extension and a profile on request, as received", () => {
    const document = {
      ...DOCUMENT,
      profiles: [{ id: "eu", version: "1.0", future: "kept" }, { id: "eu", version: "2.0" }],
      presets: [{ id: "planets", version: "1.0", defaultPreset: true, extensions: [EXTENSION], vendor: { x: 1 } }],
    };
    renderPage({ status: "ready", snapshot: undefined as never }, document);

    expect(screen.getByLabelText("JSON of preset planets 1.0").closest("details")).not.toHaveAttribute("open");
    const preset = screen.getByRole("article", { name: "Preset planets 1.0" });
    fireEvent.click(within(preset).getByText("Show the JSON"));
    expect(preset.querySelector("details")).toHaveAttribute("open");
    expect(JSON.parse(screen.getByLabelText("JSON of preset planets 1.0").textContent ?? "")).toEqual(document.presets[0]);

    const extension = screen.getByRole("article", { name: "Extension secDNS 1.0" });
    fireEvent.click(within(extension).getByText("Show the JSON"));
    expect(JSON.parse(screen.getByLabelText("JSON of extension secDNS 1.0").textContent ?? "")).toEqual(EXTENSION);

    const server = screen.getByRole("region", { name: "Server" });
    fireEvent.click(within(server).getAllByText("Show the JSON")[0]!);
    expect(JSON.parse(screen.getByLabelText("JSON of profile eu 1.0").textContent ?? "")).toEqual(document.profiles[0]);
    expect(screen.getByLabelText("JSON of profile eu 2.0").textContent).toContain('"2.0"');
  });
});
