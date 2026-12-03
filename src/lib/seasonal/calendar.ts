export const seasonalEventIds = [
  "new-year",
  "valentines",
  "halloween",
  "thanksgiving",
  "anniversary",
  "christmas",
] as const;

export type SeasonalEventId = (typeof seasonalEventIds)[number];

export type SeasonalEvent = {
  id: SeasonalEventId;
  name: string;
  description: string;
  seasonYear: number;
  startDate: string;
  endDate: string;
};

const DAY_MS = 24 * 60 * 60 * 1000;
const LONDON_TIME_ZONE = "Europe/London";

function dateKeyFromParts(year: number, month: number, day: number) {
  return `${year}-${String(month).padStart(2, "0")}-${String(day).padStart(2, "0")}`;
}

/** Resolve a real instant to the calendar day Snoozer uses for event scheduling. */
export function londonDateKey(value: Date = new Date()): string {
  const parts = new Intl.DateTimeFormat("en-GB", {
    timeZone: LONDON_TIME_ZONE,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).formatToParts(value);
  const values = Object.fromEntries(parts.map((part) => [part.type, part.value]));
  return dateKeyFromParts(Number(values.year), Number(values.month), Number(values.day));
}

function utcDateKey(value: Date) {
  return dateKeyFromParts(value.getUTCFullYear(), value.getUTCMonth() + 1, value.getUTCDate());
}

function addDays(dateKey: string, days: number) {
  const date = new Date(`${dateKey}T12:00:00.000Z`);
  date.setUTCDate(date.getUTCDate() + days);
  return utcDateKey(date);
}

function dateKeyToUtcDay(dateKey: string) {
  return Math.floor(Date.parse(`${dateKey}T00:00:00.000Z`) / DAY_MS);
}

function fourthThursdayOfNovember(year: number) {
  const firstDay = new Date(Date.UTC(year, 10, 1));
  const offsetToThursday = (4 - firstDay.getUTCDay() + 7) % 7;
  const fourthThursday = new Date(Date.UTC(year, 10, 1 + offsetToThursday + 21));
  return utcDateKey(fourthThursday);
}

function event(
  id: SeasonalEventId,
  name: string,
  description: string,
  seasonYear: number,
  startDate: string,
  endDate: string,
): SeasonalEvent {
  return { id, name, description, seasonYear, startDate, endDate };
}

/**
 * Builds the published six-event calendar for one event year.
 * Thanksgiving uses the seven-day Monday–Sunday period around US Thanksgiving.
 * The anniversary is centred on 12 November (9–15 November inclusive).
 */
export function getSeasonalEventsForYear(year: number): SeasonalEvent[] {
  const thanksgiving = fourthThursdayOfNovember(year);
  return [
    event(
      "new-year",
      "New Year's",
      "A midnight celebration with fireworks, metallic finishes and a fresh-year collection.",
      year,
      `${year}-12-28`,
      `${year + 1}-01-05`,
    ),
    event(
      "valentines",
      "Valentine's",
      "A rose-and-velvet world with limited romantic cosmetics and community moments.",
      year,
      `${year}-02-12`,
      `${year}-02-16`,
    ),
    event(
      "halloween",
      "Halloween",
      "A dark gothic world with haunted effects, mystery collectibles and seasonal challenges.",
      year,
      `${year}-10-25`,
      `${year}-11-01`,
    ),
    event(
      "thanksgiving",
      "Thanksgiving",
      "A warm autumn event running Monday to Sunday around the fourth Thursday in November.",
      year,
      addDays(thanksgiving, -3),
      addDays(thanksgiving, 3),
    ),
    event(
      "anniversary",
      "Snoozer Anniversary",
      "Snoozer's annual celebration, centred on 12 November.",
      year,
      `${year}-11-09`,
      `${year}-11-15`,
    ),
    event(
      "christmas",
      "Christmas",
      "A full festive world with winter visuals, collections and daily event activities.",
      year,
      `${year}-12-05`,
      `${year}-12-27`,
    ),
  ].sort((a, b) => a.startDate.localeCompare(b.startDate));
}

/** Returns the active event, if any, using inclusive London-local dates. */
export function resolveActiveSeason(value: Date = new Date()): SeasonalEvent | null {
  const today = londonDateKey(value);
  const year = Number(today.slice(0, 4));
  const candidates = [year - 1, year, year + 1].flatMap(getSeasonalEventsForYear);
  return candidates.find((item) => item.startDate <= today && item.endDate >= today) ?? null;
}

/** Returns the next event whose first day is after the current London-local day. */
export function getUpcomingSeasonalEvent(value: Date = new Date()): SeasonalEvent {
  const today = londonDateKey(value);
  const year = Number(today.slice(0, 4));
  const candidates = [year - 1, year, year + 1, year + 2]
    .flatMap(getSeasonalEventsForYear)
    .filter((item) => item.startDate > today)
    .sort((a, b) => a.startDate.localeCompare(b.startDate));
  const next = candidates[0];
  if (!next) throw new Error("The seasonal calendar did not produce an upcoming event.");
  return next;
}

export function daysUntilSeasonStart(event: SeasonalEvent, value: Date = new Date()) {
  return Math.max(0, dateKeyToUtcDay(event.startDate) - dateKeyToUtcDay(londonDateKey(value)));
}

export function daysRemainingInSeason(event: SeasonalEvent, value: Date = new Date()) {
  const today = londonDateKey(value);
  if (today < event.startDate || today > event.endDate) return 0;
  return dateKeyToUtcDay(event.endDate) - dateKeyToUtcDay(today) + 1;
}

export function formatSeasonalDate(dateKey: string, includeYear = false) {
  const date = new Date(`${dateKey}T12:00:00.000Z`);
  return new Intl.DateTimeFormat("en-GB", {
    day: "numeric",
    month: "short",
    ...(includeYear ? { year: "numeric" as const } : {}),
    timeZone: "UTC",
  }).format(date);
}

export function formatSeasonalRange(item: SeasonalEvent) {
  const sameYear = item.startDate.slice(0, 4) === item.endDate.slice(0, 4);
  return `${formatSeasonalDate(item.startDate)} – ${formatSeasonalDate(item.endDate, !sameYear)}`;
}
