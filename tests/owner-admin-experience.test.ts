import { readFile } from "node:fs/promises";
import { describe, expect, it } from "vitest";

const read = (path: string) => readFile(new URL("../" + path, import.meta.url), "utf8");

describe("Snoozer Phase 6 Owner administration experience", () => {
  it("keeps the server-side Owner access gate on the shared route layout", async () => {
    const layout = await read("src/app/owner/layout.tsx");
    expect(layout).toContain("await requireOwner()");
    expect(layout).toContain("<OwnerNavigation/>");
    expect(layout).toContain("owner-admin-main");
  });

  it("keeps every Owner page destination in the navigation, including badges", async () => {
    const navigation = await read("src/components/owner-navigation.tsx");
    for (const route of [
      "/owner", "/owner/users", "/owner/profiles", "/owner/moderation",
      "/owner/community-templates", "/owner/badges", "/owner/discovery",
      "/owner/premium", "/owner/gifts", "/owner/analytics", "/owner/privacy",
      "/owner/audit", "/owner/system", "/owner/settings", "/owner/security",
    ]) expect(navigation).toContain('href: "' + route + '"');
    expect(navigation).toContain('aria-current={active ? "page" : undefined}');
    expect(navigation).toContain('pathname.startsWith(href + "/")');
  });

  it("preserves the server-side Owner registry gate and role rejection", async () => {
    const auth = await read("src/lib/owner/auth.ts");
    const ownerHome = await read("src/app/owner/page.tsx");
    expect(auth).toContain('rpc("is_platform_owner")');
    expect(auth).toContain("if (error || data !== true) notFound()");
    expect(ownerHome).toContain('rpc("is_platform_owner")');
    expect(ownerHome).toContain("if (role.error || role.data !== true) notFound()");
  });

  it("preserves Owner MFA assurance and sensitive account controls", async () => {
    const user = await read("src/app/owner/users/[id]/page.tsx");
    expect(user).toContain("requireOwner()");
    expect(user).toContain("getAuthenticatorAssuranceLevel()");
    expect(user).toContain("restrictAccount");
    expect(user).toContain("revokeAccountSessions");
    expect(user).toContain("changeProviderBan");
  });

  it("preserves privacy fulfilment preflight and explicit erasure controls", async () => {
    const privacy = await read("src/app/owner/privacy/page.tsx");
    expect(privacy).toContain("executeSafePrivacyErasure");
    expect(privacy).toContain("SNOOZER_ENABLE_SAFE_PRIVACY_ERASURE");
    expect(privacy).toContain("owner_privacy_preflight");
    expect(privacy).toContain("owner_privacy_dependency_inventory");
    expect(privacy).toContain("recordPrivacyEvidence");
  });

  it("preserves moderation decisions and enforcement operations", async () => {
    const moderation = await read("src/app/owner/moderation/page.tsx");
    for (const action of [
      "reviewModerationAppeal", "takeDownModeratedGalleryImage", "triageReport",
      "changeCaseStatus", "blockModeratedProfile", "unblockModeratedProfile",
    ]) expect(moderation).toContain(action);
  });

  it("preserves platform settings, system operations, gifts, discovery and audit sources", async () => {
    const system = await read("src/app/owner/system/page.tsx");
    const settings = await read("src/app/owner/settings/page.tsx");
    const discovery = await read("src/app/owner/discovery/page.tsx");
    const gifts = await read("src/app/owner/gifts/page.tsx");
    const audit = await read("src/app/owner/audit/page.tsx");
    expect(system).toContain("runOwnerNoticeDelivery");
    expect(system).toContain("updateStatusBugReport");
    expect(settings).toContain("changeMaintenanceSetting");
    expect(settings).toContain("changeRegistration");
    expect(settings).toContain("changeEffectsSetting");
    expect(discovery).toContain("saveDiscoveryCollection");
    expect(discovery).toContain("deleteDiscoveryCollection");
    expect(gifts).toContain("revokeOwnerGiftLink");
    expect(audit).toContain("owner_audit_page");
  });

  it("loads Owner CSS after the pre-existing Owner discovery styles", async () => {
    const layout = await read("src/app/owner/layout.tsx");
    expect(layout.indexOf('import "./owner-refresh.css"')).toBeGreaterThan(layout.indexOf('import "./owner-discovery.css"'));
  });

  it("styles shared admin surfaces responsively and supports reduced motion", async () => {
    const css = await read("src/app/owner/owner-refresh.css");
    expect(css).toContain(".owner-sidebar");
    expect(css).toContain(".owner-nav-link.is-active");
    expect(css).toContain(".owner-metrics");
    expect(css).toContain(".owner-profiles-list");
    expect(css).toContain(".owner-discovery-form");
    expect(css).toContain(".owner-gift-row");
    expect(css).toContain(".owner-table-scroll");
    expect(css).toContain("prefers-reduced-motion: reduce");
    expect(css).toContain("@media (max-width: 920px)");
    expect(css).toContain("@media (max-width: 560px)");
    expect(css).not.toContain(".owner-admin-main { overflow: hidden");
  });
});
