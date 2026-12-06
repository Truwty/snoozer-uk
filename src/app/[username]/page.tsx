import type { Metadata } from "next";
import { Suspense } from "react";
import { headers } from "next/headers";
import type { CSSProperties } from "react";
import { profileMetadata } from "@/lib/profile-metadata";
import Link from "next/link";
import { permanentRedirect } from "next/navigation";
import { ProfileAnalyticsConsent } from "@/components/profile-analytics-consent";
import { NewsletterSignup } from "@/components/newsletter-signup";
import { readPublicNewsletterAudience } from "@/lib/newsletter-server";
import "../profile-newsletter.css";
import { ProfileCard } from "@/components/profile-card";
import { RelatedCreators } from "@/components/related-creators";
import { discordPresencePublic } from "@/lib/discord-presence";
import { canonicalUsername, profileBackgroundImage } from "@/lib/profile";
import { resolveOptionalWithin } from "@/lib/optional-read";
import { ProfilePageNavigation } from "@/components/profile-page-navigation";
import { domainHostHeader, domainUserHeader } from "@/lib/domain-context";
import { siteUrl, supabaseKey, supabaseUrl } from "@/lib/env";
import { readPublished, readPublicAchievements, readPublishedProfilePages } from "@/lib/profiles-server";
import { readPublicProfileCosmetics } from "@/lib/profile-cosmetics";
import { storageAdmin } from "@/lib/supabase";
import { notFound } from "next/navigation";

type Props = { params: Promise<{ username: string }> };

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
  // Load the required public profile and independent projections together.
  // Optional projections fail soft after 1.5 seconds; they never hold the
  // creator's core profile hostage if a secondary service is slow.
  const [profile, achievements, cosmetics, pages, presenceResult, newsletter] = await Promise.all([
    readPublished(name),
    resolveOptionalWithin(readPublicAchievements(canonicalName), []),
    resolveOptionalWithin(readPublicProfileCosmetics(canonicalName), []),
    resolveOptionalWithin(readPublishedProfilePages(canonicalName), []),
    process.env.DISCORD_PRESENCE_ENABLED === "true"
      ? resolveOptionalWithin(
          storageAdmin().rpc("discord_presence_public", { p_username: canonicalName })
            .then(({ data, error }) => ({ data, error })),
          { data: null, error: null },
        )
      : Promise.resolve({ data: null, error: null }),
    resolveOptionalWithin(readPublicNewsletterAudience(canonicalName), null),
  ]);
  if (!profile) notFound();
  if (name !== profile.username) permanentRedirect(`/${profile.username}`);
  // A selected gallery photo backgrounds the whole published page, not only the card.
  const requestHeaders = await headers();
  const requestDomainHost = requestHeaders.get(domainHostHeader)?.toLowerCase();
  const requestDomainUser = requestHeaders.get(domainUserHeader);
  const isCustomDomainRequest = Boolean(
    profile.custom_domain
    && requestDomainHost === profile.custom_domain.toLowerCase()
    && requestDomainUser === profile.username
  );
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
      <ProfilePageNavigation username={profile.username} pages={pages} customDomain={isCustomDomainRequest}/>
      <ProfileCard entryExperience profile={profile} achievements={achievements} cosmetics={cosmetics} discordPresence={presence?.success ? presence.data : null} discordPresenceRetry={presenceNeedsRefresh} reportBaseUrl={siteUrl().origin} galleryBase={"/media/gallery/" + profile.username} avatarSrc={avatarPath(profile.username, profile.avatar)} />
      <ProfileAnalyticsConsent key={profile.username} username={profile.username} />
      <Link className="public-report-link" href={new URL("/report/" + profile.username, siteUrl()).href}>Report profile</Link>
    </section>
  </main>
  <div className="public-related-stage">
    <NewsletterSignup audience={newsletter} username={profile.username} displayName={profile.display_name} pagePath="/"/>
    <Suspense fallback={null}><RelatedCreators username={profile.username}/></Suspense>
  </div>
  </>;
}
