"use client";

import { useEffect, useRef, useState } from "react";
import { browserAttribution } from "@/lib/analytics-context";
import { readCountryAnalyticsConsent, saveCountryAnalyticsConsent } from "@/lib/analytics-consent";

export function ProfileAnalyticsConsent({ username }: { username: string }) {
  const counted = useRef<string | null>(null);
  const [countryAllowed, setCountryAllowed] = useState(false);
  const [privacySignal, setPrivacySignal] = useState(false);
  const [ready, setReady] = useState(false);
  const [preferenceError, setPreferenceError] = useState("");

  useEffect(() => {
    const signal = navigator.doNotTrack === "1"
      || (navigator as Navigator & { globalPrivacyControl?: boolean }).globalPrivacyControl === true;
    setPrivacySignal(signal);
    try {
      const saved = readCountryAnalyticsConsent(localStorage) === true;
      if (signal && saved) saveCountryAnalyticsConsent(localStorage, false);
      setCountryAllowed(!signal && saved);
      setPreferenceError("");
    } catch {
      // Core aggregate analytics do not depend on browser storage.
      setCountryAllowed(false);
      setPreferenceError("Your browser could not save the country-reporting preference. Country reporting remains off.");
    } finally {
      setReady(true);
    }
  }, []);

  useEffect(() => {
    // Respect browser privacy signals. Normal analytics do not read or write
    // analytics cookies, local storage or persistent visitor identifiers.
    if (!ready || privacySignal) return;

    function eventId(): string | null {
      try {
        if (typeof crypto.randomUUID === "function") return crypto.randomUUID();
        return null;
      } catch {
        return null;
      }
    }

    function send(payload: { kind: "view" | "click"; position?: number; url?: string | null }) {
      const id = eventId();
      if (!id) return;
      let attribution = { source: "direct" as const };
      try {
        attribution = browserAttribution(window.location.href, document.referrer);
      } catch {
        // A view still counts as direct when attribution is unavailable.
      }
      void fetch("/api/v1/analytics/view", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          ...attribution,
          version: countryAllowed ? 4 : 2,
          ...(countryAllowed ? { countryConsent: true } : {}),
          username,
          id,
          ...payload,
        }),
        keepalive: true,
      }).catch(() => undefined);
    }

    if (counted.current !== username) {
      counted.current = username;
      send({ kind: "view" });
    }

    function clicked(event: MouseEvent) {
      if (event.button > 1 || !(event.target instanceof Element)) return;
      const anchor = event.target.closest<HTMLAnchorElement>("a[data-analytics-profile]");
      if (anchor?.dataset.analyticsProfile !== username) return;
      send({
        kind: "click",
        position: Number(anchor.dataset.analyticsPosition),
        url: anchor.getAttribute("href"),
      });
    }

    document.addEventListener("click", clicked);
    document.addEventListener("auxclick", clicked);
    return () => {
      document.removeEventListener("click", clicked);
      document.removeEventListener("auxclick", clicked);
    };
  }, [countryAllowed, privacySignal, ready, username]);

  function changeCountryPreference(next: boolean) {
    try {
      saveCountryAnalyticsConsent(localStorage, next);
      setCountryAllowed(next);
      setPreferenceError("");
    } catch {
      setCountryAllowed(false);
      setPreferenceError("Your browser could not save the country-reporting preference. Country reporting remains off.");
    }
  }

  return <details className="analytics-preference">
    <summary>Approximate country reporting</summary>
    <p>Profile views and link clicks are recorded automatically as aggregate totals. Approximate country reporting is separate and stays off unless you enable it. When enabled, Snoozer receives only a two-letter country code supplied by the hosting edge, not your raw IP address. Country totals are hidden until at least three views are recorded.</p>
    {privacySignal && <p>Your browser privacy signal keeps country reporting off.</p>}
    {preferenceError && <p className="message error" role="status">{preferenceError}</p>}
    <button className="button small" type="button" disabled={privacySignal} onClick={() => changeCountryPreference(!countryAllowed)}>
      {countryAllowed ? "Turn off approximate country reporting" : "Allow approximate country reporting"}
    </button>
  </details>;
}
