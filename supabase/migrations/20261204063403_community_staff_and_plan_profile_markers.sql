begin;

-- Profile recognition is informational only. It never grants a Snoozer role,
-- subscription, entitlement, permission, or payment benefit.

update snoozer.achievement_catalog
set name='Owner', description='The official owner of the Snoozer platform.', sort_order=1, updated_at=now()
where slug='owner';

update snoozer.achievement_catalog
set name='Snoozer Staff', description='A recognised member of the Snoozer team.', sort_order=2, updated_at=now()
where slug='staff';

update snoozer.achievement_catalog
set sort_order=40, updated_at=now()
where slug='premium-member';

insert into snoozer.achievement_catalog(
  slug,name,description,icon_key,category,rarity,subject_scope,award_mode,
  metric_key,target_value,window_days,is_shop_item,shop_enabled,enabled,sort_order,metadata
)
values
  ('staff-admin','Snoozer Admin','Leads Snoozer operations, platform decisions and community direction.','crown','identity','mythic','account','manual',null,null,0,false,false,true,3,'{"community_role_key":"admin"}'::jsonb),
  ('staff-senior-moderator','Senior Moderator','Handles serious moderation cases, escalations and moderator oversight.','shield-check','identity','mythic','account','manual',null,null,0,false,false,true,4,'{"community_role_key":"senior_moderator"}'::jsonb),
  ('staff-moderator','Moderator','Keeps the Snoozer community safe, fair and welcoming.','shield','identity','legendary','account','manual',null,null,0,false,false,true,5,'{"community_role_key":"moderator"}'::jsonb),
  ('staff-community-manager','Community Manager','Looks after Snoozer community operations, engagement and member experience.','users-round','identity','legendary','account','manual',null,null,0,false,false,true,6,'{"community_role_key":"community_manager"}'::jsonb),
  ('staff-support-manager','Support Manager','Leads the Snoozer support process and helps resolve escalated support cases.','handshake','identity','legendary','account','manual',null,null,0,false,false,true,7,'{"community_role_key":"support_manager"}'::jsonb),
  ('staff-support-team','Support Team','Helps Snoozer members with account, profile and service support.','ticket','identity','legendary','account','manual',null,null,0,false,false,true,8,'{"community_role_key":"support_team"}'::jsonb),
  ('staff-ticket-support','Ticket Support','Handles and resolves member support tickets for Snoozer.','message-square','identity','legendary','account','manual',null,null,0,false,false,true,9,'{"community_role_key":"ticket_support"}'::jsonb),
  ('staff-developer','Snoozer Developer','Builds, maintains and improves Snoozer code and infrastructure.','code','identity','mythic','account','manual',null,null,0,false,false,true,10,'{"community_role_key":"developer"}'::jsonb),
  ('staff-event-host','Event Host','Organises and hosts official Snoozer community events.','calendar-star','identity','epic','account','manual',null,null,0,false,false,true,11,'{"community_role_key":"event_host"}'::jsonb),
  ('staff-community-helper','Community Helper','Helps members find their way around Snoozer and the community.','hand-heart','identity','epic','account','manual',null,null,0,false,false,true,12,'{"community_role_key":"community_helper"}'::jsonb),
  ('plan-plus','Snoozer Plus','Snoozer Plus plan recognition. Plan access is checked separately against active account entitlements.','sparkle','identity','uncommon','account','manual',null,null,0,false,false,true,20,'{"plan_key":"plus"}'::jsonb),
  ('plan-pro','Snoozer Pro','Snoozer Pro plan recognition. Plan access is checked separately against active account entitlements.','gem','identity','rare','account','manual',null,null,0,false,false,true,21,'{"plan_key":"pro"}'::jsonb),
  ('plan-studio','Snoozer Studio','Snoozer Studio plan recognition. Plan access is checked separately against active account entitlements.','palette','identity','epic','account','manual',null,null,0,false,false,true,22,'{"plan_key":"studio"}'::jsonb)
on conflict(slug) do update set
  name=excluded.name,
  description=excluded.description,
  icon_key=excluded.icon_key,
  category=excluded.category,
  rarity=excluded.rarity,
  subject_scope=excluded.subject_scope,
  award_mode=excluded.award_mode,
  metric_key=null,
  target_value=null,
  window_days=0,
  is_shop_item=false,
  shop_enabled=false,
  enabled=true,
  sort_order=excluded.sort_order,
  metadata=excluded.metadata,
  updated_at=now();

