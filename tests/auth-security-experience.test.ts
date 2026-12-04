import { readFile } from "node:fs/promises";
import { describe, expect, it } from "vitest";

const read = (path: string) => readFile(new URL("../" + path, import.meta.url), "utf8");

describe("Snoozer Phase 5 authentication and account security experience", () => {
  it("gives all AuthShell routes the same brand and information hierarchy", async () => {
    const shell = await read("src/components/shell.tsx");
    expect(shell).toContain('className="auth-aside"');
    expect(shell).toContain('className="auth-aside-brand"');
    expect(shell).toContain('className="auth-aside-points"');
    expect(shell).toContain('className={"panel auth-panel"');
    expect(shell).toContain("brandInside ? \" auth-panel-login\"");
  });

  it("keeps authentication forms connected to their existing Server Actions", async () => {
    const form = await read("src/components/auth-form.tsx");
    expect(form).toContain("useActionState(action, initialState)");
    expect(form).toContain('className="stack auth-form"');
    expect(form).toContain('aria-busy={pending}');
    expect(form).toContain('name="token_hash"');
    expect(form).toContain('name="add_account"');
    expect(form).toContain('name="referral_consent"');
    expect(form).toContain("passwordRevealOnEmail");
  });

  it("retains verified-session and AAL2 checks on the login MFA screen", async () => {
    const mfa = await read("src/app/auth/mfa/page.tsx");
    expect(mfa).toContain("safeNextPath(params.next)");
    expect(mfa).toContain("client.auth.getUser()");
    expect(mfa).toContain("email_confirmed_at");
    expect(mfa).toContain("client.auth.mfa.getAuthenticatorAssuranceLevel()");
    expect(mfa).toContain('currentLevel === "aal2"');
    expect(mfa).toContain('status === "verified"');
    expect(mfa).toContain("action={verifyLoginMfa}");
    expect(mfa).toContain('name="factorId"');
    expect(mfa).toContain('name="next"');
    expect(mfa).toContain('maxLength={24}');
  });

  it("keeps password reset links single-use and makes the fallback route discoverable", async () => {
    const forgot = await read("src/app/forgot-password/page.tsx");
    const reset = await read("src/app/reset-password/page.tsx");
    const actions = await read("src/app/auth/actions.ts");
    expect(forgot).toContain("action={requestReset}");
    expect(forgot).toContain('href="/sign-in"');
    expect(reset).toContain("action={resetPassword}");
    expect(reset).toContain('href="/forgot-password"');
    expect(actions).toContain('verifyOtp({ type: "recovery"');
    expect(actions).toContain('signOut({ scope: "global" })');
    expect(actions).toContain('redirect("/sign-in?reset=1")');
  });

  it("preserves owner-only AAL2 gating and authenticator enrollment controls", async () => {
    const ownerPage = await read("src/app/owner/security/page.tsx");
    const ownerMfa = await read("src/components/owner-mfa.tsx");
    expect(ownerPage).toContain("requireOwner()");
    expect(ownerPage).toContain("getAuthenticatorAssuranceLevel()");
    expect(ownerPage).toContain('currentLevel === "aal2"');
    expect(ownerPage).toContain("<OwnerMfa");
    expect(ownerMfa).toContain("enrollOwnerMfa");
    expect(ownerMfa).toContain("verifyOwnerMfa");
    expect(ownerMfa).toContain('autoComplete="one-time-code"');
  });

  it("retains account MFA, session revocation, identity unlink and recovery-code controls", async () => {
    const account = await read("src/app/studio/account/page.tsx");
    const mfa = await read("src/components/account-security-mfa.tsx");
    const recovery = await read("src/components/account-recovery-codes.tsx");
    const actions = await read("src/app/studio/account/actions.ts");
    expect(account).toContain("disableAccountMfa");
    expect(account).toContain("revokeDeviceSession");
    expect(account).toContain("unlinkSignInIdentity");
    expect(account).toContain("verifiedTotp.map");
    expect(mfa).toContain("enrollAccountMfa");
    expect(mfa).toContain("verifyAccountMfa");
    expect(recovery).toContain("regenerateMfaRecoveryCodes");
    expect(recovery).toContain("state.codes.join");
    expect(actions).toContain("verifyLoginMfa");
    expect(actions).toContain("regenerateMfaRecoveryCodes");
  });

  it("loads the authentication and security styles after the shared foundations", async () => {
    const rootLayout = await read("src/app/layout.tsx");
    const studioLayout = await read("src/app/studio/layout.tsx");
    expect(rootLayout.indexOf('import "./auth-experience.css"')).toBeGreaterThan(rootLayout.indexOf('import "./public-profile-refresh.css"'));
    expect(studioLayout.indexOf('import "./studio-security-refresh.css"')).toBeGreaterThan(studioLayout.indexOf('import "./studio-refresh.css"'));
  });

  it("covers responsive auth and account-security layouts without global clipping masks", async () => {
    const auth = await read("src/app/auth-experience.css");
    const studio = await read("src/app/studio/studio-security-refresh.css");
    for (const breakpoint of ["58rem", "34rem", "22rem"]) expect(auth).toContain("@media (max-width: " + breakpoint + ")");
    expect(auth).toContain("prefers-reduced-motion: reduce");
    expect(auth).toContain(".auth-layout .auth-mfa-form");
    expect(auth).toContain(".auth-owner-security");
    expect(studio).toContain(".studio-account-recovery-control");
    expect(studio).toContain(".studio-session-management");
    expect(studio).toContain(".studio-device-session");
    expect(studio).toContain("@media (max-width: 44rem)");
    expect(studio).not.toContain(".studio-main-content { overflow: hidden");
  });

  it("binds Discord and Google identity linking callbacks to the initiating user", async () => {
    const discord = await read("src/app/studio/discord/actions.ts");
    const google = await read("src/app/auth/actions.ts");
    const callback = await read("src/app/auth/callback/route.ts");
    const sessionServer = await read("src/lib/account-session-server.ts");
    expect(discord).toContain('client.rpc("get_draft", { p_profile: profileId.data })');
    expect(discord).toContain("markPending(jar, slot, user.id)");
    expect(google).toContain("markPending(jar, slot, current.user.id)");
    expect(sessionServer).toContain("pendingUserCookie");
    expect(sessionServer).toContain("export function pendingUserId(jar: Jar)");
    expect(callback).toContain("const linkingFlow = googleLinkFlow || discordLinkFlow || presenceFlow");
    expect(callback).toContain("before?.data.user?.id !== expectedUserId");
    expect(callback).toContain("data.user.id !== expectedUserId");
    expect(callback).toContain("const existing = linkingFlow ? null");
  });

  it("lets email-first accounts link Discord from Account Settings without enabling public Presence", async () => {
    const actions = await read("src/app/auth/actions.ts");
    const callback = await read("src/app/auth/callback/route.ts");
    const account = await read("src/app/studio/account/page.tsx");
    expect(actions).toContain("export async function linkDiscordIdentity()");
    expect(actions).toContain('provider: "discord"');
    expect(actions).toContain('flow=discord-link');
    expect(actions).toContain("markPending(jar, slot, current.user.id)");
    expect(callback).toContain('url.searchParams.get("flow") === "discord-link"');
    expect(callback).toContain('"/studio/account?discord=linked"');
    expect(account).toContain("linkDiscordIdentity");
    expect(account).toContain('action={linkDiscordIdentity}');
    expect(account).toContain("Allow manual linking");
  });

  it("keeps Google, Discord, Yapper and email sign-in entry points wired", async () => {
    const signIn = await read("src/app/sign-in/page.tsx");
    const signUp = await read("src/app/sign-up/page.tsx");
    const actions = await read("src/app/auth/actions.ts");
    const callback = await read("src/app/auth/callback/route.ts");
    expect(signIn).toContain("signInWithGoogle");
    expect(signIn).toContain("signInWithDiscord");
    expect(signIn).toContain("signInWithYapper");
    expect(signIn).toContain("add_account");
    expect(signUp).toContain("register");
    expect(signUp).toContain("signInWithDiscord");
    expect(signUp).toContain("signInWithYapper");
    expect(actions).toContain("safeNextPath");
    expect(actions).toContain("sessionClientForSlot");
    expect(actions).toContain("signInWithGoogle");
    expect(actions).toContain("signInWithDiscord");
    expect(actions).toContain("signInWithYapper");
    expect(callback).toContain("google-login");
  });
});
