begin;

alter table snoozer.seasonal_points_ledger
  drop constraint if exists seasonal_points_ledger_source_check;
alter table snoozer.seasonal_points_ledger
  add constraint seasonal_points_ledger_source_check
  check (source in ('challenge','daily_reward','owner_adjustment','reversal'));

create table if not exists snoozer.seasonal_activity_days (
  owner_id uuid not null references auth.users(id) on delete cascade,
  campaign_id uuid not null references snoozer.seasonal_campaigns(id) on delete restrict,
  activity_date date not null,
  recorded_at timestamptz not null default now(),
  primary key(owner_id,campaign_id,activity_date)
);
create index if not exists seasonal_activity_days_campaign_date_idx
  on snoozer.seasonal_activity_days(campaign_id,activity_date);

create table if not exists snoozer.seasonal_reward_claims (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references auth.users(id) on delete restrict,
  campaign_id uuid not null references snoozer.seasonal_campaigns(id) on delete restrict,
  challenge_id uuid not null references snoozer.seasonal_challenges(id) on delete restrict,
  points_awarded integer not null default 0 check (points_awarded between 0 and 10000),
  cosmetic_awarded_slug text references snoozer.achievement_catalog(slug) on delete restrict,
  claimed_at timestamptz not null default now(),
  unique(owner_id,challenge_id)
);
create index if not exists seasonal_reward_claims_owner_idx
  on snoozer.seasonal_reward_claims(owner_id,claimed_at desc);

create table if not exists snoozer.seasonal_daily_rewards (
  id uuid primary key default gen_random_uuid(),
  campaign_id uuid not null references snoozer.seasonal_campaigns(id) on delete restrict,
  day_index smallint not null check (day_index between 1 and 31),
  claim_date date not null,
  title text not null check (char_length(btrim(title)) between 3 and 100),
  description text not null default '' check (char_length(description)<=240),
  points_reward integer not null default 0 check (points_reward between 0 and 10000),
  reward_cosmetic_slug text references snoozer.achievement_catalog(slug) on delete restrict,
  enabled boolean not null default false,
  created_by uuid references auth.users(id) on delete set null,
  updated_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique(campaign_id,day_index),
  check (points_reward>0 or reward_cosmetic_slug is not null)
);
create index if not exists seasonal_daily_rewards_claim_date_idx
  on snoozer.seasonal_daily_rewards(campaign_id,claim_date,enabled);

create table if not exists snoozer.seasonal_daily_reward_claims (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references auth.users(id) on delete restrict,
  campaign_id uuid not null references snoozer.seasonal_campaigns(id) on delete restrict,
  daily_reward_id uuid not null references snoozer.seasonal_daily_rewards(id) on delete restrict,
  points_awarded integer not null default 0 check (points_awarded between 0 and 10000),
  cosmetic_awarded_slug text references snoozer.achievement_catalog(slug) on delete restrict,
  claimed_at timestamptz not null default now(),
  unique(owner_id,daily_reward_id)
);
create index if not exists seasonal_daily_reward_claims_owner_idx
  on snoozer.seasonal_daily_reward_claims(owner_id,claimed_at desc);

do $block$
declare table_name text;
begin
  foreach table_name in array array[
    'seasonal_activity_days','seasonal_reward_claims',
    'seasonal_daily_rewards','seasonal_daily_reward_claims'
  ] loop
    execute format('alter table snoozer.%I enable row level security',table_name);
    execute format('revoke all on snoozer.%I from public,anon,authenticated,service_role',table_name);
  end loop;
end
$block$;

create or replace function public.record_seasonal_daily_visit()
returns boolean
language plpgsql
security definer
set search_path = ''
as $function$
declare
  actor uuid := snoozer.verified_user();
  today date := (now() at time zone 'Europe/London')::date;
  campaign snoozer.seasonal_campaigns;
  challenge record;
  current_progress integer;
