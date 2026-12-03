import { z } from "zod";
import { requireOwner } from "@/lib/owner/auth";
import { saveDashboardPreferences } from "./actions";

export const dynamic = "force-dynamic";
export const metadata = { title: "Owner · Dashboard preferences", robots: { index: false, follow: false } };

const schema=z.object({
  hidden_widgets:z.array(z.string()),
  default_days:z.number().int(),
  pinned_paths:z.array(z.string()),
  updated_at:z.string().nullable(),
});
const widgets=[
  ["accounts","Registered account and profile metrics"],
  ["profiles","Profile inventory metrics"],
  ["views","Profile view metric"],
  ["clicks","Link click metric"],
  ["alerts","Attention required queue"],
  ["activity","Recent Owner activity timeline"],
  ["recent_profiles","Recently created profiles"],
  ["community","Discord and Yapper summary"],
] as const;
const destinations=[
  ["/owner/users","User management"],
  ["/owner/profiles","Profile management"],
  ["/owner/moderation","Moderation"],
  ["/owner/support","Support inbox"],
  ["/owner/discord","Discord control"],
  ["/owner/yapper","Yapper control"],
  ["/owner/analytics","Analytics"],
  ["/owner/revenue","Financial centre"],
  ["/owner/infrastructure","Infrastructure centre"],
  ["/owner/features","Feature management"],
  ["/owner/automations","Automation engine"],
] as const;
const messages:Record<string,string>={
  saved:"Dashboard preferences saved and audited.",
  failed:"Preferences could not be saved. Confirm Owner MFA and review the audit log.",
  invalid:"One or more preference values are invalid.",
};

export default async function OwnerPreferencesPage({searchParams}:{searchParams:Promise<{result?:string}>}) {
  const {client}=await requireOwner();
  const [result,params]=await Promise.all([
    client.rpc("owner_dashboard_preferences_get"),
    searchParams,
  ]);
  const parsed=schema.safeParse(result.data);
  const preferences=parsed.success?parsed.data:{hidden_widgets:[],default_days:30,pinned_paths:[],updated_at:null};
  const message=params.result?messages[params.result]:null;

  return <main className="owner-operations-page stack">
    <header className="owner-operations-hero">
      <div><p className="eyebrow">WORKSPACE / PERSONAL SETTINGS</p><h1>Dashboard preferences</h1>
        <p className="muted">Choose which overview modules appear, set the default analytics window and pin frequently used Owner destinations.</p></div>
    </header>
    {message&&<p className="owner-status-alert" role="status">{message}</p>}
    {result.error||!parsed.success?<p role="alert">Dashboard preferences are unavailable. The dashboard will use its default layout.</p>:null}
    <form action={saveDashboardPreferences} className="panel stack">
      <section className="stack">
        <h2>Dashboard modules</h2>
        <p className="muted">Tick a module to hide it from the Owner homepage. The underlying page and its data remain available.</p>
        <div className="owner-preference-check-list">
          {widgets.map(([key,label])=><label key={key}><input type="checkbox" name="hiddenWidgets" value={key} defaultChecked={preferences.hidden_widgets.includes(key)}/><span>{label}</span></label>)}
        </div>
      </section>
      <section className="stack">
        <h2>Default analytics range</h2>
        <label className="owner-preference-inline">Dashboard activity window
          <select name="defaultDays" defaultValue={String(preferences.default_days)}>
            <option value="7">Last 7 days</option><option value="30">Last 30 days</option><option value="90">Last 90 days</option>
          </select>
        </label>
      </section>
      <section className="stack">
        <h2>Pinned destinations</h2>
        <p className="muted">Select up to eight internal Owner pages to surface as shortcuts on the dashboard. Only approved internal destinations can be saved.</p>
        <div className="owner-preference-check-list">
          {destinations.map(([path,label])=><label key={path}><input type="checkbox" name="pinnedPaths" value={path} defaultChecked={preferences.pinned_paths.includes(path)}/><span>{label}</span></label>)}
        </div>
      </section>
      <label className="owner-preference-inline">Reason for this preference change
        <input name="reason" minLength={8} maxLength={500} required placeholder="e.g. Keep the Owner homepage focused on daily operations"/>
      </label>
      <button className="button primary" type="submit">Save dashboard preferences (MFA required)</button>
      <p className="owner-dashboard-footnote">Preferences are private to your authenticated Owner account. They do not change platform settings, feature access or permissions.</p>
    </form>
  </main>;
}
