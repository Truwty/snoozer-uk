import { NextResponse } from "next/server";
import { cookies } from "next/headers";
import { randomBytes } from "node:crypto";
import { siteUrl } from "@/lib/env";
import { safeNextPath } from "@/lib/account-security";
import { authAdminClient, sessionClientForSlot } from "@/lib/supabase";
import { clearPending, pendingSlot, saveAccount, storedAccounts, chooseAccount } from "@/lib/account-session-server";
import {
  clearYapperTransaction,
  fetchYapperIdentity,
  readYapperTransaction,
  yapperOAuthConfig,
  YapperOAuthError,
} from "@/lib/yapper-oauth";
import { statesMatch, yapperIdentityHash, yapperInternalEmail } from "@/lib/yapper-oauth-core";

type MappingRow = { user_id: string; username: string; display_name: string | null; avatar_url: string | null };

function destination(path: string) {
  return NextResponse.redirect(new URL(path, siteUrl()), 303);
}

function mappingRow(value: unknown): MappingRow | null {
  const row = Array.isArray(value) ? value[0] : value;
  if (!row || typeof row !== "object") return null;
  const candidate = row as Record<string, unknown>;
  if (typeof candidate.user_id !== "string" || typeof candidate.username !== "string") return null;
  return {
    user_id: candidate.user_id,
    username: candidate.username,
    display_name: typeof candidate.display_name === "string" ? candidate.display_name : null,
    avatar_url: typeof candidate.avatar_url === "string" ? candidate.avatar_url : null,
  };
}

async function getYapperMapping(admin: ReturnType<typeof authAdminClient>, yapperUserId: string) {
  const { data, error } = await admin.rpc("yapper_auth_get_user", { p_yapper_user_id: yapperUserId });
  if (error) throw new Error("Could not resolve Yapper identity.");
  return mappingRow(data);
}

