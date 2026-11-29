begin;

create table snoozer.yapper_auth_identities (
  user_id uuid primary key references auth.users(id) on delete cascade,
  yapper_user_id text not null unique check (char_length(yapper_user_id) between 1 and 128 and yapper_user_id !~ '[[:space:]]'),
  username text not null check (char_length(username) between 1 and 64),
  display_name text check (display_name is null or char_length(display_name) <= 80),
  avatar_url text check (avatar_url is null or (avatar_url like 'https://%' and char_length(avatar_url) <= 2048)),
  linked_at timestamptz not null default now(),
  last_authenticated_at timestamptz not null default now()
);

alter table snoozer.yapper_auth_identities enable row level security;
revoke all on table snoozer.yapper_auth_identities from public, anon, authenticated, service_role;

create function public.yapper_auth_get_user(p_yapper_user_id text)
returns table(user_id uuid, username text, display_name text, avatar_url text)
language plpgsql
security definer
set search_path = ''
as $function$
begin
  if auth.jwt()->>'role' is distinct from 'service_role' then
    raise exception 'Service role required' using errcode = '42501';
  end if;
  if p_yapper_user_id is null or char_length(p_yapper_user_id) not between 1 and 128 then
    raise exception 'Invalid Yapper identity' using errcode = '22023';
  end if;
  return query
    select i.user_id, i.username, i.display_name, i.avatar_url
    from snoozer.yapper_auth_identities i
    where i.yapper_user_id = p_yapper_user_id;
end;
$function$;

create function public.yapper_auth_get_internal_user(p_email text, p_identity_hash text)
returns uuid
language plpgsql
security definer
set search_path = ''
as $function$
declare found_user uuid;
begin
  if auth.jwt()->>'role' is distinct from 'service_role' then
    raise exception 'Service role required' using errcode = '42501';
  end if;
  if p_email is null or p_email !~ '^yapper-[a-f0-9]{64}@accounts[.]snoozer[.]invalid$'
    or p_identity_hash is null or p_identity_hash !~ '^[a-f0-9]{64}$' then
    raise exception 'Invalid internal Yapper account reference' using errcode = '22023';
  end if;
  select u.id into found_user
  from auth.users u
  where u.email = p_email
    and u.email_confirmed_at is not null
    and u.raw_app_meta_data->>'snoozer_yapper_only' = 'true'
    and u.raw_app_meta_data->>'snoozer_yapper_id_hash' = p_identity_hash
  limit 1;
  return found_user;
end;
$function$;

create function public.yapper_auth_link_user(
  p_yapper_user_id text,
  p_user_id uuid,
  p_username text,
  p_display_name text,
  p_avatar_url text
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $function$
declare
  mapped_user uuid;
begin
  if auth.jwt()->>'role' is distinct from 'service_role' then
    raise exception 'Service role required' using errcode = '42501';
  end if;
  if p_yapper_user_id is null or char_length(p_yapper_user_id) not between 1 and 128
    or p_yapper_user_id ~ '[[:space:]]'
    or p_user_id is null
    or p_username is null or char_length(p_username) not between 1 and 64
    or (p_display_name is not null and char_length(p_display_name) > 80)
    or (p_avatar_url is not null and (p_avatar_url not like 'https://%' or char_length(p_avatar_url) > 2048)) then
    raise exception 'Invalid Yapper identity link' using errcode = '22023';
  end if;
  if not exists (
    select 1 from auth.users u
    where u.id = p_user_id and u.email_confirmed_at is not null
  ) then
    raise exception 'A verified Snoozer account is required' using errcode = '42501';
  end if;

  begin
    insert into snoozer.yapper_auth_identities(
      user_id, yapper_user_id, username, display_name, avatar_url, last_authenticated_at
    ) values (
      p_user_id, p_yapper_user_id, p_username, p_display_name, p_avatar_url, now()
    ) on conflict (yapper_user_id) do nothing;
  exception when unique_violation then
    raise exception 'This Snoozer account is already linked to another Yapper account' using errcode = '23505';
  end;

  select i.user_id into mapped_user
  from snoozer.yapper_auth_identities i
  where i.yapper_user_id = p_yapper_user_id
  for update;

  if mapped_user is distinct from p_user_id then
    raise exception 'This Yapper account is already linked to another Snoozer account' using errcode = '23505';
  end if;

  update snoozer.yapper_auth_identities
  set username = p_username,
      display_name = p_display_name,
      avatar_url = p_avatar_url,
      last_authenticated_at = now()
  where user_id = p_user_id and yapper_user_id = p_yapper_user_id;

  return mapped_user;
end;
$function$;

create function public.yapper_auth_get_identity(p_user_id uuid)
returns table(username text, display_name text, avatar_url text, linked_at timestamptz, last_authenticated_at timestamptz)
language plpgsql
security definer
set search_path = ''
as $function$
begin
  if auth.jwt()->>'role' is distinct from 'service_role' then
    raise exception 'Service role required' using errcode = '42501';
  end if;
  if p_user_id is null then
    raise exception 'Invalid Snoozer account' using errcode = '22023';
  end if;
  return query
    select i.username, i.display_name, i.avatar_url, i.linked_at, i.last_authenticated_at
    from snoozer.yapper_auth_identities i
    where i.user_id = p_user_id;
end;
$function$;

revoke all on function public.yapper_auth_get_user(text) from public, anon, authenticated;
revoke all on function public.yapper_auth_get_internal_user(text, text) from public, anon, authenticated;
revoke all on function public.yapper_auth_link_user(text, uuid, text, text, text) from public, anon, authenticated;
revoke all on function public.yapper_auth_get_identity(uuid) from public, anon, authenticated;
grant execute on function public.yapper_auth_get_user(text) to service_role;
grant execute on function public.yapper_auth_get_internal_user(text, text) to service_role;
grant execute on function public.yapper_auth_link_user(text, uuid, text, text, text) to service_role;
grant execute on function public.yapper_auth_get_identity(uuid) to service_role;

commit;
