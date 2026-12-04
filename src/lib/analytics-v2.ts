import { z } from "zod";

export const analyticsV2Ranges = ["3d", "7d", "30d", "90d", "180d", "365d", "all"] as const;
export type AnalyticsV2Range = typeof analyticsV2Ranges[number];

const count = z.number().int().nonnegative().safe();
const uuidLike = z.string().regex(/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i);

export const analyticsV2SnapshotSchema = z.object({
  meta: z.object({
    range_start: z.iso.date(),
    range_end: z.iso.date(),
    previous_start: z.iso.date().nullable(),
    previous_end: z.iso.date().nullable(),
    retention_days: z.number().int().positive().max(1095),
    comparison_available: z.boolean(),
  }),
  totals: z.object({
    current_views: count,
    current_clicks: count,
    previous_views: count.nullable(),
    previous_clicks: count.nullable(),
    period_days: z.number().int().positive().max(1095),
  }),
  daily: z.array(z.object({
    day: z.iso.date(),
    views: count,
    clicks: count,
  })).max(1095),
  links: z.array(z.object({
    label: z.string().min(1).max(80),
    url: z.string().min(1).max(2048),
    clicks: count,
    previous_clicks: count,
  })).max(100),
  traffic: z.array(z.object({
    source: z.enum(["direct", "search", "social", "video", "developer", "email", "other"]),
    device: z.enum(["mobile", "tablet", "desktop", "unknown"]),
    views: count,
    clicks: count,
    previous_views: count,
    previous_clicks: count,
  })).max(56),
  campaigns: z.array(z.object({
    id: uuidLike,
    label: z.string().min(1).max(80),
    views: count,
    clicks: count,
    previous_views: count,
    previous_clicks: count,
  })).max(21),
  countries: z.array(z.object({
    country_code: z.string().regex(/^[A-Z]{2}$/),
    views: count,
    clicks: count,
  })).max(300),
});

export type AnalyticsV2Snapshot = z.infer<typeof analyticsV2SnapshotSchema>;
export type AnalyticsV2MetricChange = {
  difference: number | null;
  percentage: number | null;
  direction: "up" | "down" | "flat" | "new" | "unavailable";
  label: string;
};

const rangeDays: Record<Exclude<AnalyticsV2Range, "all">, number> = {
  "3d": 3,
  "7d": 7,
  "30d": 30,
  "90d": 90,
  "180d": 180,
  "365d": 365,
};

export function isAnalyticsV2Range(value: string): value is AnalyticsV2Range {
  return (analyticsV2Ranges as readonly string[]).includes(value);
}

export function parseAnalyticsV2Range(value: string | string[] | undefined): AnalyticsV2Range {
  const candidate = Array.isArray(value) ? value[0] : value;
  return candidate && isAnalyticsV2Range(candidate) ? candidate : "7d";
}

function addUtcDays(day: string, amount: number) {
  const date = new Date(day + "T00:00:00.000Z");
  date.setUTCDate(date.getUTCDate() + amount);
  return date.toISOString().slice(0, 10);
}

export function analyticsV2DateWindow(range: AnalyticsV2Range, now = new Date()) {
  const today = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate()))
    .toISOString().slice(0, 10);
  if (range === "all") {
    return { start: null, end: today, previousStart: null, previousEnd: null };
  }
  const days = rangeDays[range];
  const start = addUtcDays(today, -(days - 1));
  const previousEnd = addUtcDays(start, -1);
  const previousStart = addUtcDays(previousEnd, -(days - 1));
  return { start, end: today, previousStart, previousEnd };
}

export function analyticsV2RangeLabel(range: AnalyticsV2Range) {
  if (range === "all") return "All available history";
  return "Last " + range.slice(0, -1) + " days";
}

export function analyticsMetricChange(current: number, previous: number | null): AnalyticsV2MetricChange {
  if (previous === null) {
    return { difference: null, percentage: null, direction: "unavailable", label: "Not enough retained history" };
  }
  const difference = current - previous;
  if (previous === 0) {
    return difference > 0
      ? { difference, percentage: null, direction: "new", label: "New activity" }
      : { difference: 0, percentage: 0, direction: "flat", label: "No change" };
  }
  const percentage = difference / previous * 100;
  const direction = difference > 0 ? "up" : difference < 0 ? "down" : "flat";
  const rounded = Math.abs(percentage).toFixed(1);
  return {
    difference,
    percentage,
    direction,
    label: direction === "flat" ? "No change" : (direction === "up" ? "+" : "−") + rounded + "%",
  };
}

