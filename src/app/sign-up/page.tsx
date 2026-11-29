import { referralCode } from "@/lib/referrals";
import Link from "next/link";
import { AuthForm } from "@/components/auth-form";
import { AuthShell } from "@/components/shell";\nimport { SocialProviderIcon } from "@/components/social-provider-icon";
import { register, signInWithDiscord, signInWithYapper } from "../auth/actions";

export const metadata = { title: "Create an account", description: "Create a Snoozer account and start building your personal page.", robots: { index: false, follow: false } };

export default async function Page({ searchParams }: { searchParams: Promise<{ ref?: string | string[]; yapper?: string }> }) {
  const params = await searchParams;\n  const referral = referralCode.safeParse(params.ref);
  return <AuthShell title="Create your account" description="Your Snoozer page starts here.">
    {params.yapper === "cancelled" && <p role="status">Yapper sign-in was cancelled.</p>}
    {params.yapper === "rate-limited" && <p role="alert">Yapper is receiving too many sign-in requests. Please wait a moment and try again.</p>}
    {params.yapper === "failed" && <p role="alert">Yapper sign-in could not be completed. Please try again.</p>}
    {params.yapper === "unavailable" && <p role="alert">Yapper sign-in is not configured yet.</p>}
    <AuthForm action={register} label="Create account" email password="new" referral={referral.success ? referral.data : undefined} />
    <p className="muted">Or create an account with Discord</p>
    <form action={signInWithDiscord}>
      <button type="submit" className="button">Continue with Discord</button>
    </form>
    <p className="muted">Already have an account? <Link href="/sign-in">Sign in</Link></p>
  </AuthShell>;
}
