begin;

-- Seasonal giveaways are strictly free-to-enter. The existing purchase_required
-- CHECK remains false; this migration does not add any purchase or subscription
-- route, nor does it connect giveaway entry to Stripe.
alter table snoozer.seasonal_giveaways
  add column if not exists rules_version text not null
    default 'snoozer-seasonal-giveaway-2026-12-03-v1';

alter table snoozer.seasonal_giveaway_entries
  add column if not exists rules_version text not null default 'legacy',
  add column if not exists age_confirmed_at timestamptz;

alter table snoozer.seasonal_giveaways
  drop constraint if exists seasonal_giveaways_rules_version_check;
alter table snoozer.seasonal_giveaways
  add constraint seasonal_giveaways_rules_version_check
  check (rules_version ~ '^[a-z0-9-]{12,80}$');

alter table snoozer.seasonal_giveaway_entries
  drop constraint if exists seasonal_giveaway_entries_rules_version_check;
alter table snoozer.seasonal_giveaway_entries
  add constraint seasonal_giveaway_entries_rules_version_check
  check (rules_version ~ '^[a-z0-9-]{3,80}$');

create index if not exists seasonal_giveaways_campaign_status_idx
  on snoozer.seasonal_giveaways(campaign_id,status,starts_at,ends_at);

-- Public data intentionally excludes entrant identities and the winner's account
-- identifier. Entry status is calculated at query time; no paid entry is possible.
create or replace function public.get_seasonal_giveaways(p_from_year integer default null)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $function$
declare
  selected_year integer := coalesce(
    p_from_year,
    extract(year from (now() at time zone 'Europe/London'))::integer
  );
  actor uuid := auth.uid();
begin
  if selected_year not between 2020 and 2200 then
    raise exception 'Invalid giveaway year' using errcode='22023';
  end if;

  return coalesce((
    select jsonb_agg(jsonb_build_object(
      'id',g.id,
      'eventId',c.event_id,
      'year',c.event_year,
      'title',g.title,
      'description',g.description,
      'prizeDescription',g.prize_description,
      'startsAt',g.starts_at,
      'endsAt',g.ends_at,
      'status',case
        when g.status='open' and g.ends_at<=now() then 'closed'
        else g.status
      end,
      'rulesVersion',g.rules_version,
      'entryCount',(
        select count(*)::integer
        from snoozer.seasonal_giveaway_entries e
        where e.giveaway_id=g.id
      ),
      'entered',case when actor is null then false else exists(
        select 1 from snoozer.seasonal_giveaway_entries e
        where e.giveaway_id=g.id and e.owner_id=actor
      ) end
    ) order by g.starts_at desc,g.created_at desc)
    from snoozer.seasonal_giveaways g
    join snoozer.seasonal_campaigns c on c.id=g.campaign_id
    where c.enabled
      and c.event_year between selected_year-1 and selected_year+1
      and c.status in ('scheduled','active','completed')
      and g.status in ('scheduled','open','closed','drawn')
  ),'[]'::jsonb);
end
$function$;

