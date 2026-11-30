import { readFile } from "node:fs/promises";
import { describe, expect, it } from "vitest";

const read = (path: string) => readFile(new URL("../" + path, import.meta.url), "utf8");

describe("Snoozer V2 published profile experience", () => {
  it("gives public profile stages and entry cards a definite responsive width", async () => {
    const css = await read("src/app/public-profile-refresh.css");
    expect(css).toContain(".public-page-refresh {");
    expect(css).toContain("--profile-stage-width: 36rem;");
    expect(css).toContain("width: min(36rem, 100%);");
    expect(css).toContain("grid-template-columns: minmax(0, 1fr);");
    expect(css).toContain(".public-profile-stage {");
    expect(css).toContain("width: 100%;\n  max-width: var(--profile-stage-width);");
    expect(css).toContain(".public-page-refresh .profile-entry-shell {\n  display: block;\n  width: 100%;");
    expect(css).toContain(".public-page-refresh .profile-entry-shell > .profile-card--bio-experience");
    expect(css).toContain("flex: 0 0 auto;");
  });

  it("keeps publication, canonical redirects, owner checks and live presence in the existing route", async () => {
    const source = await read("src/app/[username]/page.tsx");
    expect(source).toContain("readPublished(name)");
    expect(source).toContain("permanentRedirect(`/${profile.username}`)");
    expect(source).toContain("profileBackgroundImage(profile)");
    expect(source).toContain('"is_owner_profile"');
    expect(source).toContain("discordPresencePublic.safeParse");
    expect(source).toContain("ProfileAnalyticsConsent");
    expect(source).toContain("RelatedCreators username={profile.username}");
    expect(source).toContain("ProfileCard entryExperience profile={profile}");
    expect(source).toContain('href={new URL("/report/" + profile.username, siteUrl()).href}');
  });

  it("keeps profile appearance and visitor actions inside the same semantic page stage", async () => {
    const source = await read("src/app/[username]/page.tsx");
    expect(source).toContain('className="public-page public-page-refresh"');
    expect(source).toContain('className="public-profile-stage"');
    expect(source).toContain('aria-label={profile.display_name + " public profile"}');
    expect(source).toContain('className="public-related-stage"');
    expect(source).toContain("style={pageStyle}");
  });

  it("loads additive public-profile styles after the shared design foundation", async () => {
    const layout = await read("src/app/layout.tsx");
    expect(layout.indexOf('import "./public-profile-refresh.css"')).toBeGreaterThan(
      layout.indexOf('import "./public-refresh.css"'),
    );
    const css = await read("src/app/public-profile-refresh.css");
    for (const selector of [
      ".public-page-refresh",
      ".public-profile-stage",
      ".profile-card--bio-experience",
      ".profile-entry-overlay",
      ".profile-social-link",
      ".profile-links",
      ".profile-widgets",
      ".profile-audio-player",
      ".profile-volume-control",
      ".analytics-preference",
      ".public-report-link",
      ".public-related-stage",
      ".discovery-profile-card",
      "prefers-reduced-motion: reduce",
    ]) {
      expect(css).toContain(selector);
    }
    expect(css).toContain("min-width: 0");
    expect(css).toContain("overflow-wrap: anywhere");
    expect(css).not.toContain(".public-page-refresh { overflow: hidden");
    expect(css).not.toContain(".public-profile-stage { overflow: hidden");
  });

  it("provides narrow-phone layouts without removing profile content or controls", async () => {
    const css = await read("src/app/public-profile-refresh.css");
    expect(css).toContain("@media (max-width: 40rem)");
    expect(css).toContain("@media (max-width: 22rem)");
    expect(css).toContain(".profile-audio-main");
    expect(css).toContain(".analytics-preference");
    expect(css).toContain(".public-report-link");
    expect(css).toContain(".discovery-profile-grid");
  });

  it("retains entry-gate, music, badges and widget behaviour in the renderer", async () => {
    const [renderer, widgets, badges, consent] = await Promise.all([
      read("src/components/profile-card.tsx"),
      read("src/components/interactive-profile-widgets.tsx"),
      read("src/components/profile-badge-list.tsx"),
      read("src/components/profile-analytics-consent.tsx"),
    ]);
    expect(renderer).toContain('className="profile-entry-shell"');
    expect(renderer).toContain("open={entered ? true : undefined}");
    expect(renderer).toContain("event.preventDefault();");
    expect(renderer).toContain('details.addEventListener("toggle", syncEntryFromNativeDisclosure);');
    expect(renderer).toContain("syncEntryFromNativeDisclosure();");
    expect(renderer).toContain("function enterProfile(event: MouseEvent<HTMLElement>)");
    expect(renderer).toContain("ProfileAudioPlayer");
    expect(renderer).toContain("ProfileBadgeList");
    expect(renderer).toContain("InteractiveProfileWidgets");
    expect(widgets).toContain("<GuestbookWidget");
    expect(widgets).toContain("<PollWidget");
    expect(badges).toContain("MAX_VISIBLE_PROFILE_BADGES");
    expect(badges).toContain('role="dialog"');
    expect(consent).toContain("saveCountryAnalyticsConsent");
    expect(consent).toContain("hasPrivacySignal");
  });
});
