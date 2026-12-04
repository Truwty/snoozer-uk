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

describe("Snoozer Studio 2.0 shell", () => {
  it("loads the shell upgrade after the established Studio route-family styles", async () => {
    const layout = await read("src/app/studio/layout.tsx");
    const refresh = layout.indexOf('import "./studio-refresh.css"');
    const shell = layout.indexOf('import "./studio-shell-v2.css"');
    expect(refresh).toBeGreaterThan(layout.indexOf('import "./studio-shared.css"'));
    expect(refresh).toBeGreaterThan(layout.indexOf('import "./studio-dashboard.css"'));
    expect(refresh).toBeGreaterThan(layout.indexOf('import "./studio-dashboard-extra.css"'));
    expect(shell).toBeGreaterThan(refresh);
    expect(layout).toContain("<StudioTopbar");
    expect(layout).toContain("profiles={profiles}");
    expect(layout).toContain("defaultProfileId={defaultProfileId}");
  });

  it("provides the grouped navigation and preserves accessible responsive controls", async () => {
    const sidebar = await read("src/components/studio-sidebar.tsx");
    expect(sidebar).toContain('const [collapsed, setCollapsed] = useState(false)');
    expect(sidebar).toContain('aria-pressed={collapsed}');
    expect(sidebar).toContain('aria-expanded={mobileOpen}');
    expect(sidebar).toContain('aria-controls={navigationId}');
    expect(sidebar).toContain("setMobileOpenPath(null)");
    expect(sidebar).toContain("withStudioProfile(href, selectedProfile)");
    expect(sidebar).toContain('aria-current={active ? "page" : undefined}');
    expect(sidebar).toContain("studioNavigationGroups.map((group)");
    expect(sidebar).toContain('aria-controls={groupId}');
    expect(sidebar).toContain('aria-expanded={expanded}');
    expect(sidebar).toContain("hidden={!expanded}");
  });

  it("adds a page context breadcrumb, live-page shortcut and globally available search", async () => {
    const topbar = await read("src/components/studio-topbar.tsx");
    expect(topbar).toContain('aria-label="Studio breadcrumb"');
    expect(topbar).toContain("<StudioCommandPalette />");
    expect(topbar).toContain('className="studio-topbar-live-link"');
    expect(topbar).toContain("withStudioProfile(\"/studio\", selectedProfile)");
  });

  it("styles the grouped shell, command palette placement and narrow-screen toolbar", async () => {
    const css = await read("src/app/studio/studio-shell-v2.css");
    for (const selector of [
      ".studio-sidebar-group-trigger",
      ".studio-sidebar-subnav",
      ".studio-sidebar-subnav[hidden]",
      ".studio-topbar",
      ".studio-topbar-breadcrumb",
      ".studio-topbar-actions",
      ".studio-topbar-live-link",
      ".studio-sidebar-search",
      "@media (max-width: 60rem)",
      "@media (max-width: 38rem)",
      "@media (max-width: 24rem)",
      "prefers-reduced-motion: reduce",
    ]) {
      expect(css).toContain(selector);
    }
  });

  it("loads the verified profile-list contract and shares it with the profile switcher", async () => {
    const [layout, switcher, topbar, sidebar, plan] = await Promise.all([
      read("src/app/studio/layout.tsx"),
      read("src/components/studio-profile-switcher.tsx"),
      read("src/components/studio-topbar.tsx"),
      read("src/components/studio-sidebar.tsx"),
      read("src/app/studio/plan/page.tsx"),
    ]);
    expect(layout).toContain('client.rpc("list_my_profiles")');
    expect(layout).toContain("studioProfileList.safeParse(profileResponse.data)");
    expect(switcher).toContain("profiles.some((profile) => profile.id === profileId)");
    expect(switcher).toContain('params.set("profile", profileId)');
    expect(switcher).toContain('aria-label="Switch active profile"');
    expect(topbar).toContain("<StudioProfileSwitcher profiles={profiles} defaultProfileId={defaultProfileId} />");
    expect(sidebar).toContain("activeProfile = profiles.find((profile) => profile.id === selectedProfile)");
    expect(plan).toContain("studioProfileList.safeParse(profileResponse.data)");
    expect(plan).not.toContain("const profileList = z.array");
  });

  it("keeps the Phase 2 dashboard on the existing analytics, plan and integration contracts", async () => {
    const dashboard = await read("src/app/studio/page.tsx");
    const css = await read("src/app/studio/studio-dashboard-phase2.css");
    for (const rpc of [
      'client.rpc("get_my_plan")',
      'client.rpc("list_my_aliases"',
      'client.rpc("get_my_profile_view_days"',
      'client.rpc("get_my_profile_device_views_7d"',
      'client.rpc("get_my_profile_uid"',
      'client.rpc("discord_presence_get_my_settings"',
    ]) {
      expect(dashboard).toContain(rpc);
    }
    for (const selector of [
      ".studio-dashboard-profile-hero",
      ".studio-overview-kpis",
      ".studio-dashboard-usage",
      ".studio-dashboard-profile-status",
      ".studio-dashboard-connections",
      "@media (max-width: 44rem)",
      "@media (max-width: 24rem)",
    ]) {
      expect(css).toContain(selector);
    }
    expect(dashboard).toContain("Recorded profile views");
    expect(dashboard).toContain("These are event totals, not unique people.");
    expect(dashboard).toContain("plan.data.usage.mediaBytes");
  });

  it("keeps the current Snoozer V2 Studio route family present", async () => {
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
    expect(analytics).toContain('get_my_profile_analytics_snapshot');
    expect(analytics).toContain('get_my_analytics_campaigns');
    expect(analytics).toContain('AnalyticsDashboardV2');
    expect(imageHost).toContain("GalleryEditor");
    expect(imageHost).toContain("MediaFolderEditor");
    expect(account).toContain("AccountSecurityMfa");
    expect(account).toContain("AccountRecoveryCodes");
  });
  it("provides a three-panel Page Builder with selectable, reorderable layers", async () => {
    const [editor, profileCard, css] = await Promise.all([
      read("src/components/editor.tsx"),
      read("src/components/profile-card.tsx"),
      read("src/app/studio/studio-builder-phase3.css"),
    ]);
    expect(editor).toContain('className="studio-workspace studio-builder-v2"');
    expect(editor).toContain('aria-labelledby="studio-builder-layers-title"');
    expect(editor).toContain('aria-label={layerItems.length ? "Page layers" : undefined}');
    expect(editor).toContain("function moveLayer(");
    expect(editor).toContain("function toggleLayerVisibility(");
    expect(editor).toContain("moveProfilePageElement(pageLayout");
    expect(editor).toContain('className="studio-builder-inspector-heading"');
    expect(editor).toContain('selectedLayoutKey={selectedLayerKey ?? undefined}');
    expect(editor).toContain("useDraftEditor(draft)");
    expect(editor).toContain('travel("undo")');
    expect(editor).toContain('travel("redo")');
    expect(editor).toContain("void commit(button instanceof HTMLButtonElement");
    expect(editor).toContain("void discardAndReload()");
    expect(profileCard).toContain("selectedLayoutKey?: string");
    expect(profileCard).toContain('data-editor-selected={preview && selected ? "true" : undefined}');
    expect(css).toContain("grid-template-columns: minmax(13rem, 15rem) minmax(20rem, .96fr) minmax(22rem, 1.08fr)");
    expect(css).toContain(".studio-builder-layer-row.is-selected");
    expect(css).toContain(".profile-layout-block[data-editor-selected=true]");
    expect(css).toContain(":not(.panel-only)");
    expect(css).toContain("@media (max-width: 92rem)");
    expect(css).toContain("@media (max-width: 56rem)");
    expect(css).toContain("@media (max-width: 38rem)");
    expect(css).toContain("prefers-reduced-motion: reduce");
  });
  it("organises the existing advanced designer into accessible appearance panels", async () => {
    const [designer, actions, css] = await Promise.all([
      read("src/components/advanced-profile-designer.tsx"),
      read("src/app/studio/profile-theme-actions.ts"),
      read("src/app/studio/studio-design-phase4.css"),
    ]);
    expect(designer).toContain('role="tablist" aria-label="Advanced appearance settings"');
    expect(designer).toContain('role="tabpanel" aria-labelledby="profile-designer-tab-avatar"');
    expect(designer).toContain('role="tabpanel" aria-labelledby="profile-designer-tab-background"');
    expect(designer).toContain('role="tabpanel" aria-labelledby="profile-designer-tab-links"');
    expect(designer).toContain('role="tabpanel" aria-labelledby="profile-designer-tab-motion"');
    expect(designer).toContain('role="tabpanel" aria-labelledby="profile-designer-tab-themes"');
    expect(designer).toContain('event.key === "ArrowRight"');
    expect(designer).toContain('event.key === "Home"');
    expect(designer).toContain("profileDesignerFeaturesAllowed(appearance, tier)");
    expect(designer).toContain("resetLockedProfileDesignerOptions(appearance, tier)");
    expect(designer).toContain("Loading saved themes");
    expect(designer).toContain("listMyProfileThemes()");
    expect(designer).toContain("saveMyProfileTheme(");
    expect(designer).toContain("exportAppearance(");
    expect(designer).toContain("importAppearance(");
    expect(actions).toContain("profileDesignerFeaturesAllowed(request.data.appearance, tier)");
    expect(actions).toContain("profileDesignerThemeLimit(");
    expect(actions).toContain("portableProfileAppearance(request.data.appearance)");
    expect(css).toContain(".profile-designer-nav");
    expect(css).toContain(".profile-designer-nav button[aria-selected=true]");
    expect(css).toContain(".profile-designer-tab-panel[hidden]");
    expect(css).toContain("@media (max-width: 70rem)");
    expect(css).toContain("@media (max-width: 42rem)");
    expect(css).toContain("@media (max-width: 25rem)");
    expect(css).toContain("prefers-reduced-motion: reduce");
  });

  it("loads Phase 4 Design styling additively after the Page Builder layer", async () => {
    const layout = await read("src/app/studio/layout.tsx");
    expect(layout.indexOf('import "./studio-design-phase4.css"'))
      .toBeGreaterThan(layout.indexOf('import "./studio-builder-phase3.css"'));
  });
  it("keeps template discovery profile-aware, filterable and connected to draft application", async () => {
    const [library, preview, actions, css, layout] = await Promise.all([
      read("src/app/studio/templates/page.tsx"),
      read("src/app/studio/templates/preview/page.tsx"),
      read("src/app/studio/templates/actions.ts"),
      read("src/app/studio/studio-templates-phase5.css"),
      read("src/app/studio/layout.tsx"),
    ]);
    expect(library).toContain('name="theme"');
    expect(library).toContain('name="category"');
    expect(library).toContain('name="palette"');
    expect(library).toContain('name="layout"');
    expect(library).toContain('name="sort"');
    expect(library).toContain('query.set("sort","newest")');
    expect(library).toContain("communityForTab=tab===\"favorites\"");
    expect(library).toContain('communityForTab=tab==="favorites"?community.filter((item)=>favorites.includes(item.id))');
    expect(library).toContain('tab==="recent"?recent.flatMap');
    expect(library).toContain('className="studio-template-profile-context"');
    expect(library).toContain('profile="+encodeURIComponent(selected)');
    expect(library).toContain('aria-label="Template library summary"');
    expect(preview).toContain("readStudioDraft(params.profile)");
    expect(preview).toContain('className="studio-template-preview-apply"');
    expect(preview).toContain('action={useStudioTemplate}');
    expect(preview).toContain('value={draft.profile_id}');
    expect(preview).toContain("choose Apply template design, then publish when you are ready.");
    expect(actions).toContain("export async function useStudioTemplate(form: FormData)");
    expect(actions).toContain("const result=await save({profileId:draft.profile_id");
    expect(css).toContain(".studio-template-profile-context");
    expect(css).toContain(".template-filters");
    expect(css).toContain(".template-grid");
    expect(css).toContain(".studio-template-preview-canvas");
    expect(css).toContain("@media (max-width: 82rem)");
    expect(css).toContain("@media (max-width: 42rem)");
    expect(css).toContain("prefers-reduced-motion: reduce");
    expect(layout.indexOf('import "./studio-templates-phase5.css"'))
      .toBeGreaterThan(layout.indexOf('import "./studio-design-phase4.css"'));
  });
});
