import "server-only";
import { z } from "zod";

const regions = {
  eu: { api: "https://campaigns.zoho.eu/api/v1.1", auth: "https://accounts.zoho.eu" },
  com: { api: "https://campaigns.zoho.com/api/v1.1", auth: "https://accounts.zoho.com" },
  in: { api: "https://campaigns.zoho.in/api/v1.1", auth: "https://accounts.zoho.in" },
  au: { api: "https://campaigns.zoho.com.au/api/v1.1", auth: "https://accounts.zoho.com.au" },
  jp: { api: "https://campaigns.zoho.jp/api/v1.1", auth: "https://accounts.zoho.jp" },
  cn: { api: "https://campaigns.zoho.com.cn/api/v1.1", auth: "https://accounts.zoho.com.cn" },
} as const;
type Region = keyof typeof regions;
const tokenSchema = z.object({ access_token: z.string().min(12).max(4096), expires_in: z.number().optional() });
let tokenCache: { key: string; value: string; expiresAt: number } | null = null;

function config() {
  const region = process.env.ZOHO_CAMPAIGNS_REGION ?? "";
  if (!(region in regions)) return null;
  const clientId = process.env.ZOHO_CAMPAIGNS_CLIENT_ID ?? "";
  const clientSecret = process.env.ZOHO_CAMPAIGNS_CLIENT_SECRET ?? "";
  const refreshToken = process.env.ZOHO_CAMPAIGNS_REFRESH_TOKEN ?? "";
  if (clientId.length < 8 || clientSecret.length < 8 || refreshToken.length < 8) return null;
  return { region: region as Region, ...regions[region as Region], clientId, clientSecret, refreshToken };
}

export function zohoCampaignsApiConfigured() {
  return config() !== null;
}

export function zohoCampaignsSendingEnabled() {
  return zohoCampaignsApiConfigured()
    && process.env.ZOHO_CAMPAIGNS_SEND_ENABLED === "true"
    && Boolean(process.env.ZOHO_CAMPAIGNS_TOPIC_ID?.trim());
}

async function accessToken(send: typeof fetch = fetch) {
  const cfg = config();
  if (!cfg) throw new Error("Newsletter provider is not configured.");
  const key = [cfg.region, cfg.clientId, cfg.refreshToken].join("|");
  if (tokenCache?.key === key && tokenCache.expiresAt > Date.now()) return tokenCache.value;
  const body = new URLSearchParams({
    grant_type: "refresh_token",
    client_id: cfg.clientId,
    client_secret: cfg.clientSecret,
    refresh_token: cfg.refreshToken,
  });
  const response = await send(cfg.auth + "/oauth/v2/token", {
    method: "POST", body, redirect: "error", cache: "no-store",
    headers: { "Content-Type": "application/x-www-form-urlencoded", Accept: "application/json" },
    signal: AbortSignal.timeout(10000),
  });
  if (!response.ok) throw new Error("Newsletter provider authentication failed.");
  const parsed = tokenSchema.safeParse(await response.json());
  if (!parsed.success) throw new Error("Newsletter provider returned an invalid token response.");
  tokenCache = {
    key, value: parsed.data.access_token,
    expiresAt: Date.now() + Math.min(Math.max((parsed.data.expires_in ?? 3600) - 180, 30), 3000) * 1000,
  };
  return tokenCache.value;
}

async function api(path: string, values: Record<string, string>, send: typeof fetch = fetch) {
  const cfg = config();
  if (!cfg || !/^\/[a-zA-Z0-9/]+$/.test(path)) throw new Error("Newsletter provider is not configured.");
  const token = await accessToken(send);
  const body = new URLSearchParams({ ...values, resfmt: "JSON" });
  const response = await send(cfg.api + path, {
    method: "POST", body, redirect: "error", cache: "no-store",
    headers: {
      Authorization: "Zoho-oauthtoken " + token,
      "Content-Type": "application/x-www-form-urlencoded",
      Accept: "application/json",
    },
    signal: AbortSignal.timeout(15000),
  });
  if (!response.ok) throw new Error("Newsletter provider rejected the request.");
  const parsed = z.record(z.string(), z.unknown()).safeParse(await response.json());
  if (!parsed.success) throw new Error("Newsletter provider returned an invalid response.");
  const root = parsed.data.response && typeof parsed.data.response === "object"
    ? parsed.data.response as Record<string, unknown> : parsed.data;
  const code = String(root.code ?? parsed.data.code ?? "");
  if (!["0", "200"].includes(code) && String(root.status ?? parsed.data.status ?? "").toLowerCase() !== "success") {
    throw new Error("Newsletter provider operation was not accepted.");
  }
  return root;
}

export async function createMailingList(
  name: string, description: string, initialEmails: string[], send: typeof fetch = fetch,
) {
  if (!initialEmails.length || initialEmails.length > 10) throw new Error("A new newsletter list needs between 1 and 10 confirmed contacts.");
  const root = await api("/addlistandcontacts", {
    mode: "newlist", signupform: "private",
    listname: name.slice(0, 80), listdescription: description.slice(0, 250),
    emailids: initialEmails.join(","),
  }, send);
  const key = String(root.listkey ?? "");
  if (!/^[A-Za-z0-9_-]{12,100}$/.test(key)) throw new Error("Newsletter provider did not return a valid list.");
  return key;
}

export async function addContacts(listKey: string, emails: string[], send: typeof fetch = fetch) {
  if (!/^[A-Za-z0-9_-]{12,100}$/.test(listKey)) throw new Error("Invalid newsletter provider list.");
  for (let i = 0; i < emails.length; i += 10) {
    const batch = emails.slice(i, i + 10);
    if (!batch.length) continue;
    await api("/addlistsubscribersinbulk", { listkey: listKey, emailids: batch.join(",") }, send);
  }
}

export async function createCampaign(input: {
  name: string; fromEmail: string; fromName: string; subject: string; contentUrl: string; listKey: string; replyTo?: string | null;
}, send: typeof fetch = fetch) {
  const cfg = config();
  if (!cfg || !zohoCampaignsSendingEnabled()) throw new Error("Newsletter campaign sending is disabled or missing the required topic ID.");
  const listDetails = JSON.stringify({ [input.listKey]: [] });
  const values: Record<string, string> = {
    campaignname: input.name.slice(0, 100),
    from_email: input.fromEmail,
    from_name: input.fromName.slice(0, 80),
    subject: input.subject.slice(0, 120),
    content_url: input.contentUrl,
    list_details: listDetails,
    topicId: process.env.ZOHO_CAMPAIGNS_TOPIC_ID!.trim(),
  };
  if (input.replyTo) values.reply_to = input.replyTo;
  const root = await api("/createCampaign", values, send);
  const key = String(root.campaignKey ?? "");
  if (!/^[A-Za-z0-9_-]{1,100}$/.test(key)) throw new Error("Newsletter provider did not return a campaign reference.");
  return key;
}

export async function sendCampaign(campaignKey: string, send: typeof fetch = fetch) {
  if (!zohoCampaignsSendingEnabled()) throw new Error("Newsletter campaign sending is disabled.");
  if (!/^[A-Za-z0-9_-]{1,100}$/.test(campaignKey)) throw new Error("Invalid newsletter campaign reference.");
  const root = await api("/sendcampaign", { campaignkey: campaignKey }, send);
  if (String(root.campaign_status ?? "").toLowerCase() !== "inprogress") {
    throw new Error("Newsletter provider did not confirm campaign submission.");
  }
}
