begin;

create or replace function public.yapper_auth_unlink_identity()
returns boolean
language plpgsql
security definer
set search_path = ''
as $function$
declare
  actor uuid := auth.uid();
begin
  if actor is null then
    raise exception 'Authentication required' using errcode = '42501';
  end if;

  -- Yapper-only accounts have no independent recovery/login route.
  if exists (
    select 1
    from auth.users u
    where u.id = actor
      and u.raw_app_meta_data->>'snoozer_yapper_only' = 'true'
  ) then
    raise exception 'Yapper is the only sign-in method for this account' using errcode = '42501';
  end if;

  -- Do not allow the account to lose its last independent sign-in method.
  if not exists (
    select 1 from auth.identities i where i.user_id = actor
  ) and not exists (
    select 1 from auth.users u
    where u.id = actor and nullif(u.encrypted_password, '') is not null
  ) then
    raise exception 'Connect another sign-in method before unlinking Yapper' using errcode = '42501';
  end if;

  delete from snoozer.yapper_auth_identities where user_id = actor;
  return found;
end;
$function$;

revoke all on function public.yapper_auth_unlink_identity() from public, anon, authenticated, service_role;
grant execute on function public.yapper_auth_unlink_identity() to authenticated;

commit;
