import { existsSync, readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

const read = (path: string) => readFileSync(new URL("../" + path, import.meta.url), "utf8");

describe("legacy badge system retirement", () => {
  it("does not render official, custom or Owner badges on public profiles", () => {
    const renderer = read("src/components/profile-card.tsx");
    expect(renderer).not.toContain("ProfileBadgeList");
    expect(renderer).not.toContain("profile-owner-badge");
    expect(read("src/lib/profile.ts")).not.toContain("badges: z.array");
  });

  it("repurposes the Studio badge route for the new achievement collection", () => {
    const navigation = read("src/lib/studio-navigation.ts");
    const page = read("src/app/studio/badges/page.tsx");
    expect(navigation).toContain('label: "Achievements"');
    expect(navigation).toContain('href: "/studio/badges"');
    expect(page).toContain('title: "Achievements"');
    expect(page).toContain("achievementCollection");
    expect(page).not.toContain("Custom badges");
    expect(read("src/components/owner-navigation.tsx")).not.toContain('href: "/owner/badges"');
  });

  it("keeps the retired Owner badge manager redirected to the Owner dashboard", () => {
    expect(read("src/app/owner/badges/page.tsx")).toContain('redirect("/owner/achievements")');
  });

  it("removes user-created badge editing and artwork delivery code", () => {
    expect(existsSync(new URL("../src/app/studio/badges/actions.ts", import.meta.url))).toBe(false);
    expect(existsSync(new URL("../src/components/studio-custom-badges.tsx", import.meta.url))).toBe(false);
    expect(existsSync(new URL("../src/components/studio-custom-badge-preview.tsx", import.meta.url))).toBe(false);
    expect(existsSync(new URL("../src/components/studio-badge-order.tsx", import.meta.url))).toBe(false);
    expect(existsSync(new URL("../src/components/profile-badge-list.tsx", import.meta.url))).toBe(false);
    expect(existsSync(new URL("../src/components/badge-artwork.tsx", import.meta.url))).toBe(false);
    expect(existsSync(new URL("../public/badges/snoozer-badges.svg", import.meta.url))).toBe(false);
    expect(existsSync(new URL("../src/app/badge-restored.css", import.meta.url))).toBe(false);
    expect(existsSync(new URL("../src/app/profile-extras.css", import.meta.url))).toBe(true);
    expect(existsSync(new URL("../src/app/media/badges/[id]/route.ts", import.meta.url))).toBe(false);
  });

  it("removes custom badge entitlements from the application contract", () => {
    expect(read("src/lib/entitlements.ts")).not.toContain("customBadges");
    expect(read("src/app/api/v1/account/data-archive/route.ts")).not.toContain("custom_profile_badges");
  });
});
