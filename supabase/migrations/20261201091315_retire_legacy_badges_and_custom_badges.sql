begin;

-- Preserve existing official award rows as private migration history.
-- The legacy catalogue is disabled after its old award triggers are removed.

-- Public profile snapshots no longer expose the legacy badge payload.
create or replace function public.get_published_profile(p_name text)
returns jsonb
language sql
stable
security definer
set search_path = ''
as $function$
  select snoozer.profile_snapshot(p.id, p.published_revision, true)
    || case
      when snoozer.ready_profile_domain(p.id) is not null
        then jsonb_build_object('custom_domain', snoozer.ready_profile_domain(p.id))
      when snoozer.profile_domain_candidate(p.id) is not null
        then jsonb_build_object('domain_renewal', snoozer.profile_domain_candidate(p.id))
      else '{}'::jsonb
    end
  from snoozer.profiles p
  where p.username = public.resolve_public_address(p_name)
    and p.published_revision is not null
    and not snoozer.public_profile_blocked(p.id, p.owner_id)
$function$;

revoke all on function public.get_published_profile(text)
  from public, anon, authenticated, service_role;
grant execute on function public.get_published_profile(text) to anon, authenticated;

-- The legacy public badge aggregator is no longer part of profile delivery.
drop function if exists snoozer.public_profile_badges(uuid);

-- Remove all legacy award triggers. The previous implementation ran
-- milestone recalculation on ordinary profile, link, gallery, view, discovery,
-- domain and Discord changes, plus separate Owner and Image Host award paths.
drop trigger if exists badges_profiles_refresh on snoozer.profiles;
drop trigger if exists badges_links_refresh on snoozer.links;
drop trigger if exists badges_sections_refresh on snoozer.sections;
drop trigger if exists badges_gallery_refresh on snoozer.gallery_items;
drop trigger if exists badges_views_refresh on snoozer.profile_view_leaderboard;
drop trigger if exists badges_discovery_refresh on snoozer.profile_discovery_settings;
drop trigger if exists badges_discord_refresh on snoozer.discord_presence_settings;
drop trigger if exists badges_domains_refresh on snoozer.profile_domains;
drop trigger if exists badges_clicks_refresh on snoozer.profile_view_days;

drop trigger if exists badges_owner_profiles_grant on snoozer.profiles;
drop trigger if exists badges_owner_profiles_insert_grant on snoozer.profiles;
drop trigger if exists badges_owner_profiles_owner_change_grant on snoozer.profiles;
drop trigger if exists badges_owner_assignment_grant on snoozer.platform_owners;
drop trigger if exists badges_owner_assignment_insert_grant on snoozer.platform_owners;
drop trigger if exists badges_owner_assignment_owner_change_grant on snoozer.platform_owners;
drop trigger if exists badges_owner_catalog_insert_grant on snoozer.badge_catalog;
drop trigger if exists badges_owner_catalog_enable_grant on snoozer.badge_catalog;

drop trigger if exists image_host_purchase_badges_refresh on snoozer.image_host_purchases;
drop trigger if exists image_host_new_profile_badge_refresh on snoozer.profiles;

update snoozer.badge_catalog set enabled = false;

-- Remove the legacy refresh and Owner-grant APIs. The award tables remain as
-- private historical source data; no old path can create or expose awards.
drop function if exists public.refresh_my_profile_badges();
drop function if exists public.get_my_profile_badges(uuid);
drop function if exists public.set_my_profile_badge_visibility(uuid, text[]);
drop function if exists public.owner_badge_catalog();
drop function if exists public.owner_profile_badges(uuid);
drop function if exists public.owner_award_profile_badge(uuid, text, text, text, text, text, text, text);
drop function if exists public.owner_revoke_profile_badge(uuid, text);

drop function if exists snoozer.grant_owner_badges_after_profile_change();
drop function if exists snoozer.grant_owner_badges_after_owner_change();
drop function if exists snoozer.grant_owner_badges_after_catalog_change();
drop function if exists snoozer.grant_owner_profile_badges(uuid);
drop function if exists snoozer.refresh_profile_badges_trigger();
drop function if exists snoozer.award_profile_milestones(uuid);

-- Image Host remains a valid purchase entitlement, but no longer participates
-- in the retired badge programme.
drop function if exists snoozer.refresh_image_host_badges_after_change();
drop function if exists snoozer.refresh_image_host_badges_for_new_profile();
drop function if exists snoozer.refresh_image_host_profile_badges(uuid);

