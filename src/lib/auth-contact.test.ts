import { describe, expect, it } from "vitest";
import { accountContactEmail, isYapperOnlyAccount } from "./auth-contact";

describe("Yapper-only contact handling", () => {
  it("does not expose the internal non-deliverable address as contact email", () => {
    const user = {
      email: "yapper-" + "a".repeat(64) + "@accounts.snoozer.invalid",
      app_metadata: { snoozer_yapper_only: true },
    };
    expect(isYapperOnlyAccount(user)).toBe(true);
    expect(accountContactEmail(user)).toBeNull();
  });

  it("preserves real email addresses for existing accounts linked to Yapper", () => {
    const user = {
      email: "creator@example.com",
      app_metadata: { provider: "email", providers: ["email"] },
    };
    expect(isYapperOnlyAccount(user)).toBe(false);
    expect(accountContactEmail(user)).toBe("creator@example.com");
  });

  it("does not treat a user-controlled metadata flag as authoritative unless it is in app_metadata", () => {
    const user = {
      email: "creator@example.com",
      user_metadata: { snoozer_yapper_only: true },
      app_metadata: { provider: "email" },
    } as unknown as Parameters<typeof accountContactEmail>[0];
    expect(accountContactEmail(user)).toBe("creator@example.com");
  });
});
