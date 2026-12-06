import "server-only";
import { resendEmailConfigured, sendSnoozerEmail } from "@/lib/email/resend";

export function transactionalMailReady() {
  return resendEmailConfigured();
}

/** @deprecated Kept as a compatibility alias while older Owner privacy actions migrate. */
export function zohoMailReady() {
  return transactionalMailReady();
}

export function mailReadiness() {
  const apiConfigured = resendEmailConfigured();
  return {
    apiConfigured,
    credentialsConfigured: apiConfigured,
    outboundEnabled: apiConfigured,
    transport: apiConfigured ? "resend" : "none",
    dispatchTokenConfigured: typeof process.env.OWNER_EMAIL_DISPATCH_TOKEN === "string"
      && process.env.OWNER_EMAIL_DISPATCH_TOKEN.length >= 32,
  };
}

export async function sendOwnerMail(
  to: string,
  subject: string,
  body: string,
  idempotencyKey?: string,
) {
  return sendSnoozerEmail(to, subject, body, idempotencyKey);
}
