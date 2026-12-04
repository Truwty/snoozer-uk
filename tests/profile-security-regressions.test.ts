import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

const migration = readFileSync(
  new URL("../supabase/migrations/20261204082000_profile_media_moderation_discord_rate_limits.sql", import.meta.url),
  "utf8",
);

describe("public profile moderation and Discord abuse controls", () => {
  it("applies the central moderation predicate to public audio delivery", () => {
    const start = migration.indexOf("create or replace function public.get_published_profile_audio_object");
    const end = migration.indexOf("$function$;", start);
    expect(start).toBeGreaterThanOrEqual(0);
    expect(end).toBeGreaterThan(start);
    expect(migration.slice(start, end)).toContain("not snoozer.public_profile_blocked(p.id,p.owner_id)");
  });

  it("applies the central moderation predicate to public background video delivery", () => {
    const start = migration.indexOf("create or replace function public.get_published_profile_background_video_object");
    const end = migration.indexOf("$function$;", start);
    expect(start).toBeGreaterThanOrEqual(0);
    expect(end).toBeGreaterThan(start);
    expect(migration.slice(start, end)).toContain("not snoozer.public_profile_blocked(p.id,p.owner_id)");
  });

  it("gates public plan-tier lookups on the central profile block predicate", () => {
    const start = migration.indexOf("create or replace function public.published_effect_tier");
    const end = migration.indexOf("$function$;", start);
    expect(start).toBeGreaterThanOrEqual(0);
    expect(end).toBeGreaterThan(start);
    expect(migration.slice(start, end)).toContain("not snoozer.public_profile_blocked(p.id,p.owner_id)");
  });

  it("does not resolve custom domains for blocked or restricted profiles", () => {
    const start = migration.indexOf("create or replace function public.resolve_profile_domain");
    const end = migration.indexOf("$function$;", start);
    expect(start).toBeGreaterThanOrEqual(0);
    expect(end).toBeGreaterThan(start);
    expect(migration.slice(start, end)).toContain("not snoozer.public_profile_blocked(p.id,p.owner_id)");
  });

  it("gates public avatar and gallery object resolution without blocking owner previews", () => {
    const avatarStart = migration.indexOf("create or replace function public.published_avatar_scope");
    const avatarEnd = migration.indexOf("$function$;", avatarStart);
    const avatarBody = migration.slice(avatarStart, avatarEnd);
    expect(avatarBody).toContain("not snoozer.public_profile_blocked(p.id,p.owner_id)");

    const galleryStart = migration.indexOf("create or replace function public.gallery_object");
    const galleryEnd = migration.indexOf("$function$;", galleryStart);
    const galleryBody = migration.slice(galleryStart, galleryEnd);
    expect(galleryBody).toContain("not snoozer.public_profile_blocked(p.id,p.owner_id)");
    expect(galleryBody).toContain("p_name is null");
    expect(galleryBody).toContain("p.owner_id=p_owner");
  });

  it("does not expose Discord presence for blocked or restricted profiles", () => {
    const start = migration.indexOf("create or replace function public.discord_presence_public");
    const end = migration.indexOf("$function$;", start);
    expect(start).toBeGreaterThanOrEqual(0);
    expect(end).toBeGreaterThan(start);
    expect(migration.slice(start, end)).toContain("not snoozer.public_profile_blocked(p.id,p.owner_id)");
  });

  it("keeps the Creator request RPC bound to a linked profile and rate-limits by account", () => {
    expect(migration).toContain("create or replace function public.discord_bot_creator_request_limited");
    expect(migration).toContain("i.provider='discord'");
    expect(migration).toContain("p.owner_id=owner");
    expect(migration).toContain("pg_advisory_xact_lock(hashtextextended(owner::text,7442))");
    expect(migration).toContain("latest_request.created_at>now()-interval '7 days'");
    expect(migration).toContain("grant execute on function public.discord_bot_creator_request_limited(text,text,text)");
    expect(migration).toContain("to service_role;");
  });

  it("does not resolve aliases for moderated or restricted profiles", () => {
    const start = migration.indexOf("create or replace function public.resolve_profile_alias");
    const end = migration.indexOf("$function$;", start);
    expect(start).toBeGreaterThanOrEqual(0);
    expect(end).toBeGreaterThan(start);
    expect(migration.slice(start, end)).toContain("not snoozer.public_profile_blocked(p.id,p.owner_id)");
  });

  it("does not expose owner status for a blocked public profile", () => {
    const start = migration.indexOf("create or replace function public.is_owner_profile");
    const end = migration.indexOf("$function$;", start);
    expect(start).toBeGreaterThanOrEqual(0);
    expect(end).toBeGreaterThan(start);
    expect(migration.slice(start, end)).toContain("not snoozer.public_profile_blocked(p.id,p.owner_id)");
  });

  it("excludes individually hidden achievements from public holder statistics", () => {
    const start = migration.indexOf("create or replace function public.get_public_achievement_holder_stats");
    const end = migration.indexOf("$function$;", start);
    expect(start).toBeGreaterThanOrEqual(0);
    expect(end).toBeGreaterThan(start);
    expect(migration.slice(start, end)).toContain("a.is_public");
  });

  it("enforces the ticket cooldown inside the ticket-opening transaction", () => {
    const start = migration.indexOf("create or replace function public.discord_bot_open_ticket");
    const end = migration.indexOf("$$;", start);
    expect(start).toBeGreaterThanOrEqual(0);
    expect(end).toBeGreaterThan(start);
    const body = migration.slice(start, end);
    expect(body.indexOf("pg_advisory_xact_lock")).toBeGreaterThan(-1);
    expect(body.indexOf("latest_ticket.created_at>now()-interval '60 seconds'")).toBeGreaterThan(-1);
    expect(body.indexOf("latest_ticket.created_at>now()-interval '60 seconds'"))
      .toBeLessThan(body.indexOf("insert into snoozer.discord_bot_tickets"));
  });

  it("removes the unused PUBLIC execute grant from the private profile-retirement trigger", () => {
    expect(migration).toContain(
      "revoke all on function snoozer.retire_profile() from public,anon,authenticated",
    );
  });
});
