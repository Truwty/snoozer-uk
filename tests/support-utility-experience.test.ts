import { readFile } from "node:fs/promises";
import { describe, expect, it } from "vitest";

const read = (path: string) => readFile(new URL("../" + path, import.meta.url), "utf8");

describe("Snoozer Phase 8 support and account utility experience", () => {
  it("provides the shared public header and footer around utility-page content", async () => {
    const frame = await read("src/components/utility-page-frame.tsx");
    expect(frame).toContain("<SiteHeader />");
    expect(frame).toContain("<SiteFooter />");
    expect(frame).toContain("utility-page-frame-content");
    expect(frame).toContain("children: ReactNode");
    const layout = await read("src/app/layout.tsx");
    expect(layout).toContain('import "./utility-pages.css"');
  });

  it("wraps account data and notifications without removing authenticated-session guards", async () => {
    const [data, notices] = await Promise.all([
      read("src/app/account/data/page.tsx"),
      read("src/app/account/notifications/page.tsx"),
    ]);
    expect(data).toContain("<UtilityPageFrame>");
    expect(data).toContain('if(!auth.user?.email_confirmed_at) redirect("/sign-in")');
    expect(data).toContain('client.rpc("my_privacy_requests")');
    expect(data).toContain("action={requestDataAction}");
    for (const endpoint of [
      "/api/v1/account/data-snapshot",
      "/api/v1/account/data-archive",
      "/api/v1/account/media-export",
      "/api/v1/account/billing-export",
    ]) expect(data).toContain('href="' + endpoint + '"');
    expect(notices).toContain("<UtilityPageFrame>");
    expect(notices.replace(/\s+/g, "")).toContain("if(!auth.user?.email_confirmed_at)redirect(\"/sign-in\")");
    expect(notices).toContain('client.rpc("my_account_notifications")');
    expect(notices).toContain("action={readNotification}");
  });

  it("retains regular and independent appeal actions and the external email-verification safeguards", async () => {
    const [appeal, external, actions, externalActions] = await Promise.all([
      read("src/app/appeal/page.tsx"),
      read("src/app/appeal/external/page.tsx"),
      read("src/app/appeal/actions.ts"),
      read("src/app/appeal/external/actions.ts"),
    ]);
    expect(appeal).toContain("<UtilityPageFrame>");
    expect(appeal).toContain("action={submitAppeal}");
    expect(actions).toContain("submit_moderation_appeal");
    expect(external).toContain("<UtilityPageFrame>");
    expect(external).toContain("transactionalMailReady()");
    expect(external).toContain("action={requestExternalAppeal}");
    expect(external).toContain("action={submitExternalAppeal}");
    expect(externalActions).toContain('randomBytes(32).toString("hex")');
    expect(externalActions.replace(/\s+/g, "")).toContain("p_hash:hash(token)");
    expect(externalActions).toContain("within 15 minutes");
    expect(externalActions).toContain("service_cancel_external_appeal");
    expect(externalActions).toContain("service_submit_external_appeal");
  });

  it("retains report validation, Guestbook reporting and verified-account submission", async () => {
    const [report, actions] = await Promise.all([
      read("src/app/report/[username]/page.tsx"),
      read("src/app/report/[username]/actions.ts"),
    ]);
    expect(report).toContain("<UtilityPageFrame>");
    expect(report).toContain("usernameSchema.safeParse(name)");
    expect(report).toContain("entryResult?.success");
    expect(report).toContain("Three reports per 24 hours maximum");
    expect(report).toContain("action={submitReport}");
    expect(actions).toContain('z.enum(["spam","phishing","impersonation","harassment","malware","copyright","other"])');
    expect(actions).toContain("submit_guestbook_entry_report");
    expect(actions).toContain("submit_profile_report");
    expect(actions).toContain("email_confirmed_at");
  });

  it("wraps the gift and maintenance screens without changing their primary actions", async () => {
    const [gift, maintenance] = await Promise.all([
      read("src/app/gift/page.tsx"),
      read("src/app/maintenance/page.tsx"),
    ]);
    expect(gift).toContain("<UtilityPageFrame>");
    expect(gift).toContain("<GiftClaimForm/>");
    expect(gift).toContain("A one-time Premium gift link");
    expect(maintenance).toContain("<UtilityPageFrame>");
    expect(maintenance).toContain('href="/sign-in"');
    expect(maintenance).toContain('href="/appeal"');
    expect(maintenance).toContain("Your account and Premium subscription remain intact.");
  });

  it("uses the same responsive public header in Help Centre and removes conflicting legacy nav rules", async () => {
    const shell = await read("src/components/help/help-shell.tsx");
    const css = await read("src/app/help-centre.css");
    expect(shell).toContain('className="hc-page shell"');
    expect(shell).toContain("<SiteHeader />");
    expect(shell).toContain('<footer className="hc-footer">');
    expect(shell).toContain('aria-label="Help centre footer links"');
    expect(shell).not.toContain("<SiteFooter");
    expect(css).toContain(".hc-page.shell");
    expect(css).not.toContain(".snoozer-topbar {");
    expect(css).not.toContain(".snoozer-header-links {");
  });

  it("styles utility forms, notices and footers for phone widths and reduced motion", async () => {
    const css = await read("src/app/utility-pages.css");
    expect(css).toContain(".utility-page-frame");
    expect(css).toContain(".utility-main");
    expect(css).toContain(".utility-main-wide");
    expect(css).toContain(".utility-main-compact");
    expect(css).toContain(".utility-main [role=alert]");
    expect(css).toContain(".utility-main [role=status]");
    expect(css).toContain("@media (max-width: 720px)");
    expect(css).toContain("@media (max-width: 520px)");
    expect(css).toContain("prefers-reduced-motion: reduce");
    expect(css).not.toContain("body { overflow-x: hidden");
  });

  it("keeps utility routes server-rendered and their existing server actions separate", async () => {
    const frame = await read("src/components/utility-page-frame.tsx");
    expect(frame).not.toContain('"use client"');
    const actionFiles = [
      "src/app/account/privacy-actions.ts",
      "src/app/appeal/actions.ts",
      "src/app/appeal/external/actions.ts",
      "src/app/report/[username]/actions.ts",
    ];
    const actions = await Promise.all(actionFiles.map(read));
    expect(actions.every((source) => source.startsWith('"use server"'))).toBe(true);
  });
});
