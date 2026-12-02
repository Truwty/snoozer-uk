"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import { requireOwner } from "@/lib/owner/auth";

const destinationSchema = z.array(z.enum(["website", "discord", "yapper"])).min(1).max(3);
const titleSchema = z.string().trim().min(4).max(180);
const bodySchema = z.string().trim().min(10).max(2000);

async function ownerAal2Client() {
  const { client } = await requireOwner();
  const assurance = await client.auth.mfa.getAuthenticatorAssuranceLevel();
  if (assurance.error || assurance.data?.currentLevel !== "aal2") {
    redirect("/owner/announcements?result=mfa_required");
  }
  return client;
}

function finish(result: string): never {
  revalidatePath("/owner/announcements");
  revalidatePath("/account/notifications");
  redirect("/owner/announcements?result=" + encodeURIComponent(result));
}

function londonDateTimeToIso(value: string) {
  const match = /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})$/.exec(value);
  if (!match) throw new Error("invalid_date");
  const [year, month, day, hour, minute] = match.slice(1).map(Number);
  const utcGuess = Date.UTC(year, month - 1, day, hour, minute);
  const zone = new Intl.DateTimeFormat("en-GB", {
    timeZone: "Europe/London",
    timeZoneName: "shortOffset",
  }).formatToParts(new Date(utcGuess)).find((part) => part.type === "timeZoneName")?.value ?? "GMT";
  const offset = /GMT(?:([+-])(\d{1,2})(?::(\d{2}))?)?/.exec(zone);
  const sign = offset?.[1] === "-" ? -1 : 1;
  const offsetMinutes = offset?.[1] ? sign * (Number(offset[2]) * 60 + Number(offset[3] ?? 0)) : 0;
  const instant = new Date(utcGuess - offsetMinutes * 60_000);
  const local = new Intl.DateTimeFormat("en-GB", {
    timeZone: "Europe/London",
    year: "numeric", month: "2-digit", day: "2-digit",
    hour: "2-digit", minute: "2-digit", hourCycle: "h23",
  }).formatToParts(instant);
  const values = Object.fromEntries(local.map((part) => [part.type, part.value]));
  if (
    Number(values.year) !== year || Number(values.month) !== month ||
    Number(values.day) !== day || Number(values.hour) !== hour ||
    Number(values.minute) !== minute
  ) throw new Error("invalid_london_local_time");
  return instant.toISOString();
}

export async function createCommunityAnnouncement(form: FormData) {
  const mode = z.enum(["draft", "publish"]).safeParse(form.get("mode") ?? "publish");
  const category = z.enum(["updates", "events", "giveaways"]).safeParse(form.get("category"));
  const title = titleSchema.safeParse(form.get("title"));
  const body = bodySchema.safeParse(form.get("body"));
  const priority = z.enum(["normal", "important", "critical"]).safeParse(form.get("priority"));
  const destinations = destinationSchema.safeParse(form.getAll("destinations").map(String));
  const scheduledRaw = z.union([z.literal(""), z.string().min(16).max(16)]).safeParse(form.get("scheduledAt"));
  if (!mode.success || !category.success || !title.success || !body.success || !priority.success || !scheduledRaw.success) {
    finish("invalid");
  }

  const client = await ownerAal2Client();
  if (mode.data === "draft") {
    const { data, error } = await client.rpc("owner_community_announcement_save_draft", {
      p_category: category.data,
      p_title: title.data,
      p_body: body.data,
      p_priority: priority.data,
    });
    if (error || !z.uuid().safeParse(data).success) finish(error?.code === "42501" ? "mfa_required" : "failed");
    finish("draft_saved");
  }
  if (!destinations.success) finish("invalid");

  let scheduledAt: string | null = null;
  if (scheduledRaw.data) {
    try {
      scheduledAt = londonDateTimeToIso(scheduledRaw.data);
    } catch {
      finish("invalid");
    }
    if (Date.parse(scheduledAt) <= Date.now() + 60_000 || Date.parse(scheduledAt) > Date.now() + 90 * 24 * 60 * 60_000) {
      finish("invalid");
    }
  }

  const { data, error } = await client.rpc("owner_community_announcement_create", {
    p_category: category.data,
    p_title: title.data,
    p_body: body.data,
    p_priority: priority.data,
    p_destinations: [...new Set(destinations.data)],
    p_scheduled_at: scheduledAt,
  });
  if (error || !z.uuid().safeParse(data).success) finish(error?.code === "42501" ? "mfa_required" : "failed");
  finish(scheduledAt ? "scheduled" : "created");
}

export async function publishCommunityAnnouncementDraft(form: FormData) {
  const id = z.uuid().safeParse(form.get("id"));
  const destinations = destinationSchema.safeParse(form.getAll("destinations").map(String));
  const scheduledRaw = z.union([z.literal(""), z.string().min(16).max(16)]).safeParse(form.get("scheduledAt"));
  if (!id.success || !destinations.success || !scheduledRaw.success) finish("invalid");

  let scheduledAt: string | null = null;
  if (scheduledRaw.data) {
    try {
      scheduledAt = londonDateTimeToIso(scheduledRaw.data);
    } catch {
      finish("invalid");
    }
    if (Date.parse(scheduledAt) <= Date.now() + 60_000 || Date.parse(scheduledAt) > Date.now() + 90 * 24 * 60 * 60_000) {
      finish("invalid");
    }
  }

  const client = await ownerAal2Client();
  const { data, error } = await client.rpc("owner_community_announcement_publish_draft", {
    p_id: id.data,
    p_destinations: [...new Set(destinations.data)],
    p_scheduled_at: scheduledAt,
  });
  if (error || data !== true) finish(error?.code === "42501" ? "mfa_required" : "failed");
  finish(scheduledAt ? "scheduled" : "published_draft");
}

export async function cancelCommunityAnnouncement(form: FormData) {
  const id = z.uuid().safeParse(form.get("id"));
  if (!id.success) finish("invalid");
  const client = await ownerAal2Client();
  const { data, error } = await client.rpc("owner_community_announcement_cancel", { p_id: id.data });
  if (error || data !== true) finish(error?.code === "42501" ? "mfa_required" : "failed");
  finish("cancelled");
}

export async function retryCommunityAnnouncement(form: FormData) {
  const id = z.uuid().safeParse(form.get("id"));
  const provider = z.enum(["all", "website", "discord", "yapper"]).safeParse(form.get("provider"));
  if (!id.success || !provider.success) finish("invalid");
  const client = await ownerAal2Client();
  const { data, error } = await client.rpc("owner_community_announcement_retry", {
    p_id: id.data,
    p_provider: provider.data === "all" ? null : provider.data,
  });
  if (error || typeof data !== "number" || data < 1) finish(error?.code === "42501" ? "mfa_required" : "failed");
  finish("retried");
}
