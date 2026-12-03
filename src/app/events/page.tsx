import Link from "next/link";
import { z } from "zod";
import { SiteHeader } from "@/components/site-header";
import { SiteFooter } from "@/components/site-footer";
import { anonymousClient, sessionClient } from "@/lib/supabase";
import { getActiveSeasonalEvent, getLondonDateKey, getSeasonalEventsForYear } from "@/lib/seasonal-calendar";
import { getCurrentAccountLocale } from "@/lib/locale-server";
import { claimSeasonalChallenge, claimSeasonalDailyReward, enterSeasonalGiveaway, recordSeasonalDailyVisit } from "./actions";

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

const eventProgressSchema = z.object({
  campaign: z.object({
    eventId: z.enum(["new-year","valentines","halloween","thanksgiving","anniversary","christmas"]),
    year: z.number().int(),
    title: z.string(),
    tagline: z.string(),
    startDate: z.string(),
    endDate: z.string(),
  }).nullable(),
  challenges: z.array(z.object({
    id: z.uuid(),
    slug: z.string(),
    title: z.string(),
    description: z.string(),
    type: z.enum(["visit_days","profile_collection","community_milestone"]),
    required: z.number().int().positive(),
    pointsReward: z.number().int().nonnegative(),
    rewardCosmeticSlug: z.string().nullable(),
    progress: z.number().int().nonnegative(),
    completedAt: z.string().nullable(),
    claimedAt: z.string().nullable(),
    canClaim: z.boolean(),
  })).max(100),
  dailyRewards: z.array(z.object({
    id: z.uuid(),
    dayIndex: z.number().int(),
    claimDate: z.string(),
    title: z.string(),
    description: z.string(),
    pointsReward: z.number().int().nonnegative(),
    rewardCosmeticSlug: z.string().nullable(),
    claimedAt: z.string().nullable(),
    canClaim: z.boolean(),
  })).max(100),
  points: z.number().int(),
});

const seasonalGiveawaySchema = z.array(z.object({
  id: z.uuid(),
  eventId: z.enum(["new-year","valentines","halloween","thanksgiving","anniversary","christmas"]),
  year: z.number().int(),
  title: z.string().min(3).max(120),
  description: z.string().min(10).max(1000),
  prizeDescription: z.string().min(3).max(240),
  startsAt: z.string().datetime({ offset: true }),
  endsAt: z.string().datetime({ offset: true }),
  status: z.enum(["scheduled","open","closed","drawn"]),
  rulesVersion: z.string().min(12).max(80),
  entryCount: z.number().int().nonnegative(),
  entered: z.boolean(),
})).max(100);

async function readSeasonalGiveaways(year: number) {
  try {
    const session = await sessionClient();
    const { data: authData, error: authError } = await session.auth.getUser();
    const client = !authError && authData.user?.email_confirmed_at
      ? session
      : anonymousClient();
    const { data, error } = await client.rpc("get_seasonal_giveaways", {
      p_from_year: year,
    });
    if (error) {
      console.error("Seasonal giveaway read failed:", error.code ?? "unknown");
      return [];
    }
    const parsed = seasonalGiveawaySchema.safeParse(data);
    if (!parsed.success) {
      console.error("Seasonal giveaway read returned an invalid payload.");
      return [];
    }
    return parsed.data;
  } catch {
    return [];
  }
}

async function readSignedInSeasonalProgress() {
  try {
    const client = await sessionClient();
    const { data: authData, error: authError } = await client.auth.getUser();
    if (authError || !authData.user?.email_confirmed_at) {
      return { signedIn: false, progress: null };
    }

    // Daily participation is recorded only after the account holder chooses
    // the explicit check-in action below.
    const { data, error } = await client.rpc("get_my_seasonal_event_progress");
    if (error) {
      console.error("Seasonal progress read failed:", error.code ?? "unknown");
      return { signedIn: true, progress: null };
    }
    const parsed = eventProgressSchema.safeParse(data);
    return { signedIn: true, progress: parsed.success ? parsed.data : null };
  } catch {
    // Public events remain available during auth or database outages.
    return { signedIn: false, progress: null };
  }
}

function progressMessage(value?: string) {
  const messages: Record<string,string> = {
    "check-in-recorded": "Today's check-in has been recorded.",
    "check-in-already-recorded": "You have already checked in today.",
    "check-in-failed": "Your check-in could not be recorded.",
    "challenge-claimed": "Challenge reward claimed and added to your collection.",
    "daily-claimed": "Today's reward has been added to your collection.",
    "already-claimed": "That reward has already been claimed.",
    "challenge-incomplete": "The challenge requirements have not been met yet.",
    "account-check-failed": "Your account could not be verified for this reward.",
    "claim-failed": "The reward could not be claimed. No new reward was confirmed.",
    "giveaway-entered": "Your free giveaway entry has been recorded.",
    "giveaway-already-entered": "You already have an entry in this giveaway.",
    "giveaway-entry-failed": "The giveaway entry could not be recorded. Check that the entry window is still open.",
    "giveaway-confirmation-required": "Confirm the 18+ eligibility requirement and accept the free-entry rules to enter.",
    invalid: "The reward request was invalid.",
  };
  return value ? messages[value] ?? "" : "";
}

