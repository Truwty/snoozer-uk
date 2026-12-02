import Link from "next/link";
import { requireOwner } from "@/lib/owner/auth";
import { storageAdmin } from "@/lib/supabase";

export const dynamic = "force-dynamic";
export const metadata = { title: "Owner · Attention inbox", robots: { index: false, follow: false } };

type QueueItem = {
  id: string;
  category: string;
  title: string;
  detail: string;
  createdAt: string;
  href: string;
  priority: "urgent" | "normal";
};
const date = (value: string) => new Intl.DateTimeFormat("en-GB", {
  dateStyle: "medium", timeStyle: "short", timeZone: "Europe/London",
}).format(new Date(value));

export default async function OwnerNotificationsPage() {
  await requireOwner();
  const db = storageAdmin();
  const snoozer = db.schema("snoozer");
  const [
    reports, appeals, privacy, deliveries, discordJobs, yapperQueue, bugs, incidents,
  ] = await Promise.all([
    snoozer.from("moderation_reports").select("id,category,reason,created_at").is("case_id", null).order("created_at", { ascending: false }).limit(15),
    snoozer.from("moderation_appeals").select("id,case_id,status,reason,created_at").in("status", ["open", "review"]).order("created_at", { ascending: false }).limit(15),
    snoozer.from("privacy_requests").select("id,kind,status,requested_at").in("status", ["open", "review"]).order("requested_at", { ascending: false }).limit(15),
    snoozer.from("community_announcement_deliveries").select("id,announcement_id,provider,attempts,last_error,updated_at").eq("status", "failed").order("updated_at", { ascending: false }).limit(15),
    snoozer.from("discord_bot_jobs").select("id,guild_id,job_type,attempts,last_error,updated_at").eq("status", "failed").order("updated_at", { ascending: false }).limit(15),
    snoozer.from("yapper_bot_announcement_queue").select("id,channel_key,title,attempts,last_error,updated_at").eq("status", "failed").order("updated_at", { ascending: false }).limit(15),
    db.from("status_bug_reports").select("id,category,title,status,created_at").in("status", ["new", "reviewing"]).order("created_at", { ascending: false }).limit(15),
    db.from("status_incidents").select("id,title,severity,status,started_at").neq("status", "resolved").eq("public_visible", true).order("started_at", { ascending: false }).limit(15),
  ]);

  const sources = [reports, appeals, privacy, deliveries, discordJobs, yapperQueue, bugs, incidents];
  const failures = sources.filter((result) => result.error).length;
  const items: QueueItem[] = [];

  for (const item of reports.data ?? []) items.push({
    id: item.id, category: "Moderation report", title: item.category.replaceAll("_", " "),
    detail: item.reason, createdAt: item.created_at, href: "/owner/moderation", priority: "urgent",
  });
  for (const item of appeals.data ?? []) items.push({
    id: item.id, category: "Moderation appeal", title: "Appeal awaiting review",
    detail: "Status: " + item.status + " · " + item.reason, createdAt: item.created_at,
    href: "/owner/moderation", priority: "urgent",
  });
  for (const item of privacy.data ?? []) items.push({
    id: item.id, category: "Privacy request", title: item.kind === "export" ? "Personal data export request" : "Account deletion request",
    detail: "Status: " + item.status, createdAt: item.requested_at, href: "/owner/privacy", priority: "urgent",
  });
  for (const item of deliveries.data ?? []) items.push({
    id: item.id, category: "Announcement delivery", title: item.provider + " delivery failed",
    detail: "Attempts: " + item.attempts + (item.last_error ? " · " + item.last_error : ""),
    createdAt: item.updated_at, href: "/owner/announcements", priority: "normal",
  });
  for (const item of discordJobs.data ?? []) items.push({
    id: item.id, category: "Discord job", title: item.job_type.replaceAll("_", " ") + " failed",
    detail: "Attempts: " + item.attempts + (item.last_error ? " · " + item.last_error : ""),
    createdAt: item.updated_at, href: "/owner/discord", priority: "normal",
  });
  for (const item of yapperQueue.data ?? []) items.push({
    id: item.id, category: "Yapper announcement", title: item.title,
    detail: item.channel_key + " · attempts: " + item.attempts + (item.last_error ? " · " + item.last_error : ""),
    createdAt: item.updated_at, href: "/owner/yapper", priority: "normal",
  });
  for (const item of bugs.data ?? []) items.push({
    id: item.id, category: "Status bug report", title: item.title,
    detail: item.category + " · " + item.status, createdAt: item.created_at,
    href: "/owner/system", priority: "normal",
  });
  for (const item of incidents.data ?? []) items.push({
    id: item.id, category: "Public incident", title: item.title,
    detail: item.severity + " · " + item.status, createdAt: item.started_at,
    href: "/owner/status", priority: "urgent",
  });
  items.sort((a, b) => b.createdAt.localeCompare(a.createdAt));

  const urgent = items.filter((item) => item.priority === "urgent").length;
  const categories = [...new Set(items.map((item) => item.category))];

  return <main className="owner-operations-page stack">
    <header className="owner-operations-hero">
      <div><p className="eyebrow">PLATFORM OPERATIONS / ATTENTION</p><h1>Attention inbox</h1>
        <p className="muted">A cross-platform queue of records that may need Owner review. This is a live read model, not a source of provider delivery truth.</p></div>
      <div className="actions"><Link className="button" href="/owner">Overview</Link><Link className="button" href="/owner/audit">Audit log</Link></div>
    </header>

    <section className="owner-dashboard-metrics" aria-label="Attention overview">
      <article className="owner-dashboard-metric"><span>Open attention items</span><strong>{items.length.toLocaleString("en-GB")}</strong><small>Latest 15 per source</small></article>
      <article className="owner-dashboard-metric"><span>Urgent review items</span><strong>{urgent.toLocaleString("en-GB")}</strong><small>Reports, appeals, privacy and incidents</small></article>
      <article className="owner-dashboard-metric"><span>Sources unavailable</span><strong>{failures.toLocaleString("en-GB")}</strong><small>Failed queries are not counted as zero</small></article>
      <article className="owner-dashboard-metric"><span>Queue categories</span><strong>{categories.length.toLocaleString("en-GB")}</strong><small>Categories with returned records</small></article>
    </section>

    {failures > 0 && <p role="alert">{failures} attention source(s) could not be loaded. Their items may be missing from this view; open the relevant Owner section to inspect it.</p>}
    <section className="panel stack">
      <div className="owner-section-heading">
        <div><p className="eyebrow">LATEST FIRST</p><h2>Items requiring review</h2></div>
        <span className="owner-section-note">{items.length} returned record(s)</span>
      </div>
      {items.length === 0
        ? failures === sources.length
          ? <p role="alert">No queue result is available. This is not an empty queue confirmation.</p>
          : <p className="muted">No outstanding items were returned by the available sources.</p>
        : <div className="owner-attention-list">
            {items.map((item) => <article className="owner-attention-item" key={item.category + "-" + item.id}>
              <div className="owner-attention-item-copy">
                <div><span className={item.priority === "urgent" ? "owner-attention-priority is-urgent" : "owner-attention-priority"}>{item.priority}</span><small>{item.category}</small></div>
                <strong>{item.title}</strong><p>{item.detail}</p><time dateTime={item.createdAt}>{date(item.createdAt)}</time>
              </div>
              <Link className="button button-small" href={item.href}>Review</Link>
            </article>)}
          </div>}
    </section>
    <p className="owner-dashboard-footnote">The inbox does not automatically resolve, retry, or dismiss any item. Actions are completed only in the relevant management workflow and remain subject to its existing MFA, database and provider safeguards.</p>
  </main>;
}
