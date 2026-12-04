begin;

-- Public profile restrictions must cover every server-mediated public asset path,
-- not just the JSON profile and gallery/avatar lookups.
create or replace function public.get_published_profile_audio_object(p_filename text)
returns jsonb
language plpgsql
stable
security definer
set search_path to ''
as $function$
declare
  actor_role text := coalesce(auth.jwt()->>'role','');
  asset snoozer.profile_audio_assets%rowtype;
begin
  if actor_role <> 'service_role' then
    raise exception 'Service role required' using errcode='42501';
  end if;

  if p_filename !~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\.(mp3|m4a|ogg|wav|aac|flac)$' then
    return null;
  end if;

  select a.* into asset
  from snoozer.profile_audio_assets a
  join snoozer.profiles p on p.id=a.profile_id and p.owner_id=a.owner_id
  join snoozer.published_profiles snapshot
    on snapshot.profile_id=p.id
   and snapshot.owner_id=p.owner_id
   and snapshot.revision=p.published_revision
  where a.state='ready'
    and p.published_revision is not null
    and not snoozer.public_profile_blocked(p.id,p.owner_id)
    and a.id::text||'.'||a.extension=p_filename
    and exists(
      select 1
      from snoozer.published_links l
      where l.profile_id=p.id
        and l.revision=p.published_revision
        and not l.hidden
        and right(
          regexp_replace(l.url,'[?#].*$','','g'),
          char_length('/media/audio/'||p_filename)
        )='/media/audio/'||p_filename
    )
  limit 1;

  if not found then return null; end if;

  return jsonb_build_object(
    'scope',asset.media_scope,
    'id',asset.id,
    'extension',asset.extension,
    'contentType',asset.content_type,
    'bytes',asset.byte_size
  );
end
$function$;

create or replace function public.get_published_profile_background_video_object(p_id uuid)
returns jsonb
language plpgsql
stable
security definer
set search_path to ''
as $function$
declare
  actor_role text := coalesce(auth.jwt()->>'role','');
  asset snoozer.profile_background_videos%rowtype;
begin
  if actor_role <> 'service_role' then
    raise exception 'Service role required' using errcode='42501';
  end if;

  select v.* into asset
  from snoozer.profile_background_videos v
  join snoozer.profiles p on p.id=v.profile_id and p.owner_id=v.owner_id
  join snoozer.published_profiles snapshot
    on snapshot.profile_id=p.id
   and snapshot.owner_id=p.owner_id
   and snapshot.revision=p.published_revision
  where v.id=p_id
    and v.state='ready'
    and snapshot.appearance->>'backgroundVideo'=p_id::text
    and not snoozer.public_profile_blocked(p.id,p.owner_id)
  limit 1;

  if not found then return null; end if;

  return jsonb_build_object(
    'scope',asset.media_scope,
    'id',asset.id,
    'extension',asset.extension,
    'contentType',asset.content_type,
    'bytes',asset.byte_size
  );
end
$function$;

