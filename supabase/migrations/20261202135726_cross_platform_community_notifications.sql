begin;

create table snoozer.community_announcements (
  id uuid primary key default gen_random_uuid(),
  category text not null check (category in ('updates','events','giveaways')),
  title text not null check (char_length(title) between 4 and 180),
  body text not null check (char_length(body) between 10 and 2000),
  priority text not null default 'normal' check (priority in ('normal','important','critical')),
  status text not null default 'draft' check (status in ('draft','scheduled','publishing','published','partially_delivered','failed','cancelled')),
  source text not null check (source in ('owner','discord','yapper','system')),
  source_actor_id text check (source_actor_id is null or char_length(source_actor_id) between 1 and 128),
  source_event_key text unique check (source_event_key is null or char_length(source_event_key) between 1 and 240),
  created_by uuid references auth.users(id) on delete set null,
  scheduled_at timestamptz,
  published_at timestamptz,
  expires_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (scheduled_at is null or scheduled_at <= created_at + interval '90 days'),
  check (expires_at is null or scheduled_at is null or expires_at > scheduled_at)
);
create index community_announcements_status_due
  on snoozer.community_announcements(status,scheduled_at,created_at desc);
create index community_announcements_feed
  on snoozer.community_announcements(created_at desc,id desc)
  where status not in ('draft','cancelled');

create table snoozer.community_announcement_deliveries (
  id uuid primary key default gen_random_uuid(),
  announcement_id uuid not null references snoozer.community_announcements(id) on delete cascade,
  provider text not null check (provider in ('website','discord','yapper')),
  status text not null default 'pending' check (status in ('pending','processing','sent','failed','skipped')),
  attempts integer not null default 0 check (attempts between 0 and 5),
  next_attempt_at timestamptz not null default now(),
  lease_until timestamptz,
  provider_message_id text check (provider_message_id is null or char_length(provider_message_id) <= 160),
  last_error text check (last_error is null or char_length(last_error) <= 1000),
  delivered_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (announcement_id,provider)
);
create index community_announcement_deliveries_due
  on snoozer.community_announcement_deliveries(provider,status,next_attempt_at,created_at)
  where status in ('pending','processing','failed');

create table snoozer.community_announcement_reads (
  user_id uuid not null references auth.users(id) on delete cascade,
  announcement_id uuid not null references snoozer.community_announcements(id) on delete cascade,
  read_at timestamptz not null default now(),
  primary key (user_id,announcement_id)
);
create index community_announcement_reads_user on snoozer.community_announcement_reads(user_id,read_at desc);

create table snoozer.community_notification_preferences (
  owner_id uuid not null references auth.users(id) on delete cascade,
  provider text not null check (provider in ('website','discord','yapper')),
  category text not null check (category in ('updates','events','giveaways')),
  enabled boolean not null default false,
  updated_at timestamptz not null default now(),
  primary key (owner_id,provider,category)
);

create table snoozer.community_notification_sync (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references auth.users(id) on delete cascade,
  provider text not null check (provider in ('discord','yapper')),
  category text not null check (category in ('updates','events','giveaways')),
  enabled boolean not null,
  status text not null default 'pending' check (status in ('pending','processing','done','failed')),
  attempts integer not null default 0 check (attempts between 0 and 5),
  next_attempt_at timestamptz not null default now(),
  lease_until timestamptz,
  last_error text check (last_error is null or char_length(last_error) <= 1000),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (owner_id,provider,category)
);
create index community_notification_sync_due
  on snoozer.community_notification_sync(provider,status,next_attempt_at)
  where status in ('pending','processing','failed');

alter table snoozer.community_announcements enable row level security;
alter table snoozer.community_announcement_deliveries enable row level security;
alter table snoozer.community_announcement_reads enable row level security;
alter table snoozer.community_notification_preferences enable row level security;
alter table snoozer.community_notification_sync enable row level security;

revoke all on snoozer.community_announcements,snoozer.community_announcement_deliveries,
  snoozer.community_announcement_reads,snoozer.community_notification_preferences,
  snoozer.community_notification_sync from public,anon,authenticated,service_role;

comment on table snoozer.community_announcements is
  'Canonical Snoozer community announcement. Website, Discord and Yapper are independent delivery destinations.';
comment on table snoozer.community_announcement_deliveries is
  'Provider-specific delivery receipts with leases and bounded retries. A provider outage cannot block another destination.';
comment on table snoozer.community_announcement_reads is
  'Per-account read receipts for the private member community-update feed.';
comment on table snoozer.community_notification_preferences is
  'Per-account category preferences. Website defaults to enabled; connected provider roles default to disabled until explicitly selected.';
comment on table snoozer.community_notification_sync is
  'Service-only work queue that reconciles an explicitly changed connected-account preference to its provider role. Existing roles are not bulk-modified.';

create or replace function snoozer.community_announcement_create_internal(
  p_category text,
  p_title text,
  p_body text,
  p_priority text,
  p_source text,
  p_source_actor_id text,
  p_source_event_key text,
  p_created_by uuid,
  p_destinations text[],
  p_scheduled_at timestamptz
) returns uuid
language plpgsql
security definer
set search_path = ''
as $function$
declare
  v_id uuid;
  v_provider text;
  v_due boolean := p_scheduled_at is null or p_scheduled_at <= now();
