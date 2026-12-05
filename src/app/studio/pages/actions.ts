"use server";

import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { requireAccount, studioHref } from "@/lib/profiles-server";
import { pageSlugFromTitle, profilePageSlug, profilePageContent } from "@/lib/profile-pages";
import { defaultProfileWidgets } from "@/lib/profile-widgets";
import { normalizeProfilePageLayout } from "@/lib/profile-layout";
import { makeProfileBlock, type ProfileBlock } from "@/lib/profile-blocks";
import { profilePageTemplates } from "@/lib/profile-pages";

const profileIdSchema = z.uuid();
const pageIdSchema = z.uuid();
const integerSchema = z.number().int().nonnegative();

function back(profileId: string, notice: string): never {
  if (!profileId) redirect("/studio");
  const href = studioHref("/studio/pages", profileId);
  redirect(href + (href.includes("?") ? "&" : "?") + "notice=" + encodeURIComponent(notice));
}

function formString(form: FormData, key: string) {
  const value = form.get(key);
  return typeof value === "string" ? value.trim() : "";
}

export async function createProfilePage(form: FormData): Promise<never> {
  const profileId = profileIdSchema.safeParse(formString(form, "profile"));
  const title = formString(form, "title");
  const enteredSlug = formString(form, "slug");
  const template = profilePageTemplates.find((item) => item.id === formString(form, "template"));
  const slug = profilePageSlug.safeParse(enteredSlug || pageSlugFromTitle(title));
  if (!profileId.success || !title || title.length > 70 || !slug.success || !template) {
    back(profileId.success ? profileId.data : "", "invalid");
  }

  const { client } = await requireAccount("/studio/pages");
  const { data, error } = await client.rpc("create_profile_page", {
    p_profile: profileId.data,
    p_slug: slug.data,
    p_title: title,
  });
  if (error?.code === "P1012") back(profileId.data, "limit");
  if (error?.code === "23505") back(profileId.data, "duplicate");
  if (error || !pageIdSchema.safeParse(data).success) back(profileId.data, "create-error");
  const templateBlocks: Record<typeof profilePageTemplates[number]["id"], ProfileBlock["type"][]> = {
    about: ["about"],
    portfolio: ["project","project","stats"],
    projects: ["project","project"],
    contact: ["cta","about"],
    "media-kit": ["about","stats","skills"],
    faq: ["heading","about","about","about"],
    services: ["skills","project","cta"],
    blank: [],
  };
  if (templateBlocks[template.id].length > 0) {
    const initialContent = {
      sections: [],
      links: [],
      blocks: templateBlocks[template.id].map((type) => makeProfileBlock(type)),
      pageLayout: { version: 1, items: [] },
    };
    const seeded = await client.rpc("save_profile_page_content", {
      p_profile: profileId.data,
      p_page: data,
      p_expected: 0,
      p_content: initialContent,
    });
    if (seeded.error) back(profileId.data, "template-seed-error");
  }
  revalidatePath("/studio");
  revalidatePath("/studio/pages");
  back(profileId.data, "created");
}

export async function saveProfilePage(form: FormData): Promise<never> {
  const profile = profileIdSchema.safeParse(formString(form, "profile"));
  const page = pageIdSchema.safeParse(formString(form, "page"));
  const revision = integerSchema.safeParse(Number(formString(form, "revision")));
  const slug = profilePageSlug.safeParse(formString(form, "slug"));
  const title = formString(form, "title");
  const navLabel = formString(form, "nav_label");
  const sortOrder = z.number().int().min(1).max(49).safeParse(Number(formString(form, "sort_order")));
  const seoTitle = formString(form, "seo_title");
  const seoDescription = formString(form, "seo_description");
  if (!profile.success) back("", "invalid");
  if (!page.success || !revision.success || !slug.success || !title || title.length > 70
    || !navLabel || navLabel.length > 32 || !sortOrder.success
    || seoTitle.length > 70 || seoDescription.length > 160) back(profile.data, "invalid");

  const { client } = await requireAccount("/studio/pages");
  const { error } = await client.rpc("update_profile_page", {
    p_profile: profile.data,
    p_page: page.data,
    p_expected: revision.data,
    p_slug: slug.data,
    p_title: title,
    p_nav_label: navLabel,
    p_sort_order: sortOrder.data,
    p_show_in_nav: form.get("show_in_nav") === "on",
    p_indexable: form.get("indexable") === "on",
    p_seo_title: seoTitle,
    p_seo_description: seoDescription,
  });
  if (error?.code === "40001") back(profile.data, "conflict");
  if (error?.code === "23505") back(profile.data, "duplicate");
  if (error) back(profile.data, "save-error");
  revalidatePath("/studio/pages");
  back(profile.data, "saved");
}