create or replace function public.discord_presence_public(p_username text)
returns jsonb
language sql
stable
security definer
set search_path to ''
as $function$
  select jsonb_build_object(
    'version',1,
    'state',case when coalesce(
      w.connected and w.guild_ready and w.heartbeat_at > now()-interval '90 seconds'
        and c.discord_user_id is not null and c.expires_at > now(), false
    ) then 'live' else 'unavailable' end,
    'status',case when s.show_status and coalesce(
      w.connected and w.guild_ready and w.heartbeat_at > now()-interval '90 seconds'
        and c.discord_user_id is not null and c.expires_at > now(), false
    ) then c.status else null end,
    'activity',case when s.show_activity and coalesce(
      w.connected and w.guild_ready and w.heartbeat_at > now()-interval '90 seconds'
        and c.discord_user_id is not null and c.expires_at > now(), false
    ) then c.activity else null end,
    'customStatus',case when s.show_custom_status and coalesce(
      w.connected and w.guild_ready and w.heartbeat_at > now()-interval '90 seconds'
        and c.discord_user_id is not null and c.expires_at > now(), false
    ) then c.custom_status else null end,
    'observedAt',case when coalesce(
      w.connected and w.guild_ready and w.heartbeat_at > now()-interval '90 seconds'
        and c.discord_user_id is not null and c.expires_at > now(), false
    ) then c.observed_at else null end
  )
  from snoozer.profiles p
  join snoozer.published_profiles pp
    on pp.profile_id=p.id
   and pp.owner_id=p.owner_id
   and pp.revision=p.published_revision
  join snoozer.discord_presence_settings s
    on s.profile_id=p.id
   and s.owner_id=p.owner_id
   and s.enabled
  join snoozer.discord_presence_links l on l.owner_id=p.owner_id
  join auth.identities i
    on i.user_id=l.owner_id
   and i.provider='discord'
   and i.provider_id=l.discord_user_id
  left join snoozer.discord_presence_cache c on c.discord_user_id=l.discord_user_id
  left join snoozer.discord_presence_worker_state w on w.id=true
  where p.username=p_username
    and (s.show_status or s.show_activity or s.show_custom_status)
    and not snoozer.public_profile_blocked(p.id,p.owner_id)
  limit 1
$function$;

-- This function is only a trigger target in a private schema. PUBLIC EXECUTE
-- was inherited from PostgreSQL's default function ACL and is not required.
revoke all on function snoozer.retire_profile() from public,anon,authenticated;

-- The worker's Creator verification button calls this RPC. It was missing from
-- production even though the connected bot already uses it. Rate-limit by the
-- linked Snoozer account, not by Discord ID, so a second link cannot bypass it.
create or replace function public.discord_bot_creator_request_limited(
  p_discord_user_id text,
  p_profile_url text,
  p_reason text
) returns jsonb
language plpgsql
security definer
set search_path=''
as $$
declare
  owner uuid;
  requested_username text;
  profile_match text[];
  pending_request snoozer.discord_bot_creator_verifications;
  latest_request snoozer.discord_bot_creator_verifications;
  result_id uuid;
  retry_seconds integer;
begin
  profile_match:=regexp_match(
    coalesce(p_profile_url,''),
    '^https://(?:www\.)?snoozer\.uk/([A-Za-z0-9-]{2,30})/?$'
  );

  if coalesce(p_discord_user_id,'') !~ '^[1-9][0-9]{16,19}$'
    or profile_match is null
    or length(coalesce(p_reason,'')) not between 15 and 1500 then
    raise exception 'Invalid Creator verification request';
  end if;

  requested_username:=profile_match[1];

  select i.user_id into owner
  from auth.identities i
  where i.provider='discord'
    and i.provider_id=p_discord_user_id
  limit 1;

  if owner is null then
    raise exception 'Link your Discord account to Snoozer before requesting Creator verification';
  end if;

  if not exists(
    select 1
    from snoozer.profiles p
    where p.owner_id=owner
      and lower(p.username)=lower(requested_username)
  ) then
    raise exception 'The submitted Snoozer profile does not belong to your linked account';
  end if;

  perform pg_advisory_xact_lock(hashtextextended(owner::text,7442));

  if exists(
    select 1
    from snoozer.discord_bot_creator_verifications v
    where v.owner_id=owner
      and v.status='approved'
  ) then
    return jsonb_build_object('created',false,'reason','already_approved');
  end if;

  select * into pending_request
  from snoozer.discord_bot_creator_verifications
  where owner_id=owner
    and status='pending'
  order by created_at desc
  limit 1
  for update;

  if found then
    return jsonb_build_object(
      'created',false,
      'reason','pending',
      'request_id',pending_request.id
    );
  end if;

  select * into latest_request
  from snoozer.discord_bot_creator_verifications
  where owner_id=owner
  order by created_at desc
  limit 1;

  if found and latest_request.created_at>now()-interval '7 days' then
    retry_seconds:=greatest(
      1,
      ceil(extract(epoch from (latest_request.created_at+interval '7 days'-now())))::integer
    );
    return jsonb_build_object(
      'created',false,
      'reason','cooldown',
      'request_id',latest_request.id,
      'retry_after_seconds',retry_seconds
    );
  end if;

  insert into snoozer.discord_bot_creator_verifications(
    owner_id,discord_user_id,profile_url,reason
  ) values(owner,p_discord_user_id,p_profile_url,p_reason)
  returning id into result_id;

  return jsonb_build_object(
    'created',true,
    'reason','created',
    'request_id',result_id
  );
