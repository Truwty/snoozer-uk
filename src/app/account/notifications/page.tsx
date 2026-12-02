import Link from "next/link";
import { redirect } from "next/navigation";
import { z } from "zod";
import { sessionClient } from "@/lib/supabase";
import { readNotification } from "../privacy-actions";
import { markCommunityAnnouncementRead, setCommunityNotificationPreference } from "../community-actions";
import { UtilityPageFrame } from "@/components/utility-page-frame";

export const metadata = { title: "Account notices · Snoozer", robots: { index: false, follow: false } };
export const dynamic = "force-dynamic";

const accountSchema = z.array(z.object({
  id: z.uuid(),
  kind: z.string(),
  title: z.string(),
  body: z.string(),
  created_at: z.string(),
  read_at: z.string().nullable(),
}));
const communitySchema = z.array(z.object({
  id: z.uuid(),
  category: z.enum(["updates", "events", "giveaways"]),
  title: z.string(),
  body: z.string(),
  priority: z.enum(["normal", "important", "critical"]),
  created_at: z.string(),
  published_at: z.string().nullable(),
  read_at: z.string().nullable(),
}));
const preferencesSchema = z.array(z.object({
  provider: z.enum(["website", "discord", "yapper"]),
  category: z.enum(["updates", "events", "giveaways"]),
  enabled: z.boolean(),
  configured: z.boolean(),
  connected: z.boolean(),
}));

const categories = [
  { key: "updates", label: "Snoozer Updates", description: "Product releases, maintenance and public service updates" },
  { key: "events", label: "Community Events", description: "Community events and activities" },
  { key: "giveaways", label: "Giveaways", description: "Giveaway announcements and winner updates" },
] as const;
const providers = [
  { key: "website", label: "Website" },
  { key: "discord", label: "Discord" },
  { key: "yapper", label: "Yapper" },
] as const;

function formatDate(value: string) {
  return new Intl.DateTimeFormat("en-GB", { dateStyle: "medium", timeStyle: "short" }).format(new Date(value));
}
function categoryLabel(value: string) {
  return categories.find((item) => item.key === value)?.label ?? value;
}
function communityMessage(value?: string) {
  const messages: Record<string, string> = {
    saved: "Community notification preferences updated.",
    read: "Announcement marked as read.",
    connect_required: "Connect the relevant community account before changing its preferences.",
    failed: "The community notification change could not be saved.",
    invalid: "The submitted notification preference was invalid.",
  };
  return value ? messages[value] ?? "" : "";
}

