// @vitest-environment jsdom
import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { describe, expect, it, vi } from "vitest";
import { ConnectionContext, type ConnectionApi } from "@/app/connection-context";
import { SettingsContext } from "@/app/settings-context";
import { DEFAULT_SETTINGS, type AppSettings } from "@/config/appSettings";
import { DiscoveryContext } from "@/app/discovery-context";
import { Providers } from "@/app/providers";
import { createSession } from "@/application/connection/session";
import { debugLog } from "@/lib/debugLog";
import { DEFAULT_PRESET_SETTINGS } from "@/config/connectionProfile";
import type { DiscoveryState } from "@/rpp/discovery/capability-types";
import { parseDiscoveryDocument } from "@/rpp/discovery/parseDiscoveryDocument";
import { DomainsPage } from "./DomainsPage";

const PROFILE = { baseUrl: "https://rpp.example.test/rpp", allowInsecureHttp: false, auth: { type: "none" }, preset: DEFAULT_PRESET_SETTINGS, updateMode: "partial" } as const;

const SOURCE = {
  url: "https://rpp.example.test/.well-known/rpp",
  retrievedAt: "2026-01-01T00:00:00.000Z",
  exchangeId: "x-1",
  correlation: { clientTransactionId: null, serverTransactionId: null, resultCode: null },
};

const discoveryWith = (objects: string[], idnLgr: unknown[] = []): DiscoveryState => ({
  status: "ready",
  snapshot: parseDiscoveryDocument(
    {
      "@type": "discovery",
      versions: [{ version: "1.0", baseUrl: PROFILE.baseUrl }],
      environment: { name: "test", status: "stable" },
      tlds: ["test"],
      presets: [{ id: "p", version: "1.0", defaultPreset: true, extensions: [] }],
      objects,
      datetime: "2026-01-01T00:00:00Z",
      ...(idnLgr.length > 0 && { idnLgr }),
    },
    SOURCE,
  ).snapshot,
});

const DOMAIN = {
  "@type": "domainName",
  name: "example.test",
  provMetadata: { "@type": "provMetadata", spClientId: "REG-1", crDate: "2024-01-01T00:00:00Z" },
  status: [
    { "@type": "domainStatus", label: "ok" },
    { "@type": "domainStatus", label: "clientHold" },
  ],
  registrant: { "@type": "contact", id: "C-1" },
  contacts: [{ label: "tech", object: { "@type": "contact", id: "C-2" } }],
  nameservers: [{ "@type": "host", hostName: "ns1.example.test" }],
  expiryDate: "2027-01-01T00:00:00Z",
  weird: { extra: true },
};

type Responder = (request: { method: string; path: string; headers: Headers; body: unknown }) => Response | Promise<Response>;

const answer = (body: unknown, init: { status?: number; code?: string; type?: string } = {}) =>
  new Response(body === undefined ? null : JSON.stringify(body), {
    status: init.status ?? 200,
    headers: { ...(body === undefined ? {} : { "Content-Type": init.type ?? "application/rpp+json" }), "RPP-Code": init.code ?? "01000", "RPP-Svtrid": "S-7" },
  });

function renderPage(responder: Responder, discovery: DiscoveryState = discoveryWith(["domainName"]), entry = "/", settings: AppSettings = DEFAULT_SETTINGS, schema?: unknown) {
  const calls: { method: string; path: string; headers: Headers; body: unknown }[] = [];
  const session = createSession(PROFILE, undefined, {
    fetch: async (input, init) => {
      const url = input as URL;
      // The Preset Schema, which screens read for the members they have no fields for, is not one of the calls tested here.
      if (url.pathname.includes("/presets/") && schema !== undefined) {
        return new Response(JSON.stringify(schema), { status: 200, headers: { "Content-Type": "application/schema+json", "RPP-Code": "01000" } });
      }
      if (url.pathname.includes("/presets/")) return new Response(null, { status: 404, headers: { "RPP-Code": "02001" } });
      const request = {
        method: init?.method ?? "GET",
        path: `${url.pathname}${url.search}`.replace("/rpp", ""),
        headers: new Headers(init?.headers),
        body: init?.body === undefined ? undefined : (JSON.parse(init.body as string) as unknown),
      };
      calls.push(request);
      const result = responder(request);
      // a real fetch ends with an AbortError when the signal fires
      return new Promise<Response>((resolve, reject) => {
        init?.signal?.addEventListener("abort", () => reject(new DOMException("Aborted", "AbortError")), { once: true });
        Promise.resolve(result).then(resolve, reject);
      });
    },
  });
  // The page can be left and come back to, as when another screen is opened in between; the app's state stays.
  const tree = (shown: boolean) => (
    <Providers>
      <SettingsContext.Provider value={{ settings, update: () => {} }}>
        <MemoryRouter initialEntries={[entry]}>
          <ConnectionContext.Provider value={{ session } as ConnectionApi}>
            <DiscoveryContext.Provider value={discovery}>{shown && <DomainsPage />}</DiscoveryContext.Provider>
          </ConnectionContext.Provider>
        </MemoryRouter>
      </SettingsContext.Provider>
    </Providers>
  );
  const { rerender } = render(tree(true));
  const leaveAndComeBack = () => {
    rerender(tree(false));
    expect(screen.queryByRole("tab")).toBeNull();
    rerender(tree(true));
  };
  const hide = () => rerender(tree(false));
  const show = () => rerender(tree(true));
  return { session, calls, leaveAndComeBack, hide, show };
}

const panel = () => within(screen.getByRole("tabpanel"));
const openTab = (name: string) => fireEvent.click(screen.getByRole("tab", { name }));
const typeName = (value: string) => fireEvent.change(panel().getByLabelText("Domain name"), { target: { value } });

