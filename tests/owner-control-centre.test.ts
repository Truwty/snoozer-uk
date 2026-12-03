import { readFile } from "node:fs/promises";
import { describe, expect, it } from "vitest";

const read = (path: string) => readFile(new URL("../" + path, import.meta.url), "utf8");

describe("Owner Control Centre 3.0", () => {
  it("keeps every Owner route behind the shared server-side Owner gate", async () => {
    const layout = await read("src/app/owner/layout.tsx");
    expect(layout).toContain("await requireOwner()");
    expect(layout).toContain("<OwnerNavigation/>");
  });

  it("adds Discord, Yapper and unified support destinations without removing existing pages", async () => {
    const navigation = await read("src/components/owner-navigation.tsx");
    for (const href of [
      "/owner", "/owner/users", "/owner/profiles", "/owner/moderation",
      "/owner/community-templates", "/owner/discovery", "/owner/achievements",
      "/owner/achievements/shop", "/owner/premium", "/owner/gifts",
      "/owner/analytics", "/owner/status", "/owner/announcements",
      "/owner/privacy", "/owner/audit", "/owner/system", "/owner/settings",
      "/owner/security", "/owner/discord", "/owner/yapper", "/owner/support", "/owner/notifications", "/owner/revenue", "/owner/security/registry", "/owner/identities",
    ]) expect(navigation).toContain(href);
    expect(navigation).toContain("Search Owner navigation");
    const palette = await read("src/components/owner-command-palette.tsx");
    expect(palette).toContain('href: "/owner/identities"');
    expect(palette).toContain('href: "/owner/search"');
    const layout = await read("src/app/owner/layout.tsx");
    expect(layout).toContain('action="/owner/search"');
    expect(navigation).toContain("aria-current");
  });

  it("builds the dashboard from existing Owner RPCs and real platform queue tables", async () => {
    const page = await read("src/app/owner/page.tsx");
    expect(page).toContain('client.rpc("owner_overview")');
    expect(page).toContain('client.rpc("owner_analytics_days"');
    expect(page).toContain('client.rpc("owner_audit_page"');
    expect(page).toContain('client.rpc("owner_control_centre_dashboard")');
    expect(page).toContain("Unavailable");
    expect(page).toContain("not a live provider connection guarantee");
  });

  it("keeps integration snapshots behind Owner auth and never renders credentials", async () => {
    const discord = await read("src/app/owner/discord/page.tsx");
    const yapper = await read("src/app/owner/yapper/page.tsx");
    for (const page of [discord, yapper]) {
      expect(page).toContain("await requireOwner()");
      expect(page).toContain(page.includes("discord") ? 'client.rpc("owner_discord_control_snapshot")' : 'client.rpc("owner_yapper_control_snapshot")');
      expect(page).not.toContain("YAPPER_BOT_TOKEN");
      expect(page).not.toContain("DISCORD_BOT_TOKEN");
    }
  });

  it("keeps the unified ticket inbox Owner-gated and routes actual replies through the audited worker outbox", async () => {
    const support = await read("src/app/owner/support/page.tsx");
    expect(support).toContain("await requireOwner()");
    expect(support).toContain("Discord");
    expect(support).toContain("Yapper");
    expect(support).toContain("dispatchSupportReply");
    expect(support).toContain('client.rpc("owner_community_dispatch_recent"');
    expect(support).toContain("Recent conversation");
    expect(support).toContain("Provider confirmed");
  });

  it("retains the existing shell while exposing the Owner 4.0 workspaces", async () => {
    const navigation = await read("src/components/owner-navigation.tsx");
    for (const href of ["/owner/infrastructure", "/owner/community", "/owner/features", "/owner/automations"]) expect(navigation).toContain(href);
    const palette = await read("src/components/owner-command-palette.tsx");
    for (const href of ["/owner/infrastructure", "/owner/community", "/owner/features", "/owner/automations"]) expect(palette).toContain(href);
    const layout = await read("src/app/owner/layout.tsx");
    expect(layout).toContain("SNOOZER 4.0");
  });

  it("loads the Owner 3.0 design layer after the existing Owner styles", async () => {
    const layout = await read("src/app/owner/layout.tsx");
    expect(layout).toContain('import "./owner-control-centre.css"');
    expect(layout.indexOf('import "./owner-control-centre.css"')).toBeGreaterThan(layout.indexOf('import "./owner-refresh.css"'));
  });
});
