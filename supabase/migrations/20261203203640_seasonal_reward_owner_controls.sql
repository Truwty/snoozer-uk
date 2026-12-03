begin;

create or replace function public.owner_get_seasonal_admin_data()
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $function$
declare actor uuid := snoozer.admin_actor(true);
begin
  return jsonb_build_object(
    'campaigns',coalesce((
      select jsonb_agg(jsonb_build_object(
        'id',c.id,'event_id',c.event_id,'event_year',c.event_year,'title',c.title,
        'tagline',c.tagline,'start_date',c.start_date,'end_date',c.end_date,
        'status',c.status,'enabled',c.enabled,'assets',c.assets,'updated_at',c.updated_at
      ) order by c.start_date desc,c.event_id)
      from snoozer.seasonal_campaigns c
      where c.event_year between extract(year from (now() at time zone 'Europe/London'))::integer-1
        and extract(year from (now() at time zone 'Europe/London'))::integer+2
    ),'[]'::jsonb),
    'override',(
      select jsonb_build_object(
        'id',o.id,'override_mode',o.override_mode,'event_id',o.event_id,
        'starts_at',o.starts_at,'ends_at',o.ends_at,'reason',o.reason,'created_at',o.created_at
      )
      from snoozer.seasonal_event_overrides o
      where o.revoked_at is null and o.starts_at<=now() and o.ends_at>now()
      order by o.created_at desc limit 1
    ),
    'cosmetic_count',(select count(*) from snoozer.achievement_catalog c
      where c.metadata->>'family'='seasonal' and c.enabled),
    'promotion_count',(select count(*) from snoozer.seasonal_promotions p
      where p.status in ('review_required','approved','active','paused')),
    'challenge_count',(select count(*) from snoozer.seasonal_challenges ch where ch.enabled),
    'challenges',coalesce((
      select jsonb_agg(jsonb_build_object(
        'id',ch.id,'event_id',c.event_id,'event_year',c.event_year,
        'slug',ch.slug,'title',ch.title,'description',ch.description,
        'challenge_type',ch.challenge_type,'required_count',ch.required_count,
        'points_reward',ch.points_reward,'reward_cosmetic_slug',ch.reward_cosmetic_slug,
        'starts_at',ch.starts_at,'ends_at',ch.ends_at,'enabled',ch.enabled,
        'sort_order',ch.sort_order
      ) order by c.start_date desc,ch.sort_order,ch.slug)
      from snoozer.seasonal_challenges ch
      join snoozer.seasonal_campaigns c on c.id=ch.campaign_id
      where c.event_year between extract(year from (now() at time zone 'Europe/London'))::integer-1
        and extract(year from (now() at time zone 'Europe/London'))::integer+2
    ),'[]'::jsonb),
    'daily_rewards',coalesce((
      select jsonb_agg(jsonb_build_object(
        'id',d.id,'event_id',c.event_id,'event_year',c.event_year,
        'day_index',d.day_index,'claim_date',d.claim_date,
        'title',d.title,'description',d.description,
        'points_reward',d.points_reward,'reward_cosmetic_slug',d.reward_cosmetic_slug,
        'enabled',d.enabled
      ) order by c.start_date desc,d.day_index)
      from snoozer.seasonal_daily_rewards d
      join snoozer.seasonal_campaigns c on c.id=d.campaign_id
      where c.event_year between extract(year from (now() at time zone 'Europe/London'))::integer-1
        and extract(year from (now() at time zone 'Europe/London'))::integer+2
    ),'[]'::jsonb)
  );
end
$function$;

create or replace function public.owner_set_seasonal_challenge(
  p_event_id text,p_event_year integer,p_slug text,p_title text,p_description text,
  p_challenge_type text,p_required_count integer,p_points_reward integer,
  p_reward_cosmetic_slug text,p_starts_at timestamptz,p_ends_at timestamptz,
  p_enabled boolean,p_sort_order integer,p_reason text
)
returns boolean
language plpgsql
security definer
set search_path = ''
as $function$
declare
  actor uuid := snoozer.admin_actor(true);
  campaign snoozer.seasonal_campaigns;
  challenge_id uuid;