begin
  select * into campaign
  from snoozer.seasonal_campaigns c
  where c.enabled and c.status in ('scheduled','active')
    and c.start_date<=today and c.end_date>=today
  order by c.start_date desc
  limit 1;
  if not found then return false; end if;

  insert into snoozer.seasonal_activity_days(owner_id,campaign_id,activity_date)
  values(actor,campaign.id,today)
  on conflict(owner_id,campaign_id,activity_date) do nothing;
  if not found then return false; end if;

  select count(*)::integer into current_progress
  from snoozer.seasonal_activity_days d
  where d.owner_id=actor and d.campaign_id=campaign.id;

  for challenge in
    select ch.id,ch.required_count
    from snoozer.seasonal_challenges ch
    where ch.campaign_id=campaign.id and ch.enabled
      and ch.challenge_type='visit_days'
      and ch.starts_at<=now() and ch.ends_at>=now()
  loop
    insert into snoozer.seasonal_challenge_progress(
      challenge_id,owner_id,progress,completed_at,updated_at
    ) values(
      challenge.id,actor,current_progress,
      case when current_progress>=challenge.required_count then now() else null end,now()
    )
    on conflict(challenge_id,owner_id) do update set
      progress=excluded.progress,
      completed_at=case
        when excluded.progress>=challenge.required_count
          then coalesce(snoozer.seasonal_challenge_progress.completed_at,now())
        else snoozer.seasonal_challenge_progress.completed_at
      end,
      updated_at=now();
  end loop;
  return true;
end
$function$;

create or replace function public.get_my_seasonal_event_progress()
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $function$
declare
  actor uuid := snoozer.verified_user();
  today date := (now() at time zone 'Europe/London')::date;
  campaign snoozer.seasonal_campaigns;
begin
  select * into campaign
  from snoozer.seasonal_campaigns c
  where c.enabled and c.status in ('scheduled','active')
    and c.start_date<=today and c.end_date>=today
  order by c.start_date desc
  limit 1;

  if not found then
    return jsonb_build_object('campaign',null,'challenges','[]'::jsonb,'dailyRewards','[]'::jsonb,'points',0);
  end if;

  return jsonb_build_object(
    'campaign',jsonb_build_object(
      'eventId',campaign.event_id,'year',campaign.event_year,
      'title',campaign.title,'tagline',campaign.tagline,
      'startDate',campaign.start_date,'endDate',campaign.end_date
    ),
    'challenges',coalesce((
      select jsonb_agg(jsonb_build_object(
        'id',ch.id,'slug',ch.slug,'title',ch.title,'description',ch.description,
        'type',ch.challenge_type,'required',ch.required_count,
        'pointsReward',ch.points_reward,'rewardCosmeticSlug',ch.reward_cosmetic_slug,
        'progress',coalesce(pr.progress,0),'completedAt',pr.completed_at,
        'claimedAt',rc.claimed_at,
        'canClaim',pr.completed_at is not null and rc.id is null
      ) order by ch.sort_order,ch.title)
      from snoozer.seasonal_challenges ch
      left join snoozer.seasonal_challenge_progress pr
        on pr.challenge_id=ch.id and pr.owner_id=actor
      left join snoozer.seasonal_reward_claims rc
        on rc.challenge_id=ch.id and rc.owner_id=actor
      where ch.campaign_id=campaign.id and ch.enabled
        and ch.starts_at<=now() and ch.ends_at>=now()
    ),'[]'::jsonb),
    'dailyRewards',coalesce((
      select jsonb_agg(jsonb_build_object(
        'id',d.id,'dayIndex',d.day_index,'claimDate',d.claim_date,
        'title',d.title,'description',d.description,'pointsReward',d.points_reward,
        'rewardCosmeticSlug',d.reward_cosmetic_slug,
        'claimedAt',claim.claimed_at,
        'canClaim',d.claim_date=today and claim.id is null
      ) order by d.day_index)
      from snoozer.seasonal_daily_rewards d
      left join snoozer.seasonal_daily_reward_claims claim
        on claim.daily_reward_id=d.id and claim.owner_id=actor
      where d.campaign_id=campaign.id and d.enabled
    ),'[]'::jsonb),
    'points',coalesce((
      select sum(l.points_delta)::integer
      from snoozer.seasonal_points_ledger l
      where l.owner_id=actor and l.campaign_id=campaign.id
    ),0)
  );
