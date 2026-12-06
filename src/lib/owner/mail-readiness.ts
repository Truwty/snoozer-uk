import "server-only";
import { resendEmailConfigured, sendSnoozerEmail } from "@/lib/email/resend";
import { zohoSmtpConfigured } from "./zoho-transport";
import { zohoMailApiConfigured } from "./zoho-mail-api";

// Preserve this legacy readiness check for separately gated features (for
// example the cosmetic shop and optional provider-ban appeals). Migrating the
// transactional sender must not silently alter their existing release gates.
export function zohoOutboundEnabled() {
  return process.env.ZOHO_SMTP_OUTBOUND_ENABLED === "true";
}
export function zohoMailReady() {
  return zohoMailApiConfigured() || (zohoSmtpConfigured() && zohoOutboundEnabled());
}

export function transactionalMailReady() {
  return resendEmailConfigured();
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
