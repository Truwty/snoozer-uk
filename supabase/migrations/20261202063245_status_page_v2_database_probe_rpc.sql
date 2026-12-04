begin;

-- Reuse the existing non-destructive public-name availability check behind
-- a narrow, service-role-only RPC. Do not grant service_role access to the
-- original public function or to Snoozer's underlying name registry.
create or replace function public.status_database_probe()
returns boolean
language sql
stable
security definer
set search_path = ''
as $function$
  select public.username_available('snoozer');
$function$;

revoke all on function public.status_database_probe() from public, anon, authenticated;
grant execute on function public.status_database_probe() to service_role;

commit;

