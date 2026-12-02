import { premiumLiveReadConfig } from "@/lib/premium-live-config";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

function unavailable() {
  return Response.json(
    { status: "unavailable" },
    { status: 503, headers: { "Cache-Control": "no-store", "X-Content-Type-Options": "nosniff" } },
  );
}

export async function GET() {
  const config = premiumLiveReadConfig();
  if (!config) return unavailable();

  try {
    const response = await fetch(
      "https://api.stripe.com/v1/accounts/" + encodeURIComponent(config.accountId),
      {
        method: "GET",
        cache: "no-store",
        redirect: "error",
        headers: { Accept: "application/json", Authorization: "Bearer " + config.key },
        signal: AbortSignal.timeout(6000),
      },
    );
    if (!response.ok) return unavailable();
    const payload: unknown = await response.json();
    if (
      !payload ||
      typeof payload !== "object" ||
      (payload as { id?: unknown; charges_enabled?: unknown }).id !== config.accountId ||
      (payload as { charges_enabled?: unknown }).charges_enabled !== true
    ) return unavailable();
    return Response.json(
      { status: "ready" },
      { headers: { "Cache-Control": "no-store", "X-Content-Type-Options": "nosniff" } },
    );
  } catch {
    return unavailable();
  }
}
