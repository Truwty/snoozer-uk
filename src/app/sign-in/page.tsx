import Link from "next/link";
import { AuthForm } from "@/components/auth-form";
import { AuthShell } from "@/components/shell";
import { SocialProviderIcon } from "@/components/social-provider-icon";
import { signIn, signInWithDiscord, signInWithGoogle, signInWithYapper } from "../auth/actions";

export const metadata = { title: "Sign in", description: "Sign in to manage your Snoozer profile.", robots: { index: false, follow: false } };

export default async function Page({ searchParams }: { searchParams: Promise<{ reset?: string; discord?: string; google?: string; yapper?: string; add?: string; limit?: string; next?: string }> }) {
  const { reset, discord, google, yapper, add, limit, next } = await searchParams;
  const adding = add === "1";
  return <AuthShell brandInside title={adding ? "Add another account" : "Log in to your account"} description={adding ? "Your other Snoozer accounts will stay signed in on this browser." : "Access your profile, links, and premium settings with the same account everywhere."}>
    {reset === "1" && <p role="status">Your password has been updated.</p>}
    <p className="muted">Snoozer&apos;s transactional and notification emails now use Resend. Existing confirmed accounts can still sign in with their password. Password-reset messages are handled by the separate account-authentication email service; check your inbox and spam/junk folder for the newest link.</p>
    {discord === "failed" && <p role="alert">Discord sign-in could not be completed. Please try again.</p>}
    {discord === "unavailable" && <p role="alert">Discord sign-in is temporarily unavailable.</p>}
    {limit === "1" && <p role="alert">You can keep up to four accounts signed in on this browser.</p>}
    {google === "failed" && <p role="alert">Google sign-in could not be completed. Check that Google is enabled in Snoozer Auth and try again.</p>}
    {google === "unavailable" && <p role="alert">Google sign-in is temporarily unavailable.</p>}
    {yapper === "cancelled" && <p role="status">Yapper sign-in was cancelled.</p>}
    {yapper === "rate-limited" && <p role="alert">Yapper is receiving too many sign-in requests. Please wait a moment and try again.</p>}
    {yapper === "failed" && <p role="alert">Yapper sign-in could not be completed. Please try again.</p>}
    {yapper === "unavailable" && <p role="alert">Yapper sign-in is not configured yet.</p>}
    <AuthForm action={signIn} label={adding ? "Add account" : "Log in"} email password="current" passwordRevealOnEmail={!adding} addAccount={adding} next={next} />
    <div className="auth-login-divider"><span>OR</span></div>
    <div className="auth-provider-actions">
    <form action={signInWithGoogle}>
      {adding && <input type="hidden" name="add_account" value="1" />}
      {next && <input type="hidden" name="next" value={next} />}
      <button type="submit" className="button auth-provider-button"><span className="auth-google-mark" aria-hidden="true">G</span>Continue with Google</button>
    </form>
    <form action={signInWithYapper}>
      {adding && <input type="hidden" name="add_account" value="1" />}
      {next && <input type="hidden" name="next" value={next} />}
      <button type="submit" className="button auth-provider-button"><span className="auth-yapper-mark" aria-hidden="true">Y</span>Continue with Yapper</button>
    </form>
    <form action={signInWithDiscord}>
      {adding && <input type="hidden" name="add_account" value="1" />}
      {next && <input type="hidden" name="next" value={next} />}
      <button type="submit" className="button auth-provider-button"><SocialProviderIcon providerId="discord" className="auth-provider-icon" />Continue with Discord</button>
    </form>
    </div>
    <div className="auth-login-footer">
      <p>Lost account access? <Link href="/forgot-password">Recover account</Link></p>
      <p>New to Snoozer? <Link href="/sign-up">Create an account</Link></p>
    </div>
  </AuthShell>;
}
