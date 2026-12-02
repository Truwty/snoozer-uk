import { requireOwner } from "@/lib/owner/auth";
import { storageAdmin } from "@/lib/supabase";
import {
  createStatusIncident,
  createStatusMaintenance,
  setStatusComponentEnabled,
  updateStatusIncident,
  updateStatusMaintenance,
} from "./actions";
import "./owner-status.css";

export const dynamic = "force-dynamic";
export const metadata = { title: "Owner · Status management", robots: { index: false, follow: false } };

function formatDate(value: string | null) {
  if (!value) return "—";
  return new Intl.DateTimeFormat("en-GB", {
    dateStyle: "medium",
    timeStyle: "short",
    timeZone: "Europe/London",
  }).format(new Date(value));
}

function statusMessage(result?: string) {
  const messages: Record<string, string> = {
    updated: "Status configuration updated.",
    incident_created: "Incident published.",
    incident_updated: "Incident update published.",
    maintenance_created: "Maintenance window published.",
    maintenance_updated: "Maintenance window updated.",
    mfa_required: "Verified Owner MFA (AAL2) is required for this action.",
    invalid: "The submitted information is invalid. Check the fields and try again.",
    failed: "The change could not be saved. No successful update was confirmed.",
  };
  return result ? messages[result] ?? "The requested action was not completed." : "";
}

