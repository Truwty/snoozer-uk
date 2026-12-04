-- Owner support reply dispatch through the existing Discord and Yapper workers.
-- Browser requests are Owner/AAL2 checked; provider credentials remain worker-only.

create table if not exists snoozer.owner_community_dispatch_queue (
  id uuid primary key default gen_random_uuid(),
  platform text not null check (platform in ('discord','yapper')),
  server_id text not null,
  destination_id text not null,
  ticket_id uuid not null,
  actor_id uuid not null references auth.users(id),
  request_token uuid not null,
  action text not null check (action in ('reply')),
  payload jsonb not null default '{}'::jsonb check (jsonb_typeof(payload)='object' and octet_length(payload::text)<=8192),
  status text not null default 'queued' check (status in ('queued','processing','delivered','failed')),
  attempts integer not null default 0 check (attempts between 0 and 3),
  next_attempt_at timestamptz not null default now(),
  locked_at timestamptz,
  provider_message_id text,
  last_error text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  delivered_at timestamptz,
  unique (actor_id, request_token)
);
create index if not exists owner_community_dispatch_ready
  on snoozer.owner_community_dispatch_queue(platform,server_id,next_attempt_at,created_at)
  where status in ('queued','processing');
create index if not exists owner_community_dispatch_ticket
  on snoozer.owner_community_dispatch_queue(platform,ticket_id,created_at desc);

alter table snoozer.owner_community_dispatch_queue enable row level security;
revoke all on snoozer.owner_community_dispatch_queue from public,anon,authenticated,service_role;

create or replace function public.owner_community_dispatch_create(
  p_platform text,
  p_ticket_id uuid,
  p_action text,
  p_request_token uuid,
  p_payload jsonb default '{}'::jsonb
) returns uuid
language plpgsql
security definer
set search_path = ''
as $function$
declare
  v_actor uuid := snoozer.admin_actor(true);
  v_server_id text;
  v_destination_id text;
  v_status text;
  v_target uuid;
  v_dispatch_id uuid;
  v_body text := coalesce(p_payload->>'body','');
begin
  if p_platform not in ('discord','yapper')
    or p_ticket_id is null
    or p_action <> 'reply'
    or p_request_token is null
    or jsonb_typeof(coalesce(p_payload,'{}'::jsonb)) <> 'object'
    or char_length(trim(v_body)) not between 1 and 1800 then
    raise exception 'Invalid community support reply' using errcode='22023';
  end if;

  if p_platform='discord' then
    select guild_id,channel_id,status,owner_user_id
      into v_server_id,v_destination_id,v_status,v_target
    from snoozer.discord_bot_tickets
    where id=p_ticket_id
    for update;
  else
    select server_id,dm_channel_id,status,null::uuid
      into v_server_id,v_destination_id,v_status,v_target
    from snoozer.yapper_bot_tickets
    where id=p_ticket_id
    for update;
  end if;

  if not found then raise exception 'Support ticket not found' using errcode='P0002'; end if;
  if v_status not in ('open','claimed','waiting_member','waiting_staff') then
    raise exception 'This support ticket is not open for replies' using errcode='22023';
  end if;
  if coalesce(v_server_id,'')='' or coalesce(v_destination_id,'')='' then
    raise exception 'Support destination is not configured' using errcode='22023';
  end if;

  insert into snoozer.owner_community_dispatch_queue(
    platform,server_id,destination_id,ticket_id,actor_id,request_token,action,payload
  ) values (
    p_platform,v_server_id,v_destination_id,p_ticket_id,v_actor,p_request_token,'reply',
    jsonb_build_object('body',trim(v_body))
  )
  on conflict (actor_id,request_token) do nothing
  returning id into v_dispatch_id;

  if v_dispatch_id is null then
    select id into v_dispatch_id
    from snoozer.owner_community_dispatch_queue
    where actor_id=v_actor and request_token=p_request_token;
    return v_dispatch_id;
  end if;

  insert into snoozer.admin_audit_events(actor_id,target_id,action,reason,details)
  values(
    v_actor,v_target,'community.ticket.reply.queued',
    'Owner support reply queued for provider-worker delivery',
    jsonb_build_object('dispatch_id',v_dispatch_id,'platform',p_platform,'ticket_id',p_ticket_id,'server_id',v_server_id)
  );

  return v_dispatch_id;
end
$function$;

create or replace function public.owner_community_dispatch_claim(
  p_platform text,
  p_server_id text,
  p_limit integer default 5
) returns jsonb
language plpgsql
security definer
set search_path = ''
as $function$
declare
  v_role text := coalesce(auth.jwt()->>'role','');
  v_limit integer := least(greatest(coalesce(p_limit,5),1),20);
