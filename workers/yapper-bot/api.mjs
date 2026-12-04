const BASE_URL = "https://www.yapper.website/api/bot/v1";
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const RETRYABLE_SERVER_STATUSES = new Set([500, 502, 503, 504]);
const SAFE_RETRY_METHODS = new Set(["GET", "HEAD", "PUT", "PATCH", "DELETE"]);
const defaultSleep = ms => new Promise(resolve => setTimeout(resolve, ms));

function retryAfterMilliseconds(response, payload) {
  const header = response.headers?.get?.("retry-after");
  if (header) {
    const seconds = Number(header);
    if (Number.isFinite(seconds) && seconds >= 0) return Math.ceil(seconds * 1_000);
    const date = Date.parse(header);
    if (Number.isFinite(date)) return Math.max(0, date - Date.now());
  }
  const milliseconds = Number(payload?.retry_after_ms ?? payload?.retryAfterMs);
  if (Number.isFinite(milliseconds) && milliseconds >= 0) return Math.ceil(milliseconds);
  const seconds = Number(payload?.retry_after ?? payload?.retryAfter ?? payload?.retry_after_seconds);
  if (Number.isFinite(seconds) && seconds >= 0) return Math.ceil(seconds * 1_000);
  return null;
}

export class YapperApiError extends Error {
  constructor(message, status = 0, payload = null) {
    super(message);
    this.name = "YapperApiError";
    this.status = status;
    this.payload = payload;
  }
}

export class YapperApiClient {
  constructor(token, dependencies = {}) {
    this.token = String(token ?? "").trim();
    this.fetcher = dependencies.fetcher ?? globalThis.fetch;
    this.baseUrl = String(dependencies.baseUrl ?? BASE_URL).replace(/\/+$/, "");
    this.timeoutMs = dependencies.timeoutMs ?? 32_000;
    this.sleep = dependencies.sleep ?? defaultSleep;
    this.rateLimitBaseMs = Math.max(250, Number(dependencies.rateLimitBaseMs) || 2_000);
    this.rateLimitMaxMs = Math.max(this.rateLimitBaseMs, Number(dependencies.rateLimitMaxMs) || 30_000);
    this.channelCreateIntervalMs = Math.max(0, Number(dependencies.channelCreateIntervalMs ?? 6_000));
    this.channelDeleteIntervalMs = Math.max(0, Number(dependencies.channelDeleteIntervalMs ?? 750));
    this.hasCreatedChannel = false;
    this.hasDeletedChannel = false;
    if (!this.token) throw new Error("YAPPER_BOT_TOKEN is required.");
  }

  async request(path, options = {}) {
    if (typeof path !== "string" || !path.startsWith("/") || path.startsWith("//") || path.includes("..")) {
      throw new Error("Invalid Yapper API path.");
    }
    const method = String(options.method ?? "GET").toUpperCase();
    const url = new URL(this.baseUrl + path);
    let body = options.body;
    const headers = { Accept: "application/json", Authorization: "Bot " + this.token, ...(options.headers ?? {}) };
    if (body !== undefined && body !== null && typeof body !== "string" && !(body instanceof Uint8Array)) {
      headers["Content-Type"] = headers["Content-Type"] ?? "application/json";
      body = JSON.stringify(body);
    }
    const retries = options.retries ?? (method === "GET" ? 3 : 1);
    for (let attempt = 0; ; attempt++) {
      let response;
      try {
        response = await this.fetcher(url, {
          method, headers, body,
          cache: "no-store",
          signal: options.signal ?? AbortSignal.timeout(options.timeoutMs ?? this.timeoutMs),
        });
      } catch (error) {
        if (attempt < retries && SAFE_RETRY_METHODS.has(method) && error?.name !== "AbortError") {
          await this.sleep(Math.min(1_000 * (2 ** attempt), 8_000));
          continue;
        }
        throw error;
      }
      const raw = await response.text();
      let payload = null;
      if (raw) {
        try { payload = JSON.parse(raw); } catch { payload = { error: raw.slice(0, 500) }; }
      }
      if (response.ok) return payload;
      const retryableRateLimit = response.status === 429;
      const retryableServerError = options.retryServerErrors === true
        && RETRYABLE_SERVER_STATUSES.has(response.status);
      if ((retryableRateLimit || retryableServerError) && attempt < retries) {
        const providerWait = retryAfterMilliseconds(response, payload);
        const backoff = Math.min(this.rateLimitBaseMs * (2 ** attempt), this.rateLimitMaxMs);
        await this.sleep(providerWait ?? backoff);
        continue;
      }
      const message = String(payload?.error ?? payload?.message ?? response.statusText ?? "Yapper API request failed")
        .replace(/[\u0000-\u001f\u007f]/g, " ").slice(0, 500);
      throw new YapperApiError("Yapper API " + method + " " + path + " returned HTTP " + response.status + ": " + message, response.status, payload);
    }
  }

