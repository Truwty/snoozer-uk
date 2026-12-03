import { readFile } from "node:fs/promises";
import { describe, expect, it } from "vitest";

const read = (path: string) => readFile(new URL("../" + path, import.meta.url), "utf8");

describe("Snoozer visual-overhaul responsive and interaction regression checks", () => {
  it("closes public navigation through route-derived state and restores focus on Escape", async () => {
    const navigation = await read("src/components/site-navigation.tsx");
    expect(navigation).toContain("useRef<HTMLButtonElement>(null)");
    expect(navigation).toContain("if (!open) return;");
    expect(navigation).toContain('event.key === "Escape"');
    expect(navigation).toContain("setOpenPath(null);");
    expect(navigation).toContain("const open = openPath === pathname;");
    expect(navigation).toContain('window.addEventListener("popstate", closeOnHistoryNavigation)');
    expect(navigation).not.toContain("setOpen(false)");
    expect(navigation).toContain("triggerRef.current?.focus();");
    expect(navigation).toContain("ref={triggerRef}");
    expect(navigation).toContain("aria-expanded={open}");
    expect(navigation).toContain("aria-controls={menuId}");
  });

  it("closes Studio navigation through route-derived state and restores focus on Escape", async () => {
    const sidebar = await read("src/components/studio-sidebar.tsx");
    expect(sidebar).toContain("useRef<HTMLButtonElement>(null)");
    expect(sidebar).toContain("if (!mobileOpen) return;");
    expect(sidebar).toContain('event.key === "Escape"');
    expect(sidebar).toContain("setMobileOpenPath(null);");
    expect(sidebar).toContain("const mobileOpen = mobileOpenPath === pathname;");
    expect(sidebar).toContain('window.addEventListener("popstate", closeOnHistoryNavigation)');
    expect(sidebar).not.toContain("setMobileOpen(false)");
    expect(sidebar).toContain("mobileTriggerRef.current?.focus();");
    expect(sidebar).toContain("ref={mobileTriggerRef}");
    expect(sidebar).toContain("aria-expanded={mobileOpen}");
    expect(sidebar).toContain("aria-controls={navigationId}");
  });

  it("keeps public header and footer breakpoints in the shared stylesheet", async () => {
    const css = await read("src/app/public-refresh.css");
    for (const breakpoint of ["68rem", "44rem", "25rem"]) {
      expect(css).toContain("@media (max-width: " + breakpoint + ")");
    }
    expect(css).toContain(".snoozer-header-links.is-open");
    expect(css).toContain(".shell .snoozer-site-footer .home-footer-main");
    expect(css).toContain("grid-template-columns: repeat(2,minmax(0,1fr))");
    expect(css).toContain("prefers-reduced-motion: reduce");
    expect(css).not.toContain("html { overflow-x: hidden");
    expect(css).not.toContain("body { overflow-x: hidden");
  });

  it("keeps shared navigation and footer regions on public route families", async () => {
    const routes = [
      "src/app/page.tsx",
      "src/app/pricing/page.tsx",
      "src/app/templates/page.tsx",
      "src/app/discover/page.tsx",
      "src/app/discover/category/[category]/page.tsx",
      "src/app/discover/collections/[slug]/page.tsx",
      "src/app/leaderboard/page.tsx",
    ];
    const pages = await Promise.all(routes.map(read));
    for (const page of pages) {
      expect(page).toContain("<SiteHeader");
      expect(page).toContain("<SiteFooter");
    }
    const footer = await read("src/components/site-footer.tsx");
    for (const label of ["General links", "Resource links", "Contact links", "Legal links"]) {
      expect(footer).toContain('aria-label="' + label + '"');
    }
  });

  it("keeps focused Studio editor previews visible on narrow screens", async () => {
    const css = await read("src/app/studio/studio-video-screens.css");
    const mobileBlock = css.slice(css.indexOf("@media (max-width:850px)"), css.indexOf("@media (max-width:620px)"));
    expect(mobileBlock).toContain('grid-template-areas:"inspector" "canvas";');
    expect(mobileBlock).not.toContain(".editor-grid.panel-only .preview { display:none; }");
  });

  it("keeps the mobile Owner drawer vertical, scroll-safe and keyboard-dismissible", async () => {
    const css = await read("src/app/owner/owner-control-centre.css");
    const navigation = await read("src/components/owner-navigation.tsx");
    const mobileBlock = css.slice(css.indexOf("@media (max-width: 920px)"), css.indexOf("@media (max-width: 640px)"));
    expect(mobileBlock).toContain(".owner-nav {\n    display:grid;");
    expect(mobileBlock).toContain(".owner-sidebar-close");
    expect(mobileBlock).toContain("grid-template-columns:minmax(0,1fr); align-items:stretch;");
    expect(navigation).toContain('event.key === "Escape"');
    expect(navigation).toContain("document.body.style.overflow = \"hidden\";");
    expect(navigation).toContain("getFocusableElements");
    expect(navigation).toContain("mobileTriggerRef.current?.focus();");
    expect(navigation).toContain("aria-controls={navigationId}");
    expect(navigation).toContain('role={mobileOpen ? "dialog" : undefined}');
  });

  it("preserves the responsive Owner and Studio navigation foundations from earlier phases", async () => {
    const studio = await read("src/app/studio/studio-refresh.css");
    const owner = await read("src/app/owner/owner-refresh.css");
    expect(studio).toContain("@media (max-width: 44rem)");
    expect(studio).toContain("@media (max-width: 24rem)");
    expect(owner).toContain("@media (max-width: 920px)");
    expect(owner).toContain("@media (max-width: 560px)");
    expect(owner).toContain("prefers-reduced-motion: reduce");
    expect(studio).toContain("prefers-reduced-motion: reduce");
  });

  it("keeps the public visual browser regression suite in the Playwright test tree", async () => {
    const config = await read("playwright.config.ts");
    const workflow = await read(".github/workflows/ci.yml");
    expect(config).toContain('testDir: "./e2e"');
    expect(workflow).toContain("npm run test:e2e");
    expect(workflow).toContain("pull_request:");
  });
  it("keeps public profile entry disclosure controlled and avoids native toggle races", async () => {
    const profile = await read("src/components/profile-card.tsx");
    expect(profile).toContain('open={entered ? true : undefined}');
    expect(profile).toContain("function enterProfile(event: MouseEvent<HTMLElement>)");
    expect(profile).toContain("event.preventDefault();");
    expect(profile).toContain('details.addEventListener("toggle", syncEntryFromNativeDisclosure)');
  });

  it("keeps explicit keyboard focus rings on Discover categories and Help search", async () => {
    const publicCss = await read("src/app/public-refresh.css");
    const helpCss = await read("src/app/help-centre.css");
    expect(publicCss).toContain(`.discovery-page .discovery-category-pills a:focus-visible {
  outline: 2px solid var(--sz-focus-colour);
  outline-offset: 3px;
}`);
    expect(helpCss).toContain(`.hc-search input:focus-visible {
  outline: 2px solid var(--sz-focus-colour);
  outline-offset: 3px;
}`);
  });
});