export async function deleteProfilePage(form: FormData): Promise<never> {
  const profile = profileIdSchema.safeParse(formString(form, "profile"));
  const page = pageIdSchema.safeParse(formString(form, "page"));
  const revision = integerSchema.safeParse(Number(formString(form, "revision")));
  if (!profile.success) back("", "invalid");
  if (!page.success || !revision.success) back(profile.data, "invalid");

  const { client } = await requireAccount("/studio/pages");
  const { error } = await client.rpc("delete_profile_page", {
    p_profile: profile.data, p_page: page.data, p_expected: revision.data,
  });
  if (error?.code === "40001") back(profile.data, "conflict");
  if (error) back(profile.data, "delete-error");
  revalidatePath("/studio/pages");
  back(profile.data, "deleted");
}

export async function publishProfilePages(form: FormData): Promise<never> {
  const profile = profileIdSchema.safeParse(formString(form, "profile"));
  if (!profile.success) back("", "invalid");
  const { client } = await requireAccount("/studio/pages");
  const { error } = await client.rpc("publish_profile_pages", { p_profile: profile.data });
  if (error) back(profile.data, "publish-error");
  revalidatePath("/studio/pages");
  back(profile.data, "published");
}

export async function unpublishProfilePage(form: FormData): Promise<never> {
  const profile = profileIdSchema.safeParse(formString(form, "profile"));
  const page = pageIdSchema.safeParse(formString(form, "page"));
  const revision = integerSchema.safeParse(Number(formString(form, "revision")));
  if (!profile.success) back("", "invalid");
  if (!page.success || !revision.success) back(profile.data, "invalid");
  const { client } = await requireAccount("/studio/pages");
  const { error } = await client.rpc("unpublish_profile_page", {
    p_profile: profile.data, p_page: page.data, p_expected: revision.data,
  });
  if (error) back(profile.data, "unpublish-error");
  revalidatePath("/studio/pages");
  back(profile.data, "unpublished");
}

export async function saveProfilePageContent(form: FormData): Promise<never> {
  const profile = profileIdSchema.safeParse(formString(form, "profile"));
  const page = pageIdSchema.safeParse(formString(form, "page"));
  const revision = integerSchema.safeParse(Number(formString(form, "revision")));
  if (!profile.success) back("", "invalid");
  if (!page.success || !revision.success) back(profile.data, "invalid");

  let raw: unknown;
  try {
    raw = JSON.parse(formString(form, "content"));
  } catch {
    redirect(studioHref("/studio/pages/" + page.data, profile.data) + "&notice=invalid");
  }
  const parsed = profilePageContent.safeParse(raw);
  if (!parsed.success) {
    redirect(studioHref("/studio/pages/" + page.data, profile.data) + "&notice=invalid-content");
  }

  const contentForLayout = {
    ...parsed.data,
    widgets: parsed.data.widgets ?? defaultProfileWidgets,
    gallery: [],
  };
  const content = {
    ...parsed.data,
    pageLayout: normalizeProfilePageLayout(parsed.data.pageLayout, contentForLayout),
  };
  const validated = profilePageContent.safeParse(content);
  if (!validated.success) {
    redirect(studioHref("/studio/pages/" + page.data, profile.data) + "&notice=invalid-content");
  }

  const { client } = await requireAccount("/studio/pages/" + page.data);
  const { error } = await client.rpc("save_profile_page_content", {
    p_profile: profile.data,
    p_page: page.data,
    p_expected: revision.data,
    p_content: validated.data,
  });
  if (error?.code === "40001") redirect(studioHref("/studio/pages/" + page.data, profile.data) + "&notice=conflict");
  if (error) redirect(studioHref("/studio/pages/" + page.data, profile.data) + "&notice=content-error");
  revalidatePath("/studio/pages/" + page.data);
  revalidatePath("/studio/pages");
  redirect(studioHref("/studio/pages/" + page.data, profile.data) + "&notice=content-saved");
}

export async function publishProfilePage(form: FormData): Promise<never> {
  const profile = profileIdSchema.safeParse(formString(form, "profile"));
  const page = pageIdSchema.safeParse(formString(form, "page"));
  const revision = integerSchema.safeParse(Number(formString(form, "revision")));
  if (!profile.success) back("", "invalid");
  if (!page.success || !revision.success) back(profile.data, "invalid");
  const { client } = await requireAccount("/studio/pages");
  const { error } = await client.rpc("publish_profile_page", {
    p_profile: profile.data,
    p_page: page.data,
    p_expected: revision.data,
  });
  if (error?.code === "40001") back(profile.data, "conflict");
  if (error) back(profile.data, "publish-error");
  revalidatePath("/studio/pages");
  const pageOwner = formString(form, "username");
  if (/^[a-z][a-z0-9-]{1,28}[a-z0-9]$/.test(pageOwner)) revalidatePath("/" + pageOwner);
  back(profile.data, "published");
}
