import Link from "next/link";
import { z } from "zod";
import {
  readStudioDraft,
  requireAccount,
  studioHref,
  type StudioProfileQuery,
} from "@/lib/profiles-server";
import { storageAdmin } from "@/lib/supabase";
import { NewsletterEditor } from "@/components/newsletter-editor";
import {
  defaultNewsletterBlocks,
  newsletterCampaign,
  newsletterSubscriber,
} from "@/lib/newsletter";
import {
  cancelNewsletterCampaign,
  queueNewsletterCampaign,
  saveNewsletterAudience,
  unsubscribeNewsletterSubscriber,
} from "./actions";
import { zohoCampaignsApiConfigured, zohoCampaignsSendingEnabled } from "@/lib/newsletter/zoho-campaigns";
import "./newsletter.css";

export const metadata = { title: "Newsletters · Studio", robots: { index: false } };

type Query = StudioProfileQuery & {
  campaign?: string;
  new?: string;
  search?: string;
  status?: string;
  notice?: string;
};

const audienceSchema = z.object({
  name: z.string(),
  description: z.string(),
  signupEnabled: z.boolean(),
  signupHeading: z.string(),
  signupDescription: z.string(),
  signupButton: z.string(),
  senderName: z.string(),
  senderEmail: z.string().nullable(),
  replyToEmail: z.string().nullable(),
  theme: z.object({
    style: z.enum(["minimal", "creator", "professional", "premium"]),
    accent: z.string(),
  }).passthrough(),
});
const dashboardSchema = z.object({
  audience: audienceSchema.nullable(),
  subscribers: z.object({
    active: z.number(), pending: z.number(), unsubscribed: z.number(), bounced: z.number(), complaints: z.number(),
  }),
  campaigns: z.object({ drafts: z.number(), scheduled: z.number(), submitted: z.number() }),
});
const subscribersSchema = z.object({ rows: z.array(newsletterSubscriber), total: z.number().int().nonnegative() });
const runtimeSchema = z.object({
  sendingEnabled: z.boolean(),
  monthlyRecipientLimit: z.number().int().positive(),
  recipientsReserved: z.number().int().nonnegative(),
  recipientsSubmitted: z.number().int().nonnegative(),
});

const notices: Record<string, string> = {
  "audience-saved": "Newsletter signup settings saved.",
  "audience-error": "Newsletter settings could not be saved.",
  queued: "Campaign added to the queue.",
  cancelled: "Scheduled campaign cancelled.",
  unsubscribed: "Subscriber opted out.",
  "queue-error": "Campaign could not be queued. Check that delivery is configured and the draft is saved.",
  "cancel-error": "The scheduled campaign could not be cancelled.",
  "unsubscribe-error": "The subscriber could not be unsubscribed.",
  "invalid-date": "Choose a valid date and time.",
  invalid: "Check the newsletter settings and try again.",
};

