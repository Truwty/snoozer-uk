begin;

-- Scheduled giveaways become open from their saved London-aware timestamps
-- without a cron job. A scheduled giveaway automatically closes after its end.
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
  london_today date := (now() at time zone 'Europe/London')::date;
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
        when g.status in ('scheduled','open')
          and g.starts_at<=now() and g.ends_at>now()
          and c.enabled and c.status in ('scheduled','active')
          and london_today between c.start_date and c.end_date then 'open'
        when g.status in ('scheduled','open') and g.ends_at<=now() then 'closed'
        else g.status
      end,
      'rulesVersion',g.rules_version,
      'entryCount',(
        select count(*)::integer
        from snoozer.seasonal_giveaway_entries e
        where e.giveaway_id=g.id and e.age_confirmed_at is not null
      ),
      'entered',case when actor is null then false else exists(
        select 1 from snoozer.seasonal_giveaway_entries e
        where e.giveaway_id=g.id and e.owner_id=actor and e.age_confirmed_at is not null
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
  london_today date := (now() at time zone 'Europe/London')::date;
begin
  if p_giveaway_id is null or p_rules_version is null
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
  where c.id=giveaway.campaign_id and c.enabled
    and c.status in ('scheduled','active')
  for share;
  if not found
    or giveaway.status not in ('scheduled','open')
    or giveaway.starts_at>now()
    or giveaway.ends_at<=now()
    or london_today<campaign.start_date
    or london_today>campaign.end_date then
    raise exception 'This free giveaway is not currently open' using errcode='22023';
  end if;

  insert into snoozer.seasonal_giveaway_entries(
    giveaway_id,owner_id,rules_version,age_confirmed_at,eligibility_checked_at
  )
  values(giveaway.id,actor,giveaway.rules_version,now(),now())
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

create or replace function public.owner_get_seasonal_giveaways()
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $function$
declare
  actor uuid := snoozer.admin_actor(true);
  london_today date := (now() at time zone 'Europe/London')::date;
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
      'status',case
        when g.status in ('scheduled','open')
          and g.starts_at<=now() and g.ends_at>now()
          and c.enabled and c.status in ('scheduled','active')
          and london_today between c.start_date and c.end_date then 'open'
        when g.status in ('scheduled','open') and g.ends_at<=now() then 'closed'
        else g.status
      end,
      'purchaseRequired',g.purchase_required,
      'rulesVersion',g.rules_version,
      'entryCount',(
        select count(*)::integer from snoozer.seasonal_giveaway_entries e
        where e.giveaway_id=g.id and e.age_confirmed_at is not null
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
  if not found then raise exception 'Giveaway not found' using errcode='22023'; end if;

  if giveaway.status='drawn' then
    return jsonb_build_object(
      'drawn',true,'alreadyDrawn',true,
      'winnerOwnerId',giveaway.winner_owner_id,'drawnAt',giveaway.drawn_at
    );
  end if;

  if giveaway.purchase_required is distinct from false
    or not (
      giveaway.status='closed'
      or (giveaway.status in ('scheduled','open') and giveaway.ends_at<=now())
    ) then
    raise exception 'Only a closed, free-entry giveaway can be drawn' using errcode='22023';
  end if;

  select count(*)::integer into total_entries
  from snoozer.seasonal_giveaway_entries e
  where e.giveaway_id=giveaway.id and e.age_confirmed_at is not null;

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
  where e.giveaway_id=giveaway.id and e.age_confirmed_at is not null
  order by gen_random_uuid()
  limit 1;
  if winner is null then raise exception 'A winner could not be selected' using errcode='P0001'; end if;

  update snoozer.seasonal_giveaways
  set status='drawn',winner_owner_id=winner,drawn_at=now(),updated_at=now()
  where id=giveaway.id and status<>'drawn';
  if not found then raise exception 'Giveaway draw state changed during selection' using errcode='40001'; end if;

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

commit;
