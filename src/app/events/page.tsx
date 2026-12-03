import Link from "next/link";
import { z } from "zod";
import { SiteHeader } from "@/components/site-header";
import { SiteFooter } from "@/components/site-footer";
import { anonymousClient } from "@/lib/supabase";
import { getActiveSeasonalEvent, getLondonDateKey, getSeasonalEventsForYear } from "@/lib/seasonal-calendar";
import { getCurrentAccountLocale } from "@/lib/locale-server";

import "./seasonal-events.css";

export const dynamic = "force-dynamic";
export const metadata = {
  title: "Seasonal events · Snoozer",
  description: "Explore Snoozer's annual seasonal worlds, limited collections and community events.",
};

const campaignSchema = z.array(z.object({
  eventId: z.enum(["new-year","valentines","halloween","thanksgiving","anniversary","christmas"]),
  year: z.number().int(),
  title: z.string(),
  tagline: z.string(),
  startDate: z.string(),
  endDate: z.string(),
  status: z.enum(["scheduled","active","completed"]),
})).max(24);

const names = {
  "new-year": "New Year's",
  valentines: "Valentine's",
  halloween: "Halloween",
  thanksgiving: "Thanksgiving",
  anniversary: "Snoozer Anniversary",
  christmas: "Christmas",
} as const;

function formatDate(value: string) {
  return new Intl.DateTimeFormat("en-GB", {
    day: "numeric", month: "long", year: "numeric", timeZone: "Europe/London",
  }).format(new Date(value + "T12:00:00Z"));
}

function fallbackCampaigns(year: number) {
  return [year - 1, year, year + 1].flatMap((candidateYear) =>
    getSeasonalEventsForYear(candidateYear).map((event) => ({
      eventId: event.id, year: event.year, title: names[event.id],
      tagline: "A different side of Snoozer, for a limited time.",
      startDate: event.startDate, endDate: event.endDate, status: "scheduled" as const,
    }))
  );
}

export default async function SeasonalEventsPage() {
  const now = new Date();
  const today = getLondonDateKey(now);
  const year = Number(today.slice(0, 4));
  const [locale, campaignResult] = await Promise.all([
    getCurrentAccountLocale(),
    anonymousClient().rpc("get_seasonal_campaigns", { p_from_year: year }),
  ]);
  const parsed = campaignSchema.safeParse(campaignResult.data);
  const campaigns = !campaignResult.error && parsed.success
    ? parsed.data
    : fallbackCampaigns(year);
  const current = getActiveSeasonalEvent(now);

  const upcoming = campaigns
    .filter((item) => item.endDate >= today)
    .sort((a,b) => a.startDate.localeCompare(b.startDate))
    .slice(0, 12);
  const past = campaigns
    .filter((item) => item.endDate < today)
    .sort((a,b) => b.startDate.localeCompare(a.startDate))
    .slice(0, 6);

  return <div className="seasonal-events-page">
    <SiteHeader locale={locale}/>
    <main className="shell seasonal-events-shell stack">
      <header className="seasonal-events-hero">
        <p className="eyebrow">SNOOZER / SEASONAL WORLDS</p>
        <h1>There is always another side to Snoozer.</h1>
        <p>Six annual worlds. Six distinct looks. Limited collections and community moments that return throughout the year.</p>
        <div className="seasonal-events-actions">
          <Link className="button primary" href="/studio/shop">Explore cosmetics</Link>
          <Link className="button" href="/discover">Discover profiles</Link>
        </div>
        <div className="seasonal-events-current">
          <span className="seasonal-events-current-dot" aria-hidden="true"/>
          <div>
            <strong>{current ? names[current.id] + " is live" : "Standard Snoozer theme"}</strong>
            <span>{current ? formatDate(current.startDate) + " – " + formatDate(current.endDate) : "The next seasonal world is listed below."}</span>
          </div>
        </div>
      </header>

      <section className="stack" aria-labelledby="upcoming-seasonal-heading">
        <div className="seasonal-events-section-heading">
          <div><p className="eyebrow">THE CALENDAR</p><h2 id="upcoming-seasonal-heading">Upcoming worlds</h2></div>
          <span>Europe/London dates</span>
        </div>
        <div className="seasonal-events-grid">
          {upcoming.map((item) => {
            const active = current?.id === item.eventId && current.year === item.year;
            return <article key={item.eventId + "-" + item.year} className={"seasonal-event-card seasonal-event-card--" + item.eventId} data-active={active ? "true" : "false"}>
              <div className="seasonal-event-card-top">
                <span>{item.year}</span>
                {active && <span className="seasonal-event-live">Live now</span>}
                {!active && item.status === "completed" && <span className="seasonal-event-archive-label">Completed</span>}
              </div>
              <div className="seasonal-event-card-copy">
                <p className="eyebrow">{names[item.eventId]}</p>
                <h3>{item.title}</h3>
                <p>{item.tagline}</p>
              </div>
              <div className="seasonal-event-card-bottom">
                <span>{formatDate(item.startDate)} – {formatDate(item.endDate)}</span>
                <Link href="/studio/shop">View collection <span aria-hidden="true">↗</span></Link>
              </div>
            </article>;
          })}
        </div>
      </section>

      {past.length > 0 && <section className="seasonal-events-past stack" aria-labelledby="past-seasonal-heading">
        <div className="seasonal-events-section-heading">
          <div><p className="eyebrow">THE ARCHIVE</p><h2 id="past-seasonal-heading">Earlier this year</h2></div>
          <Link href="/studio/shop">Browse cosmetics</Link>
        </div>
        <div className="seasonal-events-past-list">
          {past.map((item) => <div key={item.eventId + "-" + item.year}>
            <strong>{item.title} {item.year}</strong>
            <span>{formatDate(item.startDate)} – {formatDate(item.endDate)}</span>
          </div>)}
        </div>
      </section>}
    </main>
    <SiteFooter locale={locale}/>
  </div>;
}
