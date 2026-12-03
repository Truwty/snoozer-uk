import Link from "next/link";
import {
  formatSeasonalRange,
  getSeasonalEventsForYear,
  getUpcomingSeasonalEvent,
  londonDateKey,
  resolveActiveSeason,
} from "@/lib/seasonal/calendar";

export const metadata = {
  title: "Seasonal Events · Snoozer",
  description: "Explore Snoozer's seasonal worlds, limited collections and annual events.",
};

function eventState(startDate: string, endDate: string, today: string) {
  if (startDate <= today && endDate >= today) return "live";
  return startDate > today ? "upcoming" : "ended";
}

export default function SeasonalEventsPage() {
  const today = londonDateKey();
  const currentYear = Number(today.slice(0, 4));
  const active = resolveActiveSeason();
  const upcoming = getUpcomingSeasonalEvent();
  const events = [currentYear - 1, currentYear, currentYear + 1]
    .flatMap(getSeasonalEventsForYear)
    .filter((item) => item.endDate >= today || item.seasonYear === currentYear)
    .sort((a, b) => a.startDate.localeCompare(b.startDate));

  return (
    <main className="shell seasonal-events-page">
      <section className="seasonal-events-hero">
        <p className="eyebrow">SNOOZER / THE SEASONAL CALENDAR</p>
        <h1>Six worlds. All year round.</h1>
        <p>Each seasonal event brings a complete Snoozer visual identity, limited collections and event experiences. The calendar is based on London dates.</p>
        {active ? (
          <p><strong>{active.name} is live.</strong> The event runs {formatSeasonalRange(active)}.</p>
        ) : (
          <p><strong>Next up: {upcoming.name}.</strong> Starts {formatSeasonalRange(upcoming)}.</p>
        )}
        <div className="actions">
          <Link className="button primary" href="/studio/cosmetics">Explore profile cosmetics</Link>
          <Link className="button" href="/studio">Open Studio</Link>
        </div>
      </section>

      <section className="stack" aria-labelledby="seasonal-calendar-title">
        <div>
          <p className="eyebrow">ANNUAL CALENDAR</p>
          <h2 id="seasonal-calendar-title">Seasonal worlds</h2>
        </div>
        <div className="seasonal-event-grid">
          {events.map((item) => {
            const state = eventState(item.startDate, item.endDate, today);
            return (
              <article className="seasonal-event-card" data-state={state} key={`${item.id}-${item.seasonYear}`}>
                <span className="seasonal-event-status" data-state={state}>
                  {state === "live" ? "Live now" : state === "upcoming" ? "Upcoming" : "Ended"}
                </span>
                <h2>{item.name}</h2>
                <time dateTime={item.startDate}>{formatSeasonalRange(item)}</time>
                <p>{item.description}</p>
              </article>
            );
          })}
        </div>
      </section>
    </main>
  );
}