begin
  if p_event_id is null or p_event_id not in ('new-year','valentines','halloween','thanksgiving','anniversary','christmas')
    or p_event_year is null or p_event_year not between 2020 and 2200
    or p_slug is null or p_slug !~ '^[a-z][a-z0-9-]{1,63}$'
    or p_title is null or char_length(btrim(p_title)) not between 3 and 100
    or p_description is null or char_length(btrim(p_description)) not between 10 and 240
    or p_challenge_type is null or p_challenge_type not in ('visit_days','profile_collection','community_milestone')
    or p_required_count is null or p_required_count not between 1 and 1000000
    or p_points_reward is null or p_points_reward not between 0 and 10000
    or p_starts_at is null or p_ends_at is null or p_ends_at<=p_starts_at
    or p_enabled is null or p_sort_order is null or p_sort_order not between -100000 and 100000
    or p_reason is null or char_length(btrim(p_reason)) not between 8 and 500 then
    raise exception 'Invalid seasonal challenge configuration' using errcode='22023';
  end if;

  select * into campaign from snoozer.seasonal_campaigns c
    where c.event_id=p_event_id and c.event_year=p_event_year and c.enabled
    for update;
  if not found then
    raise exception 'Seasonal campaign not found' using errcode='22023';
  end if;
  if p_starts_at < campaign.start_date::timestamp at time zone 'Europe/London'
    or p_ends_at > (campaign.end_date+1)::timestamp at time zone 'Europe/London' then
    raise exception 'Challenge dates must fit within the seasonal campaign' using errcode='22023';
  end if;
  if p_challenge_type='visit_days' and p_required_count>campaign.end_date-campaign.start_date+1 then
    raise exception 'Visit-day requirement exceeds the campaign length' using errcode='22023';
  end if;
  if p_reward_cosmetic_slug is not null and not exists(
    select 1 from snoozer.achievement_catalog a
    where a.slug=p_reward_cosmetic_slug and a.enabled and a.award_mode='cosmetic'
      and a.metadata->>'season'=p_event_id
  ) then
    raise exception 'Reward must be an enabled cosmetic from this season' using errcode='22023';
  end if;

  insert into snoozer.seasonal_challenges(
    campaign_id,slug,title,description,challenge_type,required_count,points_reward,
    reward_cosmetic_slug,starts_at,ends_at,enabled,sort_order,created_by,updated_at
  ) values(
    campaign.id,btrim(p_slug),btrim(p_title),btrim(p_description),p_challenge_type,
    p_required_count,p_points_reward,p_reward_cosmetic_slug,p_starts_at,p_ends_at,
    p_enabled,p_sort_order,actor,now()
  )
  on conflict(campaign_id,slug) do update set
    title=excluded.title,description=excluded.description,
    challenge_type=excluded.challenge_type,required_count=excluded.required_count,
    points_reward=excluded.points_reward,reward_cosmetic_slug=excluded.reward_cosmetic_slug,
    starts_at=excluded.starts_at,ends_at=excluded.ends_at,enabled=excluded.enabled,
    sort_order=excluded.sort_order,updated_at=now()
  returning id into challenge_id;

  insert into snoozer.admin_audit_events(actor_id,target_id,action,reason,details)
  values(actor,challenge_id,'seasonal.challenge_changed',btrim(p_reason),
    jsonb_build_object('event_id',p_event_id,'event_year',p_event_year,'slug',p_slug,
      'challenge_type',p_challenge_type,'required_count',p_required_count,
      'points_reward',p_points_reward,'reward_cosmetic_slug',p_reward_cosmetic_slug,
      'enabled',p_enabled));
  return true;
end
$function$;

create or replace function public.owner_set_seasonal_daily_reward(
  p_event_id text,p_event_year integer,p_day_index integer,p_claim_date date,
  p_title text,p_description text,p_points_reward integer,p_reward_cosmetic_slug text,
  p_enabled boolean,p_reason text
)
returns boolean
language plpgsql
security definer
set search_path = ''
as $function$
declare
  actor uuid := snoozer.admin_actor(true);
  campaign snoozer.seasonal_campaigns;
  reward_id uuid;
