import "server-only";

const SERVICE_ID = "srv-dbts6jon74is73en2rjg";
const SERVICE_DASHBOARD_URL = "https://dashboard.render.com/web/" + SERVICE_ID;

type RenderRecord = Record<string, unknown>;

function record(value: unknown): RenderRecord | null {
  return value !== null && typeof value === "object" && !Array.isArray(value)
    ? value as RenderRecord : null;
}
function safeText(value: unknown, max = 180): string | null {
  return typeof value === "string" && value.length > 0 ? value.slice(0, max) : null;
}

export type RenderServiceSnapshot = {
  state: "not_configured" | "available" | "unavailable";
  checkedAt: string;
  dashboardUrl: string;
  reason?: string;
  service?: {
    id: string;
    name: string | null;
    type: string | null;
    slug: string | null;
    url: string | null;
    region: string | null;
    plan: string | null;
    healthCheckPath: string | null;
    updatedAt: string | null;
  };
  latestDeploy?: {
    id: string | null;
    status: string | null;
    createdAt: string | null;
    finishedAt: string | null;
    commitId: string | null;
    commitMessage: string | null;
  } | null;
};

export async function getRenderServiceSnapshot(): Promise<RenderServiceSnapshot> {
  const checkedAt = new Date().toISOString();
  const apiKey = process.env.RENDER_API_KEY?.trim();
  if (!apiKey) return { state: "not_configured", checkedAt, dashboardUrl: SERVICE_DASHBOARD_URL };

  const headers = { Accept: "application/json", Authorization: "Bearer " + apiKey };
  try {
    const response = await fetch("https://api.render.com/v1/services/" + SERVICE_ID, {
      method: "GET",
      headers,
      cache: "no-store",
      redirect: "error",
      signal: AbortSignal.timeout(7000),
    });
    if (!response.ok) return {
      state: "unavailable", checkedAt, dashboardUrl: SERVICE_DASHBOARD_URL,
      reason: response.status === 401 || response.status === 403
        ? "Render API access was denied. Check the read-only API key permissions in Render."
        : "Render service details could not be retrieved.",
    };

    const service = record(await response.json());
    if (!service || service.id !== SERVICE_ID) return {
      state: "unavailable", checkedAt, dashboardUrl: SERVICE_DASHBOARD_URL,
      reason: "Render returned an unexpected service record.",
    };

    const details = record(service.serviceDetails) ?? {};
    let latestDeploy: RenderServiceSnapshot["latestDeploy"] = null;
    try {
      const deployResponse = await fetch("https://api.render.com/v1/services/" + SERVICE_ID + "/deploys?limit=5", {
        method: "GET", headers, cache: "no-store", redirect: "error", signal: AbortSignal.timeout(7000),
      });
      if (deployResponse.ok) {
        const raw = await deployResponse.json();
        const rows = Array.isArray(raw) ? raw : [];
        const latestRow = record(rows[0]);
        const deploy = record(latestRow?.deploy) ?? latestRow;
        const commit = record(deploy?.commit);
        if (deploy) latestDeploy = {
          id: safeText(deploy.id),
          status: safeText(deploy.status),
          createdAt: safeText(deploy.createdAt),
          finishedAt: safeText(deploy.finishedAt),
          commitId: safeText(commit?.id, 80),
          commitMessage: safeText(commit?.message, 300),
        };
      }
    } catch {
      latestDeploy = null;
    }

    return {
      state: "available",
      checkedAt,
      dashboardUrl: SERVICE_DASHBOARD_URL,
      service: {
        id: SERVICE_ID,
        name: safeText(service.name),
        type: safeText(service.type),
        slug: safeText(service.slug),
        url: safeText(details.url),
        region: safeText(service.region),
        plan: safeText(details.plan),
        healthCheckPath: safeText(details.healthCheckPath),
        updatedAt: safeText(service.updatedAt),
      },
      latestDeploy,
    };
  } catch {
    return {
      state: "unavailable", checkedAt, dashboardUrl: SERVICE_DASHBOARD_URL,
      reason: "Render API could not be reached.",
    };
  }
}
