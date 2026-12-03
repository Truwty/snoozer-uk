import { describe, expect, it } from "vitest";
import {
  googleAnalyticsConsentStorageKey,
  googleTagManagerContainerId,
  hasGoogleAnalyticsPrivacySignal,
  resolveGoogleAnalyticsConsent,
} from "../src/lib/google-tag-consent";

describe("Google Tag Manager consent", () => {
  it("uses the Snoozer GTM container", () => {
    expect(googleTagManagerContainerId).toBe("GTM-TXJN3PVD");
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
