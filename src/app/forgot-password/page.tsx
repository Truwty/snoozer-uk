import Link from "next/link";
import { AuthForm } from "@/components/auth-form";
import { AuthShell } from "@/components/shell";
import { requestReset } from "../auth/actions";

export const metadata = { title: "Reset your password", description: "Request a secure link to reset your Snoozer account password.", robots: { index: false, follow: false } };

export default function Page() {
  return <AuthShell title="Reset your password" description="Enter the email address on your account. We’ll send a secure link when the account is eligible.">
    <AuthForm action={requestReset} label="Send reset link" email />
    <p className="auth-inline-help">Remembered your password? <Link href="/sign-in">Back to sign in</Link></p>
  </AuthShell>;
}