-- Homepage upload totals no longer include the retired user-created badge bucket.
-- Keep the established invoker security and service-role-only grants unchanged.
create or replace function public.get_public_homepage_stats()
returns jsonb
language sql
stable
security invoker
set search_path = pg_catalog, public, snoozer, auth, storage
as $function$
  select jsonb_build_object(
    'members', (
      select count(*)::bigint
      from auth.users u
      where u.email_confirmed_at is not null
    ),
    'profiles', (
      select count(distinct pp.profile_id)::bigint
      from snoozer.published_profiles pp
      join snoozer.profiles p
        on p.id = pp.profile_id
       and p.published_revision = pp.revision
    ),
    'views', (
      select coalesce(sum(l.total_views), 0)::bigint
      from snoozer.profile_view_leaderboard l
    ),
    'uploads', (
      select count(*)::bigint
      from storage.objects o
      where o.bucket_id in (
        'avatar-images',
        'gallery-images',
        'profile-audio',
        'profile-background-videos'
      )
    )
  );
$function$;

-- Remove the user-created badge feature and its private artwork API entirely.
drop function if exists public.list_my_custom_badges(uuid);
drop function if exists public.create_my_custom_badge(uuid, text, text, text, text);
drop function if exists public.set_my_custom_badge_visibility(uuid, uuid[]);
drop function if exists public.delete_my_custom_badge(uuid, uuid);
drop function if exists public.update_my_custom_badge(uuid, uuid, text, text, text, text);
drop function if exists public.set_my_custom_badge_artwork(uuid, uuid, uuid);
drop function if exists public.profile_badge_artwork(uuid);

-- Supabase Storage owns its metadata tables and rejects direct SQL DELETEs.
-- The audited production preflight found this private bucket contains zero
-- objects. Keep the empty bucket private and inaccessible; final bucket removal
-- must use the authenticated Storage API after this migration is deployed.
drop table if exists snoozer.custom_profile_badges;

-- Stop exposing the retired custom-badge quota in the account-plan API.
-- Keep the deprecated physical field in snoozer.plan_versions for now:
-- snoozer.effective_plan returns that composite row type and is used by
-- unrelated plan/entitlement functions. Removing the attribute safely requires
-- a separate plan-record type migration, not this badge retirement.
update snoozer.plan_versions set custom_badges = 0 where custom_badges <> 0;
create or replace function public.get_my_plan()
returns jsonb
language sql
stable
security definer
set search_path = ''
as $function$
  with actor as materialized (
    select snoozer.verified_user() as id
  )
  select jsonb_build_object(
    'plan', p.plan,
    'version', p.version,
    'quotas', jsonb_build_object(
      'profiles', p.profiles,
      'links', p.links,
      'mediaBytes', p.media_bytes,
      'domains', p.domains,
      'aliases', p.aliases,
      'analyticsDays', p.analytics_days,
      'teamSeats', p.team_seats
    ),
    'capabilities', jsonb_build_object(
      'premiumLayouts', p.premium_layouts,
      'advancedEffects', p.advanced_effects,
      'scheduledPublishing', p.scheduled_publishing,
      'abTesting', p.ab_testing,
      'removeBranding', p.remove_branding,
      'advancedSeo', p.advanced_seo,
      'prioritySupport', p.priority_support,
      'apiAccess', p.api_access
    ),
    'expiresAt', e.expires_at,
    'usage', jsonb_build_object(
      'publishedProfiles', (
        select count(*) from snoozer.profiles
        where owner_id = actor.id and published_revision is not null
      ),
      'draftLinks', (
        select count(*) from snoozer.links where owner_id = actor.id
      ),
      'mediaBytes', coalesce((
        select sum(snoozer.retained_media_bytes(media_scope))
        from snoozer.profiles where owner_id = actor.id
      ), 0)
    )
  )
  from actor
  cross join lateral snoozer.effective_plan(actor.id) e
  cross join lateral (select (e.plan).*) p
$function$;

revoke all on function public.get_my_plan()
  from public, anon, authenticated, service_role;
grant execute on function public.get_my_plan() to authenticated;


-- Keep the established non-badge account archive contents while removing the
-- retired custom badge collection from the archive response.
create or replace function public.my_extended_account_archive()
returns jsonb
language sql
stable
security definer
set search_path = ''
as $function$
  select public.my_extended_account_archive_pre_custom_badges()
$function$;

revoke all on function public.my_extended_account_archive()
  from public, anon, authenticated, service_role;
grant execute on function public.my_extended_account_archive() to authenticated;

commit;
