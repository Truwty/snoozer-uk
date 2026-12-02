"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import { requireOwner } from "@/lib/owner/auth";

const platformSchema = z.enum(["Discord", "Yapper"]);
const ticketSchema = z.uuid();
const bodySchema = z.string().trim().min(1).max(1800);
const requestTokenSchema = z.uuid();

export async function dispatchSupportReply(formData: FormData) {
  const platform = platformSchema.safeParse(formData.get("platform"));
  const ticketId = ticketSchema.safeParse(formData.get("ticket_id"));
  const body = bodySchema.safeParse(formData.get("body"));
  const requestToken = requestTokenSchema.safeParse(formData.get("request_token"));

  if (!platform.success || !ticketId.success || !body.success || !requestToken.success) {
    redirect("/owner/support?dispatch=invalid");
  }

  const { client } = await requireOwner();
  const { data, error } = await client.rpc("owner_community_dispatch_create", {
    p_platform: platform.data.toLowerCase(),
    p_ticket_id: ticketId.data,
    p_action: "reply",
    p_payload: { body: body.data },
    p_request_token: requestToken.data,
  });

  if (error) {
    const message = String(error.message ?? "");
    if (/MFA|AAL2|multi.factor/i.test(message)) redirect("/owner/support?dispatch=mfa");
    if (/not open|not found|destination/i.test(message)) redirect("/owner/support?dispatch=stale");
    redirect("/owner/support?dispatch=failed");
  }
  if (!z.uuid().safeParse(data).success) redirect("/owner/support?dispatch=failed");

  revalidatePath("/owner/support");
  revalidatePath("/owner/discord");
  revalidatePath("/owner/yapper");
  redirect("/owner/support?dispatch=queued");
}
