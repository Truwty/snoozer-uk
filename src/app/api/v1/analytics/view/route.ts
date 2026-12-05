import { publicDomainContext } from "@/lib/domain-context";
import { receiveAnalytics } from "@/lib/analytics";
import { analyticsDevice } from "@/lib/analytics-context";
import { siteUrl } from "@/lib/env";
import { sessionClient, storageAdmin } from "@/lib/supabase";
import type { AnalyticsEvent } from "@/lib/analytics";

export async function POST(request: Request) {
  const domain = publicDomainContext(request, siteUrl().origin);
  return receiveAnalytics(request, domain ? "https://" + domain.host : siteUrl().origin, async (event) => {
    const client = await sessionClient();
    const { data, error: authError } = await client.auth.getUser();
    if (authError && (authError.status === 0 || (authError.status ?? 0) >= 500)) throw new Error("Auth unavailable");
    const device = analyticsDevice(request.headers.get("user-agent") ?? "");
    if (event.pageId) {
      const { error } = await storageAdmin().rpc("record_profile_page_event", {
        p_username: event.username,
        p_page: event.pageId,
        p_event: event.id,
        p_kind: event.kind,
        p_actor: data.user?.id ?? null,
        p_position: event.kind === "click" ? event.position : null,
        p_url: event.kind === "click" ? event.url : null,
        p_source: event.source ?? "direct",
        p_campaign: event.campaign ?? null,
        p_device: device,
      });
      if (error) throw new Error("Page analytics unavailable");
    } else {
      const { error } = await storageAdmin().rpc("record_profile_event_with_browser", {
        p_username: event.username, p_event: event.id, p_kind: event.kind, p_actor: data.user?.id ?? null,
        p_position: event.kind === "click" ? event.position : null,
        p_url: event.kind === "click" ? event.url : null,
        p_source: event.source ?? "direct",
        p_campaign: event.campaign ?? null,
        p_device: device,
        p_browser_key: null,
      });
      if (error) throw new Error("Analytics unavailable");
    }
    if (event.countryConsent === true) {
      // Only a country code supplied by the trusted Cloudflare edge is used.
      // We never inspect X-Forwarded-For or accept a client-supplied IP/country.
      const country = (request.headers.get("cf-ipcountry") ?? "").toUpperCase();
      if (/^[A-Z]{2}$/.test(country) && country !== "XX" && country !== "T1") {
        const { error: countryError } = await storageAdmin().rpc("record_profile_country_event", {
          p_username: event.username, p_event: event.id, p_kind: event.kind, p_country: country,
        });
        if (countryError) throw new Error("Country analytics unavailable");
      }
    }
  }, domain?.username);
}
