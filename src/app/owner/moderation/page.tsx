import {z} from "zod";
import Link from "next/link";
import {requireOwner} from "@/lib/owner/auth";
import {changeCaseStatus,triageReport,reviewModerationAppeal,blockModeratedProfile,unblockModeratedProfile,takeDownModeratedGalleryImage} from "../actions";
const casesSchema=z.array(z.object({id:z.uuid(),target_id:z.uuid().nullable(),category:z.string(),status:z.string(),reason:z.string(),created_at:z.string(),updated_at:z.string()}));
const reportsSchema=z.array(z.object({id:z.uuid(),reporter_id:z.uuid(),profile_id:z.uuid(),username:z.string(),category:z.string(),reason:z.string(),case_id:z.uuid().nullable(),guestbook_entry_id:z.uuid().nullable(),created_at:z.string()}));
const appealsSchema=z.array(z.object({id:z.uuid(),case_id:z.uuid(),user_id:z.uuid(),reason:z.string(),status:z.string(),response:z.string().nullable(),created_at:z.string(),reviewed_at:z.string().nullable()}));
export default async function Moderation({searchParams}:{searchParams:Promise<{admin?:string;q?:string;view?:string}>}) {
 const {client}=await requireOwner();
 const [casesResult,reportsResult,appealsResult]=await Promise.all([
  client.rpc("owner_cases",{p_limit:50}),
  client.rpc("owner_reports",{p_limit:50}),
  client.rpc("owner_appeals",{p_limit:50}),
 ]);
 const cases=casesSchema.safeParse(casesResult.data);
 const reports=reportsSchema.safeParse(reportsResult.data);
 const appeals=appealsSchema.safeParse(appealsResult.data);
 const params=await searchParams;
 const message=params.admin;
 const query=(params.q??"").trim().slice(0,120).toLowerCase();
 const view=["open","closed","appeals"].includes(params.view??"")?params.view!:"all";
 const visibleReports=reports.success?reports.data.filter(r=>!query||[r.username,r.category,r.reason,r.id].join(" ").toLowerCase().includes(query)):[];
 const visibleCases=cases.success?cases.data.filter(c=>{
  const matches=!query||[c.category,c.status,c.reason,c.id,c.target_id??""].join(" ").toLowerCase().includes(query);
  return matches&&(view==="all"||view==="appeals"||(view==="open"?!["closed","appealed"].includes(c.status):["closed","appealed"].includes(c.status)));
 }):[];
 const visibleAppeals=appeals.success?appeals.data.filter(a=>!query||[a.status,a.reason,a.case_id,a.user_id].join(" ").toLowerCase().includes(query)):[];
 const casesWithProfiles=new Set(reports.success?reports.data.filter(r=>r.case_id).map(r=>r.case_id):[]);
 return <main className="stack"><h1>Moderation & appeals</h1><p className="muted">Review verified user reports, investigate cases, control public profile visibility, and review appeals. Owner enforcement requires MFA.</p>
 {message&&<p role="status">Result: {message==="denied"?"Action rejected. Check MFA, case status and input.":message}</p>}
 <section className="owner-dashboard-metrics" aria-label="Moderation queue summary">
  <article className="owner-dashboard-metric"><span>New reports returned</span><strong>{reports.success?reports.data.length.toLocaleString("en-GB"):"Unavailable"}</strong><small>Latest Owner report query</small></article>
  <article className="owner-dashboard-metric"><span>Open cases returned</span><strong>{cases.success?cases.data.filter(c=>!["closed","appealed"].includes(c.status)).length.toLocaleString("en-GB"):"Unavailable"}</strong><small>Current case states</small></article>
  <article className="owner-dashboard-metric"><span>Pending appeals returned</span><strong>{appeals.success?appeals.data.filter(a=>!["accepted","rejected"].includes(a.status)).length.toLocaleString("en-GB"):"Unavailable"}</strong><small>Awaiting review</small></article>
</section>
<form action="/owner/moderation" className="owner-global-search-form" role="search">
  <label htmlFor="moderation-search">Search reports, cases and appeals</label>
  <input id="moderation-search" name="q" type="search" maxLength={120} defaultValue={params.q??""} placeholder="Username, case ID, category or reason…"/>
  <select name="view" defaultValue={view} aria-label="Case filter"><option value="all">All cases</option><option value="open">Open cases</option><option value="closed">Closed / appealed cases</option><option value="appeals">Appeal focus</option></select>
  <button className="button primary" type="submit">Filter</button>
</form>
<section className="stack"><h2>Incoming profile reports ({reports.success?visibleReports.length:"Unavailable"})</h2>
 {reportsResult.error||!reports.success?<p role="alert">Reports unavailable.</p>:reports.data.length===0?<p>No reports yet.</p>:visibleReports.map(r=><div className="panel stack" key={r.id}>
  <h3>{r.category}: @{r.username}</h3><p>{r.reason}</p>{r.guestbook_entry_id&&<p className="muted">Reported Guestbook entry: {r.guestbook_entry_id}</p>}<p className="muted">Submitted {new Date(r.created_at).toLocaleString("en-GB")} · {r.id}</p>
  <Link href={"/"+r.username}>View public profile</Link>
  {r.case_id?<p>Linked case {r.case_id}</p>:<form action={triageReport} className="stack"><input type="hidden" name="report" value={r.id}/>
   <label>Review note<input name="reason" minLength={8} maxLength={500} required/></label>
   <button className="button">Open linked moderation case</button></form>}
 </div>)}</section>
 <section className="stack"><h2>Moderation cases ({cases.success?visibleCases.length:"Unavailable"})</h2>
 {casesResult.error||!cases.success?<p role="alert">Cases unavailable.</p>:cases.data.length===0?<p>No cases yet.</p>:visibleCases.map(c=><div className="panel stack" key={c.id}>
  <h3>{c.category} · {c.status}</h3><p>{c.reason}</p><p className="muted">Case {c.id} · {new Date(c.created_at).toLocaleString("en-GB")}</p>
  {c.target_id&&<Link href={"/owner/users/"+c.target_id}>Affected account</Link>}
  <form action={changeCaseStatus} className="stack"><input type="hidden" name="id" value={c.id}/>
   <label>Case status<select name="status" defaultValue={c.status}>{["open","review","actioned","closed","appealed"].map(s=><option key={s} value={s}>{s}</option>)}</select></label>
   <label>Reason<input name="reason" required minLength={8} maxLength={500}/></label><button className="button">Update case</button>
  </form>
  {casesWithProfiles.has(c.id)&&<>
   <form action={blockModeratedProfile} className="stack"><input type="hidden" name="case" value={c.id}/>
    <label>Reason to hide public profile<input name="reason" minLength={8} maxLength={500} required/></label><button className="button">Hide public profile</button>
   </form>
   <form action={unblockModeratedProfile} className="stack"><input type="hidden" name="case" value={c.id}/>
    <label>Reason to reinstate profile<input name="reason" minLength={8} maxLength={500} required/></label><button className="button">Reinstate public profile</button>
   </form>
   <form action={takeDownModeratedGalleryImage} className="stack"><input type="hidden" name="case" value={c.id}/>
    <label>Gallery image UUID<input name="image" maxLength={36} required/></label>
    <label>Media takedown reason<input name="reason" minLength={8} maxLength={500} required/></label><button className="button">Block reported gallery image</button>
   </form>
  </>}
 </div>)}</section>
 <section className="stack"><h2>Appeals ({appeals.success?visibleAppeals.length:"Unavailable"})</h2>
 {appealsResult.error||!appeals.success?<p role="alert">Appeals unavailable.</p>:appeals.data.length===0?<p>No appeals yet.</p>:visibleAppeals.map(a=><div className="panel stack" key={a.id}>
  <h3>Appeal · {a.status}</h3><p>{a.reason}</p><p className="muted">Case {a.case_id} · {new Date(a.created_at).toLocaleString("en-GB")}</p>
  <Link href={"/owner/users/"+a.user_id}>Appellant</Link>
  {a.response&&<p>Last response: {a.response}</p>}
  {!["accepted","rejected"].includes(a.status)&&<form action={reviewModerationAppeal} className="stack">
   <input type="hidden" name="appeal" value={a.id}/>
   <label>Decision<select name="status"><option value="review">Under review</option><option value="accepted">Accept</option><option value="rejected">Reject</option></select></label>
   <label>Decision explanation<textarea name="response" minLength={8} maxLength={1000} required/></label>
   <button className="button">Record appeal decision</button>
  </form>}
 </div>)}</section>
 </main>;
}
