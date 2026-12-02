"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import { requireOwner } from "@/lib/owner/auth";

const componentSchema = z.string().regex(/^[a-z0-9][a-z0-9-]{1,63}$/);
const titleSchema = z.string().trim().min(6).max(160);
const descriptionSchema = z.string().trim().min(10).max(2000);
const severitySchema = z.enum(["minor", "major", "critical"]);
const componentListSchema = z.array(componentSchema).min(1).max(10);

async function ownerAal2Client() {
  const { client } = await requireOwner();
  const assurance = await client.auth.mfa.getAuthenticatorAssuranceLevel();
  if (assurance.error || assurance.data?.currentLevel !== "aal2") {
    redirect("/owner/status?result=mfa_required");
  }
  return client;
}

function finish(result: string): never {
  revalidatePath("/owner/status");
  revalidatePath("/");
  redirect("/owner/status?result=" + result);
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
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23",
  }).formatToParts(instant);
  const values = Object.fromEntries(local.map((part) => [part.type, part.value]));
  if (
    Number(values.year) !== year ||
    Number(values.month) !== month ||
    Number(values.day) !== day ||
    Number(values.hour) !== hour ||
    Number(values.minute) !== minute
  ) throw new Error("invalid_london_local_time");
  return instant.toISOString();
}

export async function setStatusComponentEnabled(form: FormData) {
  const component = componentSchema.safeParse(form.get("component"));
  const enabledValue = z.enum(["true", "false"]).safeParse(form.get("enabled"));
  if (!component.success || !enabledValue.success) finish("invalid");
  const client = await ownerAal2Client();
  const { data, error } = await client.rpc("owner_status_set_component", {
    p_component: component.data,
    p_enabled: enabledValue.data === "true",
  });
  if (error || data !== true) finish(error?.code === "42501" ? "mfa_required" : "failed");
  finish("updated");
}

export async function createStatusIncident(form: FormData) {
  const title = titleSchema.safeParse(form.get("title"));
  const description = descriptionSchema.safeParse(form.get("description"));
  const severity = severitySchema.safeParse(form.get("severity"));
  const components = componentListSchema.safeParse(form.getAll("components").map(String));
  if (!title.success || !description.success || !severity.success || !components.success) finish("invalid");
  const client = await ownerAal2Client();
  const { data, error } = await client.rpc("owner_status_create_incident", {
    p_title: title.data,
    p_description: description.data,
    p_severity: severity.data,
    p_component_ids: [...new Set(components.data)],
  });
  if (error || typeof data !== "string") finish(error?.code === "42501" ? "mfa_required" : "failed");
  finish("incident_created");
}

export async function updateStatusIncident(form: FormData) {
  const incident = z.uuid().safeParse(form.get("incident"));
  const status = z.enum(["investigating", "identified", "monitoring", "resolved"]).safeParse(form.get("status"));
  const severity = severitySchema.safeParse(form.get("severity"));
  const message = z.string().trim().min(3).max(2000).safeParse(form.get("message"));
  if (!incident.success || !status.success || !severity.success || !message.success) finish("invalid");
  const client = await ownerAal2Client();
  const { data, error } = await client.rpc("owner_status_update_incident", {
    p_incident: incident.data,
    p_status: status.data,
    p_severity: severity.data,
    p_message: message.data,
  });
  if (error || data !== true) finish(error?.code === "42501" ? "mfa_required" : "failed");
  finish("incident_updated");
}

export async function createStatusMaintenance(form: FormData) {
  const title = titleSchema.safeParse(form.get("title"));
  const description = descriptionSchema.safeParse(form.get("description"));
  const components = componentListSchema.safeParse(form.getAll("components").map(String));
  const startsAt = z.string().min(16).max(16).safeParse(form.get("startsAt"));
  const endsAt = z.string().min(16).max(16).safeParse(form.get("endsAt"));
  if (!title.success || !description.success || !components.success || !startsAt.success || !endsAt.success) finish("invalid");

  let startsIso: string;
  let endsIso: string;
  try {
    startsIso = londonDateTimeToIso(startsAt.data);
    endsIso = londonDateTimeToIso(endsAt.data);
  } catch {
    finish("invalid");
  }
  if (Date.parse(endsIso) <= Date.parse(startsIso) || Date.parse(endsIso) <= Date.now()) finish("invalid");

  const client = await ownerAal2Client();
  const { data, error } = await client.rpc("owner_status_create_maintenance", {
    p_title: title.data,
    p_description: description.data,
    p_starts_at: startsIso,
    p_ends_at: endsIso,
    p_component_ids: [...new Set(components.data)],
  });
  if (error || typeof data !== "string") finish(error?.code === "42501" ? "mfa_required" : "failed");
  finish("maintenance_created");
}

export async function updateStatusMaintenance(form: FormData) {
  const maintenance = z.uuid().safeParse(form.get("maintenance"));
  const status = z.enum(["in_progress", "completed", "cancelled"]).safeParse(form.get("status"));
  if (!maintenance.success || !status.success) finish("invalid");
  const client = await ownerAal2Client();
  const { data, error } = await client.rpc("owner_status_update_maintenance", {
    p_maintenance: maintenance.data,
    p_status: status.data,
  });
  if (error || data !== true) finish(error?.code === "42501" ? "mfa_required" : "failed");
  finish("maintenance_updated");
}
