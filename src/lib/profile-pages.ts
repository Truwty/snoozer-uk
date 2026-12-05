import { z } from "zod";
import { link, textSections } from "@/lib/profile";
import { profileBlocks } from "@/lib/profile-blocks";
import { profilePageLayout } from "@/lib/profile-layout";
import { profileWidgets } from "@/lib/profile-widgets";

export const profilePageSlug = z.string().trim().toLowerCase()
  .regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/, "Use lowercase letters, numbers and single hyphens.")
  .max(48, "Page addresses can be up to 48 characters.");

export function pageSlugFromTitle(value: string) {
  return value.normalize("NFKD").replace(/[\u0300-\u036f]/g, "")
    .toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 48);
}

export const profilePageTemplates = [
  { id: "about", label: "About Me", title: "About", slug: "about" },
  { id: "portfolio", label: "Portfolio", title: "Portfolio", slug: "portfolio" },
  { id: "projects", label: "Projects", title: "Projects", slug: "projects" },
  { id: "contact", label: "Contact", title: "Contact", slug: "contact" },
  { id: "media-kit", label: "Media Kit", title: "Media Kit", slug: "media-kit" },
  { id: "faq", label: "FAQ", title: "FAQ", slug: "faq" },
  { id: "services", label: "Services", title: "Services", slug: "services" },
  { id: "blank", label: "Blank Page", title: "New Page", slug: "new-page" },
] as const;

export const profilePageContent = z.strictObject({
  sections: textSections,
  links: z.array(link).max(2000),
  widgets: profileWidgets.optional(),
  blocks: profileBlocks,
  pageLayout: profilePageLayout,
});
export type ProfilePageContent = z.infer<typeof profilePageContent>;

export const profilePageSummary = z.strictObject({
  id: z.uuid(),
  slug: profilePageSlug,
  title: z.string().min(1).max(70),
  nav_label: z.string().min(1).max(32),
  sort_order: z.number().int().min(1).max(49),
  show_in_nav: z.boolean(),
  indexable: z.boolean(),
  is_published: z.boolean(),
  seo_title: z.string().max(70),
  seo_description: z.string().max(160),
  revision: z.number().int().nonnegative(),
  published_revision: z.number().int().nonnegative().nullable(),
  published_at: z.iso.datetime({ offset: true }).nullable(),
});
export const profilePagesInventory = z.array(profilePageSummary).max(49);
export type ProfilePageSummary = z.infer<typeof profilePageSummary>;

export const publishedProfilePage = profilePageSummary.extend({
  content: profilePageContent,
});

export const publicProfilePage = z.strictObject({
  id: z.uuid(),
  slug: profilePageSlug,
  title: z.string().min(1).max(70),
  nav_label: z.string().min(1).max(32),
  sort_order: z.number().int().min(1).max(49),
  show_in_nav: z.boolean(),
  indexable: z.boolean(),
  seo_title: z.string().max(70),
  seo_description: z.string().max(160),
  revision: z.number().int().nonnegative(),
  content: profilePageContent,
  published_at: z.iso.datetime({ offset: true }),
});
export type PublicProfilePage = z.infer<typeof publicProfilePage>;

export const publicProfilePageNavigation = z.array(z.strictObject({
  slug: profilePageSlug,
  title: z.string().min(1).max(70),
  nav_label: z.string().min(1).max(32),
  sort_order: z.number().int().min(1).max(49),
})).max(49);
export type PublicProfilePageNavigation = z.infer<typeof publicProfilePageNavigation>;

export const studioProfilePage = profilePageSummary.extend({
  content: profilePageContent,
});
export type StudioProfilePage = z.infer<typeof studioProfilePage>;

export const profilePagesAnalytics = z.array(z.strictObject({
  pageId: z.uuid(),
  views: z.number().int().nonnegative(),
  clicks: z.number().int().nonnegative(),
  retentionDays: z.number().int().min(0).max(3650),
}));