create table snoozer.community_staff_role_memberships (
  provider text not null check (provider in ('discord','yapper')),
  owner_id uuid not null references auth.users(id) on delete cascade,
  role_key text not null check (role_key in (
    'admin','senior_moderator','moderator','community_manager','support_manager',
    'support_team','ticket_support','developer','event_host','community_helper'
  )),
  synced_at timestamptz not null default now(),
  primary key(provider,owner_id,role_key)
);
create index community_staff_role_memberships_owner
  on snoozer.community_staff_role_memberships(owner_id,role_key);
alter table snoozer.community_staff_role_memberships enable row level security;
revoke all on snoozer.community_staff_role_memberships from public,anon,authenticated,service_role;

create or replace function snoozer.reconcile_community_staff_role_awards(p_owner uuid)
returns integer
language plpgsql
security definer
set search_path = ''
as $function$
declare
  definition record;
  has_role boolean;
  is_owner boolean;
  changed integer := 0;
begin
  if p_owner is null then return 0; end if;
  select exists(
    select 1 from snoozer.achievement_awards a
    where a.owner_id=p_owner and a.profile_id is null
      and a.achievement_slug='owner' and a.revoked_at is null
  ) into is_owner;

  for definition in
    select c.slug,c.metadata->>'community_role_key' as role_key
    from snoozer.achievement_catalog c
    where c.enabled and c.metadata ? 'community_role_key'
    order by c.sort_order,c.slug
  loop
    select is_owner or exists(
      select 1 from snoozer.community_staff_role_memberships m
      where m.owner_id=p_owner and m.role_key=definition.role_key
    ) into has_role;

    if has_role then
      insert into snoozer.achievement_awards(
        owner_id,profile_id,achievement_slug,award_source,awarded_by,
        award_reason,is_public,awarded_at,revoked_at,revoked_by,revocation_reason
      ) values(
        p_owner,null,definition.slug,
        case when is_owner then 'owner' else 'automatic' end,
        case when is_owner then p_owner else null end,
        case when is_owner then 'Permanent recognition for the Snoozer owner account; no staff permissions are granted by this icon.'
          else 'Verified current Snoozer Discord or Yapper staff role.' end,
        true,now(),null,null,null
      )
      on conflict(owner_id,achievement_slug) where profile_id is null do update set
        award_source=case when is_owner or snoozer.achievement_awards.award_source='owner' then 'owner' else 'automatic' end,
        awarded_by=case when is_owner then p_owner else snoozer.achievement_awards.awarded_by end,
        award_reason=case when is_owner then 'Permanent recognition for the Snoozer owner account; no staff permissions are granted by this icon.'
          else 'Verified current Snoozer Discord or Yapper staff role.' end,
        is_public=true,
        awarded_at=case when snoozer.achievement_awards.revoked_at is null
          then snoozer.achievement_awards.awarded_at else now() end,
        revoked_at=null,revoked_by=null,revocation_reason=null;
      changed:=changed+1;
    else
      update snoozer.achievement_awards
      set revoked_at=coalesce(revoked_at,now()),
          revoked_by=null,
          revocation_reason='The linked Discord and Yapper accounts no longer hold this Snoozer role.'
      where owner_id=p_owner and profile_id is null
        and achievement_slug=definition.slug and revoked_at is null;
      if found then changed:=changed+1; end if;
    end if;
  end loop;

  has_role:=is_owner or exists(
    select 1 from snoozer.community_staff_role_memberships m where m.owner_id=p_owner
  );
  if has_role then
    insert into snoozer.achievement_awards(
      owner_id,profile_id,achievement_slug,award_source,awarded_by,
      award_reason,is_public,awarded_at
    ) values(
      p_owner,null,'staff',case when is_owner then 'owner' else 'automatic' end,
      case when is_owner then p_owner else null end,
      case when is_owner then 'Permanent recognition for the Snoozer owner account.'
        else 'Verified current Snoozer Discord or Yapper staff role.' end,
      true,now()
    )
    on conflict(owner_id,achievement_slug) where profile_id is null do update set
      award_source=case when is_owner or snoozer.achievement_awards.award_source='owner' then 'owner' else 'automatic' end,
      awarded_by=case when is_owner then p_owner else snoozer.achievement_awards.awarded_by end,
      award_reason=case when is_owner then 'Permanent recognition for the Snoozer owner account.'
        else 'Verified current Snoozer Discord or Yapper staff role.' end,
      is_public=true,
      awarded_at=case when snoozer.achievement_awards.revoked_at is null
        then snoozer.achievement_awards.awarded_at else now() end,
      revoked_at=null,revoked_by=null,revocation_reason=null;
    changed:=changed+1;
  else
    update snoozer.achievement_awards
    set revoked_at=coalesce(revoked_at,now()),revoked_by=null,
        revocation_reason='The linked Discord and Yapper accounts no longer hold a Snoozer staff role.'
    where owner_id=p_owner and profile_id is null
      and achievement_slug='staff' and revoked_at is null;
    if found then changed:=changed+1; end if;
  end if;
  return changed;
