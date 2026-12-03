export const googleTagManagerContainerId = "GTM-TXJN3PVD";
export const googleAnalyticsConsentStorageKey = "snoozer-google-analytics-consent-v1";
export const googleAnalyticsConsentChangeEvent = "snoozer-google-analytics-consent-change";

export type OptionalAnalyticsConsent = "granted" | "denied";

/** Keep Snoozer-owned tracking off users' separately branded custom domains. */
export function isGoogleTagManagerHost(hostname: string): boolean {
  return hostname.toLowerCase().replace(/\.$/, "") === "snoozer.uk";
}

/**
 * Resolve a stored optional-analytics choice. Browser privacy signals always
 * win over a stored grant so a device-level opt-out cannot be overridden.
 */
export function resolveGoogleAnalyticsConsent(
  storedChoice: string | null,
  privacySignal: boolean,
): OptionalAnalyticsConsent | null {
  if (privacySignal) return "denied";
  if (storedChoice === "granted" || storedChoice === "denied") return storedChoice;
  return null;
}

export function hasGoogleAnalyticsPrivacySignal(navigatorLike: {
  doNotTrack?: string | null;
  globalPrivacyControl?: boolean;
}): boolean {
  return navigatorLike.doNotTrack === "1"
    || navigatorLike.doNotTrack?.toLowerCase() === "yes"
    || navigatorLike.globalPrivacyControl === true;
}
