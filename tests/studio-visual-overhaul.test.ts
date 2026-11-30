import { readFile } from "node:fs/promises";
import { describe, expect, it } from "vitest";

const read = (path: string) => readFile(new URL("../" + path, import.meta.url), "utf8");

const studioRoutes = [
  "src/app/studio/page.tsx",
  "src/app/studio/account/page.tsx",
  "src/app/studio/analytics/page.tsx",
  "src/app/studio/badges/page.tsx",
  "src/app/studio/billing-diagnostics/page.tsx",
  "src/app/studio/builder/page.tsx",
  "src/app/studio/customize/page.tsx",
  "src/app/studio/discord/page.tsx",
  "src/app/studio/discovery/page.tsx",
  "src/app/studio/gallery/page.tsx",
  "src/app/studio/gallery/folders/page.tsx",
  "src/app/studio/growth/page.tsx",
  "src/app/studio/history/page.tsx",
  "src/app/studio/history/[revision]/page.tsx",
  "src/app/studio/image-host/page.tsx",
  "src/app/studio/links/page.tsx",
  "src/app/studio/plan/page.tsx",
  "src/app/studio/plan/gifts/page.tsx",
  "src/app/studio/settings/page.tsx",
  "src/app/studio/spotify/page.tsx",
  "src/app/studio/templates/page.tsx",
  "src/app/studio/templates/preview/page.tsx",
  "src/app/studio/widgets/page.tsx",
  "src/app/studio/widgets/guestbook/page.tsx",
];

describe("Snoozer V2 Studio visual foundation", () => {
  it("loads the Studio refresh after the existing route-family styles", async () => {
    const layout = await read("src/app/studio/layout.tsx");
    const refresh = layout.indexOf('import "./studio-refresh.css"');
    expect(refresh).toBeGreaterThan(layout.indexOf('import "./studio-shared.css"'));
    expect(refresh).toBeGreaterThan(layout.indexOf('import "./studio-dashboard.css"'));
    expect(refresh).toBeGreaterThan(layout.indexOf('import "./studio-dashboard-extra.css"'));
  });

  it("provides an accessible desktop collapse control and mobile navigation toggle", async () => {
    const sidebar = await read("src/components/studio-sidebar.tsx");
    expect(sidebar).toContain('const [collapsed, setCollapsed] = useState(false)');
    expect(sidebar).toContain('aria-pressed={collapsed}');
    expect(sidebar).toContain('aria-expanded={mobileOpen}');
    expect(sidebar).toContain('aria-controls={navigationId}');
    expect(sidebar).toContain('setMobileOpenPath(null)');
    expect(sidebar).toContain('selectedProfile && href.startsWith("/studio")');
    expect(sidebar).toContain("aria-current={isActive(item.href) ? \"page\" : undefined}");
  });

  it("keeps all established Studio navigation destinations and account groups", async () => {
    const navigation = await read("src/lib/studio-navigation.ts");
    for (const href of [
      "/studio", "/studio/analytics", "/studio/badges", "/studio/account",
      "/studio/customize", "/studio/links", "/studio/plan",
      "/studio/image-host", "/studio/templates",
    ]) {
      expect(navigation).toContain('href: "' + href + '"');
    }
    expect(navigation).toContain('label: "Account"');
    expect(navigation).toContain('label: "Main"');
    expect(navigation).toContain("filterStudioNavigation");
  });

  it("defines consistent surfaces, controls and editor layouts", async () => {
    const css = await read("src/app/studio/studio-refresh.css");
    for (const selector of [
      ".studio-root",
      ".studio-sidebar",
      ".studio-sidebar-link.is-active",
      ".studio-mobile-menu",
      ".studio-collapse-menu",
      ".studio-main-content",
      ".studio-page-heading",
      ".studio-dashboard-panel",
      ".studio-overview-stats",
      ".studio-workspace .editor-grid",
      ".studio-workspace .editor-sidebar",
      ".studio-workspace .preview",
      ".studio-main-content .analytics-metrics",
      ".studio-main-content .template-grid",
      ".studio-main-content .studio-device-session",
      "prefers-reduced-motion: reduce",
    ]) {
      expect(css).toContain(selector);
    }
    expect(css).toContain("min-width: 0");
    expect(css).toContain("overflow-wrap: anywhere");
    expect(css).not.toContain(".studio-main-content { overflow: hidden");
    expect(css).not.toContain(".studio-root { overflow-x: hidden");
  });

  it("provides desktop, tablet, mobile and narrow-phone breakpoints", async () => {
    const css = await read("src/app/studio/studio-refresh.css");
    for (const breakpoint of ["76rem", "60rem", "44rem", "24rem"]) {
      expect(css).toContain("@media (max-width: " + breakpoint + ")");
    }
    expect(css).toContain(".studio-sidebar.is-mobile-open .studio-sidebar-nav");
    expect(css).toContain(".studio-sidebar.is-collapsed .studio-collapse-menu:focus-visible");
  });

  it("keeps the full Studio route family present", async () => {
    const sources = await Promise.all(studioRoutes.map(read));
    expect(sources).toHaveLength(24);
    expect(sources.every((source) => source.length > 0)).toBe(true);
  });

  it("keeps billing, builder and analytics integrations connected to their existing handlers", async () => {
    const [plan, builder, analytics, imageHost, account] = await Promise.all([
      read("src/app/studio/plan/page.tsx"),
      read("src/app/studio/builder/page.tsx"),
      read("src/app/studio/analytics/page.tsx"),
      read("src/app/studio/image-host/page.tsx"),
      read("src/app/studio/account/page.tsx"),
    ]);
    expect(plan).toContain("startPremiumLiveCheckout");
    expect(plan).toContain("openPremiumLiveBillingPortal");
    expect(builder).toContain('mode="builder"');
    expect(analytics).toContain('get_my_profile_view_days');
    expect(analytics).toContain('get_my_profile_link_totals');
    expect(imageHost).toContain("GalleryEditor");
    expect(imageHost).toContain("MediaFolderEditor");
    expect(account).toContain("AccountSecurityMfa");
    expect(account).toContain("AccountRecoveryCodes");
  });
});
