"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import { requireAccount } from "@/lib/profiles-server";

const optionalEmail = z.union([z.literal(""), z.email().max(254)]).transform((value) => value || null);

export async function saveNewsletterAudience(form: FormData): Promise<void> {
  const input = z.object({
    profile: z.uuid(),
    name: z.string().trim().min(1).max(80),
    description: z.string().max(500),
    signupEnabled: z.enum(["on", "off"]),
    heading: z.string().trim().min(1).max(90),
    signupDescription: z.string().max(240),
    button: z.string().trim().min(1).max(32),
    senderName: z.string().max(80),
    senderEmail: optionalEmail,
    replyToEmail: optionalEmail,
    style: z.enum(["minimal", "creator", "professional", "premium"]),
    accent: z.string().regex(/^#[0-9a-fA-F]{6}$/),
  }).safeParse({
    profile: form.get("profile"),
    name: form.get("name"),
    description: form.get("description") ?? "",
    signupEnabled: form.get("signupEnabled") ?? "off",
    heading: form.get("heading"),
    signupDescription: form.get("signupDescription") ?? "",
    button: form.get("button"),
    senderName: form.get("senderName") ?? "",
    senderEmail: form.get("senderEmail") ?? "",
    replyToEmail: form.get("replyToEmail") ?? "",
    style: form.get("style"),
    accent: form.get("accent"),
  });

  if (!input.success) redirect("/studio/newsletters?notice=invalid");
  const { client } = await requireAccount("/studio/newsletters");
  const { error } = await client.rpc("newsletter_upsert_audience", {
    p_profile: input.data.profile,
    p_name: input.data.name,
    p_description: input.data.description,
    p_signup_enabled: input.data.signupEnabled === "on",
    p_signup_heading: input.data.heading,
    p_signup_description: input.data.signupDescription,
    p_signup_button: input.data.button,
    p_sender_name: input.data.senderName,
    p_sender_email: input.data.senderEmail,
    p_reply_to_email: input.data.replyToEmail,
    p_theme: { style: input.data.style, accent: input.data.accent },
  });

  if (error) redirect("/studio/newsletters?profile=" + input.data.profile + "&notice=audience-error");
  revalidatePath("/studio/newsletters");
  revalidatePath("/" + (form.get("username") ?? ""));
  redirect("/studio/newsletters?profile=" + input.data.profile + "&notice=audience-saved");
}

export async function queueNewsletterCampaign(form: FormData): Promise<void> {
  const input = z.object({
    profile: z.uuid(),
    campaign: z.uuid(),
    revision: z.coerce.number().int().positive(),
    sendAt: z.string().optional(),
  }).safeParse({
    profile: form.get("profile"),
    campaign: form.get("campaign"),
    revision: form.get("revision"),
    sendAt: form.get("sendAt") ?? "",
  });
  if (!input.success) redirect("/studio/newsletters?notice=invalid");

  let scheduledAt: string | null = null;
  if (input.data.sendAt) {
    const parsedDate = new Date(input.data.sendAt);
    if (Number.isNaN(parsedDate.valueOf())) {
      redirect("/studio/newsletters?profile=" + input.data.profile + "&notice=invalid-date");
    }
    scheduledAt = parsedDate.toISOString();
  }

  const { client } = await requireAccount("/studio/newsletters");
  const { error } = await client.rpc("newsletter_queue_campaign", {
    p_profile: input.data.profile,
    p_campaign: input.data.campaign,
    p_expected_revision: input.data.revision,
    p_scheduled_at: scheduledAt,
  });
  if (error) {
    redirect("/studio/newsletters?profile=" + input.data.profile
      + "&campaign=" + input.data.campaign + "&notice=queue-error");
  }
  revalidatePath("/studio/newsletters");
  redirect("/studio/newsletters?profile=" + input.data.profile + "&notice=queued");
}

export async function cancelNewsletterCampaign(form: FormData): Promise<void> {
  const input = z.object({ profile: z.uuid(), campaign: z.uuid() }).safeParse({
    profile: form.get("profile"),
    campaign: form.get("campaign"),
  });
  if (!input.success) redirect("/studio/newsletters?notice=invalid");

  const { client } = await requireAccount("/studio/newsletters");
  const { data, error } = await client.rpc("newsletter_cancel_campaign", {
    p_profile: input.data.profile,
    p_campaign: input.data.campaign,
  });
  if (error || data !== true) {
    redirect("/studio/newsletters?profile=" + input.data.profile + "&notice=cancel-error");
  }
  revalidatePath("/studio/newsletters");
  redirect("/studio/newsletters?profile=" + input.data.profile + "&notice=cancelled");
}

export async function unsubscribeNewsletterSubscriber(form: FormData): Promise<void> {
  const input = z.object({ profile: z.uuid(), subscriber: z.uuid() }).safeParse({
    profile: form.get("profile"),
    subscriber: form.get("subscriber"),
  });
  if (!input.success) redirect("/studio/newsletters?notice=invalid");

  const { client } = await requireAccount("/studio/newsletters");
  const { data, error } = await client.rpc("newsletter_unsubscribe_my_subscriber", {
    p_profile: input.data.profile,
    p_subscriber: input.data.subscriber,
  });
  if (error || data !== true) {
    redirect("/studio/newsletters?profile=" + input.data.profile + "&notice=unsubscribe-error");
  }
  revalidatePath("/studio/newsletters");
  redirect("/studio/newsletters?profile=" + input.data.profile + "&notice=unsubscribed");
}