describe("domain names screen", () => {
  it("waits for a connection and for the capability", () => {
    renderPage(() => answer({}), { status: "not-started" });
    expect(screen.getByText("Connect to a server first")).toBeInTheDocument();
  });

  it("does not offer workflows a server without domain names cannot do", () => {
    renderPage(() => answer({}), discoveryWith(["contact"]));
    expect(screen.getByRole("status")).toHaveTextContent("This server does not offer domain names");
    expect(screen.queryByRole("tab")).toBeNull();
  });

  it("starts on the tab and the name the address gives", () => {
    renderPage(() => answer({}), discoveryWith(["domainName"]), "/domains?name=example.test&tab=transfer");
    expect(screen.getByRole("tab", { name: "Transfer" })).toHaveAttribute("aria-selected", "true");
    expect(panel().getByLabelText("Domain name")).toHaveValue("example.test");
  });

  it("starts on Info for a tab it does not have", () => {
    renderPage(() => answer({}), discoveryWith(["domainName"]), "/domains?tab=nonsense");
    expect(screen.getByRole("tab", { name: "Info" })).toHaveAttribute("aria-selected", "true");
  });

  it("has a tab for each workflow, switched with the arrow keys", () => {
    renderPage(() => answer({}));
    const labels = screen.getAllByRole("tab").map((tab) => tab.textContent);
    expect(labels).toEqual(["Info", "Check", "Register", "Change", "Renew", "Restore", "Transfer", "Delete"]);
    const first = screen.getByRole("tab", { name: "Info" });
    expect(first).toHaveAttribute("aria-selected", "true");
    fireEvent.keyDown(first, { key: "ArrowRight" });
    expect(screen.getByRole("tab", { name: "Check" })).toHaveAttribute("aria-selected", "true");
    expect(screen.getByRole("tab", { name: "Check" })).toHaveFocus();
    fireEvent.keyDown(screen.getByRole("tab", { name: "Check" }), { key: "End" });
    expect(screen.getByRole("tab", { name: "Delete" })).toHaveAttribute("aria-selected", "true");
  });

  it("looks a domain up at once when a link asks for it", async () => {
    const { calls } = renderPage(() => answer(DOMAIN), undefined, "/domains?name=example.test&tab=info&run=1");
    await waitFor(() => expect(panel().getByText("Found example.test")).toBeInTheDocument());
    expect(calls).toHaveLength(1);
    expect(calls[0]).toMatchObject({ method: "GET", path: "/domainNames/example.test" });
  });

  it("clones a domain to the Register tab, without its name, and registers a new one from it", async () => {
    const { calls } = renderPage((request) => (request.method === "GET" ? answer(DOMAIN) : answer({ ...DOMAIN, name: "other.test" }, { status: 201 })), undefined, "/domains?name=example.test&tab=info&run=1");
    await waitFor(() => expect(panel().getByText("Found example.test")).toBeInTheDocument());
    fireEvent.click(panel().getByRole("button", { name: "Clone" }));

    expect(screen.getByRole("tab", { name: "Register" })).toHaveAttribute("aria-selected", "true");
    expect(panel().getByText("Details copied from example.test")).toBeInTheDocument();
    expect(panel().getByLabelText("Domain name")).toHaveValue("");
    expect(panel().getByLabelText("Name server 1")).toHaveValue("ns1.example.test");
    expect(panel().getByLabelText("Registrant")).toHaveValue("C-1");
    expect(panel().getByLabelText("Name server 1")).toHaveValue("ns1.example.test");
    expect(panel().getByLabelText("Identifier of contact 1")).toHaveValue("C-2");

    typeName("other.test");
    fireEvent.click(panel().getByRole("button", { name: "Register domain" }));
    await waitFor(() => expect(calls).toHaveLength(2));
    expect(calls[1]).toMatchObject({
      method: "POST",
      path: "/domainNames",
      body: { name: "other.test", registrant: { id: "C-1" }, contacts: [{ label: "tech", object: { id: "C-2" } }], nameservers: [{ hostName: "ns1.example.test" }] },
    });
    expect(JSON.stringify(calls[1]?.body)).not.toContain("clientHold");
  });

  it("looks a domain up and shows all of it", async () => {
    const { calls } = renderPage(() => answer(DOMAIN));
    typeName(" example.test ");
    fireEvent.click(panel().getByRole("button", { name: "Get info" }));

    await waitFor(() => expect(panel().getByText("Found example.test")).toBeInTheDocument());
    expect(calls[0]).toMatchObject({ method: "GET", path: "/domainNames/example.test" });
    expect(calls[0]?.headers.get("RPP-Cltrid")).toMatch(/^rpp-client-\d{8}$/);

    const view = panel();
    expect(view.getByRole("list", { name: "Status" })).toHaveTextContent("clientHold");
    expect(view.getByText("C-1")).toBeInTheDocument();
    expect(view.getByRole("link", { name: "C-1" })).toHaveAttribute("href", "/contacts?tab=info&name=C-1&run=1");
    expect(view.getByText("C-2")).toBeInTheDocument();
    expect(view.getByRole("link", { name: "ns1.example.test" })).toHaveAttribute("href", "/hosts?tab=info&name=ns1.example.test&run=1");
    expect(view.getByText("REG-1")).toBeInTheDocument();
    expect(view.getByText("weird")).toBeInTheDocument();
    expect(view.getByText("S-7")).toBeInTheDocument();
    expect(view.getByRole("region", { name: "Request progress" })).toHaveTextContent("The registry answered with HTTP 200.");
  });

  it("asks for the transfer password only when told to, and keeps it hidden until shown", async () => {
    const { calls } = renderPage(() => answer({ ...DOMAIN, authInfo: { "@type": "authInfo", method: "authinfo", authdata: "Sup3rSecret" } }));
    typeName("example.test");
    fireEvent.click(panel().getByRole("checkbox", { name: /Include the transfer password/ }));
    fireEvent.click(panel().getByRole("button", { name: "Get info" }));
    await waitFor(() => expect(panel().getByText("Found example.test")).toBeInTheDocument());
    expect(calls[0]?.path).toBe("/domainNames/example.test?includeElements=authInfo");
    expect(document.body.textContent).not.toContain("Sup3rSecret");
    fireEvent.click(panel().getByRole("button", { name: "Show" }));
    expect(panel().getByText("Sup3rSecret")).toBeInTheDocument();
  });

  it("shows progress while the registry has not answered, and a way to stop waiting", async () => {
    let release: (response: Response) => void = () => undefined;
    renderPage(() => new Promise<Response>((resolve) => (release = resolve)));
    typeName("example.test");
    fireEvent.click(panel().getByRole("button", { name: "Get info" }));

    const progress = await waitFor(() => {
      const region = panel().getByRole("region", { name: "Request progress" });
      expect(region).toHaveTextContent("Waiting for the registry");
      return region;
    });
    expect(progress).toHaveAttribute("aria-busy", "true");
    expect(within(progress).getByRole("listitem", { current: "step" })).toHaveTextContent("Registry");
    expect(panel().getByRole("button", { name: "Waiting for the registry" })).toBeDisabled();

    release(answer(DOMAIN));
    await waitFor(() => expect(panel().getByRole("region", { name: "Request progress" })).toHaveAttribute("aria-busy", "false"));
    expect(panel().queryByRole("button", { name: "Cancel the request" })).toBeNull();
  });

  it("lets the person stop waiting", async () => {
    renderPage(() => new Promise<Response>(() => undefined));
    typeName("example.test");
    fireEvent.click(panel().getByRole("button", { name: "Get info" }));
    fireEvent.click(await panel().findByRole("button", { name: "Cancel the request" }));
    await waitFor(() => expect(panel().getByText("You stopped waiting")).toBeInTheDocument());
  });

  it("explains a refusal with the registry's own reason and code", async () => {
    renderPage(() =>
      answer({ type: "urn:ietf:params:rpp:error", title: "RPP Error", errors: [{ type: "t", result: "02303", reason: "No such domain" }] }, { status: 404, code: "02303", type: "application/problem+json" }),
    );
    typeName("nope.test");
    fireEvent.click(panel().getByRole("button", { name: "Get info" }));
    const alert = await panel().findByRole("alert");
    expect(alert).toHaveTextContent("The registry refused the request");
    expect(alert).toHaveTextContent("No such domain");
    expect(alert).toHaveTextContent("02303");
  });

  it("does not send a request without a name", async () => {
    const { calls } = renderPage(() => answer(DOMAIN));
    fireEvent.click(panel().getByRole("button", { name: "Get info" }));
    expect(await panel().findByRole("alert")).toHaveTextContent("Enter a domain name");
    expect(calls).toHaveLength(0);
  });
});

