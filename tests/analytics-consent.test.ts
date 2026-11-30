import { describe, expect, it } from "vitest";
import { countryAnalyticsConsentKey, readCountryAnalyticsConsent, saveCountryAnalyticsConsent } from "../src/lib/analytics-consent";

function store() {
  const data = new Map<string, string>();
  return {
    getItem: (key: string) => data.get(key) ?? null,
    setItem: (key: string, value: string) => { data.set(key, value); },
  };
}

describe("separate country analytics preference", () => {
  it("is off until a visitor explicitly enables approximate country reporting", () => {
    const storage = store();
    expect(readCountryAnalyticsConsent(storage)).toBeNull();
    saveCountryAnalyticsConsent(storage, true);
    expect(readCountryAnalyticsConsent(storage)).toBe(true);
    expect(storage.getItem(countryAnalyticsConsentKey)).toBe("yes");
  });

  it("can be withdrawn without changing automatic profile views and clicks", () => {
    const storage = store();
    saveCountryAnalyticsConsent(storage, true);
    saveCountryAnalyticsConsent(storage, false);
    expect(readCountryAnalyticsConsent(storage)).toBe(false);
    expect(storage.getItem(countryAnalyticsConsentKey)).toBe("no");
  });

  it("fails closed when browser storage cannot save the country choice", () => {
    const storage = store();
    storage.setItem = () => { throw new Error("Blocked"); };
    expect(() => saveCountryAnalyticsConsent(storage, true)).toThrow("Blocked");
    expect(readCountryAnalyticsConsent(store())).toBeNull();
  });
});
