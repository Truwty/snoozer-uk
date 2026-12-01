import "server-only";

import { premiumLiveWebhookConfig } from "./premium-live-config";

export function achievementShopLiveConfig() {
  const stripe = premiumLiveWebhookConfig();
  if (!stripe
    || process.env.SNOOZER_ACHIEVEMENT_SHOP_LIVE_ENABLED !== "true"
    || process.env.SNOOZER_ACHIEVEMENT_SHOP_LEGAL_CONFIRMED !== "true") {
    return null;
  }
  return stripe;
}