begin
  if v_role <> 'service_role' then
    raise exception 'Worker service role required' using errcode='42501';
  end if;
  if p_platform not in ('discord','yapper') or coalesce(p_server_id,'')='' then
    raise exception 'Invalid worker dispatch scope' using errcode='22023';
  end if;

  with exhausted as (
    update snoozer.owner_community_dispatch_queue q
    set status='failed',locked_at=null,
        last_error='Worker lease expired after the maximum delivery attempts',
        updated_at=now()
    where q.platform=p_platform and q.server_id=p_server_id
      and q.status='processing' and q.attempts>=3
      and q.locked_at<now()-interval '2 minutes'
    returning q.id,q.platform,q.ticket_id,q.actor_id,q.last_error
  )
  insert into snoozer.admin_audit_events(actor_id,action,reason,details)
  select actor_id,'community.ticket.reply.failed',
    'The worker lease expired after the maximum delivery attempts',
    jsonb_build_object('dispatch_id',id,'platform',platform,'ticket_id',ticket_id,'error',last_error)
  from exhausted;

  return coalesce((
    with ready as (
      select q.id
      from snoozer.owner_community_dispatch_queue q
      where q.platform=p_platform
        and q.server_id=p_server_id
        and q.attempts<3
        and (
          (q.status='queued' and q.next_attempt_at<=now())
          or (q.status='processing' and q.locked_at<now()-interval '2 minutes')
        )
      order by q.created_at asc
      limit v_limit
      for update skip locked
    ),
    claimed as (
      update snoozer.owner_community_dispatch_queue q
      set status='processing',attempts=q.attempts+1,locked_at=now(),updated_at=now()
      from ready r
      where q.id=r.id
      returning q.id,q.platform,q.server_id,q.destination_id,q.ticket_id,q.actor_id,
                q.action,q.payload,q.attempts
    )
    select jsonb_agg(to_jsonb(c2)) from (
      select c.*,
        case when c.platform='discord' then d.owner_discord_id else y.owner_id end as target_member_id
      from claimed c
      left join snoozer.discord_bot_tickets d on c.platform='discord' and d.id=c.ticket_id
      left join snoozer.yapper_bot_tickets y on c.platform='yapper' and y.id=c.ticket_id
    ) c2
  ),'[]'::jsonb);
end
$function$;

create or replace function public.owner_community_dispatch_finish(
  p_id uuid,
  p_success boolean,
  p_provider_message_id text default null,
  p_error text default null
) returns jsonb
language plpgsql
security definer
set search_path = ''
as $function$
declare
  v_role text := coalesce(auth.jwt()->>'role','');
  v_item snoozer.owner_community_dispatch_queue;
  v_rows integer;
  v_now timestamptz := now();