describe("check and register", () => {
  it("checks availability and moves on to a prefilled Register form", async () => {
    const { calls } = renderPage(() => answer({ "@type": "domainNameAvailability", available: true }));
    openTab("Check");
    typeName("new.test");
    fireEvent.click(panel().getByRole("button", { name: "Check availability" }));
    await waitFor(() => expect(panel().getByText("Available")).toBeInTheDocument());
    expect(calls[0]).toMatchObject({ method: "GET", path: "/domainNames/new.test/availability" });
    fireEvent.click(panel().getByRole("button", { name: "Register this name" }));
    expect(screen.getByRole("tab", { name: "Register" })).toHaveAttribute("aria-selected", "true");
    expect(panel().getByLabelText("Domain name")).toHaveValue("new.test");
  });

  it("says when a name is taken, with the reason", async () => {
    renderPage(() => answer({ "@type": "domainNameAvailability", available: false, reason: "In use" }, { status: 404 }));
    openTab("Check");
    typeName("taken.test");
    fireEvent.click(panel().getByRole("button", { name: "Check availability" }));
    await waitFor(() => expect(panel().getByText("Not available")).toBeInTheDocument());
    expect(panel().getByText("In use")).toBeInTheDocument();
    expect(panel().queryByRole("button", { name: "Register this name" })).toBeNull();
  });

  describe("statuses at registration", () => {
    const SCHEMA = {
      $schema: "https://json-schema.org/draft/2020-12/schema",
      "rpp:preset": { id: "p", version: "1.0" },
      $defs: {
        "domainName.create": { type: "object", properties: { name: { type: "string" }, status: { type: "array", items: { $ref: "#/$defs/domainStatus.create" } } } },
        "domainStatus.create": { type: "object", properties: { label: { type: "string" }, reason: { type: "string" }, due: { type: "string" } } },
      },
    };

    it("sends the statuses entered and shows a server refusal at the row, keeping the values", async () => {
      const { calls } = renderPage(
        () =>
          answer(
            { type: "urn:ietf:params:rpp:error", title: "Invalid", status: 400, errors: [{ type: "urn:ietf:params:rpp:error", result: "02005", paths: ["$.status[0].due"], reason: "Due is not supported" }] },
            { status: 400, code: "02005", type: "application/problem+json" },
          ),
        discoveryWith(["domainName"]),
        "/",
        DEFAULT_SETTINGS,
        SCHEMA,
      );
      openTab("Register");
      typeName("example.test");
      fireEvent.click(await panel().findByRole("button", { name: "Add status" }));
      fireEvent.change(panel().getByLabelText("Status"), { target: { value: "clientHold" } });
      fireEvent.change(panel().getByLabelText("Reason"), { target: { value: "dispute" } });
      fireEvent.click(panel().getByRole("button", { name: "Register domain" }));
      const row = await panel().findByRole("group", { name: "Status 1" });
      await waitFor(() => expect(within(row).getByText("Due is not supported")).toBeInTheDocument());
      expect(calls[0]?.body).toMatchObject({ status: [{ "@type": "domainStatus", label: "clientHold", reason: "dispute" }] });
      expect(panel().getByLabelText("Reason")).toHaveValue("dispute");
    });

    it("offers no editor when the schema has no status on create", async () => {
      renderPage(() => answer(DOMAIN, { status: 201 }));
      openTab("Register");
      expect(await panel().findByText(/cannot be offered/)).toBeInTheDocument();
      expect(panel().queryByRole("button", { name: "Add status" })).toBeNull();
    });
  });

  it("registers with what was entered", async () => {
    const { calls } = renderPage(() => answer(DOMAIN, { status: 201 }));
    openTab("Register");
    typeName("example.test");
    fireEvent.change(panel().getByLabelText("Registration period, number"), { target: { value: "2" } });
    fireEvent.change(panel().getByLabelText("Registrant"), { target: { value: "C-1" } });
    fireEvent.click(panel().getByRole("button", { name: "Add a contact" }));
    fireEvent.change(panel().getByLabelText("Role of contact 1"), { target: { value: "tech" } });
    fireEvent.change(panel().getByLabelText("Identifier of contact 1"), { target: { value: "C-2" } });
    fireEvent.click(panel().getByRole("button", { name: "Add a name server" }));
    fireEvent.change(panel().getByLabelText("Name server 1"), { target: { value: "ns1.example.test" } });
    fireEvent.click(panel().getByRole("button", { name: "Register domain" }));

    await waitFor(() => expect(panel().getByText("Registered example.test")).toBeInTheDocument());
    expect(calls[0]).toMatchObject({
      method: "POST",
      path: "/domainNames",
      body: {
        "@type": "domainName",
        name: "example.test",
        registrant: { "@type": "contact", id: "C-1" },
        contacts: [{ label: "tech", object: { "@type": "contact", id: "C-2" } }],
        nameservers: [{ "@type": "host", hostName: "ns1.example.test" }],
        processes: { createProcess: [{ period: { value: 2, unit: "y" } }] },
      },
    });
  });

  it("saves the form as a profile, fills it in again and deletes it", () => {
    localStorage.clear();
    renderPage(() => answer(DOMAIN, { status: 201 }));
    openTab("Register");
    fireEvent.change(panel().getByLabelText("Registration period, number"), { target: { value: "3" } });
    fireEvent.change(panel().getByLabelText("Registrant"), { target: { value: "C-1" } });
    fireEvent.click(panel().getByRole("button", { name: "Add a name server" }));
    fireEvent.change(panel().getByLabelText("Name server 1"), { target: { value: "ns1.example.test" } });
    fireEvent.click(panel().getByRole("button", { name: "Save form as profile" }));
    fireEvent.change(panel().getByLabelText("Profile name"), { target: { value: "Standard" } });
    fireEvent.click(panel().getByRole("button", { name: "Save profile" }));
    expect(JSON.parse(localStorage.getItem("rpp-client.registration-profiles") ?? "[]")).toMatchObject([
      { name: "Standard", nameservers: ["ns1.example.test"], period: { value: 3, unit: "y" } },
    ]);

    fireEvent.change(panel().getByLabelText("Name server 1"), { target: { value: "other.example.test" } });
    fireEvent.change(panel().getByLabelText("Registration profile"), { target: { value: "" } });
    fireEvent.change(panel().getByLabelText("Registration profile"), { target: { value: JSON.parse(localStorage.getItem("rpp-client.registration-profiles") ?? "[]")[0].id } });
    expect(panel().getByLabelText("Name server 1")).toHaveValue("ns1.example.test");
    expect(panel().getByLabelText("Registrant")).toHaveValue("C-1");

    fireEvent.click(panel().getByRole("button", { name: "Delete profile" }));
    fireEvent.click(panel().getByRole("button", { name: "Delete Standard" }));
    expect(JSON.parse(localStorage.getItem("rpp-client.registration-profiles") ?? "[]")).toEqual([]);
  });

  it("imports the DNSKEY of the domain from DNS into the DNSSEC fields", async () => {
    renderPage(() => answer(DOMAIN, { status: 201 }));
    const doh = vi.fn(async (_url: unknown) => new Response(JSON.stringify({ Status: 0, AD: true, Answer: [{ type: 48, data: "257 3 13 AAAA BBBB" }] })));
    vi.stubGlobal("fetch", doh);
    try {
      openTab("Register");
      typeName("example.test");
      fireEvent.click(panel().getByRole("button", { name: "Import DNSKEY from DNS" }));
      await waitFor(() => expect(panel().getByLabelText("Public key")).toHaveValue("AAAABBBB"));
      expect(String(doh.mock.calls[0]?.[0])).toContain("name=example.test");
      expect(panel().getByLabelText("Flags")).toHaveValue("257");
      expect(debugLog.entries()).toEqual([]);
    } finally {
      vi.unstubAllGlobals();
    }
  });

  it("adds a debug entry for the DNSKEY lookup when debug mode is on", async () => {
    debugLog.clear();
    renderPage(() => answer(DOMAIN, { status: 201 }), discoveryWith(["domainName"]), "/", { ...DEFAULT_SETTINGS, debugMode: true });
    vi.stubGlobal("fetch", async () => new Response(JSON.stringify({ Status: 0, AD: true, Answer: [{ type: 48, data: "257 3 13 AAAA" }] })));
    try {
      openTab("Register");
      typeName("example.test");
      fireEvent.click(panel().getByRole("button", { name: "Import DNSKEY from DNS" }));
      await waitFor(() => expect(debugLog.entries()).toHaveLength(1));
      expect(debugLog.entries()[0]).toMatchObject({ source: "dns", summary: "DNSKEY lookup for example.test: 1 keys" });
    } finally {
      vi.unstubAllGlobals();
      debugLog.clear();
    }
  });

  it("fills in a generated transfer code of 20 characters when registering", async () => {
    const { calls } = renderPage(() => answer(DOMAIN, { status: 201 }));
    openTab("Register");
    typeName("example.test");
    fireEvent.click(panel().getByRole("button", { name: "Generate code" }));
    const field = panel().getByLabelText(/^Transfer password/);
    let code = (field as HTMLInputElement).value;
    expect(code).toHaveLength(20);
    expect(field).toHaveAttribute("type", "password");
    expect(document.body.textContent).not.toContain(code);
    fireEvent.click(panel().getByRole("button", { name: "Show" }));
    expect(field).toHaveAttribute("type", "text");
    fireEvent.click(panel().getByRole("button", { name: "Generate code" }));
    code = (field as HTMLInputElement).value;
    expect(field).toHaveAttribute("type", "password");
    expect(panel().getByRole("button", { name: "Show" })).toHaveAttribute("aria-pressed", "false");
    fireEvent.click(panel().getByRole("button", { name: "Register domain" }));
    await waitFor(() => expect(calls).toHaveLength(1));
    expect(calls[0]?.body).toMatchObject({ authInfo: { authdata: code } });
  });

  it("lets a contact's role be chosen from admin, billing and tech only, and asks for one", async () => {
    const { calls } = renderPage(() => answer(DOMAIN, { status: 201 }));
    openTab("Register");
    typeName("example.test");
    fireEvent.click(panel().getByRole("button", { name: "Add a contact" }));
    const role = panel().getByRole("combobox", { name: "Role of contact 1" });
    expect(within(role).getAllByRole("option").map((option) => option.textContent)).toEqual(["Choose a role", "admin", "billing", "tech"]);

    fireEvent.change(panel().getByLabelText("Identifier of contact 1"), { target: { value: "C-2" } });
    fireEvent.click(panel().getByRole("button", { name: "Register domain" }));
    expect(await panel().findByText("Choose a role")).toBeInTheDocument();
    expect(calls).toHaveLength(0);

    fireEvent.change(role, { target: { value: "billing" } });
    fireEvent.click(panel().getByRole("button", { name: "Register domain" }));
    await waitFor(() => expect(calls).toHaveLength(1));
    expect(calls[0]?.body).toMatchObject({ contacts: [{ label: "billing", object: { id: "C-2" } }] });
  });

  it("refuses a period that is not a whole number before sending", async () => {
    const { calls } = renderPage(() => answer(DOMAIN, { status: 201 }));
    openTab("Register");
    typeName("example.test");
    fireEvent.change(panel().getByLabelText("Registration period, number"), { target: { value: "1.5" } });
    fireEvent.click(panel().getByRole("button", { name: "Register domain" }));
    expect(await panel().findByText("Use a whole number of 1 or more")).toBeInTheDocument();
    expect(calls).toHaveLength(0);
  });

  it("looks up the registrant by identifier and uses what is found", async () => {
    const contact = {
      "@type": "contact",
      id: "C-7",
      provMetadata: { "@type": "provMetadata", spClientId: "REG-1", crDate: "2024-01-01T00:00:00Z" },
      status: [{ "@type": "contactStatus", label: "ok" }],
      contactInfo: { "@type": "Card", version: "2.0", kind: "individual", name: { full: "John Doe" } },
    };
    const { calls } = renderPage(() => answer(contact), discoveryWith(["domainName", "contact"]));
    openTab("Register");
    fireEvent.click(panel().getByRole("button", { name: "Look up the registrant" }));
    const dialog = within(screen.getByRole("dialog"));
    expect(dialog.getByText(/more advanced search options/)).toBeInTheDocument();
    fireEvent.change(dialog.getByLabelText("Contact identifier"), { target: { value: "C-7" } });
    fireEvent.click(dialog.getByRole("button", { name: "Search" }));
    fireEvent.click(await dialog.findByRole("button", { name: "Use C-7" }));
    expect(calls[0]?.path).toContain("/contacts/C-7");
    expect(screen.queryByRole("dialog")).toBeNull();
    expect(panel().getByLabelText("Registrant")).toHaveValue("C-7");
  });

  it("disables the lookup when the server offers no contacts", () => {
    renderPage(() => answer(DOMAIN));
    openTab("Register");
    expect(panel().getByRole("button", { name: "Look up the registrant" })).toBeDisabled();
  });

  it("sends DS records entered as DNSSEC data", async () => {
    const { calls } = renderPage(() => answer(DOMAIN, { status: 201 }));
    openTab("Register");
    typeName("example.test");
    fireEvent.click(panel().getByRole("button", { name: "Add a DS record" }));
    const record = within(panel().getByRole("group", { name: "DS record 1" }));
    fireEvent.change(record.getByLabelText("Key tag"), { target: { value: "12345" } });
    fireEvent.change(record.getByLabelText("Algorithm"), { target: { value: "13" } });
    fireEvent.change(record.getByLabelText("Digest type"), { target: { value: "2" } });
    fireEvent.change(record.getByLabelText("Digest"), { target: { value: "ABCD" } });
    expect(panel().getByRole("button", { name: "Add a DNSKEY record" })).toBeDisabled();
    fireEvent.click(panel().getByRole("button", { name: "Register domain" }));
    await waitFor(() => expect(calls).toHaveLength(1));
    expect(calls[0]?.body).toMatchObject({
      dns: { records: [{ type: "ds", rdata: { keyTag: "12345", algorithm: "13", digestType: "2", digest: "ABCD" } }] },
    });
  });

  it("delegates with NS and glue records instead of hosts", async () => {
    const { calls } = renderPage(() => answer(DOMAIN, { status: 201 }));
    openTab("Register");
    typeName("example.test");
    fireEvent.click(panel().getByRole("button", { name: "Add an NS record" }));
    fireEvent.click(panel().getByRole("button", { name: "Add a glue record" }));
    fireEvent.click(panel().getByRole("button", { name: "Add an MX record" }));
    const ns = within(panel().getByRole("group", { name: "DNS record 1" }));
    expect(ns.getByLabelText("Name")).toHaveValue("@");
    fireEvent.change(ns.getByLabelText("Name server"), { target: { value: "ns1.example.test" } });
    const glue = within(panel().getByRole("group", { name: "DNS record 2" }));
    fireEvent.change(glue.getByLabelText("Type"), { target: { value: "aaaa" } });
    fireEvent.change(glue.getByLabelText("Name"), { target: { value: "ns1" } });
    fireEvent.change(await glue.findByLabelText("IPv6 address"), { target: { value: "2001:db8::1" } });
    const mx = within(panel().getByRole("group", { name: "DNS record 3" }));
    fireEvent.change(mx.getByLabelText("Mail server"), { target: { value: "mail.example.net" } });
    fireEvent.click(panel().getByRole("button", { name: "Register domain" }));
    await waitFor(() => expect(calls).toHaveLength(1));
    const body = calls[0]?.body as { nameservers?: unknown; dns: unknown };
    expect(body.nameservers).toBeUndefined();
    expect(body.dns).toEqual({
      "@type": "dnsData",
      records: [
        { "@type": "dnsRecord", name: "@", type: "ns", rdata: { nsdname: "ns1.example.test" } },
        { "@type": "dnsRecord", name: "ns1", type: "aaaa", rdata: { address: "2001:db8::1" } },
        { "@type": "dnsRecord", name: "@", type: "mx", rdata: { preference: "10", exchange: "mail.example.net" } },
      ],
    });
  });

  it("sends an MX record of 0 .", async () => {
    const { calls } = renderPage(() => answer(DOMAIN, { status: 201 }));
    openTab("Register");
    typeName("example.test");
    fireEvent.click(panel().getByRole("button", { name: "Add an MX record" }));
    const mx = within(panel().getByRole("group", { name: "DNS record 1" }));
    fireEvent.change(mx.getByLabelText("Preference"), { target: { value: "0" } });
    fireEvent.change(mx.getByLabelText("Mail server"), { target: { value: "." } });
    fireEvent.click(panel().getByRole("button", { name: "Register domain" }));
    await waitFor(() => expect(calls).toHaveLength(1));
    expect(calls[0]?.body).toMatchObject({ dns: { records: [{ type: "mx", name: "@", rdata: { preference: "0", exchange: "." } }] } });
  });

  it("flags NS records next to name servers and a wrong address, and sends nothing", async () => {
    const { calls } = renderPage(() => answer(DOMAIN, { status: 201 }));
    openTab("Register");
    typeName("example.test");
    fireEvent.click(panel().getByRole("button", { name: "Add a name server" }));
    fireEvent.change(panel().getByLabelText("Name server 1"), { target: { value: "ns1.example.net" } });
    fireEvent.click(panel().getByRole("button", { name: "Add an NS record" }));
    fireEvent.click(panel().getByRole("button", { name: "Add a glue record" }));
    fireEvent.change(within(panel().getByRole("group", { name: "DNS record 1" })).getByLabelText("Name server"), { target: { value: "ns2.example.test" } });
    const glue = within(panel().getByRole("group", { name: "DNS record 2" }));
    fireEvent.change(glue.getByLabelText("Name"), { target: { value: "ns2.other.test." } });
    fireEvent.change(glue.getByLabelText("IPv4 address"), { target: { value: "2001:db8::1" } });
    expect(await panel().findByRole("alert")).toHaveTextContent("not both");
    fireEvent.click(panel().getByRole("button", { name: "Register domain" }));
    expect(await within(panel().getByRole("group", { name: "DNS record 1" })).findByText(/Remove the name servers above/)).toBeInTheDocument();
    expect(calls).toHaveLength(0);

    fireEvent.click(panel().getByRole("button", { name: "Remove name server 1" }));
    fireEvent.click(panel().getByRole("button", { name: "Register domain" }));
    expect(await glue.findByText(/An absolute name must be example\.test\./)).toBeInTheDocument();
    fireEvent.change(glue.getByLabelText("Name"), { target: { value: "ns2" } });
    fireEvent.click(panel().getByRole("button", { name: "Register domain" }));
    expect(await glue.findByText("Enter an IPv4 address")).toBeInTheDocument();
    expect(calls).toHaveLength(0);
  });

  it("sends the max signature life with the DNSSEC data", async () => {
    const { calls } = renderPage(() => answer(DOMAIN, { status: 201 }));
    openTab("Register");
    typeName("example.test");
    expect(panel().queryByLabelText("Max signature life (seconds)")).not.toBeInTheDocument();
    fireEvent.click(panel().getByRole("button", { name: "Add a DS record" }));
    const record = within(panel().getByRole("group", { name: "DS record 1" }));
    fireEvent.change(record.getByLabelText("Key tag"), { target: { value: "1" } });
    fireEvent.change(record.getByLabelText("Algorithm"), { target: { value: "13" } });
    fireEvent.change(record.getByLabelText("Digest type"), { target: { value: "2" } });
    fireEvent.change(record.getByLabelText("Digest"), { target: { value: "AB" } });
    fireEvent.change(panel().getByLabelText("Max signature life (seconds)"), { target: { value: "600" } });
    fireEvent.click(panel().getByRole("button", { name: "Register domain" }));
    await waitFor(() => expect(calls).toHaveLength(1));
    expect(calls[0]?.body).toMatchObject({ dns: { controls: { maxSigLifetime: { ds: 600 } } } });
  });

  it("disables the Unicode name and ruleset when the server lists no IDN rulesets", () => {
    renderPage(() => answer(DOMAIN));
    openTab("Register");
    expect(panel().getByLabelText("Unicode name")).toBeDisabled();
    expect(panel().getByLabelText("Label Generation Ruleset")).toBeDisabled();
  });

  it("offers the Unicode name and the listed rulesets, the default preselected", () => {
    const lgr = [{ "@type": "discoveryIdnLgr", tld: ["test"], name: "de", url: "https://example.test/de", default: true }];
    renderPage(() => answer(DOMAIN), discoveryWith(["domainName"], lgr));
    openTab("Register");
    expect(panel().getByLabelText("Unicode name")).toBeEnabled();
    expect(panel().getByLabelText("Label Generation Ruleset")).toHaveValue("de");
  });
});

