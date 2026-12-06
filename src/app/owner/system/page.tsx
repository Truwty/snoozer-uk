import Link from "next/link";
import { runOwnerNoticeDelivery, sendOwnerTestEmail, updateStatusBugReport } from "./actions";
import { mailReadiness } from "@/lib/owner/mail-readiness";
import { noticeDeliveryConfigured } from "@/lib/owner/notification-delivery";
import { providerStatuses } from "@/lib/owner/provider-status";
import { z } from "zod";
import { requireOwner } from "@/lib/owner/auth";
import { storageAdmin } from "@/lib/supabase";

const schema = z.object({
  active_sessions: z.number(), verified_accounts: z.number(), new_accounts_24h: z.number(),
  active_restrictions: z.number(), open_cases: z.number(), latest_admin_action: z.string().nullable(),
});
const bugsSchema = z.array(z.object({
  id: z.uuid(), category: z.string(), title: z.string(), description: z.string(), steps: z.string(),
  page_path: z.string(), browser_info: z.string(), contact_email: z.string().nullable(),
  status: z.enum(["new", "reviewing", "resolved", "ignored"]), created_at: z.string(), updated_at: z.string(),
}));

export default async function OwnerSystem({ searchParams }: { searchParams: Promise<{ mail?: string; sent?: string; failed?: string; test?: string; bugs?: string }> }) {
  const mailParams = await searchParams;
  const { client } = await requireOwner();
  const [{ data, error }, providers, bugReportsResult] = await Promise.all([
    client.rpc("owner_system_health"),
    providerStatuses(),
    storageAdmin().from("status_bug_reports")
      .select("id,category,title,description,steps,page_path,browser_info,contact_email,status,created_at,updated_at")
      .order("created_at", { ascending: false }).limit(40),
  ]);
  const bugReports = bugsSchema.safeParse(bugReportsResult.data);
  const result = schema.safeParse(data);
  const mail = mailReadiness();

  return <main className="stack"><h1>Platform operations</h1>
    <p className="muted">Private aggregate system state. Provider deployment and incident controls remain in Render and Supabase dashboards.</p>
    <div className="actions"><Link className="button" href="/studio/billing-diagnostics">Billing diagnostics</Link>
      <Link className="button" href="/owner/security">Owner MFA</Link></div>
    {error || !result.success ? <p role="alert">System metrics unavailable.</p> : <div className="owner-metrics">
      {Object.entries(result.data).map(([key, value]) => <div className="panel" key={key}><p className="muted">{key.replaceAll("_", " ")}</p>
        <strong>{typeof value === "number" ? value.toLocaleString("en-GB") : value ? new Date(value).toLocaleString("en-GB") : "—"}</strong></div>)}
    </div>}
    <section className="panel stack"><h2>Public provider incident status</h2>
      <p className="muted">Read-only information from the providers public status pages. This does not establish the health of Snoozer-specific Render service, Supabase database or Stripe account.</p>
      <div className="owner-metrics">
        {providers.map(p => <div className="panel stack" key={p.provider}><h3><a href={p.url} target="_blank" rel="noopener noreferrer">{p.provider} status</a></h3>
          <p><strong>{p.indicator === "none" ? "Operational (public status)" : p.indicator === "unknown" ? "Unavailable" : p.indicator}</strong></p>
          <p>{p.description}</p><p className="muted">{p.checked_at ? "Checked " + new Date(p.checked_at).toLocaleTimeString("en-GB") : "Verify on provider status site"}</p>
        </div>)}</div></section>
    <section className="panel stack"><h2>Transactional Owner notices</h2>
      <p>Account actions create in-app notices and queue their email delivery through Resend. Messages are sent from <strong>no-reply@snoozer.uk</strong>; replies are directed to <strong>support@snoozer.uk</strong>. The Resend API key is server-only and is restricted to the verified Snoozer domain.</p>
      <p role="status">{mail.transport === "resend" ?
        "Resend transactional sending is configured. A successful API response means accepted by Resend, not necessarily delivered to the recipient inbox." :
        "Resend transactional sending is not configured. Add the domain-restricted RESEND_API_KEY to the Render production service. In-app notices continue to work."}</p>
      {!mail.dispatchTokenConfigured && <p role="alert">Automatic dispatch secret not configured. Configure OWNER_EMAIL_DISPATCH_TOKEN in Render (at least 32 characters).</p>}
      {mailParams.mail && <p role="status">{mailParams.mail === "ok" && mailParams.sent === "0" && mailParams.failed === "0" ?
        "Dispatch completed but did not process any eligible notices. No email was sent. A message might be in its retry or claim-lease window." :
        mailParams.mail === "ok" ? "Dispatch processed notices. Resend accepted " + (mailParams.sent ?? "0") + "; failed " + (mailParams.failed ?? "0") + ". Check delivery events for final recipient status." :
        mailParams.mail === "mfa-required" ? "Verified Owner MFA (AAL2) is required." :
        mailParams.mail === "unconfigured" ? "Dispatch unavailable: Resend API key or dispatch token is not configured." :
        "Dispatch unavailable. Check the service configuration and logs."}</p>}
      {mailParams.test && <p role="status">{mailParams.test === "accepted" ?
        "Resend accepted the test message. Check the inbox of your verified Owner email; this is not proof of inbox delivery." :
        mailParams.test === "failed" ? "Resend did not accept the test message. No successful delivery has been verified." :
        mailParams.test === "mfa-required" ? "Verified Owner MFA (AAL2) is required to send the test." :
        mailParams.test === "verified-email-required" ? "A confirmed Owner account email is required for the test." :
        "Test email unavailable: configure RESEND_API_KEY in Render."}</p>}
      <div className="actions">
        <form action={sendOwnerTestEmail}><button className="button" disabled={mail.transport === "none"}>Send test email to my verified Owner address</button></form>
        <form action={runOwnerNoticeDelivery}><button className="button" disabled={!noticeDeliveryConfigured()}>Send pending account notices (MFA required)</button></form>
      </div>
      <p className="muted">Both actions require verified Owner MFA. The test email goes only to your own confirmed account address and does not grant Premium or create a moderation case. Supabase Auth verification and password-reset delivery use a separate SMTP configuration in Supabase Authentication settings.</p>
    </section>
    <section className="panel stack" aria-labelledby="status-bug-reports-title">
      <h2 id="status-bug-reports-title">Public status-page bug reports</h2>
      <p className="muted">Private reports submitted by visitors at status.snoozer.uk. Status changes require verified Owner MFA.</p>
      {mailParams.bugs === "updated" && <p role="status">Bug report status updated.</p>}
      {mailParams.bugs === "mfa-required" && <p role="alert">Verified Owner MFA (AAL2) is required.</p>}
      {mailParams.bugs === "failed" && <p role="alert">The bug report could not be updated.</p>}
      {bugReportsResult.error || !bugReports.success ? <p role="alert">Bug reports are unavailable. Apply the status bug-report database migration first.</p>
        : bugReports.data.length === 0 ? <p>No bug reports have been submitted.</p>
          : bugReports.data.map(report => <article className="panel stack" key={report.id}>
            <div className="actions"><strong>{report.title}</strong><span className="muted">{report.category} · {report.status}</span></div>
            <p>{report.description}</p>
            {report.steps && <p><strong>Steps:</strong> {report.steps}</p>}
            <p className="muted">Page: {report.page_path} · {new Date(report.created_at).toLocaleString("en-GB")}</p>
            <p className="muted">Browser: {report.browser_info || "Not supplied"}{report.contact_email ? " · Follow-up: " + report.contact_email : ""}</p>
            <form action={updateStatusBugReport} className="actions">
              <input type="hidden" name="id" value={report.id} />
              <label>Status <select name="status" defaultValue={report.status}>
                <option value="new">New</option><option value="reviewing">Reviewing</option>
                <option value="resolved">Resolved</option><option value="ignored">Ignored</option>
              </select></label>
              <button className="button">Save status</button>
            </form>
          </article>)}
    </section>
    <section className="panel stack"><h2>Operational safeguards</h2><p>Changes to production secrets, deployment configuration and Stripe account settings require separate provider access. This page never exposes credentials.</p></section>
  </main>;
}
