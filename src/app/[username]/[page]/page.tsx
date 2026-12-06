import type { Metadata } from "next";
import { Suspense } from "react";
import { headers } from "next/headers";
import type { CSSProperties } from "react";
import Link from "next/link";
import { notFound, permanentRedirect } from "next/navigation";
import { ProfileAnalyticsConsent } from "@/components/profile-analytics-consent";
import { NewsletterSignup } from "@/components/newsletter-signup";
import { readPublicNewsletterAudience } from "@/lib/newsletter-server";
import "../../profile-newsletter.css";
import { ProfileCard } from "@/components/profile-card";
import { ProfilePageNavigation } from "@/components/profile-page-navigation";
import { domainHostHeader, domainUserHeader } from "@/lib/domain-context";
import { RelatedCreators } from "@/components/related-creators";
import { discordPresencePublic } from "@/lib/discord-presence";
import { siteUrl, supabaseKey, supabaseUrl } from "@/lib/env";
import { readPublished, readPublishedProfilePage, readPublishedProfilePages, readPublicAchievements } from "@/lib/profiles-server";
import { readPublicProfileCosmetics } from "@/lib/profile-cosmetics";
import { storageAdmin } from "@/lib/supabase";
import { defaultProfileWidgets } from "@/lib/profile-widgets";
import { profilePageMetadata } from "@/lib/profile-metadata";
import { canonicalUsername, profileBackgroundImage, publishedProfile } from "@/lib/profile";
import { resolveOptionalWithin } from "@/lib/optional-read";

type Props = { params: Promise<{ username: string; page: string }> };

function avatarPath(username: string, avatar: string | null) {
  return avatar ? "/media/avatar/" + username + "/" + avatar : undefined;
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  if (!supabaseUrl || !supabaseKey) return { robots: { index: false, follow: false } };
  const { username, page: slug } = await params;
  const canonicalName = canonicalUsername(username);
  const [profile, page] = await Promise.all([
    readPublished(canonicalName),
    readPublishedProfilePage(canonicalName, slug),
  ]);
  if (!profile || !page) return { robots: { index: false, follow: false } };
  return profilePageMetadata(profile, page, siteUrl());
}

export default async function PublicProfileSubpage({ params }: Props) {
  if (!supabaseUrl || !supabaseKey) notFound();
  const { username, page: slug } = await params;
  const canonicalName = canonicalUsername(username);
  const [profile, page] = await Promise.all([
    readPublished(canonicalName),
    readPublishedProfilePage(canonicalName, slug),
  ]);
  if (!profile || !page) notFound();
  if (username !== profile.username) permanentRedirect("/" + profile.username + "/" + page.slug);

  const content = page.content;
  const pageProfile = publishedProfile.parse({
    ...profile,
    links: content.links,
    sections: content.sections,
    widgets: content.widgets ?? defaultProfileWidgets,
    blocks: content.blocks,
    pageLayout: content.pageLayout,
    indexable: page.indexable,
    seo: {
      title: page.seo_title || page.title,
      description: page.seo_description || "",
    },
  });
  const requestHeaders = await headers();
  const requestDomainHost = requestHeaders.get(domainHostHeader)?.toLowerCase();
  const requestDomainUser = requestHeaders.get(domainUserHeader);
  const isCustomDomainRequest = Boolean(
    profile.custom_domain
    && requestDomainHost === profile.custom_domain.toLowerCase()
    && requestDomainUser === profile.username
  );
  const background = profileBackgroundImage(profile);
  const [presenceResult, achievements, cosmetics, pages, newsletter] = await Promise.all([
    process.env.DISCORD_PRESENCE_ENABLED === "true"
      ? resolveOptionalWithin(
          storageAdmin().rpc("discord_presence_public", { p_username: profile.username })
            .then(({ data, error }) => ({ data, error })),
          { data: null, error: null },
        )
      : Promise.resolve({ data: null, error: null }),
    resolveOptionalWithin(readPublicAchievements(canonicalName), []),
    resolveOptionalWithin(readPublicProfileCosmetics(canonicalName), []),
    resolveOptionalWithin(readPublishedProfilePages(canonicalName), []),
    resolveOptionalWithin(readPublicNewsletterAudience(canonicalName), null),
  ]);
  const presence = !presenceResult.error ? discordPresencePublic.safeParse(presenceResult.data) : null;
  const presenceNeedsRefresh = process.env.DISCORD_PRESENCE_ENABLED === "true"
    && (Boolean(presenceResult.error) || (presenceResult.data !== null && !presence?.success));
  const adjustment = profile.appearance.backgroundAdjustments ?? {};
  const fit = adjustment.fit ?? "cover";
  const zoom = adjustment.zoom ?? 100;
  const pageStyle = {
    ...(background ? { "--profile-background-image": 'url("/media/gallery/' + encodeURIComponent(profile.username) + '/' + encodeURIComponent(background.id) + '")' } : {}),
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
      <section className="public-profile-stage" aria-label={page.title + " — " + profile.display_name}>
        <ProfilePageNavigation username={profile.username} pages={pages} current={page.slug} customDomain={isCustomDomainRequest}/>
        <header className="profile-subpage-heading"><p className="profile-subpage-eyebrow">{page.nav_label}</p><h1>{page.title}</h1></header>
        <ProfileCard entryExperience pageId={page.id} profile={pageProfile} achievements={achievements} cosmetics={cosmetics}
          discordPresence={presence?.success ? presence.data : null} discordPresenceRetry={presenceNeedsRefresh}
          reportBaseUrl={siteUrl().origin} galleryBase={"/media/gallery/" + profile.username}
          avatarSrc={avatarPath(profile.username, profile.avatar)}/>
        <ProfileAnalyticsConsent key={profile.username + ":" + page.slug} username={profile.username} pageId={page.id}/>
        <Link className="public-report-link" href={new URL("/report/" + profile.username, siteUrl()).href}>Report profile</Link>
      </section>
    </main>
    <div className="public-related-stage">
      <NewsletterSignup audience={newsletter} username={profile.username} displayName={profile.display_name} pagePath={"/" + page.slug}/>
      <Suspense fallback={null}><RelatedCreators username={profile.username}/></Suspense>
    </div>
  </>;
}