begin
  if p_category not in ('updates','events','giveaways')
    or p_priority not in ('normal','important','critical')
    or p_source not in ('owner','discord','yapper','system')
    or char_length(btrim(coalesce(p_title,''))) not between 4 and 180
    or char_length(btrim(coalesce(p_body,''))) not between 10 and 2000
    or (p_source_actor_id is not null and char_length(p_source_actor_id) not between 1 and 128)
    or (p_source_event_key is not null and char_length(p_source_event_key) not between 1 and 240)
    or p_scheduled_at > now() + interval '90 days'
    or (p_scheduled_at is not null and p_scheduled_at < now() - interval '1 minute')
    or p_destinations is null
    or cardinality(p_destinations) < 1
    or cardinality(p_destinations) > 3
    or exists (
      select 1 from unnest(p_destinations) as destination
      where destination not in ('website','discord','yapper')
    )
    or cardinality(p_destinations) <> (select count(distinct destination) from unnest(p_destinations) as destination)
  then
    raise exception 'Invalid community announcement' using errcode='22023';
  end if;

  if p_source_event_key is not null then
    select id into v_id from snoozer.community_announcements
      where source_event_key=p_source_event_key;
    if v_id is not null then return v_id; end if;
  end if;

  insert into snoozer.community_announcements(
    category,title,body,priority,status,source,source_actor_id,source_event_key,
    created_by,scheduled_at,published_at
  ) values (
    p_category,btrim(p_title),btrim(p_body),p_priority,
    case when v_due then 'publishing' else 'scheduled' end,
    p_source,p_source_actor_id,p_source_event_key,p_created_by,p_scheduled_at,
    case when v_due and 'website'=any(p_destinations) then now() else null end
  )
  on conflict (source_event_key) do nothing
  returning id into v_id;

  if v_id is null and p_source_event_key is not null then
    select id into v_id from snoozer.community_announcements where source_event_key=p_source_event_key;
    return v_id;
  end if;
  if v_id is null then raise exception 'Announcement could not be created'; end if;

  foreach v_provider in array p_destinations loop
    insert into snoozer.community_announcement_deliveries(
      announcement_id,provider,status,next_attempt_at,delivered_at
    ) values (
      v_id,v_provider,
      case when v_provider='website' and v_due then 'sent' else 'pending' end,
      coalesce(p_scheduled_at,now()),
      case when v_provider='website' and v_due then now() else null end
    );
  end loop;

  if not exists (
    select 1 from snoozer.community_announcement_deliveries
    where announcement_id=v_id and status in ('pending','processing')
  ) then
    update snoozer.community_announcements
      set status='published',published_at=coalesce(published_at,now()),updated_at=now()
      where id=v_id;
  end if;

  return v_id;
end
$function$;

revoke all on function snoozer.community_announcement_create_internal(text,text,text,text,text,text,text,uuid,text[],timestamptz)
  from public,anon,authenticated,service_role;

create or replace function public.community_announcement_create_service(
  p_category text,
  p_title text,
  p_body text,
  p_priority text default 'normal',
  p_source text default 'system',
  p_source_actor_id text default null,
  p_source_event_key text default null,
  p_destinations text[] default array['website','discord','yapper']::text[],
  p_scheduled_at timestamptz default null
) returns uuid
language plpgsql
security definer
set search_path = ''
as $function$
begin
  if auth.jwt()->>'role' is distinct from 'service_role'
    or p_source not in ('discord','yapper','system') then
    raise exception 'Service role required' using errcode='42501';
  end if;
  return snoozer.community_announcement_create_internal(
    p_category,p_title,p_body,p_priority,p_source,p_source_actor_id,
    p_source_event_key,null,p_destinations,p_scheduled_at
  );
end
$function$;

create or replace function public.assert_community_owner_aal2()
returns uuid
language plpgsql
stable
security definer
set search_path = ''
as $function$
declare
  v_actor uuid := auth.uid();
begin
  if v_actor is null
    or coalesce(auth.jwt()->>'aal','') <> 'aal2'
    or coalesce(public.is_platform_owner(),false) is not true then
    raise exception 'Community announcement administration requires Owner MFA (AAL2)'
      using errcode='42501';
  end if;
  return v_actor;
end
$function$;
revoke all on function public.assert_community_owner_aal2() from public,anon,authenticated,service_role;

create or replace function public.owner_community_announcement_create(
  p_category text,
  p_title text,
  p_body text,
  p_priority text,
  p_destinations text[],
  p_scheduled_at timestamptz default null
) returns uuid
language plpgsql
security definer
set search_path = ''
as $function$
declare
  v_actor uuid := public.assert_community_owner_aal2();
begin
  return snoozer.community_announcement_create_internal(
    p_category,p_title,p_body,p_priority,'owner',null,null,v_actor,p_destinations,p_scheduled_at
  );
end
$function$;

create or replace function public.owner_community_announcement_list(p_limit integer default 50)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $function$
declare
  v_actor uuid := public.assert_community_owner_aal2();
  v_result jsonb;
