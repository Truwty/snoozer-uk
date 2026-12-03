"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import { requireOwner } from "@/lib/owner/auth";
import { createSeasonalCosmeticCoupon } from "@/lib/achievement-shop-live-service";

const eventIds = ["new-year","valentines","halloween","thanksgiving","anniversary","christmas"] as const;
const reasonSchema = z.string().trim().min(8).max(500);

function finish(result: string): never {
  revalidatePath("/owner/seasonal-worlds");
  revalidatePath("/", "layout");
  redirect("/owner/seasonal-worlds?result=" + encodeURIComponent(result));
}

async function ownerAal2Client() {
  const { client } = await requireOwner();
  const assurance = await client.auth.mfa.getAuthenticatorAssuranceLevel();
  if (assurance.error || assurance.data?.currentLevel !== "aal2") {
    redirect("/owner/security?reason=mfa_required");
  }
  return client;
}

function londonDateTimeToIso(value: string) {
  const match = /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})$/.exec(value);
  if (!match) throw new Error("invalid_date");
  const [year, month, day, hour, minute] = match.slice(1).map(Number);
  const utcGuess = Date.UTC(year, month - 1, day, hour, minute);
  const offsetName = new Intl.DateTimeFormat("en-GB", {
    timeZone: "Europe/London",
    timeZoneName: "shortOffset",
  }).formatToParts(new Date(utcGuess)).find((part) => part.type === "timeZoneName")?.value ?? "GMT";
  const offset = /GMT(?:([+-])(\d{1,2})(?::(\d{2}))?)?/.exec(offsetName);
  const sign = offset?.[1] === "-" ? -1 : 1;
  const offsetMinutes = offset?.[1] ? sign * (Number(offset[2]) * 60 + Number(offset[3] ?? 0)) : 0;
  const instant = new Date(utcGuess - offsetMinutes * 60_000);
  const local = new Intl.DateTimeFormat("en-GB", {
    timeZone: "Europe/London",
    year: "numeric", month: "2-digit", day: "2-digit",
    hour: "2-digit", minute: "2-digit", hourCycle: "h23",
  }).formatToParts(instant);
  const parts = Object.fromEntries(local.map((part) => [part.type, part.value]));
  if (Number(parts.year) !== year || Number(parts.month) !== month ||
      Number(parts.day) !== day || Number(parts.hour) !== hour ||
      Number(parts.minute) !== minute) throw new Error("invalid_london_local_time");
  return instant.toISOString();
}

export async function setSeasonalCampaign(form: FormData) {
  const eventId = z.enum(eventIds).safeParse(form.get("event_id"));
  const eventYear = z.coerce.number().int().min(2020).max(2200).safeParse(form.get("event_year"));
  const title = z.string().trim().min(3).max(100).safeParse(form.get("title"));
  const tagline = z.string().max(180).safeParse(form.get("tagline"));
  const startDate = z.string().regex(/^\d{4}-\d{2}-\d{2}$/).safeParse(form.get("start_date"));
  const endDate = z.string().regex(/^\d{4}-\d{2}-\d{2}$/).safeParse(form.get("end_date"));
  const status = z.enum(["draft","scheduled","active","completed","paused","cancelled"]).safeParse(form.get("status"));
  const enabled = z.enum(["true","false"]).safeParse(form.get("enabled"));
  const reason = reasonSchema.safeParse(form.get("reason"));
  if (!eventId.success || !eventYear.success || !title.success || !tagline.success ||
      !startDate.success || !endDate.success || !status.success || !enabled.success || !reason.success ||
      endDate.data < startDate.data) finish("invalid");

  const client = await ownerAal2Client();
  const { data, error } = await client.rpc("owner_set_seasonal_campaign", {
    p_event_id: eventId.data,
    p_event_year: eventYear.data,
    p_title: title.data,
    p_tagline: tagline.data,
    p_start_date: startDate.data,
    p_end_date: endDate.data,
    p_status: status.data,
    p_enabled: enabled.data === "true",
    p_reason: reason.data,
  });
  if (error || data !== true) finish(error?.code === "42501" ? "mfa_required" : "save_failed");
  finish("campaign_saved");
}

