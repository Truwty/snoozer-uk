"use client";

import { useState, type ReactNode } from "react";
import Link from "next/link";
import { AnalyticsCampaigns } from "@/components/analytics-campaigns";
import { AnalyticsChart } from "@/components/analytics-chart";
import {
  analyticsMetricChange,
  analyticsV2RangeLabel,
  clicksPer100Views,
  fillAnalyticsV2Days,
  generateAnalyticsV2Insights,
  type AnalyticsV2Range,
  type AnalyticsV2Snapshot,
} from "@/lib/analytics-v2";

type Campaign = { id: string; label: string; active: boolean };
type TabId = "overview" | "performance" | "links" | "campaigns" | "traffic" | "reports";

const tabs: Array<{ id: TabId; label: string }> = [
  { id: "overview", label: "Overview" },
  { id: "performance", label: "Performance" },
  { id: "links", label: "Links" },
  { id: "campaigns", label: "Campaigns" },
  { id: "traffic", label: "Traffic" },
  { id: "reports", label: "Reports" },
];

const sourceLabels: Record<string, string> = {
  direct: "Direct",
  search: "Search engines",
  social: "Social media",
  video: "Video platforms",
  developer: "Developer sites",
  email: "Email",
  other: "Other websites",
};

const deviceLabels: Record<string, string> = {
  desktop: "Desktop",
  mobile: "Mobile",
  tablet: "Tablet",
  unknown: "Unknown",
};

function number(value: number) {
  return value.toLocaleString("en-GB");
}

function percentage(value: number) {
  return value.toLocaleString("en-GB", { maximumFractionDigits: 1 }) + "%";
}

function ExportLink({ profile, range, breakdown, label }: {
  profile: string;
  range: AnalyticsV2Range;
  breakdown: string;
  label: string;
}) {
  const href = "/api/v1/analytics/export?profile=" + encodeURIComponent(profile)
    + "&breakdown=" + encodeURIComponent(breakdown)
    + "&range=" + encodeURIComponent(range);
  return <a className="analytics-v2-export-link" href={href}>{label} <span aria-hidden="true">↓</span></a>;
}

function Metric({ title, value, previous, note }: {
  title: string;
  value: string;
  previous?: number | null;
  note: string;
}) {
  const delta = previous === undefined ? null : analyticsMetricChange(Number(value.replace(/[^0-9.-]/g, "")) || 0, previous);
  return <article className="analytics-v2-metric">
    <span>{title}</span>
    <strong>{value}</strong>
    <small>{delta ? delta.label : note}</small>
  </article>;
}

function Comparison({ current, previous }: { current: number; previous: number | null }) {
  const change = analyticsMetricChange(current, previous);
  return <span className={"analytics-v2-change analytics-v2-change--" + change.direction}>
    {change.label}
  </span>;
}

function RankingRows({ rows, total, hasComparison }: {
  rows: Array<{ label: string; views: number; clicks: number; previousViews: number; previousClicks: number }>;
  total: number;
  hasComparison: boolean;
}) {
  if (!rows.length) return <p className="analytics-v2-empty">No recorded activity in this period yet.</p>;
  return <ol className="analytics-v2-ranking">
    {rows.map((row) => <li key={row.label}>
      <div className="analytics-v2-ranking-copy">
        <strong>{row.label}</strong>
        <span>{number(row.views)} views · {number(row.clicks)} clicks</span>
        {hasComparison && <small>Previous: {number(row.previousViews)} views · {number(row.previousClicks)} clicks</small>}
      </div>
      <div className="analytics-v2-bar" aria-label={percentage(total > 0 ? row.views / total * 100 : 0)}>
        <span style={{ width: Math.max(0, Math.min(100, total > 0 ? row.views / total * 100 : 0)) + "%" }} />
      </div>
    </li>)}
  </ol>;
}

