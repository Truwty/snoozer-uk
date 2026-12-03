import Link from "next/link";
import { redirect } from "next/navigation";
import { z } from "zod";
import { requireOwner } from "@/lib/owner/auth";
import { getActiveSeasonalEvent, getLondonDateKey } from "@/lib/seasonal-calendar";
import { revokeSeasonalOverride, setSeasonalCampaign, setSeasonalOverride, setSeasonalChallenge, setSeasonalDailyReward, createSeasonalPromotion, activateSeasonalPromotion, saveSeasonalGiveaway, drawSeasonalGiveaway, createSeasonalCommunityAnnouncementDraft } from "./actions";

export const dynamic = "force-dynamic";
export const metadata = { title: "Owner · Seasonal Worlds", robots: { index: false, follow: false } };

const campaignSchema = z.object({
  id: z.uuid(),
  event_id: z.enum(["new-year","valentines","halloween","thanksgiving","anniversary","christmas"]),
  event_year: z.number().int(),
  title: z.string(),
  tagline: z.string(),
  start_date: z.string(),
  end_date: z.string(),
  status: z.enum(["draft","scheduled","active","completed","paused","cancelled"]),
  enabled: z.boolean(),
  assets: z.record(z.string(),z.unknown()),
  updated_at: z.string(),
});
const overrideSchema = z.object({
  id: z.uuid(),
  override_mode: z.enum(["force_event","force_standard"]),
  event_id: z.string().nullable(),
  starts_at: z.string(),
  ends_at: z.string(),
  reason: z.string(),
  created_at: z.string(),
}).nullable();
const challengeSchema = z.object({
  id: z.uuid(),
  event_id: z.enum(["new-year","valentines","halloween","thanksgiving","anniversary","christmas"]),
  event_year: z.number().int(),
  slug: z.string(),
  title: z.string(),
  description: z.string(),
  challenge_type: z.enum(["visit_days","profile_collection","community_milestone"]),
  required_count: z.number().int(),
  points_reward: z.number().int(),
  reward_cosmetic_slug: z.string().nullable(),
  starts_at: z.string(),
  ends_at: z.string(),
  enabled: z.boolean(),
  sort_order: z.number().int(),
});
const dailyRewardSchema = z.object({
  id: z.uuid(),
  event_id: z.enum(["new-year","valentines","halloween","thanksgiving","anniversary","christmas"]),
  event_year: z.number().int(),
  day_index: z.number().int(),
  claim_date: z.string(),
  title: z.string(),
  description: z.string(),
  points_reward: z.number().int(),
  reward_cosmetic_slug: z.string().nullable(),
  enabled: z.boolean(),
});
const promotionSchema = z.object({
  id: z.uuid(),
  campaignId: z.uuid(),
  eventId: z.enum(["new-year","valentines","halloween","thanksgiving","anniversary","christmas"]),
  eventYear: z.number().int(),
  name: z.string(),
  description: z.string(),
  discountPercent: z.number().nullable(),
  discountAmountPence: z.number().int().nullable(),
  cosmeticSlug: z.string(),
  startsAt: z.string(),
  endsAt: z.string(),
  maxRedemptions: z.number().int().nullable(),
  maxPerCustomer: z.number().int(),
  status: z.string(),
  stripeCouponId: z.string().nullable(),
  originalPricePence: z.number().int().nullable(),
  computedDiscountPence: z.number().int().nullable(),
  updatedAt: z.string(),
});
const giveawaySchema = z.object({
  id: z.uuid(),
  campaignId: z.uuid(),
  eventId: z.enum(["new-year","valentines","halloween","thanksgiving","anniversary","christmas"]),
  eventYear: z.number().int(),
  slug: z.string(),
  title: z.string(),
  description: z.string(),
  prizeDescription: z.string(),
  startsAt: z.string(),
  endsAt: z.string(),
  status: z.enum(["draft","scheduled","open","closed","drawn","cancelled"]),
  purchaseRequired: z.boolean(),
  rulesVersion: z.string(),
  entryCount: z.number().int().nonnegative(),
  winnerOwnerId: z.uuid().nullable(),
  drawnAt: z.string().nullable(),
  updatedAt: z.string(),
});

