begin;

-- Public badge rarity figures are aggregate-only. The caller never receives
-- account IDs, profile IDs, award reasons, identities or visitor information.
create or replace function public.get_public_achievement_holder_stats()
returns table (
  slug text,
  holder_count bigint,
  eligible_accounts bigint,
  holder_percentage numeric
)
language sql
stable
security definer
set search_path = ''
as $function$
  with population as (
    select count(*)::bigint as eligible_accounts
    from auth.users u
    where u.email_confirmed_at is not null
  ),
  holders as (
    select a.achievement_slug as slug,
      count(distinct a.owner_id)::bigint as holder_count
    from snoozer.achievement_awards a
    join snoozer.achievement_catalog c
      on c.slug=a.achievement_slug and c.enabled
    where a.revoked_at is null
    group by a.achievement_slug
  )
  select c.slug,
    coalesce(h.holder_count,0)::bigint,
    p.eligible_accounts,
    case when p.eligible_accounts > 0
      then round(coalesce(h.holder_count,0)::numeric * 100 / p.eligible_accounts,1)
      else 0::numeric
    end
  from snoozer.achievement_catalog c
  cross join population p
  left join holders h on h.slug=c.slug
  where c.enabled
  order by c.sort_order,c.slug
$function$;

revoke all on function public.get_public_achievement_holder_stats()
  from public,anon,authenticated,service_role;
grant execute on function public.get_public_achievement_holder_stats()
  to anon,authenticated;

comment on function public.get_public_achievement_holder_stats() is
  'Returns only enabled achievement slugs and aggregate active holder counts and percentages among verified Snoozer accounts.';

commit;
