import "server-only";

import { cookies } from "next/headers";
import { z } from "zod";
import { siteUrl } from "@/lib/env";
import { safeNextPath } from "@/lib/account-security";
import { validAccountSlot } from "@/lib/account-sessions";
import {
  createYapperPkce,
  createYapperState,
  parseYapperIdentity,
  yapperAuthorizationUrl,
  type YapperIdentity,
} from "@/lib/yapper-oauth-core";

const COOKIE_NAME = "snoozer_yapper_oauth_transaction";
const MAX_AGE_SECONDS = 10 * 60;
const transactionSchema = z.object({
  state: z.string().min(32).max(128),
  verifier: z.string().min(32).max(128),
  intent: z.enum(["login", "link"]),
  slot: z.string().refine(validAccountSlot),
  createdAt: z.number().int().positive(),
  next: z.string().max(300),
  userId: z.string().uuid().optional(),
});

export type YapperOAuthTransaction = z.infer<typeof transactionSchema>;

export class YapperOAuthError extends Error {
  readonly code: "unavailable" | "rate_limited" | "invalid_response";
  constructor(code: YapperOAuthError["code"]) {
    super(code);
    this.name = "YapperOAuthError";
    this.code = code;
  }
}

export function yapperOAuthConfigured() {
  return Boolean(process.env.YAPPER_OAUTH_CLIENT_ID?.trim()
    && process.env.YAPPER_OAUTH_CLIENT_SECRET?.trim());
}

export function yapperOAuthConfig() {
  const clientId = process.env.YAPPER_OAUTH_CLIENT_ID?.trim();
  const clientSecret = process.env.YAPPER_OAUTH_CLIENT_SECRET?.trim();
  if (!clientId || !clientSecret) throw new YapperOAuthError("unavailable");

  const applicationUrl = siteUrl();
  const redirectUri = process.env.YAPPER_OAUTH_REDIRECT_URI?.trim()
    ? new URL(process.env.YAPPER_OAUTH_REDIRECT_URI.trim())
    : new URL("/auth/yapper/callback", applicationUrl);
  const local = ["localhost", "127.0.0.1"].includes(redirectUri.hostname);
  if ((redirectUri.protocol !== "https:" && !(local && redirectUri.protocol === "http:"))
    || redirectUri.origin !== applicationUrl.origin
    || redirectUri.pathname !== "/auth/yapper/callback"
    || redirectUri.search || redirectUri.hash) {
    throw new YapperOAuthError("unavailable");
  }
  return { clientId, clientSecret, redirectUri: redirectUri.href };
}

export function createYapperTransaction(input: {
  intent: "login" | "link";
  slot: string;
  next?: string;
  userId?: string;
}): YapperOAuthTransaction {
  const pkce = createYapperPkce();
  return {
    state: createYapperState(),
    verifier: pkce.verifier,
    intent: input.intent,
    slot: input.slot,
    createdAt: Date.now(),
    next: safeNextPath(input.next),
    ...(input.userId ? { userId: input.userId } : {}),
  };
}

export function saveYapperTransaction(jar: Awaited<ReturnType<typeof cookies>>, transaction: YapperOAuthTransaction) {
  jar.set(COOKIE_NAME, JSON.stringify(transaction), {
    httpOnly: true,
    sameSite: "lax",
    secure: siteUrl().protocol === "https:",
    path: "/",
    maxAge: MAX_AGE_SECONDS,
  });
}

export function readYapperTransaction(jar: Awaited<ReturnType<typeof cookies>>) {
  const raw = jar.get(COOKIE_NAME)?.value;
  if (!raw || raw.length > 2048) return null;
  try {
    const parsed = transactionSchema.safeParse(JSON.parse(raw));
    if (!parsed.success) return null;
    if (Date.now() - parsed.data.createdAt > MAX_AGE_SECONDS * 1000
      || parsed.data.createdAt > Date.now() + 30_000) return null;
    return parsed.data;
  } catch {
    return null;
  }
}

export function clearYapperTransaction(jar: Awaited<ReturnType<typeof cookies>>) {
  jar.delete(COOKIE_NAME);
}

export function yapperAuthorization(transaction: YapperOAuthTransaction) {
  const config = yapperOAuthConfig();
  const pkce = createYapperPkceFromVerifier(transaction.verifier);
  return yapperAuthorizationUrl({
    clientId: config.clientId,
    redirectUri: config.redirectUri,
    state: transaction.state,
    challenge: pkce,
  }).href;
}

function createYapperPkceFromVerifier(verifier: string) {
  return createYapperPkceChallenge(verifier);
}

function createYapperPkceChallenge(verifier: string) {
  // The challenge is always SHA-256 over the original, cookie-held verifier.
  return import("node:crypto").then(({ createHash }) =>
    createHash("sha256").update(verifier).digest("base64url"));
}

export async function fetchYapperIdentity(code: string, verifier: string): Promise<YapperIdentity> {
  const config = yapperOAuthConfig();
  const body = new URLSearchParams({
    grant_type: "authorization_code",
    code,
    redirect_uri: config.redirectUri,
    client_id: config.clientId,
    client_secret: config.clientSecret,
    code_verifier: verifier,
  });

  let tokenResponse: Response;
  try {
    tokenResponse = await fetch("https://www.yapin.gg/api/oauth/token", {
      method: "POST",
      headers: { "Content-Type": "application/x-www-form-urlencoded", Accept: "application/json" },
      body,
      cache: "no-store",
      redirect: "error",
      signal: AbortSignal.timeout(8000),
    });
  } catch {
    throw new YapperOAuthError("unavailable");
  }
  if (tokenResponse.status === 429) throw new YapperOAuthError("rate_limited");
  if (!tokenResponse.ok) throw new YapperOAuthError("unavailable");

  let tokenPayload: unknown;
  try { tokenPayload = await tokenResponse.json(); } catch { throw new YapperOAuthError("invalid_response"); }
  const token = z.object({
    access_token: z.string().startsWith("yo_").min(8).max(4096),
    token_type: z.string().optional(),
  }).safeParse(tokenPayload);
  if (!token.success) throw new YapperOAuthError("invalid_response");

  let identityResponse: Response;
  try {
    identityResponse = await fetch("https://www.yapin.gg/api/oauth/me", {
      method: "GET",
      headers: { Authorization: "Bearer " + token.data.access_token, Accept: "application/json" },
      cache: "no-store",
      redirect: "error",
      signal: AbortSignal.timeout(8000),
    });
  } catch {
    throw new YapperOAuthError("unavailable");
  }
  if (identityResponse.status === 429) throw new YapperOAuthError("rate_limited");
  if (!identityResponse.ok) throw new YapperOAuthError("unavailable");
  let identityPayload: unknown;
  try { identityPayload = await identityResponse.json(); } catch { throw new YapperOAuthError("invalid_response"); }

  const identity = parseYapperIdentity(identityPayload);
  if (!identity) throw new YapperOAuthError("invalid_response");
  // The bearer token is deliberately not returned, retained or written to logs.
  return identity;
}