begin
  select coalesce(jsonb_agg(jsonb_build_object(
    'id',a.id,'category',a.category,'title',a.title,'body',a.body,'priority',a.priority,
    'status',a.status,'source',a.source,'source_actor_id',a.source_actor_id,
    'scheduled_at',a.scheduled_at,'published_at',a.published_at,
    'created_at',a.created_at,'updated_at',a.updated_at,
    'deliveries',coalesce((
      select jsonb_agg(jsonb_build_object(
        'id',d.id,'provider',d.provider,'status',d.status,'attempts',d.attempts,
        'provider_message_id',d.provider_message_id,'last_error',d.last_error,
        'delivered_at',d.delivered_at,'next_attempt_at',d.next_attempt_at
      ) order by d.provider)
      from snoozer.community_announcement_deliveries d where d.announcement_id=a.id
    ),'[]'::jsonb)
  ) order by a.created_at desc),'[]'::jsonb)
  into v_result
  from (
    select * from snoozer.community_announcements
    order by created_at desc limit least(greatest(coalesce(p_limit,50),1),100)
  ) a;
  return v_result;
end
$function$;

create or replace function public.owner_community_announcement_save_draft(
  p_category text,p_title text,p_body text,p_priority text default 'normal'
) returns uuid
language plpgsql
security definer
set search_path = ''
as $function$
declare
  v_actor uuid := public.assert_community_owner_aal2();
  v_id uuid;
begin
  if p_category not in ('updates','events','giveaways')
    or p_priority not in ('normal','important','critical')
    or char_length(btrim(coalesce(p_title,''))) not between 4 and 180
    or char_length(btrim(coalesce(p_body,''))) not between 10 and 2000 then
    raise exception 'Invalid community announcement draft' using errcode='22023';
  end if;
  insert into snoozer.community_announcements(
    category,title,body,priority,status,source,created_by
  ) values (
    p_category,btrim(p_title),btrim(p_body),p_priority,'draft','owner',v_actor
  ) returning id into v_id;
  return v_id;
end
$function$;

create or replace function public.owner_community_announcement_publish_draft(
  p_id uuid,p_destinations text[],p_scheduled_at timestamptz default null
) returns boolean
language plpgsql
security definer
set search_path = ''
as $function$
declare
  v_actor uuid := public.assert_community_owner_aal2();
  v_category text;
  v_due boolean := p_scheduled_at is null or p_scheduled_at<=now();
  v_provider text;
begin
  if p_id is null
    or p_destinations is null
    or cardinality(p_destinations)<1
    or cardinality(p_destinations)>3
    or exists(select 1 from unnest(p_destinations) destination
      where destination not in ('website','discord','yapper'))
    or cardinality(p_destinations)<>(select count(distinct destination) from unnest(p_destinations) destination)
    or p_scheduled_at>now()+interval '90 days'
    or (p_scheduled_at is not null and p_scheduled_at<now()+interval '1 minute') then
    raise exception 'Invalid community announcement publication' using errcode='22023';
  end if;

  update snoozer.community_announcements
    set status=case when v_due then 'publishing' else 'scheduled' end,
        scheduled_at=p_scheduled_at,
        published_at=case when v_due and 'website'=any(p_destinations) then now() else null end,
        updated_at=now()
    where id=p_id and status='draft' and source='owner'
    returning category into v_category;
  if not found then return false; end if;

  foreach v_provider in array p_destinations loop
    insert into snoozer.community_announcement_deliveries(
      announcement_id,provider,status,next_attempt_at,delivered_at
    ) values (
      p_id,v_provider,
      case when v_provider='website' and v_due then 'sent' else 'pending' end,
      coalesce(p_scheduled_at,now()),
      case when v_provider='website' and v_due then now() else null end
    );
  end loop;

  if not exists (
    select 1 from snoozer.community_announcement_deliveries
    where announcement_id=p_id and status in ('pending','processing')
  ) then
    update snoozer.community_announcements
      set status='published',published_at=coalesce(published_at,now()),updated_at=now()
      where id=p_id;
  end if;
  return true;
end
$function$;

create or replace function public.owner_community_announcement_cancel(p_id uuid)
returns boolean
language plpgsql
security definer
set search_path = ''
as $function$
declare
  v_actor uuid := public.assert_community_owner_aal2();
begin
  update snoozer.community_announcements
    set status='cancelled',updated_at=now()
    where id=p_id and status in ('draft','scheduled');
  if not found then return false; end if;
  update snoozer.community_announcement_deliveries
    set status='skipped',lease_until=null,updated_at=now()
    where announcement_id=p_id and status in ('pending','processing','failed');
  return true;
end
$function$;

create or replace function public.owner_community_announcement_retry(p_id uuid,p_provider text default null)
returns integer
language plpgsql
security definer
set search_path = ''
as $function$
declare
  v_actor uuid := public.assert_community_owner_aal2();
  v_count integer;
begin
  if p_provider is not null and p_provider not in ('website','discord','yapper') then
    raise exception 'Invalid delivery provider' using errcode='22023';
  end if;
  update snoozer.community_announcement_deliveries
    set status=case when provider='website' then 'sent' else 'pending' end,
        attempts=0,next_attempt_at=now(),lease_until=null,last_error=null,
        delivered_at=case when provider='website' then now() else null end,updated_at=now()
    where announcement_id=p_id and (p_provider is null or provider=p_provider) and status='failed';
  get diagnostics v_count=row_count;
  if v_count>0 then
    update snoozer.community_announcements
      set status='publishing',updated_at=now()
      where id=p_id and status in ('failed','partially_delivered');
  end if;
  return v_count;
end
$function$;

create or replace function public.community_announcement_delivery_claim(
  p_provider text,
  p_limit integer default 5
) returns jsonb
language plpgsql
security definer
set search_path = ''
as $function$
declare
  v_result jsonb;