export async function setSeasonalOverride(form: FormData) {
  const mode = z.enum(["force_event","force_standard"]).safeParse(form.get("override_mode"));
  const eventIdRaw = z.string().safeParse(form.get("event_id") ?? "");
  const startsRaw = z.string().length(16).safeParse(form.get("starts_at"));
  const endsRaw = z.string().length(16).safeParse(form.get("ends_at"));
  const reason = reasonSchema.safeParse(form.get("reason"));
  if (!mode.success || !eventIdRaw.success || !startsRaw.success || !endsRaw.success || !reason.success) finish("invalid");
  const eventId = mode.data === "force_event" ? z.enum(eventIds).safeParse(eventIdRaw.data) : { success: true as const, data: null };
  if (!eventId.success) finish("invalid");
  let startsAt: string;
  let endsAt: string;
  try {
    startsAt = londonDateTimeToIso(startsRaw.data);
    endsAt = londonDateTimeToIso(endsRaw.data);
  } catch {
    finish("invalid_london_time");
  }
  const startMs = Date.parse(startsAt);
  const endMs = Date.parse(endsAt);
  if (!Number.isFinite(startMs) || !Number.isFinite(endMs) || endMs <= startMs ||
      endMs - startMs > 30 * 24 * 60 * 60_000 || endMs <= Date.now() ||
      startMs > Date.now() + 24 * 60 * 60_000) finish("invalid");

  const client = await ownerAal2Client();
  const { data, error } = await client.rpc("owner_set_seasonal_event_override", {
    p_override_mode: mode.data,
    p_event_id: eventId.data,
    p_starts_at: startsAt,
    p_ends_at: endsAt,
    p_reason: reason.data,
  });
  if (error || data !== true) finish(error?.code === "42501" ? "mfa_required" : "save_failed");
  finish("override_saved");
}

export async function revokeSeasonalOverride(form: FormData) {
  const reason = reasonSchema.safeParse(form.get("reason"));
  if (!reason.success) finish("invalid");
  const client = await ownerAal2Client();
  const { data, error } = await client.rpc("owner_revoke_seasonal_event_override", {
    p_reason: reason.data,
  });
  if (error || data !== true) finish(error?.code === "42501" ? "mfa_required" : "no_active_override");
  finish("override_revoked");
}


export async function setSeasonalChallenge(form: FormData) {
  const eventId = z.enum(eventIds).safeParse(form.get("event_id"));
  const eventYear = z.coerce.number().int().min(2020).max(2200).safeParse(form.get("event_year"));
  const slug = z.string().regex(/^[a-z][a-z0-9-]{1,63}$/).safeParse(form.get("slug"));
  const title = z.string().trim().min(3).max(100).safeParse(form.get("title"));
  const description = z.string().trim().min(10).max(240).safeParse(form.get("description"));
  const type = z.enum(["visit_days","profile_collection","community_milestone"]).safeParse(form.get("challenge_type"));
  const required = z.coerce.number().int().min(1).max(1000000).safeParse(form.get("required_count"));
  const points = z.coerce.number().int().min(0).max(10000).safeParse(form.get("points_reward"));
  const reward = z.string().regex(/^[a-z][a-z0-9-]{1,63}$/).or(z.literal("")).safeParse(form.get("reward_cosmetic_slug") ?? "");
  const startsRaw = z.string().length(16).safeParse(form.get("starts_at"));
  const endsRaw = z.string().length(16).safeParse(form.get("ends_at"));
  const enabled = z.enum(["true","false"]).safeParse(form.get("enabled"));
  const sortOrder = z.coerce.number().int().min(-100000).max(100000).safeParse(form.get("sort_order"));
  const reason = reasonSchema.safeParse(form.get("reason"));
  if (!eventId.success || !eventYear.success || !slug.success || !title.success || !description.success ||
      !type.success || !required.success || !points.success || !reward.success ||
      !startsRaw.success || !endsRaw.success || !enabled.success || !sortOrder.success || !reason.success) finish("invalid");
  let startsAt: string;
  let endsAt: string;
  try {
    startsAt = londonDateTimeToIso(startsRaw.data);
    endsAt = londonDateTimeToIso(endsRaw.data);
  } catch {
    finish("invalid_london_time");
  }
  if (Date.parse(endsAt) <= Date.parse(startsAt)) finish("invalid");
  const client = await ownerAal2Client();
  const { data, error } = await client.rpc("owner_set_seasonal_challenge", {
    p_event_id: eventId.data,
    p_event_year: eventYear.data,
    p_slug: slug.data,
    p_title: title.data,
    p_description: description.data,
    p_challenge_type: type.data,
    p_required_count: required.data,
    p_points_reward: points.data,
    p_reward_cosmetic_slug: reward.data || null,
    p_starts_at: startsAt,
    p_ends_at: endsAt,
    p_enabled: enabled.data === "true",
    p_sort_order: sortOrder.data,
    p_reason: reason.data,
  });
  if (error || data !== true) finish(error?.code === "42501" ? "mfa_required" : "save_failed");
  finish("challenge_saved");
}

