import type { Metadata } from "next";
import { Suspense } from "react";
import type { CSSProperties } from "react";
import { profileMetadata } from "@/lib/profile-metadata";
import Link from "next/link";
import { permanentRedirect } from "next/navigation";
import { ProfileAnalyticsConsent } from "@/components/profile-analytics-consent";
import { ProfileCard } from "@/components/profile-card";
import { RelatedCreators } from "@/components/related-creators";
import { discordPresencePublic } from "@/lib/discord-presence";
import { canonicalUsername, profileBackgroundImage } from "@/lib/profile";
import { siteUrl, supabaseKey, supabaseUrl } from "@/lib/env";
import { readPublished, readPublicAchievements } from "@/lib/profiles-server";
import { readPublicProfileCosmetics } from "@/lib/profile-cosmetics";
import { storageAdmin } from "@/lib/supabase";
import { notFound } from "next/navigation";

type Props = { params: Promise<{ username: string }> };

function resolveOptionalWithin<T>(request: PromiseLike<T>, fallback: T, timeoutMs = 1_500): Promise<T> {
  return Promise.race([
    Promise.resolve(request),
    new Promise<T>((resolve) => setTimeout(() => resolve(fallback), timeoutMs)),
  ]);
}

function avatarPath(username: string, avatar: string | null) {
  return avatar ? `/media/avatar/${username}/${avatar}` : undefined;
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  if (!supabaseUrl || !supabaseKey) return { robots: { index: false, follow: false } };
  const profile = await readPublished((await params).username);
  if (!profile) return { robots: { index: false, follow: false } };
  return profileMetadata(profile, siteUrl());
}

export default async function Page({ params }: Props) {
  if (!supabaseUrl || !supabaseKey) notFound();
  const name = (await params).username;
  const canonicalName = canonicalUsername(name);
  // These public projections are independent. Start them together so a slow
  // cosmetics/achievement/presence request cannot sit behind the profile read.
  const [profile, achievements, cosmetics, presenceResult] = await Promise.all([
    readPublished(name),
    // These enrichments must never hold the core profile hostage. If an
    // optional public projection is slow, render the profile without it.
    resolveOptionalWithin(readPublicAchievements(canonicalName), []),
    resolveOptionalWithin(readPublicProfileCosmetics(canonicalName), []),
    process.env.DISCORD_PRESENCE_ENABLED === "true"
      ? resolveOptionalWithin(
          storageAdmin().rpc("discord_presence_public", { p_username: canonicalName }),
          { success: true, data: null, error: null, count: null, status: 200, statusText: "OK" },
        )
      : Promise.resolve({ success: true, data: null, error: null, count: null, status: 200, statusText: "OK" }),
  ]);
  if (!profile) notFound();
  if (name !== profile.username) permanentRedirect(`/${profile.username}`);
  // A selected gallery photo backgrounds the whole published page, not only the card.
  const background = profileBackgroundImage(profile);
  const presence = !presenceResult.error ? discordPresencePublic.safeParse(presenceResult.data) : null;
  const presenceNeedsRefresh = process.env.DISCORD_PRESENCE_ENABLED === "true"
    && (Boolean(presenceResult.error) || (presenceResult.data !== null && !presence?.success));
  const adjustment = profile.appearance.backgroundAdjustments ?? {};
  const fit = adjustment.fit ?? "cover";
  const zoom = adjustment.zoom ?? 100;
  const pageStyle = {
    ...(background ? { "--profile-background-image": `url("/media/gallery/${encodeURIComponent(profile.username)}/${encodeURIComponent(background.id)}")` } : {}),
    "--designer-bg-size": fit === "fill" ? "100% 100%" : fit === "contain" ? String(zoom) + "% auto" : zoom === 100 ? "cover" : String(zoom) + "% auto",
    "--designer-bg-video-zoom": String(zoom / 100),
    "--designer-bg-fit": fit,
    "--designer-bg-position-x": String(50 + (adjustment.positionX ?? 0) / 2) + "%",
    "--designer-bg-position-y": String(50 + (adjustment.positionY ?? 0) / 2) + "%",
    "--designer-bg-brightness": String((adjustment.brightness ?? 100) / 100),
    "--designer-bg-contrast": String((adjustment.contrast ?? 100) / 100),
    "--designer-bg-saturation": String((adjustment.saturation ?? 100) / 100),
    "--designer-bg-blur": String(adjustment.blur ?? 0) + "px",
    "--designer-bg-overlay-color": adjustment.overlayColor ?? "#000000",
    "--designer-bg-overlay-opacity": String((adjustment.overlayOpacity ?? 0) / 100),
  } as CSSProperties;
  return <>
  <main className="public-page public-page-refresh" data-background-image={background ? "true" : undefined} style={pageStyle}>
    <section className="public-profile-stage" aria-label={profile.display_name + " public profile"}>
      <ProfileCard entryExperience profile={profile} achievements={achievements} cosmetics={cosmetics} discordPresence={presence?.success ? presence.data : null} discordPresenceRetry={presenceNeedsRefresh} reportBaseUrl={siteUrl().origin} galleryBase={"/media/gallery/" + profile.username} avatarSrc={avatarPath(profile.username, profile.avatar)} />
      <ProfileAnalyticsConsent key={profile.username} username={profile.username} />
      <Link className="public-report-link" href={new URL("/report/" + profile.username, siteUrl()).href}>Report profile</Link>
    </section>
  </main>
  <div className="public-related-stage">
    <Suspense fallback={null}><RelatedCreators username={profile.username}/></Suspense>
  </div>
  </>;
}