begin
  if auth.jwt()->>'role' is distinct from 'service_role'
    or p_provider not in ('discord','yapper') then
    raise exception 'Service role and a valid provider are required' using errcode='42501';
  end if;

  with due as (
    select d.id
    from snoozer.community_announcement_deliveries d
    join snoozer.community_announcements a on a.id=d.announcement_id
    where d.provider=p_provider
      and d.attempts<5
      and d.next_attempt_at<=now()
      and (d.status='pending' or (d.status in ('processing','failed') and (d.lease_until is null or d.lease_until<now())))
      and (a.scheduled_at is null or a.scheduled_at<=now())
      and a.status not in ('draft','cancelled')
    order by d.next_attempt_at,d.created_at,d.id
    limit least(greatest(coalesce(p_limit,5),1),20)
    for update of d skip locked
  ), claimed as (
    update snoozer.community_announcement_deliveries d
      set status='processing',attempts=d.attempts+1,
          lease_until=now()+interval '5 minutes',updated_at=now()
      from due
      where d.id=due.id
      returning d.id,d.announcement_id,d.provider,d.attempts
  )
  select coalesce(jsonb_agg(jsonb_build_object(
    'id',c.id,'announcement_id',c.announcement_id,'provider',c.provider,'attempts',c.attempts,
    'category',a.category,'title',a.title,'body',a.body,'priority',a.priority,
    'source',a.source,'source_event_key',a.source_event_key
  ) order by a.created_at,c.id),'[]'::jsonb)
  into v_result
  from claimed c join snoozer.community_announcements a on a.id=c.announcement_id;

  return v_result;
end
$function$;

create or replace function public.community_announcement_delivery_finish(
  p_id uuid,
  p_success boolean,
  p_provider_message_id text default null,
  p_error text default null
) returns boolean
language plpgsql
security definer
set search_path = ''
as $function$
declare
  v_announcement uuid;
  v_changed integer;
begin
  if auth.jwt()->>'role' is distinct from 'service_role'
    or p_id is null or p_success is null
    or (p_provider_message_id is not null and char_length(p_provider_message_id)>160) then
    raise exception 'Invalid service delivery result' using errcode='42501';
  end if;

  update snoozer.community_announcement_deliveries
    set status=case when p_success then 'sent' when attempts>=5 then 'failed' else 'failed' end,
        provider_message_id=case when p_success then p_provider_message_id else provider_message_id end,
        delivered_at=case when p_success then now() else null end,
        last_error=case when p_success then null else left(regexp_replace(coalesce(p_error,'Provider delivery failed'),'[[:cntrl:]]',' ','g'),1000) end,
        next_attempt_at=case when p_success then next_attempt_at
          else now()+make_interval(mins=>least(240,power(2::numeric,least(attempts,8))::integer)) end,
        lease_until=null,updated_at=now()
    where id=p_id and status='processing' and lease_until>=now()
    returning announcement_id into v_announcement;
  get diagnostics v_changed=row_count;
  if v_changed<>1 then return false; end if;

  update snoozer.community_announcements a
    set published_at=coalesce(a.published_at,(
          select min(d.delivered_at) from snoozer.community_announcement_deliveries d
          where d.announcement_id=a.id and d.status='sent'
        )),
        status=case
          when a.scheduled_at is not null and a.scheduled_at>now() then 'scheduled'
          when exists(select 1 from snoozer.community_announcement_deliveries d
            where d.announcement_id=a.id and (d.status in ('pending','processing') or (d.status='failed' and d.attempts<5))) then 'publishing'
          when exists(select 1 from snoozer.community_announcement_deliveries d
            where d.announcement_id=a.id and d.status='failed') then
              case when exists(select 1 from snoozer.community_announcement_deliveries d
                where d.announcement_id=a.id and d.status='sent') then 'partially_delivered' else 'failed' end
          else 'published'
        end,
        updated_at=now()
    where a.id=v_announcement;
  return true;
end
$function$;

create or replace function public.community_announcement_delivery_register_external(
  p_announcement_id uuid,
  p_provider text,
  p_provider_message_id text
) returns boolean
language plpgsql
security definer
set search_path = ''
as $function$
declare
  v_inserted integer;
begin
  if auth.jwt()->>'role' is distinct from 'service_role'
    or p_announcement_id is null
    or p_provider not in ('discord','yapper')
    or char_length(coalesce(p_provider_message_id,'')) not between 1 and 160 then
    raise exception 'Invalid external community delivery receipt' using errcode='42501';
  end if;

  insert into snoozer.community_announcement_deliveries(
    announcement_id,provider,status,attempts,next_attempt_at,
    provider_message_id,delivered_at,updated_at
  ) values (
    p_announcement_id,p_provider,'sent',1,now(),
    p_provider_message_id,now(),now()
  )
  on conflict (announcement_id,provider) do update
    set status='sent',attempts=greatest(snoozer.community_announcement_deliveries.attempts,1),
        lease_until=null,provider_message_id=excluded.provider_message_id,
        last_error=null,delivered_at=coalesce(snoozer.community_announcement_deliveries.delivered_at,now()),
        updated_at=now()
    where snoozer.community_announcement_deliveries.status in ('pending','processing','failed');

  get diagnostics v_inserted=row_count;
  if v_inserted=0 then return false; end if;

  update snoozer.community_announcements a
    set published_at=coalesce(a.published_at,now()),
        status=case
          when exists(select 1 from snoozer.community_announcement_deliveries d
            where d.announcement_id=a.id and (d.status in ('pending','processing') or (d.status='failed' and d.attempts<5)))
            then 'publishing'
          when exists(select 1 from snoozer.community_announcement_deliveries d
            where d.announcement_id=a.id and d.status='failed')
            then case when exists(select 1 from snoozer.community_announcement_deliveries d
              where d.announcement_id=a.id and d.status='sent') then 'partially_delivered' else 'failed' end
          else 'published'
        end,
        updated_at=now()
    where a.id=p_announcement_id;
  return true;
