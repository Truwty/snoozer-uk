const DEFAULT_TIMEOUT_MS = 8_000;

export class YapperStore {
  constructor(config, dependencies = {}) {
    this.url = String(config.url ?? "").replace(/\/+$/, "");
    this.key = String(config.serviceKey ?? "");
    this.fetcher = dependencies.fetcher ?? globalThis.fetch;
    this.timeoutMs = dependencies.timeoutMs ?? DEFAULT_TIMEOUT_MS;
    if (!/^https:\/\/[a-z0-9.-]+$/i.test(this.url) || !this.key) {
      throw new Error("Yapper storage is not configured. Check NEXT_PUBLIC_SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY.");
    }
  }

  async rpc(name, args = {}) {
    const allowedCommunityRpc = new Set([
      "community_announcement_create_service",
      "community_announcement_delivery_claim",
      "community_announcement_delivery_finish",
      "community_notification_preference_set_from_provider",
      "community_notification_preference_baseline_targets",
      "community_notification_sync_claim",
      "community_notification_sync_finish",
      "community_role_achievement_targets",
      "community_role_achievement_sync",
      "owner_community_dispatch_claim",
      "owner_community_dispatch_finish",
    ]);
    if (!/^yapper_bot_[a-z0-9_]{1,90}$/.test(name) && !allowedCommunityRpc.has(name)) {
      throw new Error("Invalid Yapper storage RPC.");
    }
    const response = await this.fetcher(this.url + "/rest/v1/rpc/" + name, {
      method: "POST",
      headers: {
        apikey: this.key,
        Authorization: "Bearer " + this.key,
        "Content-Type": "application/json",
        Accept: "application/json",
        "Content-Profile": "public",
        "Accept-Profile": "public",
      },
      body: JSON.stringify(args),
      cache: "no-store",
      signal: AbortSignal.timeout(this.timeoutMs),
    });
    const raw = await response.text();
    if (!response.ok) {
      let payload = null;
      try { payload = raw ? JSON.parse(raw) : null; } catch { payload = { message: raw }; }
      const detail = [payload?.code, payload?.message, payload?.details, payload?.hint]
        .filter(value => typeof value === "string" && value.trim()).join(" · ")
        .replace(/[\u0000-\u001f\u007f]/g, " ").slice(0, 500);
      throw new Error("Yapper storage operation " + name + " failed with HTTP " + response.status + (detail ? " (" + detail + ")" : "") + ".");
    }
    if (!raw) return null;
    try { return JSON.parse(raw); } catch { throw new Error("Yapper storage returned invalid JSON for " + name + "."); }
  }

