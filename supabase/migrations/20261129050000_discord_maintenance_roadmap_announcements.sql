-- Automatically publish Owner maintenance-mode transitions through the durable Discord announcement queue.
-- The trigger runs in the same transaction as the setting change, so no start/stop notice is silently detached from it.

create or replace function snoozer.enqueue_discord_maintenance_announcement()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  guild text;
  notice_title text;
  notice_body text;
begin
  if new.name is distinct from 'maintenance_enabled'
    or old.value is not distinct from new.value then
    return new;
  end if;

  if new.value then
    notice_title := 'Snoozer maintenance mode enabled';
    notice_body := 'Snoozer has entered maintenance mode while the team carries out platform work. Some website features may be temporarily unavailable. We will post here when normal service resumes.';
  else
    notice_title := 'Snoozer maintenance complete';
    notice_body := 'Maintenance mode has been switched off. Snoozer has returned to normal website operation.';
  end if;

  for guild in
    select discord_id
    from snoozer.discord_bot_resources
    where resource_key = 'guild'
      and resource_type = 'category'
  loop
    insert into snoozer.discord_bot_jobs(guild_id, job_type, dedupe_key, payload, run_at)
    values (
      guild,
      'announcement',
      'maintenance:' || guild || ':' || txid_current()::text || ':' || new.value::text,
      jsonb_build_object(
        'channel_key', 'maintenance_log',
        'title', notice_title,
        'body', notice_body
      ),
      now()
    )
    on conflict (dedupe_key) do nothing;
  end loop;

  return new;
end;
$$;

revoke all on function snoozer.enqueue_discord_maintenance_announcement() from public, anon, authenticated, service_role;

drop trigger if exists discord_maintenance_announcement on snoozer.platform_settings;
create trigger discord_maintenance_announcement
after update of value on snoozer.platform_settings
for each row
execute function snoozer.enqueue_discord_maintenance_announcement();
