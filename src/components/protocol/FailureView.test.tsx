// @vitest-environment jsdom
import { render, screen } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { describe, expect, it } from "vitest";
import type { ResponseBody, RppHttpResponse } from "@/rpp/client/response";
import { classifyResponse } from "@/rpp/errors/RppError";
import { FailureView } from "./FailureView";

const response = (body: ResponseBody, resultCode: string | null = null): RppHttpResponse => ({
  status: 404,
  statusText: "Not Found",
  url: "https://rpp.example.test/domainNames/missing.test",
  redirected: false,
  headers: new Headers(),
  body,
  sentClientTransactionId: "C-1",
  correlation: { clientTransactionId: "C-1", serverTransactionId: "S-1", resultCode },
  exchangeId: "x-1",
  durationMs: 1,
});

describe("FailureView", () => {
  it.each([null, "02303"] as const)("shows all error codes with or without the RPP-Code header (%s)", (headerCode) => {
    const body = {
      type: "urn:ietf:params:rpp:error",
      title: "Object does not exist",
      errors: [
        { type: "urn:ietf:params:rpp:error", result: "02303", reason: "Object does not exist" },
        { type: "urn:nl:sidn:rpp:error", result: 7010, reason: "Contact ID does not exist" },
        { type: "https://example.test/problems/registry-policy", result: "POLICY-7", reason: "Registry policy refused the request" },
      ],
    };
    const outcome = classifyResponse(
      response({ kind: "json", value: body, text: JSON.stringify(body), mediaType: "application/problem+json" }, headerCode),
    );
    expect(outcome.ok).toBe(false);
    if (outcome.ok) return;

    render(
      <MemoryRouter>
        <FailureView failure={outcome.failure} />
      </MemoryRouter>,
    );

    expect(screen.getAllByText("RPP error")).toHaveLength(2);
    expect(screen.getAllByText("Extension error")).toHaveLength(4);
    expect(screen.getAllByText("urn:nl:sidn:rpp:error")).toHaveLength(2);
    expect(screen.getAllByText("https://example.test/problems/registry-policy")).toHaveLength(2);
    expect(screen.getAllByText("7010")).toHaveLength(2);
    expect(screen.getAllByText("POLICY-7")).toHaveLength(2);
    expect(screen.getAllByText("02303")).toHaveLength(2);
  });
});