const adminSchema = z.object({
  campaigns: z.array(campaignSchema).max(24),
  override: overrideSchema,
  cosmetic_count: z.number(),
  promotion_count: z.number(),
  challenge_count: z.number(),
  challenges: z.array(challengeSchema).max(500),
  daily_rewards: z.array(dailyRewardSchema).max(1000),
});

const eventLabels = {
  "new-year": "New Year's",
  valentines: "Valentine's",
  halloween: "Halloween",
  thanksgiving: "Thanksgiving",
  anniversary: "Snoozer Anniversary",
  christmas: "Christmas",
} as const;

function londonDate(value: string) {
  return new Intl.DateTimeFormat("en-GB", {
    dateStyle: "medium", timeZone: "Europe/London",
  }).format(new Date(value + "T12:00:00Z"));
}
function londonDateTime(value: string) {
  return new Intl.DateTimeFormat("en-GB", {
    dateStyle: "medium", timeStyle: "short", timeZone: "Europe/London",
  }).format(new Date(value));
}
function londonDateTimeInput(value: string) {
  const parts = new Intl.DateTimeFormat("en-GB", {
    timeZone: "Europe/London",
    year: "numeric", month: "2-digit", day: "2-digit",
    hour: "2-digit", minute: "2-digit", hourCycle: "h23",
  }).formatToParts(new Date(value));
  const values = Object.fromEntries(parts.map((part) => [part.type, part.value]));
  return values.year + "-" + values.month + "-" + values.day + "T" + values.hour + ":" + values.minute;
}

function resultMessage(value?: string) {
  const messages: Record<string,string> = {
    campaign_saved: "Seasonal campaign settings saved and added to the Owner audit log.",
    challenge_saved: "Seasonal challenge saved and audited.",
    daily_reward_saved: "Daily reward saved and audited.",
    challenge_progress_saved: "Community milestone progress updated and audited.",
    promotion_created: "Promotion draft created. It is not live until a reviewed Stripe Coupon is activated.",
    promotion_activated: "The restricted one-time Stripe Coupon is active for the configured cosmetic.",
    promotion_create_failed: "The promotion draft could not be saved.",
    promotion_activation_failed: "Stripe or the approved Price mapping did not pass activation checks. No live offer was confirmed.",
    giveaway_saved: "Free seasonal giveaway saved and audited.",
    giveaway_drawn: "The giveaway draw has been recorded. The winner account is shown in the Owner record.",
    giveaway_empty: "The giveaway was closed, but no eligible entries were received.",
    giveaway_draw_failed: "The draw could not be completed. No winner was recorded.",
    community_draft_created: "Seasonal community announcement saved as a draft. It has not been sent to Discord or Yapper.",
    community_draft_failed: "The seasonal community announcement draft could not be saved.",

    override_saved: "Temporary theme override activated and audited.",
    override_revoked: "The temporary theme override was revoked.",
    invalid: "Check the event dates, status and required reason.",
    invalid_london_time: "That local time does not exist because of the UK daylight-saving change. Choose another time.",
    save_failed: "The database rejected the change. No settings were confirmed as saved.",
    mfa_required: "Verified Owner MFA (AAL2) is required for this action.",
    no_active_override: "There is no active override to revoke.",
  };
  return value ? messages[value] ?? "The requested action was not completed." : "";
}

