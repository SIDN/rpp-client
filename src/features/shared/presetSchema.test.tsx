// @vitest-environment jsdom
import { renderHook, waitFor } from "@testing-library/react";
import type { ReactNode } from "react";
import { describe, expect, it } from "vitest";
import { ConnectionContext, type ConnectionApi } from "@/app/connection-context";
import { DiscoveryContext } from "@/app/discovery-context";
import { Providers } from "@/app/providers";
import { resolvePreset } from "@/application/connection/preset";
import { createSession } from "@/application/connection/session";
import { DEFAULT_PRESET_SETTINGS, type PresetSettings } from "@/config/connectionProfile";
import type { DiscoveryState } from "@/rpp/discovery/capability-types";
import { parseDiscoveryDocument } from "@/rpp/discovery/parseDiscoveryDocument";
import { usePresetSchema } from "./presetSchema";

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
      tlds: ["example"],
      presets: [
        { id: "urn:example:preset:a", version: "1.0", name: "Alpha", defaultPreset: true, extensions: [] },
        { id: "urn:example:preset:b", version: "1.0", name: "Beta", defaultPreset: false, extensions: [] },
      ],
      objects: ["domainName"],
    },
    {
      url: "https://rpp.example.test/.well-known/rpp",
      retrievedAt: "2026-01-01T00:00:00.000Z",
      exchangeId: "x-1",
      correlation: { clientTransactionId: null, serverTransactionId: null, resultCode: null },
    },
  ).snapshot,
};
const snapshot = discovery.status === "ready" ? discovery.snapshot : undefined;

const schemaOf = (title: string) => ({ $schema: "https://json-schema.org/draft/2020-12/schema", title, $defs: {} });

describe("usePresetSchema", () => {
  it("keeps the schema of the previous preset, with that preset, until the newly chosen one has been read", async () => {
    const pending: Record<string, (response: Response) => void> = {};
    const requested: string[] = [];
    const session = createSession(PROFILE, undefined, {
      fetch: (input) => {
        const path = (input as URL).pathname;
        requested.push(path);
        return new Promise<Response>((resolve) => {
          pending[path] = resolve;
        });
      },
    });
    const answer = (path: string, title: string) =>
      pending[path]?.(new Response(JSON.stringify(schemaOf(title)), { status: 200, headers: { "Content-Type": "application/schema+json" } }));

    const connectionWith = (settings: PresetSettings) =>
      ({ session, presetSettings: settings, resolvedPreset: resolvePreset(settings, snapshot) }) as ConnectionApi;
    let connection = connectionWith(DEFAULT_PRESET_SETTINGS);
    const wrapper = ({ children }: { children: ReactNode }) => (
      <Providers>
        <ConnectionContext.Provider value={connection}>
          <DiscoveryContext.Provider value={discovery}>{children}</DiscoveryContext.Provider>
        </ConnectionContext.Provider>
      </Providers>
    );

    const { result, rerender } = renderHook(() => usePresetSchema(), { wrapper });
    await waitFor(() => expect(requested).toEqual(["/rpp/presets/urn:example:preset:a/schema"]));
    answer("/rpp/presets/urn:example:preset:a/schema", "A");
    await waitFor(() => expect(result.current.query.data?.document).toMatchObject({ title: "A" }));

    connection = connectionWith({ ...DEFAULT_PRESET_SETTINGS, selection: { id: "urn:example:preset:b", version: "1.0" } });
    rerender();
    await waitFor(() => expect(requested).toContain("/rpp/presets/urn:example:preset:b/schema"));
    expect(result.current.query.isPending).toBe(false);
    expect(result.current.query.data?.document).toMatchObject({ title: "A" });
    expect(result.current.preset?.id).toBe("urn:example:preset:a");

    answer("/rpp/presets/urn:example:preset:b/schema", "B");
    await waitFor(() => expect(result.current.query.data?.document).toMatchObject({ title: "B" }));
    expect(result.current.preset?.id).toBe("urn:example:preset:b");
    expect(result.current.query.isPlaceholderData).toBe(false);
  });
});
