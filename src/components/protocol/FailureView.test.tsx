// @vitest-environment jsdom
import { render, screen } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { describe, expect, it } from "vitest";
import type { ResponseBody, RppHttpResponse } from "@/rpp/client/response";
import { classifyResponse } from "@/rpp/errors/RppError";
import { FailureView } from "./FailureView";

const response = (body: ResponseBody): RppHttpResponse => ({
  status: 404,
  statusText: "Not Found",
  url: "https://rpp.example.test/domainNames/missing.test",
  redirected: false,
  headers: new Headers(),
  body,
  sentClientTransactionId: "C-1",
  correlation: { clientTransactionId: "C-1", serverTransactionId: "S-1", resultCode: null },
  exchangeId: "x-1",
  durationMs: 1,
});

describe("FailureView", () => {
  it("shows extension types and codes separately from standard RPP errors", () => {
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
      response({ kind: "json", value: body, text: JSON.stringify(body), mediaType: "application/problem+json" }),
    );
    expect(outcome.ok).toBe(false);
    if (outcome.ok) return;

    render(
      <MemoryRouter>
        <FailureView failure={outcome.failure} />
      </MemoryRouter>,
    );

    expect(screen.getByText("RPP error")).toBeInTheDocument();
    expect(screen.getAllByText("Extension error")).toHaveLength(2);
    expect(screen.getByText("urn:nl:sidn:rpp:error")).toBeInTheDocument();
    expect(screen.getByText("https://example.test/problems/registry-policy")).toBeInTheDocument();
    expect(screen.getByText("7010")).toBeInTheDocument();
    expect(screen.getByText("POLICY-7")).toBeInTheDocument();
    expect(screen.getAllByText("02303")).toHaveLength(2);
  });
});
