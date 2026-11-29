import { createHash, randomBytes, timingSafeEqual } from "node:crypto";
import { z } from "zod";

const identitySchema = z.object({
  id: z.string().trim().min(1).max(128),
  username: z.string().trim().min(1).max(64),
  display_name: z.string().trim().max(80).nullable().optional(),
  avatar_url: z.string().url().max(2048).nullable().optional(),
});

export type YapperIdentity = {
  id: string;
  username: string;
  displayName: string | null;
  avatarUrl: string | null;
};

export function parseYapperIdentity(value: unknown): YapperIdentity | null {
  const parsed = identitySchema.safeParse(value);
  if (!parsed.success) return null;
  let avatarUrl: string | null = null;
  if (parsed.data.avatar_url) {
    try {
      const candidate = new URL(parsed.data.avatar_url);
      if (candidate.protocol !== "https:") return null;
      avatarUrl = candidate.href;
    } catch {
      return null;
    }
  }
  return {
    id: parsed.data.id,
    username: parsed.data.username,
    displayName: parsed.data.display_name ?? null,
    avatarUrl,
  };
}

export function createYapperPkce() {
  const verifier = randomBytes(32).toString("base64url");
  const challenge = createHash("sha256").update(verifier).digest("base64url");
  return { verifier, challenge };
}

export function createYapperState() {
  return randomBytes(32).toString("base64url");
}

export function statesMatch(expected: string, received: string) {
  const left = Buffer.from(expected);
  const right = Buffer.from(received);
  return left.length === right.length && timingSafeEqual(left, right);
}

export function yapperIdentityHash(yapperUserId: string) {
  return createHash("sha256").update(yapperUserId).digest("hex");
}

export function yapperInternalEmail(yapperUserId: string) {
  return "yapper-" + yapperIdentityHash(yapperUserId) + "@accounts.snoozer.invalid";
}

export function yapperAuthorizationUrl(input: {
  clientId: string;
  redirectUri: string;
  state: string;
  challenge: string;
}) {
  const url = new URL("https://www.yapin.gg/oauth/authorize");
  url.searchParams.set("client_id", input.clientId);
  url.searchParams.set("redirect_uri", input.redirectUri);
  url.searchParams.set("response_type", "code");
  url.searchParams.set("scope", "identify");
  url.searchParams.set("state", input.state);
  url.searchParams.set("code_challenge", input.challenge);
  url.searchParams.set("code_challenge_method", "S256");
  return url;
}