end
$function$;

create or replace function public.my_community_announcements()
returns jsonb
language plpgsql
security definer
set search_path = ''
as $function$
declare
  v_actor uuid := snoozer.verified_user();
  v_result jsonb;
begin
  update snoozer.community_announcement_deliveries d
    set status='sent',delivered_at=coalesce(d.delivered_at,now()),updated_at=now()
    from snoozer.community_announcements a
    where d.announcement_id=a.id and d.provider='website' and d.status='pending'
      and a.scheduled_at is not null and a.scheduled_at<=now() and a.status<>'cancelled';

  update snoozer.community_announcements a
    set status=case
      when exists(select 1 from snoozer.community_announcement_deliveries d where d.announcement_id=a.id
        and (d.status in ('pending','processing') or (d.status='failed' and d.attempts<5))) then 'publishing'
      when exists(select 1 from snoozer.community_announcement_deliveries d where d.announcement_id=a.id and d.status='failed') then
        case when exists(select 1 from snoozer.community_announcement_deliveries d where d.announcement_id=a.id and d.status='sent')
          then 'partially_delivered' else 'failed' end
      else 'published' end,
      published_at=coalesce(a.published_at,now()),updated_at=now()
    where a.status='scheduled' and a.scheduled_at<=now();

  select coalesce(jsonb_agg(jsonb_build_object(
    'id',a.id,'category',a.category,'title',a.title,'body',a.body,'priority',a.priority,
    'created_at',a.created_at,'published_at',a.published_at,'read_at',r.read_at
  ) order by coalesce(a.published_at,a.created_at) desc,a.id desc),'[]'::jsonb)
  into v_result
  from (
    select a.* from snoozer.community_announcements a
    join snoozer.community_announcement_deliveries d
      on d.announcement_id=a.id and d.provider='website' and d.status='sent'
    where a.status not in ('draft','cancelled')
      and (a.expires_at is null or a.expires_at>now())
      and not exists (
        select 1 from snoozer.community_notification_preferences p
        where p.owner_id=v_actor and p.provider='website' and p.category=a.category and p.enabled=false
      )
    order by coalesce(a.published_at,a.created_at) desc,a.id desc limit 50
  ) a
  left join snoozer.community_announcement_reads r
    on r.user_id=v_actor and r.announcement_id=a.id;
  return v_result;
end
$function$;

create or replace function public.mark_community_announcement_read(p_id uuid)
returns boolean
language plpgsql
security definer
set search_path = ''
as $function$
declare
  v_actor uuid := snoozer.verified_user();
begin
  if p_id is null then raise exception 'Announcement ID is required' using errcode='22023'; end if;
  if not exists (
    select 1 from snoozer.community_announcement_deliveries d
    join snoozer.community_announcements a on a.id=d.announcement_id
    where d.announcement_id=p_id and d.provider='website' and d.status='sent'
      and a.status not in ('draft','cancelled')
  ) then return false; end if;
  insert into snoozer.community_announcement_reads(user_id,announcement_id)
  values(v_actor,p_id) on conflict(user_id,announcement_id) do nothing;
  return true;
end
$function$;

create or replace function public.my_community_notification_preferences()
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $function$
declare
  v_actor uuid := snoozer.verified_user();
begin
  return (
    select coalesce(jsonb_agg(jsonb_build_object(
      'provider',x.provider,'category',x.category,
      'enabled',coalesce(p.enabled,x.default_enabled),
      'configured',p.owner_id is not null,
      'connected',x.connected
    ) order by x.category,x.provider),'[]'::jsonb)
    from (
      select provider,category,
        case when provider='website' then true else false end as default_enabled,
        case
          when provider='website' then true
          when provider='discord' then exists(select 1 from auth.identities i where i.user_id=v_actor and i.provider='discord')
          when provider='yapper' then exists(select 1 from snoozer.yapper_auth_identities y where y.user_id=v_actor)
        end as connected
      from unnest(array['website','discord','yapper']::text[]) provider
      cross join unnest(array['updates','events','giveaways']::text[]) category
    ) x
    left join snoozer.community_notification_preferences p
      on p.owner_id=v_actor and p.provider=x.provider and p.category=x.category
  );
end
$function$;

create or replace function public.set_my_community_notification_preference(
  p_provider text,p_category text,p_enabled boolean
) returns boolean
language plpgsql
security definer
set search_path = ''
as $function$
declare
  v_actor uuid := snoozer.verified_user();
