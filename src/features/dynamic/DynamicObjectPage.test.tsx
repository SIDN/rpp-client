// @vitest-environment jsdom
import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import { describe, expect, it } from "vitest";
import planets from "@/test/fixtures/planets-preset-schema.json";
import { ConnectionContext, type ConnectionApi } from "@/app/connection-context";
import { DiscoveryContext } from "@/app/discovery-context";
import { Providers } from "@/app/providers";
import { resolvePreset } from "@/application/connection/preset";
import { createSession } from "@/application/connection/session";
import { DEFAULT_PRESET_SETTINGS } from "@/config/connectionProfile";
import type { DiscoveryState } from "@/rpp/discovery/capability-types";
import { parseDiscoveryDocument } from "@/rpp/discovery/parseDiscoveryDocument";
import { DynamicObjectPage } from "./DynamicObjectPage";

const PROFILE = {
  baseUrl: "https://rpp.example.test/rpp",
  allowInsecureHttp: false,
  auth: { type: "none" },
  preset: DEFAULT_PRESET_SETTINGS,
  updateMode: "partial",
} as const;
const PRESET = {
  id: "org.example.rpp.preset.planets-complete",
  version: "1.0",
};

const discoveryWith = (objects: string[]): DiscoveryState => ({
  status: "ready",
  snapshot: parseDiscoveryDocument(
    {
      "@type": "discovery",
      versions: [{ version: "1.0", baseUrl: PROFILE.baseUrl }],
      environment: { name: "test", status: "stable" },
      tlds: ["example"],
      presets: [{ ...PRESET, defaultPreset: true, extensions: [] }],
      objects,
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
});

const answer = (body: unknown, status = 200, type = "application/rpp+json") =>
  new Response(body === undefined ? null : JSON.stringify(body), {
    status,
    headers: {
      ...(body === undefined ? {} : { "Content-Type": type }),
      "RPP-Code": status < 300 ? "01000" : "02303",
      "RPP-Svtrid": "S-1",
    },
  });

type Call = { method: string; path: string; body: unknown };

function renderPage(entry: string, responder: (call: Call) => Response, objects = ["planet", "satellite", "message"]) {
  const calls: Call[] = [];
  const session = createSession(PROFILE, undefined, {
    fetch: async (input, init) => {
      const url = input as URL;
      if (url.pathname.endsWith("/schema")) return answer(planets, 200, "application/schema+json");
      const call = {
        method: init?.method ?? "GET",
        path: `${url.pathname}${url.search}`.replace("/rpp", ""),
        body: init?.body === undefined ? undefined : (JSON.parse(init.body as string) as unknown),
      };
      calls.push(call);
      return responder(call);
    },
  });
  const discovery = discoveryWith(objects);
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
            <Routes>
              <Route path="/objects/:type" element={<DynamicObjectPage />} />
            </Routes>
          </DiscoveryContext.Provider>
        </ConnectionContext.Provider>
      </MemoryRouter>
    </Providers>,
  );
  return { calls };
}

const panel = () => within(screen.getByRole("tabpanel"));

describe("generic screen of an object type the client does not know", () => {
  it("offers the workflows the schema describes", async () => {
    renderPage("/objects/satellite", () => answer(undefined));
    expect(await screen.findByRole("tab", { name: "Create" })).toBeInTheDocument();
    expect(screen.getByRole("tab", { name: "Check" })).toBeInTheDocument();
    // A satellite's read view has no processes.
    expect(screen.queryByRole("tab", { name: "Processes" })).toBeNull();
  });

  it("lists every problem with breadcrumbs that lead to the field, and sends nothing", async () => {
    const { calls } = renderPage("/objects/satellite?tab=create", () => answer(undefined));
    await screen.findByRole("tabpanel");
    fireEvent.change(await panel().findByLabelText(/^Semi major axis/), {
      target: { value: "-5" },
    });
    fireEvent.click(panel().getByRole("button", { name: "Create satellite" }));

    const summary = await screen.findByRole("region", {
      name: /problems stop this request/,
    });
    const where = within(summary)
      .getAllByRole("navigation", { name: "Where" })
      .map((nav) => nav.textContent);
    expect(where).toEqual(expect.arrayContaining(["satellite›Id", "satellite›Planet", "satellite›Orbit›Semi major axis"]));
    expect(summary).toHaveTextContent("Enter more than 0.");

    fireEvent.click(within(summary).getByRole("link", { name: "Semi major axis" }));
    expect(document.activeElement?.id).toBe("objects-satellite-create__orbit__semiMajorAxis");
    expect(panel().getByLabelText(/^Semi major axis/)).toHaveValue(-5);
    expect(calls).toHaveLength(0);
  });

  it("creates the object with the @type of every object written in, as the schema fixes it", async () => {
    const { calls } = renderPage("/objects/satellite?tab=create", (call) =>
      answer(
        {
          ...(call.body as object),
          provMetadata: { "@type": "provMetadata", spClientId: "A" },
        },
        201,
      ),
    );
    await screen.findByRole("tabpanel");
    await waitFor(() => expect(document.getElementById("objects-satellite-create__id")).not.toBeNull());
    fireEvent.change(document.getElementById("objects-satellite-create__id") as HTMLElement, { target: { value: "moon" } });
    fireEvent.change(document.getElementById("objects-satellite-create__planet__id") as HTMLElement, { target: { value: "earth" } });
    fireEvent.change(panel().getByLabelText(/^Semi major axis/), {
      target: { value: "384400" },
    });
    fireEvent.click(panel().getByRole("button", { name: "Create satellite" }));

    await waitFor(() => expect(calls).toHaveLength(1));
    expect(calls[0]).toEqual({
      method: "POST",
      path: "/satellites",
      body: {
        "@type": "satellite",
        id: "moon",
        planet: { "@type": "planet", id: "earth" },
        orbit: { "@type": "orbit", semiMajorAxis: 384400 },
      },
    });
    expect(await panel().findByText("The satellite was created.")).toBeInTheDocument();
  });

  it("takes JSON edited by hand into the form, and refuses what is not a JSON object", async () => {
    const { calls } = renderPage("/objects/satellite?tab=create", (call) => answer({ ...(call.body as object) }, 201));
    await screen.findByRole("tabpanel");
    await waitFor(() => expect(document.getElementById("objects-satellite-create__id")).not.toBeNull());
    const json = panel().getByLabelText("The request body");

    fireEvent.change(json, { target: { value: "{ not json" } });
    fireEvent.click(panel().getByRole("button", { name: "Apply to the form" }));
    expect(panel().getByText(/This is not valid JSON/)).toBeInTheDocument();
    fireEvent.change(json, { target: { value: "[1]" } });
    fireEvent.click(panel().getByRole("button", { name: "Apply to the form" }));
    expect(panel().getByText("The request body must be a JSON object.")).toBeInTheDocument();

    fireEvent.change(json, { target: { value: JSON.stringify({ id: "moon", planet: { id: "earth" }, orbitalPeriod: 27 }) } });
    fireEvent.click(panel().getByRole("button", { name: "Apply to the form" }));
    expect(document.getElementById("objects-satellite-create__id")).toHaveValue("moon");
    expect(panel().queryByRole("button", { name: "Apply to the form" })).toBeNull();

    fireEvent.click(panel().getByRole("button", { name: "Create satellite" }));
    await waitFor(() => expect(calls).toHaveLength(1));
    expect(calls[0]?.body).toEqual({ "@type": "satellite", id: "moon", planet: { "@type": "planet", id: "earth" }, orbitalPeriod: 27 });
  });

  it("points out data the schema does not define, and removes it next to Clear form", async () => {
    const { calls } = renderPage("/objects/satellite?tab=create", (call) => answer({ ...(call.body as object) }, 201));
    await screen.findByRole("tabpanel");
    await waitFor(() => expect(document.getElementById("objects-satellite-create__id")).not.toBeNull());
    // As a draft typed under another preset would hold it.
    fireEvent.change(panel().getByLabelText("The request body"), {
      target: { value: JSON.stringify({ id: "moon", planet: { id: "earth", colour: "blue" }, rings: 3 }) },
    });
    fireEvent.click(panel().getByRole("button", { name: "Apply to the form" }));

    const notice = await panel().findByText("The form holds data the schema does not define");
    expect(within(panel().getByRole("list", { name: "Elements the schema does not define" })).getAllByRole("listitem").map((item) => item.textContent)).toEqual([
      "/planet/colour",
      "/rings",
    ]);
    const remove = panel().getByRole("button", { name: "Remove 2 unknown elements" });
    expect(remove.parentElement).toBe(panel().getByRole("button", { name: "Clear form" }).parentElement);

    fireEvent.click(remove);
    expect(notice).not.toBeInTheDocument();
    expect(panel().queryByRole("button", { name: /unknown element/ })).toBeNull();
    fireEvent.click(panel().getByRole("button", { name: "Create satellite" }));
    await waitFor(() => expect(calls).toHaveLength(1));
    expect(calls[0]?.body).toEqual({ "@type": "satellite", id: "moon", planet: { "@type": "planet", id: "earth" } });
  });

  it("reads at once from a link and leads from a referenced object to its own screen", async () => {
    const { calls } = renderPage("/objects/satellite?name=moon&tab=info&run=1", (call) =>
      call.path === "/satellites/moon"
        ? answer({
            "@type": "satellite",
            id: "moon",
            planet: { "@type": "planet", id: "Mars" },
            provMetadata: {
              "@type": "provMetadata",
              spClientId: "A",
              crDate: "2026-01-01T00:00:00Z",
            },
            rings: 0,
          })
        : answer({
            "@type": "planet",
            id: "Mars",
            type: "rocky",
            provMetadata: { "@type": "provMetadata", spClientId: "A" },
            authInfo: {
              "@type": "authInfo",
              method: "authinfo",
              authdata: "Top-Secret",
            },
          }),
    );
    await screen.findByRole("tabpanel");
    const link = await panel().findByRole("link", { name: "Mars" });
    expect(link).toHaveAttribute("href", "/objects/planet?name=Mars&tab=info&run=1");
    expect(panel().getByText("not in the schema")).toBeInTheDocument();

    fireEvent.click(link);
    expect(await screen.findByText("The server returned planet Mars.")).toBeInTheDocument();
    expect(calls.map((call) => call.path)).toEqual(["/satellites/moon", "/planets/Mars"]);
    // The password is hidden until asked for.
    expect(screen.queryByText("Top-Secret")).toBeNull();
  });

  it("says when the client has a screen of its own for the type", async () => {
    renderPage("/objects/message", () => answer(undefined));
    expect(await screen.findByText("This object type has its own screen")).toBeInTheDocument();
  });
});
