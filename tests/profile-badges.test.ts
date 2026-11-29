import { readFileSync } from "node:fs";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { ProfileBadgeList } from "../src/components/profile-badge-list";

describe("public profile badges", () => {
  it("does not render an empty badge capsule", () => {
    expect(renderToStaticMarkup(createElement(ProfileBadgeList, { badges: [] }))).toBe("");
  });

  it("renders official badge artwork with accessible names and rarity styling", () => {
    const markup = renderToStaticMarkup(createElement(ProfileBadgeList, {
      badges: [{
        slug: "premium-supporter",
        name: "Premium Supporter",
        description: "Supports Snoozer Premium",
        icon: "✦",
        category: "premium",
        rarity: "legendary",
        awarded_at: "2026-11-29T00:00:00.000Z",
      }],
    }));

    expect(markup).toContain('class="profile-badge-group"');
    expect(markup).toContain('class="profile-badge-chip rarity-legendary"');
    expect(markup).toContain('data-tooltip="Premium Supporter"');
    expect(markup).toContain('aria-label="Premium Supporter — Supports Snoozer Premium"');
    expect(markup).toContain('/badges/snoozer-badges.svg#badge-premium-supporter');
  });

  it("renders custom uploaded art through the protected badge media route", () => {
    const imageId = "00000000-0000-4000-8000-000000000012";
    const markup = renderToStaticMarkup(createElement(ProfileBadgeList, {
      badges: [{
        slug: `custom-${imageId}`,
        name: "My custom badge",
        description: "A personal badge",
        icon: "✦",
        category: "custom",
        rarity: "custom",
        awarded_at: "2026-11-29T00:00:00.000Z",
        color: "#73e3bd",
        image_id: imageId,
      }],
    }));

    expect(markup).toContain(`src="/media/badges/${imageId}"`);
    expect(markup).toContain('style="color:#73e3bd"');
    expect(markup).toContain('class="profile-badge-chip rarity-custom is-custom"');
  });

  it("falls back to the custom symbol when no uploaded art exists", () => {
    const markup = renderToStaticMarkup(createElement(ProfileBadgeList, {
      badges: [{
        slug: "custom-personal-mark",
        name: "Personal mark",
        description: "",
        icon: "☾",
        category: "custom",
        rarity: "custom",
        awarded_at: "2026-11-29T00:00:00.000Z",
      }],
    }));

    expect(markup).toContain('class="profile-badge-symbol"');
    expect(markup).toContain("☾");
  });
  it("keeps large badge collections compact and reports the hidden count", () => {
    const badges = Array.from({ length: 9 }, (_, index) => ({
      slug: index === 0 ? "premium-supporter" : `one-week-${index}`,
      name: `Badge ${index + 1}`,
      description: "",
      icon: "✦",
      category: "milestone",
      rarity: "common",
      awarded_at: "2026-11-29T00:00:00.000Z",
    }));
    const markup = renderToStaticMarkup(createElement(ProfileBadgeList, { badges }));

    expect(markup.match(/class="profile-badge-chip/g)).toHaveLength(6);
    expect(markup).toContain('class="profile-badge-more"');
    expect(markup).toContain('aria-label="Show all 9 badges"');
    expect(markup).toContain('aria-expanded="false"');
    expect(markup).toContain(">+3</button>");
  });

  it("keeps the profile overflow count compact and the catalogue earned status in a real grid", () => {
    const profileCss = readFileSync(new URL("../src/app/badge-restored.css", import.meta.url), "utf8");
    const studioCss = readFileSync(new URL("../src/app/studio/studio-video-screens.css", import.meta.url), "utf8");
    expect(profileCss).toContain("font-size:.58rem");
    expect(profileCss).toContain("display:inline-flex");
    expect(profileCss).not.toContain("font:inherit;\\n  line-height:1;\\n  cursor:pointer;");
    expect(studioCss).toContain(".studio-future-badge:not(.studio-image-host-badge) {\\n  display:grid;");
    expect(studioCss).toContain("display:inline-flex;\\n  align-items:center;\\n  justify-content:center;");
    expect(studioCss).toContain("font-size:.62rem;");
  });

});
