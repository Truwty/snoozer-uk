import { describe, expect, it } from "vitest";
import {
  filterStudioNavigation,
  matchStudioNavigation,
  studioNavigationGroups,
  type StudioNavigationItem,
  studioUtilityRoutes,
  withStudioProfile,
} from "../src/lib/studio-navigation";

const allItems = studioNavigationGroups.reduce<StudioNavigationItem[]>((items, group) => {
  items.push(...group.items);
  return items;
}, []);

describe("Studio 2.0 navigation", () => {
  it("organises the workspace into the five approved creator areas", () => {
    expect(studioNavigationGroups.map((group) => group.label)).toEqual([
      "Dashboard", "Build", "Grow", "Manage", "Account",
    ]);
    expect(studioNavigationGroups.every((group) => group.id && group.icon)).toBe(true);
  });

  it("keeps every ordinary creator destination in one visible navigation group", () => {
    expect(allItems.map((item) => item.href)).toEqual([
      "/studio",
      "/studio/builder",
      "/studio/pages",
      "/studio/customize",
      "/studio/cosmetics",
      "/studio/links",
      "/studio/widgets",
      "/studio/templates",
      "/studio/analytics",
      "/studio/newsletters",
      "/studio/badges",
      "/studio/shop",
      "/studio/discovery",
      "/studio/growth",
      "/studio/image-host",
      "/studio/history",
      "/studio/discord",
      "/studio/spotify",
      "/studio/settings",
      "/studio/widgets/guestbook",
      "/studio/plan",
      "/studio/account",
    ]);
    expect(new Set(allItems.map((item) => item.href)).size).toBe(allItems.length);
  });

  it("keeps contextual, conditional, redirect and staff-only routes out of primary navigation", () => {
    expect(studioUtilityRoutes.map((route) => route.path)).toEqual([
      "/studio/history/[revision]",
      "/studio/templates/preview",
      "/studio/plan/gifts",
      "/studio/billing-diagnostics",
      "/studio/gallery",
      "/studio/gallery/folders",
    ]);
    expect(studioUtilityRoutes.find((route) => route.path === "/studio/billing-diagnostics"))
      .toMatchObject({ visibility: "restricted", parentHref: "/studio/plan" });
    expect(studioUtilityRoutes.find((route) => route.path === "/studio/plan/gifts"))
      .toMatchObject({ visibility: "conditional", parentHref: "/studio/plan" });
    expect(studioUtilityRoutes.filter((route) => route.visibility === "redirect")).toHaveLength(2);
    expect(allItems.some((item) => item.href === "/studio/billing-diagnostics")).toBe(false);
  });

  it("resolves nested route families to their visible parent item", () => {
    expect(matchStudioNavigation("/studio")?.item.label).toBe("Overview");
    expect(matchStudioNavigation("/studio/customize")?.item.label).toBe("Appearance");
    expect(matchStudioNavigation("/studio/history/42")?.item.label).toBe("Publish History");
    expect(matchStudioNavigation("/studio/badges")?.item.label).toBe("Achievements");
    expect(matchStudioNavigation("/studio/shop")?.item.label).toBe("Cosmetic Shop");
    expect(matchStudioNavigation("/studio/templates/preview")?.item.label).toBe("Templates");
    expect(matchStudioNavigation("/studio/plan/gifts")?.item.label).toBe("Plan & Usage");
    expect(matchStudioNavigation("/studio/widgets/guestbook")?.item.label).toBe("Guestbook Moderation");
    expect(matchStudioNavigation("/studio/billing-diagnostics")).toBeNull();
    expect(matchStudioNavigation("/studioish")).toBeNull();
  });

  it("preserves the selected profile across routes, nested query parameters and hash links", () => {
    const profile = "7c13c3b0-47f4-4b87-9e67-3c7dd8c9d7fa";
    expect(withStudioProfile("/studio/links", profile)).toBe("/studio/links?profile=" + profile);
    expect(withStudioProfile("/studio/account?tab=security#account-mfa", profile))
      .toBe("/studio/account?tab=security&profile=" + profile + "#account-mfa");
    expect(withStudioProfile("/studio/account?profile=old#account-email", profile))
      .toBe("/studio/account?profile=" + profile + "#account-email");
    expect(withStudioProfile("/help", profile)).toBe("/help");
    expect(withStudioProfile("/studio", null)).toBe("/studio");
  });

  it("searches group names, labels, descriptions and feature keywords", () => {
    expect(filterStudioNavigation("appearance").flatMap((group) => group.items).map((item) => item.href))
      .toContain("/studio/customize");
    expect(filterStudioNavigation("email security").flatMap((group) => group.items).map((item) => item.href))
      .toContain("/studio/account");
    expect(filterStudioNavigation("gallery").flatMap((group) => group.items).map((item) => item.href))
      .toContain("/studio/image-host");
    expect(filterStudioNavigation("gift").flatMap((group) => group.items).map((item) => item.href))
      .toContain("/studio/plan");
    expect(filterStudioNavigation("achievement badge").flatMap((group) => group.items).map((item) => item.href))
      .toContain("/studio/badges");
    expect(filterStudioNavigation("cosmetic collectible").flatMap((group) => group.items).map((item) => item.href))
      .toContain("/studio/shop");
    expect(filterStudioNavigation("spotify embeds").flatMap((group) => group.items).map((item) => item.href))
      .toContain("/studio/spotify");
    expect(filterStudioNavigation("guestbook moderation").flatMap((group) => group.items).map((item) => item.href))
      .toContain("/studio/widgets/guestbook");
    expect(filterStudioNavigation("not-a-real-feature")).toEqual([]);
  });
});
