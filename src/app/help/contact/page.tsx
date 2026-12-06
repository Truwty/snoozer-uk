import Link from "next/link";
import { HelpShell } from "@/components/help/help-shell";
import { HelpSearch } from "@/components/help/help-search";

export const metadata = {
  title: "Contact support",
  description: "Contact Snoozer support, privacy and security through the verified service addresses.",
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
        <p>Contact the team by email or use a private support ticket in the official Snoozer Discord.</p>
      </header>

      <section className="hc-contact-grid" aria-label="Ways to contact Snoozer">
        <article className="hc-contact-card hc-contact-card-primary">
          <span className="hc-contact-icon" aria-hidden="true">✉</span>
          <p className="hc-eyebrow">GENERAL SUPPORT</p>
          <h2>Email the support team</h2>
          <p>For account access, profile editing, technical issues, billing questions and general help.</p>
          <a className="hc-button hc-button-primary" href="mailto:support@snoozer.uk">Email support <span aria-hidden="true">↗</span></a>
          <span className="hc-contact-address">support@snoozer.uk</span>
        </article>
        <article className="hc-contact-card">
          <span className="hc-contact-icon" aria-hidden="true">⌁</span>
          <p className="hc-eyebrow">PRIVATE SUPPORT</p>
          <h2>Open a support ticket</h2>
          <p>Use the private ticket system for account access, profile, technical, billing and general questions.</p>
          <a className="hc-button hc-button-primary" href={discordInvite} target="_blank" rel="noopener noreferrer">Open Snoozer Discord <span aria-hidden="true">↗</span></a>
          <span className="hc-contact-address">Please use a private ticket, not a public channel.</span>
        </article>
        <article className="hc-contact-card">
          <span className="hc-contact-icon" aria-hidden="true">⌁</span>
          <p className="hc-eyebrow">PRIVACY & DATA</p>
          <h2>Privacy questions</h2>
          <p>For data access, correction, deletion or other privacy requests. We may ask you to verify account ownership before discussing personal data.</p>
          <a className="hc-secondary-link" href="mailto:support@snoozer.uk?subject=Privacy%20request">support@snoozer.uk · Privacy request <span aria-hidden="true">→</span></a>
          <Link href="/privacy" className="hc-secondary-link">Read the Privacy Policy <span aria-hidden="true">→</span></Link>
        </article>
        <article className="hc-contact-card">
          <span className="hc-contact-icon" aria-hidden="true">!</span>
          <p className="hc-eyebrow">SECURITY REPORTS</p>
          <h2>Report a security issue</h2>
          <p>Report suspected vulnerabilities or account-security incidents privately. Include affected URLs and safe reproduction steps; do not attach passwords, tokens or live exploit payloads.</p>
          <a className="hc-secondary-link" href="mailto:security@snoozer.uk">security@snoozer.uk <span aria-hidden="true">→</span></a>
        </article>
        <article className="hc-contact-card">
          <span className="hc-contact-icon" aria-hidden="true">£</span>
          <p className="hc-eyebrow">PAYMENTS & PLANS</p>
          <h2>Billing support</h2>
          <p>For a payment issue, renewal, cancellation or refund question, include the plan and approximate transaction date in your message.</p>
          <Link href="/help/premium-billing" className="hc-secondary-link">Read the billing guide <span aria-hidden="true">→</span></Link>
        </article>
      </section>

      <section className="hc-contact-guidance">
        <div>
          <p className="hc-eyebrow">HELP US HELP YOU</p>
          <h2>What to include in your message</h2>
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
          <p>Never share your password, one-time sign-in code, recovery code, authentication token or full payment-card number by email, ticket or public channel.</p>
        </div>
      </aside>
      <div className="hc-contact-back">
        <Link href="/help" className="hc-text-link"><span aria-hidden="true">←</span> Back to the Help Centre</Link>
        <Link href="/legal" className="hc-secondary-link">Business and contact information <span aria-hidden="true">↗</span></Link>
      </div>
    </HelpShell>
  );
}