export default async function OwnerStatusPage({
  searchParams,
}: {
  searchParams: Promise<{ result?: string }>;
}) {
  await requireOwner();
  const admin = storageAdmin();
  const params = await searchParams;

  const [componentsResult, incidentsResult, incidentComponentsResult, maintenanceResult, maintenanceComponentsResult, probesResult, auditResult] = await Promise.all([
    admin.from("status_components").select("id,name,group_key,description,enabled,monitor_interval_seconds,sort_order").order("sort_order", { ascending: true }),
    admin.from("status_incidents").select("id,title,severity,status,description,source,started_at,resolved_at").order("started_at", { ascending: false }).limit(30),
    admin.from("status_incident_components").select("incident_id,component_id"),
    admin.from("status_maintenance_windows").select("id,title,starts_at,ends_at,status").order("starts_at", { ascending: false }).limit(20),
    admin.from("status_maintenance_components").select("maintenance_id,component_id"),
    admin.from("status_probe_results").select("id,component_id,state,checked_at,latency_ms,http_status,error_code,source").order("checked_at", { ascending: false }).limit(35),
    admin.from("status_admin_audit").select("id,actor_id,action,entity_type,entity_id,summary,created_at").order("created_at", { ascending: false }).limit(30),
  ]);

  const failed = [
    componentsResult.error, incidentsResult.error, incidentComponentsResult.error,
    maintenanceResult.error, maintenanceComponentsResult.error, probesResult.error, auditResult.error,
  ].some(Boolean);
  const components = componentsResult.data ?? [];
  const componentNames = new Map(components.map((item) => [item.id, item.name]));
  const incidentComponentMap = new Map<string, string[]>();
  for (const item of incidentComponentsResult.data ?? []) {
    const list = incidentComponentMap.get(item.incident_id) ?? [];
    list.push(componentNames.get(item.component_id) ?? item.component_id);
    incidentComponentMap.set(item.incident_id, list);
  }
  const maintenanceComponentMap = new Map<string, string[]>();
  for (const item of maintenanceComponentsResult.data ?? []) {
    const list = maintenanceComponentMap.get(item.maintenance_id) ?? [];
    list.push(componentNames.get(item.component_id) ?? item.component_id);
    maintenanceComponentMap.set(item.maintenance_id, list);
  }
  const incidents = incidentsResult.data ?? [];
  const maintenance = maintenanceResult.data ?? [];
  const probes = probesResult.data ?? [];
  const audit = auditResult.data ?? [];
  const resultText = statusMessage(params.result);

  return <main className="stack owner-status-page">
    <header className="owner-status-heading">
      <div>
        <p className="muted">PLATFORM OPERATIONS / PUBLIC STATUS</p>
        <h1>Status management</h1>
        <p className="muted">Manage public components, incident communications, maintenance windows and monitoring diagnostics.</p>
      </div>
      <a className="button" href="https://status.snoozer.uk/" target="_blank" rel="noopener noreferrer">Open public status ↗</a>
    </header>

    {resultText && <p className={["failed", "invalid", "mfa_required"].includes(params.result ?? "") ? "owner-status-alert is-error" : "owner-status-alert"} role={["failed", "invalid", "mfa_required"].includes(params.result ?? "") ? "alert" : "status"}>{resultText}</p>}
    {failed ? <section className="panel stack"><h2>Monitoring data unavailable</h2><p role="alert">One or more status tables could not be loaded. Apply the Status 2.0 database migrations and check Owner System diagnostics.</p></section> : <>
      <section className="owner-status-metrics">
        <article className="panel"><span>Configured components</span><strong>{components.length}</strong></article>
        <article className="panel"><span>Enabled components</span><strong>{components.filter((item) => item.enabled).length}</strong></article>
        <article className="panel"><span>Active incidents</span><strong>{incidents.filter((item) => item.status !== "resolved").length}</strong></article>
        <article className="panel"><span>Active maintenance</span><strong>{maintenance.filter((item) => item.status === "in_progress").length}</strong></article>
      </section>

      <section className="panel stack">
        <div className="owner-status-section-heading"><div><h2>Monitored components</h2><p className="muted">Disabled components are hidden from the public summary. Enabling a component resumes its next scheduled probe.</p></div></div>
        <div className="owner-status-component-list">
          {components.map((component) => {
            const latest = probes.find((probe) => probe.component_id === component.id);
            return <article className="owner-status-component" key={component.id}>
              <div className="owner-status-component-copy">
                <strong>{component.name}</strong>
                <span>{component.description}</span>
                <small>{component.group_key} · every {component.monitor_interval_seconds / 60} minutes · {latest?.state ?? "Awaiting first probe"} · {latest ? formatDate(latest.checked_at) : "No probe recorded"}</small>
              </div>
              <form action={setStatusComponentEnabled}>
                <input type="hidden" name="component" value={component.id}/>
                <input type="hidden" name="enabled" value={component.enabled ? "false" : "true"}/>
                <button className="button button-small" type="submit">{component.enabled ? "Disable" : "Enable"}</button>
              </form>
            </article>;
          })}
        </div>
      </section>

      <section className="panel stack">
        <div className="owner-status-section-heading"><div><h2>Create an incident</h2><p className="muted">Manually publish an incident affecting one or more monitored components. Publishing requires verified Owner MFA.</p></div></div>
        <form action={createStatusIncident} className="owner-status-form stack">
          <label>Incident title<input name="title" minLength={6} maxLength={160} required placeholder="e.g. Profile pages loading slowly"/></label>
          <label>Public description<textarea name="description" minLength={10} maxLength={2000} rows={3} required placeholder="Explain what visitors are experiencing and what Snoozer is doing."/></label>
          <div className="owner-status-form-grid">
            <label>Severity<select name="severity" defaultValue="major"><option value="minor">Minor</option><option value="major">Major</option><option value="critical">Critical</option></select></label>
            <fieldset><legend>Affected components</legend><div className="owner-status-checks">
              {components.filter((item) => item.enabled).map((component) => <label key={component.id}><input type="checkbox" name="components" value={component.id}/>{component.name}</label>)}
            </div></fieldset>
          </div>
          <button className="button" type="submit">Publish incident</button>
        </form>
      </section>

      <section className="panel stack">
        <div className="owner-status-section-heading"><div><h2>Incident management</h2><p className="muted">Update the public incident stage and publish a chronological communication.</p></div></div>
        {incidents.length ? incidents.map((incident) => <article className="owner-status-record" key={incident.id}>
          <div><strong>{incident.title}</strong><span>{incident.severity} · {incident.status} · {incident.source} · {formatDate(incident.started_at)}</span><small>{(incidentComponentMap.get(incident.id) ?? []).join(" · ") || "No component linked"}</small></div>
          {incident.status !== "resolved" && <form action={updateStatusIncident} className="owner-status-form stack">
            <input type="hidden" name="incident" value={incident.id}/>
            <div className="owner-status-form-grid">
              <label>Stage<select name="status" defaultValue={incident.status}><option value="investigating">Investigating</option><option value="identified">Identified</option><option value="monitoring">Monitoring</option><option value="resolved">Resolved</option></select></label>
              <label>Severity<select name="severity" defaultValue={incident.severity}><option value="minor">Minor</option><option value="major">Major</option><option value="critical">Critical</option></select></label>
            </div>
            <label>Public update<textarea name="message" minLength={3} maxLength={2000} rows={2} required placeholder="Write the update visitors will see."/></label>
            <button className="button button-small" type="submit">Publish update</button>
          </form>}
        </article>) : <p className="muted">No incidents have been recorded.</p>}
      </section>

      <section className="panel stack">
        <div className="owner-status-section-heading"><div><h2>Schedule maintenance</h2><p className="muted">Start and end times are interpreted in Europe/London, including daylight-saving changes.</p></div></div>
        <form action={createStatusMaintenance} className="owner-status-form stack">
          <label>Maintenance title<input name="title" minLength={6} maxLength={160} required placeholder="e.g. Database maintenance"/></label>
          <label>Public description<textarea name="description" minLength={10} maxLength={2000} rows={3} required placeholder="Explain the planned work and any expected impact."/></label>
          <div className="owner-status-form-grid">
            <label>Starts (Europe/London)<input name="startsAt" type="datetime-local" required/></label>
            <label>Ends (Europe/London)<input name="endsAt" type="datetime-local" required/></label>
          </div>
          <fieldset><legend>Affected components</legend><div className="owner-status-checks">
            {components.filter((item) => item.enabled).map((component) => <label key={component.id}><input type="checkbox" name="components" value={component.id}/>{component.name}</label>)}
          </div></fieldset>
          <button className="button" type="submit">Publish maintenance</button>
        </form>
      </section>

      <section className="panel stack">
        <div className="owner-status-section-heading"><div><h2>Maintenance management</h2><p className="muted">Complete or cancel existing maintenance windows.</p></div></div>
        {maintenance.length ? maintenance.map((item) => <article className="owner-status-record" key={item.id}>
          <div><strong>{item.title}</strong><span>{item.status} · {formatDate(item.starts_at)} – {formatDate(item.ends_at)}</span><small>{(maintenanceComponentMap.get(item.id) ?? []).join(" · ") || "No component linked"}</small></div>
          {(item.status === "scheduled" || item.status === "in_progress") && <form action={updateStatusMaintenance} className="owner-status-inline-form">
            <input type="hidden" name="maintenance" value={item.id}/>
            <select name="status" defaultValue={item.status === "scheduled" ? "in_progress" : "completed"}>
              {item.status === "scheduled" && <option value="in_progress">Start now</option>}
              <option value="completed">Complete</option><option value="cancelled">Cancel</option>
            </select>
            <button className="button button-small" type="submit">Save</button>
          </form>}
        </article>) : <p className="muted">No maintenance windows have been created.</p>}
      </section>

      <section className="panel stack">
        <div className="owner-status-section-heading"><div><h2>Recent monitoring diagnostics</h2><p className="muted">Private probe metadata only. Response bodies, credentials and account data are never stored.</p></div></div>
        <div className="owner-status-table-wrap"><table className="owner-status-table">
          <thead><tr><th>Component</th><th>Result</th><th>Response</th><th>HTTP</th><th>Source</th><th>Checked</th></tr></thead>
          <tbody>{probes.map((probe) => <tr key={probe.id}>
            <td>{componentNames.get(probe.component_id) ?? probe.component_id}</td>
            <td><span className={"owner-status-state state-" + probe.state}>{probe.state}</span>{probe.error_code && <small>{probe.error_code}</small>}</td>
            <td>{probe.latency_ms == null ? "—" : probe.latency_ms + " ms"}</td>
            <td>{probe.http_status ?? "—"}</td><td>{probe.source}</td><td>{formatDate(probe.checked_at)}</td>
          </tr>)}</tbody>
        </table></div>
      </section>

      <section className="panel stack">
        <div className="owner-status-section-heading"><div><h2>Status administration audit</h2><p className="muted">Most recent Owner changes to components, incidents and maintenance.</p></div></div>
        {audit.length ? <div className="owner-status-audit-list">{audit.map((entry) => <article key={entry.id}>
          <div><strong>{entry.summary}</strong><span>{entry.action} · {entry.actor_id}</span></div>
          <time>{formatDate(entry.created_at)}</time>
        </article>)}</div> : <p className="muted">No Owner status changes recorded.</p>}
      </section>
    </>}
  </main>;
}
