"use client";

import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import {
  googleAnalyticsConsentChangeEvent,
  googleAnalyticsConsentStorageKey,
  googleTagManagerContainerId,
  hasGoogleAnalyticsPrivacySignal,
  isGoogleTagManagerHost,
  resolveGoogleAnalyticsConsent,
  type OptionalAnalyticsConsent,
} from "@/lib/google-tag-consent";

declare global {
  interface Window {
    dataLayer?: unknown[];
    gtag?: (...args: unknown[]) => void;
  }
}

function isPrimarySnoozerHost() {
  return typeof window !== "undefined" && isGoogleTagManagerHost(window.location.hostname);
}

function privacySignalIsActive() {
  if (typeof navigator === "undefined") return false;
  return hasGoogleAnalyticsPrivacySignal({
    doNotTrack: navigator.doNotTrack,
    globalPrivacyControl: (navigator as Navigator & { globalPrivacyControl?: boolean }).globalPrivacyControl,
  });
}

function readChoice(): OptionalAnalyticsConsent | null {
  try {
    return resolveGoogleAnalyticsConsent(
      window.localStorage.getItem(googleAnalyticsConsentStorageKey),
      privacySignalIsActive(),
    );
  } catch {
    return privacySignalIsActive() ? "denied" : null;
  }
}

function ensureGoogleTagFunction() {
  window.dataLayer = window.dataLayer || [];
  window.gtag = window.gtag || function gtag(...args: unknown[]) {
    window.dataLayer?.push(args);
  };
  return window.gtag!;
}

function pushConsentUpdate(analyticsAllowed: boolean) {
  if (!window.dataLayer || !window.gtag) return;
  window.gtag("consent", "update", {
    analytics_storage: analyticsAllowed ? "granted" : "denied",
    ad_storage: "denied",
    ad_user_data: "denied",
    ad_personalization: "denied",
  });
}

function loadGoogleTagManager() {
  if (document.getElementById("snoozer-google-tag-manager")) return;

  const gtag = ensureGoogleTagFunction();

  // The container is loaded only after an explicit analytics opt-in. Keep
  // advertising-related consent denied even after analytics is accepted.
  gtag("consent", "default", {
    analytics_storage: "denied",
    ad_storage: "denied",
    ad_user_data: "denied",
    ad_personalization: "denied",
    functionality_storage: "granted",
    security_storage: "granted",
  });
  gtag("consent", "update", {
    analytics_storage: "granted",
    ad_storage: "denied",
    ad_user_data: "denied",
    ad_personalization: "denied",
  });
  // Match the gtag initialisation command in the snippet supplied by the owner.
  gtag("js", new Date());
  // Keep the GTM container bootstrap event so GTM receives its start timestamp.
  window.dataLayer!.push({ "gtm.start": Date.now(), event: "gtm.js" });

  const script = document.createElement("script");
  script.id = "snoozer-google-tag-manager";
  script.async = true;
  // Reuse the response nonce so GTM can propagate it to scripts it injects.
  const nonceSource = document.querySelector<HTMLScriptElement>("script[nonce]");
  const nonce = nonceSource?.nonce || nonceSource?.getAttribute("nonce");
  if (nonce) script.nonce = nonce;
  script.src = `https://www.googletagmanager.com/gtm.js?id=${googleTagManagerContainerId}`;
  document.head.appendChild(script);
}

function removeGoogleAnalyticsCookies() {
  const googleCookieName = /^(?:_ga(?:_|$)|_gid$|_gat(?:_|$)|_gcl_)/i;
  const names = document.cookie
    .split(";")
    .map((part) => part.trim().split("=")[0])
    .filter((name) => googleCookieName.test(name));

  const hostParts = window.location.hostname.split(".").filter(Boolean);
  const domains = new Set<string>([window.location.hostname]);
  for (let index = 0; index < hostParts.length - 1; index += 1) {
    domains.add(hostParts.slice(index).join("."));
  }

  for (const name of names) {
    document.cookie = `${name}=; Max-Age=0; path=/; SameSite=Lax`;
    for (const domain of domains) {
      document.cookie = `${name}=; Max-Age=0; path=/; domain=${domain}; SameSite=Lax`;
      document.cookie = `${name}=; Max-Age=0; path=/; domain=.${domain}; SameSite=Lax`;
    }
  }
}

function persistChoice(choice: OptionalAnalyticsConsent): boolean {
  try {
    window.localStorage.setItem(googleAnalyticsConsentStorageKey, choice);
    window.dispatchEvent(new Event(googleAnalyticsConsentChangeEvent));
    return true;
  } catch {
    return false;
  }
}

