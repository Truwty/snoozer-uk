begin;

-- Phase 5: expose the manual/event award ledger to the privileged Owner console.
-- The RPC returns only the catalogue and award rows needed by that console.
-- It never grants direct access to the private achievement tables.

create or replace function public.owner_get_achievement_admin_data(p_owner uuid)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $function$
declare
  actor uuid := snoozer.admin_actor(true);
begin
  if p_owner is null then
    raise exception 'A target account is required' using errcode='22023';
  end if;

  if not exists (
    select 1
    from auth.users u
    where u.id = p_owner
      and u.email_confirmed_at is not null
  ) then
    raise exception 'Verified account required' using errcode='P0002';
  end if;

  return jsonb_build_object(
    'catalogue',
    coalesce((
      select jsonb_agg(jsonb_build_object(
        'slug', c.slug,
        'name', c.name,
        'description', c.description,
        'iconKey', c.icon_key,
        'category', c.category,
        'rarity', c.rarity,
        'scope', c.subject_scope,
        'mode', c.award_mode
      ) order by c.sort_order, c.name)
      from snoozer.achievement_catalog c
      where c.enabled
        and c.award_mode in ('manual', 'event')
        and not c.is_shop_item
    ), '[]'::jsonb),
    'awards',
    coalesce((
      select jsonb_agg(jsonb_build_object(
        'id', a.id,
        'slug', a.achievement_slug,
        'name', c.name,
        'description', c.description,
        'iconKey', c.icon_key,
        'category', c.category,
        'rarity', c.rarity,
        'scope', c.subject_scope,
        'profileId', a.profile_id,
        'profileUsername', p.username,
        'source', a.award_source,
        'reason', a.award_reason,
        'awardedAt', a.awarded_at,
        'revokedAt', a.revoked_at,
        'revocationReason', a.revocation_reason,
        'isPublic', a.is_public
      ) order by a.awarded_at desc)
      from snoozer.achievement_awards a
      join snoozer.achievement_catalog c
        on c.slug = a.achievement_slug
       and c.award_mode in ('manual', 'event')
      left join snoozer.profiles p on p.id = a.profile_id
      where a.owner_id = p_owner
      limit 500
    ), '[]'::jsonb)
  );
end
$function$;

revoke all on function public.owner_get_achievement_admin_data(uuid)
  from public, anon, authenticated, service_role;
grant execute on function public.owner_get_achievement_admin_data(uuid)
  to authenticated;

comment on function public.owner_get_achievement_admin_data(uuid) is
  'Owner AAL2-only projection of enabled manual/event achievement definitions and a target account award ledger. Private table access remains revoked.';

commit;
