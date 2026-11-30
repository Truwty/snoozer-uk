import { readFile } from "node:fs/promises";
import { describe, expect, it } from "vitest";

const read = (path: string) => readFile(new URL("../" + path, import.meta.url), "utf8");

describe("Snoozer visual-overhaul responsive and interaction regression checks", () => {
  it("restores focus to the public menu trigger when Escape closes navigation", async () => {
    const navigation = await read("src/components/site-navigation.tsx");
    expect(navigation).toContain("useRef<HTMLButtonElement>(null)");
    expect(navigation).toContain("if (!open) return;");
    expect(navigation).toContain('event.key === "Escape"');
    expect(navigation).toContain("setOpen(false);");
    expect(navigation).toContain("triggerRef.current?.focus();");
    expect(navigation).toContain("ref={triggerRef}");
    expect(navigation).toContain("aria-expanded={open}");
    expect(navigation).toContain("aria-controls={menuId}");
  });

  it("restores focus to the Studio mobile menu trigger when Escape closes navigation", async () => {
    const sidebar = await read("src/components/studio-sidebar.tsx");
    expect(sidebar).toContain("useRef<HTMLButtonElement>(null)");
    expect(sidebar).toContain("if (!mobileOpen) return;");
    expect(sidebar).toContain('event.key === "Escape"');
    expect(sidebar).toContain("setMobileOpen(false);");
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
  it("keeps explicit keyboard focus rings on Discover categories and Help search", async () => {
    const publicCss = await read("src/app/public-refresh.css");
    const helpCss = await read("src/app/help-centre.css");
    expect(publicCss).toMatch(
      /\\.discovery-page \\.discovery-category-pills a:focus-visible\\s*\\{[^}]*outline:\\s*2px solid var\\(--sz-focus-colour\\)/,
    );
    expect(helpCss).toMatch(
      /\\.hc-search input:focus-visible\\s*\\{[^}]*outline:\\s*2px solid var\\(--sz-focus-colour\\)/,
    );
  });

});