export default async function AccountNotifications({
  searchParams,
}: {
  searchParams: Promise<{ community?: string }>;
}) {
  const client = await sessionClient();
  const { data: auth } = await client.auth.getUser();
  if (!auth.user?.email_confirmed_at) redirect("/sign-in");

  const params = await searchParams;
  const [accountResult, communityResult, preferencesResult] = await Promise.all([
    client.rpc("my_account_notifications"),
    client.rpc("my_community_announcements"),
    client.rpc("my_community_notification_preferences"),
  ]);
  const accountRecords = accountSchema.safeParse(accountResult.data);
  const communityRecords = communitySchema.safeParse(communityResult.data);
  const preferences = preferencesSchema.safeParse(preferencesResult.data);
  const communityNotice = communityMessage(params.community);

  return <UtilityPageFrame>
    <main className="utility-main stack">
      <p className="eyebrow">SNOOZER / ACCOUNT</p>
      <h1>Notifications</h1>
      {communityNotice && <p role={params.community === "failed" || params.community === "invalid" || params.community === "connect_required" ? "alert" : "status"}>{communityNotice}</p>}

      <section className="stack">
        <h2>Community updates</h2>
        <p className="muted">Official Snoozer announcements and community news. These are separate from private account, security and billing notices.</p>
        {communityResult.error || !communityRecords.success
          ? <p role="alert">Community updates are unavailable.</p>
          : communityRecords.data.length === 0
            ? <p>No community updates yet.</p>
            : communityRecords.data.map((notice) => <article className="panel stack" key={notice.id}>
                <div className="owner-status-section-heading">
                  <div>
                    <p className="muted">{categoryLabel(notice.category)} · {notice.priority.toUpperCase()}</p>
                    <h3>{notice.title}{!notice.read_at ? " · New" : ""}</h3>
                  </div>
                  <time className="muted" dateTime={notice.published_at ?? notice.created_at}>
                    {formatDate(notice.published_at ?? notice.created_at)}
                  </time>
                </div>
                <p>{notice.body}</p>
                {!notice.read_at && <form action={markCommunityAnnouncementRead}>
                  <input type="hidden" name="id" value={notice.id}/>
                  <button className="button small" type="submit">Mark as read</button>
                </form>}
              </article>)}
      </section>

      <section className="panel stack">
        <h2>Notification preferences</h2>
        <p className="muted">Choose where you receive each type of community announcement. Existing community role selections are imported before connected-platform controls become editable.</p>
        {preferencesResult.error || !preferences.success
          ? <p role="alert">Notification preferences are unavailable.</p>
          : categories.map((category) => <section className="stack" key={category.key}>
              <div><h3>{category.label}</h3><p className="muted">{category.description}</p></div>
              {providers.map((provider) => {
                const preference = preferences.data.find((item) => item.category === category.key && item.provider === provider.key);
                if (!preference) return null;
                const ready = preference.connected && (provider.key === "website" || preference.configured);
                return <form action={setCommunityNotificationPreference} className="owner-status-component" key={provider.key}>
                  <input type="hidden" name="provider" value={provider.key}/>
                  <input type="hidden" name="category" value={category.key}/>
                  <div className="owner-status-component-copy">
                    <strong>{provider.label}</strong>
                    <span>{!preference.connected
                      ? provider.key === "discord" ? "Connect Discord in Studio to manage this preference." : "Connect Yapper Login to Snoozer to manage this preference."
                      : provider.key !== "website" && !preference.configured
                        ? "Importing your existing notification-role selection."
                        : "Choose whether this platform should receive this category."}</span>
                  </div>
                  <label>
                    <span className="muted">Receive</span>
                    <select name="enabled" defaultValue={preference.enabled ? "true" : "false"} disabled={!ready}>
                      <option value="true">On</option>
                      <option value="false">Off</option>
                    </select>
                  </label>
                  <button className="button button-small" type="submit" disabled={!ready}>Save</button>
                </form>;
              })}
            </section>)}
        <div className="actions">
          <Link href="/studio/discord">Manage Discord connection</Link>
          <Link href="/studio">Open Studio</Link>
        </div>
      </section>

      <section className="stack">
        <h2>Personal account notices</h2>
        <p className="muted">Private account, moderation and achievement updates appear here. Private award reasons and moderation details are not included in notification messages.</p>
        {accountResult.error || !accountRecords.success
          ? <p role="alert">Account notifications are unavailable.</p>
          : accountRecords.data.length === 0
            ? <p>No account notifications yet.</p>
            : accountRecords.data.map((notice) => {
                const achievementNotice = notice.kind === "achievement_awarded" || notice.kind === "achievement_revoked";
                return <article className="panel stack" key={notice.id} data-notification-kind={notice.kind}>
                  <h3>{notice.title}{!notice.read_at ? " · New" : ""}</h3>
                  <p>{notice.body}</p>
                  <time className="muted" dateTime={notice.created_at}>{formatDate(notice.created_at)}</time>
                  {achievementNotice && <p><Link className="button small" href="/studio/badges">View achievements</Link></p>}
                  {!notice.read_at && <form action={readNotification}>
                    <input type="hidden" name="id" value={notice.id}/>
                    <button className="button small" type="submit">Mark as read</button>
                  </form>}
                </article>;
              })}
        <div className="actions">
          <Link href="/account/data">Your data requests</Link>
          <Link href="/studio">Studio</Link>
        </div>
      </section>
    </main>
  </UtilityPageFrame>;
}
