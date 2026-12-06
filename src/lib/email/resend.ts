import "server-only";

import { z } from "zod";

const email = z.email().max(254);
const subject = z.string().trim().min(1).max(120).refine((value) => !/[\\r\\n]/.test(value));
const MAX_BODY = 10_000;
const FROM = "Snoozer <no-reply@snoozer.uk>";
const REPLY_TO = "support@snoozer.uk";

export function resendEmailConfigured() {
  const key = process.env.RESEND_API_KEY ?? "";
  return key.startsWith("re_") && key.length >= 24;
}

/**
 * Sends one transactional Snoozer message through the Resend HTTPS API.
 * All mail uses the dedicated no-reply sender; replies route to support.
 * The API key is server-only and must never be exposed to browser code.
 */
export async function sendSnoozerEmail(
  to: string,
  title: string,
  body: string,
  idempotencyKey?: string,
  send: typeof fetch = fetch,
): Promise<boolean> {
  const recipient = email.safeParse(to.trim().toLowerCase());
  const parsedSubject = subject.safeParse(title);
  if (!resendEmailConfigured() || !recipient.success || !parsedSubject.success
    || typeof body !== "string" || body.length < 1 || body.length > MAX_BODY
    || (idempotencyKey !== undefined && (idempotencyKey.length < 1 || idempotencyKey.length > 256))) {
    return false;
  }

  try {
    const headers: Record<string, string> = {
      Authorization: "Bearer " + process.env.RESEND_API_KEY,
      "Content-Type": "application/json",
      Accept: "application/json",
    };
    if (idempotencyKey) headers["Idempotency-Key"] = idempotencyKey;
    const response = await send("https://api.resend.com/emails", {
      method: "POST",
      redirect: "error",
      cache: "no-store",
      headers,
      body: JSON.stringify({
        from: FROM,
        to: [recipient.data],
        subject: parsedSubject.data,
        text: body,
        reply_to: REPLY_TO,
      }),
      signal: AbortSignal.timeout(15_000),
    });
    if (!response.ok) return false;
    const result = z.object({ id: z.string().min(1).max(128) }).safeParse(await response.json());
    return result.success;
  } catch {
    return false;
  }
}
