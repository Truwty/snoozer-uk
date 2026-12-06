import { afterEach, describe, expect, it, vi } from "vitest";

describe("Zoho Campaigns provider adapter", () => {
  afterEach(() => {
    vi.unstubAllEnvs();
    vi.restoreAllMocks();
  });

  it("fails closed without dedicated Campaigns credentials", async () => {
    vi.stubEnv("ZOHO_CAMPAIGNS_REGION", "");
    vi.stubEnv("ZOHO_CAMPAIGNS_CLIENT_ID", "");
    vi.stubEnv("ZOHO_CAMPAIGNS_CLIENT_SECRET", "");
    vi.stubEnv("ZOHO_CAMPAIGNS_REFRESH_TOKEN", "");
    vi.stubEnv("ZOHO_CAMPAIGNS_SEND_ENABLED", "true");
    const provider = await import("./zoho-campaigns");
    expect(provider.zohoCampaignsApiConfigured()).toBe(false);
    expect(provider.zohoCampaignsSendingEnabled()).toBe(false);
  });

  it("requires an explicit send switch even when OAuth credentials exist", async () => {
    vi.stubEnv("ZOHO_CAMPAIGNS_REGION", "uk");
    vi.stubEnv("ZOHO_CAMPAIGNS_CLIENT_ID", "client-id-123456");
    vi.stubEnv("ZOHO_CAMPAIGNS_CLIENT_SECRET", "client-secret-123456");
    vi.stubEnv("ZOHO_CAMPAIGNS_REFRESH_TOKEN", "refresh-token-123456");
    vi.stubEnv("ZOHO_CAMPAIGNS_SEND_ENABLED", "false");
    const provider = await import("./zoho-campaigns");
    expect(provider.zohoCampaignsApiConfigured()).toBe(true);
    expect(provider.zohoCampaignsSendingEnabled()).toBe(false);
  });

  it("rejects malformed list keys and never accepts a send when disabled", async () => {
    vi.stubEnv("ZOHO_CAMPAIGNS_REGION", "uk");
    vi.stubEnv("ZOHO_CAMPAIGNS_CLIENT_ID", "client-id-123456");
    vi.stubEnv("ZOHO_CAMPAIGNS_CLIENT_SECRET", "client-secret-123456");
    vi.stubEnv("ZOHO_CAMPAIGNS_REFRESH_TOKEN", "refresh-token-123456");
    vi.stubEnv("ZOHO_CAMPAIGNS_SEND_ENABLED", "false");
    const provider = await import("./zoho-campaigns");
    await expect(provider.addContacts("bad key", ["person@example.com"])).rejects.toThrow();
    await expect(provider.sendCampaign("1234")).rejects.toThrow("disabled");
  });
});
