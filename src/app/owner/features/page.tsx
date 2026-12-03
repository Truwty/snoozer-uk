import Link from "next/link";
import { z } from "zod";
import { requireOwner } from "@/lib/owner/auth";
import { createFeatureFlag, updateFeatureFlag } from "./actions";

export const dynamic = "force-dynamic";
export const metadata = { title: "Owner · Feature management", robots: { index: false, follow: false } };

const flagSchema = z.array(z.object({
  feature_key: z.string(), label: z.string(), description: z.string(), category: z.string(),
  enabled: z.boolean(), rollout_percentage: z.number().int(), created_at: z.string(), updated_at: z.string(),
}));

const messages: Record<string,string> = {
  created: "Feature flag created and audited.",
  updated: "Feature flag updated and audited.",
  invalid: "The feature key, rollout percentage or reason is invalid.",
  failed: "The database rejected the change. Confirm Owner MFA and review the audit log.",
};

export default async function OwnerFeaturesPage({ searchParams }: { searchParams: Promise<{ result?: string }> }) {
  const { client } = await requireOwner();
  const [result, params] = await Promise.all([
    client.rpc("owner_feature_flags_snapshot"),
    searchParams,
  ]);
  const parsed = flagSchema.safeParse(result.data);
  const flags = parsed.success ? parsed.data : [];
  const message = params.result ? messages[params.result] : null;

  return <main className="owner-operations-page stack">
    <header className="owner-operations-hero">
      <div><p className="eyebrow">PRODUCT CONTROLS / RELEASE MANAGEMENT</p><h1>Feature management</h1>
        <p className="muted">Manage the feature registry and deterministic account rollouts. A flag never grants a paid entitlement or bypasses access controls.</p></div>
      <Link className="button" href="/owner/audit">View audit log</Link>
    </header>
    {message && <p className="owner-status-alert" role="status">{message}</p>}
    <section className="owner-dashboard-metrics" aria-label="Feature registry summary">
      <article className="owner-dashboard-metric"><span>Registered features</span><strong>{result.error || !parsed.success ? "Unavailable" : flags.length.toLocaleString("en-GB")}</strong><small>Private feature registry</small></article>
      <article className="owner-dashboard-metric"><span>Enabled flags</span><strong>{result.error || !parsed.success ? "Unavailable" : flags.filter(flag => flag.enabled).length.toLocaleString("en-GB")}</strong><small>Enabled in the registry</small></article>
      <article className="owner-dashboard-metric"><span>Partial rollouts</span><strong>{result.error || !parsed.success ? "Unavailable" : flags.filter(flag => flag.enabled && flag.rollout_percentage < 100).length.toLocaleString("en-GB")}</strong><small>Deterministic account cohorts</small></article>
    </section>
    <section className="panel stack">
      <div><p className="eyebrow">REGISTERED FEATURES</p><h2>Feature registry</h2></div>
      {result.error || !parsed.success
        ? <p role="alert">The protected feature registry is unavailable. No empty or default state has been substituted.</p>
        : flags.length === 0
          ? <p className="muted">No feature flags have been registered.</p>
          : flags.map(flag => <article className="owner-feature-record" key={flag.feature_key}>
              <div className="owner-feature-record-heading">
                <div><strong>{flag.label}</strong><small><code>{flag.feature_key}</code> · {flag.category}</small></div>
                <span className={flag.enabled ? "owner-feature-state is-enabled" : "owner-feature-state"}>{flag.enabled ? "Enabled" : "Disabled"}</span>
              </div>
              <p>{flag.description}</p>
              <form action={updateFeatureFlag} className="owner-feature-update-form">
                <input type="hidden" name="key" value={flag.feature_key}/>
                <label>State<select name="enabled" defaultValue={String(flag.enabled)}><option value="false">Disabled</option><option value="true">Enabled</option></select></label>
                <label>Rollout %<input name="rollout" type="number" min="0" max="100" step="1" defaultValue={flag.rollout_percentage} required/></label>
                <label>Reason<input name="reason" minLength={8} maxLength={500} required placeholder="Why is this changing?"/></label>
                <button className="button button-small" type="submit">Save (MFA required)</button>
              </form>
              <small className="owner-dashboard-footnote">Last changed {new Date(flag.updated_at).toLocaleString("en-GB",{timeZone:"Europe/London"})}</small>
            </article>)}
    </section>
    <section className="panel stack">
      <div><p className="eyebrow">NEW REGISTRY ENTRY</p><h2>Register a feature</h2></div>
      <p className="muted">New flags are inert until the corresponding application module checks them. Existing payments, security, Owner access and provider-worker settings are not controlled here.</p>
      <form action={createFeatureFlag} className="owner-feature-create-form">
        <label>Feature key<input name="key" pattern="[a-z][a-z0-9_]{2,79}" minLength={3} maxLength={80} required placeholder="e.g. creator_discovery_v3"/></label>
        <label>Display name<input name="label" minLength={2} maxLength={100} required/></label>
        <label>Category<select name="category"><option value="profiles">Profiles</option><option value="analytics">Analytics</option><option value="widgets">Widgets</option><option value="community">Community</option><option value="platform">Platform</option><option value="other">Other</option></select></label>
        <label>Description<textarea name="description" maxLength={500} rows={2}/></label>
        <div className="owner-feature-create-row">
          <label>Initial state<select name="enabled" defaultValue="false"><option value="false">Disabled</option><option value="true">Enabled</option></select></label>
          <label>Initial rollout %<input name="rollout" type="number" min="0" max="100" defaultValue="0" required/></label>
        </div>
        <label>Reason<input name="reason" minLength={8} maxLength={500} required placeholder="Why is this feature being registered?"/></label>
        <button className="button primary" type="submit">Create feature flag (MFA required)</button>
      </form>
    </section>
    <section className="panel stack">
      <h2>Rollout and safety behaviour</h2>
      <ul>
        <li>Rollout assignment is deterministic per authenticated account and feature key.</li>
        <li>Disabled flags and unknown keys evaluate to false.</li>
        <li>Every change is protected by database Owner AAL2 and written to the existing Owner audit log.</li>
        <li>Feature flags do not grant Plus, Pro or Studio access, alter Stripe Checkout, bypass account restrictions or replace security checks.</li>
        <li>Changing a registry flag does not automatically wire it into application code. The relevant feature must explicitly call the evaluator.</li>
      </ul>
    </section>
  </main>;
}