end
$function$;

create or replace function public.claim_seasonal_challenge(p_challenge_id uuid)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $function$
declare
  actor uuid := snoozer.verified_user();
  challenge snoozer.seasonal_challenges;
  campaign snoozer.seasonal_campaigns;
  today date := (now() at time zone 'Europe/London')::date;
  verified_progress integer;
  claim_id uuid;
begin
  if p_challenge_id is null then
    raise exception 'Challenge required' using errcode='22023';
  end if;

  select * into challenge from snoozer.seasonal_challenges ch
    where ch.id=p_challenge_id for update;
  if not found or not challenge.enabled or challenge.starts_at>now() or challenge.ends_at<now() then
    raise exception 'Challenge is not currently available' using errcode='22023';
  end if;

  select * into campaign from snoozer.seasonal_campaigns c
    where c.id=challenge.campaign_id and c.enabled and c.status in ('scheduled','active')
      and c.start_date<=today and c.end_date>=today;
  if not found then
    raise exception 'Seasonal event is not active' using errcode='22023';
  end if;

  if challenge.challenge_type='visit_days' then
    select count(*)::integer into verified_progress
    from snoozer.seasonal_activity_days d
    where d.owner_id=actor and d.campaign_id=campaign.id;
  elsif challenge.challenge_type='profile_collection' then
    select count(*)::integer into verified_progress
    from snoozer.achievement_awards a
    join snoozer.achievement_catalog c on c.slug=a.achievement_slug
    where a.owner_id=actor and a.profile_id is null and a.revoked_at is null
      and c.metadata->>'season'=campaign.event_id;
  else
    select coalesce(pr.progress,0) into verified_progress
    from snoozer.seasonal_challenge_progress pr
    where pr.challenge_id=challenge.id and pr.owner_id=actor;
    verified_progress := coalesce(verified_progress,0);
  end if;

  insert into snoozer.seasonal_challenge_progress(
    challenge_id,owner_id,progress,completed_at,updated_at
  ) values(
    challenge.id,actor,verified_progress,
    case when verified_progress>=challenge.required_count then now() else null end,now()
  )
  on conflict(challenge_id,owner_id) do update set
    progress=excluded.progress,
    completed_at=case when excluded.progress>=challenge.required_count
      then coalesce(snoozer.seasonal_challenge_progress.completed_at,now())
      else null end,
    updated_at=now();

  if verified_progress<challenge.required_count then
    return jsonb_build_object(
      'claimed',false,'reason','requirements_not_met',
      'progress',verified_progress,'required',challenge.required_count
    );
  end if;

  insert into snoozer.seasonal_reward_claims(
    owner_id,campaign_id,challenge_id,points_awarded,cosmetic_awarded_slug
  ) values(actor,campaign.id,challenge.id,challenge.points_reward,challenge.reward_cosmetic_slug)
  on conflict(owner_id,challenge_id) do nothing
  returning id into claim_id;
  if claim_id is null then
    return jsonb_build_object('claimed',false,'reason','already_claimed');
  end if;

  if challenge.points_reward>0 then
    insert into snoozer.seasonal_points_ledger(
      owner_id,campaign_id,points_delta,source,source_reference,idempotency_key,reason
    ) values(
      actor,campaign.id,challenge.points_reward,'challenge',challenge.id::text,
      'challenge:'||challenge.id::text,'Completed seasonal challenge '||challenge.slug
    ) on conflict(owner_id,campaign_id,idempotency_key) do nothing;
  end if;

  if challenge.reward_cosmetic_slug is not null then
    if not exists(
      select 1 from snoozer.achievement_catalog ac
      where ac.slug=challenge.reward_cosmetic_slug and ac.enabled
        and ac.award_mode='cosmetic' and ac.metadata->>'season'=campaign.event_id
    ) then
      raise exception 'Configured seasonal cosmetic reward is not valid' using errcode='22023';
    end if;

    insert into snoozer.achievement_awards(
      owner_id,profile_id,achievement_slug,award_source,award_reason,source_event_id,is_public
    ) values(
      actor,null,challenge.reward_cosmetic_slug,'event',
      'Seasonal event challenge reward: '||challenge.slug,null,true
    ) on conflict(owner_id,achievement_slug) where profile_id is null do nothing;
  end if;

  update snoozer.seasonal_challenge_progress
    set claimed_at=now(),updated_at=now()
    where challenge_id=challenge.id and owner_id=actor;

  return jsonb_build_object(
    'claimed',true,'pointsAwarded',challenge.points_reward,
    'cosmeticAwarded',challenge.reward_cosmetic_slug
  );