describe("change", () => {
  it("loads the domain, shows what will be sent and sends only that", async () => {
    const { calls } = renderPage((request) => (request.method === "PATCH" ? answer({ ...DOMAIN, registrant: { "@type": "contact", id: "C-9" } }) : answer(DOMAIN)));
    openTab("Change");
    typeName("example.test");
    expect(panel().getByText("Load the domain to change it")).toBeInTheDocument();
    fireEvent.click(panel().getByRole("button", { name: "Load the domain" }));
    await waitFor(() => expect(panel().getByLabelText("Registrant")).toHaveValue("C-1"));

    const save = panel().getByRole("button", { name: "Save changes" });
    expect(save).toBeDisabled();
    expect(panel().getByText("Nothing has been changed yet.")).toBeInTheDocument();

    fireEvent.change(panel().getByLabelText("Registrant"), { target: { value: "C-9" } });
    fireEvent.click(panel().getByRole("checkbox", { name: "clientHold" }));
    await waitFor(() => expect(save).toBeEnabled());
    const summary = panel().getByRole("region", { name: "Changes to send" });
    expect(summary).toHaveTextContent("Replace the registrant with C-9");
    expect(summary).toHaveTextContent("Remove status clientHold");

    fireEvent.click(save);
    await waitFor(() => expect(panel().getByText("Changed example.test")).toBeInTheDocument());
    expect(calls.at(-1)).toMatchObject({
      method: "PATCH",
      path: "/domainNames/example.test",
      body: [
        { op: "replace", path: "/registrant", value: { "@type": "contact", id: "C-9" } },
        { op: "remove", path: "/status", match: { label: "clientHold" } },
      ],
    });
    // the form starts over from what the registry returned
    await waitFor(() => expect(panel().getByLabelText("Registrant")).toHaveValue("C-9"));
    expect(panel().getByText("Changed example.test")).toBeInTheDocument();
  });
});