end
$function$;

create or replace function public.community_role_achievement_targets(p_provider text)
returns table(external_user_id text)
language plpgsql
stable
security definer
set search_path = ''
as $function$
begin
  if p_provider='discord' then
    return query
      select distinct i.provider_id
      from auth.identities i
      where i.provider='discord' and i.provider_id ~ '^[1-9][0-9]{16,19}$'
      order by i.provider_id;
  elsif p_provider='yapper' then
    return query
      select distinct y.yapper_user_id
      from snoozer.yapper_auth_identities y
      where y.yapper_user_id ~ '^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$'
      order by y.yapper_user_id;
  else
    raise exception 'Unsupported community role provider' using errcode='22023';
  end if;
end
$function$;

create or replace function public.community_role_achievement_sync(
  p_provider text,p_external_user_id text,p_role_ids text[]
)
returns integer
language plpgsql
security definer
set search_path = ''
as $function$
declare
  target_owner uuid;
  role_count integer := 0;
begin
  if p_provider is null or p_provider not in ('discord','yapper') or p_external_user_id is null
    or coalesce(array_length(p_role_ids,1),0)>100
    or exists(select 1 from unnest(coalesce(p_role_ids,'{}'::text[])) role_id
      where role_id is null or char_length(role_id)>128) then
    raise exception 'Invalid community role synchronisation input' using errcode='22023';
  end if;

  if p_provider='discord' then
    if p_external_user_id !~ '^[1-9][0-9]{16,19}$' then
      raise exception 'Invalid Discord member ID' using errcode='22023';
    end if;
    select i.user_id into target_owner
    from auth.identities i
    where i.provider='discord' and i.provider_id=p_external_user_id
    order by i.created_at desc limit 1;
  else
    if p_external_user_id !~ '^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$' then
      raise exception 'Invalid Yapper member ID' using errcode='22023';
    end if;
    select y.user_id into target_owner
    from snoozer.yapper_auth_identities y
    where y.yapper_user_id=p_external_user_id
    limit 1;
  end if;
  if target_owner is null then return 0; end if;

  delete from snoozer.community_staff_role_memberships
  where provider=p_provider and owner_id=target_owner;

  if p_provider='discord' then
    insert into snoozer.community_staff_role_memberships(provider,owner_id,role_key)
    select p_provider,target_owner,c.metadata->>'community_role_key'
    from snoozer.achievement_catalog c
    where c.enabled and c.metadata ? 'community_role_key'
      and exists(
        select 1 from snoozer.discord_bot_resources r
        where r.resource_type='role'
          and r.resource_key=('role_'||(c.metadata->>'community_role_key'))
          and r.discord_id=any(coalesce(p_role_ids,'{}'::text[]))
      )
    on conflict(provider,owner_id,role_key) do update set synced_at=now();
  else
    insert into snoozer.community_staff_role_memberships(provider,owner_id,role_key)
    select p_provider,target_owner,c.metadata->>'community_role_key'
    from snoozer.achievement_catalog c
    where c.enabled and c.metadata ? 'community_role_key'
      and exists(
        select 1 from snoozer.yapper_bot_resources r
        where r.resource_type='role'
          and r.resource_key='role_'||c.metadata->>'community_role_key'
          and r.external_id=any(coalesce(p_role_ids,'{}'::text[]))
      )
    on conflict(provider,owner_id,role_key) do update set synced_at=now();
  end if;

  select count(*) into role_count
  from snoozer.community_staff_role_memberships m
  where m.owner_id=target_owner;
  perform snoozer.reconcile_community_staff_role_awards(target_owner);
  return role_count;
end
$function$;

create or replace function snoozer.community_discord_identity_role_cleanup()
returns trigger
language plpgsql
security definer
set search_path = ''
as $function$
begin
  if old.provider='discord' then
    delete from snoozer.community_staff_role_memberships
    where provider='discord' and owner_id=old.user_id;
    perform snoozer.reconcile_community_staff_role_awards(old.user_id);
  end if;
  return old;
