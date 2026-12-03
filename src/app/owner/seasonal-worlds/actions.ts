"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import { requireOwner } from "@/lib/owner/auth";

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
