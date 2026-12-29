import { describe, expect, it } from "vitest";

import { contentSecurityPolicy, createNonce, publicPagePolicy } from "./csp";

describe("contentSecurityPolicy (E11-5)", () => {
  it("allows scripts only with the nonce, and nothing from other hosts", () => {
    const policy = contentSecurityPolicy("abc");
    expect(policy).toContain("script-src 'self' 'nonce-abc' 'strict-dynamic'");
    expect(policy).toContain("default-src 'self'");
    expect(policy).toContain("frame-ancestors 'none'");
    expect(policy).toContain("object-src 'none'");
    expect(policy).not.toContain("unsafe-eval");
    expect(policy).not.toContain("upgrade-insecure-requests");
  });

  it("allows eval in development, and upgrades requests over HTTPS", () => {
    expect(contentSecurityPolicy("abc", { dev: true })).toContain("'strict-dynamic' 'unsafe-eval'");
    expect(contentSecurityPolicy("abc", { https: true })).toMatch(/; upgrade-insecure-requests$/);
  });
});

describe("publicPagePolicy (1.17)", () => {
  const directives = (policy: string) => Object.fromEntries(policy.split("; ").map((directive) => [directive.split(" ")[0], directive.split(" ").slice(1)]));

  it("lets nothing on the page load from, or be sent to, another site, whatever the user's CSS says", () => {
    const policy = directives(publicPagePolicy("abc"));
    expect(policy["default-src"]).toEqual(["'none'"]);
    expect(policy["form-action"]).toEqual(["'none'"]);
    expect(policy["base-uri"]).toEqual(["'none'"]);
    // Everything CSS can load is one of these, or falls back to default-src.
    expect(policy["img-src"]).toEqual(["'self'", "data:"]);
    expect(policy["font-src"]).toEqual(["'self'"]);
    expect(policy["style-src"]).toEqual(["'self'", "'unsafe-inline'"]);
    expect(policy["connect-src"]).toEqual(["'self'"]);
    // And its scripts are Dossier's own.
    expect(policy["script-src"]).toEqual(["'self'", "'nonce-abc'", "'strict-dynamic'"]);
  });

  it("is only framed by Dossier itself, and only as a preview", () => {
    expect(directives(publicPagePolicy("abc"))["frame-ancestors"]).toEqual(["'none'"]);
    expect(directives(publicPagePolicy("abc", { framedByUs: true }))["frame-ancestors"]).toEqual(["'self'"]);
  });
});

describe("createNonce", () => {
  it("is fresh every time", () => {
    const nonces = new Set(Array.from({ length: 50 }, createNonce));
    expect(nonces.size).toBe(50);
    expect([...nonces][0]).toMatch(/^[A-Za-z0-9+/]{22}==$/);
  });
});
