import { readFile } from "node:fs/promises";
import { describe, expect, it } from "vitest";
import {
  pageSlugFromTitle,
  profilePageContent,
  profilePageSlug,
  profilePageTemplates,
} from "../src/lib/profile-pages";

const read = (path: string) => readFile(new URL("../" + path, import.meta.url), "utf8");

describe("Multi-page Profiles 2.0 contracts", () => {
  it("normalises page titles into stable lowercase route slugs", () => {
    expect(pageSlugFromTitle("About Me")).toBe("about-me");
    expect(pageSlugFromTitle("Résumé & Projects")).toBe("resume-projects");
    expect(pageSlugFromTitle("  Hello   World!  ")).toBe("hello-world");
    expect(profilePageSlug.safeParse("portfolio").success).toBe(true);
    expect(profilePageSlug.safeParse("portfolio-2026").success).toBe(true);
    expect(profilePageSlug.safeParse("Portfolio")).toMatchObject({ success: true, data: "portfolio" });
    expect(profilePageSlug.safeParse("two--hyphens").success).toBe(false);
    expect(profilePageSlug.safeParse("../studio").success).toBe(false);
    expect(profilePageSlug.safeParse("a".repeat(49)).success).toBe(false);
  });

  it("exposes all eight supported starter templates with unique ids and slugs", () => {
    expect(profilePageTemplates).toHaveLength(8);
    expect(new Set(profilePageTemplates.map((item) => item.id)).size).toBe(8);
    expect(new Set(profilePageTemplates.map((item) => item.slug)).size).toBe(8);
    expect(profilePageTemplates.map((item) => item.id)).toEqual([
      "about", "portfolio", "projects", "contact", "media-kit", "faq", "services", "blank",
    ]);
  });

  it("accepts typed page content and rejects executable or unknown content fields", () => {
    const valid = {
      sections: [],
      links: [],
      blocks: [],
      pageLayout: { version: 1, items: [] },
    };
    expect(profilePageContent.safeParse(valid).success).toBe(true);
    expect(profilePageContent.safeParse({ ...valid, html: "<script>alert(1)</script>" }).success).toBe(false);
    expect(profilePageContent.safeParse({ ...valid, javascript: "alert(1)" }).success).toBe(false);
  });

  it("keeps the page quota separate and uses the approved per-plan limits", async () => {
    const [migration, entitlements, manager] = await Promise.all([
      read("supabase/migrations/20261205130000_multi_page_profiles.sql"),
      read("src/lib/entitlements.ts"),
      read("src/app/studio/pages/page.tsx"),
    ]);
    expect(migration).toContain("pages_per_profile");
    expect(migration).toContain("update snoozer.plan_versions");
    expect(migration).toContain("when 'free' then 3");
    expect(migration).toContain("when 'plus' then 10");
    expect(migration).toContain("when 'pro' then 25");
    expect(entitlements).toContain("pages: quota.default(1)");
    expect(manager).toContain("const totalPages = pages.length + 1");
    expect(manager).toContain("plan.data.quotas.pages");
  });

  it("uses revision-checked private drafts and immutable published page snapshots", async () => {
    const migration = await read("supabase/migrations/20261205130000_multi_page_profiles.sql");
    for (const marker of [
      "create table snoozer.profile_pages",
      "create table snoozer.published_profile_pages",
      "public.save_profile_page_content",
      "public.publish_profile_pages",
      "public.unpublish_profile_page",
      "public.get_my_profile_page",
      "public.get_published_profile_page",
      "snoozer.verified_user()",
      "revision conflict",
    ]) {
      expect(migration.toLowerCase()).toContain(marker.toLowerCase());
    }
  });

  it("keeps custom-domain subpages single-segment and blocks reserved application routes", async () => {
    const [domains, proxy] = await Promise.all([
      read("src/lib/domains.ts"),
      read("src/proxy.ts"),
    ]);
    expect(domains).toContain('path.match(/^\\/([a-z0-9]+(?:-[a-z0-9]+)*)\\/?$/)');
    expect(domains).toContain('const blockedPagePaths = new Set(');
    expect(domains).toContain('"studio"');
    expect(domains).toContain('"api"');
    expect(domains).toContain('"health"');
    expect(domains).toContain('"store"');
    expect(domains).toContain('"appeal"');
    expect(domains).toContain('"account-restricted"');
    expect(proxy).toContain('domainTarget = name.data');
    expect(proxy).toContain('request.nextUrl.pathname === "/" ? "" : request.nextUrl.pathname');
  });

  it("keeps guestbook, polls and reactions separate for each published page", async () => {
    const [migration, guestbook, poll, reactions, analytics] = await Promise.all([
      read("supabase/migrations/20261205140000_profile_page_widget_scope.sql"),
      read("src/app/api/v1/widgets/guestbook/route.ts"),
      read("src/app/api/v1/widgets/poll/route.ts"),
      read("src/app/api/v1/widgets/reactions/route.ts"),
      read("src/app/api/v1/analytics/view/route.ts"),
    ]);
    expect(migration).toContain("add column page_id uuid");
    expect(migration).toContain("get_public_guestbook_page_entries");
    expect(migration).toContain("get_public_poll_page_results");
    expect(migration).toContain("set_public_profile_page_reaction");
    expect(guestbook).toContain("get_public_guestbook_page_entries");
    expect(poll).toContain("submit_public_poll_page_vote");
    expect(reactions).toContain("set_public_profile_page_reaction");
    expect(analytics).toContain("record_profile_page_event");
  });

  it("does not expose drafts to public readers and includes only indexable published pages in the sitemap", async () => {
    const [server, sitemap, pageRoute] = await Promise.all([
      read("src/lib/profiles-server.ts"),
      read("supabase/migrations/20261205130000_multi_page_profiles.sql"),
      read("src/app/[username]/[page]/page.tsx"),
    ]);
    expect(server).toContain('rpc("get_published_profile_page"');
    expect(server).toContain('rpc("get_published_profile_page_by_id"');
    expect(sitemap).toContain("page_row.indexable");
    const entitlementMigration = await read("supabase/migrations/20261205170000_public_profile_effect_status.sql");
    expect(entitlementMigration).toContain("public_profile_effect_status");
    expect(sitemap).toContain("page_row.published_revision is not null");
    const historyMigration = await read("supabase/migrations/20261205160000_profile_page_publication_history.sql");
    expect(historyMigration).toContain("snoozer.ready_profile_domain(p.id) is null");
    expect(historyMigration).toContain("root.activated_at is not null");
    expect(pageRoute).toContain("readPublishedProfilePage(canonicalName, slug)");
    expect(pageRoute).toContain("notFound()");
  });

  it("keeps page analytics distinct while maintaining profile-wide view totals", async () => {
    const [migration, manager, consent] = await Promise.all([
      read("supabase/migrations/20261205150000_profile_page_analytics.sql"),
      read("src/app/studio/pages/page.tsx"),
      read("src/components/profile-analytics-consent.tsx"),
    ]);
    expect(migration).toContain("profile_page_view_days");
    expect(migration).toContain("profile_page_view_receipts");
    expect(migration).toContain("record_profile_event_with_browser");
    expect(migration).toContain("get_my_profile_pages_analytics");
    expect(manager).toContain("get_my_profile_pages_analytics");
    expect(consent).toContain("pageId");
  });
});
