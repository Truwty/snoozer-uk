import { z } from "zod";
import { requireOwner } from "@/lib/owner/auth";
import { createAutomation, toggleAutomation, markAutomationNotificationRead } from "./actions";

export const dynamic = "force-dynamic";
export const metadata = { title: "Owner · Automation engine", robots: { index: false, follow: false } };

const snapshotSchema = z.object({
  rules: z.array(z.object({
    id: z.uuid(),name: z.string(),description: z.string(),cadence: z.enum(["daily","weekly"]),
    local_time: z.string(),timezone: z.string(),notification_title: z.string(),notification_body: z.string(),
    enabled: z.boolean(),next_run_at: z.string(),last_run_at: z.string().nullable(),
    created_at: z.string(),updated_at: z.string(),
  })),
  runs: z.array(z.object({
    id: z.uuid(),rule_id: z.uuid(),scheduled_for: z.string(),status: z.enum(["succeeded","failed"]),
    notification_count: z.number(),error_code: z.string().nullable(),created_at: z.string(),completed_at: z.string().nullable(),
  })),
  notifications: z.array(z.object({
    id: z.uuid(),run_id: z.uuid(),title: z.string(),body: z.string(),created_at: z.string(),read_at: z.string().nullable(),
  })),
});

const messages: Record<string,string> = {
  created: "Scheduled reminder created.",
  updated: "Automation state updated.",
  read: "Owner notification marked as read.",
  invalid: "The rule details or reason are invalid.",
  failed: "The automation request failed. Check Owner MFA and the execution history.",
};

const londonDate = (value: string) => new Intl.DateTimeFormat("en-GB", {
  dateStyle: "medium",timeStyle: "short",timeZone:"Europe/London",
}).format(new Date(value));

