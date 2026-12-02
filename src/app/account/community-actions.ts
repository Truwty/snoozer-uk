"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import { requireAccount } from "@/lib/profiles-server";

const providerSchema = z.enum(["website", "discord", "yapper"]);
const categorySchema = z.enum(["updates", "events", "giveaways"]);

function finish(status: string): never {
  revalidatePath("/account/notifications");
  redirect("/account/notifications?community=" + encodeURIComponent(status));
}

export async function setCommunityNotificationPreference(form: FormData) {
  const provider = providerSchema.safeParse(form.get("provider"));
  const category = categorySchema.safeParse(form.get("category"));
  const enabled = z.enum(["true", "false"]).safeParse(form.get("enabled"));
  if (!provider.success || !category.success || !enabled.success) finish("invalid");
  const { client } = await requireAccount("/account/notifications");
  const { data, error } = await client.rpc("set_my_community_notification_preference", {
    p_provider: provider.data,
    p_category: category.data,
    p_enabled: enabled.data === "true",
  });
  if (error || data !== true) finish(error?.code === "42501" ? "connect_required" : "failed");
  finish("saved");
}

export async function markCommunityAnnouncementRead(form: FormData) {
  const id = z.uuid().safeParse(form.get("id"));
  if (!id.success) finish("invalid");
  const { client } = await requireAccount("/account/notifications");
  const { data, error } = await client.rpc("mark_community_announcement_read", { p_id: id.data });
  if (error || data !== true) finish("failed");
  finish("read");
}