export function clicksPer100Views(clicks: number, views: number) {
  return views > 0 ? clicks / views * 100 : 0;
}

export function fillAnalyticsV2Days(snapshot: AnalyticsV2Snapshot) {
  const byDate = new Map(snapshot.daily.map((row) => [row.day, row]));
  const rows: Array<{ day: string; views: number; clicks: number }> = [];
  const start = new Date(snapshot.meta.range_start + "T00:00:00.000Z");
  const end = new Date(snapshot.meta.range_end + "T00:00:00.000Z");
  for (const date = new Date(end); date >= start; date.setUTCDate(date.getUTCDate() - 1)) {
    const day = date.toISOString().slice(0, 10);
    const row = byDate.get(day);
    rows.push(row ?? { day, views: 0, clicks: 0 });
  }
  return rows;
}

export type AnalyticsV2Insight = {
  id: string;
  title: string;
  detail: string;
  tone: "positive" | "neutral" | "attention";
};

const sourceNames: Record<string, string> = {
  direct: "Direct",
  search: "Search engines",
  social: "Social media",
  video: "Video platforms",
  developer: "Developer sites",
  email: "Email",
  other: "Other websites",
};

export function generateAnalyticsV2Insights(snapshot: AnalyticsV2Snapshot): AnalyticsV2Insight[] {
  const insights: AnalyticsV2Insight[] = [];
  const { current_views, previous_views } = snapshot.totals;

  if (snapshot.meta.comparison_available && previous_views !== null && previous_views >= 20) {
    const change = analyticsMetricChange(current_views, previous_views);
    if (change.percentage !== null && change.percentage >= 10) {
      insights.push({
        id: "views-up",
        title: "Profile activity is growing",
        detail: "Recorded profile views increased by " + Math.abs(change.percentage).toFixed(1) + "% compared with the previous period.",
        tone: "positive",
      });
    } else if (change.percentage !== null && change.percentage <= -10) {
      insights.push({
        id: "views-down",
        title: "Profile activity has slowed",
        detail: "Recorded profile views decreased by " + Math.abs(change.percentage).toFixed(1) + "% compared with the previous period.",
        tone: "attention",
      });
    }
  }

  const sourceTotals = new Map<string, number>();
  for (const row of snapshot.traffic) {
    sourceTotals.set(row.source, (sourceTotals.get(row.source) ?? 0) + row.views);
  }
  const topSource = [...sourceTotals.entries()].sort((a, b) => b[1] - a[1])[0];
  if (topSource && topSource[1] >= 20) {
    insights.push({
      id: "top-source",
      title: sourceNames[topSource[0]] + " is your largest traffic source",
      detail: topSource[1].toLocaleString("en-GB") + " recorded views came from this broad source category in the selected period.",
      tone: "neutral",
    });
  }

  const topLink = [...snapshot.links].sort((a, b) => b.clicks - a.clicks)[0];
  if (topLink && topLink.clicks >= 5) {
    insights.push({
      id: "top-link",
      title: "Your most-clicked destination",
      detail: "“" + topLink.label + "” received " + topLink.clicks.toLocaleString("en-GB") + " recorded clicks. This is a click total, not a click-through rate.",
      tone: "neutral",
    });
  }

  const activeCampaigns = snapshot.campaigns.filter((campaign) =>
    campaign.id !== "00000000-0000-0000-0000-000000000000" && (campaign.clicks > 0 || campaign.views > 0));
  if (activeCampaigns.length >= 2) {
    const leading = [...activeCampaigns].sort((a, b) => b.views - a.views || b.clicks - a.clicks)[0];
    if (leading.views >= 20) {
      insights.push({
        id: "top-campaign",
        title: "Your leading campaign",
        detail: "“" + leading.label + "” recorded " + leading.views.toLocaleString("en-GB") + " views and " + leading.clicks.toLocaleString("en-GB") + " clicks.",
        tone: "neutral",
      });
    }
  }

  return insights.slice(0, 3);
}

export function analyticsV2CsvCell(value: string | number) {
  const raw = String(value);
  const neutral = /^[\s]*[=+\-@]/.test(raw) || /^[\t\r\n]/.test(raw) ? "'" + raw : raw;
  return '"' + neutral.replaceAll('"', '""') + '"';
}

export function analyticsV2Csv(headers: string[], rows: Array<Array<string | number>>) {
  const encode = (row: Array<string | number>) => row.map(analyticsV2CsvCell).join(",");
  return encode(headers) + "\r\n" + rows.map((row) => encode(row) + "\r\n").join("");
}