  getState(serverId) { return this.rpc("yapper_bot_state_get", { p_server_id: serverId }); }
  setState(serverId, botUserId, cursor, config = {}) {
    return this.rpc("yapper_bot_state_set", { p_server_id: serverId, p_bot_user_id: botUserId, p_event_cursor: String(cursor || "0"), p_config: config });
  }
  registerResources(serverId, resources) {
    return this.rpc("yapper_bot_register_resources", { p_server_id: serverId, p_resources: resources });
  }
  async getResources(serverId) {
    const rows = await this.rpc("yapper_bot_resources_get", { p_server_id: serverId });
    const map = Object.create(null);
    for (const row of Array.isArray(rows) ? rows : []) if (row?.resource_key && row?.external_id) map[row.resource_key] = row.external_id;
    return { rows: Array.isArray(rows) ? rows : [], map };
  }
  saveBackup(serverId, actorId, snapshot) {
    return this.rpc("yapper_bot_save_backup", { p_server_id: serverId, p_actor: actorId, p_snapshot: snapshot });
  }
  latestBackup(serverId) { return this.rpc("yapper_bot_latest_backup", { p_server_id: serverId }); }
  pruneBackups(serverId, keep = 30) { return this.rpc("yapper_bot_prune_backups", { p_server_id: serverId, p_keep: keep }); }
  eventSeen(eventId) { return this.rpc("yapper_bot_event_seen", { p_event_id: eventId }); }
  recordEvent(eventId, eventType) {
    return this.rpc("yapper_bot_record_event", { p_event_id: eventId, p_event_type: eventType });
  }
  openTicket(input) {
    return this.rpc("yapper_bot_open_ticket", {
      p_server_id: input.serverId, p_owner_id: input.ownerId, p_dm_channel_id: input.dmChannelId,
      p_category: input.category, p_subject: input.subject, p_details: input.details,
    });
  }
  ticketForOwner(serverId, ownerId) {
    return this.rpc("yapper_bot_ticket_for_owner", { p_server_id: serverId, p_owner_id: ownerId });
  }
  appendTicketMessage(ticketId, actorId, direction, content) {
    return this.rpc("yapper_bot_ticket_append_message", { p_ticket_id: ticketId, p_actor: actorId, p_direction: direction, p_content: content });
  }
  ticketAction(ticketId, actorId, action, payload = {}) {
    return this.rpc("yapper_bot_ticket_action", { p_ticket_id: ticketId, p_actor: actorId, p_action: action, p_payload: payload });
  }
  ticketQueue(serverId, limit = 50) {
    return this.rpc("yapper_bot_ticket_queue", { p_server_id: serverId, p_limit: limit });
  }
  createCase(input) {
    return this.rpc("yapper_bot_create_case", {
      p_server_id: input.serverId, p_target: input.targetId, p_moderator: input.moderatorId,
      p_action: input.action, p_reason: input.reason, p_duration_minutes: input.durationMinutes ?? null,
    });
  }
  caseHistory(serverId, targetId, limit = 25) {
    return this.rpc("yapper_bot_case_history", { p_server_id: serverId, p_target: targetId, p_limit: limit });
  }
  createAppeal(caseId, appellantId, reason) {
    return this.rpc("yapper_bot_create_appeal", { p_case_id: caseId, p_appellant: appellantId, p_reason: reason });
  }
  appealQueue(limit = 25) { return this.rpc("yapper_bot_appeal_queue", { p_limit: limit }); }
  reviewAppeal(appealId, reviewerId, decision, response = null) {
    return this.rpc("yapper_bot_review_appeal", { p_appeal_id: appealId, p_reviewer: reviewerId, p_decision: decision, p_response: response });
  }
  createSubmission(input) {
    return this.rpc("yapper_bot_create_submission", {
      p_server_id: input.serverId, p_kind: input.kind, p_author: input.authorId,
      p_title: input.title, p_body: input.body, p_metadata: input.metadata ?? {},
    });
  }
  setSubmissionMessage(id, channelId, messageId) {
    return this.rpc("yapper_bot_set_submission_message", { p_id: id, p_channel_id: channelId, p_message_id: messageId });
  }
  voteSubmission(id, voterId, choice) {
    return this.rpc("yapper_bot_submission_vote", { p_id: id, p_voter: voterId, p_choice: choice });
  }
  claimAnnouncements(serverId, limit = 5) {
    return this.rpc("yapper_bot_announcement_claim", { p_server_id: serverId, p_limit: limit });
  }
  finishAnnouncement(id, success, error = null) {
    return this.rpc("yapper_bot_announcement_finish", { p_id: id, p_success: success, p_error: error });
  }
  claimOwnerCommunityDispatches(platform, serverId, limit = 5) {
    return this.rpc("owner_community_dispatch_claim", { p_platform: platform, p_server_id: serverId, p_limit: limit });
  }
  finishOwnerCommunityDispatch(id, success, providerMessageId = null, error = null) {
    return this.rpc("owner_community_dispatch_finish", {
      p_id: id, p_success: success, p_provider_message_id: providerMessageId, p_error: error,
    });
  }
  createCommunityAnnouncement(input) {
    return this.rpc("community_announcement_create_service", {
      p_category:input.category,p_title:input.title,p_body:input.body,
      p_priority:input.priority??"normal",p_source:input.source??"yapper",
      p_source_actor_id:input.sourceActorId??null,p_source_event_key:input.sourceEventKey??null,
      p_destinations:input.destinations??["website","discord","yapper"],
      p_scheduled_at:input.scheduledAt??null,
    });
  }
  claimCommunityAnnouncementDeliveries(provider="yapper",limit=5) {
    return this.rpc("community_announcement_delivery_claim", { p_provider:provider,p_limit:limit });
  }
  finishCommunityAnnouncementDelivery(id,success,messageId=null,error=null) {
    return this.rpc("community_announcement_delivery_finish", {
      p_id:id,p_success:success,p_provider_message_id:messageId,p_error:error,
    });
  }
  communityRoleAchievementTargets(provider="yapper") {
    if (!["discord","yapper"].includes(provider)) throw new Error("Invalid community role provider.");
    return this.rpc("community_role_achievement_targets", { p_provider:provider });
  }
  communityRoleAchievementSync(provider,externalUserId,roleIds=[]) {
    if (!["discord","yapper"].includes(provider) || !Array.isArray(roleIds) || roleIds.length>100) {
      throw new Error("Invalid community role synchronisation input.");
    }
    return this.rpc("community_role_achievement_sync", {
      p_provider:provider,p_external_user_id:externalUserId,p_role_ids:roleIds,
    });
  }
  setCommunityPreferenceFromProvider(provider,externalUserId,category,enabled) {
    return this.rpc("community_notification_preference_set_from_provider", {
      p_provider:provider,p_external_user_id:externalUserId,p_category:category,p_enabled:enabled,
    });
  }
  communityNotificationPreferenceBaselineTargets(provider="yapper",limit=100) {
    return this.rpc("community_notification_preference_baseline_targets", { p_provider:provider,p_limit:limit });
  }
  claimCommunityPreferenceSync(provider="yapper",limit=10) {
    return this.rpc("community_notification_sync_claim", { p_provider:provider,p_limit:limit });
  }
  finishCommunityPreferenceSync(id,success,error=null) {
    return this.rpc("community_notification_sync_finish", { p_id:id,p_success:success,p_error:error });
  }

}
