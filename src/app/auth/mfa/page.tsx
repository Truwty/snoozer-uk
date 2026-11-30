import Link from "next/link";
import { redirect } from "next/navigation";
import { sessionClient } from "@/lib/supabase";
import { safeNextPath } from "@/lib/account-security";
import { verifyLoginMfa } from "@/app/studio/account/actions";
import { AuthShell } from "@/components/shell";

export const metadata = { title: "Verify your sign-in", robots: { index: false, follow: false } };
export const dynamic = "force-dynamic";

export default async function VerifyMfa({ searchParams }: { searchParams: Promise<{ next?: string; failed?: string }> }) {
  const params = await searchParams;
  const next = safeNextPath(params.next);
  const client = await sessionClient();
  const { data: user } = await client.auth.getUser();
  if (!user.user?.email_confirmed_at) redirect("/sign-in");

  const [assurance, factors] = await Promise.all([
    client.auth.mfa.getAuthenticatorAssuranceLevel(),
    client.auth.mfa.listFactors(),
  ]);
  if (assurance.error || factors.error) throw new Error("Account security checks are unavailable.");
  if (assurance.data?.currentLevel === "aal2") redirect(next);

  const verified = factors.data?.totp?.filter((item) => item.status === "verified") ?? [];
  if (verified.length === 0) redirect(next);

  return <AuthShell title="Verify it’s you" description="Enter a code from your authenticator app or use one of your single-use recovery codes to finish signing in.">
    <div className="auth-security-heading">
      <span className="auth-security-icon" aria-hidden="true">⌑</span>
      <div><strong>Additional verification required</strong><p>This extra step helps protect your Snoozer account.</p></div>
    </div>
    {params.failed === "1" && <p className="auth-feedback auth-feedback-error" role="alert">That code was not accepted. Check your authenticator app or try another unused recovery code.</p>}
    <div className="auth-mfa-factors">
      {verified.map((factor, index) => <form key={factor.id} action={verifyLoginMfa} className="stack auth-form auth-mfa-form">
        <input type="hidden" name="factorId" value={factor.id}/>
        <input type="hidden" name="next" value={next}/>
        <label htmlFor={"mfa-code-" + index}>Authenticator or recovery code</label>
        <input
          id={"mfa-code-" + index}
          className="auth-code-input"
          name="code"
          type="text"
          autoComplete="one-time-code"
          spellCheck={false}
          placeholder="123456 or XXXX-XXXX-XXXX-XXXX-XXXX"
          maxLength={24}
          required
        />
        <button className="button primary" type="submit">Verify and continue</button>
      </form>)}
    </div>
    <div className="auth-recovery-note">
      <strong>Using a recovery code?</strong>
      <p>A recovery code restores sign-in only. You’ll need to enrol and verify a new authenticator before carrying out actions that require full multi-factor assurance.</p>
    </div>
    <p className="auth-inline-help"><Link href="/sign-in">Back to sign in</Link></p>
  </AuthShell>;
}