export default async function OwnerSeasonalWorldsPage({
  searchParams,
}: {
  searchParams: Promise<{ result?: string }>;
}) {
  const { client } = await requireOwner();
  const assurance = await client.auth.mfa.getAuthenticatorAssuranceLevel();
  if (assurance.error || assurance.data?.currentLevel !== "aal2") {
    redirect("/owner/security?reason=mfa_required");
  }
  const params = await searchParams;
  const [adminResult, promotionResult, giveawayResult] = await Promise.all([
    client.rpc("owner_get_seasonal_admin_data"),
    client.rpc("owner_get_seasonal_promotions"),
    client.rpc("owner_get_seasonal_giveaways"),
  ]);
  const parsed = adminSchema.safeParse(adminResult.data);
  const promotionsParsed = z.array(promotionSchema).max(500).safeParse(promotionResult.data);
  const giveawaysParsed = z.array(giveawaySchema).max(500).safeParse(giveawayResult.data);
  const admin = !adminResult.error && parsed.success && !promotionResult.error && promotionsParsed.success
    && !giveawayResult.error && giveawaysParsed.success
    ? { ...parsed.data, promotions: promotionsParsed.data, giveaways: giveawaysParsed.data }
    : null;
  const error = adminResult.error ?? promotionResult.error ?? giveawayResult.error;
  const active = getActiveSeasonalEvent(new Date());
  const londonToday = getLondonDateKey(new Date());
  const message = resultMessage(params.result);
  const failed = ["invalid","invalid_london_time","save_failed","mfa_required","no_active_override","giveaway_draw_failed"].includes(params.result ?? "");

  return <main className="owner-seasonal stack">
    <header className="owner-seasonal-heading">
      <div>
        <p className="eyebrow">PRODUCT CONTROLS / SEASONAL WORLDS 3.0</p>
        <h1>Seasonal Worlds</h1>
        <p className="muted">Manage the six annual event windows, preview themes through controlled overrides and keep production dates explicit.</p>
        <div className="owner-seasonal-quick-links">
          <Link className="button button-small" href="/owner/announcements">Plan Discord &amp; Yapper announcements</Link>
          <Link className="button button-small" href="/events">View public event calendar</Link>
        </div>
      </div>
      <div className="owner-seasonal-status">
        <span className="owner-seasonal-status-dot" aria-hidden="true"/>
        <div><strong>{active ? eventLabels[active.id] : "Standard Snoozer theme"}</strong><span>Calculated from Europe/London · {londonToday}</span></div>
      </div>
    </header>

    {message && <p className={failed ? "owner-seasonal-alert is-error" : "owner-seasonal-alert"} role={failed ? "alert" : "status"}>{message}</p>}

    {error || !admin
      ? <section className="panel stack" role="alert">
          <h2>Seasonal control data unavailable</h2>
          <p className="muted">The campaign migration must be applied to the connected Supabase project before these controls can be used. No production settings have been changed by loading this page.</p>
        </section>
      : <>
          <section className="owner-seasonal-metrics" aria-label="Seasonal system totals">
            <article className="panel"><span>Seasonal cosmetics</span><strong>{admin.cosmetic_count}</strong><small>Catalogue entries, not all listed for sale</small></article>
            <article className="panel"><span>Promotion records</span><strong>{admin.promotion_count}</strong><small>Draft, reviewed or active records</small></article>
            <article className="panel"><span>Active challenges</span><strong>{admin.challenge_count}</strong><small>Challenge definitions</small></article>
            <article className="panel"><span>Daily rewards</span><strong>{admin.daily_rewards.length}</strong><small>Configured reward days</small></article>
          </section>

          <section className="panel stack">
            <div><h2>Temporary theme override</h2><p className="muted">Use for controlled previews or emergency recovery. Overrides expire automatically and never rewrite the annual calendar.</p></div>
            {admin.override
              ? <div className="owner-seasonal-override">
                  <div><strong>{admin.override.override_mode === "force_standard" ? "Standard Snoozer theme" : eventLabels[admin.override.event_id as keyof typeof eventLabels] ?? "Seasonal theme"}</strong>
                    <span>{londonDateTime(admin.override.starts_at)} – {londonDateTime(admin.override.ends_at)}</span>
                    <small>{admin.override.reason}</small>
                  </div>
                  <form action={revokeSeasonalOverride} className="owner-seasonal-inline-form">
                    <label>Revocation reason<input name="reason" minLength={8} maxLength={500} required placeholder="Why is the override ending?"/></label>
                    <button className="button button-small" type="submit">Revoke override</button>
                  </form>
                </div>
              : <p className="muted">No override is currently active.</p>}
            <form action={setSeasonalOverride} className="owner-seasonal-form">
              <label>Override mode
                <select name="override_mode" defaultValue="force_event">
                  <option value="force_event">Preview or force a seasonal world</option>
                  <option value="force_standard">Force the standard theme</option>
                </select>
              </label>
              <label>Seasonal world
                <select name="event_id" defaultValue="christmas">
                  <option value="new-year">New Year&apos;s</option>
                  <option value="valentines">Valentine&apos;s</option>
                  <option value="halloween">Halloween</option>
                  <option value="thanksgiving">Thanksgiving</option>
                  <option value="anniversary">Snoozer Anniversary</option>
                  <option value="christmas">Christmas</option>
                </select>
              </label>
              <label>Starts (Europe/London)<input type="datetime-local" name="starts_at" required/></label>
              <label>Ends (Europe/London)<input type="datetime-local" name="ends_at" required/></label>
              <label className="owner-seasonal-reason">Reason<input name="reason" minLength={8} maxLength={500} required placeholder="Record why this temporary override is required."/></label>
              <button className="button primary" type="submit">Save temporary override (AAL2)</button>
            </form>
          </section>

          <section className="stack">
            <div><h2>Annual campaign calendar</h2><p className="muted">Each event has its own record per year. Editing a date does not change the canonical recurring scheduler until you explicitly enable the event and save it.</p></div>
            <div className="owner-seasonal-campaigns">
              {admin.campaigns.map((campaign) => <article className="panel stack" key={campaign.id} data-season={campaign.event_id}>
                <div className="owner-seasonal-campaign-heading">
                  <div><p className="eyebrow">{eventLabels[campaign.event_id]} · {campaign.event_year}</p><h3>{campaign.title}</h3><p className="muted">{campaign.tagline}</p></div>
                  <span className={"owner-seasonal-state is-" + campaign.status}>{campaign.status.replaceAll("_"," ")}</span>
                </div>
                <form action={setSeasonalCampaign} className="owner-seasonal-form">
                  <input type="hidden" name="event_id" value={campaign.event_id}/>
                  <input type="hidden" name="event_year" value={campaign.event_year}/>
                  <label>Display title<input name="title" minLength={3} maxLength={100} required defaultValue={campaign.title}/></label>
                  <label>Tagline<input name="tagline" maxLength={180} defaultValue={campaign.tagline}/></label>
                  <label>Start date<input type="date" name="start_date" required defaultValue={campaign.start_date}/></label>
                  <label>End date<input type="date" name="end_date" required defaultValue={campaign.end_date}/></label>
                  <label>Status
                    <select name="status" defaultValue={campaign.status}>
                      <option value="draft">Draft</option><option value="scheduled">Scheduled</option>
                      <option value="active">Active</option><option value="completed">Completed</option>
                      <option value="paused">Paused</option><option value="cancelled">Cancelled</option>
                    </select>
                  </label>
                  <label>Enabled
                    <select name="enabled" defaultValue={String(campaign.enabled)}><option value="true">Enabled</option><option value="false">Disabled</option></select>
                  </label>
                  <label className="owner-seasonal-reason">Reason for change<input name="reason" minLength={8} maxLength={500} required placeholder="Record the campaign change."/></label>
                  <button className="button" type="submit">Save campaign (AAL2)</button>
                </form>
                <small className="muted">Current window: {londonDate(campaign.start_date)} – {londonDate(campaign.end_date)} · Updated {londonDateTime(campaign.updated_at)}</small>

                <section className="owner-seasonal-subsection stack">
                  <div>
                    <h4>Discord and Yapper event announcement</h4>
                    <p className="muted">Create a private draft in the existing community announcement system. It is not sent automatically. Open Community Announcements to choose Discord and/or Yapper, review the message and schedule delivery.</p>
                  </div>
                  <form action={createSeasonalCommunityAnnouncementDraft} className="owner-seasonal-form">
                    <input type="hidden" name="campaign_id" value={campaign.id}/>
                    <label className="owner-seasonal-reason">Announcement title
                      <input name="title" minLength={4} maxLength={180} required defaultValue={campaign.title + " is coming to Snoozer"}/>
                    </label>
                    <label className="owner-seasonal-reason">Announcement copy
                      <textarea name="body" minLength={10} maxLength={2000} rows={3} required defaultValue={campaign.tagline + " Explore the seasonal calendar and event details at https://snoozer.uk/events"}/>
                    </label>
                    <button className="button" type="submit">Save community announcement draft (AAL2)</button>
                    <small className="muted">Draft only · no Discord or Yapper message is sent by this action.</small>
                  </form>
                </section>

                <section className="owner-seasonal-subsection stack">
                  <div><h4>Challenges</h4><p className="muted">Progress is verified by the database. Browser input cannot grant points or collectibles.</p></div>
                  {admin.challenges.filter((item) => item.event_id===campaign.event_id && item.event_year===campaign.event_year).map((challenge) => <div className="owner-seasonal-record" key={challenge.id}>
                    <div><strong>{challenge.title}</strong><span>{challenge.slug} · {challenge.challenge_type.replaceAll("_"," ")} · {challenge.required_count} required · {challenge.points_reward} points{challenge.reward_cosmetic_slug ? " · "+challenge.reward_cosmetic_slug : ""}</span></div>
                    <span className={"owner-seasonal-state "+(challenge.enabled?"is-active":"")}>{challenge.enabled?"enabled":"disabled"}</span>
                  </div>)}
                  <details className="owner-seasonal-editor">
                    <summary>Add or update a challenge</summary>
                    <form action={setSeasonalChallenge} className="owner-seasonal-form">
                      <input type="hidden" name="event_id" value={campaign.event_id}/>
                      <input type="hidden" name="event_year" value={campaign.event_year}/>
                      <label>Challenge slug<input name="slug" minLength={2} maxLength={64} pattern="[a-z][a-z0-9-]+" required placeholder="visit-three-days"/></label>
                      <label>Challenge type<select name="challenge_type" defaultValue="visit_days"><option value="visit_days">Visit on separate days</option><option value="profile_collection">Collect seasonal cosmetics</option><option value="community_milestone">Community milestone</option></select></label>
                      <label>Title<input name="title" minLength={3} maxLength={100} required placeholder="Show up across three days"/></label>
                      <label>Required count<input type="number" name="required_count" min={1} max={1000000} defaultValue={3} required/></label>
                      <label className="owner-seasonal-reason">Description<input name="description" minLength={10} maxLength={240} required placeholder="Visit Snoozer on three separate event days."/></label>
                      <label>Points reward<input type="number" name="points_reward" min={0} max={10000} defaultValue={100} required/></label>
                      <label>Seasonal cosmetic reward (optional)<input name="reward_cosmetic_slug" maxLength={64} placeholder="christmas-snowfall-glow"/></label>
                      <label>Starts (Europe/London)<input type="datetime-local" name="starts_at" required defaultValue={campaign.start_date+"T00:00"}/></label>
                      <label>Ends (Europe/London)<input type="datetime-local" name="ends_at" required defaultValue={campaign.end_date+"T23:59"}/></label>
                      <label>Sort order<input type="number" name="sort_order" min={-100000} max={100000} defaultValue={10}/></label>
                      <label>Enabled<select name="enabled" defaultValue="true"><option value="true">Enabled</option><option value="false">Disabled</option></select></label>
                      <label className="owner-seasonal-reason">Reason<input name="reason" minLength={8} maxLength={500} required placeholder="Why is this challenge being changed?"/></label>
                      <button className="button" type="submit">Save challenge (AAL2)</button>
                    </form>
                  </details>
                </section>

                <section className="owner-seasonal-subsection stack">
                  <div><h4>Daily rewards</h4><p className="muted">Rewards can only be claimed on their assigned London-local date, once per account.</p></div>
                  {admin.daily_rewards.filter((item) => item.event_id===campaign.event_id && item.event_year===campaign.event_year).slice(0,31).map((reward) => <div className="owner-seasonal-record" key={reward.id}>
                    <div><strong>{reward.title}</strong><span>Day {reward.day_index} · {londonDate(reward.claim_date)} · {reward.points_reward} points{reward.reward_cosmetic_slug ? " · "+reward.reward_cosmetic_slug : ""}</span></div>
                    <span className={"owner-seasonal-state "+(reward.enabled?"is-active":"")}>{reward.enabled?"enabled":"disabled"}</span>
                  </div>)}
                  <details className="owner-seasonal-editor">
                    <summary>Add or update a daily reward</summary>
                    <form action={setSeasonalDailyReward} className="owner-seasonal-form">
                      <input type="hidden" name="event_id" value={campaign.event_id}/>
                      <input type="hidden" name="event_year" value={campaign.event_year}/>
                      <label>Day number<input type="number" name="day_index" min={1} max={31} defaultValue={1} required/></label>
                      <label>Claim date<input type="date" name="claim_date" min={campaign.start_date} max={campaign.end_date} required/></label>
                      <label>Title<input name="title" minLength={3} maxLength={100} required placeholder="Seasonal daily reward"/></label>
                      <label>Description<input name="description" maxLength={240} placeholder="Visit Snoozer to collect today's reward."/></label>
                      <label>Points reward<input type="number" name="points_reward" min={0} max={10000} defaultValue={25} required/></label>
                      <label>Seasonal cosmetic reward (optional)<input name="reward_cosmetic_slug" maxLength={64} placeholder="christmas-star-halo"/></label>
                      <label>Enabled<select name="enabled" defaultValue="true"><option value="true">Enabled</option><option value="false">Disabled</option></select></label>
                      <label className="owner-seasonal-reason">Reason<input name="reason" minLength={8} maxLength={500} required placeholder="Why is this daily reward being changed?"/></label>
                      <button className="button" type="submit">Save daily reward (AAL2)</button>
                    </form>
                  </details>
                </section>

                <section className="owner-seasonal-subsection stack">
                  <div>
                    <h4>Free community giveaways</h4>
                    <p className="muted">No purchase or subscription entry is permitted. Entrants must have email-verified accounts, confirm they are 18+, accept the versioned rules and receive one entry per account. Scheduled giveaways open automatically in the Europe/London window. Draws are random, recorded and idempotent.</p>
                  </div>
                  {admin.giveaways.filter((item) => item.campaignId===campaign.id).map((giveaway) => {
                    const canDraw = giveaway.status === "closed"
                      || (giveaway.status === "open" && Date.parse(giveaway.endsAt) <= Date.now());
                    return <article className="owner-seasonal-giveaway" key={giveaway.id}>
                      <div className="owner-seasonal-giveaway-heading">
                        <div><strong>{giveaway.title}</strong><span>{giveaway.slug} · {giveaway.entryCount.toLocaleString("en-GB")} eligible entries · {giveaway.prizeDescription}</span></div>
                        <span className={"owner-seasonal-state is-" + giveaway.status}>{giveaway.status}</span>
                      </div>
                      {giveaway.winnerOwnerId && <p className="owner-seasonal-winner">Winner account ID: <code>{giveaway.winnerOwnerId}</code> · Drawn {londonDateTime(giveaway.drawnAt ?? giveaway.updatedAt)}</p>}
                      <details className="owner-seasonal-editor">
                        <summary>Edit giveaway</summary>
                        <form action={saveSeasonalGiveaway} className="owner-seasonal-form">
                          <input type="hidden" name="giveaway_id" value={giveaway.id}/>
                          <input type="hidden" name="campaign_id" value={campaign.id}/>
                          <label>Slug<input name="slug" minLength={2} maxLength={64} defaultValue={giveaway.slug} required/></label>
                          <label>Title<input name="title" minLength={3} maxLength={120} defaultValue={giveaway.title} required/></label>
                          <label className="owner-seasonal-reason">Description<input name="description" minLength={10} maxLength={1000} defaultValue={giveaway.description} required/></label>
                          <label className="owner-seasonal-reason">Prize description<input name="prize_description" minLength={3} maxLength={240} defaultValue={giveaway.prizeDescription} required/></label>
                          <label>Starts (Europe/London)<input type="datetime-local" name="starts_at" defaultValue={londonDateTimeInput(giveaway.startsAt)} required/></label>
                          <label>Ends (Europe/London)<input type="datetime-local" name="ends_at" defaultValue={londonDateTimeInput(giveaway.endsAt)} required/></label>
                          <label>Status<select name="status" defaultValue={giveaway.status === "drawn" ? "closed" : giveaway.status} disabled={giveaway.status === "drawn"}>
                            <option value="draft">Draft</option><option value="scheduled">Scheduled</option><option value="open">Open now</option><option value="closed">Closed</option><option value="cancelled">Cancelled</option>
                          </select></label>
                          <label className="owner-seasonal-reason">Audit reason<input name="reason" minLength={8} maxLength={500} required placeholder="Why is this giveaway changing?"/></label>
                          <button className="button" type="submit" disabled={giveaway.status === "drawn"}>Save giveaway (AAL2)</button>
                        </form>
                      </details>
                      {canDraw && giveaway.status !== "drawn" && <form action={drawSeasonalGiveaway} className="owner-seasonal-draw">
                        <input type="hidden" name="giveaway_id" value={giveaway.id}/>
                        <label>Draw audit reason<input name="reason" minLength={8} maxLength={500} required placeholder="Record why the draw is taking place."/></label>
                        <button className="button primary" type="submit">Run random draw</button>
                      </form>}
                      {giveaway.status === "drawn" && <small className="muted">Draw is final. The winner is stored and receives an account notification. Repeat requests return the same result.</small>}
                      <small className="muted">Free entry only · Purchase required: {giveaway.purchaseRequired ? "true (invalid)" : "false"} · Rules {giveaway.rulesVersion}</small>
                    </article>;
                  })}
                  <details className="owner-seasonal-editor">
                    <summary>Create a free giveaway</summary>
                    <form action={saveSeasonalGiveaway} className="owner-seasonal-form">
                      <input type="hidden" name="campaign_id" value={campaign.id}/>
                      <input type="hidden" name="giveaway_id" value=""/>
                      <label>Slug<input name="slug" minLength={2} maxLength={64} required placeholder="winter-community-giveaway"/></label>
                      <label>Title<input name="title" minLength={3} maxLength={120} required placeholder="Winter community giveaway"/></label>
                      <label className="owner-seasonal-reason">Description<input name="description" minLength={10} maxLength={1000} required placeholder="Describe the giveaway and who can enter."/></label>
                      <label className="owner-seasonal-reason">Prize description<input name="prize_description" minLength={3} maxLength={240} required placeholder="One seasonal prize bundle"/></label>
                      <label>Starts (Europe/London)<input type="datetime-local" name="starts_at" required defaultValue={campaign.start_date+"T09:00"}/></label>
                      <label>Ends (Europe/London)<input type="datetime-local" name="ends_at" required defaultValue={campaign.end_date+"T23:59"}/></label>
                      <label>Status<select name="status" defaultValue="draft"><option value="draft">Draft</option><option value="scheduled">Scheduled</option><option value="open">Open now</option><option value="closed">Closed</option></select></label>
                      <label className="owner-seasonal-reason">Audit reason<input name="reason" minLength={8} maxLength={500} required placeholder="Why is this giveaway being created?"/></label>
                      <button className="button" type="submit">Create free giveaway (AAL2)</button>
                    </form>
                  </details>
                </section>

                <section className="owner-seasonal-subsection stack">
                  <div><h4>Limited-time cosmetic promotions</h4>
                    <p className="muted">Promotions apply to one approved seasonal cosmetic and a one-time Stripe payment only. Existing Plus, Pro and Studio subscriptions are excluded.</p>
                  </div>
                  {admin.promotions.filter((item) => item.eventId===campaign.event_id && item.eventYear===campaign.event_year).map((promotion) => <div className="owner-seasonal-record" key={promotion.id}>
                    <div><strong>{promotion.name}</strong>
                      <span>{promotion.cosmeticSlug} · {promotion.discountPercent !== null ? promotion.discountPercent+"% off" : "£"+((promotion.discountAmountPence ?? 0)/100).toFixed(2)+" off"} · {promotion.maxRedemptions ?? "Unlimited"} redemptions · {promotion.maxPerCustomer} per account</span>
                      <small>{promotion.status}{promotion.stripeCouponId ? " · "+promotion.stripeCouponId : ""}</small>
                    </div>
                    <span className={"owner-seasonal-state "+(promotion.status==="active"?"is-active":"")}>{promotion.status}</span>
                  </div>)}
                  <details className="owner-seasonal-editor">
                    <summary>Create a limited-time discount</summary>
                    <form action={createSeasonalPromotion} className="owner-seasonal-form">
                      <input type="hidden" name="campaign_id" value={campaign.id}/>
                      <label>Promotion name<input name="name" minLength={3} maxLength={100} required placeholder="Winter cosmetic offer"/></label>
                      <label>Eligible seasonal cosmetic slug<input name="cosmetic_slug" minLength={2} maxLength={64} pattern="[a-z][a-z0-9-]+" required placeholder="christmas-snow-frame"/></label>
                      <label>Discount percentage (0.01–90)<input type="number" name="discount_percent" min="0.01" max="90" step="0.01" placeholder="15"/></label>
                      <label>Or fixed discount in pence<input type="number" name="discount_amount_pence" min={50} max={1000000} placeholder="150"/></label>
                      <label className="owner-seasonal-reason">Description<input name="description" maxLength={240} placeholder="A limited seasonal cosmetic offer."/></label>
                      <label>Starts (Europe/London)<input type="datetime-local" name="starts_at" required defaultValue={campaign.start_date+"T00:00"}/></label>
                      <label>Ends (Europe/London)<input type="datetime-local" name="ends_at" required defaultValue={campaign.end_date+"T23:59"}/></label>
                      <label>Maximum redemptions<input type="number" name="max_redemptions" min={1} max={100000} placeholder="Leave blank for no configured limit"/></label>
                      <label>Maximum per account<input type="number" name="max_per_customer" min={1} max={20} defaultValue={1} required/></label>
                      <label className="owner-seasonal-reason">Reason for creating this offer<input name="reason" minLength={8} maxLength={500} required placeholder="Why is this seasonal discount being created?"/></label>
                      <button className="button" type="submit">Create promotion draft (AAL2)</button>
                    </form>
                  </details>
                  {admin.promotions.filter((item) => item.eventId===campaign.event_id && item.eventYear===campaign.event_year && item.status==="review_required").map((promotion) => <form action={activateSeasonalPromotion} className="owner-seasonal-activate" key={"activate-"+promotion.id}>
                    <input type="hidden" name="promotion_id" value={promotion.id}/>
                    <label>Activation audit reason<input name="reason" minLength={8} maxLength={500} required placeholder="Confirm the reviewed offer and Price mapping."/></label>
                    <button className="button primary" type="submit">Create restricted Stripe Coupon and activate</button>
                    <small className="muted">Requires an active Owner-approved GBP Price mapping in the Cosmetic Shop. This creates a one-time Coupon restricted to that Stripe Product.</small>
                  </form>)}
                </section>
              </article>)}
            </div>
          </section>
        </>}
  </main>;
}
