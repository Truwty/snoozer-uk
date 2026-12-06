"use client";

import { useState } from "react";
import Link from "next/link";

export function NewsletterConfirm({ token }: { token: string }) {
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState(false);
  const [message, setMessage] = useState("");

  async function confirm() {
    if (busy || done) return;
    setBusy(true);
    setMessage("");
    try {
      const response = await fetch("/api/v1/newsletter/confirm", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ token }),
      });
      const result = await response.json() as { ok?: boolean; error?: string };
      if (!response.ok || !result.ok) {
        setMessage(result.error ?? "This confirmation link is invalid or expired.");
      } else {
        setDone(true);
        setMessage("Your subscription is confirmed. You will only receive updates from this creator.");
      }
    } catch {
      setMessage("Confirmation is temporarily unavailable. Please try again.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <main className="newsletter-confirm-page">
      <section className="newsletter-confirm-card">
        <span className="newsletter-confirm-kicker">SNOOZER NEWSLETTER</span>
        <h1>{done ? "You’re subscribed" : "Confirm your subscription"}</h1>
        <p>
          {done
            ? "Your email address has been confirmed."
            : "Press confirm to opt in to this creator’s newsletter. Opening this page alone does not subscribe you."}
        </p>
        {!done && (
          <button type="button" onClick={confirm} disabled={busy || token.length !== 64}>
            {busy ? "Confirming…" : "Confirm subscription"}
          </button>
        )}
        <p className="newsletter-confirm-status" role="status" aria-live="polite">{message}</p>
        <Link href="/">Return to Snoozer</Link>
      </section>
    </main>
  );
}
