import { describe, expect, it } from "vitest";
import {
  createYapperPkce,
  createYapperState,
  parseYapperIdentity,
  statesMatch,
  yapperAuthorizationUrl,
  yapperIdentityHash,
  yapperInternalEmail,
} from "./yapper-oauth-core";

describe("Yapper OAuth helpers", () => {
  it("builds an authorization request with identity-only scope and PKCE", () => {
    const url = yapperAuthorizationUrl({
      clientId: "test-client",
      redirectUri: "https://snoozer.uk/auth/yapper/callback",
      state: "random-state",
      challenge: "pkce-challenge",
    });
    expect(url.origin + url.pathname).toBe("https://www.yapin.gg/oauth/authorize");
    expect(url.searchParams.get("scope")).toBe("identify");
    expect(url.searchParams.get("response_type")).toBe("code");
    expect(url.searchParams.get("state")).toBe("random-state");
    expect(url.searchParams.get("code_challenge")).toBe("pkce-challenge");
    expect(url.searchParams.get("code_challenge_method")).toBe("S256");
  });

  it("creates independent PKCE values and checks the verifier challenge", async () => {
    const first = createYapperPkce();
    const second = createYapperPkce();
    expect(first.verifier).not.toBe(second.verifier);
    expect(first.challenge).not.toBe(first.verifier);
    const { createHash } = await import("node:crypto");
    expect(first.challenge).toBe(createHash("sha256").update(first.verifier).digest("base64url"));
  });

  it("creates unpredictable states and compares them without accepting mismatches", () => {
    const first = createYapperState();
    const second = createYapperState();
    expect(first).not.toBe(second);
    expect(statesMatch(first, first)).toBe(true);
    expect(statesMatch(first, second)).toBe(false);
  });

  it("normalises Yapper identity data and rejects non-HTTPS avatars", () => {
    expect(parseYapperIdentity({
      id: "yapper-user-123",
      username: "creator",
      display_name: "Creator",
      avatar_url: "https://cdn.yapin.gg/avatar.webp",
    })).toEqual({
      id: "yapper-user-123",
      username: "creator",
      displayName: "Creator",
      avatarUrl: "https://cdn.yapin.gg/avatar.webp",
    });
    expect(parseYapperIdentity({ id: "1", username: "creator", avatar_url: "http://example.com/a.png" })).toBeNull();
    expect(parseYapperIdentity({ id: "", username: "creator" })).toBeNull();
  });

  it("derives opaque, non-deliverable addresses without embedding the Yapper ID", () => {
    const email = yapperInternalEmail("external-id-123");
    expect(email).toMatch(/^yapper-[a-f0-9]{64}@accounts\.snoozer\.invalid$/);
    expect(email).not.toContain("external-id-123");
    expect(yapperInternalEmail("external-id-123")).toBe(email);
    expect(yapperIdentityHash("external-id-123")).toHaveLength(64);
  });
});
