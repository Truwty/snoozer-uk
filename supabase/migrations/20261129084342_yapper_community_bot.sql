
create schema if not exists snoozer;

create table if not exists snoozer.yapper_bot_state (
  server_id text primary key check (server_id ~* '^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$'),
  bot_user_id text check (bot_user_id is null or bot_user_id ~* '^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$'),
  event_cursor text not null default '0' check (char_length(event_cursor) between 1 and 100),
  config jsonb not null default '{}'::jsonb check (jsonb_typeof(config)='object' and octet_length(config::text)<=32768),
  updated_at timestamptz not null default now()
);

create table if not exists snoozer.yapper_bot_resources (
  server_id text not null check (server_id ~* '^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$'),
  resource_key text not null check (resource_key ~ '^[a-z][a-z0-9_]{1,79}$'),
  resource_type text not null check (resource_type in ('category','text','voice','role')),
  external_id text not null check (external_id ~* '^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$'),
  name text not null check (char_length(name) between 1 and 100),
  updated_at timestamptz not null default now(),
  primary key (server_id,resource_key),
  unique (server_id,external_id)
);
create index if not exists yapper_bot_resources_type on snoozer.yapper_bot_resources(server_id,resource_type);

create table if not exists snoozer.yapper_bot_backups (
  id uuid primary key default gen_random_uuid(),
  server_id text not null check (server_id ~* '^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$'),
  snapshot jsonb not null check (jsonb_typeof(snapshot)='object' and octet_length(snapshot::text)<=1048576),
  created_by text not null check (created_by ~* '^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$'),
  created_at timestamptz not null default now()
);
create index if not exists yapper_bot_backups_recent on snoozer.yapper_bot_backups(server_id,created_at desc);

create table if not exists snoozer.yapper_bot_tickets (
  id uuid primary key default gen_random_uuid(),
  server_id text not null check (server_id ~* '^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$'),
  owner_id text not null check (owner_id ~* '^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$'),
  dm_channel_id text not null check (dm_channel_id ~* '^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$'),
  category text not null check (category in ('account','billing','technical','bug','report','general')),
  subject text not null check (char_length(subject) between 4 and 120),
  details text not null check (char_length(details) between 4 and 3000),
  status text not null default 'open' check (status in ('open','claimed','waiting_member','waiting_staff','resolved','closed')),
  priority text not null default 'normal' check (priority in ('low','normal','high','urgent')),
  assigned_to text check (assigned_to is null or assigned_to ~* '^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$'),
  transcript jsonb not null default '[]'::jsonb check (jsonb_typeof(transcript)='array' and octet_length(transcript::text)<=524288),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  closed_at timestamptz
);
create unique index if not exists yapper_bot_one_active_ticket_per_owner
  on snoozer.yapper_bot_tickets(server_id,owner_id)
  where status in ('open','claimed','waiting_member','waiting_staff');
create index if not exists yapper_bot_ticket_queue on snoozer.yapper_bot_tickets(server_id,status,priority,created_at);

create table if not exists snoozer.yapper_bot_ticket_events (
  id uuid primary key default gen_random_uuid(),
  ticket_id uuid not null references snoozer.yapper_bot_tickets(id) on delete cascade,
  actor_id text check (actor_id is null or actor_id ~* '^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$'),
  event_type text not null check (event_type in ('opened','claimed','assigned','priority','status','closed','reopened','note','message','transcript')),
  payload jsonb not null default '{}'::jsonb check (jsonb_typeof(payload)='object' and octet_length(payload::text)<=16384),
  created_at timestamptz not null default now()
);
create index if not exists yapper_bot_ticket_events_ticket on snoozer.yapper_bot_ticket_events(ticket_id,created_at);

