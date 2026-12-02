import { redirect } from "next/navigation";
import { z } from "zod";
import { requireOwner } from "@/lib/owner/auth";
import {
  cancelCommunityAnnouncement,
  createCommunityAnnouncement,
  publishCommunityAnnouncementDraft,
  retryCommunityAnnouncement,
} from "./actions";

export const dynamic = "force-dynamic";
export const metadata = { title: "Owner · Community announcements", robots: { index: false, follow: false } };

const deliverySchema = z.object({
  id: z.uuid(),
  provider: z.enum(["website", "discord", "yapper"]),
  status: z.enum(["pending", "processing", "sent", "failed", "skipped"]),
  attempts: z.number(),
  provider_message_id: z.string().nullable(),
  last_error: z.string().nullable(),
  delivered_at: z.string().nullable(),
  next_attempt_at: z.string(),
});
const announcementSchema = z.object({
  id: z.uuid(),
  category: z.enum(["updates", "events", "giveaways"]),
  title: z.string(),
  body: z.string(),
  priority: z.enum(["normal", "important", "critical"]),
  status: z.enum(["draft", "scheduled", "publishing", "published", "partially_delivered", "failed", "cancelled"]),
  source: z.enum(["owner", "discord", "yapper", "system"]),
  source_actor_id: z.string().nullable(),
  scheduled_at: z.string().nullable(),
  published_at: z.string().nullable(),
  created_at: z.string(),
  updated_at: z.string(),
  deliveries: z.array(deliverySchema),
});
const announcementsSchema = z.array(announcementSchema);

function londonDate(value: string | null) {
  if (!value) return "—";
  return new Intl.DateTimeFormat("en-GB", {
    dateStyle: "medium",
    timeStyle: "short",
    timeZone: "Europe/London",
  }).format(new Date(value));
}
function label(value: string) {
  return value.replaceAll("_", " ").replace(/\b\w/g, (letter) => letter.toUpperCase());
}
function resultMessage(value?: string) {
  const messages: Record<string, string> = {
    created: "Announcement created and queued for its selected destinations.",
    draft_saved: "Draft saved. No platform deliveries have been created.",
    published_draft: "Draft published and queued for its selected destinations.",
    scheduled: "Announcement scheduled successfully.",
    cancelled: "Scheduled announcement cancelled.",
    retried: "Failed delivery has been queued for another attempt.",
    mfa_required: "Verified Owner MFA (AAL2) is required for this action.",
    invalid: "The announcement details or destinations are invalid.",
    failed: "The requested action could not be completed.",
  };
  return value ? messages[value] ?? "The requested action was not completed." : "";
}

