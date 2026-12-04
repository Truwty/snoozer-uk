import { describe, expect, it } from "vitest";
import {
  analyticsMetricChange,
  analyticsV2Csv,
  analyticsV2CsvCell,
  analyticsV2DateWindow,
  analyticsV2SnapshotSchema,
  clicksPer100Views,
  fillAnalyticsV2Days,
  generateAnalyticsV2Insights,
  parseAnalyticsV2Range,
} from "../src/lib/analytics-v2";

const nilUuid = "00000000-0000-0000-0000-000000000000";

function snapshot(overrides: Record<string, unknown> = {}) {
  return analyticsV2SnapshotSchema.parse({
    meta: {
      range_start: "2026-11-01",
      range_end: "2026-11-07",
      previous_start: "2026-10-25",
      previous_end: "2026-10-31",
      retention_days: 180,
      comparison_available: true,
    },
    totals: {
      current_views: 120,
      current_clicks: 45,
      previous_views: 100,
      previous_clicks: 25,
      period_days: 7,
    },
    daily: [
      { day: "2026-11-07", views: 40, clicks: 15 },
      { day: "2026-11-05", views: 80, clicks: 30 },
    ],
    links: [
      { label: "Portfolio", url: "https://example.com/work", clicks: 20, previous_clicks: 10 },
    ],
    traffic: [
      { source: "social", device: "mobile", views: 35, clicks: 15, previous_views: 20, previous_clicks: 5 },
      { source: "search", device: "desktop", views: 85, clicks: 30, previous_views: 80, previous_clicks: 20 },
    ],
    campaigns: [
      { id: nilUuid, label: "No campaign", views: 90, clicks: 30, previous_views: 80, previous_clicks: 20 },
      { id: "00000000-0000-4000-8000-000000000012", label: "Launch", views: 30, clicks: 15, previous_views: 20, previous_clicks: 5 },
    ],
    countries: [{ country_code: "GB", views: 8, clicks: 2 }],
    ...overrides,
  });
}

describe("Deeper Creator Analytics 2.0 calculations", () => {
  it("parses supported reporting periods and falls back safely for invalid input", () => {
    expect(parseAnalyticsV2Range(["180d", "all"])).toBe("180d");
    expect(parseAnalyticsV2Range("unsupported")).toBe("7d");
    expect(parseAnalyticsV2Range(undefined)).toBe("7d");
  });

  it("builds inclusive UTC reporting and comparison windows", () => {
    const now = new Date("2026-12-04T14:25:00.000Z");
    expect(analyticsV2DateWindow("7d", now)).toEqual({
      start: "2026-11-28",
      end: "2026-12-04",
      previousStart: "2026-11-21",
      previousEnd: "2026-11-27",
    });
    expect(analyticsV2DateWindow("3d", now)).toEqual({
      start: "2026-12-02",
      end: "2026-12-04",
      previousStart: "2026-11-29",
      previousEnd: "2026-12-01",
    });
    expect(analyticsV2DateWindow("all", now)).toEqual({
      start: null, end: "2026-12-04", previousStart: null, previousEnd: null,
    });
  });

  it("reports period changes without inventing a percentage when the baseline is zero or missing", () => {
    expect(analyticsMetricChange(120, 100)).toMatchObject({
      difference: 20, percentage: 20, direction: "up", label: "+20.0%",
    });
    expect(analyticsMetricChange(15, 0)).toMatchObject({
      difference: 15, percentage: null, direction: "new", label: "New activity",
    });
    expect(analyticsMetricChange(0, null)).toMatchObject({
      difference: null, percentage: null, direction: "unavailable",
    });
    expect(analyticsMetricChange(100, 100).direction).toBe("flat");
  });

  it("labels clicks per 100 views as an event ratio and permits values above 100", () => {
    expect(clicksPer100Views(45, 120)).toBeCloseTo(37.5);
    expect(clicksPer100Views(120, 60)).toBe(200);
    expect(clicksPer100Views(0, 0)).toBe(0);
  });

  it("fills missing calendar days with zero rather than compressing the chart timeline", () => {
    const rows = fillAnalyticsV2Days(snapshot());
    expect(rows).toHaveLength(7);
    expect(rows[0]).toEqual({ day: "2026-11-07", views: 40, clicks: 15 });
    expect(rows[1]).toEqual({ day: "2026-11-06", views: 0, clicks: 0 });
    expect(rows[2]).toEqual({ day: "2026-11-05", views: 80, clicks: 30 });
    expect(rows.at(-1)).toEqual({ day: "2026-11-01", views: 0, clicks: 0 });
  });

  it("validates the bounded snapshot shape, including the no-campaign nil UUID bucket", () => {
    expect(analyticsV2SnapshotSchema.safeParse(snapshot()).success).toBe(true);
    const invalid = { ...snapshot(), countries: [{ country_code: "GBR", views: 10, clicks: 1 }] };
    expect(analyticsV2SnapshotSchema.safeParse(invalid).success).toBe(false);
    expect(analyticsV2SnapshotSchema.safeParse({
      ...snapshot(),
      meta: { ...snapshot().meta, retention_days: 5000 },
    }).success).toBe(false);
  });

  it("generates deterministic insights only when the minimum evidence is available", () => {
    const insights = generateAnalyticsV2Insights(snapshot());
    expect(insights.length).toBeGreaterThan(0);
    expect(insights.length).toBeLessThanOrEqual(3);
    expect(insights.some((insight) => insight.id === "top-source")).toBe(true);
    expect(insights.some((insight) => insight.id === "top-link")).toBe(true);
    const lowSample = snapshot({
      totals: {
        current_views: 4,
        current_clicks: 1,
        previous_views: 2,
        previous_clicks: 0,
        period_days: 7,
      },
      traffic: [{ source: "social", device: "mobile", views: 4, clicks: 1, previous_views: 2, previous_clicks: 0 }],
      links: [{ label: "Portfolio", url: "https://example.com/work", clicks: 1, previous_clicks: 0 }],
      campaigns: [],
    });
    expect(generateAnalyticsV2Insights(lowSample)).toEqual([]);
  });

  it("does not misidentify untagged traffic as a named campaign insight", () => {
    const withCampaigns = snapshot({
      totals: {
        current_views: 25, current_clicks: 0,
        previous_views: 25, previous_clicks: 0,
        period_days: 7,
      },
      traffic: [],
      links: [],
      campaigns: [
        { id: nilUuid, label: "No campaign", views: 500, clicks: 200, previous_views: 0, previous_clicks: 0 },
        { id: "00000000-0000-4000-8000-000000000012", label: "Launch", views: 30, clicks: 10, previous_views: 20, previous_clicks: 5 },
        { id: "00000000-0000-4000-8000-000000000013", label: "Newsletter", views: 25, clicks: 8, previous_views: 20, previous_clicks: 4 },
      ],
    });
    const campaignInsight = generateAnalyticsV2Insights(withCampaigns).find((item) => item.id === "top-campaign");
    expect(campaignInsight?.detail).toContain("Launch");
    expect(campaignInsight?.detail).not.toContain("No campaign");
  });

  it("neutralises spreadsheet formulas and quotes exported values", () => {
    expect(analyticsV2CsvCell("=1+1")).toBe("\"'=1+1\"");
    expect(analyticsV2CsvCell('A, "B"')).toBe("\"A, \"\"B\"\"\"");
    expect(analyticsV2Csv(["label", "count"], [["=SUM(A1:A2)", 4]]))
      .toBe("\"label\",\"count\"\r\n\"'=SUM(A1:A2)\",\"4\"\r\n");
  });
});