export async function setSeasonalDailyReward(form: FormData) {
  const eventId = z.enum(eventIds).safeParse(form.get("event_id"));
  const eventYear = z.coerce.number().int().min(2020).max(2200).safeParse(form.get("event_year"));
  const dayIndex = z.coerce.number().int().min(1).max(31).safeParse(form.get("day_index"));
  const claimDate = z.string().regex(/^\\d{4}-\\d{2}-\\d{2}$/).safeParse(form.get("claim_date"));
  const title = z.string().trim().min(3).max(100).safeParse(form.get("title"));
  const description = z.string().max(240).safeParse(form.get("description"));
  const points = z.coerce.number().int().min(0).max(10000).safeParse(form.get("points_reward"));
  const reward = z.string().regex(/^[a-z][a-z0-9-]{1,63}$/).or(z.literal("")).safeParse(form.get("reward_cosmetic_slug") ?? "");
  const enabled = z.enum(["true","false"]).safeParse(form.get("enabled"));
  const reason = reasonSchema.safeParse(form.get("reason"));
  if (!eventId.success || !eventYear.success || !dayIndex.success || !claimDate.success || !title.success ||
      !description.success || !points.success || !reward.success || !enabled.success || !reason.success) finish("invalid");
  const client = await ownerAal2Client();
  const { data, error } = await client.rpc("owner_set_seasonal_daily_reward", {
    p_event_id: eventId.data,
    p_event_year: eventYear.data,
    p_day_index: dayIndex.data,
    p_claim_date: claimDate.data,
    p_title: title.data,
    p_description: description.data,
    p_points_reward: points.data,
    p_reward_cosmetic_slug: reward.data || null,
    p_enabled: enabled.data === "true",
    p_reason: reason.data,
  });
  if (error || data !== true) finish(error?.code === "42501" ? "mfa_required" : "save_failed");
  finish("daily_reward_saved");
}

export async function setSeasonalChallengeProgress(form: FormData) {
  const challengeId = z.uuid().safeParse(form.get("challenge_id"));
  const ownerId = z.uuid().safeParse(form.get("owner_id"));
  const progress = z.coerce.number().int().min(0).max(1000000).safeParse(form.get("progress"));
  const reason = reasonSchema.safeParse(form.get("reason"));
  if (!challengeId.success || !ownerId.success || !progress.success || !reason.success) finish("invalid");
  const client = await ownerAal2Client();
  const { data, error } = await client.rpc("owner_set_seasonal_challenge_progress", {
    p_challenge_id: challengeId.data,
    p_owner_id: ownerId.data,
    p_progress: progress.data,
    p_reason: reason.data,
  });
  if (error || data !== true) finish(error?.code === "42501" ? "mfa_required" : "save_failed");
  finish("challenge_progress_saved");
}


