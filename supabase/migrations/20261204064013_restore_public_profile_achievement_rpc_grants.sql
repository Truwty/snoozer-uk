begin;
revoke all on function public.get_public_profile_achievements(text) from public;
grant execute on function public.get_public_profile_achievements(text) to anon,authenticated,service_role;
notify pgrst,'reload schema';
commit;

