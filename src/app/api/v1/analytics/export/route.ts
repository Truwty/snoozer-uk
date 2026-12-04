import { z } from "zod";
import {
  browserAnalytics,
  browserAnalyticsCsv,
} from "@/lib/analytics";
import {
  analyticsV2Csv,
  analyticsV2DateWindow,
  fillAnalyticsV2Days,
  analyticsV2Ranges,
  analyticsV2SnapshotSchema,
  type AnalyticsV2Range,
} from "@/lib/analytics-v2";
import { sessionClient } from "@/lib/supabase";

const headers = { "Cache-Control": "private, no-store" };
const filename: Record<string, string> = {
  summary: "snoozer-analytics-summary.csv",
  days: "snoozer-analytics-daily.csv",
  links: "snoozer-analytics-links.csv",
  campaigns: "snoozer-analytics-campaigns.csv",
  traffic: "snoozer-analytics-traffic.csv",
  browsers: "snoozer-browser-analytics.csv",
};

export async function GET(request: Request) {
  const query = new URL(request.url).searchParams;
  const profile = z.uuid().safeParse(query.get("profile"));
  const breakdown = query.get("breakdown") ?? "days";
  const allowed = Object.keys(filename);
  if (!profile.success || !allowed.includes(breakdown)) return new Response(null, { status: 400, headers });

  try {
    const client = await sessionClient();
    const { data: account, error: authError } = await client.auth.getUser();
    if (authError && (authError.status === 0 || (authError.status ?? 0) >= 500)) return new Response(null, { status: 503, headers });
    if (!account.user?.email_confirmed_at) return new Response(null, { status: 401, headers });

    // get_draft returns null for profiles owned by another account.
    const draft = await client.rpc("get_draft", { p_profile: profile.data });
    if (draft.error) return new Response(null, { status: 503, headers });
    if (!draft.data) return new Response(null, { status: 404, headers });

    if (breakdown === "browsers") {
      const response = await client.rpc("get_my_profile_browser_days", { p_profile: profile.data });
      if (response.error) return new Response(null, { status: 503, headers });
      const browsers = browserAnalytics.safeParse(response.data);
      if (!browsers.success) return new Response(null, { status: 503, headers });
      return new Response(browserAnalyticsCsv(browsers.data), {
        headers: {
          ...headers,
          "Content-Type": "text/csv; charset=utf-8",
          "Content-Disposition": 'attachment; filename="' + filename.browsers + '"',
          "X-Content-Type-Options": "nosniff",
        },
      });
    }

    const rawRange = query.get("range") ?? "all";
    if (!(analyticsV2Ranges as readonly string[]).includes(rawRange)) return new Response(null, { status: 400, headers });
    const range = rawRange as AnalyticsV2Range;
    const window = analyticsV2DateWindow(range);
    const response = await client.rpc("get_my_profile_analytics_snapshot", {
      p_profile: profile.data,
      p_start: window.start,
      p_end: window.end,
      p_previous_start: window.previousStart,
      p_previous_end: window.previousEnd,
    });
    if (response.error) return new Response(null, { status: 503, headers });
    const parsed = analyticsV2SnapshotSchema.safeParse(response.data);
    if (!parsed.success) return new Response(null, { status: 503, headers });
    const snapshot = parsed.data;
    const periodDays = snapshot.totals.period_days;
    const average = periodDays > 0 ? snapshot.totals.current_views / periodDays : 0;
    const clicksPer100 = snapshot.totals.current_views > 0
      ? snapshot.totals.current_clicks / snapshot.totals.current_views * 100
      : 0;

    let csv: string;
    if (breakdown === "summary") {
      csv = analyticsV2Csv(
        ["range_start_utc", "range_end_utc", "retention_days", "profile_views", "link_clicks", "clicks_per_100_views", "average_daily_views", "previous_profile_views", "previous_link_clicks"],
        [[
          snapshot.meta.range_start,
          snapshot.meta.range_end,
          snapshot.meta.retention_days,
          snapshot.totals.current_views,
          snapshot.totals.current_clicks,
          clicksPer100.toFixed(2),
          average.toFixed(2),
          snapshot.meta.comparison_available ? snapshot.totals.previous_views ?? 0 : "",
          snapshot.meta.comparison_available ? snapshot.totals.previous_clicks ?? 0 : "",
        ]],
      );
    } else if (breakdown === "days") {
      const rows = [...fillAnalyticsV2Days(snapshot)].reverse()
        .map((row) => [row.day, row.views, row.clicks]);
      csv = analyticsV2Csv(["date_utc", "views", "clicks"], rows);
    } else if (breakdown === "links") {
      const rows = snapshot.links.map((row) => [
        row.label, row.url, row.clicks, snapshot.meta.comparison_available ? row.previous_clicks : "",
      ]);
      csv = analyticsV2Csv(["label", "url", "clicks", "previous_period_clicks"], rows);
    } else if (breakdown === "campaigns") {
      const rows = snapshot.campaigns.map((row) => [
        row.label, row.views, row.clicks,
        snapshot.meta.comparison_available ? row.previous_views : "",
        snapshot.meta.comparison_available ? row.previous_clicks : "",
      ]);
      csv = analyticsV2Csv(["campaign", "views", "clicks", "previous_period_views", "previous_period_clicks"], rows);
    } else {
      const rows = snapshot.traffic.map((row) => [
        row.source, row.device, row.views, row.clicks,
        snapshot.meta.comparison_available ? row.previous_views : "",
        snapshot.meta.comparison_available ? row.previous_clicks : "",
      ]);
      csv = analyticsV2Csv(["source", "device", "views", "clicks", "previous_period_views", "previous_period_clicks"], rows);
    }

    return new Response(csv, {
      headers: {
        ...headers,
        "Content-Type": "text/csv; charset=utf-8",
        "Content-Disposition": 'attachment; filename="' + filename[breakdown] + '"',
        "X-Content-Type-Options": "nosniff",
      },
    });
  } catch {
    return new Response(null, { status: 503, headers });
  }
}
