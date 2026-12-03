"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import { requireOwner } from "@/lib/owner/auth";

const eventIdSchema = z.enum(["new-year","valentines","halloween","thanksgiving","anniversary","christmas"]);
const yearSchema = z.coerce.number().int().min(2024).max(2100);
const dateSchema = z.iso.date();
const reasonSchema = z.string().trim().min(8).max(500);

function returnTo(status: string): never {
  redirect("/owner/seasonal-worlds?status=" + encodeURIComponent(status));
}

async function ownerAal2(client: Awaited<ReturnType<typeof requireOwner>>["client"]) {
  const { data, error } = await client.auth.mfa.getAuthenticatorAssuranceLevel();
  return !error && data?.currentLevel === "aal2";
}

export async function saveSeasonalEventOverride(form: FormData) {
  const eventId = eventIdSchema.safeParse(form.get("event_id"));
  const seasonYear = yearSchema.safeParse(form.get("season_year"));
  const enabled = z.enum(["true","false"]).safeParse(form.get("enabled"));
  const startDate = dateSchema.safeParse(form.get("start_date"));
  const endDate = dateSchema.safeParse(form.get("end_date"));
  const reason = reasonSchema.safeParse(form.get("reason"));
  if (!eventId.success || !seasonYear.success || !enabled.success
    || !startDate.success || !endDate.success || !reason.success
    || endDate.data < startDate.data
    || Date.parse(endDate.data) - Date.parse(startDate.data) > 44 * 86_400_000
    || startDate.data < `${seasonYear.data}-01-01`
    || endDate.data > `${seasonYear.data + 1}-01-31`) returnTo("invalid");

  const { client } = await requireOwner();
  if (!await ownerAal2(client)) returnTo("mfa-required");

  const { data, error } = await client.rpc("owner_set_seasonal_event_override", {
    p_event_id: eventId.data,
    p_season_year: seasonYear.data,
    p_enabled: enabled.data === "true",
    p_start_date: startDate.data,
    p_end_date: endDate.data,
    p_reason: reason.data,
  });
  if (error || data !== true) returnTo(error?.code === "42501" ? "mfa-required" : "save-failed");

  revalidatePath("/", "layout");
  revalidatePath("/events");
  revalidatePath("/owner/seasonal-worlds");
  returnTo("saved");
}

export async function clearSeasonalEventOverride(form: FormData) {
  const eventId = eventIdSchema.safeParse(form.get("event_id"));
  const seasonYear = yearSchema.safeParse(form.get("season_year"));
  const reason = reasonSchema.safeParse(form.get("reason"));
  if (!eventId.success || !seasonYear.success || !reason.success) returnTo("invalid");

  const { client } = await requireOwner();
  if (!await ownerAal2(client)) returnTo("mfa-required");

  const { data, error } = await client.rpc("owner_clear_seasonal_event_override", {
    p_event_id: eventId.data,
    p_season_year: seasonYear.data,
    p_reason: reason.data,
  });
  if (error || data !== true) returnTo(error?.code === "42501" ? "mfa-required" : "save-failed");

  revalidatePath("/", "layout");
  revalidatePath("/events");
  revalidatePath("/owner/seasonal-worlds");
  returnTo("reset");
}
