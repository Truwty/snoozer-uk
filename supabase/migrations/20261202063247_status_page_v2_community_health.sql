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

