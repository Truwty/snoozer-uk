"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import { requireAccount } from "@/lib/profiles-server";
import { profileCosmeticSlugs } from "@/lib/profile-cosmetics";

const profileIdSchema = z.uuid();
const slugSchema = z.enum(profileCosmeticSlugs);
const stateSchema = z.enum(["equip","remove"]);

export async function setProfileCosmetic(form: FormData) {
  const profile = profileIdSchema.safeParse(form.get("profile"));
  const slug = slugSchema.safeParse(form.get("slug"));
  const state = stateSchema.safeParse(form.get("state"));

  if (!profile.success || !slug.success || !state.success) {
    redirect("/studio/cosmetics?status=invalid");
  }

  const nextPath = "/studio/cosmetics?profile=" + encodeURIComponent(profile.data);
  const { client } = await requireAccount(nextPath);
  const { data, error } = await client.rpc("set_profile_cosmetic_equipped", {
    p_profile: profile.data,
    p_slug: slug.data,
    p_equipped: state.data === "equip",
  });

  if (error || data !== true) {
    const status = error?.code === "42501" ? "not-owned"
      : error?.code === "22023" ? "unavailable" : "save-failed";
    redirect(nextPath + "&status=" + status);
  }

  revalidatePath("/[username]", "page");
  revalidatePath("/studio/cosmetics", "page");
  revalidatePath("/studio", "page");
  redirect(nextPath + "&status=" + (state.data === "equip" ? "equipped" : "removed"));
}
