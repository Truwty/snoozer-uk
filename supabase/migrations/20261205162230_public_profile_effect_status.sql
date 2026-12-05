begin;
-- Read public profile effect entitlement projections in one compact RPC.
create or replace function public.public_profile_effect_status(p_name text)
returns jsonb
language sql
stable
security definer
set search_path = ''
as $function$
  select jsonb_build_object(
    'effectsAllowed', public.profile_effects_allowed(),
    'tier', coalesce(public.published_effect_tier(p_name), 'free')
  )
$function$;

revoke all on function public.public_profile_effect_status(text)
  from public,anon,authenticated,service_role;
grant execute on function public.public_profile_effect_status(text)
  to anon,authenticated;

notify pgrst,'reload schema';
commit;