export function AnalyticsDashboardV2({
  snapshot,
  range,
  profile,
  username,
  campaigns,
  pageUrl,
  countryMap,
}: {
  snapshot: AnalyticsV2Snapshot;
  range: AnalyticsV2Range;
  profile: string;
  username: string;
  campaigns: Campaign[];
  pageUrl: string;
  countryMap?: ReactNode;
}) {
  const [activeTab, setActiveTab] = useState<TabId>("overview");
  const [linkSearch, setLinkSearch] = useState("");
  const [linkSort, setLinkSort] = useState<"clicks" | "label">("clicks");
  const [campaignSearch, setCampaignSearch] = useState("");
  const [campaignSort, setCampaignSort] = useState<"views" | "clicks" | "label">("views");
  const { totals, meta } = snapshot;
  const daily = fillAnalyticsV2Days(snapshot);
  const insights = generateAnalyticsV2Insights(snapshot);
  const averageViews = totals.period_days > 0 ? totals.current_views / totals.period_days : 0;
  const interactionRate = clicksPer100Views(totals.current_clicks, totals.current_views);

  const sourceTotals = new Map<string, { views: number; clicks: number; previousViews: number; previousClicks: number }>();
  const deviceTotals = new Map<string, { views: number; clicks: number; previousViews: number; previousClicks: number }>();
  for (const row of snapshot.traffic) {
    const source = sourceTotals.get(row.source) ?? { views: 0, clicks: 0, previousViews: 0, previousClicks: 0 };
    source.views += row.views;
    source.clicks += row.clicks;
    source.previousViews += row.previous_views;
    source.previousClicks += row.previous_clicks;
    sourceTotals.set(row.source, source);
    const device = deviceTotals.get(row.device) ?? { views: 0, clicks: 0, previousViews: 0, previousClicks: 0 };
    device.views += row.views;
    device.clicks += row.clicks;
    device.previousViews += row.previous_views;
    device.previousClicks += row.previous_clicks;
    deviceTotals.set(row.device, device);
  }
  const sources = [...sourceTotals.entries()]
    .map(([key, value]) => ({ label: sourceLabels[key] ?? key, ...value }))
    .sort((a, b) => b.views - a.views || b.clicks - a.clicks);
  const devices = [...deviceTotals.entries()]
    .map(([key, value]) => ({ label: deviceLabels[key] ?? key, ...value }))
    .sort((a, b) => b.views - a.views || b.clicks - a.clicks);
  const topCampaigns = [...snapshot.campaigns]
    .filter((row) => row.label.toLowerCase().includes(campaignSearch.trim().toLowerCase()))
    .sort((a, b) => campaignSort === "label"
      ? a.label.localeCompare(b.label)
      : campaignSort === "clicks"
        ? b.clicks - a.clicks || b.views - a.views
        : b.views - a.views || b.clicks - a.clicks);
  const topLinks = [...snapshot.links]
    .filter((row) => (row.label + " " + row.url).toLowerCase().includes(linkSearch.trim().toLowerCase()))
    .sort((a, b) => linkSort === "label"
      ? a.label.localeCompare(b.label) || a.url.localeCompare(b.url)
      : b.clicks - a.clicks || a.label.localeCompare(b.label));
  const linkTotal = snapshot.links.reduce((sum, row) => sum + row.clicks, 0);
  const rangeLabel = analyticsV2RangeLabel(range);
  const requestedDays = range === "all" ? null : Number(range.slice(0, -1));
  const availableDaysLimited = requestedDays !== null && totals.period_days < requestedDays;

  return <div className="analytics-v2">
    <section className="analytics-v2-toolbar" aria-label="Analytics filters">
      <div>
        <span className="analytics-v2-eyebrow">REPORTING PERIOD</span>
        <strong>{rangeLabel}</strong>
        <small>{meta.range_start} to {meta.range_end} · UTC</small>
        {availableDaysLimited && <small role="status">This report covers {number(totals.period_days)} calendar days within your {number(meta.retention_days)}-day plan retention and profile activation history.</small>}
      </div>
      <form action="/studio/analytics" method="get" className="analytics-v2-range-form">
        <input type="hidden" name="profile" value={profile} />
        <label htmlFor="analytics-v2-range">Date range</label>
        <select id="analytics-v2-range" name="range" defaultValue={range}>
          <option value="3d">Last 3 days</option>
          <option value="7d">Last 7 days</option>
          <option value="30d">Last 30 days</option>
          <option value="90d">Last 90 days</option>
          <option value="180d">Last 180 days</option>
          <option value="365d">Last 365 days</option>
          <option value="all">All available history</option>
        </select>
        <button className="button small" type="submit">Apply</button>
      </form>
    </section>

    <nav className="analytics-v2-tabs" role="tablist" aria-label="Analytics sections">
      {tabs.map((tab) => <button
        key={tab.id}
        type="button"
        role="tab"
        id={"analytics-v2-tab-" + tab.id}
        aria-selected={activeTab === tab.id}
        aria-controls="analytics-v2-panel"
        tabIndex={activeTab === tab.id ? 0 : -1}
        onClick={() => setActiveTab(tab.id)}
        onKeyDown={(event) => {
          const current = tabs.findIndex((item) => item.id === activeTab);
          const next = event.key === "ArrowRight" ? (current + 1) % tabs.length
            : event.key === "ArrowLeft" ? (current - 1 + tabs.length) % tabs.length
            : event.key === "Home" ? 0
            : event.key === "End" ? tabs.length - 1 : null;
          if (next !== null) {
            event.preventDefault();
            setActiveTab(tabs[next].id);
            const tab = event.currentTarget.parentElement?.children[next] as HTMLButtonElement | undefined;
            tab?.focus();
          }
        }}
      >{tab.label}</button>)}
    </nav>

    <section id="analytics-v2-panel" className="analytics-v2-panel" role="tabpanel"
      aria-labelledby={"analytics-v2-tab-" + activeTab} tabIndex={0}>
      {activeTab === "overview" && <>
        <div className="analytics-v2-metrics">
          <Metric title="Profile views" value={number(totals.current_views)} previous={totals.previous_views} note="Recorded page-view events" />
          <Metric title="Link clicks" value={number(totals.current_clicks)} previous={totals.previous_clicks} note="Recorded published-link clicks" />
          <article className="analytics-v2-metric">
            <span>Clicks per 100 views</span>
            <strong>{percentage(interactionRate)}</strong>
            <small>Click events ÷ view events · not unique-person conversion</small>
          </article>
          <article className="analytics-v2-metric">
            <span>Average daily views</span>
            <strong>{averageViews.toLocaleString("en-GB", { maximumFractionDigits: 1 })}</strong>
            <small>Calendar days in this reporting period</small>
          </article>
        </div>
        <div className="analytics-v2-grid analytics-v2-grid--overview">
          <article className="analytics-v2-card analytics-v2-card--wide">
            <div className="analytics-v2-card-heading">
              <div><span className="analytics-v2-eyebrow">ACTIVITY</span><h2>Profile activity</h2></div>
              <span className="analytics-v2-period-chip">Daily · UTC</span>
            </div>
            {daily.length ? <AnalyticsChart rows={daily} /> : <p className="analytics-v2-empty">No activity has been recorded in this period.</p>}
          </article>
          <article className="analytics-v2-card">
            <div className="analytics-v2-card-heading">
              <div><span className="analytics-v2-eyebrow">OBSERVATIONS</span><h2>Creator insights</h2></div>
            </div>
            {insights.length ? <div className="analytics-v2-insights">
              {insights.map((insight) => <div className={"analytics-v2-insight analytics-v2-insight--" + insight.tone} key={insight.id}>
                <strong>{insight.title}</strong>
                <p>{insight.detail}</p>
              </div>)}
            </div> : <p className="analytics-v2-empty">There is not enough activity or retained comparison history to generate reliable insights yet.</p>}
          </article>
        </div>
        <p className="analytics-v2-footnote">Views and clicks are event totals, not verified unique visitors. {meta.comparison_available ? "Changes compare equal-length calendar periods." : "A previous-period comparison is unavailable because the matching history is outside your retention window or all available history was selected."}</p>
      </>}

      {activeTab === "performance" && <>
        <div className="analytics-v2-section-heading">
          <div><span className="analytics-v2-eyebrow">TREND ANALYSIS</span><h2>Performance over time</h2></div>
          <p>Compare eligible event totals across matching UTC calendar windows.</p>
        </div>
        <div className="analytics-v2-metrics">
          <Metric title="Views" value={number(totals.current_views)} previous={totals.previous_views} note="No previous period available" />
          <Metric title="Clicks" value={number(totals.current_clicks)} previous={totals.previous_clicks} note="No previous period available" />
          <article className="analytics-v2-metric"><span>Clicks per 100 views</span><strong>{percentage(interactionRate)}</strong><small>Event ratio; can exceed 100</small></article>
          <article className="analytics-v2-metric"><span>Days included</span><strong>{number(totals.period_days)}</strong><small>Calendar days in the current window</small></article>
        </div>
        <article className="analytics-v2-card">
          <div className="analytics-v2-card-heading"><div><h2>Daily views and clicks</h2><p>Missing activity days are shown as zero, not omitted.</p></div></div>
          {daily.length ? <AnalyticsChart rows={daily} /> : <p className="analytics-v2-empty">No activity has been recorded in this period.</p>}
        </article>
        <article className="analytics-v2-card analytics-v2-comparison-card">
          <h2>Period comparison</h2>
          <div><span>Profile views</span><strong>{number(totals.current_views)}</strong><Comparison current={totals.current_views} previous={totals.previous_views} /></div>
          <div><span>Link clicks</span><strong>{number(totals.current_clicks)}</strong><Comparison current={totals.current_clicks} previous={totals.previous_clicks} /></div>
          {totals.previous_views !== null && <p className="analytics-v2-footnote">Previous period: {meta.previous_start} to {meta.previous_end} UTC.</p>}
        </article>
      </>}

      {activeTab === "links" && <>
        <div className="analytics-v2-section-heading">
          <div><span className="analytics-v2-eyebrow">DESTINATION PERFORMANCE</span><h2>Link intelligence</h2></div>
          <div className="analytics-v2-table-actions">
            <label>Search links<input type="search" value={linkSearch} onChange={(event) => setLinkSearch(event.target.value)} placeholder="Find a destination" /></label>
            <label htmlFor="analytics-v2-link-sort">Sort by</label><select id="analytics-v2-link-sort" value={linkSort} onChange={(event) => setLinkSort(event.target.value as "clicks" | "label")}><option value="clicks">Most clicks</option><option value="label">Name</option></select>
            <ExportLink profile={profile} range={range} breakdown="links" label="Export links" />
          </div>
        </div>
        <p className="analytics-v2-explainer">Ranked by recorded clicks on published destinations. Snoozer does not record individual link impressions, so these totals are not per-link conversion rates.</p>
        {topLinks.length ? <div className="analytics-v2-table-wrap">
          <table className="analytics-v2-table">
            <thead><tr><th scope="col">Destination</th><th scope="col">Clicks</th><th scope="col">Previous</th><th scope="col">Share of listed clicks</th><th scope="col">Change</th></tr></thead>
            <tbody>{topLinks.map((row) => {
              const change = analyticsMetricChange(row.clicks, meta.comparison_available ? row.previous_clicks : null);
              return <tr key={row.label + row.url}>
                <th scope="row"><span>{row.label}</span><small>{row.url}</small></th>
                <td>{number(row.clicks)}</td>
                <td>{meta.comparison_available ? number(row.previous_clicks) : "—"}</td>
                <td>{percentage(linkTotal > 0 ? row.clicks / linkTotal * 100 : 0)}</td>
                <td><span className={"analytics-v2-change analytics-v2-change--" + change.direction}>{change.label}</span></td>
              </tr>;
            })}</tbody>
          </table>
        </div> : <p className="analytics-v2-empty">No published link clicks have been recorded in this period.</p>}
      </>}

      {activeTab === "campaigns" && <>
        <div className="analytics-v2-section-heading">
          <div><span className="analytics-v2-eyebrow">CAMPAIGN ATTRIBUTION</span><h2>Campaign intelligence</h2></div>
          <div className="analytics-v2-table-actions">
            <label>Search campaigns<input type="search" value={campaignSearch} onChange={(event) => setCampaignSearch(event.target.value)} placeholder="Find a campaign" /></label>
            <label htmlFor="analytics-v2-campaign-sort">Sort by</label><select id="analytics-v2-campaign-sort" value={campaignSort} onChange={(event) => setCampaignSort(event.target.value as "views" | "clicks" | "label")}><option value="views">Most views</option><option value="clicks">Most clicks</option><option value="label">Name</option></select>
            <ExportLink profile={profile} range={range} breakdown="campaigns" label="Export campaigns" />
          </div>
        </div>
        <p className="analytics-v2-explainer">Campaigns group eligible profile events using Snoozer-generated campaign links. Unmatched activity appears as No campaign.</p>
        {topCampaigns.length ? <div className="analytics-v2-table-wrap">
          <table className="analytics-v2-table">
            <thead><tr><th scope="col">Campaign</th><th scope="col">Views</th><th scope="col">Clicks</th><th scope="col">Previous views</th><th scope="col">Previous clicks</th></tr></thead>
            <tbody>{topCampaigns.map((row) => <tr key={row.id}>
              <th scope="row">{row.label}</th>
              <td>{number(row.views)}</td>
              <td>{number(row.clicks)}</td>
              <td>{meta.comparison_available ? number(row.previous_views) : "—"}</td>
              <td>{meta.comparison_available ? number(row.previous_clicks) : "—"}</td>
            </tr>)}</tbody>
          </table>
        </div> : <p className="analytics-v2-empty">No campaign-attributed events have been recorded in this period.</p>}
        <article className="analytics-v2-card analytics-v2-campaign-manager">
          <h2>Manage campaign links</h2>
          <AnalyticsCampaigns campaigns={campaigns} profile={profile} pageUrl={pageUrl} />
        </article>
      </>}

      {activeTab === "traffic" && <>
        <div className="analytics-v2-section-heading">
          <div><span className="analytics-v2-eyebrow">ACQUISITION BREAKDOWN</span><h2>Traffic intelligence</h2></div>
          <ExportLink profile={profile} range={range} breakdown="traffic" label="Export traffic" />
        </div>
        <div className="analytics-v2-grid">
          <article className="analytics-v2-card">
            <h2>Traffic sources</h2>
            <RankingRows rows={sources} total={totals.current_views} hasComparison={meta.comparison_available} />
          </article>
          <article className="analytics-v2-card">
            <h2>Device categories</h2>
            <RankingRows rows={devices} total={totals.current_views} hasComparison={meta.comparison_available} />
          </article>
        </div>
        <article className="analytics-v2-card">
          <h2>Country reporting</h2>
          {snapshot.countries.length ? <div className="analytics-v2-table-wrap">
            <table className="analytics-v2-table">
              <thead><tr><th scope="col">Country code</th><th scope="col">Views</th><th scope="col">Clicks</th></tr></thead>
              <tbody>{snapshot.countries.map((row) => <tr key={row.country_code}>
                <th scope="row">{row.country_code}</th><td>{number(row.views)}</td><td>{number(row.clicks)}</td>
              </tr>)}</tbody>
            </table>
          </div> : <p className="analytics-v2-empty">No country totals meet the existing opt-in and minimum-view threshold for this period.</p>}
          {countryMap}
          <p className="analytics-v2-footnote">Country totals remain separately opt-in, approximate, and grouped. No IP address or precise location is stored in these reports.</p>
        </article>
      </>}

      {activeTab === "reports" && <>
        <div className="analytics-v2-section-heading">
          <div><span className="analytics-v2-eyebrow">YOUR DATA</span><h2>Download reports</h2></div>
          <p>Exports use the selected reporting period and your account&apos;s existing retention window.</p>
        </div>
        <div className="analytics-v2-report-list">
          <article><div><strong>Summary report</strong><span>Views, clicks, event ratio and average daily activity.</span></div><ExportLink profile={profile} range={range} breakdown="summary" label="Download CSV" /></article>
          <article><div><strong>Daily activity</strong><span>UTC daily totals for profile views and link clicks.</span></div><ExportLink profile={profile} range={range} breakdown="days" label="Download CSV" /></article>
          <article><div><strong>Link performance</strong><span>Published destination labels, URLs and click totals.</span></div><ExportLink profile={profile} range={range} breakdown="links" label="Download CSV" /></article>
          <article><div><strong>Campaign performance</strong><span>Campaign activity grouped by generated campaign identifier.</span></div><ExportLink profile={profile} range={range} breakdown="campaigns" label="Download CSV" /></article>
          <article><div><strong>Traffic breakdown</strong><span>Broad sources and device categories, without visitor identities.</span></div><ExportLink profile={profile} range={range} breakdown="traffic" label="Download CSV" /></article>
        </div>
      </>}
    </section>

    <footer className="analytics-v2-footer">
      <span>Profile: <strong>@{username}</strong></span>
      <span>Retention: {number(meta.retention_days)} days on your current plan</span>
      <Link href={"/" + username} target="_blank" rel="noreferrer">View published profile ↗</Link>
    </footer>
  </div>;
}
