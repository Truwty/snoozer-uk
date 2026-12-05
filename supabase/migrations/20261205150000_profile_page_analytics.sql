begin;

create table snoozer.profile_page_view_days (
  profile_id uuid not null references snoozer.profiles(id) on delete cascade,
  page_id uuid not null references snoozer.profile_pages(id) on delete cascade,
  day date not null,
  views integer not null default 0 check (views between 0 and 10000),
  clicks integer not null default 0 check (clicks between 0 and 10000),
  primary key(profile_id,page_id,day)
);

create table snoozer.profile_page_view_receipts (
  profile_id uuid not null,
  page_id uuid not null,
  day date not null,
  event_id uuid not null,
  kind text not null check(kind in ('view','click')),
  primary key(profile_id,page_id,day,event_id,kind),
  foreign key(profile_id,page_id,day)
    references snoozer.profile_page_view_days(profile_id,page_id,day) on delete cascade
);

alter table snoozer.profile_page_view_days enable row level security;
alter table snoozer.profile_page_view_receipts enable row level security;
revoke all on snoozer.profile_page_view_days,snoozer.profile_page_view_receipts
  from public,anon,authenticated,service_role;

create index profile_page_view_days_retention_idx
  on snoozer.profile_page_view_days(day);
create index profile_page_view_days_page_day_idx
  on snoozer.profile_page_view_days(profile_id,page_id,day desc);

create or replace function public.record_profile_page_event(
  p_username text,p_page uuid,p_event uuid,p_kind text,p_actor uuid,
  p_position integer default null,p_url text default null,
  p_source text default 'direct',p_campaign uuid default null,p_device text default 'unknown'
)
returns void
language plpgsql security definer
set search_path = ''
as $function$
declare
  target uuid;
  owner uuid;
  root_revision integer;
  page_revision integer;
  content jsonb;
  keep_days integer;
  utc_day date := (now() at time zone 'UTC')::date;
begin
  if p_event is null or p_page is null or p_kind not in ('view','click') then return; end if;
  if p_source not in ('direct','search','social','video','developer','email','other')
    or p_device not in ('mobile','tablet','desktop','unknown') then return; end if;

  select p.id,p.owner_id,p.published_revision,v.revision,v.content
    into target,owner,root_revision,page_revision,content
  from snoozer.profiles p
  join snoozer.profile_pages page_row on page_row.profile_id=p.id
  join snoozer.published_profile_pages v
    on v.page_id=page_row.id and v.revision=page_row.published_revision
  where p.username=p_username and p.published_revision is not null
    and not snoozer.public_profile_blocked(p.id,p.owner_id)
    and page_row.id=p_page and page_row.published_revision is not null
  limit 1;
  if target is null or owner=p_actor then return; end if;

  if p_kind='click' and not exists(
    select 1
    from jsonb_array_elements(coalesce(content->'links','[]'::jsonb))
      with ordinality as item(value,ordinality)
    where item.ordinality=p_position
      and item.value->>'url'=p_url
      and coalesce(item.value->>'hidden','false')<>'true'
  ) then return; end if;

  select (e.plan).analytics_days into keep_days
  from snoozer.effective_plan(owner) e;
  if keep_days is null or keep_days<=0 then return; end if;

  delete from snoozer.profile_page_view_days
  where profile_id=target and day<=utc_day-keep_days;
  insert into snoozer.profile_page_view_days(profile_id,page_id,day)
  values(target,p_page,utc_day) on conflict do nothing;

  perform 1 from snoozer.profile_page_view_days
  where profile_id=target and page_id=p_page and day=utc_day
    and case when p_kind='view' then views<10000 else clicks<10000 end
  for update;
  if not found then return; end if;

  insert into snoozer.profile_page_view_receipts(profile_id,page_id,day,event_id,kind)
    values(target,p_page,utc_day,p_event,p_kind) on conflict do nothing;
  if not found then return; end if;

  update snoozer.profile_page_view_days
  set views=views+case when p_kind='view' then 1 else 0 end,
      clicks=clicks+case when p_kind='click' then 1 else 0 end
  where profile_id=target and page_id=p_page and day=utc_day;

  -- Keep profile-wide analytics and the existing leaderboard inclusive of
  -- visits to every published subpage. Page clicks count toward the profile
  -- total, but their individual labels remain in the page-specific view.
  if p_kind='view' then
    perform public.record_profile_event_with_browser(
      p_username,p_event,'view',p_actor,null,null,p_source,p_campaign,p_device,null
    );
  else
    delete from snoozer.profile_view_days
      where profile_id=target and day<=utc_day-keep_days;
    insert into snoozer.profile_view_days(profile_id,day)
      values(target,utc_day) on conflict do nothing;
    perform 1 from snoozer.profile_view_days
      where profile_id=target and day=utc_day and clicks<10000
      for update;
    if found then
      insert into snoozer.profile_view_receipts(profile_id,day,event_id,kind)
        values(target,utc_day,p_event,'click') on conflict do nothing;
      if found then
        update snoozer.profile_view_days set clicks=clicks+1
        where profile_id=target and day=utc_day;
      end if;
    end if;
  end if;
end
$function$;

create or replace function public.get_my_profile_pages_analytics(p_profile uuid)
returns jsonb
language plpgsql stable security definer
set search_path = ''
as $function$
declare
  actor uuid := snoozer.verified_user();
  retention integer;
  result jsonb;
begin
  if not exists(select 1 from snoozer.profiles where id=p_profile and owner_id=actor) then
    raise exception 'Profile not found' using errcode='42501';
  end if;
  select (e.plan).analytics_days into retention from snoozer.effective_plan(actor) e;
  select coalesce(jsonb_agg(jsonb_build_object(
    'pageId',page_row.id,
    'views',coalesce(t.views,0),
    'clicks',coalesce(t.clicks,0),
    'retentionDays',retention
  ) order by page_row.sort_order,page_row.created_at),'[]'::jsonb)
  into result
  from snoozer.profile_pages page_row
  left join lateral (
    select sum(d.views)::integer as views,sum(d.clicks)::integer as clicks
    from snoozer.profile_page_view_days d
    where d.profile_id=p_profile and d.page_id=page_row.id
      and d.day>(now() at time zone 'UTC')::date-retention
  ) t on true
  where page_row.profile_id=p_profile and page_row.owner_id=actor;
  return result;
end
$function$;

revoke all on function public.record_profile_page_event(text,uuid,uuid,text,uuid,integer,text,text,uuid,text)
  from public,anon,authenticated,service_role;
grant execute on function public.record_profile_page_event(text,uuid,uuid,text,uuid,integer,text,text,uuid,text)
  to service_role;

revoke all on function public.get_my_profile_pages_analytics(uuid)
  from public,anon,authenticated,service_role;
grant execute on function public.get_my_profile_pages_analytics(uuid) to authenticated;

notify pgrst,'reload schema';
commit;
