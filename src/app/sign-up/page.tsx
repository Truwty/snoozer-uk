import { referralCode } from "@/lib/referrals";
import Link from "next/link";
import { AuthForm } from "@/components/auth-form";
import { AuthShell } from "@/components/shell";
import { SocialProviderIcon } from "@/components/social-provider-icon";
import { register, signInWithDiscord, signInWithGoogle, signInWithYapper } from "../auth/actions";
import { LaunchOfferBanner } from "@/components/launch-offer-banner";

export const metadata = {
  title: "Create an account",
  description: "Create a Snoozer account and start building your personal page.",
  robots: { index: false, follow: false },
};

export default async function Page({ searchParams }: {
  searchParams: Promise<{ ref?: string | string[]; yapper?: string; google?: string; discord?: string }>;
}) {
  const params = await searchParams;
  const referral = referralCode.safeParse(params.ref);
  return <AuthShell title="Create your account" description="Your Snoozer page starts here.">
    <p className="auth-outage-notice">If an email verification or recovery message does not arrive, the affected Zoho-backed route may be unavailable. New users can sign up with Google, Discord or Yapper below. If you have already submitted an email-and-password signup, do not create a duplicate account while waiting; use a private support ticket for guidance. Email verification remains enabled.</p>
    {params.google === "failed" && <p role="alert">Google sign-up could not be completed. Please try again.</p>}
    {params.google === "unavailable" && <p role="alert">Google sign-up is temporarily unavailable.</p>}
    {params.discord === "failed" && <p role="alert">Discord sign-up could not be completed. Please try again.</p>}
    {params.discord === "unavailable" && <p role="alert">Discord sign-up is temporarily unavailable.</p>}
    {params.yapper === "cancelled" && <p role="status">Yapper sign-in was cancelled.</p>}
    {params.yapper === "rate-limited" && <p role="alert">Yapper is receiving too many sign-in requests. Please wait a moment and try again.</p>}
    {params.yapper === "failed" && <p role="alert">Yapper sign-in could not be completed. Please try again.</p>}
    {params.yapper === "unavailable" && <p role="alert">Yapper sign-in is not configured yet.</p>}
    <LaunchOfferBanner compact />
    <AuthForm action={register} label="Create account" email password="new" referral={referral.success ? referral.data : undefined} />
    <div className="auth-login-divider"><span>OR SIGN UP WITH</span></div>
    <div className="auth-provider-actions">
      <form action={signInWithGoogle}>
        <button type="submit" className="button auth-provider-button"><span className="auth-google-mark" aria-hidden="true">G</span>Continue with Google</button>
      </form>
      <form action={signInWithYapper}>
        <button type="submit" className="button auth-provider-button"><span className="auth-yapper-mark" aria-hidden="true">Y</span>Continue with Yapper</button>
      </form>
      <form action={signInWithDiscord}>
        <button type="submit" className="button auth-provider-button"><SocialProviderIcon providerId="discord" className="auth-provider-icon" />Continue with Discord</button>
      </form>
    </div>
    <p className="muted">Already have an account? <Link href="/sign-in">Sign in</Link></p>
  </AuthShell>;
}