begin
  if p_provider not in ('website','discord','yapper')
    or p_category not in ('updates','events','giveaways') or p_enabled is null then
    raise exception 'Invalid community notification preference' using errcode='22023';
  end if;
  if p_provider='discord' and not exists(select 1 from auth.identities i where i.user_id=v_actor and i.provider='discord') then
    raise exception 'Link your Discord identity before changing Discord notification preferences' using errcode='42501';
  end if;
  if p_provider='yapper' and not exists(select 1 from snoozer.yapper_auth_identities y where y.user_id=v_actor) then
    raise exception 'Link your Yapper identity before changing Yapper notification preferences' using errcode='42501';
  end if;

  insert into snoozer.community_notification_preferences(owner_id,provider,category,enabled,updated_at)
  values(v_actor,p_provider,p_category,p_enabled,now())
  on conflict(owner_id,provider,category) do update
    set enabled=excluded.enabled,updated_at=excluded.updated_at;

  if p_provider in ('discord','yapper') then
    insert into snoozer.community_notification_sync(owner_id,provider,category,enabled)
    values(v_actor,p_provider,p_category,p_enabled)
    on conflict(owner_id,provider,category) do update set
      enabled=excluded.enabled,status='pending',attempts=0,next_attempt_at=now(),
      lease_until=null,last_error=null,updated_at=now();
  end if;
  return true;
end
$function$;

create or replace function public.community_notification_preference_baseline_targets(
  p_provider text,p_limit integer default 100
) returns jsonb
language plpgsql
security definer
set search_path = ''
as $function$
declare
  v_result jsonb;
begin
  if auth.jwt()->>'role' is distinct from 'service_role'
    or p_provider not in ('discord','yapper') then
    raise exception 'Service role and a valid provider are required' using errcode='42501';
  end if;
  if p_provider='discord' then
    select coalesce(jsonb_agg(jsonb_build_object(
      'owner_id',x.owner_id,'provider_user_id',x.provider_user_id,'category',x.category
    )),'[]'::jsonb)
    into v_result
    from (
      select i.user_id as owner_id,i.provider_id as provider_user_id,c.category
      from auth.identities i
      cross join unnest(array['updates','events','giveaways']::text[]) c(category)
      left join snoozer.community_notification_preferences p
        on p.owner_id=i.user_id and p.provider='discord' and p.category=c.category
      where i.provider='discord' and p.owner_id is null
      order by i.user_id,c.category
      limit least(greatest(coalesce(p_limit,100),1),500)
    ) x;
  else
    select coalesce(jsonb_agg(jsonb_build_object(
      'owner_id',x.owner_id,'provider_user_id',x.provider_user_id,'category',x.category
    )),'[]'::jsonb)
    into v_result
    from (
      select y.user_id as owner_id,y.yapper_user_id as provider_user_id,c.category
      from snoozer.yapper_auth_identities y
      cross join unnest(array['updates','events','giveaways']::text[]) c(category)
      left join snoozer.community_notification_preferences p
        on p.owner_id=y.user_id and p.provider='yapper' and p.category=c.category
      where p.owner_id is null
      order by y.user_id,c.category
      limit least(greatest(coalesce(p_limit,100),1),500)
    ) x;
  end if;
  return v_result;
end
$function$;

create or replace function public.community_notification_preference_set_from_provider(
  p_provider text,p_external_user_id text,p_category text,p_enabled boolean
) returns boolean
language plpgsql
security definer
set search_path = ''
as $function$
declare
  v_owner uuid;
begin
  if auth.jwt()->>'role' is distinct from 'service_role'
    or p_provider not in ('discord','yapper')
    or p_category not in ('updates','events','giveaways')
    or p_enabled is null
    or char_length(coalesce(p_external_user_id,'')) not between 1 and 128 then
    raise exception 'Invalid community preference provider update' using errcode='42501';
  end if;

  if p_provider='discord' then
    select i.user_id into v_owner from auth.identities i
      where i.provider='discord' and i.provider_id=p_external_user_id limit 1;
  else
    select y.user_id into v_owner from snoozer.yapper_auth_identities y
      where y.yapper_user_id=p_external_user_id limit 1;
  end if;
  if v_owner is null then return false; end if;

  insert into snoozer.community_notification_preferences(owner_id,provider,category,enabled,updated_at)
  values(v_owner,p_provider,p_category,p_enabled,now())
  on conflict(owner_id,provider,category) do update
    set enabled=excluded.enabled,updated_at=excluded.updated_at;
  return true;
end
$function$;

create or replace function public.community_notification_sync_claim(
  p_provider text,p_limit integer default 10
) returns jsonb
language plpgsql
security definer
set search_path = ''
as $function$
declare
  v_result jsonb;
begin
  if auth.jwt()->>'role' is distinct from 'service_role' or p_provider not in ('discord','yapper') then
    raise exception 'Service role and a valid provider are required' using errcode='42501';
  end if;

  with due as (
    select id from snoozer.community_notification_sync
    where provider=p_provider and attempts<5 and next_attempt_at<=now()
      and (status='pending' or (status='processing' and (lease_until is null or lease_until<now())))
    order by next_attempt_at,created_at,id
    limit least(greatest(coalesce(p_limit,10),1),50)
    for update skip locked
  ), claimed as (
    update snoozer.community_notification_sync s
    set status='processing',attempts=s.attempts+1,lease_until=now()+interval '3 minutes',updated_at=now()
    from due where s.id=due.id
    returning s.id,s.owner_id,s.provider,s.category,s.enabled,s.attempts
  )
  select coalesce(jsonb_agg(jsonb_build_object(
    'id',c.id,'owner_id',c.owner_id,'provider',c.provider,'category',c.category,
    'enabled',c.enabled,'attempts',c.attempts,
    'provider_user_id',case when p_provider='discord' then
      (select i.provider_id from auth.identities i where i.user_id=c.owner_id and i.provider='discord' limit 1)
      else (select y.yapper_user_id from snoozer.yapper_auth_identities y where y.user_id=c.owner_id limit 1) end
  )),'[]'::jsonb) into v_result
  from claimed c;
  return v_result;
