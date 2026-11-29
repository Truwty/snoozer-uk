"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { requireAccount } from "@/lib/profiles-server";
import { accountPlan } from "@/lib/entitlements";
import { themes, profileAppearance } from "@/lib/profile";
import { effectsAllowed } from "@/lib/profile-effects";
import { profileDesignerFeaturesAllowed, profileDesignerThemeLimit, portableProfileAppearance } from "@/lib/profile-designer";

const themeName = z.string().trim().min(1).max(32).refine((value) => !/[\\u0000-\\u001f\\u007f]/.test(value));
const savedTheme = z.strictObject({
  id: z.uuid(),
  name: themeName,
  theme: z.enum(themes),
  appearance: profileAppearance,
});
const themeInput = z.strictObject({
  id: z.uuid().optional(),
  name: themeName,
  theme: z.enum(themes),
  appearance: profileAppearance,
});

export type SavedProfileTheme = z.infer<typeof savedTheme>;
export type ProfileThemeActionResult =
  | { success: true; id?: string }
  | { success: false; message: string };

export async function listMyProfileThemes(): Promise<SavedProfileTheme[]> {
  const { client } = await requireAccount();
  const { data, error } = await client.rpc("list_my_profile_themes");
  if (error) return [];
  const parsed = z.array(savedTheme).safeParse(data);
  return parsed.success ? parsed.data : [];
}

export async function saveMyProfileTheme(input: unknown): Promise<ProfileThemeActionResult> {
  const request = themeInput.safeParse(input);
  if (!request.success) return { success: false, message: request.error.issues[0]?.message ?? "Invalid theme." };

  const { client } = await requireAccount();
  const planResult = await client.rpc("get_my_plan");
  const plan = accountPlan.safeParse(planResult.data);
  if (planResult.error || !plan.success) return { success: false, message: "Could not verify your subscription." };
  const tier = plan.data.capabilities.advancedEffects ? plan.data.plan : "free";
  if (!profileDesignerFeaturesAllowed(request.data.appearance, tier)) {
    return { success: false, message: "This theme contains options that require a higher Snoozer plan." };
  }
  const effects = request.data.appearance.effects;
  if (effects && !effectsAllowed(effects, tier)) {
    return { success: false, message: "This theme contains advanced effects that require a higher Snoozer plan." };
  }

  const appearance = portableProfileAppearance(request.data.appearance);
  const { data, error } = await client.rpc("save_my_profile_theme", {
    p_id: request.data.id ?? null,
    p_name: request.data.name,
    p_theme: request.data.theme,
    p_appearance: appearance,
  });
  if (error?.code === "P1007") {
    return { success: false, message: "You have reached your saved theme limit. Upgrade for more theme slots." };
  }
  if (error?.code === "P1008" || error?.code === "23505") return { success: false, message: "A theme with that name already exists." };
  if (error?.code === "P1010") return { success: false, message: "This theme includes options unavailable on your current plan." };
  const id = z.uuid().safeParse(data);
  if (error || !id.success) return { success: false, message: "Could not save this theme. Try again." };
  revalidatePath("/studio");
  return { success: true, id: id.data };
}

export async function deleteMyProfileTheme(id: string): Promise<ProfileThemeActionResult> {
  const parsed = z.uuid().safeParse(id);
  if (!parsed.success) return { success: false, message: "Invalid theme." };
  const { client } = await requireAccount();
  const { data, error } = await client.rpc("delete_my_profile_theme", { p_id: parsed.data });
  if (error || data !== true) return { success: false, message: "Could not delete this theme. Try again." };
  revalidatePath("/studio");
  return { success: true };
}

export async function getMyProfileThemeLimit(): Promise<number> {
  const { client } = await requireAccount();
  const result = await client.rpc("get_my_plan");
  const plan = accountPlan.safeParse(result.data);
  if (result.error || !plan.success) return profileDesignerThemeLimit("free");
  return profileDesignerThemeLimit(plan.data.capabilities.advancedEffects ? plan.data.plan : "free");
}