export async function createSeasonalPromotion(form: FormData) {
  const campaignId = z.uuid().safeParse(form.get("campaign_id"));
  const name = z.string().trim().min(3).max(100).safeParse(form.get("name"));
  const description = z.string().max(240).safeParse(form.get("description"));
  const cosmeticSlug = z.string().regex(/^[a-z][a-z0-9-]{1,63}$/).safeParse(form.get("cosmetic_slug"));
  const percentRaw = z.string().safeParse(form.get("discount_percent") ?? "");
  const amountRaw = z.string().safeParse(form.get("discount_amount_pence") ?? "");
  const startsRaw = z.string().length(16).safeParse(form.get("starts_at"));
  const endsRaw = z.string().length(16).safeParse(form.get("ends_at"));
  const maxRaw = z.string().safeParse(form.get("max_redemptions") ?? "");
  const perCustomer = z.coerce.number().int().min(1).max(20).safeParse(form.get("max_per_customer"));
  const reason = reasonSchema.safeParse(form.get("reason"));
  const percent = percentRaw.success && percentRaw.data.trim() !== ""
    ? z.coerce.number().min(0.01).max(90).safeParse(percentRaw.data) : { success: true as const, data: null };
  const amount = amountRaw.success && amountRaw.data.trim() !== ""
    ? z.coerce.number().int().min(50).max(1000000).safeParse(amountRaw.data) : { success: true as const, data: null };
  const max = maxRaw.success && maxRaw.data.trim() !== ""
    ? z.coerce.number().int().min(1).max(100000).safeParse(maxRaw.data) : { success: true as const, data: null };
  if (!campaignId.success || !name.success || !description.success || !cosmeticSlug.success ||
      !percent.success || !amount.success || !startsRaw.success || !endsRaw.success ||
      !max.success || !perCustomer.success || !reason.success ||
      (percent.data === null) === (amount.data === null)) finish("invalid");
  let startsAt: string;
  let endsAt: string;
  try {
    startsAt = londonDateTimeToIso(startsRaw.data);
    endsAt = londonDateTimeToIso(endsRaw.data);
  } catch {
    finish("invalid_london_time");
  }
  if (Date.parse(endsAt) <= Date.parse(startsAt)) finish("invalid");

  const client = await ownerAal2Client();
  const { data, error } = await client.rpc("owner_create_seasonal_promotion", {
    p_campaign_id: campaignId.data,
    p_name: name.data,
    p_description: description.data,
    p_cosmetic_slug: cosmeticSlug.data,
    p_discount_percent: percent.data,
    p_discount_amount_pence: amount.data,
    p_starts_at: startsAt,
    p_ends_at: endsAt,
    p_max_redemptions: max.data,
    p_max_per_customer: perCustomer.data,
    p_reason: reason.data,
  });
  if (error || typeof data !== "string" || !z.uuid().safeParse(data).success) {
    finish(error?.code === "42501" ? "mfa_required" : "promotion_create_failed");
  }
  finish("promotion_created");
}

export async function activateSeasonalPromotion(form: FormData) {
  const promotionId = z.uuid().safeParse(form.get("promotion_id"));
  const reason = reasonSchema.safeParse(form.get("reason"));
  if (!promotionId.success || !reason.success) finish("invalid");
  const client = await ownerAal2Client();
  const { data, error } = await client.rpc("owner_get_seasonal_promotion_activation_data", {
    p_promotion_id: promotionId.data,
  });
  if (error || !data || typeof data !== "object") finish("promotion_activation_failed");

  const config = z.object({
    id: z.uuid(),
    name: z.string().min(3).max(100),
    discountPercent: z.number().nullable(),
    discountAmountPence: z.number().int().nullable(),
    startsAt: z.string(),
    endsAt: z.string(),
    maxRedemptions: z.number().int().nullable(),
    priceId: z.string().regex(/^price_[A-Za-z0-9]{1,128}$/),
    productId: z.string().regex(/^prod_[A-Za-z0-9]{1,128}$/),
    originalPricePence: z.number().int().min(50),
    currency: z.literal("gbp"),
  }).safeParse(data);
  if (!config.success || Date.parse(config.data.startsAt) >= Date.parse(config.data.endsAt) ||
      Date.parse(config.data.endsAt) <= Date.now()) finish("promotion_activation_failed");

  const discountPence = config.data.discountPercent !== null
    ? Math.round(config.data.originalPricePence * config.data.discountPercent / 100)
    : config.data.discountAmountPence;
  if (!discountPence || discountPence < 1 || discountPence > config.data.originalPricePence - 50) {
    finish("promotion_activation_failed");
  }

  try {
    const coupon = await createSeasonalCosmeticCoupon({
      promotionId: config.data.id,
      name: config.data.name,
      productId: config.data.productId,
      originalPricePence: config.data.originalPricePence,
      discountPence,
      startsAt: config.data.startsAt,
      endsAt: config.data.endsAt,
      maxRedemptions: config.data.maxRedemptions,
    });
    const { data: activated, error: activationError } = await client.rpc("owner_activate_seasonal_shop_promotion", {
      p_promotion_id: config.data.id,
      p_coupon_id: coupon.couponId,
      p_product_id: coupon.productId,
      p_original_price: config.data.originalPricePence,
      p_discount_amount: coupon.discountPence,
      p_reason: reason.data,
    });
    if (activationError || activated !== true) {
      throw new Error(activationError?.message ?? "The audited seasonal promotion activation could not be completed.");
    }
  } catch (error) {
    console.error("Seasonal Stripe coupon activation failed:", error);
    finish("promotion_activation_failed");
  }
  finish("promotion_activated");
}