end
$function$;

create trigger community_discord_identity_role_cleanup
after delete on auth.identities
for each row execute function snoozer.community_discord_identity_role_cleanup();

create or replace function snoozer.community_yapper_identity_role_cleanup()
returns trigger
language plpgsql
security definer
set search_path = ''
as $function$
begin
  delete from snoozer.community_staff_role_memberships
  where provider='yapper' and owner_id=old.user_id;
  perform snoozer.reconcile_community_staff_role_awards(old.user_id);
  return old;
end
$function$;

create trigger community_yapper_identity_role_cleanup
after delete on snoozer.yapper_auth_identities
for each row execute function snoozer.community_yapper_identity_role_cleanup();

create or replace function snoozer.reconcile_plan_achievement_awards(p_owner uuid)
returns integer
language plpgsql
security definer
set search_path = ''
as $function$
declare
  definition record;
  is_owner boolean;
  active_plan boolean;
  changed integer := 0;
begin
  if p_owner is null then return 0; end if;
  select exists(
    select 1 from snoozer.achievement_awards a
    where a.owner_id=p_owner and a.profile_id is null
      and a.achievement_slug='owner' and a.revoked_at is null
  ) into is_owner;

  for definition in
    select c.slug,c.metadata->>'plan_key' as plan_key
    from snoozer.achievement_catalog c
    where c.enabled and c.metadata ? 'plan_key'
    order by c.sort_order,c.slug
  loop
    select is_owner or exists(
      select 1 from snoozer.entitlement_grants e
      where e.owner_id=p_owner
        and e.plan=definition.plan_key
        and e.revoked_at is null
        and e.starts_at<=now()
        and e.expires_at>now()
        and not e.payment_held
    ) into active_plan;

    if active_plan then
      insert into snoozer.achievement_awards(
        owner_id,profile_id,achievement_slug,award_source,awarded_by,
        award_reason,is_public,awarded_at
      ) values(
        p_owner,null,definition.slug,
        case when is_owner then 'owner' else 'automatic' end,
        case when is_owner then p_owner else null end,
        'Snoozer plan recognition only; subscription access is controlled by active entitlement records.',
        true,now()
      )
      on conflict(owner_id,achievement_slug) where profile_id is null do update set
        award_source=case when is_owner or snoozer.achievement_awards.award_source='owner' then 'owner' else 'automatic' end,
        awarded_by=case when is_owner then p_owner else snoozer.achievement_awards.awarded_by end,
        award_reason='Snoozer plan recognition only; subscription access is controlled by active entitlement records.',
        is_public=true,
        awarded_at=case when snoozer.achievement_awards.revoked_at is null
          then snoozer.achievement_awards.awarded_at else now() end,
        revoked_at=null,revoked_by=null,revocation_reason=null;
      changed:=changed+1;
    else
      update snoozer.achievement_awards
      set revoked_at=coalesce(revoked_at,now()),
          revoked_by=null,
          revocation_reason='The matching Snoozer plan entitlement is no longer active.'
      where owner_id=p_owner and profile_id is null
        and achievement_slug=definition.slug and revoked_at is null;
      if found then changed:=changed+1; end if;
    end if;
  end loop;
  return changed;
end
$function$;

create or replace function snoozer.plan_achievement_entitlement_trigger()
returns trigger
language plpgsql
security definer
set search_path = ''
as $function$
begin
  if tg_op='DELETE' then
    perform snoozer.reconcile_plan_achievement_awards(old.owner_id);
    return old;
  end if;
  if tg_op='UPDATE' and old.owner_id is distinct from new.owner_id then
    perform snoozer.reconcile_plan_achievement_awards(old.owner_id);
  end if;
  perform snoozer.reconcile_plan_achievement_awards(new.owner_id);
  return new;
end
$function$;

create trigger community_plan_achievement_refresh
after insert or update or delete on snoozer.entitlement_grants
for each row execute function snoozer.plan_achievement_entitlement_trigger();

revoke all on function snoozer.reconcile_community_staff_role_awards(uuid),
  snoozer.community_discord_identity_role_cleanup(),
  snoozer.community_yapper_identity_role_cleanup(),
  snoozer.reconcile_plan_achievement_awards(uuid),
  snoozer.plan_achievement_entitlement_trigger()
