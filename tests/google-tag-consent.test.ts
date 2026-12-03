import { describe, expect, it } from "vitest";
import {
  googleAnalyticsConsentStorageKey,
  googleTagManagerContainerId,
  hasGoogleAnalyticsPrivacySignal,
  isGoogleTagManagerHost,
  resolveGoogleAnalyticsConsent,
} from "../src/lib/google-tag-consent";

describe("Google Tag Manager consent", () => {
  it("uses the Snoozer GTM container", () => {
    expect(googleTagManagerContainerId).toBe("GTM-TXJN3PVD");
  });

  it("only runs on Snoozer's own website, not creator custom domains or staging hosts", () => {
    expect(isGoogleTagManagerHost("snoozer.uk")).toBe(true);
    expect(isGoogleTagManagerHost("SNOOZER.UK")).toBe(true);
    expect(isGoogleTagManagerHost("creator.example")).toBe(false);
    expect(isGoogleTagManagerHost("snoozer-uk-staging.onrender.com")).toBe(false);
  });

  it("keeps optional analytics off until a choice has been stored", () => {
    expect(googleAnalyticsConsentStorageKey).toBe("snoozer-google-analytics-consent-v1");
    expect(resolveGoogleAnalyticsConsent(null, false)).toBeNull();
    expect(resolveGoogleAnalyticsConsent("unknown", false)).toBeNull();
  });

  it("restores explicit accept and reject choices", () => {
    expect(resolveGoogleAnalyticsConsent("granted", false)).toBe("granted");
    expect(resolveGoogleAnalyticsConsent("denied", false)).toBe("denied");
  });

  it("lets Do Not Track and Global Privacy Control override a stored grant", () => {
    expect(resolveGoogleAnalyticsConsent("granted", true)).toBe("denied");
    expect(hasGoogleAnalyticsPrivacySignal({ doNotTrack: "1" })).toBe(true);
    expect(hasGoogleAnalyticsPrivacySignal({ doNotTrack: "yes" })).toBe(true);
    expect(hasGoogleAnalyticsPrivacySignal({ globalPrivacyControl: true })).toBe(true);
    expect(hasGoogleAnalyticsPrivacySignal({ doNotTrack: "0", globalPrivacyControl: false })).toBe(false);
  });
});
