"use client";

import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import { readCountryAnalyticsConsent, saveCountryAnalyticsConsent } from "@/lib/analytics-consent";
import { browserAttribution } from "@/lib/analytics-context";

const countryPreferenceChanged = "snoozer-country-analytics-consent-change";

function hasPrivacySignal() {
  return typeof navigator !== "undefined" && (
    navigator.doNotTrack === "1"
    || (navigator as Navigator & { globalPrivacyControl?: boolean }).globalPrivacyControl === true
  );
}

function countryPreference() {
  try {
    return typeof localStorage !== "undefined" && readCountryAnalyticsConsent(localStorage) === true;
  } catch {
    return false;
  }
}

function subscribeCountryPreference(callback: () => void) {
  window.addEventListener("storage", callback);
  window.addEventListener(countryPreferenceChanged, callback);
  return () => {
    window.removeEventListener("storage", callback);
    window.removeEventListener(countryPreferenceChanged, callback);
  };
}

function subscribeNever() {
  return () => {};
}

export function ProfileAnalyticsConsent({ username, pageId }: { username: string; pageId?: string }) {
  const counted = useRef<string | null>(null);
  const countryAllowed = useSyncExternalStore(subscribeCountryPreference, countryPreference, () => false);
  const privacySignal = useSyncExternalStore(subscribeNever, hasPrivacySignal, () => false);
  const [preferenceError, setPreferenceError] = useState("");

  useEffect(() => {
    // Respect browser privacy signals. Normal analytics do not read or write
    // analytics cookies, local storage or persistent visitor identifiers.
    if (hasPrivacySignal()) return;

    function eventId(): string | null {
      try {
        return typeof crypto.randomUUID === "function" ? crypto.randomUUID() : null;
      } catch {
        return null;
      }
    }

    function send(payload: { kind: "view" | "click"; position?: number; url?: string | null }) {
      const id = eventId();
      if (!id) return;
      const countryOptIn = countryPreference();
      const attribution = browserAttribution(window.location.href, document.referrer);
      void fetch("/api/v1/analytics/view", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          ...attribution,
          ...(countryOptIn ? { countryConsent: true } : {}),
          username,
          ...(pageId ? { pageId } : {}),
          id,
          ...payload,
        }),
        keepalive: true,
      }).catch(() => undefined);
    }

    const scope = username + ":" + (pageId ?? "home");
    if (counted.current !== scope) {
      counted.current = scope;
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
  }, [username, pageId]);

  function changeCountryPreference(next: boolean) {
    try {
      saveCountryAnalyticsConsent(localStorage, next);
      window.dispatchEvent(new Event(countryPreferenceChanged));
      setPreferenceError("");
    } catch {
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