from public,anon,authenticated,service_role;

revoke all on function public.community_role_achievement_targets(text),
  public.community_role_achievement_sync(text,text,text[])
from public,anon,authenticated,service_role;

grant execute on function public.community_role_achievement_targets(text),
  public.community_role_achievement_sync(text,text,text[])
to service_role;

-- Pin staff/owner icons first; plans follow them; shop and activity cosmetics stay later.
create or replace function public.get_public_profile_achievements(p_username text)
returns jsonb
language sql
stable
security definer
set search_path = ''
as $function$
  select coalesce(jsonb_agg(jsonb_build_object(
    'slug',a.achievement_slug,'name',c.name,'description',c.description,
    'iconKey',c.icon_key,'category',c.category,'rarity',c.rarity,
    'awardedAt',a.awarded_at
  ) order by c.sort_order,a.awarded_at,a.achievement_slug),'[]'::jsonb)
  from snoozer.profiles p
  join snoozer.achievement_awards a on a.owner_id=p.owner_id
    and (a.profile_id is null or a.profile_id=p.id)
  join snoozer.achievement_catalog c on c.slug=a.achievement_slug and c.enabled
  where p.username=public.resolve_public_address(p_username)
    and p.published_revision is not null
    and not snoozer.public_profile_blocked(p.id,p.owner_id)
    and a.is_public and a.revoked_at is null
    and (
      c.metadata->>'plan_key' is null
      or exists(
        select 1 from snoozer.achievement_awards owner_award
        where owner_award.owner_id=p.owner_id and owner_award.profile_id is null
          and owner_award.achievement_slug='owner' and owner_award.revoked_at is null
      )
      or exists(
        select 1 from snoozer.entitlement_grants e
        where e.owner_id=p.owner_id
          and e.plan=c.metadata->>'plan_key'
          and e.revoked_at is null
          and e.starts_at<=now()
          and e.expires_at>now()
          and not e.payment_held
      )
    )
$function$;

revoke all on function public.get_public_profile_achievements(text) from public,anon,authenticated,service_role;
grant execute on function public.get_public_profile_achievements(text) to service_role;

do $block$
declare
  owner_account_id uuid;
  target_id uuid;
  item record;
begin
  select p.owner_id into owner_account_id
  from snoozer.profiles p
  where p.username='truwty'
  order by p.updated_at desc
  limit 1;

  if owner_account_id is not null then
    -- Permanent account-owner recognition is visual only. It does not assign
    -- Discord/Yapper permissions or Plus/Pro/Studio subscription entitlements.
    for item in
      select c.slug from snoozer.achievement_catalog c
      where c.slug in (
        'owner','staff',
        'staff-admin','staff-senior-moderator','staff-moderator','staff-community-manager',
        'staff-support-manager','staff-support-team','staff-ticket-support','staff-developer',
        'staff-event-host','staff-community-helper',
        'plan-plus','plan-pro','plan-studio'
      )
      and c.enabled
    loop
      insert into snoozer.achievement_awards(
        owner_id,profile_id,achievement_slug,award_source,awarded_by,
        award_reason,is_public,awarded_at,revoked_at,revoked_by,revocation_reason
      ) values(
        owner_account_id,null,item.slug,'owner',owner_account_id,
        'Permanent recognition marker for the official Snoozer owner account; no plan entitlement or staff permission is granted by this icon.',
        true,now(),null,null,null
      )
      on conflict(owner_id,achievement_slug) where profile_id is null do update set
        award_source='owner',awarded_by=owner_account_id,
        award_reason='Permanent recognition marker for the official Snoozer owner account; no plan entitlement or staff permission is granted by this icon.',
        is_public=true,
        awarded_at=case when snoozer.achievement_awards.revoked_at is null
          then snoozer.achievement_awards.awarded_at else now() end,
        revoked_at=null,revoked_by=null,revocation_reason=null;
    end loop;
    perform snoozer.reconcile_community_staff_role_awards(owner_account_id);
    perform snoozer.reconcile_plan_achievement_awards(owner_account_id);
  end if;

  for target_id in
    select distinct e.owner_id from snoozer.entitlement_grants e
  loop
    perform snoozer.reconcile_plan_achievement_awards(target_id);
  end loop;
end
$block$;

comment on table snoozer.community_staff_role_memberships is
  'Private service-synchronised snapshots of verified Snoozer Discord/Yapper staff role memberships.';

notify pgrst,'reload schema';

commit;

