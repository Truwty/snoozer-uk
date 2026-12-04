import type { Metadata, Viewport } from "next";
import { ViewTransition, type ReactNode } from "react";
import { unstable_cache } from "next/cache";
import { siteUrl } from "@/lib/env";
import { browserThemeColour } from "@/lib/tokens";
import { accountLocale } from "@/lib/account-locale";
import { cookies, headers } from "next/headers";
import { isSeasonalSiteHost } from "@/lib/seasonal/host";
import { getActiveSeasonalEvent, getLondonDateKey, getSeasonalEventsForYear, SEASONAL_EVENT_IDS } from "@/lib/seasonal-calendar";
import { anonymousClient } from "@/lib/supabase";
import { SeasonalThemeHeartbeat } from "@/components/seasonal-theme-heartbeat";
import { SeasonalWorldBanner } from "@/components/seasonal-world-banner";
import "./styles.css";
import "./design-system.css";
import "./launch-offer.css";
import "./profile-extras.css";
import "./profile-designer.css";
import "./public-refresh.css";
import "./public-profile-refresh.css";
import "./public-profile-desktop.css";
import "./auth-experience.css";
import "./utility-pages.css";
import "./google-tag-manager.css";
import "./seasonal-theme.css";
import "./seasonal-cosmetics.css";
import { GoogleTagManagerConsent } from "@/components/google-tag-manager-consent";

// Seasonal overrides are public configuration shared by every visitor. Cache
// the database projection briefly so each route does not block on a fresh RPC.
const readSeasonalThemeConfig = unstable_cache(async () => {
  const { data, error } = await anonymousClient().rpc("get_active_seasonal_theme");
  return { data: error ? null : data, error: error ? error.message : null };
}, ["snoozer-active-seasonal-theme-v1"], { revalidate: 30 });

export const metadata: Metadata = {
  metadataBase: siteUrl(),
  title: { default: "Snoozer — A place to be yourself", template: "%s · Snoozer" },
  description: "A personal page for the links, work and projects you want to share.",
  alternates: { canonical: siteUrl() },
  openGraph: {
    type: "website", siteName: "Snoozer", locale: "en_GB",
    title: "Snoozer — A place to be yourself",
    description: "A personal page for the links, work and projects you want to share.",
    images: [{ url: "/opengraph-image", width: 1200, height: 630, alt: "Snoozer — A place to be yourself" }],
  },
  twitter: {
    card: "summary_large_image", title: "Snoozer — A place to be yourself",
    description: "A personal page for the links, work and projects you want to share.",
    images: ["/opengraph-image"],
  },
};

export const viewport: Viewport = { themeColor: browserThemeColour, viewportFit: "cover" };

export default async function Layout({ children }: { children: ReactNode }) {
  const [jar, requestHeaders] = await Promise.all([cookies(), headers()]);
  const savedLocale = jar.get("snoozer_locale")?.value;
  const locale = accountLocale(savedLocale);
  const requestHost = requestHeaders.get("x-forwarded-host") ?? requestHeaders.get("host");
  const seasonalHost = isSeasonalSiteHost(
    requestHost,
    siteUrl().hostname,
    process.env.NODE_ENV === "development",
  );
  const now = new Date();
  const londonDateKey = getLondonDateKey(now);
  let seasonalEvent = seasonalHost ? getActiveSeasonalEvent(now) : null;
  if (seasonalHost) {
    try {
      const { data, error } = await Promise.race([
        readSeasonalThemeConfig(),
        new Promise<{ data: null; error: string }>((resolve) => {
          setTimeout(() => resolve({ data: null, error: "Seasonal theme lookup timed out." }), 500);
        }),
      ]);
      if (!error && data === null) {
        seasonalEvent = null;
      } else if (!error && data && typeof data === "object" && !Array.isArray(data)) {
        const resolution = data as { mode?: unknown; eventId?: unknown; eventYear?: unknown };
        if (resolution.mode === "standard") {
          seasonalEvent = null;
        } else if (resolution.mode === "event" &&
          typeof resolution.eventId === "string" &&
          (SEASONAL_EVENT_IDS as readonly string[]).includes(resolution.eventId)) {
          const year = typeof resolution.eventYear === "number" &&
            Number.isInteger(resolution.eventYear) && resolution.eventYear >= 2020 && resolution.eventYear <= 2200
            ? resolution.eventYear : Number(londonDateKey.slice(0, 4));
          seasonalEvent = getSeasonalEventsForYear(year).find((item) => item.id === resolution.eventId) ?? null;
        }
      } else if (error) {
        console.warn("Seasonal theme configuration could not be resolved; using the canonical annual calendar.");
      }
    } catch {
      // Database outages never prevent public pages rendering; use the annual London calendar.
    }
  }
  return <html lang={locale} data-season={seasonalEvent?.id} data-season-year={seasonalEvent?.year}>
    <body>
    {seasonalHost && <SeasonalThemeHeartbeat currentLondonDateKey={londonDateKey}/>}
    {seasonalHost && seasonalEvent && <SeasonalWorldBanner event={seasonalEvent} />}
    <GoogleTagManagerConsent />
    <ViewTransition default="none" enter="snoozer-page-enter" exit="snoozer-page-exit">
      {children}
    </ViewTransition>
  </body></html>;
}
