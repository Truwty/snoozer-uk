import type { Metadata, Viewport } from "next";
import { ViewTransition, type ReactNode } from "react";
import { siteUrl } from "@/lib/env";
import { browserThemeColour } from "@/lib/tokens";
import { accountLocale } from "@/lib/account-locale";
import { cookies } from "next/headers";
import { getActiveSeasonalEvent, getLondonDateKey, getSeasonalEventsForYear, SEASONAL_EVENT_IDS } from "@/lib/seasonal-calendar";
import { anonymousClient } from "@/lib/supabase";
import { SeasonalThemeHeartbeat } from "@/components/seasonal-theme-heartbeat";
import "./styles.css";
import "./design-system.css";
import "./launch-offer.css";
import "./profile-extras.css";
import "./profile-designer.css";
import "./public-refresh.css";
import "./public-profile-refresh.css";
import "./auth-experience.css";
import "./utility-pages.css";
import "./google-tag-manager.css";
import "./seasonal-theme.css";
import "./seasonal-cosmetics.css";
import { GoogleTagManagerConsent } from "@/components/google-tag-manager-consent";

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
  const jar = await cookies();
  const savedLocale = jar.get("snoozer_locale")?.value;
  const locale = accountLocale(savedLocale);
  const now = new Date();
  const londonDateKey = getLondonDateKey(now);
  let seasonalEvent = getActiveSeasonalEvent(now);
  try {
    const { data, error } = await anonymousClient().rpc("get_active_seasonal_theme_override");
    if (!error && data && typeof data === "object" && !Array.isArray(data)) {
      const override = data as { override_mode?: unknown; event_id?: unknown };
      if (override.override_mode === "force_standard") {
        seasonalEvent = null;
      } else if (override.override_mode === "force_event" &&
        typeof override.event_id === "string" &&
        (SEASONAL_EVENT_IDS as readonly string[]).includes(override.event_id)) {
        const londonYear = Number(londonDateKey.slice(0, 4));
        const month = Number(londonDateKey.slice(5, 7));
        const eventYear = override.event_id === "new-year" && month === 12 ? londonYear + 1 : londonYear;
        seasonalEvent = getSeasonalEventsForYear(eventYear).find((item) => item.id === override.event_id)
          ?? getSeasonalEventsForYear(eventYear + 1).find((item) => item.id === override.event_id)
          ?? null;
      }
    } else if (error) {
      console.warn("Seasonal theme override could not be resolved; using the calendar default.");
    }
  } catch {
    // A database outage must never stop public pages from rendering. The
    // pure London calendar remains the fail-safe source of the seasonal theme.
  }
  return <html lang={locale} data-season={seasonalEvent?.id} data-season-year={seasonalEvent?.year}>
    <body>
    <SeasonalThemeHeartbeat currentLondonDateKey={londonDateKey}/>
    <GoogleTagManagerConsent />
    <ViewTransition default="none" enter="snoozer-page-enter" exit="snoozer-page-exit">
      {children}
    </ViewTransition>
  </body></html>;
}