describe("work in progress", () => {
  it("keeps the tab, the name and what was typed when the screen is left and come back to", () => {
    const { leaveAndComeBack } = renderPage(() => answer({}));
    openTab("Register");
    typeName("new.test");
    fireEvent.change(panel().getByLabelText("Registrant"), { target: { value: "C-5" } });
    fireEvent.click(panel().getByRole("button", { name: "Add a name server" }));
    fireEvent.change(panel().getByLabelText("Name server 1"), { target: { value: "ns.new.test" } });

    leaveAndComeBack();

    expect(screen.getByRole("tab", { name: "Register" })).toHaveAttribute("aria-selected", "true");
    expect(panel().getByLabelText("Domain name")).toHaveValue("new.test");
    expect(panel().getByLabelText("Registrant")).toHaveValue("C-5");
    expect(panel().getByLabelText("Name server 1")).toHaveValue("ns.new.test");
  });

  it("clears the registration form on request", async () => {
    renderPage(() => answer({}));
    openTab("Register");
    const clear = panel().getByRole("button", { name: "Clear form" });
    expect(clear).toBeDisabled();
    fireEvent.change(panel().getByLabelText("Registrant"), { target: { value: "C-5" } });
    await waitFor(() => expect(clear).toBeEnabled());
    fireEvent.click(clear);
    expect(panel().getByLabelText("Registrant")).toHaveValue("");
    await waitFor(() => expect(clear).toBeDisabled());
  });

  it("leaves a new registration empty after a domain was looked up in Info, and keeps what is typed", async () => {
    const { leaveAndComeBack } = renderPage(() => answer(DOMAIN));
    typeName("example.test");
    fireEvent.click(panel().getByRole("button", { name: "Get info" }));
    await waitFor(() => expect(panel().getByText("Found example.test")).toBeInTheDocument());

    openTab("Register");
    expect(panel().getByLabelText("Registrant")).toHaveValue("");
    expect(panel().queryByText(/Filled in from|was loaded in Info/)).toBeNull();

    fireEvent.change(panel().getByLabelText("Registrant"), { target: { value: "C-8" } });
    leaveAndComeBack();
    expect(panel().getByLabelText("Registrant")).toHaveValue("C-8");
  });

  it("keeps the changes being made to a loaded domain, and discards them on request", async () => {
    const { calls, leaveAndComeBack } = renderPage(() => answer(DOMAIN));
    openTab("Change");
    typeName("example.test");
    fireEvent.click(panel().getByRole("button", { name: "Load the domain" }));
    await waitFor(() => expect(panel().getByLabelText("Registrant")).toHaveValue("C-1"));
    const discard = panel().getByRole("button", { name: "Discard changes" });
    expect(discard).toBeDisabled();
    fireEvent.change(panel().getByLabelText("Registrant"), { target: { value: "C-9" } });

    leaveAndComeBack();

    expect(screen.getByRole("tab", { name: "Change" })).toHaveAttribute("aria-selected", "true");
    expect(panel().getByLabelText("Registrant")).toHaveValue("C-9");
    expect(panel().getByRole("region", { name: "Changes to send" })).toHaveTextContent("Replace the registrant with C-9");
    expect(calls).toHaveLength(1);

    fireEvent.click(panel().getByRole("button", { name: "Discard changes" }));
    expect(panel().getByLabelText("Registrant")).toHaveValue("C-1");
    expect(panel().getByText("Nothing has been changed yet.")).toBeInTheDocument();
  });

  it("shows the answer again when the screen is left and come back to", async () => {
    const { calls, leaveAndComeBack } = renderPage(() => answer(DOMAIN));
    typeName("example.test");
    fireEvent.click(panel().getByRole("button", { name: "Get info" }));
    await waitFor(() => expect(panel().getByText("Found example.test")).toBeInTheDocument());

    leaveAndComeBack();

    expect(panel().getByText("Found example.test")).toBeInTheDocument();
    expect(panel().getByText("ns1.example.test")).toBeInTheDocument();
    expect(calls).toHaveLength(1);
  });

  it("keeps a refusal too", async () => {
    const { leaveAndComeBack } = renderPage(() =>
      answer({ type: "urn:ietf:params:rpp:error", title: "RPP Error", errors: [{ type: "t", result: "02303", reason: "No such domain" }] }, { status: 404, code: "02303", type: "application/problem+json" }),
    );
    typeName("nope.test");
    fireEvent.click(panel().getByRole("button", { name: "Get info" }));
    await panel().findByRole("alert");
    leaveAndComeBack();
    expect(panel().getByRole("alert")).toHaveTextContent("No such domain");
  });

  it("follows a request still under way when the screen is come back to, and shows the answer that came meanwhile", async () => {
    let release: (response: Response) => void = () => undefined;
    const { leaveAndComeBack } = renderPage(() => new Promise<Response>((resolve) => (release = resolve)));
    typeName("example.test");
    fireEvent.click(panel().getByRole("button", { name: "Get info" }));
    await panel().findByRole("button", { name: "Cancel the request" });

    leaveAndComeBack();
    expect(panel().getByRole("button", { name: "Waiting for the registry" })).toBeDisabled();
    // Stopping still works after coming back.
    expect(panel().getByRole("button", { name: "Cancel the request" })).toBeInTheDocument();

    release(answer(DOMAIN));
    await waitFor(() => expect(panel().getByText("Found example.test")).toBeInTheDocument());
  });

  it("takes an answer that arrives while the screen is away, for the result and for the other workflows", async () => {
    let release: (response: Response) => void = () => undefined;
    const { hide, show } = renderPage(() => new Promise<Response>((resolve) => (release = resolve)));
    typeName("example.test");
    fireEvent.click(panel().getByRole("button", { name: "Get info" }));
    await panel().findByRole("button", { name: "Cancel the request" });

    hide();
    release(answer(DOMAIN));
    await new Promise((resolve) => setTimeout(resolve, 0));
    show();

    await waitFor(() => expect(panel().getByText("Found example.test")).toBeInTheDocument());
    openTab("Register");
    expect(panel().getByLabelText("Registrant")).toHaveValue("");
  });

  it("lets a link name the tab and the domain over what was kept", () => {
    const { leaveAndComeBack } = renderPage(() => answer({}), discoveryWith(["domainName"]), "/domains?name=linked.test&tab=renew");
    openTab("Register");
    typeName("typed.test");
    leaveAndComeBack();
    expect(screen.getByRole("tab", { name: "Renew" })).toHaveAttribute("aria-selected", "true");
    expect(panel().getByLabelText("Domain name")).toHaveValue("linked.test");
  });
});

