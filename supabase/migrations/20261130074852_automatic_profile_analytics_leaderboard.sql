begin;

-- Profile analytics are now automatic aggregate events. The leaderboard includes
-- every published, active and unrestricted profile; directory and SEO preferences
-- do not gate participation.
update snoozer.profile_discovery_settings
set leaderboard_enabled = true
where leaderboard_enabled is distinct from true;

alter table snoozer.profile_discovery_settings
  alter column leaderboard_enabled set default true;

-- New profiles retain the Discover and recommendation opt-outs, while leaderboard
-- participation is automatic from the first eligible view.
create or replace function snoozer.initialize_profile_discovery_settings()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  insert into snoozer.profile_discovery_settings(
    profile_id,directory_enabled,leaderboard_enabled,recommendations_enabled,category,tags,updated_at
  ) values (
    new.id,false,true,false,'other',array[]::text[],now()
  )
  on conflict(profile_id) do nothing;
  return new;
end
$$;

revoke all on function snoozer.initialize_profile_discovery_settings()
  from public,anon,authenticated,service_role;

-- Use a view/click-only writer for automatic analytics. It preserves the
-- existing publication, ownership, replay and daily-cap checks without adding
-- source, device, campaign or browser dimensions to new events.
create or replace function public.record_profile_event(p_username text, p_event uuid, p_kind text, p_actor uuid,
  p_position integer default null, p_url text default null)
returns void language plpgsql security definer set search_path = '' as $$
declare
  target uuid;
  owner uuid;
  published integer;
  keep_days integer;
  utc_day date := (now() at time zone 'UTC')::date;
begin
  if p_event is null or p_kind is null or p_kind not in ('view','click') then return; end if;
  select id, owner_id, published_revision into target, owner, published from snoozer.profiles
    where username = p_username and published_revision is not null for share;
  if target is null or owner = p_actor then return; end if;
  if p_kind = 'click' and not exists (
    select 1 from snoozer.published_links where profile_id = target and revision = published
      and position = p_position and url = p_url
  ) then return; end if;

  select (e.plan).analytics_days into keep_days from snoozer.effective_plan(owner) e;
  if keep_days is null or keep_days <= 0 then return; end if;
  delete from snoozer.profile_view_days where profile_id = target and day <= utc_day - keep_days;
  delete from snoozer.profile_view_receipts where profile_id = target and day < utc_day;
  -- Stop retaining legacy browser hashes for days earlier than today.
  delete from snoozer.profile_browser_days where profile_id = target and day < utc_day;

  insert into snoozer.profile_view_days(profile_id, day) values (target, utc_day)
    on conflict do nothing;
  perform 1 from snoozer.profile_view_days
    where profile_id = target and day = utc_day
      and case when p_kind = 'view' then views < 10000 else clicks < 10000 end for update;
  if not found then return; end if;

  insert into snoozer.profile_view_receipts(profile_id, day, event_id, kind)
    values (target, utc_day, p_event, p_kind) on conflict do nothing;
  if found then
    if p_kind = 'click' then
      insert into snoozer.profile_link_days(profile_id, day, revision, position, label, url, clicks)
        select target, utc_day, published, p_position, l.label, l.url, 1
        from snoozer.published_links l
        where l.profile_id = target and l.revision = published and l.position = p_position and l.url = p_url
        on conflict (profile_id, day, revision, position) do update
          set clicks = snoozer.profile_link_days.clicks + 1;
    end if;
    update snoozer.profile_view_days set views = views + case when p_kind = 'view' then 1 else 0 end,
      clicks = clicks + case when p_kind = 'click' then 1 else 0 end
      where profile_id = target and day = utc_day;
  end if;
end;
$$;

create or replace function public.get_views_leaderboard(p_period text default 'all')
returns table(username text, display_name text, avatar text, views bigint)
language plpgsql stable security definer set search_path = '' as $$
begin
  if p_period is null or p_period not in ('all','month') then
    raise exception 'Invalid leaderboard period' using errcode='22023';
  end if;

  return query
    select p.username,v.display_name,v.avatar::text,
      case when p_period='month' then t.month_views else t.total_views end
    from snoozer.profile_view_leaderboard t
    join snoozer.profiles p on p.id=t.profile_id
    join snoozer.published_profiles v on v.profile_id=p.id and v.revision=p.published_revision
    where p.published_revision is not null
      and v.activated_at is not null
      and not snoozer.public_profile_blocked(p.id,p.owner_id)
      and (case when p_period='month'
        then t.month_start=date_trunc('month',now() at time zone 'UTC')::date and t.month_views>0
        else t.total_views>0 end)
    order by 4 desc,p.username asc
    limit 50;
end
$$;

commit;
