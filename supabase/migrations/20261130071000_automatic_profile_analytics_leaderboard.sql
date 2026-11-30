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