describe("change DNS records", () => {
  it("switches a domain from hosts to NS records in one patch", async () => {
    const { calls } = renderPage((request) => answer(request.method === "PATCH" ? { ...DOMAIN, nameservers: undefined } : DOMAIN));
    openTab("Change");
    typeName("example.test");
    fireEvent.click(panel().getByRole("button", { name: "Load the domain" }));
    await waitFor(() => expect(panel().getByLabelText("Registrant")).toHaveValue("C-1"));
    fireEvent.click(panel().getByRole("button", { name: "Remove name server 1" }));
    fireEvent.click(panel().getByRole("button", { name: "Add an NS record" }));
    fireEvent.change(within(panel().getByRole("group", { name: "DNS record 1" })).getByLabelText("Name server"), { target: { value: "a.nic.example" } });
    const summary = panel().getByRole("region", { name: "Changes to send" });
    await waitFor(() => expect(summary).toHaveTextContent("Add DNS data @ NS a.nic.example"));
    fireEvent.click(panel().getByRole("button", { name: "Save changes" }));
    await waitFor(() => expect(calls.at(-1)?.method).toBe("PATCH"));
    expect(calls.at(-1)?.body).toEqual([
      { op: "remove", path: "/nameservers", match: { hostName: "ns1.example.test" } },
      { op: "add", path: "/dns", value: { "@type": "dnsData", records: [{ "@type": "dnsRecord", name: "@", type: "ns", rdata: { nsdname: "a.nic.example" } }] } },
    ]);
  });

  it("removes a record and leaves DNSSEC records alone", async () => {
    const dns = {
      "@type": "dnsData",
      records: [
        { "@type": "dnsRecord", name: "@", type: "ns", rdata: { nsdname: "a.nic.example" } },
        { "@type": "dnsRecord", name: "@", type: "ns", rdata: { nsdname: "b.nic.example" } },
        { "@type": "dnsRecord", name: "@", type: "ds", rdata: { keyTag: "1", algorithm: "13", digestType: "2", digest: "AB" } },
      ],
    };
    const { calls } = renderPage(() => answer({ ...DOMAIN, nameservers: undefined, dns }));
    openTab("Change");
    typeName("example.test");
    fireEvent.click(panel().getByRole("button", { name: "Load the domain" }));
    await waitFor(() => expect(panel().getAllByRole("group", { name: /^DNS record \d/ })).toHaveLength(2));
    fireEvent.click(panel().getByRole("button", { name: "Remove DNS record 2" }));
    const save = panel().getByRole("button", { name: "Save changes" });
    await waitFor(() => expect(save).toBeEnabled());
    fireEvent.click(save);
    await waitFor(() => expect(calls.at(-1)?.method).toBe("PATCH"));
    expect(calls.at(-1)?.body).toEqual([{ op: "remove", path: "/dns/records", match: { type: "ns", name: "@", rdata: { nsdname: "b.nic.example" } } }]);
  });
});