export async function saveSeasonalGiveaway(form: FormData) {
  const rawId = z.string().safeParse(form.get("giveaway_id") ?? "");
  const giveawayId = rawId.success && rawId.data.trim() !== ""
    ? z.uuid().safeParse(rawId.data)
    : { success: true as const, data: null };
  const campaignId = z.uuid().safeParse(form.get("campaign_id"));
  const slug = z.string().regex(/^[a-z][a-z0-9-]{1,63}$/).safeParse(form.get("slug"));
  const title = z.string().trim().min(3).max(120).safeParse(form.get("title"));
  const description = z.string().trim().min(10).max(1000).safeParse(form.get("description"));
  const prize = z.string().trim().min(3).max(240).safeParse(form.get("prize_description"));
  const startsRaw = z.string().length(16).safeParse(form.get("starts_at"));
  const endsRaw = z.string().length(16).safeParse(form.get("ends_at"));
  const status = z.enum(["draft","scheduled","open","closed","cancelled"]).safeParse(form.get("status"));
  const reason = reasonSchema.safeParse(form.get("reason"));
  if (!giveawayId.success || !campaignId.success || !slug.success || !title.success
    || !description.success || !prize.success || !startsRaw.success || !endsRaw.success
    || !status.success || !reason.success) finish("invalid");

  let startsAt: string;
  let endsAt: string;
  try {
    startsAt = londonDateTimeToIso(startsRaw.data);
    endsAt = londonDateTimeToIso(endsRaw.data);
  } catch {
    finish("invalid_london_time");
  }
  if (Date.parse(endsAt) <= Date.parse(startsAt)) finish("invalid");

  const client = await ownerAal2Client();
  const { data, error } = await client.rpc("owner_set_seasonal_giveaway", {
    p_giveaway_id: giveawayId.data,
    p_campaign_id: campaignId.data,
    p_slug: slug.data,
    p_title: title.data,
    p_description: description.data,
    p_prize_description: prize.data,
    p_starts_at: startsAt,
    p_ends_at: endsAt,
    p_status: status.data,
    p_reason: reason.data,
  });
  if (error || typeof data !== "string" || !z.uuid().safeParse(data).success) {
    finish(error?.code === "42501" ? "mfa_required" : "giveaway_save_failed");
  }
  revalidatePath("/events");
  finish("giveaway_saved");
}

export async function drawSeasonalGiveaway(form: FormData) {
  const giveawayId = z.uuid().safeParse(form.get("giveaway_id"));
  const reason = reasonSchema.safeParse(form.get("reason"));
  if (!giveawayId.success || !reason.success) finish("invalid");
  const client = await ownerAal2Client();
  const { data, error } = await client.rpc("owner_draw_seasonal_giveaway", {
    p_giveaway_id: giveawayId.data,
    p_reason: reason.data,
  });
  if (error || !data || typeof data !== "object") {
    finish(error?.code === "42501" ? "mfa_required" : "giveaway_draw_failed");
  }
  const result = data as { drawn?: unknown; reason?: unknown };
  if (result.drawn !== true && result.reason === "no_entries") {
    finish("giveaway_empty");
  }
  if (result.drawn !== true) finish("giveaway_draw_failed");
  revalidatePath("/events");
  finish("giveaway_drawn");
}


export async function createSeasonalCommunityAnnouncementDraft(form: FormData) {
  const campaignId = z.uuid().safeParse(form.get("campaign_id"));
  const title = z.string().trim().min(4).max(180).safeParse(form.get("title"));
  const body = z.string().trim().min(10).max(2000).safeParse(form.get("body"));
  if (!campaignId.success || !title.success || !body.success) finish("invalid");

  const client = await ownerAal2Client();
  const { data, error } = await client.rpc("owner_community_announcement_save_draft", {
    p_category: "events",
    p_title: title.data,
    p_body: body.data,
    p_priority: "normal",
  });
  if (error || !z.uuid().safeParse(data).success) {
    finish(error?.code === "42501" ? "mfa_required" : "community_draft_failed");
  }
  revalidatePath("/owner/announcements");
  finish("community_draft_created");
}
