
create or replace function public.discord_bot_ticket_preflight(
  p_guild_id text,
  p_owner_discord_id text
) returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  active_ticket record;
  latest_created_at timestamptz;
  remaining_seconds integer;
begin
  if coalesce(p_guild_id, '') !~ '^[1-9][0-9]{16,19}$'
     or coalesce(p_owner_discord_id, '') !~ '^[1-9][0-9]{16,19}$' then
    raise exception 'Invalid ticket preflight request';
  end if;

  select t.id, t.channel_id, t.status
    into active_ticket
    from snoozer.discord_bot_tickets as t
   where t.guild_id = p_guild_id
     and t.owner_discord_id = p_owner_discord_id
     and t.status in ('open', 'claimed', 'waiting_member', 'waiting_staff')
   order by t.created_at desc
   limit 1;

  if found then
    return jsonb_build_object(
      'allowed', false,
      'reason', 'active',
      'ticket_id', active_ticket.id,
      'channel_id', active_ticket.channel_id,
      'status', active_ticket.status
    );
  end if;

  select t.created_at
    into latest_created_at
    from snoozer.discord_bot_tickets as t
   where t.guild_id = p_guild_id
     and t.owner_discord_id = p_owner_discord_id
   order by t.created_at desc
   limit 1;

  if found and latest_created_at > now() - interval '60 seconds' then
    remaining_seconds := greatest(
      1,
      ceil(extract(epoch from (latest_created_at + interval '60 seconds' - now())))::integer
    );

    return jsonb_build_object(
      'allowed', false,
      'reason', 'cooldown',
      'retry_after_seconds', remaining_seconds
    );
  end if;

  return jsonb_build_object('allowed', true);
end;
$$;

revoke all on function public.discord_bot_ticket_preflight(text, text)
  from public, anon, authenticated;
grant execute on function public.discord_bot_ticket_preflight(text, text)
  to service_role;

notify pgrst, 'reload schema';