export default async function OwnerAutomationsPage({ searchParams }: { searchParams: Promise<{ result?: string }> }) {
  const { client } = await requireOwner();
  const [result,params] = await Promise.all([
    client.rpc("owner_automation_snapshot"),
    searchParams,
  ]);
  const parsed = snapshotSchema.safeParse(result.data);
  const data = parsed.success ? parsed.data : null;
  const message = params.result ? messages[params.result] : null;

  return <main className="owner-operations-page stack">
    <header className="owner-operations-hero">
      <div><p className="eyebrow">PLATFORM OPERATIONS / SCHEDULED WORK</p><h1>Automation engine</h1>
        <p className="muted">Create scheduled Owner reminders with durable execution history. All schedules use Europe/London local time.</p></div>
    </header>
    {message && <p className="owner-status-alert" role="status">{message}</p>}
    {result.error || !data
      ? <section className="panel"><p role="alert">The protected automation state is unavailable. No empty state has been substituted.</p></section>
      : <>
          <section className="owner-dashboard-metrics">
            <article className="owner-dashboard-metric"><span>Configured rules</span><strong>{data.rules.length.toLocaleString("en-GB")}</strong><small>Persistent scheduled reminders</small></article>
            <article className="owner-dashboard-metric"><span>Enabled rules</span><strong>{data.rules.filter(rule=>rule.enabled).length.toLocaleString("en-GB")}</strong><small>Currently scheduled</small></article>
            <article className="owner-dashboard-metric"><span>Recorded runs</span><strong>{data.runs.length.toLocaleString("en-GB")}</strong><small>Most recent 50 executions</small></article>
            <article className="owner-dashboard-metric"><span>Unread Owner alerts</span><strong>{data.notifications.filter(item=>!item.read_at).length.toLocaleString("en-GB")}</strong><small>Internal notifications</small></article>
          </section>
          <section className="panel stack">
            <div><p className="eyebrow">SCHEDULED RULES</p><h2>Automation rules</h2></div>
            {data.rules.length===0 ? <p className="muted">No automation rules configured.</p> : data.rules.map(rule=><article className="owner-feature-record" key={rule.id}>
              <div className="owner-feature-record-heading">
                <div><strong>{rule.name}</strong><small>{rule.cadence} · {rule.local_time.slice(0,5)} Europe/London</small></div>
                <span className={rule.enabled ? "owner-feature-state is-enabled" : "owner-feature-state"}>{rule.enabled ? "Enabled" : "Disabled"}</span>
              </div>
              <p>{rule.description || "No description."}</p>
              <div className="owner-automation-message"><strong>{rule.notification_title}</strong><p>{rule.notification_body}</p></div>
              <p className="owner-dashboard-footnote">Next run: {londonDate(rule.next_run_at)} · Last run: {rule.last_run_at ? londonDate(rule.last_run_at) : "Never"}</p>
              <form action={toggleAutomation} className="owner-feature-update-form">
                <input type="hidden" name="id" value={rule.id}/>
                <label>Set state<select name="enabled" defaultValue={String(!rule.enabled)}><option value="true">Enable</option><option value="false">Disable</option></select></label>
                <label>Reason<input name="reason" minLength={8} maxLength={500} required placeholder="Why is this changing?"/></label>
                <button className="button button-small" type="submit">Save (MFA required)</button>
              </form>
            </article>)}
          </section>
          <section className="panel stack">
            <div><p className="eyebrow">OWNER NOTIFICATIONS</p><h2>Generated reminders</h2></div>
            {data.notifications.length===0 ? <p className="muted">No scheduled Owner reminders have been generated.</p> : data.notifications.map(item=><article className="owner-feature-record" key={item.id}>
              <div className="owner-feature-record-heading"><strong>{item.title}</strong><span className={item.read_at ? "owner-feature-state" : "owner-feature-state is-enabled"}>{item.read_at ? "Read" : "Unread"}</span></div>
              <p>{item.body}</p>
              <small>{londonDate(item.created_at)}</small>
              {!item.read_at && <form action={markAutomationNotificationRead}><input type="hidden" name="id" value={item.id}/><button className="button button-small" type="submit">Mark as read (MFA required)</button></form>}
            </article>)}
          </section>
          <section className="panel stack">
            <div><p className="eyebrow">EXECUTION HISTORY</p><h2>Recent runs</h2></div>
            {data.runs.length===0 ? <p className="muted">No runs recorded yet.</p> : <div className="owner-profiles-list"><table><thead><tr><th>Scheduled time</th><th>Result</th><th>Owner notifications</th><th>Completed</th></tr></thead><tbody>
              {data.runs.map(run=><tr key={run.id}><td>{londonDate(run.scheduled_for)}</td><td>{run.status}{run.error_code ? " · "+run.error_code : ""}</td><td>{run.notification_count}</td><td>{run.completed_at ? londonDate(run.completed_at) : "—"}</td></tr>)}
            </tbody></table></div>}
          </section>
        </>}
    <section className="panel stack">
      <div><p className="eyebrow">NEW AUTOMATION</p><h2>Schedule an Owner reminder</h2></div>
      <p className="muted">The first automation release supports internal Owner reminders only. It does not run arbitrary code, SQL or external API calls and cannot ban accounts, delete data, send public announcements, change subscriptions or alter payment records.</p>
      <form action={createAutomation} className="owner-feature-create-form">
        <label>Rule name<input name="name" minLength={3} maxLength={100} required placeholder="Daily platform review"/></label>
        <label>Description<input name="description" maxLength={500} placeholder="What should this reminder help with?"/></label>
        <div className="owner-feature-create-row">
          <label>Cadence<select name="cadence"><option value="daily">Daily</option><option value="weekly">Weekly</option></select></label>
          <label>Time (Europe/London)<input name="localTime" type="time" defaultValue="09:00" required/></label>
        </div>
        <label>Notification title<input name="title" minLength={4} maxLength={120} required placeholder="Daily platform review"/></label>
        <label>Notification message<textarea name="body" minLength={10} maxLength={1200} rows={3} required placeholder="Review platform health, queue failures and pending Owner work."/></label>
        <label>Reason<input name="reason" minLength={8} maxLength={500} required placeholder="Why is this reminder being created?"/></label>
        <button className="button primary" type="submit">Create scheduled reminder (MFA required)</button>
      </form>
    </section>
  </main>;
}
