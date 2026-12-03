import type { Metadata, Viewport } from "next";
import { ViewTransition, type ReactNode } from "react";
import { siteUrl } from "@/lib/env";
import { browserThemeColour } from "@/lib/tokens";
import { accountLocale } from "@/lib/account-locale";
import { cookies } from "next/headers";
import { getActiveSeasonalEvent, getLondonDateKey } from "@/lib/seasonal-calendar";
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
  const seasonalEvent = getActiveSeasonalEvent(now);
  const londonDateKey = getLondonDateKey(now);
  return <html lang={locale} data-season={seasonalEvent?.id} data-season-year={seasonalEvent?.year}>
    <body>
    <SeasonalThemeHeartbeat currentLondonDateKey={londonDateKey}/>
    <GoogleTagManagerConsent />
    <ViewTransition default="none" enter="snoozer-page-enter" exit="snoozer-page-exit">
      {children}
    </ViewTransition>
  </body></html>;
}