describe("renew", () => {
  it("sends the expiry date of the domain that was looked up", async () => {
    const { calls } = renderPage((request) => (request.path.includes("renewProcesses") ? answer({ "@type": "renewProcess", expiryDate: "2029-01-01T00:00:00Z" }) : answer(DOMAIN)));
    typeName("example.test");
    fireEvent.click(panel().getByRole("button", { name: "Get info" }));
    await waitFor(() => expect(panel().getByText("Found example.test")).toBeInTheDocument());

    openTab("Renew");
    expect(panel().getByRole("checkbox", { name: /Send the current expiry date/ })).toBeChecked();
    fireEvent.change(panel().getByLabelText("Renew for, number"), { target: { value: "2" } });
    fireEvent.click(panel().getByRole("button", { name: "Renew domain" }));

    await waitFor(() => expect(panel().getByText("Renewed example.test")).toBeInTheDocument());
    expect(calls.at(-1)).toMatchObject({
      method: "POST",
      path: "/domainNames/example.test/processes/renewProcesses",
      body: { "@type": "renewProcess", expiryDate: "2027-01-01T00:00:00Z", renewalPeriod: { value: 2, unit: "y" } },
    });
    expect(panel().getByText("2029-01-01T00:00:00Z")).toBeInTheDocument();
  });

  it("says that the expiry date is not known before the info is read", () => {
    renderPage(() => answer({}));
    openTab("Renew");
    expect(panel().getByText("The current expiry date is not known")).toBeInTheDocument();
  });
});

describe("hosts filter", () => {
  it("is sent as the hostsFilter parameter only when one is chosen", async () => {
    const { calls } = renderPage(() => answer(DOMAIN));
    typeName("example.test");
    fireEvent.click(panel().getByRole("button", { name: "Get info" }));
    await waitFor(() => expect(calls).toHaveLength(1));
    expect(calls[0]?.path).toBe("/domainNames/example.test");

    fireEvent.change(panel().getByLabelText("Hosts filter"), { target: { value: "del" } });
    fireEvent.click(panel().getByRole("button", { name: "Get info" }));
    await waitFor(() => expect(calls).toHaveLength(2));
    expect(calls[1]).toMatchObject({ method: "GET", path: "/domainNames/example.test?hostsFilter=del" });
  });
});

describe("restore", () => {
  it("shows where the domain is in the RGP flow when the status is read", async () => {
    renderPage(() => answer({ "@type": "restoreProcess", restoreStatus: "pendingRestore", requestDate: "2026-01-20T15:30:00Z", reportDueDate: "2026-01-27T15:30:00Z" }));
    openTab("Restore");
    typeName("example.test");
    fireEvent.click(panel().getByRole("radio", { name: "Check the restore status" }));
    fireEvent.click(panel().getByRole("button", { name: "Check the status" }));
    const flow = await panel().findByRole("region", { name: "Redemption Grace Period" });
    const current = within(flow).getAllByRole("listitem").filter((item) => item.getAttribute("aria-current") === "step");
    expect(current).toHaveLength(1);
    expect(current[0]).toHaveTextContent("Current position");
    expect(current[0]).toHaveTextContent("Restore requested");
    expect(current[0]).toHaveTextContent("Report due by");
    expect(within(flow).getByText("If the report does not reach the registry in time, the domain goes back to the redemption period.")).toBeInTheDocument();
  });

  it("says so when the restore status is one it does not know, and marks no position", async () => {
    renderPage(() => answer({ "@type": "restoreProcess", restoreStatus: "somethingNew" }));
    openTab("Restore");
    typeName("example.test");
    fireEvent.click(panel().getByRole("radio", { name: "Check the restore status" }));
    fireEvent.click(panel().getByRole("button", { name: "Check the status" }));
    const flow = await panel().findByRole("region", { name: "Redemption Grace Period" });
    expect(within(flow).getByText("Unknown restore status somethingNew")).toBeInTheDocument();
    expect(within(flow).getAllByRole("listitem").some((item) => item.hasAttribute("aria-current"))).toBe(false);
  });

  it("asks for a restore, then sends the report, then reads the status", async () => {
    const { calls } = renderPage(() => answer({ "@type": "restoreProcess", restoreStatus: "pendingRestore" }));
    openTab("Restore");
    typeName("example.test");
    fireEvent.click(panel().getByRole("button", { name: "Ask for a restore" }));
    await waitFor(() => expect(panel().getByText("The registry took the restore")).toBeInTheDocument());
    expect(calls[0]).toMatchObject({ method: "POST", path: "/domainNames/example.test/processes/restoreProcesses", body: { "@type": "restoreProcess" } });
    expect(panel().getAllByText("pendingRestore").length).toBeGreaterThan(0);
    expect(panel().getByRole("button", { name: "Ask for a restore" })).toBeDisabled();

    fireEvent.click(panel().getByRole("radio", { name: /Send the restore report/ }));
    fireEvent.click(panel().getByRole("button", { name: "Send the report" }));
    expect(await panel().findAllByText("Required")).not.toHaveLength(0);
    expect(calls).toHaveLength(1);

    const fill = (label: string, value: string) => fireEvent.change(panel().getByLabelText(label), { target: { value } });
    fill("Registration data before the delete", "before");
    fill("Registration data after the restore", "after");
    fill("Deleted at", "2026-01-10T12:00");
    fill("Restore asked at", "2026-01-20T15:30");
    fill("Reason for the restore", "deleted in error");
    fill("First statement", "one");
    fill("Second statement", "two");
    fireEvent.click(panel().getByRole("button", { name: "Send the report" }));
    await waitFor(() => expect(calls).toHaveLength(2));
    expect(calls[1]).toMatchObject({
      method: "PUT",
      path: "/domainNames/example.test/processes/restoreProcesses/latest",
      body: { "@type": "restoreProcess", restoreReport: { preData: "before", postData: "after", restoreReason: "deleted in error", statements: ["one", "two"] } },
    });

    expect(await panel().findByRole("region", { name: "Restore report sent" })).toBeVisible();
    expect(panel().queryByLabelText("Registration data before the delete")).toBeNull();
    expect(panel().getByText("before")).toBeVisible();
    expect(panel().getByText("deleted in error")).toBeVisible();
    expect(panel().queryByRole("button", { name: "Send the report" })).toBeNull();

    fireEvent.click(panel().getByRole("radio", { name: "Check the restore status" }));
    fireEvent.click(panel().getByRole("button", { name: "Check the status" }));
    await waitFor(() => expect(calls).toHaveLength(3));
    expect(calls[2]).toMatchObject({ method: "GET", path: "/domainNames/example.test/processes/restoreProcesses/latest" });
  });
});