begin
  if p_event_id is null or p_event_id not in ('new-year','valentines','halloween','thanksgiving','anniversary','christmas')
    or p_event_year is null or p_event_year not between 2020 and 2200
    or p_day_index is null or p_day_index not between 1 and 31 or p_claim_date is null
    or p_title is null or char_length(btrim(p_title)) not between 3 and 100
    or p_description is null or char_length(p_description)>240
    or p_points_reward is null or p_points_reward not between 0 and 10000
    or (p_points_reward=0 and p_reward_cosmetic_slug is null)
    or p_enabled is null
    or p_reason is null or char_length(btrim(p_reason)) not between 8 and 500 then
    raise exception 'Invalid seasonal daily reward configuration' using errcode='22023';
  end if;

  select * into campaign from snoozer.seasonal_campaigns c
    where c.event_id=p_event_id and c.event_year=p_event_year and c.enabled
    for update;
  if not found or p_claim_date<campaign.start_date or p_claim_date>campaign.end_date
    or p_day_index<>(p_claim_date-campaign.start_date+1) then
    raise exception 'Daily reward date must match its campaign day' using errcode='22023';
  end if;
  if p_reward_cosmetic_slug is not null and not exists(
    select 1 from snoozer.achievement_catalog a
    where a.slug=p_reward_cosmetic_slug and a.enabled and a.award_mode='cosmetic'
      and a.metadata->>'season'=p_event_id
  ) then
    raise exception 'Reward must be an enabled cosmetic from this season' using errcode='22023';
  end if;

  insert into snoozer.seasonal_daily_rewards(
    campaign_id,day_index,claim_date,title,description,points_reward,
    reward_cosmetic_slug,enabled,created_by,updated_by,updated_at
  ) values(
    campaign.id,p_day_index,p_claim_date,btrim(p_title),btrim(p_description),
    p_points_reward,p_reward_cosmetic_slug,p_enabled,actor,actor,now()
  )
  on conflict(campaign_id,day_index) do update set
    claim_date=excluded.claim_date,title=excluded.title,description=excluded.description,
    points_reward=excluded.points_reward,reward_cosmetic_slug=excluded.reward_cosmetic_slug,
    enabled=excluded.enabled,updated_by=actor,updated_at=now()
  returning id into reward_id;

  insert into snoozer.admin_audit_events(actor_id,target_id,action,reason,details)
  values(actor,reward_id,'seasonal.daily_reward_changed',btrim(p_reason),
    jsonb_build_object('event_id',p_event_id,'event_year',p_event_year,
      'day_index',p_day_index,'claim_date',p_claim_date,'points_reward',p_points_reward,
      'reward_cosmetic_slug',p_reward_cosmetic_slug,'enabled',p_enabled));
  return true;
end
$function$;

create or replace function public.owner_set_seasonal_challenge_progress(
  p_challenge_id uuid,p_owner_id uuid,p_progress integer,p_reason text
)
returns boolean
language plpgsql
security definer
set search_path = ''
as $function$
declare
  actor uuid := snoozer.admin_actor(true);
  challenge snoozer.seasonal_challenges;
begin
  if p_challenge_id is null or p_owner_id is null or p_progress is null
    or p_progress not between 0 and 1000000
    or p_reason is null or char_length(btrim(p_reason)) not between 8 and 500 then
    raise exception 'Invalid challenge progress change' using errcode='22023';
  end if;

  select * into challenge from snoozer.seasonal_challenges ch
    where ch.id=p_challenge_id and ch.challenge_type='community_milestone'
    for update;
  if not found or p_progress>challenge.required_count then
    raise exception 'Only bounded community milestone progress can be changed' using errcode='22023';
  end if;

  insert into snoozer.seasonal_challenge_progress(
    challenge_id,owner_id,progress,completed_at,updated_at
  ) values(
    challenge.id,p_owner_id,p_progress,
    case when p_progress>=challenge.required_count then now() else null end,now()
  )
  on conflict(challenge_id,owner_id) do update set
    progress=excluded.progress,
    completed_at=case
      when excluded.progress>=challenge.required_count
        then coalesce(snoozer.seasonal_challenge_progress.completed_at,now())
      else null
    end,
    updated_at=now();

  insert into snoozer.admin_audit_events(actor_id,target_id,action,reason,details)
  values(actor,p_owner_id,'seasonal.community_milestone_progress',btrim(p_reason),
    jsonb_build_object('challenge_id',p_challenge_id,'progress',p_progress));
  return true;
end
$function$;

revoke all on function public.owner_get_seasonal_admin_data(),
  public.owner_set_seasonal_challenge(text,integer,text,text,text,text,integer,integer,text,timestamptz,timestamptz,boolean,integer,text),
  public.owner_set_seasonal_daily_reward(text,integer,integer,date,text,text,integer,text,boolean,text),
  public.owner_set_seasonal_challenge_progress(uuid,uuid,integer,text)
  from public,anon,authenticated,service_role;

grant execute on function public.owner_get_seasonal_admin_data(),
  public.owner_set_seasonal_challenge(text,integer,text,text,text,text,integer,integer,text,timestamptz,timestamptz,boolean,integer,text),
  public.owner_set_seasonal_daily_reward(text,integer,integer,date,text,text,integer,text,boolean,text),
  public.owner_set_seasonal_challenge_progress(uuid,uuid,integer,text)
  to authenticated;

commit;