end
$function$;

create or replace function public.community_notification_sync_finish(
  p_id uuid,p_success boolean,p_error text default null
) returns boolean
language plpgsql
security definer
set search_path = ''
as $function$
begin
  if auth.jwt()->>'role' is distinct from 'service_role' or p_id is null or p_success is null then
    raise exception 'Service role and a valid preference sync result are required' using errcode='42501';
  end if;
  update snoozer.community_notification_sync
    set status=case when p_success then 'done' when attempts>=5 then 'failed' else 'pending' end,
        lease_until=null,last_error=case when p_success then null else left(regexp_replace(coalesce(p_error,'Provider role sync failed'),'[[:cntrl:]]',' ','g'),1000) end,
        next_attempt_at=case when p_success then next_attempt_at else now()+make_interval(mins=>least(240,power(2::numeric,least(attempts,8))::integer)) end,
        updated_at=now()
    where id=p_id and status='processing' and lease_until>=now();
  return found;
end
$function$;

create or replace function snoozer.enqueue_community_maintenance_announcement()
returns trigger
language plpgsql
security definer
set search_path = ''
as $function$
declare
  v_enabled boolean;
  v_title text;
  v_body text;
begin
  if new.name is distinct from 'maintenance_enabled' or old.value is not distinct from new.value then
    return new;
  end if;
  v_enabled := new.value;
  if v_enabled then
    v_title := 'Snoozer maintenance mode enabled';
    v_body := 'Snoozer has entered maintenance mode while the team carries out platform work. Some website features may be temporarily unavailable. We will post here when normal service resumes.';
  else
    v_title := 'Snoozer maintenance complete';
    v_body := 'Maintenance mode has been switched off. Snoozer has returned to normal website operation.';
  end if;
  perform snoozer.community_announcement_create_internal(
    'updates',v_title,v_body,'important','system',null,
    'maintenance:'||new.value::text||':'||txid_current()::text,
    null,array['website','discord','yapper']::text[],null
  );
  return new;
end
$function$;

revoke all on function snoozer.enqueue_community_maintenance_announcement() from public,anon,authenticated,service_role;
drop trigger if exists discord_maintenance_announcement on snoozer.platform_settings;
drop trigger if exists yapper_maintenance_announcement on snoozer.platform_settings;
drop trigger if exists community_maintenance_announcement on snoozer.platform_settings;
create trigger community_maintenance_announcement
after update of value on snoozer.platform_settings
for each row execute function snoozer.enqueue_community_maintenance_announcement();

create or replace function snoozer.enqueue_community_status_incident_announcement()
returns trigger
language plpgsql
security definer
set search_path = ''
as $function$
declare
  v_body text;
  v_key text;
  v_priority text;
begin
  if not coalesce(new.public_visible,false) then return new; end if;
  -- Incident updates are announced by the public incident-update trigger below.
  -- This trigger announces only initial publication or a deliberate visibility change.
  if tg_op='UPDATE' and (coalesce(old.public_visible,false) or not new.public_visible) then
    return new;
  end if;
  v_priority := case when new.severity='critical' then 'critical' when new.severity='major' then 'important' else 'normal' end;
  v_body := left('Status: '||upper(replace(new.status,'_',' '))||E'\n'
    ||'Severity: '||upper(new.severity)||E'\n\n'||new.description,2000);

  v_key := 'status-incident:'||new.id::text||':'||new.updated_at::text;
  perform snoozer.community_announcement_create_internal(
    'updates','Snoozer service incident: '||new.title,v_body,v_priority,'system',null,v_key,
    null,array['website','discord','yapper']::text[],null
  );
  return new;
end
$function$;
revoke all on function snoozer.enqueue_community_status_incident_announcement() from public,anon,authenticated,service_role;
drop trigger if exists community_status_incident_announcement on public.status_incidents;
create trigger community_status_incident_announcement
after insert or update on public.status_incidents
for each row execute function snoozer.enqueue_community_status_incident_announcement();

create or replace function snoozer.enqueue_community_status_update_announcement()
returns trigger
language plpgsql
security definer
set search_path = ''
as $function$
declare
  v_incident public.status_incidents;
begin
  if new.visibility<>'public' then return new; end if;
  select * into v_incident from public.status_incidents where id=new.incident_id and public_visible=true;
  if not found then return new; end if;
  -- The Owner create-incident RPC writes a public update that repeats the
  -- incident description. The incident INSERT trigger already published it.
  if new.status=v_incident.status and new.message=v_incident.description then return new; end if;
  perform snoozer.community_announcement_create_internal(
    'updates','Snoozer service incident update',
    left('Incident: '||v_incident.title||E'\nStatus: '||upper(replace(new.status,'_',' '))||E'\n\n'||new.message,2000),

    case when v_incident.severity='critical' then 'critical' when v_incident.severity='major' then 'important' else 'normal' end,
    'system',null,'status-update:'||new.id::text,null,
    array['website','discord','yapper']::text[],null
  );
  return new;
end
$function$;
revoke all on function snoozer.enqueue_community_status_update_announcement() from public,anon,authenticated,service_role;
drop trigger if exists community_status_update_announcement on public.status_incident_updates;
create trigger community_status_update_announcement
after insert on public.status_incident_updates
for each row execute function snoozer.enqueue_community_status_update_announcement();

