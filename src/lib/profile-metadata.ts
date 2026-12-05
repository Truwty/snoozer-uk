import type { Metadata } from "next";
import type { PublishedProfile } from "./profile";

export function profileMetadata(profile: PublishedProfile, origin: URL): Metadata {
  const title = profile.seo.title || profile.display_name;
  const description = profile.seo.description || profile.bio || `Links from @${profile.username} on Snoozer.`;
  const url = profile.custom_domain ? new URL("https://" + profile.custom_domain).href : new URL(`/${profile.username}`, origin).href;
  const image = new URL(`/media/profile-card/${profile.username}`, origin).href;
  return {
    title, description, alternates: { canonical: url },
    robots: { index: profile.indexable, follow: profile.indexable },
    openGraph: { title, description, url, type: "profile", images: [{ url: image, width: 1200, height: 630, alt: `Profile preview for @${profile.username}` }] },
    twitter: { card: "summary_large_image", title, description, images: [image] },
  };
}


export function profilePageMetadata(
  profile: PublishedProfile,
  page: {
    slug: string;
    title: string;
    indexable: boolean;
    seo_title: string;
    seo_description: string;
  },
  origin: URL,
): Metadata {
  const title = page.seo_title || page.title;
  const description = page.seo_description || `Read ${page.title} from @${profile.username} on Snoozer.`;
  const url = profile.custom_domain
    ? new URL(`https://${profile.custom_domain}/${encodeURIComponent(page.slug)}`).href
    : new URL(`/${encodeURIComponent(profile.username)}/${encodeURIComponent(page.slug)}`, origin).href;
  const image = new URL(`/media/profile-card/${profile.username}`, origin).href;
  return {
    title,
    description,
    alternates: { canonical: url },
    robots: { index: page.indexable, follow: page.indexable },
    openGraph: {
      title, description, url, type: "website",
      images: [{ url: image, width: 1200, height: 630, alt: `Page preview for ${page.title} by @${profile.username}` }],
    },
    twitter: { card: "summary_large_image", title, description, images: [image] },
  };
}