function useAnalyticsChoice() {
  const [choice, setChoice] = useState<OptionalAnalyticsConsent | null>(null);
  const [ready, setReady] = useState(false);

  useEffect(() => {
    const sync = () => {
      setChoice(readChoice());
      setReady(true);
    };
    sync();
    window.addEventListener("storage", sync);
    window.addEventListener(googleAnalyticsConsentChangeEvent, sync);
    return () => {
      window.removeEventListener("storage", sync);
      window.removeEventListener(googleAnalyticsConsentChangeEvent, sync);
    };
  }, []);

  return { choice, ready, setChoice };
}

function useChoiceActions() {
  return useCallback((next: OptionalAnalyticsConsent) => {
    if (next === "granted" && privacySignalIsActive()) return false;

    let previous: string | null = null;
    try {
      previous = window.localStorage.getItem(googleAnalyticsConsentStorageKey);
    } catch {
      return false;
    }

    if (!persistChoice(next)) return false;

    if (next === "denied") {
      pushConsentUpdate(false);
      removeGoogleAnalyticsCookies();
      // A reload guarantees the container is not re-initialised for the new
      // page after consent has been withdrawn.
      if (previous === "granted" && document.getElementById("snoozer-google-tag-manager")) {
        window.location.reload();
      }
    }
    return true;
  }, []);
}

export function GoogleTagManagerConsent() {
  const { choice, ready } = useAnalyticsChoice();
  const saveChoice = useChoiceActions();
  const [error, setError] = useState("");

  useEffect(() => {
    if (!ready || !isPrimarySnoozerHost()) return;
    if (choice === "granted" && !privacySignalIsActive()) {
      loadGoogleTagManager();
    } else {
      pushConsentUpdate(false);
    }
  }, [choice, ready]);

  const choose = (next: OptionalAnalyticsConsent) => {
    if (!saveChoice(next)) {
      setError("Your browser could not save this choice. Optional analytics have not been enabled.");
      return;
    }
    setError("");
  };

  if (!isPrimarySnoozerHost() || !ready || choice !== null || privacySignalIsActive()) return null;

  return (
    <aside className="google-tag-consent-banner" aria-label="Optional analytics preferences">
      <div className="google-tag-consent-copy">
        <p className="google-tag-consent-eyebrow">YOUR PRIVACY</p>
        <h2>Optional analytics</h2>
        <p>
          Allow Snoozer to load its Google Tag Manager container and the analytics
          tags configured in it. Those tags may use analytics cookies and share
          usage information with Google. Advertising storage and ad personalisation
          stay disabled.
        </p>
        <Link href="/privacy#cookies">Read the privacy details</Link>
        {error && <p className="google-tag-consent-error" role="alert">{error}</p>}
      </div>
      <div className="google-tag-consent-actions">
        <button className="button primary" type="button" onClick={() => choose("granted")}>
          Accept analytics
        </button>
        <button className="button" type="button" onClick={() => choose("denied")}>
          Reject optional
        </button>
      </div>
    </aside>
  );
}

export function GoogleTagManagerPreferences() {
  const { choice, ready } = useAnalyticsChoice();
  const saveChoice = useChoiceActions();
  const privacySignal = privacySignalIsActive();
  const [error, setError] = useState("");

  const choose = (next: OptionalAnalyticsConsent) => {
    if (!saveChoice(next)) {
      setError("Your browser could not save this choice. Your existing setting has not been changed.");
      return;
    }
    setError("");
  };

  if (!ready || !isPrimarySnoozerHost()) return null;

  return (
    <section className="google-tag-preferences" aria-labelledby="google-tag-preferences-title">
      <div>
        <h3 id="google-tag-preferences-title">Optional Google analytics</h3>
        <p>
          Snoozer uses Google Tag Manager (container {googleTagManagerContainerId}) to
          load analytics tags configured by Snoozer. The container does not load until
          you accept optional analytics. Analytics tags may set cookies and send
          usage information to Google. This choice does not enable advertising
          storage, ad user-data processing or ad personalisation.
        </p>
      </div>
      <p className="google-tag-preferences-status" role="status" aria-live="polite">
        {!ready ? "Checking your saved choice…" :
          privacySignal ? "Disabled by your browser privacy signal." :
            choice === "granted" ? "Optional analytics are allowed." :
              choice === "denied" ? "Optional analytics are rejected." :
                "No choice saved. Optional analytics remain off."}
      </p>
      {privacySignal && (
        <p className="google-tag-preferences-note">
          Your browser sends Do Not Track or Global Privacy Control. Snoozer will
          keep Google tags disabled while that signal is active.
        </p>
      )}
      <div className="google-tag-preferences-actions">
        <button
          className="button primary"
          type="button"
          disabled={!ready || privacySignal || choice === "granted"}
          onClick={() => choose("granted")}
        >
          Allow analytics
        </button>
        <button
          className="button"
          type="button"
          disabled={!ready || choice === "denied" || privacySignal}
          onClick={() => choose("denied")}
        >
          Reject analytics
        </button>
      </div>
      {error && <p className="google-tag-consent-error" role="alert">{error}</p>}
    </section>
  );
}