create or replace function snoozer.enqueue_community_status_maintenance_announcement()
returns trigger
language plpgsql
security definer
set search_path = ''
as $function$
declare
  v_title text;
  v_body text;
begin
  if not coalesce(new.public_visible,false) then return new; end if;
  if tg_op='UPDATE' and old.status is not distinct from new.status
    and old.title is not distinct from new.title
    and old.description is not distinct from new.description
    and old.starts_at is not distinct from new.starts_at
    and old.ends_at is not distinct from new.ends_at then return new; end if;
  v_title := case new.status
    when 'scheduled' then 'Scheduled Snoozer maintenance'
    when 'in_progress' then 'Snoozer maintenance underway'
    when 'completed' then 'Snoozer maintenance complete'
    else 'Snoozer maintenance update' end;
  v_body := left(new.description||E'\n\n'||'Start: '||
    to_char(new.starts_at at time zone 'Europe/London','DD Mon YYYY HH24:MI "UK time"')||E'\n'||'End: '||
    to_char(new.ends_at at time zone 'Europe/London','DD Mon YYYY HH24:MI "UK time"'),2000);

  perform snoozer.community_announcement_create_internal(
    'updates',v_title,v_body,'important','system',null,
    'status-maintenance:'||new.id::text||':'||new.status||':'||new.updated_at::text,
    null,array['website','discord','yapper']::text[],null
  );
  return new;
end
$function$;
revoke all on function snoozer.enqueue_community_status_maintenance_announcement() from public,anon,authenticated,service_role;
drop trigger if exists community_status_maintenance_announcement on public.status_maintenance_windows;
create trigger community_status_maintenance_announcement
after insert or update on public.status_maintenance_windows
for each row execute function snoozer.enqueue_community_status_maintenance_announcement();

revoke all on function public.community_announcement_create_service(text,text,text,text,text,text,text,text[],timestamptz)
  from public,anon,authenticated,service_role;
revoke all on function public.owner_community_announcement_create(text,text,text,text,text[],timestamptz)
  from public,anon,service_role;
revoke all on function public.owner_community_announcement_list(integer)
  from public,anon,service_role;
revoke all on function public.owner_community_announcement_save_draft(text,text,text,text)
  from public,anon,service_role;
revoke all on function public.owner_community_announcement_publish_draft(uuid,text[],timestamptz)
  from public,anon,service_role;
revoke all on function public.owner_community_announcement_cancel(uuid)
  from public,anon,service_role;
revoke all on function public.owner_community_announcement_retry(uuid,text)
  from public,anon,service_role;
revoke all on function public.community_announcement_delivery_claim(text,integer)
  from public,anon,authenticated,service_role;
revoke all on function public.community_announcement_delivery_finish(uuid,boolean,text,text)
  from public,anon,authenticated,service_role;
revoke all on function public.community_announcement_delivery_register_external(uuid,text,text)
  from public,anon,authenticated,service_role;
revoke all on function public.my_community_announcements()
  from public,anon,service_role;
revoke all on function public.mark_community_announcement_read(uuid)
  from public,anon,service_role;
revoke all on function public.my_community_notification_preferences()
  from public,anon,service_role;
revoke all on function public.set_my_community_notification_preference(text,text,boolean)
  from public,anon,service_role;
revoke all on function public.community_notification_preference_set_from_provider(text,text,text,boolean)
  from public,anon,authenticated,service_role;
revoke all on function public.community_notification_preference_baseline_targets(text,integer)
  from public,anon,authenticated,service_role;
revoke all on function public.community_notification_sync_claim(text,integer)
  from public,anon,authenticated,service_role;
revoke all on function public.community_notification_sync_finish(uuid,boolean,text)
  from public,anon,authenticated,service_role;

grant execute on function public.community_announcement_create_service(text,text,text,text,text,text,text,text[],timestamptz)
  to service_role;
grant execute on function public.owner_community_announcement_create(text,text,text,text,text[],timestamptz)
  to authenticated;
grant execute on function public.owner_community_announcement_list(integer)
  to authenticated;
grant execute on function public.owner_community_announcement_save_draft(text,text,text,text)
  to authenticated;
grant execute on function public.owner_community_announcement_publish_draft(uuid,text[],timestamptz)
  to authenticated;
grant execute on function public.owner_community_announcement_cancel(uuid)
  to authenticated;
grant execute on function public.owner_community_announcement_retry(uuid,text)
  to authenticated;
grant execute on function public.community_announcement_delivery_claim(text,integer)
  to service_role;
grant execute on function public.community_announcement_delivery_finish(uuid,boolean,text,text)
  to service_role;
grant execute on function public.community_announcement_delivery_register_external(uuid,text,text)
  to service_role;
grant execute on function public.my_community_announcements()
  to authenticated;
grant execute on function public.mark_community_announcement_read(uuid)
  to authenticated;
grant execute on function public.my_community_notification_preferences()
  to authenticated;
grant execute on function public.set_my_community_notification_preference(text,text,boolean)
  to authenticated;
grant execute on function public.community_notification_preference_set_from_provider(text,text,text,boolean)
  to service_role;
grant execute on function public.community_notification_preference_baseline_targets(text,integer)
  to service_role;
grant execute on function public.community_notification_sync_claim(text,integer)
  to service_role;
grant execute on function public.community_notification_sync_finish(uuid,boolean,text)
  to service_role;

commit;