end
$$;

-- Ticket preflight is advisory for the UI. Enforce the cooldown in the
-- transaction that creates the ticket as well, under the existing advisory lock.
create or replace function public.discord_bot_open_ticket(
  p_guild_id text,
  p_channel_id text,
  p_owner_discord_id text,
  p_category text,
  p_subject text,
  p_details text
) returns jsonb
language plpgsql
security definer
set search_path=''
as $$
declare
  ticket snoozer.discord_bot_tickets;
  latest_ticket snoozer.discord_bot_tickets;
  retry_seconds integer;
begin
  if coalesce(p_guild_id,'') !~ '^[1-9][0-9]{16,19}$'
    or coalesce(p_channel_id,'') !~ '^[1-9][0-9]{16,19}$'
    or coalesce(p_owner_discord_id,'') !~ '^[1-9][0-9]{16,19}$'
    or coalesce(p_category,'') not in ('account','billing','technical','bug','report','general')
    or length(coalesce(p_subject,'')) not between 4 and 100
    or length(coalesce(p_details,'')) not between 10 and 3000 then
    raise exception 'Invalid ticket submission';
  end if;

  perform pg_advisory_xact_lock(hashtextextended(p_guild_id||':'||p_owner_discord_id,7441));

  select * into ticket
  from snoozer.discord_bot_tickets
  where guild_id=p_guild_id
    and owner_discord_id=p_owner_discord_id
    and status in ('open','claimed','waiting_member','waiting_staff')
  order by created_at desc
  limit 1
  for update;

  if found then
    return jsonb_build_object(
      'created',false,
      'reason','active',
      'ticket_id',ticket.id,
      'channel_id',ticket.channel_id,
      'status',ticket.status
    );
  end if;

  select * into latest_ticket
  from snoozer.discord_bot_tickets
  where guild_id=p_guild_id
    and owner_discord_id=p_owner_discord_id
  order by created_at desc
  limit 1;

  if found and latest_ticket.created_at>now()-interval '60 seconds' then
    retry_seconds:=greatest(
      1,
      ceil(extract(epoch from (latest_ticket.created_at+interval '60 seconds'-now())))::integer
    );
    return jsonb_build_object(
      'created',false,
      'reason','cooldown',
      'retry_after_seconds',retry_seconds
    );
  end if;

  insert into snoozer.discord_bot_tickets(
    guild_id,channel_id,owner_discord_id,category,subject,details
  ) values(
    p_guild_id,p_channel_id,p_owner_discord_id,p_category,p_subject,p_details
  ) returning * into ticket;

  insert into snoozer.discord_bot_ticket_events(
    ticket_id,actor_discord_id,event_type,payload
  ) values(
    ticket.id,
    p_owner_discord_id,
    'opened',
    jsonb_build_object('category',p_category,'subject',p_subject)
  );

  return jsonb_build_object(
    'created',true,
    'ticket_id',ticket.id,
    'channel_id',ticket.channel_id,
    'status',ticket.status
  );
end
$$;

revoke all on function public.discord_bot_creator_request_limited(text,text,text)
  from public,anon,authenticated,service_role;
grant execute on function public.discord_bot_creator_request_limited(text,text,text)
  to service_role;

revoke all on function public.discord_bot_open_ticket(text,text,text,text,text,text)
  from public,anon,authenticated,service_role;
grant execute on function public.discord_bot_open_ticket(text,text,text,text,text,text)
  to service_role;

notify pgrst,'reload schema';
commit;
