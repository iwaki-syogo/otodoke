import { readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import nextConfig from "../../../next.config";

/**
 * Cloudflare Turnstile on the login screens. The widget keeps the token in a plain object (a
 * TokenField, never a form field), each press sends it to its Action as `captchaToken`
 * (captcha-enforced-forms.test.ts), and the Actions hand it to Supabase (login-actions.test.ts
 * checks that, with a missing, empty or too long token). Supabase checks it once CAPTCHA
 * protection is on.
 *
 * Where the widget sits in the new login and sign-up forms is the screens' part (their tests).
 */

describe("the widget", () => {
  it("is a client component that renders explicitly with the Otodoke sitekey and resets after each send", () => {
    // How it behaves over time is in login-turnstile-widget.test.ts and captcha-enforced-forms.test.ts.
    const source = readFileSync(path.resolve(__dirname, "../../app/login/turnstile-widget.tsx"), "utf8");
    expect(source.startsWith('"use client";')).toBe(true);
    expect(source).toContain("turnstile.render(");
    expect(source).toContain('"response-field": false');
    expect(source).toContain('"error-callback"');
    expect(source).toContain("turnstile.reset(");
    expect(source).toContain("turnstile.remove(");
  });

  it("uses the public sitekey and Cloudflare's exact script URL", async () => {
    const t = await import("@/lib/turnstile");
    expect(t.TURNSTILE_SITEKEY).toBe("0x4AAAAAAF1bMWXBw0RF-dvv");
    expect(t.TURNSTILE_SCRIPT_URL).toBe("https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit");
    expect(t.TURNSTILE_RESPONSE_FIELD).toBe("cf-turnstile-response");
  });
});

describe("the security headers let Turnstile load", () => {
  it("allows https://challenges.cloudflare.com wherever scripts, frames or connections are restricted", async () => {
    const [rule] = await nextConfig.headers!();
    for (const key of ["Content-Security-Policy", "Content-Security-Policy-Report-Only"]) {
      const csp = rule.headers.find((h) => h.key === key)?.value;
      if (csp === undefined) continue;
      const directive = (name: string) => csp.split(";").map((d) => d.trim()).find((d) => d.startsWith(`${name} `));
      // A policy that names one of these must allow Cloudflare in it, or the login widget stops loading.
      for (const name of ["script-src", "frame-src", "child-src", "connect-src"]) {
        const value = directive(name);
        if (value) expect(value, `${key} ${name}`).toContain("https://challenges.cloudflare.com");
      }
      // With a default-src, a script-src or frame-src left out falls back to it, which does not name Cloudflare.
      if (directive("default-src")) for (const name of ["script-src", "frame-src"]) expect(directive(name), `${key} ${name}`).toBeDefined();
    }
    const enforced = rule.headers.find((h) => h.key === "Content-Security-Policy")!.value;
    // frame-ancestors only stops others from framing this app; it does not stop this app from framing Cloudflare.
    expect(enforced).toContain("frame-ancestors 'none'");
  });
});