create table if not exists snoozer.yapper_bot_moderation_cases (
  id uuid primary key default gen_random_uuid(),
  case_number bigint generated always as identity unique,
  server_id text not null check (server_id ~* '^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$'),
  target_id text not null check (target_id ~* '^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$'),
  moderator_id text not null check (moderator_id ~* '^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$'),
  action text not null check (action in ('warn','timeout','kick','ban','unban','note')),
  reason text not null check (char_length(reason) between 3 and 1000),
  duration_minutes integer check (duration_minutes is null or duration_minutes between 1 and 43200),
  status text not null default 'active' check (status in ('active','appealed','overturned','closed','expired')),
  metadata jsonb not null default '{}'::jsonb check (jsonb_typeof(metadata)='object' and octet_length(metadata::text)<=16384),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists yapper_bot_cases_target on snoozer.yapper_bot_moderation_cases(server_id,target_id,created_at desc);

create table if not exists snoozer.yapper_bot_appeals (
  id uuid primary key default gen_random_uuid(),
  case_id uuid not null references snoozer.yapper_bot_moderation_cases(id) on delete cascade,
  appellant_id text not null check (appellant_id ~* '^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$'),
  reason text not null check (char_length(reason) between 15 and 2000),
  status text not null default 'open' check (status in ('open','review','accepted','rejected')),
  response text check (response is null or char_length(response)<=2000),
  reviewed_by text check (reviewed_by is null or reviewed_by ~* '^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$'),
  created_at timestamptz not null default now(),
  reviewed_at timestamptz
);
create index if not exists yapper_bot_appeals_queue on snoozer.yapper_bot_appeals(status,created_at);

create table if not exists snoozer.yapper_bot_submissions (
  id uuid primary key default gen_random_uuid(),
  server_id text not null check (server_id ~* '^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$'),
  kind text not null check (kind in ('suggestion','bug','poll','event')),
  author_id text not null check (author_id ~* '^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$'),
  title text not null check (char_length(title) between 4 and 140),
  body text not null check (char_length(body) between 10 and 5000),
  status text not null default 'open' check (status in ('open','approved','rejected','closed','scheduled')),
  message_id text check (message_id is null or message_id ~* '^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$'),
  channel_id text check (channel_id is null or channel_id ~* '^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{12}$'),
  metadata jsonb not null default '{}'::jsonb check (jsonb_typeof(metadata)='object' and octet_length(metadata::text)<=32768),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists yapper_bot_submissions_queue on snoozer.yapper_bot_submissions(server_id,kind,status,created_at desc);

create table if not exists snoozer.yapper_bot_votes (
  submission_id uuid not null references snoozer.yapper_bot_submissions(id) on delete cascade,
  voter_id text not null check (voter_id ~* '^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$'),
  choice text not null check (choice in ('up','down','yes','no')),
  created_at timestamptz not null default now(),
  primary key(submission_id,voter_id)
);

create table if not exists snoozer.yapper_bot_event_receipts (
  event_id text primary key check (char_length(event_id) between 1 and 120),
  event_type text not null check (char_length(event_type) between 1 and 80),
  processed_at timestamptz not null default now()
);
create index if not exists yapper_bot_event_receipts_retention on snoozer.yapper_bot_event_receipts(processed_at);

do $$
declare t text;
begin
  foreach t in array array[
    'yapper_bot_state','yapper_bot_resources','yapper_bot_backups','yapper_bot_tickets',
    'yapper_bot_ticket_events','yapper_bot_moderation_cases','yapper_bot_appeals',
    'yapper_bot_submissions','yapper_bot_votes','yapper_bot_event_receipts'
  ] loop
    execute format('alter table snoozer.%I enable row level security',t);
    execute format('revoke all on snoozer.%I from public,anon,authenticated,service_role',t);
  end loop;
end $$;

create or replace function public.yapper_bot_state_get(p_server_id text)
returns jsonb language sql stable security definer set search_path='' as $$
  select coalesce(
    (select jsonb_build_object('server_id',server_id,'bot_user_id',bot_user_id,
      'event_cursor',event_cursor,'config',config,'updated_at',updated_at)
     from snoozer.yapper_bot_state where server_id=p_server_id),
    jsonb_build_object('server_id',p_server_id,'bot_user_id',null,'event_cursor','0','config','{}'::jsonb)
  )
$$;

create or replace function public.yapper_bot_state_set(p_server_id text,p_bot_user_id text,p_event_cursor text,p_config jsonb default '{}'::jsonb)
returns boolean language plpgsql security definer set search_path='' as $$
begin
  if p_server_id !~* '^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$'
    or (p_bot_user_id is not null and p_bot_user_id !~* '^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$')
    or char_length(coalesce(p_event_cursor,'')) not between 1 and 100
    or jsonb_typeof(coalesce(p_config,'{}'::jsonb))<>'object'
    or octet_length(coalesce(p_config,'{}'::jsonb)::text)>32768 then
    raise exception 'Invalid Yapper bot state';
  end if;
  insert into snoozer.yapper_bot_state(server_id,bot_user_id,event_cursor,config)
    values(p_server_id,p_bot_user_id,p_event_cursor,coalesce(p_config,'{}'::jsonb))
    on conflict(server_id) do update set bot_user_id=excluded.bot_user_id,event_cursor=excluded.event_cursor,
      config=excluded.config,updated_at=now();
  return true;
end $$;

create or replace function public.yapper_bot_register_resources(p_server_id text,p_resources jsonb)
returns boolean language plpgsql security definer set search_path='' as $$
declare item jsonb; seen text[] := '{}'; k text; rt text; rid text; nm text;
begin
  if p_server_id !~* '^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$'
    or jsonb_typeof(p_resources)<>'array' or jsonb_array_length(p_resources)>250 then return false; end if;
  delete from snoozer.yapper_bot_resources where server_id=p_server_id;
  for item in select value from jsonb_array_elements(p_resources) loop
    k:=item->>'resource_key'; rt:=item->>'resource_type'; rid:=item->>'external_id'; nm:=item->>'name';
    if k !~ '^[a-z][a-z0-9_]{1,79}$' or rt not in ('category','text','voice','role')
      or rid !~* '^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$'
      or char_length(coalesce(nm,'')) not between 1 and 100 or k=any(seen) then
      raise exception 'Invalid Yapper resource registry';
    end if;
    seen:=array_append(seen,k);
    insert into snoozer.yapper_bot_resources(server_id,resource_key,resource_type,external_id,name)
      values(p_server_id,k,rt,rid,nm);
  end loop;
  return true;
end $$;

create or replace function public.yapper_bot_resources_get(p_server_id text)
returns jsonb language sql stable security definer set search_path='' as $$
  select coalesce(jsonb_agg(jsonb_build_object('resource_key',resource_key,'resource_type',resource_type,
    'external_id',external_id,'name',name) order by resource_type,resource_key),'[]'::jsonb)
  from snoozer.yapper_bot_resources where server_id=p_server_id
$$;

create or replace function public.yapper_bot_save_backup(p_server_id text,p_actor text,p_snapshot jsonb)
returns uuid language plpgsql security definer set search_path='' as $$
declare result uuid;
begin
  if p_server_id !~* '^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$'
    or p_actor !~* '^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$'
    or jsonb_typeof(p_snapshot)<>'object' or octet_length(p_snapshot::text)>1048576 then
    raise exception 'Invalid Yapper server backup';
  end if;
  insert into snoozer.yapper_bot_backups(server_id,created_by,snapshot)
    values(p_server_id,p_actor,p_snapshot) returning id into result;
  return result;
end $$;

create or replace function public.yapper_bot_latest_backup(p_server_id text)
returns jsonb language sql stable security definer set search_path='' as $$
  select to_jsonb(b) from snoozer.yapper_bot_backups b where server_id=p_server_id
  order by created_at desc limit 1
$$;

create or replace function public.yapper_bot_prune_backups(p_server_id text,p_keep integer default 30)
returns integer language plpgsql security definer set search_path='' as $$
declare removed integer;
begin
  delete from snoozer.yapper_bot_backups where id in (
    select id from snoozer.yapper_bot_backups where server_id=p_server_id
    order by created_at desc offset least(greatest(coalesce(p_keep,30),1),100)
  );
  get diagnostics removed=row_count;
  return removed;
end $$;

create or replace function public.yapper_bot_record_event(p_event_id text,p_event_type text)
returns boolean language plpgsql security definer set search_path='' as $$
declare inserted integer;
begin
  if char_length(coalesce(p_event_id,'')) not between 1 and 120
    or char_length(coalesce(p_event_type,'')) not between 1 and 80 then raise exception 'Invalid Yapper event receipt'; end if;
  insert into snoozer.yapper_bot_event_receipts(event_id,event_type) values(p_event_id,p_event_type)
    on conflict(event_id) do nothing;
  get diagnostics inserted=row_count;
  return inserted=1;
end $$;

create or replace function public.yapper_bot_open_ticket(
  p_server_id text,p_owner_id text,p_dm_channel_id text,p_category text,p_subject text,p_details text
) returns jsonb language plpgsql security definer set search_path='' as $$
declare ticket snoozer.yapper_bot_tickets;
begin
  if p_server_id !~* '^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$'
    or p_owner_id !~* '^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$'
    or p_dm_channel_id !~* '^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$'
    or p_category not in ('account','billing','technical','bug','report','general')
    or char_length(coalesce(p_subject,'')) not between 4 and 120
    or char_length(coalesce(p_details,'')) not between 4 and 3000 then raise exception 'Invalid Yapper ticket'; end if;
  perform pg_advisory_xact_lock(hashtextextended(p_server_id||':'||p_owner_id,9482));
  select * into ticket from snoozer.yapper_bot_tickets
   where server_id=p_server_id and owner_id=p_owner_id
     and status in ('open','claimed','waiting_member','waiting_staff')
   order by created_at desc limit 1 for update;
  if found then return jsonb_build_object('created',false,'ticket',to_jsonb(ticket)); end if;
  insert into snoozer.yapper_bot_tickets(server_id,owner_id,dm_channel_id,category,subject,details,transcript)
    values(p_server_id,p_owner_id,p_dm_channel_id,p_category,p_subject,p_details,
      jsonb_build_array(jsonb_build_object('direction','member','content',p_details,'at',now())))
    returning * into ticket;
  insert into snoozer.yapper_bot_ticket_events(ticket_id,actor_id,event_type,payload)
    values(ticket.id,p_owner_id,'opened',jsonb_build_object('category',p_category,'subject',p_subject));
  return jsonb_build_object('created',true,'ticket',to_jsonb(ticket));
end $$;

create or replace function public.yapper_bot_ticket_for_owner(p_server_id text,p_owner_id text)
returns jsonb language sql stable security definer set search_path='' as $$
  select to_jsonb(t) from snoozer.yapper_bot_tickets t
  where server_id=p_server_id and owner_id=p_owner_id and status in ('open','claimed','waiting_member','waiting_staff')
  order by created_at desc limit 1
$$;

create or replace function public.yapper_bot_ticket_append_message(p_ticket_id uuid,p_actor text,p_direction text,p_content text)
returns boolean language plpgsql security definer set search_path='' as $$
declare current_transcript jsonb;
begin
  if p_ticket_id is null or p_actor !~* '^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$'
    or p_direction not in ('member','staff') or char_length(coalesce(p_content,'')) not between 1 and 2000 then
    raise exception 'Invalid Yapper ticket message';
  end if;
  select transcript into current_transcript from snoozer.yapper_bot_tickets where id=p_ticket_id
    and status in ('open','claimed','waiting_member','waiting_staff') for update;
  if not found then return false; end if;
  if octet_length((current_transcript||jsonb_build_array(jsonb_build_object(
    'direction',p_direction,'actor_id',p_actor,'content',p_content,'at',now()
  )))::text)>524288 then raise exception 'Ticket transcript reached its storage limit'; end if;
  update snoozer.yapper_bot_tickets set transcript=transcript||jsonb_build_array(jsonb_build_object(
    'direction',p_direction,'actor_id',p_actor,'content',p_content,'at',now()
  )),updated_at=now() where id=p_ticket_id;
  insert into snoozer.yapper_bot_ticket_events(ticket_id,actor_id,event_type,payload)
    values(p_ticket_id,p_actor,'message',jsonb_build_object('direction',p_direction,'content_length',char_length(p_content)));
  return true;
end $$;

create or replace function public.yapper_bot_ticket_action(p_ticket_id uuid,p_actor text,p_action text,p_payload jsonb default '{}'::jsonb)
returns jsonb language plpgsql security definer set search_path='' as $$
declare ticket snoozer.yapper_bot_tickets;
begin
  if p_ticket_id is null or p_actor !~* '^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$'
    or p_action not in ('claim','priority','close','reopen','waiting_member','waiting_staff','note')
    or jsonb_typeof(coalesce(p_payload,'{}'::jsonb))<>'object' then raise exception 'Invalid Yapper ticket action'; end if;
  select * into ticket from snoozer.yapper_bot_tickets where id=p_ticket_id for update;
  if not found then raise exception 'Ticket not found'; end if;
  if p_action='claim' then
    update snoozer.yapper_bot_tickets set assigned_to=p_actor,status='claimed',updated_at=now() where id=p_ticket_id returning * into ticket;
  elsif p_action='priority' then
    if p_payload->>'priority' not in ('low','normal','high','urgent') then raise exception 'Invalid ticket priority'; end if;
    update snoozer.yapper_bot_tickets set priority=p_payload->>'priority',updated_at=now() where id=p_ticket_id returning * into ticket;
  elsif p_action='close' or p_action='waiting_member' or p_action='waiting_staff' then
    update snoozer.yapper_bot_tickets set status=p_action,closed_at=case when p_action='close' then now() else null end,
      updated_at=now() where id=p_ticket_id returning * into ticket;
  elsif p_action='reopen' then
    update snoozer.yapper_bot_tickets set status='open',closed_at=null,updated_at=now() where id=p_ticket_id returning * into ticket;
  else
    if char_length(coalesce(p_payload->>'body','')) not between 1 and 3000 then raise exception 'Invalid staff note'; end if;
    insert into snoozer.yapper_bot_ticket_events(ticket_id,actor_id,event_type,payload)
      values(p_ticket_id,p_actor,'note',jsonb_build_object('body',p_payload->>'body'));
  end if;
  if p_action<>'note' then
    insert into snoozer.yapper_bot_ticket_events(ticket_id,actor_id,event_type,payload)
      values(p_ticket_id,p_actor,case when p_action='close' then 'closed' when p_action='reopen' then 'reopened'
        when p_action='claim' then 'claimed' when p_action='priority' then 'priority' else 'status' end,
        jsonb_build_object('action',p_action,'payload',coalesce(p_payload,'{}'::jsonb)));
  end if;
  return to_jsonb(ticket);
end $$;

create or replace function public.yapper_bot_ticket_queue(p_server_id text,p_limit integer default 50)
returns jsonb language sql stable security definer set search_path='' as $$
  select coalesce(jsonb_agg(to_jsonb(q)),'[]'::jsonb) from (
    select id,owner_id,category,subject,status,priority,assigned_to,created_at,updated_at
    from snoozer.yapper_bot_tickets where server_id=p_server_id
      and status in ('open','claimed','waiting_member','waiting_staff')
    order by case priority when 'urgent' then 1 when 'high' then 2 when 'normal' then 3 else 4 end,created_at
    limit least(greatest(coalesce(p_limit,50),1),100)
  ) q
$$;

create or replace function public.yapper_bot_create_case(
  p_server_id text,p_target text,p_moderator text,p_action text,p_reason text,p_duration_minutes integer default null
) returns jsonb language plpgsql security definer set search_path='' as $$
declare result snoozer.yapper_bot_moderation_cases;
begin
  if p_server_id !~* '^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$'
    or p_target !~* '^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$'
    or p_moderator !~* '^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$'
    or p_action not in ('warn','timeout','kick','ban','unban','note')
    or char_length(coalesce(p_reason,'')) not between 3 and 1000
    or (p_duration_minutes is not null and p_duration_minutes not between 1 and 43200) then
    raise exception 'Invalid Yapper moderation case';
  end if;
  insert into snoozer.yapper_bot_moderation_cases(server_id,target_id,moderator_id,action,reason,duration_minutes)
    values(p_server_id,p_target,p_moderator,p_action,p_reason,p_duration_minutes) returning * into result;
  return to_jsonb(result);
end $$;

create or replace function public.yapper_bot_case_history(p_server_id text,p_target text,p_limit integer default 25)
returns jsonb language sql stable security definer set search_path='' as $$
  select coalesce(jsonb_agg(to_jsonb(q)),'[]'::jsonb) from (
    select case_number,id,target_id,moderator_id,action,reason,duration_minutes,status,created_at
    from snoozer.yapper_bot_moderation_cases where server_id=p_server_id and target_id=p_target
    order by created_at desc limit least(greatest(coalesce(p_limit,25),1),100)
  ) q
$$;

create or replace function public.yapper_bot_create_appeal(p_case_id uuid,p_appellant text,p_reason text)
returns jsonb language plpgsql security definer set search_path='' as $$
declare result snoozer.yapper_bot_appeals;
declare target text;
begin
  if p_case_id is null or p_appellant !~* '^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$'
    or char_length(coalesce(p_reason,'')) not between 15 and 2000 then raise exception 'Invalid Yapper appeal'; end if;
  select target_id into target from snoozer.yapper_bot_moderation_cases where id=p_case_id and status in ('active','appealed');
  if not found or target<>p_appellant then raise exception 'Case cannot be appealed by this account'; end if;
  insert into snoozer.yapper_bot_appeals(case_id,appellant_id,reason)
    values(p_case_id,p_appellant,p_reason) returning * into result;
  update snoozer.yapper_bot_moderation_cases set status='appealed',updated_at=now() where id=p_case_id;
  return to_jsonb(result);
end $$;

create or replace function public.yapper_bot_appeal_queue(p_limit integer default 25)
returns jsonb language sql stable security definer set search_path='' as $$
  select coalesce(jsonb_agg(to_jsonb(q)),'[]'::jsonb) from (
    select a.id,a.case_id,a.appellant_id,a.reason,a.status,a.created_at,c.case_number,c.action,c.reason as case_reason
    from snoozer.yapper_bot_appeals a join snoozer.yapper_bot_moderation_cases c on c.id=a.case_id
    where a.status in ('open','review') order by a.created_at limit least(greatest(coalesce(p_limit,25),1),100)
  ) q
$$;

create or replace function public.yapper_bot_review_appeal(p_appeal_id uuid,p_reviewer text,p_decision text,p_response text default null)
returns jsonb language plpgsql security definer set search_path='' as $$
declare result snoozer.yapper_bot_appeals;
begin
  if p_appeal_id is null or p_reviewer !~* '^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$'
    or p_decision not in ('accepted','rejected') or (p_response is not null and char_length(p_response)>2000) then
    raise exception 'Invalid Yapper appeal review';
  end if;
  update snoozer.yapper_bot_appeals set status=p_decision,response=left(coalesce(p_response,''),2000),
    reviewed_by=p_reviewer,reviewed_at=now() where id=p_appeal_id and status in ('open','review') returning * into result;
  if not found then raise exception 'Appeal not found or already reviewed'; end if;
  if p_decision='accepted' then
    update snoozer.yapper_bot_moderation_cases set status='overturned',updated_at=now()
      where id=result.case_id and action in ('warn','timeout','ban');
  end if;
  return to_jsonb(result);
end $$;

create or replace function public.yapper_bot_create_submission(
  p_server_id text,p_kind text,p_author text,p_title text,p_body text,p_metadata jsonb default '{}'::jsonb
) returns jsonb language plpgsql security definer set search_path='' as $$
declare result snoozer.yapper_bot_submissions;
begin
  if p_server_id !~* '^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$'
    or p_kind not in ('suggestion','bug','poll','event')
    or p_author !~* '^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$'
    or char_length(coalesce(p_title,'')) not between 4 and 140
    or char_length(coalesce(p_body,'')) not between 10 and 5000
    or jsonb_typeof(coalesce(p_metadata,'{}'::jsonb))<>'object'
    or octet_length(coalesce(p_metadata,'{}'::jsonb)::text)>32768 then raise exception 'Invalid Yapper community submission'; end if;
  insert into snoozer.yapper_bot_submissions(server_id,kind,author_id,title,body,metadata)
    values(p_server_id,p_kind,p_author,p_title,p_body,coalesce(p_metadata,'{}'::jsonb)) returning * into result;
  return to_jsonb(result);
end $$;

create or replace function public.yapper_bot_set_submission_message(p_id uuid,p_channel_id text,p_message_id text)
returns boolean language plpgsql security definer set search_path='' as $$
begin
  if p_id is null or p_channel_id !~* '^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$'
    or p_message_id !~* '^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$' then return false; end if;
  update snoozer.yapper_bot_submissions set channel_id=p_channel_id,message_id=p_message_id,updated_at=now() where id=p_id;
  return found;
end $$;

create or replace function public.yapper_bot_submission_vote(p_id uuid,p_voter text,p_choice text)
returns jsonb language plpgsql security definer set search_path='' as $$
declare changed integer; total_up integer; total_down integer;
begin
  if p_id is null or p_voter !~* '^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$'
    or p_choice not in ('up','down','yes','no') then raise exception 'Invalid Yapper vote'; end if;
  insert into snoozer.yapper_bot_votes(submission_id,voter_id,choice) values(p_id,p_voter,p_choice)
    on conflict(submission_id,voter_id) do update set choice=excluded.choice,created_at=now();
  select count(*) filter(where choice in ('up','yes')),count(*) filter(where choice in ('down','no'))
    into total_up,total_down from snoozer.yapper_bot_votes where submission_id=p_id;
  return jsonb_build_object('up',total_up,'down',total_down,'choice',p_choice);
end $$;

do $$
declare f record;
begin
  for f in
    select p.oid::regprocedure as signature
    from pg_proc p join pg_namespace n on n.oid=p.pronamespace
    where n.nspname='public' and p.proname like 'yapper_bot_%'
  loop
    execute format('revoke all on function %s from public,anon,authenticated',f.signature);
    execute format('grant execute on function %s to service_role',f.signature);
  end loop;
end $$;
;
