import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import {
  matchStudioNavigation,
  studioNavigationGroups,
  studioUtilityRoutes,
  withStudioProfile,
} from "../src/lib/studio-navigation";

const read = (path: string) => readFileSync(new URL(path, import.meta.url), "utf8");
const layout = read("../src/app/studio/layout.tsx");
const studioEditorPage = read("../src/components/studio-editor-page.tsx");
const editor = read("../src/components/editor.tsx");
const sidebar = read("../src/components/studio-sidebar.tsx");
const topbar = read("../src/components/studio-topbar.tsx");
const commandPalette = read("../src/components/studio-command-palette.tsx");
const profileCard = read("../src/components/profile-card.tsx");
const e2e = read("../e2e/supabase.spec.ts");
const builderStyles = read("../src/app/studio/studio-builder-phase3.css");

describe("Studio 2.0 final cross-phase integration", () => {
  it("keeps the five workspaces and every migrated Studio destination discoverable", () => {
    expect(studioNavigationGroups.map((group) => group.label))
      .toEqual(["Dashboard", "Build", "Grow", "Manage", "Account"]);
    const routes = studioNavigationGroups.flatMap((group) => group.items.map((item) => item.href));
    for (const href of [
      "/studio", "/studio/builder", "/studio/customize", "/studio/links",
      "/studio/widgets", "/studio/templates", "/studio/analytics",
      "/studio/discovery", "/studio/growth", "/studio/badges",
      "/studio/image-host", "/studio/history", "/studio/discord",
      "/studio/spotify", "/studio/settings", "/studio/widgets/guestbook",
      "/studio/plan", "/studio/account",
    ]) expect(routes).toContain(href);
    expect(matchStudioNavigation("/studio/widgets/guestbook")?.item.href)
      .toBe("/studio/widgets/guestbook");
    expect(routes).toContain("/studio/badges");
    expect(matchStudioNavigation("/studio/badges")?.item.label).toBe("Achievements");
    expect(studioUtilityRoutes.some((route) => route.path === "/studio/templates/preview")).toBe(true);
    expect(studioUtilityRoutes.some((route) => route.path === "/studio/history/[revision]")).toBe(true);
  });

  it("preserves selected-profile context, existing query parameters and URL fragments", () => {
    const profile = "11111111-1111-4111-8111-111111111111";
    expect(withStudioProfile("/studio/analytics?range=30d#top", profile))
      .toBe("/studio/analytics?range=30d&profile=" + profile + "#top");
    expect(withStudioProfile("/studio", profile)).toBe("/studio?profile=" + profile);
    expect(withStudioProfile("/help", profile)).toBe("/help");
    expect(sidebar).toContain("withStudioProfile(href, selectedProfile)");
    expect(topbar).toContain("withStudioProfile(\"/studio\", selectedProfile)");
    expect(commandPalette).toContain("const hrefFor = (href: string) => withStudioProfile(href, profile)");
    expect(commandPalette).toContain('const profile = searchParams.get("profile")');
  });

  it("keeps all editor entry points on one selected-profile-aware editor and renderer", () => {
    expect(studioEditorPage).toContain("readStudioDraft(params.profile)");
    expect(studioEditorPage).toContain("const selected = params.profile === undefined ? undefined : draft.profile_id");
    expect(studioEditorPage).toContain('<Editor key={draft.profile_id + ":" + mode}');
    expect(studioEditorPage).toContain('builder: { title: "Page Builder"');
    expect(studioEditorPage).toContain('customize: { title: "Customize"');
    expect(studioEditorPage).toContain('links: { title: "Links"');
    expect(studioEditorPage).toContain('widgets: { title: "Widgets"');
    expect(editor).toContain("useDraftEditor(draft)");
    expect(editor).toContain("<AdvancedProfileDesigner");
    expect(editor).toContain("<ProfileWidgetsEditor");
    expect(editor).toContain("<ProfileCard preview");
    expect(profileCard).toContain("function renderWidgets(onlyKind?: ProfileWidgetKind)");
    expect(profileCard).toContain("else if (item.type === \"widget\") child = renderWidgets(item.kind)");
    expect(profileCard).toContain("function renderLinks()");
  });

  it("loads each redesign layer in order without replacing the shared Studio shell", () => {
    const styles = [
      "./studio-shell-v2.css",
      "./studio-dashboard-phase2.css",
      "./studio-builder-phase3.css",
      "./studio-design-phase4.css",
      "./studio-templates-phase5.css",
      "./studio-links-phase6.css",
      "./studio-widgets-phase7.css",
    ];
    const positions = styles.map((style) => layout.indexOf(`import "${style}"`));
    expect(positions.every((position) => position >= 0)).toBe(true);
    expect(positions).toEqual([...positions].sort((a, b) => a - b));
    expect(layout).toContain("<StudioTopbar");
    expect(layout).toContain("<StudioSidebar");
  });

  it("keeps the global search trigger's accessible name aligned with its visible label and shortcut", () => {
    const triggerStart = commandPalette.indexOf('className="studio-command-trigger"');
    const triggerEnd = commandPalette.indexOf("</button>", triggerStart);
    const trigger = commandPalette.slice(commandPalette.lastIndexOf("<button", triggerStart), triggerEnd);
    expect(trigger).not.toContain("aria-label=");
    expect(trigger).toContain("<span>Search Studio</span>");
    expect(trigger).toContain("<kbd>Ctrl K</kbd>");
    expect(topbar).toContain('aria-label="View live page"');
  });

  it("keeps the responsive Builder inspector and preview in separate, explicit grid rows", () => {
    const tablet = builderStyles.slice(
      builderStyles.indexOf("@media (max-width: 92rem)"),
      builderStyles.indexOf("@media (max-width: 56rem)"),
    );
    const phone = builderStyles.slice(builderStyles.indexOf("@media (max-width: 56rem)"));
    expect(tablet).toContain("> .editor-sidebar {\n    position: static;\n    top: auto;\n    grid-column: 1;\n    grid-row: 1;\n    max-height: none;\n    overflow: visible;");
    expect(tablet).toContain("> .editor-column {\n    /* Clear the shared desktop sticky inspector: it otherwise floats over\n       the full-width preview while the page scrolls into the lower form fields. */\n    position: static;\n    top: auto;\n    grid-column: 2;\n    grid-row: 1;\n    min-width: 0;\n    max-height: none;\n    overflow: visible;");

    expect(tablet).toContain("grid-template-areas: none;");
    expect(tablet).toContain("grid-auto-flow: row;");
    expect(tablet).toContain("> .preview {\n    position: static;\n    grid-column: 1 / -1;\n    grid-row: 2;");
    expect(phone).toContain("> .editor-sidebar {\n    position: static;\n    top: auto;\n    grid-column: 1;\n    grid-row: 1;");
    expect(phone).toContain("> .editor-column {\n    grid-column: 1;\n    grid-row: 2;");
    expect(phone).toContain("> .preview {\n    grid-column: 1;\n    grid-row: 3;");
  });

  it("loads the desktop full-page canvas and individual widget layout model", async () => {
    const rootLayout = await read("../src/app/layout.tsx");
    const studioLayout = await read("../src/app/studio/layout.tsx");
    const profileLayout = await read("../src/lib/profile-layout.ts");
    const publicDesktop = await read("../src/app/public-profile-desktop.css");
    const studioDesktop = await read("../src/app/studio/studio-desktop-canvas.css");
    const globalStyles = await read("../src/app/styles.css");
    expect(rootLayout).toContain('import "./public-profile-desktop.css"');
    expect(studioLayout).toContain('import "./studio-desktop-canvas.css"');
    expect(profileLayout).toContain('type: z.literal("widget")');
    expect(profileCard).toContain('renderWidgets(item.kind)');
    expect(profileCard).toContain('data-widget-width={widgetWidth}');
    expect(profileCard).toContain("const visibleLayoutIndices = layout.items");
    expect(profileCard).toContain("onMoveLayoutItem(visibleLayoutIndices[from], visibleLayoutIndices[to])");
    expect(editor).toContain('pageLayout.items.filter((entry) => entry.type !== "widgets")');
    expect(globalStyles).toContain('.profile-layout-block[data-layout-type="widget"] .profile-widgets-v3 {');
    expect(globalStyles).toContain("grid-template-columns:minmax(0,1fr);");

    expect(publicDesktop).toContain("grid-template-columns: repeat(12, minmax(0, 1fr))");
    expect(publicDesktop).toContain('data-widget-width="half"');
    expect(publicDesktop).toContain('grid-column: span 6;');
    expect(publicDesktop).toContain('grid-column: span 4;');
    expect(studioDesktop).toContain('.profile-content-block[data-width="half"]');
    expect(studioDesktop).toContain('.profile-content-block[data-width="third"]');
    expect(studioDesktop).toContain("grid-template-columns: minmax(14rem, 17rem) minmax(21rem, 25rem) minmax(0, 1fr)");
    expect(studioDesktop).toContain("> .editor-sidebar {\n    grid-column: 1;\n    grid-row: 1;");
    expect(studioDesktop).toContain("> .editor-column {\n    grid-column: 2;\n    grid-row: 1;");
    expect(studioDesktop).toContain("> .preview {\n    grid-column: 3;\n    grid-row: 1;");
  });

  it("includes end-to-end coverage for link filters, widget keyboard tabs and moderation search", () => {
    expect(e2e).toContain('getByLabel("Search existing links", { exact: true })');
    expect(e2e).toContain('getByRole("group", { name: "Filter links by visibility" })');
    expect(e2e).toContain('getByRole("tablist", { name: "Widget configuration" })');
    expect(e2e).toContain('faqWidgetTab.press("Home")');
    expect(e2e).toContain('guestbookWidgetTab.press("ArrowRight")');
    expect(e2e).toContain('getByLabel("Search sender or message", { exact: true })');
    expect(e2e).toContain("filter=pending");
    expect(e2e).toContain("phase-eight-empty-fixture");
  });
});