export default async function NewslettersPage({ searchParams }: { searchParams: Promise<Query> }) {
  const params = await searchParams;
  const draft = await readStudioDraft(params.profile);

  if (!draft) {
    return (
      <main className="shell">
        <section className="panel">
          <h1>Newsletters</h1>
          <p>Claim a profile before setting up its newsletter audience.</p>
          <Link className="button primary" href="/studio">Open Studio</Link>
        </section>
      </main>
    );
  }

  const profileId = draft.profile_id;
  const { client } = await requireAccount("/studio/newsletters");
  const status = ["all", "active", "pending", "unsubscribed", "bounced", "complaint"].includes(params.status ?? "")
    ? params.status ?? "all"
    : "all";

  const [dashboardResult, campaignsResult, subscribersResult, runtimeResult] = await Promise.all([
    client.rpc("newsletter_get_my_dashboard", { p_profile: profileId }),
    client.rpc("newsletter_list_my_campaigns", { p_profile: profileId }),
    client.rpc("newsletter_list_my_subscribers", {
      p_profile: profileId,
      p_search: (params.search ?? "").slice(0, 100),
      p_status: status,
      p_limit: 50,
      p_offset: 0,
    }),
    storageAdmin().rpc("service_newsletter_get_runtime_status"),
  ]);

  const dashboard = dashboardSchema.safeParse(dashboardResult.data);
  const campaigns = z.array(newsletterCampaign).safeParse(campaignsResult.data);
  const subscribers = subscribersSchema.safeParse(subscribersResult.data);
  const runtime = runtimeSchema.safeParse(runtimeResult.data);

  if (dashboardResult.error || campaignsResult.error || subscribersResult.error
    || !dashboard.success || !campaigns.success || !subscribers.success) {
    return (
      <main className="shell">
        <section className="panel">
          <h1>Newsletters</h1>
          <p>Newsletter data could not be validated. Reload to try again.</p>
        </section>
      </main>
    );
  }

  const sendingEnabled = zohoCampaignsApiConfigured()
    && zohoCampaignsSendingEnabled()
    && (process.env.NEWSLETTER_DISPATCH_TOKEN?.length ?? 0) >= 32
    && runtime.success
    && runtime.data.sendingEnabled;

  const audience = dashboard.data.audience;
  const selectedCampaign = params.campaign
    ? campaigns.data.find((campaign) => campaign.id === params.campaign)
    : undefined;
  const editing = params.new === "1"
    || Boolean(params.campaign && !selectedCampaign)
    || selectedCampaign?.status === "draft";
  const notice = params.notice ? notices[params.notice] : undefined;
  const displayName = "display_name" in draft && typeof draft.display_name === "string"
    ? draft.display_name
    : draft.username;

  return (
    <main className="shell stack newsletter-page">
      <header className="studio-page-heading">
        <div>
          <p className="eyebrow">GROW / NEWSLETTERS</p>
          <h1>Newsletters</h1>
          <p className="muted">Build an audience around @{draft.username} and create updates for your subscribers.</p>
        </div>
        <Link className="button small" href={studioHref("/studio", profileId)}>Studio overview</Link>
      </header>

      {notice && <p className="message" role="status">{notice}</p>}

      <section className="newsletter-stats-grid">
        <article className="newsletter-stat-card"><span>Confirmed subscribers</span><strong>{dashboard.data.subscribers.active.toLocaleString("en-GB")}</strong></article>
        <article className="newsletter-stat-card"><span>Awaiting confirmation</span><strong>{dashboard.data.subscribers.pending.toLocaleString("en-GB")}</strong></article>
        <article className="newsletter-stat-card"><span>Campaign drafts</span><strong>{dashboard.data.campaigns.drafts.toLocaleString("en-GB")}</strong></article>
        <article className="newsletter-stat-card"><span>Scheduled</span><strong>{dashboard.data.campaigns.scheduled.toLocaleString("en-GB")}</strong></article>
      </section>

      <section className="panel stack newsletter-provider-panel">
        <div className="newsletter-provider-heading">
          <div><p className="eyebrow">DELIVERY PROVIDER</p><h2>Zoho Campaigns</h2></div>
          <span className={"newsletter-status " + (sendingEnabled ? "ready" : "paused")}>
            {sendingEnabled ? "Sending enabled" : "Sending locked"}
          </span>
        </div>
        <p className="muted">
          Bulk campaigns require a dedicated Zoho Campaigns account, verified sender, server credentials,
          a webhook secret and explicit database approval. Snoozer never uses its support mailbox for
          creator bulk campaigns. Transactional opt-in confirmations use Resend from no-reply@snoozer.uk;
          replies are directed to support@snoozer.uk.
        </p>
        {!runtime.success || !runtime.data.sendingEnabled
          ? <small className="newsletter-provider-help">The production database send switch is currently off. Campaigns cannot be queued or dispatched.</small>
          : !zohoCampaignsApiConfigured()
            ? <small className="newsletter-provider-help">The database switch is on, but the dedicated provider credentials are not available in this environment.</small>
            : <small className="newsletter-provider-help">Provider API is configured. A green status does not prove inbox delivery; test with controlled recipients first.</small>}
      </section>

      <section className="panel stack">
        <div className="newsletter-section-heading">
          <div>
            <h2>Audience and signup form</h2>
            <p className="muted">One audience per profile, shared by its homepage and published subpages.</p>
          </div>
          <span className={"newsletter-status " + (audience?.signupEnabled ? "ready" : "paused")}>
            {audience?.signupEnabled ? "Signup on" : "Signup off"}
          </span>
        </div>
        <form action={saveNewsletterAudience} className="newsletter-settings-form">
          <input type="hidden" name="profile" value={profileId} />
          <label>Audience name
            <input name="name" required maxLength={80} defaultValue={audience?.name ?? "Newsletter"} />
          </label>
          <label>Private description
            <input name="description" maxLength={500} defaultValue={audience?.description ?? ""} />
          </label>
          <div className="newsletter-form-grid">
            <label>Signup heading
              <input name="heading" required maxLength={90} defaultValue={audience?.signupHeading ?? "Stay in the loop"} />
            </label>
            <label>Button text
              <input name="button" required maxLength={32} defaultValue={audience?.signupButton ?? "Subscribe"} />
            </label>
          </div>
          <label>Signup description
            <textarea name="signupDescription" rows={2} maxLength={240}
              defaultValue={audience?.signupDescription ?? "Get occasional updates straight to your inbox."} />
          </label>
          <div className="newsletter-form-grid">
            <label>Sender name
              <input name="senderName" maxLength={80} defaultValue={audience?.senderName ?? displayName} />
            </label>
            <label>Sender email
              <input type="email" name="senderEmail" defaultValue={audience?.senderEmail ?? ""} placeholder="creator@yourdomain.com" />
            </label>
            <label>Reply-to email
              <input type="email" name="replyToEmail" defaultValue={audience?.replyToEmail ?? ""} />
            </label>
            <label>Signup style
              <select name="style" defaultValue={audience?.theme.style ?? "minimal"}>
                <option value="minimal">Minimal</option>
                <option value="creator">Creator</option>
                <option value="professional">Professional</option>
                <option value="premium">Premium</option>
              </select>
            </label>
            <label>Accent colour
              <input type="color" name="accent" defaultValue={audience?.theme.accent ?? "#8b5cf6"} />
            </label>
            <label className="newsletter-toggle">
              <input type="checkbox" name="signupEnabled" defaultChecked={audience?.signupEnabled ?? false} />
              Enable signup on public profile pages
            </label>
          </div>
          <p className="newsletter-legal-note">
            Visitors must actively agree and confirm their email before becoming subscribers. No Snoozer account is required.
          </p>
          <button type="submit" className="button primary">Save audience settings</button>
        </form>
      </section>

      <section className="panel stack">
        <div className="newsletter-section-heading">
          <div><h2>Campaigns</h2><p className="muted">Write, preview, save and schedule newsletters.</p></div>
          {!editing && <Link className="button primary" href={studioHref("/studio/newsletters?new=1", profileId)}>Create newsletter</Link>}
        </div>

        {editing ? (
          <div className="stack">
            <NewsletterEditor profileId={profileId} draft={{
              ...(selectedCampaign ? { id: selectedCampaign.id, revision: selectedCampaign.revision } : {}),
              title: selectedCampaign?.title ?? "Your latest update",
              subject: selectedCampaign?.subject ?? "",
              preheader: selectedCampaign?.preheader ?? "",
              blocks: selectedCampaign?.blocks ?? defaultNewsletterBlocks(),
            }} />
            {selectedCampaign?.status === "draft" && (
              <form action={queueNewsletterCampaign} className="newsletter-queue-form">
                <input type="hidden" name="profile" value={profileId} />
                <input type="hidden" name="campaign" value={selectedCampaign.id} />
                <input type="hidden" name="revision" value={selectedCampaign.revision} />
                <label>Schedule date and time (local browser time, stored as UTC)
                  <input type="datetime-local" name="sendAt" />
                </label>
                <p className="muted">Leave the date empty to queue as soon as the provider is enabled.</p>
                <button type="submit" className="button primary" disabled={!sendingEnabled}>Queue campaign</button>
                {!sendingEnabled && <small>Campaign sending remains locked until the provider is configured and approved.</small>}
              </form>
            )}
            <Link className="button small" href={studioHref("/studio/newsletters", profileId)}>Close editor</Link>
          </div>
        ) : campaigns.data.length ? (
          <div className="newsletter-campaign-list">
            {campaigns.data.map((campaign) => (
              <article className="newsletter-campaign-row" key={campaign.id}>
                <div className="newsletter-campaign-main">
                  <strong>{campaign.title}</strong>
                  <span>{campaign.subject}</span>
                  <small>{campaign.recipientCount} recipients · {campaign.deliveredCount} delivered · {campaign.bounceCount} bounced</small>
                </div>
                <div className="newsletter-campaign-actions">
                  <span className="newsletter-status">{campaign.status}</span>
                  {campaign.status === "draft" && (
                    <Link className="button small" href={studioHref("/studio/newsletters?campaign=" + campaign.id, profileId)}>Edit</Link>
                  )}
                  {["scheduled", "queued"].includes(campaign.status) && (
                    <form action={cancelNewsletterCampaign}>
                      <input type="hidden" name="profile" value={profileId} />
                      <input type="hidden" name="campaign" value={campaign.id} />
                      <button type="submit" className="button small">Cancel</button>
                    </form>
                  )}
                </div>
              </article>
            ))}
          </div>
        ) : (
          <p className="newsletter-empty">No newsletters yet. Create a draft to write your first update.</p>
        )}
      </section>

      <section className="panel stack">
        <div className="newsletter-section-heading">
          <div><h2>Subscribers</h2><p className="muted">Only confirmed subscribers can receive campaigns.</p></div>
          <a className="button small" href={"/api/v1/newsletter/export?profile=" + encodeURIComponent(profileId)}>Export CSV</a>
        </div>
        <form method="get" action="/studio/newsletters" className="newsletter-subscriber-filters">
          <input type="hidden" name="profile" value={profileId} />
          <input name="search" maxLength={100} defaultValue={params.search ?? ""} placeholder="Search email addresses" />
          <select name="status" defaultValue={status}>
            <option value="all">All statuses</option>
            <option value="active">Confirmed</option>
            <option value="pending">Pending</option>
            <option value="unsubscribed">Unsubscribed</option>
            <option value="bounced">Bounced</option>
            <option value="complaint">Complaints</option>
          </select>
          <button className="button small" type="submit">Filter</button>
        </form>
        <div className="newsletter-subscriber-table-wrap">
          <table className="newsletter-subscriber-table">
            <thead><tr><th>Email</th><th>Status</th><th>Source</th><th>Joined</th><th>Action</th></tr></thead>
            <tbody>
              {subscribers.data.rows.length ? subscribers.data.rows.map((subscriber) => (
                <tr key={subscriber.id}>
                  <td>{subscriber.email}</td>
                  <td>{subscriber.status}</td>
                  <td>{subscriber.sourcePage || "Profile"}</td>
                  <td>{new Date(subscriber.joinedAt).toLocaleDateString("en-GB")}</td>
                  <td>
                    {subscriber.status === "active" ? (
                      <form action={unsubscribeNewsletterSubscriber}>
                        <input type="hidden" name="profile" value={profileId} />
                        <input type="hidden" name="subscriber" value={subscriber.id} />
                        <button className="button small" type="submit">Unsubscribe</button>
                      </form>
                    ) : "—"}
                  </td>
                </tr>
              )) : (
                <tr><td colSpan={5}>No subscribers match this filter.</td></tr>
              )}
            </tbody>
          </table>
        </div>
        <small className="muted">{subscribers.data.total} matching subscribers · first 50 shown</small>
      </section>

      <section className="newsletter-plan-note">
        <strong>Sending limits</strong>
        <span>
          Campaign delivery has a separate platform-wide monthly recipient cap, enforced in the database.
          The current provider allowance must be verified before the cap or sending switch is increased.
        </span>
      </section>
    </main>
  );
}
