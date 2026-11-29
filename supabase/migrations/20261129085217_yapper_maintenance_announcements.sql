
create table if not exists snoozer.yapper_bot_announcement_queue (
  id uuid primary key default gen_random_uuid(),
  server_id text not null references snoozer.yapper_bot_state(server_id) on delete cascade,
  channel_key text not null check (channel_key in ('announcements','maintenance_log','service_status','roadmap','changelog')),
  title text not null check (char_length(title) between 1 and 160),
  body text not null check (char_length(body) between 1 and 1800),
  dedupe_key text not null unique check (char_length(dedupe_key) between 1 and 240),
  status text not null default 'pending' check (status in ('pending','processing','sent','failed')),
  attempts integer not null default 0 check (attempts between 0 and 100),
  locked_at timestamptz,
  last_error text check (last_error is null or char_length(last_error)<=1000),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists yapper_bot_announcement_ready
  on snoozer.yapper_bot_announcement_queue(server_id,status,created_at)
  where status in ('pending','processing');
alter table snoozer.yapper_bot_announcement_queue enable row level security;
revoke all on snoozer.yapper_bot_announcement_queue from public,anon,authenticated,service_role;

create or replace function public.yapper_bot_announcement_claim(p_server_id text,p_limit integer default 5)
returns jsonb language plpgsql security definer set search_path='' as $$
declare result jsonb;
begin
  if p_server_id !~* '^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$' then
    raise exception 'Invalid Yapper server ID';
  end if;
  with chosen as (
    select id from snoozer.yapper_bot_announcement_queue
    where server_id=p_server_id
      and (status='pending' or (status='processing' and locked_at<now()-interval '2 minutes'))
    order by created_at
    limit least(greatest(coalesce(p_limit,5),1),20)
    for update skip locked
  ), updated as (
    update snoozer.yapper_bot_announcement_queue q
    set status='processing',attempts=attempts+1,locked_at=now(),updated_at=now()
    from chosen c where q.id=c.id
    returning q.id,q.channel_key,q.title,q.body,q.attempts
  )
  select coalesce(jsonb_agg(to_jsonb(updated)),'[]'::jsonb) into result from updated;
  return result;
end $$;

create or replace function public.yapper_bot_announcement_finish(p_id uuid,p_success boolean,p_error text default null)
returns boolean language plpgsql security definer set search_path='' as $$
begin
  if p_id is null then raise exception 'Invalid Yapper announcement ID'; end if;
  update snoozer.yapper_bot_announcement_queue
  set status=case when p_success then 'sent' when attempts>=5 then 'failed' else 'pending' end,
      last_error=case when p_success then null else left(coalesce(p_error,'Delivery failed'),1000) end,
      locked_at=null,updated_at=now()
  where id=p_id and status='processing';
  return found;
end $$;

create or replace function snoozer.enqueue_yapper_maintenance_announcement()
returns trigger language plpgsql security definer set search_path='' as $$
declare server text;
declare notice_title text;
declare notice_body text;
begin
  if new.name is distinct from 'maintenance_enabled'
    or old.value is not distinct from new.value then
    return new;
  end if;
  if new.value then
    notice_title:='Snoozer maintenance mode enabled';
    notice_body:='Snoozer has entered maintenance mode while the team carries out platform work. Some website features may be temporarily unavailable. We will post here when normal service resumes.';
  else
    notice_title:='Snoozer maintenance complete';
    notice_body:='Maintenance has finished. Snoozer has returned to normal website operation.';
  end if;
  for server in select server_id from snoozer.yapper_bot_state where bot_user_id is not null loop
    insert into snoozer.yapper_bot_announcement_queue(server_id,channel_key,title,body,dedupe_key)
    values(server,'maintenance_log',notice_title,notice_body,
      'maintenance:'||server||':'||txid_current()::text||':'||new.value::text)
    on conflict(dedupe_key) do nothing;
  end loop;
  return new;
end $$;

revoke all on function public.yapper_bot_announcement_claim(text,integer),
  public.yapper_bot_announcement_finish(uuid,boolean,text)
from public,anon,authenticated;
grant execute on function public.yapper_bot_announcement_claim(text,integer),
  public.yapper_bot_announcement_finish(uuid,boolean,text)
to service_role;
revoke all on function snoozer.enqueue_yapper_maintenance_announcement() from public,anon,authenticated,service_role;
drop trigger if exists yapper_maintenance_announcement on snoozer.platform_settings;
create trigger yapper_maintenance_announcement
after update of value on snoozer.platform_settings
for each row execute function snoozer.enqueue_yapper_maintenance_announcement();
;
