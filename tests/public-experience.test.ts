import { readFile } from "node:fs/promises";
import { describe, expect, it } from "vitest";

const read = (path: string) => readFile(new URL("../" + path, import.meta.url), "utf8");

describe("Snoozer V2 public experience", () => {
  it("uses one active-aware, keyboard-operable public navigation component", async () => {
    const [header, navigation, css] = await Promise.all([
      read("src/components/site-header.tsx"),
      read("src/components/site-navigation.tsx"),
      read("src/app/public-refresh.css"),
    ]);
    expect(header).toContain("showFeatures = false");
    expect(header).toContain("<SiteNavigation labels={copy.nav} showFeatures={showFeatures}");
    expect(header).toContain("featuresLabel={featureLabels[locale]}");
    expect(navigation).toContain('href: "#features"');
    expect(navigation).toContain("...(showFeatures ?");
    expect(navigation).toContain("aria-expanded={open}");
    expect(navigation).toContain('event.key === "Escape"');
    expect(navigation).toContain('aria-current={active(item.href) ? "page" : undefined}');
    expect(navigation).toContain('href: "/leaderboard"');
    expect(navigation).toContain('href: "/pricing"');
    expect(css).toContain(".snoozer-header-links.is-open");
    expect(css).toContain("@media (max-width: 68rem)");
    expect(css).toContain("@media (prefers-reduced-motion: reduce)");
  });

  it("provides the translated shared footer on every Phase 2 public page family", async () => {
    const pages = [
      "src/app/page.tsx",
      "src/app/pricing/page.tsx",
      "src/app/templates/page.tsx",
      "src/app/discover/page.tsx",
      "src/app/discover/category/[category]/page.tsx",
      "src/app/discover/collections/[slug]/page.tsx",
      "src/app/leaderboard/page.tsx",
    ];
    const sources = await Promise.all(pages.map(read));
    for (const source of sources) expect(source).toContain("<SiteFooter");
    const footer = await read("src/components/site-footer.tsx");
    for (const href of ["/sign-in", "/sign-up", "/pricing", "/leaderboard", "/help", "/templates", "/discover", "/terms", "/privacy", "/legal"]) {
      expect(footer).toContain('href="' + href + '"');
    }
    expect(footer).toContain("FooterLanguagePicker");
  });

  it("shows Free, Plus, Pro and Studio while retaining live-checkout gating", async () => {
    const [page, plans] = await Promise.all([
      read("src/app/pricing/page.tsx"),
      read("src/components/pricing-plans.tsx"),
    ]);
    expect(page).toContain("(await premiumLiveOffers()).length === 6");
    expect(page).toContain("freeCopy.freeFeatures");
    expect(plans).toContain("Snoozer Free");
    expect(plans).toContain('name: "Plus"');
    expect(plans).toContain('name: "Pro"');
    expect(plans).toContain('name: "Studio"');
    expect(plans).toContain('href="/studio/plan"');
    expect(plans).toContain('href="/sign-up"');
  });

  it("preserves directory and leaderboard server-side filtering, pagination and eligibility calls", async () => {
    const [discover, browser, category, collection, leaderboard, templates] = await Promise.all([
      read("src/app/discover/page.tsx"),
      read("src/components/discovery-browser.tsx"),
      read("src/app/discover/category/[category]/page.tsx"),
      read("src/app/discover/collections/[slug]/page.tsx"),
      read("src/app/leaderboard/page.tsx"),
      read("src/app/templates/page.tsx"),
    ]);
    expect(discover).toContain('"get_public_discovery_collections"');
    expect(browser).toContain('"get_profile_directory"');
    expect(browser).toContain("encodeDiscoveryCursor");
    expect(browser).toContain("decodeDiscoveryCursor");
    expect(browser).toContain("p_request_fingerprint");
    expect(category).toContain("fixedCategory={category}");
    expect(collection).toContain('"get_public_discovery_collection"');
    expect(leaderboard).toContain('"get_views_leaderboard"');
    expect(leaderboard).toContain('period === "month" ? "page" : undefined');
    expect(leaderboard).toContain("rows.slice(0, 3)");
    expect(templates).toContain("const filters = templateFilters(params)");
    expect(templates).toContain("getTemplatePage");
    expect(templates).toContain('"/studio/builder?template="');
  });

  it("adds responsive page-family styles without hiding page overflow to mask defects", async () => {
    const css = await read("src/app/public-refresh.css");
    for (const selector of [
      ".home-immersive .home-hero",
      ".pricing-grid",
      ".template-grid",
      ".discovery-search-form",
      ".discovery-profile-grid",
      ".leaderboard-podium",
      ".leaderboard-table-scroll",
      ".snoozer-site-footer",
    ]) {
      expect(css).toContain(selector);
    }
    expect(css).toContain("min-width: 0");
    expect(css).toContain("overflow-wrap: anywhere");
    expect(css).not.toContain("body { overflow-x: hidden");
    expect(css).not.toContain("html { overflow-x: hidden");
  });
});
