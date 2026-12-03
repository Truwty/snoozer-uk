"use server";

import { redirect } from "next/navigation";
import { z } from "zod";
import { requireOwner } from "@/lib/owner/auth";

const reasonSchema = z.string().trim().min(8).max(500);
const destination = (value: string) => redirect("/owner/automations?result=" + value);

export async function createAutomation(form: FormData) {
  const name = z.string().trim().min(3).max(100).safeParse(form.get("name"));
  const description = z.string().trim().max(500).safeParse(form.get("description"));
  const cadence = z.enum(["daily","weekly"]).safeParse(form.get("cadence"));
  const localTime = z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/).safeParse(form.get("localTime"));
  const title = z.string().trim().min(4).max(120).safeParse(form.get("title"));
  const body = z.string().trim().min(10).max(1200).safeParse(form.get("body"));
  const reason = reasonSchema.safeParse(form.get("reason"));
  if (!name.success || !description.success || !cadence.success || !localTime.success || !title.success || !body.success || !reason.success) {
    destination("invalid");
  }
  const { client } = await requireOwner();
  const { error } = await client.rpc("owner_automation_create", {
    p_name: name.data, p_description: description.data, p_cadence: cadence.data,
    p_local_time: localTime.data + ":00", p_notification_title: title.data,
    p_notification_body: body.data, p_reason: reason.data,
  });
  destination(error ? "failed" : "created");
}

export async function toggleAutomation(form: FormData) {
  const id = z.uuid().safeParse(form.get("id"));
  const reason = reasonSchema.safeParse(form.get("reason"));
  if (!id.success || !reason.success) destination("invalid");
  const { client } = await requireOwner();
  const { error } = await client.rpc("owner_automation_set_enabled", {
    p_id: id.data, p_enabled: form.get("enabled") === "true", p_reason: reason.data,
  });
  destination(error ? "failed" : "updated");
}

export async function markAutomationNotificationRead(form: FormData) {
  const id = z.uuid().safeParse(form.get("id"));
  if (!id.success) destination("invalid");
  const { client } = await requireOwner();
  const { error } = await client.rpc("owner_automation_notification_read", { p_id: id.data });
  destination(error ? "failed" : "read");
}
