"use client";

import { useState, type FormEvent } from "react";
import type { PublicNewsletterAudience } from "@/lib/newsletter";

export function NewsletterSignup({
  audience, username, displayName, pagePath,
}: {
  audience: PublicNewsletterAudience | null;
  username: string;
  displayName: string;
  pagePath: string;
}) {
  const [email, setEmail] = useState("");
  const [consent, setConsent] = useState(false);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");

  if (!audience?.enabled) return null;

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy) return;
    setBusy(true);
    setMessage("");

    try {
      const honeypot = String(new FormData(event.currentTarget).get("website") ?? "");
      const response = await fetch("/api/v1/newsletter/subscribe", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ username, email, consent, pagePath, website: honeypot }),
      });
      const result = await response.json() as { ok?: boolean; message?: string; error?: string };

      if (!response.ok || !result.ok) {
        setMessage(result.error ?? "Signup is temporarily unavailable. Please try again.");
      } else {
        setMessage(result.message ?? "Check your inbox for a confirmation email.");
        setEmail("");
        setConsent(false);
      }
    } catch {
      setMessage("Signup is temporarily unavailable. Please try again.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <section className={"newsletter-signup theme-" + audience.theme.style}
      aria-labelledby={"newsletter-title-" + username}>
      <div className="newsletter-signup-copy">
        <span className="newsletter-signup-kicker">NEWSLETTER</span>
        <h2 id={"newsletter-title-" + username}>{audience.title}</h2>
        <p>{audience.description}</p>
      </div>
      <form className="newsletter-signup-form" onSubmit={submit}>
        <label className="sr-only" htmlFor={"newsletter-email-" + username}>Email address</label>
        <input
          id={"newsletter-email-" + username}
          type="email"
          autoComplete="email"
          required
          maxLength={254}
          value={email}
          onChange={(event) => setEmail(event.target.value)}
          placeholder="you@example.com"
          disabled={busy}
        />
        <label className="newsletter-consent">
          <input
            type="checkbox"
            checked={consent}
            required
            onChange={(event) => setConsent(event.target.checked)}
            disabled={busy}
          />
          <span>I agree to receive newsletter emails from {displayName}. I can unsubscribe at any time.</span>
        </label>
        <button type="submit" disabled={busy || !consent}>
          {busy ? "Sending…" : audience.button}
        </button>
        <span className="newsletter-signup-note" role="status" aria-live="polite">{message}</span>
        <span className="newsletter-signup-privacy">
          Confirm your email before subscribing. No Snoozer account required.
        </span>
        <input
          className="newsletter-honey"
          name="website"
          tabIndex={-1}
          autoComplete="off"
          aria-hidden="true"
        />
      </form>
    </section>
  );
}