begin
  if v_role <> 'service_role' then
    raise exception 'Worker service role required' using errcode='42501';
  end if;
  if p_id is null then raise exception 'Dispatch ID required' using errcode='22023'; end if;

  select * into v_item
  from snoozer.owner_community_dispatch_queue
  where id=p_id
  for update;
  if not found then raise exception 'Dispatch not found' using errcode='P0002'; end if;
  if v_item.status='delivered' then return to_jsonb(v_item); end if;

  if p_success then
    if coalesce(p_provider_message_id,'')='' then
      raise exception 'Provider message ID is required to confirm delivery' using errcode='22023';
    end if;

    if v_item.platform='discord' then
      update snoozer.discord_bot_tickets t
      set transcript=(case when jsonb_typeof(coalesce(t.transcript,'[]'::jsonb))='array' then coalesce(t.transcript,'[]'::jsonb) else '[]'::jsonb end)||jsonb_build_array(jsonb_build_object(
            'direction','staff','actor_id',v_item.actor_id,'content',v_item.payload->>'body',
            'dispatch_id',v_item.id,'provider_message_id',p_provider_message_id,'at',v_now
          )),
          status=case when t.status in ('closed','resolved') then t.status else 'waiting_member' end,updated_at=v_now
      where t.id=v_item.ticket_id and t.guild_id=v_item.server_id
        and not exists (
          select 1 from jsonb_array_elements(case when jsonb_typeof(coalesce(t.transcript,'[]'::jsonb))='array' then coalesce(t.transcript,'[]'::jsonb) else '[]'::jsonb end) m
          where m->>'dispatch_id'=v_item.id::text
        );
      get diagnostics v_rows = row_count;
      if v_rows=0 and not exists (
        select 1 from snoozer.discord_bot_tickets t,
          lateral jsonb_array_elements(case when jsonb_typeof(coalesce(t.transcript,'[]'::jsonb))='array' then coalesce(t.transcript,'[]'::jsonb) else '[]'::jsonb end) m
        where t.id=v_item.ticket_id and m->>'dispatch_id'=v_item.id::text
      ) then
        raise exception 'Discord ticket could not be reconciled after provider delivery';
      end if;
      insert into snoozer.discord_bot_ticket_events(ticket_id,actor_discord_id,event_type,payload)
      select v_item.ticket_id,null,'transcript',
        jsonb_build_object('source','owner_console','owner_id',v_item.actor_id,'dispatch_id',v_item.id,'provider_message_id',p_provider_message_id)
      where v_rows>0;
    else
      update snoozer.yapper_bot_tickets t
      set transcript=(case when jsonb_typeof(coalesce(t.transcript,'[]'::jsonb))='array' then coalesce(t.transcript,'[]'::jsonb) else '[]'::jsonb end)||jsonb_build_array(jsonb_build_object(
            'direction','staff','actor_id',v_item.actor_id,'content',v_item.payload->>'body',
            'dispatch_id',v_item.id,'provider_message_id',p_provider_message_id,'at',v_now
          )),
          status=case when t.status in ('closed','resolved') then t.status else 'waiting_member' end,updated_at=v_now
      where t.id=v_item.ticket_id and t.server_id=v_item.server_id
        and not exists (
          select 1 from jsonb_array_elements(case when jsonb_typeof(coalesce(t.transcript,'[]'::jsonb))='array' then coalesce(t.transcript,'[]'::jsonb) else '[]'::jsonb end) m
          where m->>'dispatch_id'=v_item.id::text
        );
      get diagnostics v_rows = row_count;
      if v_rows=0 and not exists (
        select 1 from snoozer.yapper_bot_tickets t,
          lateral jsonb_array_elements(case when jsonb_typeof(coalesce(t.transcript,'[]'::jsonb))='array' then coalesce(t.transcript,'[]'::jsonb) else '[]'::jsonb end) m
        where t.id=v_item.ticket_id and m->>'dispatch_id'=v_item.id::text
      ) then
        raise exception 'Yapper ticket could not be reconciled after provider delivery';
      end if;
      insert into snoozer.yapper_bot_ticket_events(ticket_id,actor_id,event_type,payload)
      select v_item.ticket_id,v_item.actor_id::text,'message',
        jsonb_build_object('direction','staff','content_length',char_length(v_item.payload->>'body'),
          'dispatch_id',v_item.id,'provider_message_id',p_provider_message_id)
      where v_rows>0;
    end if;

    update snoozer.owner_community_dispatch_queue
    set status='delivered',provider_message_id=p_provider_message_id,last_error=null,
        locked_at=null,delivered_at=v_now,updated_at=v_now
    where id=p_id
    returning * into v_item;

    insert into snoozer.admin_audit_events(actor_id,action,reason,details)
    values(v_item.actor_id,'community.ticket.reply.delivered',
      'Community provider accepted the Owner reply',
      jsonb_build_object('dispatch_id',v_item.id,'platform',v_item.platform,'ticket_id',v_item.ticket_id,'provider_message_id',p_provider_message_id));
  else
    update snoozer.owner_community_dispatch_queue
    set status=case when attempts>=3 then 'failed' else 'queued' end,
        next_attempt_at=v_now+make_interval(secs=>least(120,10*power(2,attempts)::integer)),
        locked_at=null,last_error=left(regexp_replace(coalesce(p_error,'Provider delivery failed'),'[[:cntrl:]]',' ','g'),800),
        updated_at=v_now
    where id=p_id
    returning * into v_item;

    if v_item.status='failed' then
      insert into snoozer.admin_audit_events(actor_id,action,reason,details)
      values(v_item.actor_id,'community.ticket.reply.failed',
        'Community provider failed to deliver the Owner reply after retries',
        jsonb_build_object('dispatch_id',v_item.id,'platform',v_item.platform,'ticket_id',v_item.ticket_id,'error',v_item.last_error));
    end if;
  end if;

  return to_jsonb(v_item);
end
$function$;

revoke all on function public.owner_community_dispatch_create(text,uuid,text,uuid,jsonb) from public,anon,authenticated,service_role;
revoke all on function public.owner_community_dispatch_claim(text,text,integer) from public,anon,authenticated,service_role;
revoke all on function public.owner_community_dispatch_finish(uuid,boolean,text,text) from public,anon,authenticated,service_role;

grant execute on function public.owner_community_dispatch_create(text,uuid,text,uuid,jsonb) to authenticated;
grant execute on function public.owner_community_dispatch_claim(text,text,integer) to service_role;
grant execute on function public.owner_community_dispatch_finish(uuid,boolean,text,text) to service_role;

comment on table snoozer.owner_community_dispatch_queue is 'Private Owner/AAL2 support delivery outbox. Existing Discord and Yapper workers deliver provider messages; provider message IDs are required before delivery is marked complete.';




create or replace function public.owner_community_dispatch_recent(p_limit integer default 100)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $function$
declare
  v_actor uuid := snoozer.admin_actor(false);
  v_limit integer := least(greatest(coalesce(p_limit,100),1),200);
begin
  return coalesce((
    select jsonb_agg(to_jsonb(r) order by r.created_at desc)
    from (
      select id,platform,ticket_id,status,attempts,provider_message_id,last_error,
             created_at,updated_at,delivered_at
      from snoozer.owner_community_dispatch_queue
      order by created_at desc
      limit v_limit
    ) r
  ),'[]'::jsonb);
end
$function$;

revoke all on function public.owner_community_dispatch_recent(integer) from public,anon,authenticated,service_role;
grant execute on function public.owner_community_dispatch_recent(integer) to authenticated;

notify pgrst, 'reload schema';