end
$function$;

create or replace function public.claim_seasonal_daily_reward(p_daily_reward_id uuid)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $function$
declare
  actor uuid := snoozer.verified_user();
  reward snoozer.seasonal_daily_rewards;
  campaign snoozer.seasonal_campaigns;
  today date := (now() at time zone 'Europe/London')::date;
  claim_id uuid;
begin
  select * into reward from snoozer.seasonal_daily_rewards d
    where d.id=p_daily_reward_id for update;
  if not found or not reward.enabled or reward.claim_date<>today then
    raise exception 'Daily reward is not available today' using errcode='22023';
  end if;

  select * into campaign from snoozer.seasonal_campaigns c
    where c.id=reward.campaign_id and c.enabled and c.status in ('scheduled','active')
      and c.start_date<=today and c.end_date>=today;
  if not found then
    raise exception 'Seasonal event is not active' using errcode='22023';
  end if;

  insert into snoozer.seasonal_daily_reward_claims(
    owner_id,campaign_id,daily_reward_id,points_awarded,cosmetic_awarded_slug
  ) values(actor,campaign.id,reward.id,reward.points_reward,reward.reward_cosmetic_slug)
  on conflict(owner_id,daily_reward_id) do nothing
  returning id into claim_id;
  if claim_id is null then
    return jsonb_build_object('claimed',false,'reason','already_claimed');
  end if;

  if reward.points_reward>0 then
    insert into snoozer.seasonal_points_ledger(
      owner_id,campaign_id,points_delta,source,source_reference,idempotency_key,reason
    ) values(
      actor,campaign.id,reward.points_reward,'daily_reward',reward.id::text,
      'daily-reward:'||reward.id::text,'Claimed a seasonal daily reward'
    ) on conflict(owner_id,campaign_id,idempotency_key) do nothing;
  end if;

  if reward.reward_cosmetic_slug is not null then
    if not exists(
      select 1 from snoozer.achievement_catalog ac
      where ac.slug=reward.reward_cosmetic_slug and ac.enabled
        and ac.award_mode='cosmetic' and ac.metadata->>'season'=campaign.event_id
    ) then
      raise exception 'Configured seasonal daily reward cosmetic is not valid' using errcode='22023';
    end if;

    insert into snoozer.achievement_awards(
      owner_id,profile_id,achievement_slug,award_source,award_reason,is_public
    ) values(
      actor,null,reward.reward_cosmetic_slug,'event',
      'Seasonal daily reward '||reward.day_index,true
    ) on conflict(owner_id,achievement_slug) where profile_id is null do nothing;
  end if;

  return jsonb_build_object(
    'claimed',true,'pointsAwarded',reward.points_reward,
    'cosmeticAwarded',reward.reward_cosmetic_slug
  );
end
$function$;

insert into snoozer.seasonal_challenges(
  campaign_id,slug,title,description,challenge_type,required_count,points_reward,
  reward_cosmetic_slug,starts_at,ends_at,enabled,sort_order
)
select c.id,'visit-three-days','Show up across three days',
  'Visit Snoozer on three separate days during this seasonal world.',
  'visit_days',3,100,null,
  c.start_date::timestamp at time zone 'Europe/London',
  (c.end_date+1)::timestamp at time zone 'Europe/London',true,10
from snoozer.seasonal_campaigns c
where c.event_year between 2026 and 2035
on conflict(campaign_id,slug) do nothing;

