begin;

insert into public.status_components(
  id, group_key, name, description, icon, sort_order, monitor_interval_seconds, enabled, public_visible
)
values
  ('billing', 'core', 'Billing integration', 'Read-only verification of Snoozer’s configured Stripe account connection.', 'credit-card', 80, 300, true, true),
  ('discord-presence', 'core', 'Discord presence worker', 'Discord gateway connectivity and guild readiness heartbeat.', 'message-circle', 90, 300, true, true)
on conflict (id) do update set
  group_key = excluded.group_key,
  name = excluded.name,
  description = excluded.description,
  icon = excluded.icon,
  sort_order = excluded.sort_order,
  monitor_interval_seconds = excluded.monitor_interval_seconds,
  enabled = true,
  public_visible = true,
  updated_at = pg_catalog.now();

create or replace function public.status_check_community_worker()
returns boolean
language sql
stable
security definer
set search_path = ''
as $function$
  select coalesce((
    select connected and guild_ready
      and heartbeat_at > pg_catalog.now() - interval '90 seconds'
    from snoozer.discord_presence_worker_state
    where id = true
  ), false);
$function$;

revoke all on function public.status_check_community_worker() from public, anon, authenticated, service_role;
grant execute on function public.status_check_community_worker() to service_role;

commit;
