"use server";

import { redirect } from "next/navigation";
import { z } from "zod";
import { requireOwner } from "@/lib/owner/auth";

const uuid = z.uuid();
const reasonSchema = z.string().trim().min(8).max(500);
const slugSchema = z.string().regex(/^[a-z][a-z0-9-]{1,63}$/);

function returnToOwnerAchievements(owner: string, status: string, query: string) {
  const params = new URLSearchParams({ user: owner, admin: status });
  if (query) params.set("q", query);
  redirect("/owner/achievements?" + params.toString());
}

async function hasOwnerAal2(client: Awaited<ReturnType<typeof requireOwner>>["client"]) {
  const { data, error } = await client.auth.mfa.getAuthenticatorAssuranceLevel();
  return !error && data?.currentLevel === "aal2";
}

function failureStatus(code?: string) {
  if (code === "42501") return "mfa-required";
  if (code === "22023") return "invalid";
  return "denied";
}

export async function awardAchievement(form: FormData) {
  const owner = uuid.safeParse(form.get("owner"));
  const slug = slugSchema.safeParse(form.get("slug"));
  const reason = reasonSchema.safeParse(form.get("reason"));
  const profileValue = z.string().max(64).safeParse(form.get("profile") ?? "");
  const query = z.string().trim().max(120).safeParse(form.get("q") ?? "");
  if (!owner.success) redirect("/owner/achievements");
  const search = query.success ? query.data : "";
  if (!slug.success || !reason.success || !profileValue.success) {
    returnToOwnerAchievements(owner.data, "invalid", search);
  }

  const profile = profileValue.data === "" ? null : uuid.safeParse(profileValue.data);
  if (profile !== null && !profile.success) {
    returnToOwnerAchievements(owner.data, "invalid", search);
  }

  const { client } = await requireOwner();
  if (!await hasOwnerAal2(client)) {
    returnToOwnerAchievements(owner.data, "mfa-required", search);
  }

  const { data, error } = await client.rpc("owner_award_achievement", {
    p_owner: owner.data,
    p_profile: profile === null ? null : profile.data,
    p_slug: slug.data,
    p_reason: reason.data,
  });
  returnToOwnerAchievements(owner.data, error ? failureStatus(error.code) : data ? "awarded" : "denied", search);
}

export async function revokeAchievement(form: FormData) {
  const owner = uuid.safeParse(form.get("owner"));
  const award = uuid.safeParse(form.get("award"));
  const reason = reasonSchema.safeParse(form.get("reason"));
  const query = z.string().trim().max(120).safeParse(form.get("q") ?? "");
  if (!owner.success) redirect("/owner/achievements");
  const search = query.success ? query.data : "";
  if (!award.success || !reason.success) {
    returnToOwnerAchievements(owner.data, "invalid", search);
  }

  const { client } = await requireOwner();
  if (!await hasOwnerAal2(client)) {
    returnToOwnerAchievements(owner.data, "mfa-required", search);
  }

  const { data, error } = await client.rpc("owner_revoke_achievement", {
    p_award: award.data,
    p_reason: reason.data,
  });
  returnToOwnerAchievements(owner.data, error ? failureStatus(error.code) : data === true ? "revoked" : "denied", search);
}
