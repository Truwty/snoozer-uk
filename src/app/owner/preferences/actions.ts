"use server";

import { redirect } from "next/navigation";
import { z } from "zod";
import { requireOwner } from "@/lib/owner/auth";

const widgetSchema=z.enum(["accounts","profiles","views","clicks","alerts","activity","recent_profiles","community"]);
const pathSchema=z.enum(["/owner/users","/owner/profiles","/owner/moderation","/owner/support","/owner/discord","/owner/yapper","/owner/analytics","/owner/revenue","/owner/infrastructure","/owner/features","/owner/automations"]);
const destination=(value:string)=>redirect("/owner/preferences?result="+value);

export async function saveDashboardPreferences(form:FormData) {
  const hidden=z.array(widgetSchema).max(8).safeParse(
    form.getAll("hiddenWidgets").filter((value):value is string=>typeof value==="string")
  );
  const pinned=z.array(pathSchema).max(8).safeParse(
    form.getAll("pinnedPaths").filter((value):value is string=>typeof value==="string")
  );
  const days=z.coerce.number().int().refine(value=>[7,30,90].includes(value)).safeParse(form.get("defaultDays"));
  const reason=z.string().trim().min(8).max(500).safeParse(form.get("reason"));
  if(!hidden.success||!pinned.success||!days.success||!reason.success) destination("invalid");

  const {client}=await requireOwner();
  const {error}=await client.rpc("owner_dashboard_preferences_set",{
    p_hidden_widgets:hidden.data,
    p_default_days:days.data,
    p_pinned_paths:pinned.data,
    p_reason:reason.data,
  });
  destination(error?"failed":"saved");
}