-- A single verified account may enter once. The account holder expressly
-- confirms they are 18+ and accepts the versioned free-entry rules.
create or replace function public.enter_seasonal_giveaway(
  p_giveaway_id uuid,
  p_rules_version text,
  p_age_confirmed boolean
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $function$
declare
  actor uuid := snoozer.verified_user();
  giveaway snoozer.seasonal_giveaways;
  campaign snoozer.seasonal_campaigns;
  inserted_id uuid;
begin
  if p_giveaway_id is null
    or p_rules_version is null
    or p_age_confirmed is distinct from true then
    raise exception 'Valid free-entry confirmation is required' using errcode='22023';
  end if;

  select * into giveaway
  from snoozer.seasonal_giveaways g
  where g.id=p_giveaway_id
  for update;
  if not found or giveaway.purchase_required is distinct from false
    or giveaway.rules_version<>p_rules_version then
    raise exception 'Giveaway is unavailable or its rules have changed' using errcode='22023';
  end if;

  select * into campaign
  from snoozer.seasonal_campaigns c
  where c.id=giveaway.campaign_id
    and c.enabled
    and c.status in ('scheduled','active')
  for share;
  if not found
    or giveaway.status<>'open'
    or giveaway.starts_at>now()
    or giveaway.ends_at<=now()
    or (now() at time zone 'Europe/London')::date<campaign.start_date
    or (now() at time zone 'Europe/London')::date>campaign.end_date then
    raise exception 'This free giveaway is not currently open' using errcode='22023';
  end if;

  insert into snoozer.seasonal_giveaway_entries(
    giveaway_id,owner_id,rules_version,age_confirmed_at,
    eligibility_checked_at
  )
  values(
    giveaway.id,actor,giveaway.rules_version,now(),now()
  )
  on conflict(giveaway_id,owner_id) do nothing
  returning id into inserted_id;

  if inserted_id is null then
    return jsonb_build_object('entered',false,'reason','already_entered');
  end if;

  insert into snoozer.admin_audit_events(actor_id,target_id,action,reason,details)
  values(
    actor,giveaway.id,'seasonal.giveaway_entered',
    'Account holder accepted the free giveaway rules and 18+ eligibility confirmation.',
    jsonb_build_object(
      'event_id',campaign.event_id,
      'event_year',campaign.event_year,
      'rules_version',giveaway.rules_version,
      'purchase_required',false
    )
  );

  return jsonb_build_object('entered',true,'reason','entered');
end
$function$;

-- Owner view only: winner account IDs and giveaway entry records are not
-- returned from any public RPC.
create or replace function public.owner_get_seasonal_giveaways()
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $function$
declare
  actor uuid := snoozer.admin_actor(true);
begin
  return coalesce((
    select jsonb_agg(jsonb_build_object(
      'id',g.id,
      'campaignId',c.id,
      'eventId',c.event_id,
      'eventYear',c.event_year,
      'slug',g.slug,
      'title',g.title,
      'description',g.description,
      'prizeDescription',g.prize_description,
      'startsAt',g.starts_at,
      'endsAt',g.ends_at,
      'status',case when g.status='open' and g.ends_at<=now() then 'closed' else g.status end,
      'purchaseRequired',g.purchase_required,
      'rulesVersion',g.rules_version,
      'entryCount',(
        select count(*)::integer from snoozer.seasonal_giveaway_entries e
        where e.giveaway_id=g.id
      ),
      'winnerOwnerId',g.winner_owner_id,
      'drawnAt',g.drawn_at,
      'updatedAt',g.updated_at
    ) order by g.starts_at desc,g.created_at desc)
    from snoozer.seasonal_giveaways g
    join snoozer.seasonal_campaigns c on c.id=g.campaign_id
    where c.event_year between
      extract(year from (now() at time zone 'Europe/London'))::integer-1
      and extract(year from (now() at time zone 'Europe/London'))::integer+2
  ),'[]'::jsonb);
end
$function$;

create or replace function public.owner_set_seasonal_giveaway(
  p_giveaway_id uuid,
  p_campaign_id uuid,
  p_slug text,
  p_title text,
  p_description text,
  p_prize_description text,
  p_starts_at timestamptz,
  p_ends_at timestamptz,
  p_status text,
  p_reason text
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $function$
declare
  actor uuid := snoozer.admin_actor(true);
  campaign snoozer.seasonal_campaigns;
  prior snoozer.seasonal_giveaways;
  result_id uuid;
begin
  if p_campaign_id is null
    or p_slug is null or p_slug !~ '^[a-z][a-z0-9-]{1,63}$'
    or p_title is null or char_length(btrim(p_title)) not between 3 and 120
    or p_description is null or char_length(btrim(p_description)) not between 10 and 1000
    or p_prize_description is null or char_length(btrim(p_prize_description)) not between 3 and 240
    or p_starts_at is null or p_ends_at is null or p_ends_at<=p_starts_at
    or p_ends_at-p_starts_at>interval '60 days'
    or p_status is null or p_status not in ('draft','scheduled','open','closed','cancelled')
    or p_reason is null or char_length(btrim(p_reason)) not between 8 and 500 then
    raise exception 'Invalid seasonal giveaway configuration' using errcode='22023';
  end if;

  select * into campaign
  from snoozer.seasonal_campaigns c
  where c.id=p_campaign_id
  for share;
  if not found
    or p_starts_at < campaign.start_date::timestamp at time zone 'Europe/London'
    or p_ends_at > (campaign.end_date+1)::timestamp at time zone 'Europe/London' then
    raise exception 'Giveaway dates must fit within the selected seasonal campaign' using errcode='22023';
  end if;

  if p_status='open'
    and (not campaign.enabled or campaign.status not in ('scheduled','active')
      or p_starts_at>now() or p_ends_at<=now()
      or (now() at time zone 'Europe/London')::date<campaign.start_date
      or (now() at time zone 'Europe/London')::date>campaign.end_date) then
    raise exception 'An open giveaway requires an active campaign and current entry window' using errcode='22023';
  end if;

  if p_giveaway_id is not null then
    select * into prior
    from snoozer.seasonal_giveaways g
    where g.id=p_giveaway_id and g.campaign_id=p_campaign_id
    for update;
    if not found or prior.status='drawn' then
      raise exception 'Giveaway cannot be edited' using errcode='22023';
    end if;

    update snoozer.seasonal_giveaways
    set slug=p_slug,title=btrim(p_title),description=btrim(p_description),
        prize_description=btrim(p_prize_description),
        starts_at=p_starts_at,ends_at=p_ends_at,status=p_status,
        updated_at=now()
    where id=p_giveaway_id
    returning id into result_id;
  else
    insert into snoozer.seasonal_giveaways(
      campaign_id,slug,title,description,prize_description,
      starts_at,ends_at,status,purchase_required,created_by,updated_at
    ) values(
      p_campaign_id,p_slug,btrim(p_title),btrim(p_description),btrim(p_prize_description),
      p_starts_at,p_ends_at,p_status,false,actor,now()
    )
    returning id into result_id;
  end if;

  insert into snoozer.admin_audit_events(actor_id,target_id,action,reason,details)
  values(
    actor,result_id,
    case when prior.id is null then 'seasonal.giveaway_created' else 'seasonal.giveaway_changed' end,
    btrim(p_reason),
    jsonb_build_object(
      'campaign_id',p_campaign_id,
      'slug',p_slug,
      'starts_at',p_starts_at,
      'ends_at',p_ends_at,
      'status',p_status,
      'purchase_required',false
    )
  );

  return result_id;
end
$function$;

create or replace function public.owner_draw_seasonal_giveaway(
  p_giveaway_id uuid,
  p_reason text
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $function$
declare
  actor uuid := snoozer.admin_actor(true);
  giveaway snoozer.seasonal_giveaways;
  winner uuid;
  total_entries integer;
begin
  if p_giveaway_id is null
    or p_reason is null or char_length(btrim(p_reason)) not between 8 and 500 then
    raise exception 'Giveaway and draw reason are required' using errcode='22023';
  end if;

  select * into giveaway
  from snoozer.seasonal_giveaways g
  where g.id=p_giveaway_id
  for update;
  if not found then
    raise exception 'Giveaway not found' using errcode='22023';
  end if;

  if giveaway.status='drawn' then
    return jsonb_build_object(
      'drawn',true,
      'alreadyDrawn',true,
      'winnerOwnerId',giveaway.winner_owner_id,
      'drawnAt',giveaway.drawn_at
    );
  end if;

  if giveaway.purchase_required is distinct from false
    or not (giveaway.status='closed' or (giveaway.status='open' and giveaway.ends_at<=now())) then
    raise exception 'Only a closed, free-entry giveaway can be drawn' using errcode='22023';
  end if;

  select count(*)::integer into total_entries
  from snoozer.seasonal_giveaway_entries e
  where e.giveaway_id=giveaway.id;

  if total_entries=0 then
    update snoozer.seasonal_giveaways set status='closed',updated_at=now()
    where id=giveaway.id;
    insert into snoozer.admin_audit_events(actor_id,target_id,action,reason,details)
    values(
      actor,giveaway.id,'seasonal.giveaway_draw_empty',btrim(p_reason),
      jsonb_build_object('entry_count',0,'winner_selected',false)
    );
    return jsonb_build_object('drawn',false,'reason','no_entries','entryCount',0);
  end if;

  select e.owner_id into winner
  from snoozer.seasonal_giveaway_entries e
  where e.giveaway_id=giveaway.id
  order by gen_random_uuid()
  limit 1;

  if winner is null then
    raise exception 'A winner could not be selected' using errcode='P0001';
  end if;

  update snoozer.seasonal_giveaways
  set status='drawn',winner_owner_id=winner,drawn_at=now(),updated_at=now()
  where id=giveaway.id and status<>'drawn';

  if not found then
    raise exception 'Giveaway draw state changed during selection' using errcode='40001';
  end if;

  insert into snoozer.admin_audit_events(actor_id,target_id,action,reason,details)
  values(
    actor,giveaway.id,'seasonal.giveaway_drawn',btrim(p_reason),
    jsonb_build_object('entry_count',total_entries,'winner_selected',true,'winner_owner_id',winner)
  );

  return jsonb_build_object(
    'drawn',true,'alreadyDrawn',false,
    'winnerOwnerId',winner,'entryCount',total_entries,'drawnAt',now()
  );
end
$function$;

revoke all on function public.get_seasonal_giveaways(integer),
  public.enter_seasonal_giveaway(uuid,text,boolean),
  public.owner_get_seasonal_giveaways(),
  public.owner_set_seasonal_giveaway(uuid,uuid,text,text,text,text,timestamptz,timestamptz,text,text),
  public.owner_draw_seasonal_giveaway(uuid,text)
from public,anon,authenticated,service_role;

grant execute on function public.get_seasonal_giveaways(integer)
  to anon,authenticated;
grant execute on function public.enter_seasonal_giveaway(uuid,text,boolean)
  to authenticated;
grant execute on function public.owner_get_seasonal_giveaways(),
  public.owner_set_seasonal_giveaway(uuid,uuid,text,text,text,text,timestamptz,timestamptz,text,text),
  public.owner_draw_seasonal_giveaway(uuid,text)
  to authenticated;

comment on table snoozer.seasonal_giveaways is
  'Seasonal giveaways are free to enter. Purchase entry is prohibited by a database CHECK and server-side RPC validation.';
comment on table snoozer.seasonal_giveaway_entries is
  'One free entry per verified account and giveaway. Entrants must affirm the 18+ eligibility requirement and store only account ID, rules version and confirmation timestamps.';

commit;
