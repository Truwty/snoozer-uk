import Link from "next/link";
import { z } from "zod";
import { AnalyticsDashboardV2 } from "@/components/analytics-dashboard-v2";
import { CountryAnalyticsMap } from "@/components/country-analytics-map";
import { analyticsCampaigns } from "@/lib/analytics";
import {
  analyticsV2DateWindow,
  analyticsV2SnapshotSchema,
  parseAnalyticsV2Range,
} from "@/lib/analytics-v2";
import { readStudioDraft, type StudioProfileQuery } from "@/lib/profiles-server";
import { siteUrl } from "@/lib/env";
import { sessionClient } from "@/lib/supabase";
import "./analytics-v2.css";

export const metadata = { title: "Analytics", robots: { index: false, follow: false } };

type Query = StudioProfileQuery & { range?: string | string[] };

const countryRows = z.array(z.object({
  country_code: z.string().regex(/^[A-Z]{2}$/),
  views: z.number().int().nonnegative().safe(),
  clicks: z.number().int().nonnegative().safe(),
})).max(300);

export default async function Page({ searchParams }: { searchParams: Promise<Query> }) {
  const params = await searchParams;
  const range = parseAnalyticsV2Range(params.range);
  const draft = await readStudioDraft(params.profile);

  const client = await sessionClient();
  const [snapshotResponse, campaignsResponse] = draft ? await Promise.all([
    client.rpc("get_my_profile_analytics_snapshot", {
      p_profile: draft.profile_id,
      p_start: analyticsV2DateWindow(range).start,
      p_end: analyticsV2DateWindow(range).end,
      p_previous_start: analyticsV2DateWindow(range).previousStart,
      p_previous_end: analyticsV2DateWindow(range).previousEnd,
    }),
    client.rpc("get_my_analytics_campaigns", { p_profile: draft.profile_id }),
  ]) : [];

  const snapshot = analyticsV2SnapshotSchema.safeParse(snapshotResponse?.data);
  const campaignData = analyticsCampaigns.safeParse(campaignsResponse?.data);
  const countries = snapshot.success ? countryRows.safeParse(snapshot.data.countries) : null;
  const namedCountries = countries?.success ? countries.data.map((row) => ({
    ...row,
    name: new Intl.DisplayNames(["en-GB"], { type: "region" }).of(row.country_code) ?? row.country_code,
  })) : [];

  const countryMap = namedCountries.length
    ? <CountryAnalyticsMap countries={namedCountries} />
    : undefined;

  return <main className="shell studio-shell analytics-page analytics-reference-page">
    <header className="studio-page-heading">
      <div>
        <p className="eyebrow">ACCOUNT / ANALYTICS</p>
        <h1>Creator Analytics</h1>
        <p className="muted">Understand profile activity, link performance, campaign attribution and broad traffic trends. Counts are recorded events, not verified unique people.</p>
      </div>
      {draft && <Link className="button small" href={"/" + draft.username} target="_blank" rel="noreferrer">View My Page ↗</Link>}
    </header>

    {!draft ? <section className="studio-dashboard-panel stack">
      <h2>Your profile is not ready yet</h2>
      <p className="muted">Claim a Snoozer profile to start seeing activity reports.</p>
      <Link className="button primary" href="/studio">Claim a profile</Link>
    </section> : snapshotResponse?.error || campaignsResponse?.error ? <section className="studio-dashboard-panel stack">
      <h2>Analytics are temporarily unavailable</h2>
      <p className="muted">Snoozer could not load the reporting snapshot. Your existing analytics records have not been changed. Reload to try again.</p>
    </section> : !snapshot.success ? <section className="studio-dashboard-panel stack">
      <h2>Analytics data could not be validated</h2>
      <p className="muted">The reporting response did not match the expected schema. No unvalidated values have been displayed.</p>
    </section> : <AnalyticsDashboardV2
      snapshot={snapshot.data}
      range={range}
      profile={draft.profile_id}
      username={draft.username}
      campaigns={campaignData.success ? campaignData.data : []}
      pageUrl={siteUrl().origin + "/" + encodeURIComponent(draft.username)}
      countryMap={countryMap}
    />}
  </main>;
}
