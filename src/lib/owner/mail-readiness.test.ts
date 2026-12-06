import { afterEach, describe, expect, it, vi } from "vitest";
vi.mock("server-only", () => ({}));
import { mailReadiness, transactionalMailReady } from "./mail-readiness";

afterEach(() => vi.unstubAllEnvs());

describe("Resend transactional mail readiness", () => {
  it("fails closed when the Resend API key is missing", () => {
    vi.stubEnv("RESEND_API_KEY", "");
    vi.stubEnv("OWNER_EMAIL_DISPATCH_TOKEN", "a".repeat(48));
    expect(mailReadiness()).toMatchObject({
      apiConfigured: false,
      credentialsConfigured: false,
      outboundEnabled: false,
      transport: "none",
      dispatchTokenConfigured: true,
    });
    expect(transactionalMailReady()).toBe(false);
  });

  it("enables transactional delivery with a configured Resend API key", () => {
    vi.stubEnv("RESEND_API_KEY", "re_test_key_for_unit_tests_only_123");
    vi.stubEnv("OWNER_EMAIL_DISPATCH_TOKEN", "a".repeat(48));
    expect(mailReadiness()).toMatchObject({
      apiConfigured: true,
      credentialsConfigured: true,
      outboundEnabled: true,
      transport: "resend",
      dispatchTokenConfigured: true,
    });
    expect(transactionalMailReady()).toBe(true);
  });

  it("does not enable the dispatcher without its independent bearer token", () => {
    vi.stubEnv("RESEND_API_KEY", "re_test_key_for_unit_tests_only_123");
    vi.stubEnv("OWNER_EMAIL_DISPATCH_TOKEN", "");
    expect(mailReadiness().transport).toBe("resend");
    expect(mailReadiness().dispatchTokenConfigured).toBe(false);
  });
});
