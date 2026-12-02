import Link from "next/link";
import { z } from "zod";
import { requireOwner } from "@/lib/owner/auth";

export const dynamic = "force-dynamic";
export const metadata = { title: "Owner · Platform analytics", robots: { index: false, follow: false } };

const overviewSchema = z.object({
  accounts: z.number().int().nonnegative(),
  profiles: z.number().int().nonnegative(),
  published: z.number().int().nonnegative(),
  owners: z.number().int().nonnegative(),
});
const daysSchema = z.array(z.object({
  day: z.string(),
  views: z.number().int().nonnegative(),
  clicks: z.number().int().nonnegative(),
}));

const number = (value: number) => value.toLocaleString("en-GB");
const date = (value: string) => new Intl.DateTimeFormat("en-GB", {
  day: "numeric", month: "short", timeZone: "UTC",
}).format(new Date(value + "T00:00:00Z"));

export default async function PlatformAnalytics({ searchParams }: {
  searchParams: Promise<{ days?: string | string[] }>;
}) {
  const params = await searchParams;
  const rawDays = Array.isArray(params.days) ? params.days[0] : params.days;
  const parsedDays = Number(rawDays ?? "30");
  const days = [7, 30, 90].includes(parsedDays) ? parsedDays : 30;
  const { client } = await requireOwner();
  const [overviewResult, activityResult] = await Promise.all([
    client.rpc("owner_overview"),
    client.rpc("owner_analytics_days", { p_days: days }),
  ]);
  const overview = overviewSchema.safeParse(overviewResult.data);
  const activity = daysSchema.safeParse(activityResult.data);
  const daily = activity.success ? [...activity.data].reverse() : [];
  const totals = daily.reduce((sum, item) => ({
    views: sum.views + item.views,
    clicks: sum.clicks + item.clicks,
  }), { views: 0, clicks: 0 });
  const peak = Math.max(1, ...daily.map((item) => item.views));
  const average = daily.length ? Math.round(totals.views / daily.length) : 0;

  return <main className="owner-analytics-page stack">
    <header className="owner-operations-hero">
      <div>
        <p className="eyebrow">INSIGHTS / PLATFORM</p>
        <h1>Platform analytics</h1>
        <p className="muted">Aggregate account and profile activity. View and click totals are events, not distinct people.</p>
      </div>
      <div className="actions">
        <Link className="button" href="/owner/users">Account inventory</Link>
        <Link className="button" href="/owner/profiles">Profile inventory</Link>
      </div>
    </header>

    {overviewResult.error || !overview.success
      ? <p role="alert">Platform overview metrics are unavailable. The source did not return a valid response.</p>
      : <section className="owner-dashboard-metrics" aria-label="Platform totals">
          <article className="owner-dashboard-metric"><span>Registered accounts</span><strong>{number(overview.data.accounts)}</strong><small>All registered accounts</small></article>
          <article className="owner-dashboard-metric"><span>Creator profiles</span><strong>{number(overview.data.profiles)}</strong><small>{number(overview.data.published)} published</small></article>
          <article className="owner-dashboard-metric"><span>Published profiles</span><strong>{number(overview.data.published)}</strong><small>Current published inventory</small></article>
          <article className="owner-dashboard-metric"><span>Platform Owners</span><strong>{number(overview.data.owners)}</strong><small>Private Owner registry count</small></article>
        </section>}

    <section className="panel stack">
      <div className="owner-section-heading">
        <div><p className="eyebrow">PROFILE ACTIVITY</p><h2>Views and link clicks</h2></div>
        <form action="/owner/analytics" className="owner-analytics-range">
          <label htmlFor="owner-analytics-days">Date range</label>
          <select id="owner-analytics-days" name="days" defaultValue={String(days)}>
            <option value="7">Last 7 days</option>
            <option value="30">Last 30 days</option>
            <option value="90">Last 90 days</option>
          </select>
          <button className="button button-small" type="submit">Apply</button>
        </form>
      </div>
      {activityResult.error || !activity.success
        ? <p role="alert">Daily activity is unavailable. No zero-value chart has been substituted.</p>
        : <>
            <div className="owner-analytics-summary">
              <article><span>Total profile views</span><strong>{number(totals.views)}</strong></article>
              <article><span>Total link clicks</span><strong>{number(totals.clicks)}</strong></article>
              <article><span>Average daily views</span><strong>{number(average)}</strong></article>
              <article><span>Days returned</span><strong>{number(daily.length)}</strong></article>
            </div>
            {daily.length === 0
              ? <p className="muted">No daily profile activity was returned for this range.</p>
              : <div className="owner-analytics-chart" role="img" aria-label={"Daily profile views over " + days + " days. Values are also listed in the table below."}>
                  {daily.map((item) => <div className="owner-analytics-chart-row" key={item.day}>
                    <time dateTime={item.day}>{date(item.day)}</time>
                    <div className="owner-analytics-track"><span style={{ width: Math.max(1, item.views / peak * 100) + "%" }}/></div>
                    <strong>{number(item.views)}</strong>
                  </div>)}
                </div>}
            <div className="owner-profiles-list">
              <table>
                <caption className="owner-analytics-caption">Daily aggregated profile activity · UTC</caption>
                <thead><tr><th scope="col">Day (UTC)</th><th scope="col">Views</th><th scope="col">Link clicks</th></tr></thead>
                <tbody>{daily.map((item) => <tr key={item.day}>
                  <th scope="row">{item.day}</th><td>{number(item.views)}</td><td>{number(item.clicks)}</td>
                </tr>)}</tbody>
                <tfoot><tr><th scope="row">Total</th><td>{number(totals.views)}</td><td>{number(totals.clicks)}</td></tr></tfoot>
              </table>
            </div>
          </>}
      <p className="owner-dashboard-footnote">These are aggregate event counts. A reload may create another view; the figures do not identify unique visitors. Daily history follows each profile’s retention window, so a longer range can contain fewer returned days.</p>
    </section>

    <section className="panel stack">
      <div><p className="eyebrow">DATA DEFINITIONS</p><h2>How to read these figures</h2></div>
      <p>Profile views count eligible published profile render events. Link clicks count eligible published-link events. They are not deduplicated into unique people.</p>
      <p>Core analytics avoids persistent browser or cross-profile visitor identifiers. Country breakdowns are separately opt-in and are not shown in this aggregate Owner overview.</p>
      <p className="owner-dashboard-footnote">This page does not report Stripe revenue or subscription MRR as those require separate billing-ledger reconciliation. Use <Link href="/studio/billing-diagnostics">billing diagnostics</Link> for provider-side payment checks.</p>
    </section>
  </main>;
}