describe("transfer", () => {
  it("asks for a transfer with the password in the header only", async () => {
    const { calls } = renderPage(() => answer({ "@type": "domainTransferProcess", trStatus: "pending", reqClientId: "ME", requestDate: "2026-01-01T00:00:00Z", actClientId: "THEM", actionDate: "2026-01-06T00:00:00Z" }));
    openTab("Transfer");
    typeName("example.test");
    fireEvent.click(panel().getByRole("button", { name: "Ask for the transfer" }));
    expect(await panel().findByText("Enter the transfer password of the domain")).toBeInTheDocument();
    expect(calls).toHaveLength(0);

    fireEvent.change(panel().getByLabelText("Transfer password"), { target: { value: "pw 123" } });
    fireEvent.click(panel().getByRole("button", { name: "Ask for the transfer" }));
    await waitFor(() => expect(panel().getByText("The registry took the transfer request")).toBeInTheDocument());
    expect(calls[0]?.headers.get("RPP-Authorization")).toBe(`authinfo value=${btoa("pw 123")}`);
    expect(JSON.stringify(calls[0]?.body)).not.toContain("pw 123");
    expect(panel().getByText("pending")).toBeInTheDocument();
    expect(panel().getByText("THEM")).toBeInTheDocument();
  });

  it("pushes the domain to a designated registrar, after asking, with no password", async () => {
    const { calls } = renderPage(() => answer({ "@type": "domainTransferProcess", trStatus: "pending", transferDir: "push", gainingClientId: "other-registrar", reqClientId: "ME", requestDate: "2026-01-01T00:00:00Z", actClientId: "other-registrar", actionDate: "2026-01-06T00:00:00Z" }));
    openTab("Transfer");
    typeName("example.test");
    fireEvent.click(panel().getByRole("radio", { name: /^Push the domain to another registrar/ }));
    expect(panel().queryByLabelText("Transfer password")).not.toBeInTheDocument();
    expect(panel().getByRole("button", { name: "Push the domain" })).toBeDisabled();

    fireEvent.change(panel().getByLabelText("Receiving registrar"), { target: { value: " other-registrar " } });
    fireEvent.click(panel().getByRole("button", { name: "Push the domain" }));
    expect(calls).toHaveLength(0);
    const confirm = panel().getByRole("group", { name: "Push example.test to other-registrar?" });
    fireEvent.click(within(confirm).getByRole("button", { name: "Push example.test" }));

    await waitFor(() => expect(panel().getByText("The registry took the push transfer")).toBeInTheDocument());
    expect(calls[0]).toMatchObject({ method: "POST", path: "/domainNames/example.test/processes/transferProcesses", body: { "@type": "domainTransferProcess", transferDir: "push", gainingClientId: "other-registrar" } });
    expect(calls[0]?.headers.get("RPP-Authorization")).toBeNull();
    expect(panel().getAllByText("other-registrar").length).toBeGreaterThanOrEqual(1);
  });

  const checkStatus = async (process: Record<string, unknown>) => {
    renderPage(() => answer({ "@type": "domainTransferProcess", reqClientId: "ME", requestDate: "2026-01-01T00:00:00Z", actClientId: "THEM", actionDate: "2026-01-06T00:00:00Z", ...process }));
    openTab("Transfer");
    typeName("example.test");
    fireEvent.click(panel().getByRole("radio", { name: /^Check the transfer status/ }));
    fireEvent.click(panel().getByRole("button", { name: "Check the status" }));
    return panel().findByRole("region", { name: /^Transfer process/ });
  };

  it("draws a pending pull transfer at the decision, with who must act and by when", async () => {
    const flow = await checkStatus({ trStatus: "pending", transferDir: "pull" });
    expect(within(flow).getByRole("heading", { name: "Transfer process (pull)" })).toBeInTheDocument();
    const current = within(flow).getAllByRole("listitem").filter((item) => item.getAttribute("aria-current") === "step");
    expect(current).toHaveLength(1);
    expect(current[0]).toHaveTextContent("Awaiting decision");
    expect(current[0]).toHaveTextContent("Waiting for THEM");
    expect(current[0]).toHaveTextContent("Decision due by");
    expect(within(flow).getByText("ME asked to take over the object.")).toBeInTheDocument();
  });

  it("draws a transfer the registry cancelled as an outcome that ended it", async () => {
    const flow = await checkStatus({ trStatus: "serverCancelled", transferDir: "push", gainingClientId: "THEM" });
    const current = within(flow).getAllByRole("listitem").find((item) => item.getAttribute("aria-current") === "step");
    expect(current).toHaveTextContent("Cancelled");
    expect(current).toHaveTextContent("By the registry");
    expect(within(flow).getByText("ME offered the object to THEM.")).toBeInTheDocument();
  });

  it("names an unknown transfer status and marks no position", async () => {
    const flow = await checkStatus({ trStatus: "clientEscalated" });
    expect(within(flow).getByText("Unknown transfer status clientEscalated")).toBeInTheDocument();
    expect(within(flow).getAllByRole("listitem").filter((item) => item.getAttribute("aria-current") === "step")).toHaveLength(0);
  });

  it("asks before it approves, and then approves the latest transfer", async () => {
    const { calls } = renderPage(() => answer(undefined));
    openTab("Transfer");
    typeName("example.test");
    fireEvent.click(panel().getByRole("radio", { name: /^Approve a transfer/ }));
    fireEvent.click(panel().getByRole("button", { name: "Approve the transfer" }));
    expect(calls).toHaveLength(0);
    const confirm = panel().getByRole("group", { name: "Approve the transfer of example.test?" });
    fireEvent.click(within(confirm).getByRole("button", { name: "Approve for example.test" }));
    await waitFor(() => expect(panel().getByText("The transfer was approved")).toBeInTheDocument());
    expect(calls[0]).toMatchObject({ method: "POST", path: "/domainNames/example.test/processes/transferProcesses/latest/transferApprove" });
  });
});

describe("delete", () => {
  it("needs the name typed before it deletes", async () => {
    const { calls } = renderPage(() => answer(undefined));
    openTab("Delete");
    typeName("example.test");
    fireEvent.click(panel().getByRole("button", { name: "Delete this domain" }));
    const confirm = panel().getByRole("group", { name: "Delete example.test?" });
    const button = within(confirm).getByRole("button", { name: "Delete example.test" });
    expect(button).toBeDisabled();
    fireEvent.change(within(confirm).getByLabelText(/Type/), { target: { value: "example.test" } });
    expect(button).toBeEnabled();
    fireEvent.click(button);
    await waitFor(() => expect(panel().getByText("Deleted example.test")).toBeInTheDocument());
    expect(calls).toHaveLength(1);
    expect(calls[0]).toMatchObject({ method: "DELETE", path: "/domainNames/example.test" });
  });

  it("can be called off", () => {
    const { calls } = renderPage(() => answer(undefined));
    openTab("Delete");
    typeName("example.test");
    fireEvent.click(panel().getByRole("button", { name: "Delete this domain" }));
    fireEvent.click(panel().getByRole("button", { name: "Do not do it" }));
    expect(panel().getByRole("button", { name: "Delete this domain" })).toBeInTheDocument();
    expect(calls).toHaveLength(0);
  });
});

vi.setConfig({ testTimeout: 15_000 });
