/** Seasonal site-wide tokens must never overwrite a creator's custom-domain brand. */
function normaliseHost(value: string) {
  return value.trim().toLowerCase().replace(/\.$/, "").split(",")[0].replace(/:\d+$/, "");
}

export function isSeasonalSiteHost(
  requestHost: string | null | undefined,
  canonicalHost: string,
  allowLocalDevelopment = false,
) {
  if (!requestHost) return false;
  const host = normaliseHost(requestHost);
  const canonical = normaliseHost(canonicalHost);
  if (!host || !canonical) return false;
  if (host === canonical || host === `www.${canonical.replace(/^www\./, "")}`) return true;
  return allowLocalDevelopment && (host === "localhost" || host === "127.0.0.1");
}
