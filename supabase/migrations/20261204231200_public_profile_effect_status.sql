begin;

-- Read the two public profile effect entitlement projections in one RPC.
-- Both source functions remain private to their existing grants; this wrapper
-- exposes only the minimum status needed by the published profile renderer.
create or replace function public.public_profile_effect_status(p_name text)
returns jsonb
language sql
stable
security definer
set search_path=''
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