export default async function OwnerAnnouncementsPage({
  searchParams,
}: {
  searchParams: Promise<{ result?: string }>;
}) {
  const { client } = await requireOwner();
  const assurance = await client.auth.mfa.getAuthenticatorAssuranceLevel();
  if (assurance.error || assurance.data?.currentLevel !== "aal2") {
    redirect("/owner/security?reason=mfa_required");
  }
  const params = await searchParams;
  const { data, error } = await client.rpc("owner_community_announcement_list", { p_limit: 50 });
  const parsed = announcementsSchema.safeParse(data);
  const announcements = !error && parsed.success ? parsed.data : [];
  const resultText = resultMessage(params.result);

  return <main className="stack">
    <header className="owner-status-heading">
      <div>
        <p className="muted">PLATFORM OPERATIONS / COMMUNITY</p>
        <h1>Community announcements</h1>
        <p className="muted">Create once, deliver to Snoozer, Discord and Yapper, and track each destination independently.</p>
      </div>
    </header>

    {resultText && <p className={["failed", "invalid", "mfa_required"].includes(params.result ?? "") ? "owner-status-alert is-error" : "owner-status-alert"} role={["failed", "invalid", "mfa_required"].includes(params.result ?? "") ? "alert" : "status"}>{resultText}</p>}

    <section className="panel stack">
      <h2>Create announcement</h2>
      <p className="muted">Owner publication requires verified MFA. Community posts never contain personal account, billing or internal moderation details.</p>
      <form action={createCommunityAnnouncement} className="owner-status-form stack">
        <div className="owner-status-form-grid">
          <label>Category
            <select name="category" defaultValue="updates">
              <option value="updates">Snoozer Updates</option>
              <option value="events">Community Events</option>
              <option value="giveaways">Giveaways</option>
            </select>
          </label>
          <label>Priority
            <select name="priority" defaultValue="normal">
              <option value="normal">Normal</option>
              <option value="important">Important</option>
              <option value="critical">Critical</option>
            </select>
          </label>
        </div>
        <label>Title<input name="title" minLength={4} maxLength={180} required placeholder="Announcement title"/></label>
        <label>Message<textarea name="body" minLength={10} maxLength={2000} rows={5} required placeholder="Write the announcement. Keep private information out of public posts."/></label>
        <fieldset>
          <legend>Destinations</legend>
          <div className="owner-status-checks">
            <label><input type="checkbox" name="destinations" value="website" defaultChecked/> Snoozer website</label>
            <label><input type="checkbox" name="destinations" value="discord" defaultChecked/> Discord</label>
            <label><input type="checkbox" name="destinations" value="yapper" defaultChecked/> Yapper</label>
          </div>
        </fieldset>
        <label>Schedule (Europe/London, optional)
          <input type="datetime-local" name="scheduledAt"/>
        </label>
        <p className="muted">A schedule is applied when you publish. Saving as a draft stores the content only.</p>
        <div className="actions">
          <button className="button button-secondary" type="submit" name="mode" value="draft">Save as draft</button>
          <button className="button" type="submit" name="mode" value="publish">Publish or schedule</button>
        </div>
      </form>
    </section>

    <section className="panel stack">
      <div className="owner-status-section-heading">
        <div><h2>Delivery history</h2><p className="muted">Each provider has an independent receipt and retry state. Provider acceptance is recorded separately from delivery to members&apos; devices.</p></div>
      </div>
      {error || !parsed.success
        ? <p role="alert">Announcement history is unavailable. Check the database migration and Owner System diagnostics.</p>
        : announcements.length === 0
          ? <p className="muted">No community announcements have been created.</p>
          : announcements.map((item) => <article className="panel stack" key={item.id} data-announcement-id={item.id}>
              <div className="owner-status-section-heading">
                <div>
                  <p className="muted">{label(item.category)} · {label(item.source)} · {label(item.priority)}</p>
                  <h3>{item.title}</h3>
                  <p>{item.body}</p>
                  <small className="muted">Created {londonDate(item.created_at)} · {label(item.status)}{item.scheduled_at ? " · Scheduled " + londonDate(item.scheduled_at) : ""}</small>
                </div>
              </div>
              {item.status === "draft" ? <form action={publishCommunityAnnouncementDraft} className="owner-status-form stack">
                <input type="hidden" name="id" value={item.id}/>
                <fieldset>
                  <legend>Publish destinations</legend>
                  <div className="owner-status-checks">
                    <label><input type="checkbox" name="destinations" value="website" defaultChecked/> Snoozer website</label>
                    <label><input type="checkbox" name="destinations" value="discord" defaultChecked/> Discord</label>
                    <label><input type="checkbox" name="destinations" value="yapper" defaultChecked/> Yapper</label>
                  </div>
                </fieldset>
                <label>Schedule (Europe/London, optional)
                  <input type="datetime-local" name="scheduledAt"/>
                </label>
                <div className="actions">
                  <button className="button" type="submit">Publish draft</button>
                </div>
              </form> : <div className="owner-status-checks">
                {item.deliveries.map((delivery) => <div key={delivery.id}>
                  <strong>{label(delivery.provider)}: {label(delivery.status)}</strong>
                  <p className="muted">Attempts: {delivery.attempts} · {delivery.delivered_at ? "Accepted " + londonDate(delivery.delivered_at) : "Next attempt " + londonDate(delivery.next_attempt_at)}</p>
                  {delivery.provider_message_id && <small>Provider message reference: {delivery.provider_message_id}</small>}
                  {delivery.last_error && <p role="alert">{delivery.last_error}</p>}
                  {delivery.status === "failed" && <form action={retryCommunityAnnouncement}>
                    <input type="hidden" name="id" value={item.id}/>
                    <input type="hidden" name="provider" value={delivery.provider}/>
                    <button className="button button-small" type="submit">Retry {label(delivery.provider)}</button>
                  </form>}
                </div>)}
              </div>}
              {["draft", "scheduled"].includes(item.status) && <form action={cancelCommunityAnnouncement}>
                <input type="hidden" name="id" value={item.id}/>
                <button className="button button-small" type="submit">Cancel {item.status === "draft" ? "draft" : "scheduled announcement"}</button>
              </form>}
            </article>)}
    </section>
  </main>;
}
