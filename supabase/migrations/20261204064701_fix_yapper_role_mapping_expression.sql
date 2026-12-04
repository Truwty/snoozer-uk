begin;
create or replace function public.community_role_achievement_sync(
  p_provider text,p_external_user_id text,p_role_ids text[]
)
returns integer
language plpgsql
security definer
set search_path = ''
as $function$
declare
  target_owner uuid;
  role_count integer := 0;
begin
  if p_provider is null or p_provider not in ('discord','yapper') or p_external_user_id is null
    or coalesce(array_length(p_role_ids,1),0)>100
    or exists(select 1 from unnest(coalesce(p_role_ids,'{}'::text[])) role_id
      where role_id is null or char_length(role_id)>128) then
    raise exception 'Invalid community role synchronisation input' using errcode='22023';
  end if;

  if p_provider='discord' then
    if p_external_user_id !~ '^[1-9][0-9]{16,19}$' then
      raise exception 'Invalid Discord member ID' using errcode='22023';
    end if;
    select i.user_id into target_owner
    from auth.identities i
    where i.provider='discord' and i.provider_id=p_external_user_id
    order by i.created_at desc limit 1;
  else
    if p_external_user_id !~ '^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$' then
      raise exception 'Invalid Yapper member ID' using errcode='22023';
    end if;
    select y.user_id into target_owner
    from snoozer.yapper_auth_identities y
    where y.yapper_user_id=p_external_user_id
    limit 1;
  end if;
  if target_owner is null then return 0; end if;

  delete from snoozer.community_staff_role_memberships
  where provider=p_provider and owner_id=target_owner;

  if p_provider='discord' then
    insert into snoozer.community_staff_role_memberships(provider,owner_id,role_key)
    select p_provider,target_owner,c.metadata->>'community_role_key'
    from snoozer.achievement_catalog c
    where c.enabled and c.metadata ? 'community_role_key'
      and exists(
        select 1 from snoozer.discord_bot_resources r
        where r.resource_type='role'
          and r.resource_key=('role_'||(c.metadata->>'community_role_key'))
          and r.discord_id=any(coalesce(p_role_ids,'{}'::text[]))
      )
    on conflict(provider,owner_id,role_key) do update set synced_at=now();
  else
    insert into snoozer.community_staff_role_memberships(provider,owner_id,role_key)
    select p_provider,target_owner,c.metadata->>'community_role_key'
    from snoozer.achievement_catalog c
    where c.enabled and c.metadata ? 'community_role_key'
      and exists(
        select 1 from snoozer.yapper_bot_resources r
        where r.resource_type='role'
          and r.resource_key=('role_'||(c.metadata->>'community_role_key'))
          and r.external_id=any(coalesce(p_role_ids,'{}'::text[]))
      )
    on conflict(provider,owner_id,role_key) do update set synced_at=now();
  end if;

  select count(*) into role_count
  from snoozer.community_staff_role_memberships m
  where m.owner_id=target_owner;
  perform snoozer.reconcile_community_staff_role_awards(target_owner);
  return role_count;
end
$function$;
notify pgrst,'reload schema';
commit;

