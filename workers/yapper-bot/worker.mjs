import { pathToFileURL } from "node:url";
import { YapperApiClient, assertUuid } from "./api.mjs";
import { YapperStore } from "./yapper-store.mjs";
import { YapperCommunityBot } from "./community-bot.mjs";

const delay = (ms, signal) => new Promise(resolve => {
  if (signal?.aborted) return resolve();
  const timer = setTimeout(done, ms);
  function done() {
    clearTimeout(timer);
    signal?.removeEventListener("abort", done);
    resolve();
  }
  signal?.addEventListener("abort", done, { once: true });
});

export async function runYapperWorker(options = {}) {
  const env = options.env ?? process.env;
  const logger = options.logger ?? console;
  const serverId = assertUuid(env.YAPPER_SERVER_ID, "YAPPER_SERVER_ID");
  const token = String(env.YAPPER_BOT_TOKEN ?? "").trim();
  const supabaseUrl = env.NEXT_PUBLIC_SUPABASE_URL ?? env.SUPABASE_URL;
  const serviceKey = env.SUPABASE_SERVICE_ROLE_KEY;
  if (!token || !supabaseUrl || !serviceKey) {
    throw new Error("Yapper is enabled but YAPPER_BOT_TOKEN, NEXT_PUBLIC_SUPABASE_URL or SUPABASE_SERVICE_ROLE_KEY is missing.");
  }
  const api = options.api ?? new YapperApiClient(token, { fetcher: options.fetcher });
  const store = options.store ?? new YapperStore({ url: supabaseUrl, serviceKey }, { fetcher: options.fetcher });
  const ownerId = env.YAPPER_OWNER_ID ? assertUuid(env.YAPPER_OWNER_ID, "YAPPER_OWNER_ID") : "";
  const bot = options.bot ?? new YapperCommunityBot({
    serverId,
    ownerId,
    roadmapUrl: env.SNOOZER_ROADMAP_URL,
    communityAnnouncementsEnabled: env.COMMUNITY_ANNOUNCEMENTS_ENABLED === "true"
      && env.YAPPER_COMMUNITY_ANNOUNCEMENTS_ENABLED === "true",
    releaseCommit: env.RENDER_GIT_COMMIT,
    repoSlug: env.RENDER_GIT_REPO_SLUG,
  }, { api, store, fetcher: options.fetcher, logger });
  const { state } = await bot.start();
  try {
    await bot.syncProfileRoleAchievements?.();
  } catch (error) {
    logger.warn("[yapper-bot] initial staff role recognition sync deferred:", error?.message ?? error);
  }
  let lastRoleAchievementSyncAt = Date.now();
  let cursor = String(state?.event_cursor ?? "0");
  let failures = 0;
  let lastHealthReportAt = Date.now();
  const signal = options.signal;
  logger.info("[yapper-bot] event polling started for server " + serverId + ".");

  while (!signal?.aborted) {
    try {
      const batch = await api.pollEvents(cursor, signal);
      const events = Array.isArray(batch?.events) ? batch.events : [];
      for (const event of events) {
        if (!event?.id || !event?.type) continue;
        const eventId = String(event.id);
        const alreadyHandled = await store.eventSeen(eventId);
        if (!alreadyHandled) {
          await bot.handleEvent(event);
          await store.recordEvent(eventId, String(event.type));
        }
        cursor = eventId;
        await store.setState(serverId, bot.botUserId, cursor, bot.stateConfig ?? state?.config ?? {});
      }
      if (!events.length && batch?.last !== undefined && batch?.last !== null) {
        cursor = String(batch.last);
        await store.setState(serverId, bot.botUserId, cursor, bot.stateConfig ?? state?.config ?? {});
      }
      if (Date.now() - lastRoleAchievementSyncAt >= 60_000) {
        try {
          await bot.syncProfileRoleAchievements?.();
        } catch (error) {
          logger.warn("[yapper-bot] staff role recognition sync deferred:", error?.message ?? error);
        }
        lastRoleAchievementSyncAt = Date.now();
      }
      await bot.flushAnnouncements?.();
      try {
        await bot.flushOwnerSupportDispatches?.();
      } catch (error) {
        // A support outbox outage must not interrupt normal Yapper event polling.
        logger.warn("[yapper-bot] Owner support dispatch polling deferred: " + (error?.message ?? error));
      }
      if (failures > 0) {
        await bot.reportHealth?.("recovered", "Yapper event polling and event handling recovered after a temporary failure.");
        lastHealthReportAt = Date.now();
      } else if (Date.now() - lastHealthReportAt >= 15 * 60 * 1_000) {
        await bot.reportHealth?.("online", "Yapper event polling is healthy; the worker heartbeat completed.");
        if (typeof bot.publishRoadmap === "function") {
          try { await bot.publishRoadmap(); }
          catch (error) { logger.warn("[yapper-bot] scheduled roadmap refresh failed: " + (error?.message ?? error)); }
        }
        lastHealthReportAt = Date.now();
      }
      failures = 0;
    } catch (error) {
      if (signal?.aborted || error?.name === "AbortError") break;
      failures += 1;
      const backoff = Math.min(2_000 * (2 ** Math.min(failures - 1, 5)), 60_000);
      logger.error("[yapper-bot] polling/handling failed; retrying in " + backoff + "ms:", error?.message ?? error);
      if (failures === 1) {
        await bot.reportHealth?.("degraded", "Yapper polling or event handling failed: " + String(error?.message ?? error).slice(0, 500) + ". Retrying in " + backoff + "ms.");
        lastHealthReportAt = Date.now();
      }
      await delay(backoff, signal);
    }
  }
  logger.info("[yapper-bot] worker stopped.");
}

async function main() {
  const controller = new AbortController();
  const stop = () => controller.abort();
  process.once("SIGTERM", stop);
  process.once("SIGINT", stop);
  await runYapperWorker({ signal: controller.signal });
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  main().catch(error => {
    console.error("[yapper-bot] fatal startup error:", error?.message ?? error);
    process.exitCode = 1;
  });
}
