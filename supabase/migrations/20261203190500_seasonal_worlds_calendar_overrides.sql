begin;

-- Seasonal event configuration is private. Public pages receive only the six
-- event identifiers, effective dates and enabled state through a narrow RPC.
create table snoozer.seasonal_event_overrides (
  event_id text not null check (event_id in (
    'new-year','valentines','halloween','thanksgiving','anniversary','christmas'
  )),
  season_year integer not null check (season_year between 2024 and 2100),
  enabled boolean not null default true,
  start_date date not null,
  end_date date not null,
  updated_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  primary key (event_id, season_year),
  check (end_date >= start_date),
  check (end_date - start_date between 0 and 44),
  check (start_date >= make_date(season_year,1,1)),
  check (end_date <= make_date(season_year + 1,1,31))
);

create index seasonal_event_overrides_dates_idx
  on snoozer.seasonal_event_overrides(start_date,end_date)
  where enabled = true;

alter table snoozer.seasonal_event_overrides enable row level security;
revoke all on table snoozer.seasonal_event_overrides
  from public,anon,authenticated,service_role;

create or replace function public.get_seasonal_event_overrides(
  p_from_year integer,
  p_to_year integer
)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $function$
begin
  if p_from_year is null or p_to_year is null
    or p_from_year < 2024 or p_to_year > 2100
    or p_to_year < p_from_year or p_to_year - p_from_year > 4 then
    raise exception 'Invalid seasonal calendar range' using errcode='22023';
  end if;

  return coalesce((
    select jsonb_agg(jsonb_build_object(
      'eventId',o.event_id,
      'seasonYear',o.season_year,
      'enabled',o.enabled,
      'startDate',o.start_date,
      'endDate',o.end_date
    ) order by o.start_date,o.event_id)
    from snoozer.seasonal_event_overrides o
    where o.season_year between p_from_year and p_to_year
  ),'[]'::jsonb);
end
$function$;

create or replace function public.owner_seasonal_overrides_snapshot()
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $function$
declare
  actor uuid := snoozer.admin_actor(false);
begin
  return coalesce((
    select jsonb_agg(jsonb_build_object(
      'eventId',o.event_id,
      'seasonYear',o.season_year,
      'enabled',o.enabled,
      'startDate',o.start_date,
      'endDate',o.end_date,
      'updatedAt',o.updated_at
    ) order by o.season_year,o.start_date,o.event_id)
    from snoozer.seasonal_event_overrides o
    where o.season_year between
      extract(year from now() at time zone 'Europe/London')::integer - 1
      and extract(year from now() at time zone 'Europe/London')::integer + 3
  ),'[]'::jsonb);
end
$function$;

create or replace function public.owner_set_seasonal_event_override(
  p_event_id text,
  p_season_year integer,
  p_enabled boolean,
  p_start_date date,
  p_end_date date,
  p_reason text
)
returns boolean
language plpgsql
security definer
set search_path = ''
as $function$
declare
  actor uuid := snoozer.admin_actor(true);
  before_state jsonb;
  after_state jsonb;
begin
  if p_event_id not in ('new-year','valentines','halloween','thanksgiving','anniversary','christmas')
    or p_season_year not between 2024 and 2100
    or p_enabled is null
    or p_start_date is null or p_end_date is null
    or p_end_date < p_start_date
    or p_end_date - p_start_date not between 0 and 44
    or p_start_date < make_date(p_season_year,1,1)
    or p_end_date > make_date(p_season_year + 1,1,31)
    or char_length(btrim(coalesce(p_reason,''))) not between 8 and 500 then
    raise exception 'Invalid seasonal event override' using errcode='22023';
  end if;

  select to_jsonb(o) into before_state
  from snoozer.seasonal_event_overrides o
  where o.event_id=p_event_id and o.season_year=p_season_year
  for update;

  insert into snoozer.seasonal_event_overrides(
    event_id,season_year,enabled,start_date,end_date,updated_by,updated_at
  ) values (
    p_event_id,p_season_year,p_enabled,p_start_date,p_end_date,actor,now()
  )
  on conflict(event_id,season_year) do update set
    enabled=excluded.enabled,
    start_date=excluded.start_date,
    end_date=excluded.end_date,
    updated_by=excluded.updated_by,
    updated_at=now();

  select to_jsonb(o) into after_state
  from snoozer.seasonal_event_overrides o
  where o.event_id=p_event_id and o.season_year=p_season_year;

  insert into snoozer.admin_audit_events(actor_id,target_id,action,reason,details)
  values(actor,actor,'seasonal.event_override.set',btrim(p_reason),
    jsonb_build_object(
      'event_id',p_event_id,
      'season_year',p_season_year,
      'before',before_state,
      'after',after_state
    ));
  return true;
end
$function$;

create or replace function public.owner_clear_seasonal_event_override(
  p_event_id text,
  p_season_year integer,
  p_reason text
)
returns boolean
language plpgsql
security definer
set search_path = ''
as $function$
declare
  actor uuid := snoozer.admin_actor(true);
  prior_state jsonb;
begin
  if p_event_id not in ('new-year','valentines','halloween','thanksgiving','anniversary','christmas')
    or p_season_year not between 2024 and 2100
    or char_length(btrim(coalesce(p_reason,''))) not between 8 and 500 then
    raise exception 'Invalid seasonal override reset' using errcode='22023';
  end if;

  select to_jsonb(o) into prior_state
  from snoozer.seasonal_event_overrides o
  where o.event_id=p_event_id and o.season_year=p_season_year
  for update;

  if prior_state is null then return true; end if;

  delete from snoozer.seasonal_event_overrides
  where event_id=p_event_id and season_year=p_season_year;

  insert into snoozer.admin_audit_events(actor_id,target_id,action,reason,details)
  values(actor,actor,'seasonal.event_override.cleared',btrim(p_reason),
    jsonb_build_object('event_id',p_event_id,'season_year',p_season_year,'before',prior_state));
  return true;
end
$function$;

revoke all on function public.get_seasonal_event_overrides(integer,integer)
  from public,anon,authenticated,service_role;
revoke all on function public.owner_seasonal_overrides_snapshot()
  from public,anon,authenticated,service_role;
revoke all on function public.owner_set_seasonal_event_override(text,integer,boolean,date,date,text)
  from public,anon,authenticated,service_role;
revoke all on function public.owner_clear_seasonal_event_override(text,integer,text)
  from public,anon,authenticated,service_role;

grant execute on function public.get_seasonal_event_overrides(integer,integer)
  to anon,authenticated;
grant execute on function public.owner_seasonal_overrides_snapshot(),
  public.owner_set_seasonal_event_override(text,integer,boolean,date,date,text),
  public.owner_clear_seasonal_event_override(text,integer,text)
  to authenticated;

comment on table snoozer.seasonal_event_overrides is
  'Owner-managed annual seasonal event date/enabled overrides. Public access is only through a bounded, read-only JSON RPC.';

commit;
