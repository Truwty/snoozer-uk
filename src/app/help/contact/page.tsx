import Link from "next/link";
import { HelpShell } from "@/components/help/help-shell";
import { HelpSearch } from "@/components/help/help-search";

export const metadata = {
  title: "Contact support",
  description: "Contact Snoozer through the Help Centre and private support tickets.",
};

const discordInvite = "https://discord.gg/PVk9UskfjD";

export default function HelpContactPage() {
  return (
    <HelpShell>
      <div className="hc-content-toolbar">
        <nav aria-label="Breadcrumb" className="hc-breadcrumb">
          <Link href="/help">Help Centre</Link>
          <span aria-hidden="true">/</span>
          <span aria-current="page">Contact support</span>
        </nav>
        <HelpSearch size="compact" />
      </div>
      <header className="hc-simple-hero hc-contact-hero">
        <p className="hc-eyebrow">SNOOZER SUPPORT</p>
        <h1>Let’s get this <em>sorted.</em></h1>
        <p>Email support is temporarily unavailable while we restore the mail service. You can still reach the team using a private support ticket.</p>
      </header>

      <section className="hc-contact-grid" aria-label="Ways to contact Snoozer">
        <article className="hc-contact-card hc-contact-card-primary">
          <span className="hc-contact-icon" aria-hidden="true">✉</span>
          <p className="hc-eyebrow">PRIVATE SUPPORT</p>
          <h2>Open a support ticket</h2>
          <p>Join the official Snoozer Discord server and use its private ticket system for account access, profile, technical, billing and general questions.</p>
          <a className="hc-button hc-button-primary" href={discordInvite} target="_blank" rel="noopener noreferrer">Open Snoozer Discord <span aria-hidden="true">↗</span></a>
          <span className="hc-contact-address">Please use a private ticket, not a public channel.</span>
        </article>
        <article className="hc-contact-card">
          <span className="hc-contact-icon" aria-hidden="true">⌁</span>
          <p className="hc-eyebrow">PRIVACY & DATA</p>
          <h2>Privacy questions</h2>
          <p>Open a private ticket and select the appropriate support category. We may ask you to verify account ownership before discussing personal data.</p>
          <Link href="/privacy" className="hc-secondary-link">Read the Privacy Policy <span aria-hidden="true">→</span></Link>
        </article>
        <article className="hc-contact-card">
          <span className="hc-contact-icon" aria-hidden="true">£</span>
          <p className="hc-eyebrow">PAYMENTS & PLANS</p>
          <h2>Billing support</h2>
          <p>For a payment issue, renewal, cancellation or refund question, include the plan and approximate transaction date in your private ticket.</p>
          <Link href="/help/premium-billing" className="hc-secondary-link">Read the billing guide <span aria-hidden="true">→</span></Link>
        </article>
      </section>

      <section className="hc-contact-guidance">
        <div>
          <p className="hc-eyebrow">HELP US HELP YOU</p>
          <h2>What to include in your ticket</h2>
          <p>A little context makes it easier to understand what happened.</p>
        </div>
        <ul>
          <li>The email address associated with your Snoozer account, if relevant.</li>
          <li>The page or feature you were using, including a public profile URL where relevant.</li>
          <li>What you expected to happen and what happened instead.</li>
          <li>The approximate date and time, plus the exact error message if you saw one.</li>
        </ul>
      </section>

      <aside className="hc-security-note">
        <span aria-hidden="true">!</span>
        <div>
          <strong>Keep your account secure</strong>
          <p>Never share your password, one-time sign-in code, recovery code, authentication token or full payment-card number in a ticket or public channel.</p>
        </div>
      </aside>
      <div className="hc-contact-back">
        <Link href="/help" className="hc-text-link"><span aria-hidden="true">←</span> Back to the Help Centre</Link>
        <Link href="/legal" className="hc-secondary-link">Business and contact information <span aria-hidden="true">↗</span></Link>
      </div>
    </HelpShell>
  );
}