function formatDate(value: string) {
  return new Intl.DateTimeFormat("en-GB", {
    day: "numeric", month: "long", year: "numeric", timeZone: "Europe/London",
  }).format(new Date(value + "T12:00:00Z"));
}
function formatLondonDateTime(value: string) {
  return new Intl.DateTimeFormat("en-GB", {
    dateStyle: "medium", timeStyle: "short", timeZone: "Europe/London",
  }).format(new Date(value));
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

export default async function SeasonalEventsPage({
  searchParams,
}: {
  searchParams: Promise<{ result?: string | string[] }>;
}) {
  const now = new Date();
  const today = getLondonDateKey(now);
  const year = Number(today.slice(0, 4));
  const [locale, campaignResult, seasonalViewer, giveaways, params] = await Promise.all([
    getCurrentAccountLocale(),
    anonymousClient().rpc("get_seasonal_campaigns", { p_from_year: year }),
    readSignedInSeasonalProgress(),
    readSeasonalGiveaways(year),
    searchParams,
  ]);
  const rawResult = Array.isArray(params.result) ? params.result[0] : params.result;
  const resultText = progressMessage(rawResult);
  const seasonalProgress = seasonalViewer.progress;
  const parsed = campaignSchema.safeParse(campaignResult.data);
  const campaigns = !campaignResult.error && parsed.success
    ? parsed.data
    : fallbackCampaigns(year);
  const configuredCurrent = !campaignResult.error && parsed.success
    ? campaigns.find((item) =>
        item.startDate <= today && item.endDate >= today &&
        (item.status === "scheduled" || item.status === "active")
      ) ?? null
    : null;
  const fallbackCurrent = !campaignResult.error && parsed.success
    ? null
    : getActiveSeasonalEvent(now);
  const current = configuredCurrent
    ? {
        eventId: configuredCurrent.eventId,
        year: configuredCurrent.year,
        startDate: configuredCurrent.startDate,
        endDate: configuredCurrent.endDate,
      }
    : fallbackCurrent
      ? {
          eventId: fallbackCurrent.id,
          year: fallbackCurrent.year,
          startDate: fallbackCurrent.startDate,
          endDate: fallbackCurrent.endDate,
        }
      : null;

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
            <strong>{current ? names[current.eventId] + " is live" : "Standard Snoozer theme"}</strong>
            <span>{current ? formatDate(current.startDate) + " – " + formatDate(current.endDate) : "The next seasonal world is listed below."}</span>
          </div>
        </div>
      </header>

      {giveaways.length > 0 && <section className="seasonal-giveaways stack" aria-labelledby="seasonal-giveaways-heading">
        <div className="seasonal-events-section-heading">
          <div>
            <p className="eyebrow">COMMUNITY / FREE ENTRY</p>
            <h2 id="seasonal-giveaways-heading">Seasonal giveaways</h2>
            <p className="muted">No purchase or subscription is required. One entry per email-verified Snoozer account.</p>
          </div>
          <span>18+ · Europe/London times</span>
        </div>
        {rawResult?.startsWith("giveaway-") && resultText && <p className="seasonal-reward-message" role="status">{resultText}</p>}
        <div className="seasonal-giveaway-grid">
          {giveaways.map((giveaway) => <article className="seasonal-giveaway-card" key={giveaway.id} data-status={giveaway.status}>
            <div className="seasonal-giveaway-card-top">
              <span className="eyebrow">{names[giveaway.eventId]} / {giveaway.year}</span>
              <span className={"seasonal-giveaway-state is-" + giveaway.status}>
                {giveaway.status === "open" ? "Open" : giveaway.status === "drawn" ? "Draw complete" : giveaway.status === "closed" ? "Entries closed" : "Upcoming"}
              </span>
            </div>
            <h3>{giveaway.title}</h3>
            <p>{giveaway.description}</p>
            <div className="seasonal-giveaway-prize">
              <span>THE PRIZE</span>
              <strong>{giveaway.prizeDescription}</strong>
            </div>
            <div className="seasonal-giveaway-meta">
              <span>{formatLondonDateTime(giveaway.startsAt)} – {formatLondonDateTime(giveaway.endsAt)}</span>
              <span>{giveaway.entryCount.toLocaleString("en-GB")} {giveaway.entryCount === 1 ? "entry" : "entries"}</span>
            </div>
            {giveaway.entered
              ? <p className="seasonal-giveaway-entered" role="status">You are entered. One entry per account.</p>
              : giveaway.status === "open" && seasonalViewer.signedIn
                ? <form action={enterSeasonalGiveaway} className="seasonal-giveaway-entry-form">
                    <input type="hidden" name="giveaway_id" value={giveaway.id}/>
                    <input type="hidden" name="rules_version" value={giveaway.rulesVersion}/>
                    <label>
                      <input type="checkbox" name="age_confirmed" value="on" required/>
                      <span>I confirm that I am 18 or over, am legally eligible to enter where I live, and accept the free-entry rules and <Link href="/terms">Terms</Link>.</span>
                    </label>
                    <button className="button primary small" type="submit">Enter for free</button>
                  </form>
                : giveaway.status === "open"
                  ? <Link className="button small" href="/sign-in?next=%2Fevents">Sign in with an email-verified account to enter for free</Link>
                  : <p className="seasonal-giveaway-entered">{giveaway.status === "drawn" ? "The draw has been completed." : giveaway.status === "closed" ? "Entries are closed." : "Entries have not opened yet."}</p>}
            <small className="seasonal-giveaway-terms">Free entry. No purchase or paid membership is involved. Entrants must be 18+ and legally eligible. Entry is limited to one per email-verified account.</small>
          </article>)}
        </div>
      </section>}

      {seasonalProgress?.campaign && <section className="seasonal-progress stack" aria-labelledby="seasonal-progress-heading">
        <div className="seasonal-events-section-heading">
          <div><p className="eyebrow">TAKE PART</p><h2 id="seasonal-progress-heading">{seasonalProgress.campaign.title} rewards</h2>
            <p className="muted">{seasonalProgress.campaign.tagline}</p></div>
          <div className="seasonal-points-total"><strong>{seasonalProgress.points.toLocaleString("en-GB")}</strong><span>seasonal points</span></div>
        </div>
        {resultText && !rawResult?.startsWith("giveaway-") && <p className="seasonal-reward-message" role="status">{resultText}</p>}
        <div className="seasonal-checkin-row">
          <p>Check in on the days you visit to make progress towards the event challenges. This records one activity day for your account.</p>
          <form action={recordSeasonalDailyVisit}>
            <button className="button primary small" type="submit">Check in today</button>
          </form>
        </div>
        {seasonalProgress.challenges.length > 0 && <div className="seasonal-reward-grid">
          {seasonalProgress.challenges.map((challenge) => {
            const percent = Math.min(100,Math.round(challenge.progress/challenge.required*100));
            return <article className="seasonal-reward-card" key={challenge.id}>
              <div className="seasonal-reward-card-heading">
                <div><p className="eyebrow">SEASONAL CHALLENGE</p><h3>{challenge.title}</h3></div>
                <span>{challenge.pointsReward.toLocaleString("en-GB")} pts</span>
              </div>
              <p>{challenge.description}</p>
              <div className="seasonal-progress-track" role="progressbar" aria-label={challenge.title + " progress"} aria-valuemin={0} aria-valuemax={challenge.required} aria-valuenow={Math.min(challenge.progress,challenge.required)}>
                <span style={{width: percent + "%"}}/>
              </div>
              <div className="seasonal-reward-card-bottom">
                <span>{Math.min(challenge.progress,challenge.required)} / {challenge.required}</span>
                {challenge.claimedAt
                  ? <span className="seasonal-reward-status">Claimed</span>
                  : challenge.canClaim
                    ? <form action={claimSeasonalChallenge}>
                        <input type="hidden" name="challenge_id" value={challenge.id}/>
                        <button className="button primary small" type="submit">Claim reward</button>
                      </form>
                    : <span className="seasonal-reward-status">In progress</span>}
              </div>
            </article>;
          })}
        </div>}
        {seasonalProgress.dailyRewards.length > 0 && <div className="seasonal-daily-rewards">
          <div><h3>Daily rewards</h3><p className="muted">One claim per day, based on Europe/London.</p></div>
          <div className="seasonal-daily-rewards-grid">
            {seasonalProgress.dailyRewards.map((reward) => <article key={reward.id} data-claimed={reward.claimedAt ? "true" : "false"}>
              <span className="seasonal-daily-day">DAY {reward.dayIndex}</span>
              <strong>{reward.title}</strong>
              <p>{reward.description}</p>
              {reward.claimedAt
                ? <span className="seasonal-reward-status">Claimed</span>
                : reward.canClaim
                  ? <form action={claimSeasonalDailyReward}>
                      <input type="hidden" name="daily_reward_id" value={reward.id}/>
                      <button className="button primary small" type="submit">Claim today</button>
                    </form>
                  : <span className="seasonal-reward-status">{reward.pointsReward ? reward.pointsReward.toLocaleString("en-GB") + " points" : "Locked"}</span>}
            </article>)}
          </div>
        </div>}
      </section>}

      {!seasonalViewer.signedIn && <section className="seasonal-progress-join">
        <p>Sign in to take part in seasonal challenges and collect event rewards.</p>
        <Link className="button small" href="/sign-in?next=%2Fevents">Sign in</Link>
      </section>}

      <section className="stack" aria-labelledby="upcoming-seasonal-heading">
        <div className="seasonal-events-section-heading">
          <div><p className="eyebrow">THE CALENDAR</p><h2 id="upcoming-seasonal-heading">Upcoming worlds</h2></div>
          <div className="seasonal-events-section-actions">
            <span>Europe/London dates</span>
            <Link href="/collections">Browse collection archive ↗</Link>
          </div>
        </div>
        <div className="seasonal-events-grid">
          {upcoming.map((item) => {
            const active = current?.eventId === item.eventId && current.year === item.year;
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
          <Link href="/collections">Browse collection archive ↗</Link>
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
