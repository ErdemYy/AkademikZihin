import { describe, expect, it } from "vitest";

import { buildSecurityHeaders } from "./headers";

describe("security headers", () => {
  it("production CSP excludes unsafe script directives and enables HSTS", () => {
    const headers = buildSecurityHeaders("production");
    const csp = headers.find((header) => header.key === "Content-Security-Policy")?.value ?? "";
    expect(csp).toContain("frame-ancestors 'none'");
    expect(csp).toContain("object-src 'none'");
    expect(csp).not.toContain("'unsafe-eval'");
    expect(csp).not.toMatch(/script-src[^;]*'unsafe-inline'/);
    expect(headers.some((header) => header.key === "Strict-Transport-Security")).toBe(true);
  });

  it("development CSP supports Next.js tooling without weakening production", () => {
    const csp =
      buildSecurityHeaders("development").find((header) => header.key === "Content-Security-Policy")
        ?.value ?? "";
    expect(csp).toContain("'unsafe-eval'");
  });
});
