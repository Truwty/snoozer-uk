/**
 * Canonical seasonal calendar for the Snoozer application.
 *
 * Event windows are inclusive London calendar dates. The event's `year`
 * denotes the year in which the event is celebrated (so New Year 2027 starts
 * on 28 December 2026). Keeping this logic pure makes calendar transitions
 * deterministic in the application and in automated tests.
 */
export const SEASONAL_TIME_ZONE = "Europe/London" as const;

export const SEASONAL_EVENT_IDS = [
  "new-year",
  "valentines",
  "halloween",
  "thanksgiving",
  "anniversary",
  "christmas",
] as const;

export type SeasonalEventId = typeof SEASONAL_EVENT_IDS[number];

export type SeasonalEvent = {
  id: SeasonalEventId;
  name: string;
  year: number;
  startDate: string;
  endDate: string;
  priority: number;
};

const londonDateFormatter = new Intl.DateTimeFormat("en-GB", {
  timeZone: SEASONAL_TIME_ZONE,
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
});

function dateKey(year: number, month: number, day: number): string {
  return `${String(year).padStart(4, "0")}-${String(month).padStart(2, "0")}-${String(day).padStart(2, "0")}`;
}

/** Returns the ISO calendar date at the supplied instant in Europe/London. */
export function getLondonDateKey(instant: Date = new Date()): string {
  const parts = londonDateFormatter.formatToParts(instant);
  const part = (type: Intl.DateTimeFormatPartTypes) => parts.find((entry) => entry.type === type)?.value;
  const year = Number(part("year"));
  const month = Number(part("month"));
  const day = Number(part("day"));
  if (!Number.isInteger(year) || !Number.isInteger(month) || !Number.isInteger(day)) {
    throw new RangeError("Unable to resolve the Europe/London calendar date.");
  }
  return dateKey(year, month, day);
}

/** Thanksgiving is the fourth Thursday in November in the United States. */
export function getThanksgivingDateKey(year: number): string {
  const firstDay = new Date(Date.UTC(year, 10, 1)).getUTCDay();
  const firstThursday = 1 + ((4 - firstDay + 7) % 7);
  const fourthThursday = firstThursday + 21;
  return dateKey(year, 11, fourthThursday);
}

function addCalendarDays(key: string, days: number): string {
  const [year, month, day] = key.split("-").map(Number);
  const value = new Date(Date.UTC(year, month - 1, day + days));
  return dateKey(value.getUTCFullYear(), value.getUTCMonth() + 1, value.getUTCDate());
}

function event(
  id: SeasonalEventId,
  name: string,
  year: number,
  startDate: string,
  endDate: string,
  priority: number,
): SeasonalEvent {
  return { id, name, year, startDate, endDate, priority };
}

/**
 * Returns the six event windows celebrated in the supplied year.
 * New Year intentionally starts in the previous December.
 */
export function getSeasonalEventsForYear(year: number): SeasonalEvent[] {
  const thanksgiving = getThanksgivingDateKey(year);
  return [
    event("new-year", "New Year's", year, dateKey(year - 1, 12, 28), dateKey(year, 1, 5), 70),
    event("valentines", "Valentine's", year, dateKey(year, 2, 12), dateKey(year, 2, 16), 60),
    event("halloween", "Halloween", year, dateKey(year, 10, 25), dateKey(year, 11, 1), 80),
    event("thanksgiving", "Thanksgiving", year, addCalendarDays(thanksgiving, -3), addCalendarDays(thanksgiving, 3), 90),
    event("anniversary", "Snoozer Anniversary", year, dateKey(year, 11, 9), dateKey(year, 11, 15), 100),
    event("christmas", "Christmas", year, dateKey(year, 12, 5), dateKey(year, 12, 27), 70),
  ];
}

function compareDateKeys(left: string, right: string): number {
  return left < right ? -1 : left > right ? 1 : 0;
}

/** Resolve the single active seasonal world for a given instant. */
export function getActiveSeasonalEvent(instant: Date = new Date()): SeasonalEvent | null {
  const today = getLondonDateKey(instant);
  const year = Number(today.slice(0, 4));
  const candidates = [year - 1, year, year + 1]
    .flatMap((candidateYear) => getSeasonalEventsForYear(candidateYear))
    .filter((candidate) =>
      compareDateKeys(today, candidate.startDate) >= 0
      && compareDateKeys(today, candidate.endDate) <= 0,
    )
    .sort((left, right) => right.priority - left.priority);

  return candidates[0] ?? null;
}
