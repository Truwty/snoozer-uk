import "server-only";
import { refreshDomain } from "./domains-server";
import { cache } from "react";
import { notFound, redirect } from "next/navigation";
import { z } from "zod";
import { anonymousClient, sessionClient } from "./supabase";
import { canonicalUsername, draftProfile, publishedProfile, username } from "./profile";
import { resolveEffects, type EffectTier } from "./profile-effects";
import { resetLockedProfileDesignerOptions } from "./profile-designer";
import { publicAchievements, type PublicAchievement } from "./achievement-badges";
import { profilePageSlug, publicProfilePage, publicProfilePageNavigation } from "./profile-pages";

export async function requireAccount(nextPath = "/studio") {
  const client = await sessionClient();
  const { data, error } = await client.auth.getUser();
  if (error && (error.status === 0 || (error.status ?? 0) >= 500)) throw new Error("Account service unavailable.");
  if (!data.user?.email_confirmed_at) redirect("/sign-in?next=" + encodeURIComponent(nextPath));
  const assurance = await client.auth.mfa.getAuthenticatorAssuranceLevel();
  if (assurance.error) throw new Error("Account security checks are unavailable.");
  if (assurance.data?.nextLevel === "aal2" && assurance.data.currentLevel !== "aal2") redirect("/auth/mfa?next=" + encodeURIComponent(nextPath));
  const { data: restricted, error: accessError } = await client.rpc("my_account_restriction");
  if (accessError) throw new Error("Account access checks are unavailable.");
  if (restricted) redirect("/account-restricted");
  return { client, user: data.user };
}

export const readDraft = cache(async (profileId?: string) => {
  const { client } = await requireAccount();
  const { data, error } = await client.rpc("get_draft", profileId ? { p_profile: profileId } : undefined);
  if (error) throw new Error("Couldn’t load your draft.");
  return data === null ? null : draftProfile.parse(data);
});

export type StudioProfileQuery = { profile?: string | string[] };

export async function readStudioDraft(profile: StudioProfileQuery["profile"]) {
  if (profile === undefined) return readDraft();
  const id = z.uuid().safeParse(profile);
  if (!id.success) notFound();
  const draft = await readDraft(id.data);
  if (!draft) notFound();
  return draft;
}

export function studioHref(path: string, profileId?: string) {
  return profileId ? `${path}${path.includes("?") ? "&" : "?"}profile=${encodeURIComponent(profileId)}` : path;
}

async function enforcePublicProfileTier(profile: z.infer<typeof publishedProfile>) {
  const hasDesignerSettings = Boolean(
    profile.appearance.avatarFrame || profile.appearance.backgroundAdjustments
      || profile.appearance.linkDesign?.length || profile.appearance.entranceAnimations?.enabled,
  );
  if (!profile.appearance.effects?.enabled && !hasDesignerSettings) return profile;
  const [effectsAllowedResult, tierResult] = await Promise.all([
    anonymousClient().rpc("profile_effects_allowed"),
    anonymousClient().rpc("published_effect_tier", { p_name: profile.username }),
  ]);
  const tier: EffectTier = !tierResult.error
    && (tierResult.data === "plus" || tierResult.data === "pro" || tierResult.data === "studio")
    ? tierResult.data : "free";
  const appearance = resetLockedProfileDesignerOptions({
    ...profile.appearance,
    effects: effectsAllowedResult.error || effectsAllowedResult.data !== true
      ? { ...(profile.appearance.effects ?? resolveEffects(undefined, tier)), enabled: false }
      : resolveEffects(profile.appearance.effects, tier),
  }, tier);
  // Subscription expiry does not rewrite a published snapshot. Resolve gated
  // designer controls at read time while preserving every option still
  // available on the owner's verified plan.
  return { ...profile, appearance };
}

export const readPublicAchievements = cache(async (name: string): Promise<PublicAchievement[]> => {
  const canonical = canonicalUsername(name);
  if (!username.safeParse(canonical).success) return [];

  const { data, error } = await anonymousClient().rpc("get_public_profile_achievements", {
    p_username: canonical,
  });
  if (error) {
    // A staged database migration must never make the public profile unavailable.
    console.error("Public achievement projection unavailable:", error.message);
    return [];
  }

  const parsed = publicAchievements.safeParse(data);
  if (!parsed.success) {
    console.error("Public achievement projection returned an invalid payload.");
    return [];
  }
  return parsed.data;
});

export const readPublished = cache(async (name: string) => {
  const canonical = canonicalUsername(name);
  if (!username.safeParse(canonical).success) return null;
  const { data, error } = await anonymousClient().rpc("get_published_profile", { p_name: canonical });
  if (error) throw new Error("Couldn’t load this profile.");
  if (data === null) return null;
  const profile = publishedProfile.parse(data);
  if (profile.domain_renewal && await refreshDomain(profile.domain_renewal) === "verified") {
    const renewed = await anonymousClient().rpc("get_published_profile", { p_name: canonical });
    if (renewed.error) throw new Error("Couldn’t load this profile.");
    return renewed.data === null ? null : enforcePublicProfileTier(publishedProfile.parse(renewed.data));
  }
  return enforcePublicProfileTier(profile);
});


export const readPublishedProfilePages = cache(async (name: string) => {
  const canonical = canonicalUsername(name);
  if (!username.safeParse(canonical).success) return [];
  const { data, error } = await anonymousClient().rpc("list_published_profile_pages", { p_name: canonical });
  if (error) {
    console.error("Published profile page navigation is unavailable:", error.message);
    return [];
  }
  const parsed = publicProfilePageNavigation.safeParse(data);
  if (!parsed.success) {
    console.error("Published profile page navigation returned an invalid payload.");
    return [];
  }
  return parsed.data;
});

export const readPublishedProfilePage = cache(async (name: string, slug: string) => {
  const canonical = canonicalUsername(name);
  const safeSlug = profilePageSlug.safeParse(slug);
  if (!username.safeParse(canonical).success || !safeSlug.success) return null;
  const { data, error } = await anonymousClient().rpc("get_published_profile_page", {
    p_name: canonical,
    p_slug: safeSlug.data,
  });
  if (error) throw new Error("Couldn’t load this profile page.");
  if (data === null) return null;
  return publicProfilePage.parse(data);
});


export const readPublishedProfilePageById = cache(async (name: string, pageId: string) => {
  const canonical = canonicalUsername(name);
  const safeId = z.uuid().safeParse(pageId);
  if (!username.safeParse(canonical).success || !safeId.success) return null;
  const { data, error } = await anonymousClient().rpc("get_published_profile_page_by_id", {
    p_name: canonical,
    p_page: safeId.data,
  });
  if (error) throw new Error("Couldn’t load this profile page.");
  if (data === null) return null;
  return publicProfilePage.parse(data);
});
