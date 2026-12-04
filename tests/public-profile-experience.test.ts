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
    expect(css).toContain("::view-transition-new(.snoozer-page-enter)");
    expect(css).toContain("prefers-reduced-motion: reduce");
    expect(css).toContain("snoozer-tab-enter");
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

  it("keeps the desktop identity rail readable and prevents decorative tilt from skewing the page", async () => {
    const [desktop, refresh] = await Promise.all([
      read("src/app/public-profile-desktop.css"),
      read("src/app/public-profile-refresh.css"),
    ]);
    expect(desktop).toContain("grid-template-columns: minmax(0, 1fr);");
    expect(desktop).toContain(".profile-identity > *");
    expect(desktop).toContain(".profile-name-heading");
    expect(refresh).toContain('.profile-card[data-effect-interaction="tilt"]:hover');
    expect(refresh).toContain("transform: none;");
  });

  it("starts public profile projections together and avoids eager full-media downloads", async () => {
    const [page, renderer, layout] = await Promise.all([
      read("src/app/[username]/page.tsx"),
      read("src/components/profile-card.tsx"),
      read("src/app/layout.tsx"),
    ]);
    expect(page).toContain("const [profile, achievements, cosmetics, presenceResult] = await Promise.all([");
    expect(page).toContain("readPublicAchievements(canonicalName)");
    expect(page).toContain("readPublicProfileCosmetics(canonicalName)");
    expect(page).toContain("resolveOptionalWithin(readPublicAchievements(canonicalName), [])");
    expect(page).toContain("timeoutMs = 1_500");
    expect(renderer).toContain('preload="metadata"');
    expect(layout).toContain("unstable_cache");
    expect(layout).toContain('["snoozer-active-seasonal-theme-v1"], { revalidate: 30 }');
  });


  it("streams a useful profile loading state and bounds the shared seasonal lookup", async () => {
    const [loading, layout, css] = await Promise.all([
      read("src/app/[username]/loading.tsx"),
      read("src/app/layout.tsx"),
      read("src/app/public-profile-refresh.css"),
    ]);
    expect(loading).toContain('aria-busy="true"');
    expect(loading).toContain("Loading profile…");
    expect(loading).toContain("profile-loading-card");
    expect(layout).toContain("Promise.race([");
    expect(layout).toContain('error: "Seasonal theme lookup timed out."');
    expect(css).toContain(".profile-loading-card");
    expect(css).toContain("@keyframes profile-loading-shimmer");
  });


  it("caches repeated profile-address checks while preserving real 404 responses", async () => {
    const proxy = await read("src/proxy.ts");
    expect(proxy).toContain("async function maintenanceEnabled()");
    expect(proxy).toContain("Date.now() + (error ? 1_000 : 5_000)");
    expect(proxy).toContain("publicAddressCache");
    expect(proxy).toContain("result.data !== null");
    expect(proxy).toContain("resolvePublicAddress(slug!)");
    expect(proxy).toContain("status: 404");
  });

});