insert into snoozer.seasonal_challenges(
  campaign_id,slug,title,description,challenge_type,required_count,points_reward,
  reward_cosmetic_slug,starts_at,ends_at,enabled,sort_order
)
select c.id,'seasonal-collection-challenge',
  case c.event_id
    when 'new-year' then 'Welcome the new year'
    when 'valentines' then 'Make it a three-day tradition'
    when 'halloween' then 'Stay for five spooky days'
    when 'thanksgiving' then 'Return across four autumn days'
    when 'anniversary' then 'Celebrate across four days'
    when 'christmas' then 'Seven days of winter magic'
  end,
  'Complete the event check-in requirement to unlock a limited seasonal collectible.',
  'visit_days',
  case c.event_id when 'valentines' then 3 when 'new-year' then 7
    when 'halloween' then 5 when 'christmas' then 7 else 4 end,
  150,
  case c.event_id
    when 'new-year' then 'new-year-gold-sparks'
    when 'valentines' then 'valentines-heart-glow'
    when 'halloween' then 'halloween-soul-glow'
    when 'thanksgiving' then 'thanksgiving-amber-glow'
    when 'anniversary' then 'anniversary-gold-glow'
    when 'christmas' then 'christmas-snowfall-glow'
  end,
  c.start_date::timestamp at time zone 'Europe/London',
  (c.end_date+1)::timestamp at time zone 'Europe/London',true,20
from snoozer.seasonal_campaigns c
where c.event_year between 2026 and 2035
on conflict(campaign_id,slug) do nothing;

insert into snoozer.seasonal_daily_rewards(
  campaign_id,day_index,claim_date,title,description,points_reward,
  reward_cosmetic_slug,enabled
)
select c.id,
  (day_value.claim_date-c.start_date+1)::smallint,
  day_value.claim_date,
  case
    when c.event_id='christmas' and extract(day from day_value.claim_date)=25 then 'Christmas Day gift'
    when day_value.claim_date=c.end_date then c.title||' finale reward'
    else 'Day '||(day_value.claim_date-c.start_date+1)::text||' reward'
  end,
  'Visit Snoozer on this event day to claim your seasonal reward.',
  case when c.event_id='christmas' and extract(day from day_value.claim_date)=25 then 100
    when day_value.claim_date=c.end_date then 50 else 25 end,
  case
    when day_value.claim_date=c.end_date and c.event_id='new-year' then 'new-year-silver-halo'
    when day_value.claim_date=c.end_date and c.event_id='valentines' then 'valentines-heart-halo'
    when day_value.claim_date=c.end_date and c.event_id='halloween' then 'halloween-bat-halo'
    when day_value.claim_date=c.end_date and c.event_id='thanksgiving' then 'thanksgiving-harvest-halo'
    when day_value.claim_date=c.end_date and c.event_id='anniversary' then 'anniversary-crown-halo'
    when c.event_id='christmas' and extract(day from day_value.claim_date)=25 then 'christmas-star-halo'
    else null
  end,
  true
from snoozer.seasonal_campaigns c
cross join lateral generate_series(
  c.start_date::timestamp,c.end_date::timestamp,interval '1 day'
) as day_series(claim_timestamp)
cross join lateral (select day_series.claim_timestamp::date as claim_date) day_value
where c.event_year between 2026 and 2035
on conflict(campaign_id,day_index) do nothing;

revoke all on function public.record_seasonal_daily_visit(),
  public.get_my_seasonal_event_progress(),
  public.claim_seasonal_challenge(uuid),
  public.claim_seasonal_daily_reward(uuid)
  from public,anon,authenticated,service_role;
grant execute on function public.record_seasonal_daily_visit(),
  public.get_my_seasonal_event_progress(),
  public.claim_seasonal_challenge(uuid),
  public.claim_seasonal_daily_reward(uuid) to authenticated;

comment on table snoozer.seasonal_activity_days is
  'One verified seasonal activity date per account and campaign, stored in Europe/London.';
comment on table snoozer.seasonal_reward_claims is
  'Idempotent records of challenge rewards granted to account-level achievement inventory.';
comment on table snoozer.seasonal_daily_rewards is
  'Owner-configured seasonal daily rewards; enabled entries are claimable only on their Europe/London date.';
comment on table snoozer.seasonal_points_ledger is
  'Append-only seasonal points ledger; points can only be granted through verified, idempotent RPCs.';

commit;
