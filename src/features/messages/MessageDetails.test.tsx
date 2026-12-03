// @vitest-environment jsdom
import { render, screen, within } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { describe, expect, it } from "vitest";
import rri from "@/test/fixtures/rri-0.4-preset-schema.json";
import { ConnectionContext, type ConnectionApi } from "@/app/connection-context";
import { DiscoveryContext } from "@/app/discovery-context";
import { Providers } from "@/app/providers";
import { resolvePreset } from "@/application/connection/preset";
import { createSession } from "@/application/connection/session";
import { DEFAULT_PRESET_SETTINGS } from "@/config/connectionProfile";
import type { DiscoveryState } from "@/rpp/discovery/capability-types";
import { parseDiscoveryDocument } from "@/rpp/discovery/parseDiscoveryDocument";
import type { Message } from "@/rpp/core/types/objects";
import { MessageDetails } from "./MessageDetails";

const PROFILE = {
  baseUrl: "https://rpp.example.test/rpp",
  allowInsecureHttp: false,
  auth: { type: "none" },
  preset: DEFAULT_PRESET_SETTINGS,
  updateMode: "partial",
} as const;

const discovery: DiscoveryState = {
  status: "ready",
  snapshot: parseDiscoveryDocument(
    {
      "@type": "discovery",
      versions: [{ version: "1.0", baseUrl: PROFILE.baseUrl }],
      environment: { name: "test", status: "stable" },
      tlds: ["de"],
      presets: [{ id: "de.denic.rpp.preset.rri", version: "1.0", defaultPreset: true, extensions: [] }],
      objects: ["domainName", "contact", "message"],
      datetime: "2026-01-01T00:00:00Z",
    },
    {
      url: "https://rpp.example.test/.well-known/rpp",
      retrievedAt: "2026-01-01T00:00:00.000Z",
      exchangeId: "x-1",
      correlation: { clientTransactionId: null, serverTransactionId: null, resultCode: null },
    },
  ).snapshot,
};

// A message of the verification extension, as the RRI proxy sends it.
const MESSAGE = {
  "@type": "message",
  id: "01a23ab1-cac3-7915-9eba-815add908179",
  status: "queued",
  creationDate: "2026-12-03T06:57:40.000000Z",
  data: {
    "@type": "domainStatusMessage",
    objectType: "domainName",
    objectId: "foobarbaz.de",
    deletionDeadline: "2026-12-24T06:57:40.000000Z",
    holdDeadline: "2026-12-17T06:57:40.000000Z",
    holders: [{ "@type": "objectReference", objectId: "DENIC-54321", objectType: "contact" }],
    notices: [
      { "@type": "registryNotice", arguments: ["Date: 2026-12-17T07:57:40+01:00"], code: "16350000040", text: "Verification information must be provided" },
    ],
  },
} as unknown as Message;

function renderDetails(schema: unknown) {
  const session = createSession(PROFILE, undefined, {
    fetch: async () =>
      schema === undefined
        ? new Response(null, { status: 404, headers: { "RPP-Code": "02001" } })
        : new Response(JSON.stringify(schema), { status: 200, headers: { "Content-Type": "application/schema+json", "RPP-Code": "01000" } }),
  });
  const snapshot = discovery.status === "ready" ? discovery.snapshot : undefined;
  render(
    <Providers>
      <MemoryRouter>
        <ConnectionContext.Provider value={{ session, resolvedPreset: resolvePreset(DEFAULT_PRESET_SETTINGS, snapshot) } as ConnectionApi}>
          <DiscoveryContext.Provider value={discovery}>
            <MessageDetails message={MESSAGE} pending={false} onAcknowledge={() => undefined} />
          </DiscoveryContext.Provider>
        </ConnectionContext.Provider>
      </MemoryRouter>
    </Providers>,
  );
}

describe("a message of a type the client has no view for", () => {
  it("is shown as the server's schema describes it", async () => {
    renderDetails(rri);
    expect(await screen.findByText("This client has no view of its own for this message type")).toBeInTheDocument();
    expect(screen.getByText("This client has no view of its own for this message type").parentElement).toHaveTextContent("ext.verification.domainStatusMessage.read");
    const row = (member: string) => screen.getByText(member, { selector: "dt code" }).closest("div") as HTMLElement;
    expect(row("deletionDeadline")).toHaveTextContent("Deletion deadline");
    expect(row("deletionDeadline").querySelector("time")).toHaveAttribute("dateTime", "2026-12-24T06:57:40.000000Z");
    // The extension's members are marked with the definition they come from, like on the generated forms.
    expect(row("holders")).toHaveTextContent("ext.verification.domainStatusMessage.read");
    expect(screen.queryByText("Other members")).toBeNull();
    expect(screen.getByTitle("Defined by an extension, in the schema definition ext.verification.domainStatusMessage.read")).toBeInTheDocument();
    const holders = within(row("holders"));
    expect(holders.getByText("Object id")).toBeInTheDocument();
    expect(holders.getByText("DENIC-54321")).toBeInTheDocument();
    expect(screen.getByText("Verification information must be provided")).toBeInTheDocument();
  });

  it("is shown as received without a schema", async () => {
    renderDetails(undefined);
    expect(await screen.findByText("This client does not know this message type")).toBeInTheDocument();
    expect(screen.getByText("holders", { selector: "dt code" })).toBeInTheDocument();
    expect(screen.getAllByText(/DENIC-54321/).length).toBeGreaterThan(0);
  });
});