async function resolveYapperUser(admin: ReturnType<typeof authAdminClient>, identity: {
  id: string; username: string; displayName: string | null; avatarUrl: string | null;
}) {
  let mapping = await getYapperMapping(admin, identity.id);
  let userId = mapping?.user_id ?? null;

  if (!userId) {
    const email = yapperInternalEmail(identity.id);
    const identityHash = yapperIdentityHash(identity.id);
    const existing = await admin.rpc("yapper_auth_get_internal_user", {
      p_email: email,
      p_identity_hash: identityHash,
    });
    if (existing.error) throw new Error("Could not resolve internal Yapper account.");
    userId = typeof existing.data === "string" ? existing.data : null;

    if (!userId) {
      const password = randomBytes(48).toString("base64url") + "A1!";
      const created = await admin.auth.admin.createUser({
        email,
        password,
        email_confirm: true,
        app_metadata: {
          snoozer_yapper_only: true,
          snoozer_yapper_id_hash: identityHash,
        },
      });
      if (created.error || !created.data.user?.id) {
        // A concurrent callback can win creation of the deterministic alias.
        // Resolve only an alias whose protected app metadata matches this ID.
        const concurrent = await admin.rpc("yapper_auth_get_internal_user", {
          p_email: email,
          p_identity_hash: identityHash,
        });
        if (concurrent.error || typeof concurrent.data !== "string") {
          throw new Error("Could not create the Snoozer account.");
        }
        userId = concurrent.data;
      } else {
        userId = created.data.user.id;
      }
    }
  }

  const linked = await admin.rpc("yapper_auth_link_user", {
    p_yapper_user_id: identity.id,
    p_user_id: userId,
    p_username: identity.username,
    p_display_name: identity.displayName,
    p_avatar_url: identity.avatarUrl,
  });
  if (linked.error || linked.data !== userId) {
    // A simultaneous sign-in may have linked the same Yapper ID first.
    mapping = await getYapperMapping(admin, identity.id);
    if (!mapping?.user_id) throw new Error("Could not link Yapper identity.");
    userId = mapping.user_id;
  }

  const account = await admin.auth.admin.getUserById(userId);
  if (account.error || !account.data.user?.email || !account.data.user.email_confirmed_at) {
    throw new Error("The linked Snoozer account is unavailable.");
  }
  return account.data.user;
}

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  const url = new URL(request.url);
  const jar = await cookies();
  const transaction = readYapperTransaction(jar);
  const callbackError = url.searchParams.get("error");
  const code = url.searchParams.get("code");
  const receivedState = url.searchParams.get("state");

  const fail = (status: "failed" | "unavailable" | "cancelled" | "rate-limited" = "failed") => {
    const intent = transaction?.intent ?? "login";
    clearYapperTransaction(jar);
    clearPending(jar);
    return destination(intent === "link" ? "/studio/account?yapper=" + status : "/sign-in?yapper=" + status);
  };

  if (!transaction || !receivedState || !statesMatch(transaction.state, receivedState)
    || pendingSlot(jar) !== transaction.slot) return fail();

  if (callbackError === "access_denied") return fail("cancelled");
  if (callbackError || !code || code.length > 2048) return fail();

  try {
    // Read config before making provider requests so a bad callback origin
    // fails closed rather than exchanging a code against a different URI.
    yapperOAuthConfig();
    const identity = await fetchYapperIdentity(code, transaction.verifier);
    const admin = authAdminClient();

    if (transaction.intent === "link") {
      const client = await sessionClientForSlot(transaction.slot);
      const { data, error } = await client.auth.getUser();
      if (error || !data.user?.email_confirmed_at || data.user.id !== transaction.userId) {
        return fail();
      }
      const assurance = await client.auth.mfa.getAuthenticatorAssuranceLevel();
      if (assurance.error || (assurance.data?.nextLevel === "aal2" && assurance.data.currentLevel !== "aal2")) {
        return fail();
      }
      const linked = await admin.rpc("yapper_auth_link_user", {
        p_yapper_user_id: identity.id,
        p_user_id: data.user.id,
        p_username: identity.username,
        p_display_name: identity.displayName,
        p_avatar_url: identity.avatarUrl,
      });
      if (linked.error || linked.data !== data.user.id) return fail();
      try { await client.rpc("record_my_achievement_activity"); }
      catch { /* Achievement telemetry must never block account linking. */ }
      clearYapperTransaction(jar);
      clearPending(jar);
      return destination("/studio/account?yapper=linked");
    }

    const user = await resolveYapperUser(admin, identity);
    const generated = await admin.auth.admin.generateLink({
      type: "magiclink",
      email: user.email!,
      options: { redirectTo: new URL("/auth/yapper/callback", siteUrl()).href },
    });
    const tokenHash = generated.data?.properties?.hashed_token;
    if (generated.error || typeof tokenHash !== "string" || tokenHash.length < 16) {
      return fail("unavailable");
    }

    const client = await sessionClientForSlot(transaction.slot);
    const verified = await client.auth.verifyOtp({ token_hash: tokenHash, type: "magiclink" });
    if (verified.error || !verified.data.user?.email_confirmed_at || verified.data.user.id !== user.id) {
      return fail("unavailable");
    }

    const duplicate = storedAccounts(jar).find((entry) => entry.userId === user.id && entry.slot !== transaction.slot);
    let activeClient = client;
    if (duplicate) {
      await client.auth.signOut({ scope: "local" });
      chooseAccount(jar, duplicate.slot);
      activeClient = await sessionClientForSlot(duplicate.slot);
    } else {
      const displayLabel = identity.displayName || identity.username || "Yapper account";
      const label = ("Yapper · " + displayLabel).slice(0, 40);
      const internalOnly = user.app_metadata?.snoozer_yapper_only === true;
      saveAccount(jar, transaction.slot, user.id, internalOnly ? undefined : user.email, label);
    }

    clearYapperTransaction(jar);
    clearPending(jar);
    const assurance = await activeClient.auth.mfa.getAuthenticatorAssuranceLevel();
    const needsMfa = assurance.data?.nextLevel === "aal2" && assurance.data.currentLevel !== "aal2";
    if (!needsMfa) {
      try { await activeClient.rpc("record_my_achievement_activity"); }
      catch { /* Achievement telemetry must never block sign-in. */ }
    }
    const safeNext = safeNextPath(transaction.next);
    const next = needsMfa ? "/auth/mfa?next=" + encodeURIComponent(safeNext) : safeNext;
    return destination(next);
  } catch (error) {
    if (error instanceof YapperOAuthError) {
      if (error.code === "rate_limited") return fail("rate-limited");
      if (error.code === "unavailable") return fail("unavailable");
    }
    return fail();
  }
}
