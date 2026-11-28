import { describe, expect, it } from "vitest";
import nextConfig from "../../../next.config";
import { CARRIERS } from "@/lib/carriers";

/**
 * Production answered with HSTS only (Vercel's). These headers are set by next.config.ts for every
 * route; this pins the exact values so a later edit cannot drop or loosen one silently.
 */
describe("security headers", () => {
  const directivesOf = (policy: string) => new Map(policy.split(";").map((d) => d.trim().split(/\s+/)).map(([name, ...values]) => [name, values]));
  const enforcedPolicy = async () => (await nextConfig.headers!())[0].headers.find((h) => h.key === "Content-Security-Policy")!.value;

  it("applies the fixed set to every route", async () => {
    expect(nextConfig.headers).toBeTypeOf("function");
    const rules = await nextConfig.headers!();
    expect(rules).toHaveLength(1);
    expect(Object.fromEntries(rules[0].headers.map((h) => [h.key, h.value]))).toEqual({
      "X-Frame-Options": "DENY",
      "Content-Security-Policy": expect.stringContaining("frame-ancestors 'none'"),
      "X-Content-Type-Options": "nosniff",
      "Referrer-Policy": "strict-origin-when-cross-origin",
      "Permissions-Policy": "camera=(), microphone=(), geolocation=()",
    });
  });

  it("blocks scripts, connections, frames and images from other sites, outside the dev server too", async () => {
    const directives = directivesOf(await enforcedPolicy());
    expect(Object.fromEntries(directives)).toEqual({
      "frame-ancestors": ["'none'"],
      "default-src": ["'self'"],
      "script-src": ["'self'", "'unsafe-inline'", "https://challenges.cloudflare.com"],
      "style-src": ["'self'", "'unsafe-inline'"],
      "img-src": ["'self'", "data:", "blob:"],
      "font-src": ["'self'"],
      "media-src": ["'self'"],
      "connect-src": ["'self'", "https://challenges.cloudflare.com"],
      "frame-src": ["https://challenges.cloudflare.com"],
      "worker-src": ["'self'", "blob:"],
      "manifest-src": ["'self'"],
      "object-src": ["'none'"],
      "base-uri": ["'none'"],
      "form-action": ["'self'", "https://toi.kuronekoyamato.co.jp", "https://track.seino.co.jp"],
    });
    // The tests run outside the dev server: no eval and no socket allowance, and nothing only watched.
    const [rule] = await nextConfig.headers!();
    expect(rule.headers.map((h) => h.key)).not.toContain("Content-Security-Policy-Report-Only");
  });

  // The tracking button posts a form to Yamato and Seino. A form-action of 'self' alone blocked it: the
  // browser refused the submission and the button did nothing (2026-11-28, reproduced in Chrome).
  it("lets every carrier tracking form be sent, and no other site", async () => {
    const formAction = directivesOf(await enforcedPolicy()).get("form-action")!;
    const posted = Object.values(CARRIERS).map((c) => c.link("123456789012")).filter((l) => l?.kind === "post");
    expect(posted.length).toBe(2);
    for (const link of posted) expect(formAction, link!.url).toContain(new URL(link!.url).origin);
    // A carrier reached by a plain link or by copying does not widen where a form may go.
    expect(formAction.filter((v) => v !== "'self'").sort()).toEqual(posted.map((l) => new URL(l!.url).origin).sort());
  });

  // The login, sign-up and reset pages load Turnstile's script, which opens its own frame.
  it("lets the Turnstile script and its frame load", async () => {
    const { TURNSTILE_SCRIPT_URL } = await import("@/lib/turnstile");
    const directives = directivesOf(await enforcedPolicy());
    const origin = new URL(TURNSTILE_SCRIPT_URL).origin;
    expect(directives.get("script-src")).toContain(origin);
    expect(directives.get("frame-src")).toContain(origin);
  });

  it("matches the root path and nested paths", async () => {
    const [rule] = await nextConfig.headers!();
    // The matcher Next.js builds for custom headers (server/lib/router-utils/filesystem.js).
    // "/:path*" would pass every path here except "/".
    const { getPathMatch } = await import("next/dist/shared/lib/router/utils/path-match");
    const match = getPathMatch(rule.source, { strict: true, removeUnnamedParams: true });
    for (const path of ["/", "/login", "/auth/confirm", "/app/settings", "/app/parcels/x/edit", "/api/inbound"]) {
      expect(match(path), path).not.toBe(false);
    }
  });
});
