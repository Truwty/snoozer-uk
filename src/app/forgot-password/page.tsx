import Link from "next/link";
import { AuthForm } from "@/components/auth-form";
import { AuthShell } from "@/components/shell";
import { requestReset } from "../auth/actions";

export const metadata = { title: "Reset your password", description: "Request a secure link to reset your Snoozer account password.", robots: { index: false, follow: false } };

export default function Page() {
  return <AuthShell title="Reset your password" description="Enter the email address on your account. We’ll send a secure link when the account is eligible.">
    <p className="muted">Snoozer&apos;s transactional and notification emails now use Resend. Password-reset messages are handled by the separate account-authentication email service. Check your inbox and spam/junk folder for the newest link; when you request more than one, use the latest message.</p>
    <AuthForm action={requestReset} label="Send reset link" email />
    <p className="auth-inline-help">Need help? <Link href="/help/contact">Open a private support ticket</Link>.</p>
    <p className="auth-inline-help">Remembered your password? <Link href="/sign-in">Back to sign in</Link></p>
  </AuthShell>;
}
