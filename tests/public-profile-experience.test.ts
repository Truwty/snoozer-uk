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

  it("keeps publication, canonical redirects and live presence in the existing route without exposing the retired Owner badge flag", async () => {
    const source = await read("src/app/[username]/page.tsx");
    expect(source).toContain("readPublished(name)");
    expect(source).toContain("permanentRedirect(`/${profile.username}`)");
    expect(source).toContain("profileBackgroundImage(profile)");
    expect(source).not.toContain('"is_owner_profile"');
    expect(source).not.toContain("profile-owner-badge");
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

  it("streams recommendations without delaying the profile and uses reduced-motion-aware route transitions", async () => {
    const [page, layout, css] = await Promise.all([
      read("src/app/[username]/page.tsx"),
      read("src/app/layout.tsx"),
      read("src/app/styles.css"),
    ]);
    expect(page).toContain('import { Suspense } from "react";');
    expect(page).toContain("<Suspense fallback={null}><RelatedCreators username={profile.username}/></Suspense>");
    expect(layout).toContain('<ViewTransition default="none" enter="snoozer-page-enter" exit="snoozer-page-exit">');
    expect(layout).not.toContain("sessionClient");
    expect(layout).not.toContain('export const dynamic = "force-dynamic"');
    expect(layout).toContain("getCachedActiveSeasonalThemeConfig");
    expect(layout).not.toContain('anonymousClient().rpc("get_active_seasonal_theme")');
    expect(css).toContain("::view-transition-new(.snoozer-page-enter)");
    expect(css).toContain("prefers-reduced-motion: reduce");
    expect(css).toContain("snoozer-tab-enter");
  });

  it("keeps the desktop creator identity readable and prevents full-page tilt clipping", async () => {
    const desktop = await read("src/app/public-profile-desktop.css");
    expect(desktop).toContain("flex-direction: column;");
    expect(desktop).toContain("text-wrap: balance;");
    expect(desktop).toContain('.public-page-refresh .profile-card--bio-experience[data-effect-interaction="tilt"]:hover');
    expect(desktop).toContain("transform: none !important;");
  });

  it("provides descriptive alt text for public profile and music artwork images", async () => {
    const renderer = await read("src/components/profile-card.tsx");
    const discovery = await read("src/components/discovery-profile-card.tsx");
    const leaderboard = await read("src/app/leaderboard/page.tsx");
    expect(renderer).toContain('alt={"Profile picture of " + profile.display_name');
    expect(renderer).toContain('alt={"Cover artwork for " + track.title + " by " + track.artist}');
    expect(renderer).toContain('alt={providerLabel + " icon for " + label}');
    expect(discovery).toContain('alt={"Profile picture of " + profile.display_name');
    expect(leaderboard).toContain('alt={"Profile picture of " + entry.display_name');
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

  it("retains entry-gate, music and widget behaviour without legacy badges", async () => {
    const [renderer, widgets, consent] = await Promise.all([
      read("src/components/profile-card.tsx"),
      read("src/components/interactive-profile-widgets.tsx"),
      read("src/components/profile-analytics-consent.tsx"),
    ]);
    expect(renderer).toContain('className="profile-entry-shell"');
    expect(renderer).toContain("open={entered ? true : undefined}");
    expect(renderer).toContain("event.preventDefault();");
    expect(renderer).toContain('details.addEventListener("toggle", syncEntryFromNativeDisclosure);');
    expect(renderer).toContain("syncEntryFromNativeDisclosure();");
    expect(renderer).toContain("function enterProfile(event: MouseEvent<HTMLElement>)");
    expect(renderer).toContain("ProfileAudioPlayer");
    expect(renderer).not.toContain("ProfileBadgeList");
    expect(renderer).not.toContain("profile-owner-badge");
    expect(renderer).toContain("InteractiveProfileWidgets");
    expect(widgets).toContain("<GuestbookWidget");
    expect(widgets).toContain("<PollWidget");
    expect(consent).toContain("saveCountryAnalyticsConsent");
    expect(consent).toContain("hasPrivacySignal");
  });

  it("uses a spaced floating desktop canvas and keeps user backgrounds visible between cards", async () => {
    const [desktop, refresh, page, renderer] = await Promise.all([
      read("src/app/public-profile-desktop.css"),
      read("src/app/public-profile-refresh.css"),
      read("src/app/[username]/page.tsx"),
      read("src/components/profile-card.tsx"),
    ]);
    expect(desktop).toContain("grid-template-columns: repeat(12, minmax(0, 1fr));");
    expect(desktop).toContain(".profile-card--bio-experience .profile-layout {\n    display: grid;");
    expect(desktop).toContain("grid-column: 5 / span 4;");
    expect(desktop).toContain("@media (min-width: 960px) and (max-width: 1279px)");
    expect(refresh).toContain(".profile-decoration {\n  background: none;");

    expect(desktop).toContain("grid-row: 2;");
    expect(desktop).toContain("gap: clamp(40px, 4vw, 66px) clamp(24px, 2.5vw, 42px);");
    expect(desktop).toContain("background: transparent;");
    expect(desktop).toContain('data-widget-width="third"');
    expect(desktop).not.toContain('data-profile-username="trusnooze"');
    expect(refresh).toContain(".profile-page-background--image::before");
    expect(refresh).toContain('.public-page-refresh[data-background-video="true"]');
    expect(page).toContain('data-background-video={profileBackgroundVideoId(profile) ? "true" : undefined}');
    expect(renderer).toContain('data-widget-preset={profile.widgets.layout.preset}');
    expect(renderer).toContain('data-widget-spacing={profile.widgets.layout.spacing}');
    expect(renderer).toContain('className="profile-identity">{identity}{musicPlayer}</header>');
    expect(renderer).toContain('className="profile-page-background profile-page-background--image"');
  });



  it("places the complete public profile inside a fixed desktop viewport without page scrolling", async () => {
    const [desktop, renderer] = await Promise.all([
      read("src/app/public-profile-desktop.css"),
      read("src/components/profile-card.tsx"),
    ]);
    expect(desktop).toContain("body:has(.public-page-refresh)");
    expect(desktop).toContain("body:has(.public-page-refresh) .seasonal-world-banner");
    expect(desktop).toContain("profile-layout-block > .profile-social-links,");
    expect(desktop).toContain("block-size: 100svh;");
    expect(desktop).toContain("overflow: hidden;");
    expect(desktop).toContain("grid-template-columns: repeat(4, minmax(0, 1fr));");
    expect(desktop).toContain('data-layout-mode="sketch"');
    expect(desktop).toContain('data-layout-position="0"');
    expect(desktop).toContain('data-layout-position="1"');
    expect(desktop).toContain('data-layout-position="2"');
    expect(desktop).toContain('data-layout-position="3"');
    expect(desktop).toContain('data-layout-position="4"');
    expect(desktop).toContain('data-layout-position="5"');
    expect(desktop).toContain('data-layout-mode="dense"');
    expect(desktop).toContain('.profile-layout > .profile-social-links');
    expect(desktop).toContain('grid-column: 1 / -1;');
    expect(desktop).toContain('.profile-layout.profile-sections .profile-layout-block[data-layout-type="links"] {\n    grid-column: 1 / -1 !important;');
    expect(renderer).toContain("const profileCanvasHasLinks = visibleLayoutIndices.some((index) => layout.items[index]?.type === \"links\");");
    expect(renderer).toContain("(profileCanvasHasLinks ? 3 : 0)");
    expect(renderer).toContain('visibleLayoutIndices.length <= 6 && !profileCanvasHasLinks ? "sketch" : "dense"');
    expect(desktop).toContain(".public-related-stage {\n    display: none !important;");
    expect(renderer).toContain("const profileCanvasRows = Math.max(3, Math.ceil((visibleLayoutIndices.length + 2 + (profileCanvasHasLinks ? 3 : 0)) / 4));");
    expect(renderer).toContain('data-layout-mode={profileCanvasMode}');
    expect(renderer).toContain('data-layout-item-count={visibleLayoutIndices.length}');
    expect(renderer).toContain('"--profile-layout-rows": String(profileCanvasRows)');
  });

});