  async getMe() { return this.request("/me"); }
  async getServer(serverId) { assertUuid(serverId, "Yapper server ID"); return this.request("/servers/" + serverId); }
  async getServers() { return this.request("/servers"); }
  async getRoles(serverId) { assertUuid(serverId); return unwrapList(await this.request("/servers/" + serverId + "/roles"), "roles"); }
  async getMember(serverId, userId) {
    assertUuid(serverId); assertUuid(userId);
    return this.request("/servers/" + serverId + "/members/" + userId);
  }
  async getMembers(serverId, { limit = 500, after = "" } = {}) {
    assertUuid(serverId);
    const params = new URLSearchParams({ limit: String(Math.min(Math.max(Number(limit) || 200, 1), 500)) });
    if (after) { assertUuid(after, "Yapper member cursor"); params.set("after", after); }
    return unwrapList(await this.request("/servers/" + serverId + "/members?" + params), "members");
  }
  async getChannels(serverId) {
    assertUuid(serverId);
    const result = await this.request("/servers/" + serverId + "/channels");
    return { channels: unwrapList(result, "channels"), categories: Array.isArray(result?.categories) ? result.categories : [] };
  }
  async createCategory(serverId, name) {
    const response = await this.request("/servers/" + serverId + "/categories", { method: "POST", body: { name }, retries: 6 });
    // Yapper documents the create response as { category: { id, name } }.
    return response?.category ?? response;
  }
  async deleteCategory(serverId, categoryId) {
    assertUuid(serverId, "Yapper server ID");
    assertUuid(categoryId, "Yapper category ID");
    try {
      return await this.request("/servers/" + serverId + "/categories/" + categoryId, {
        method: "DELETE", retries: 5, retryServerErrors: true,
      });
    } catch (error) {
      if (error?.status === 404) return { deleted: false, alreadyMissing: true };
      throw error;
    }
  }
  async createChannel(serverId, name, kind, categoryId) {
    // Yapper throttles bursts of channel creation. Keep requests serial and spaced,
    // and retry a 429 with Retry-After or bounded exponential backoff.
    if (this.hasCreatedChannel && this.channelCreateIntervalMs > 0) {
      await this.sleep(this.channelCreateIntervalMs);
    }
    this.hasCreatedChannel = true;
    const response = await this.request("/servers/" + serverId + "/channels", {
      method: "POST", body: { name, kind, category_id: categoryId }, retries: 6,
    });
    // Yapper documents the create response as { channel: { id, ... } }.
    return response?.channel ?? response;
  }
  async editChannel(channelId, config) {
    assertUuid(channelId, "Yapper channel ID");
    return this.request("/channels/" + channelId, {
      method: "PATCH", body: config, retries: 5, retryServerErrors: true,
    });
  }
  async deleteChannel(channelId) {
    assertUuid(channelId, "Yapper channel ID");
    if (this.hasDeletedChannel && this.channelDeleteIntervalMs > 0) {
      await this.sleep(this.channelDeleteIntervalMs);
    }
    this.hasDeletedChannel = true;
    try {
      return await this.request("/channels/" + channelId, {
        method: "DELETE", retries: 5, retryServerErrors: true,
      });
    } catch (error) {
      // A previous DELETE may have succeeded even when its gateway response was lost.
      if (error?.status === 404) return { deleted: false, alreadyMissing: true };
      throw error;
    }
  }
  async send(channelId, content, options = {}) {
    if (String(content ?? "").length > 2_000) throw new Error("Yapper messages are limited to 2,000 characters.");
    const body = { ...(content !== undefined && content !== null ? { content: String(content) } : {}), ...options };
    return this.request("/channels/" + channelId + "/messages", { method: "POST", body, retries: 0 });
  }
  async editMessage(channelId, messageId, body) {
    return this.request("/channels/" + channelId + "/messages/" + messageId, {
      method: "PATCH", body, retries: 4, retryServerErrors: true,
    });
  }
  async pinMessage(channelId, messageId) {
    assertUuid(channelId, "Yapper channel ID");
    assertUuid(messageId, "Yapper message ID");
    return this.request("/channels/" + channelId + "/messages/" + messageId + "/pin", {
      method: "PUT", body: {}, retries: 2, retryServerErrors: true,
    });
  }
  async openDm(userId) {
    assertUuid(userId);
    return this.request("/users/" + userId + "/dm", { method: "POST", body: {}, retries: 1 });
  }
  async dmSend(userId, content) {
    const channel = await this.openDm(userId);
    if (!UUID.test(channel?.channel_id ?? "")) throw new Error("Yapper did not return a valid DM channel.");
    return this.send(channel.channel_id, content);
  }
  async addRole(serverId, userId, roleId) {
    return this.request("/servers/" + serverId + "/members/" + userId + "/roles/" + roleId, { method: "PUT", body: {}, retries: 1 });
  }
  async removeRole(serverId, userId, roleId) {
    return this.request("/servers/" + serverId + "/members/" + userId + "/roles/" + roleId, { method: "DELETE", retries: 1 });
  }
  async timeout(serverId, userId, minutes, reason) {
    return this.request("/servers/" + serverId + "/timeouts", { method: "POST", body: { user_id: userId, minutes, reason } });
  }
  async kick(serverId, userId) {
    return this.request("/servers/" + serverId + "/kick", { method: "POST", body: { user_id: userId } });
  }
  async ban(serverId, userId) {
    return this.request("/servers/" + serverId + "/bans", { method: "POST", body: { user_id: userId } });
  }
  async unban(serverId, userId) {
    return this.request("/servers/" + serverId + "/bans/" + userId, { method: "DELETE" });
  }
  async callback(event, body) {
    if (!UUID.test(event?.id ?? "") || typeof event?.token !== "string" || event.token.length < 8) {
      throw new Error("Invalid Yapper interaction payload.");
    }
    return this.request("/interactions/" + event.id + "/" + encodeURIComponent(event.token) + "/callback", {
      method: "POST", body, retries: 0,
    });
  }
  async setCommands(commands) {
    if (!Array.isArray(commands) || commands.length > 50) throw new Error("Yapper supports at most 50 commands.");
    return this.request("/commands", { method: "PUT", body: { commands }, retries: 5, retryServerErrors: true });
  }
  async pollEvents(after, signal) {
    const params = new URLSearchParams({ after: String(after || "0"), wait: "25" });
    return this.request("/events?" + params, { timeoutMs: 31_000, signal, retries: 0 });
  }
}

export function assertUuid(value, label = "ID") {
  if (typeof value !== "string" || !UUID.test(value)) throw new Error(label + " must be a valid UUID.");
  return value;
}

export function unwrapList(value, key) {
  if (Array.isArray(value)) return value;
  if (Array.isArray(value?.[key])) return value[key];
  return [];
}
