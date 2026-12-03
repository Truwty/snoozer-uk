begin;

-- Seasonal collectibles are a new read-only storefront family. They remain
-- unlisted and unpriced until the established Owner/tax/legal/Stripe release
-- checks are satisfied.
create or replace function public.get_my_achievement_shop_catalogue()
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $function$
declare
  actor uuid := snoozer.verified_user();
  policy_ready boolean := false;
begin
  select p.checkout_enabled and p.tax_reviewed and p.legal_reviewed
    into policy_ready
  from snoozer.achievement_shop_policy p where p.singleton;

  return coalesce((
    select jsonb_agg(jsonb_build_object(
      'slug',c.slug,
      'name',c.name,
      'description',c.description,
      'iconKey',c.icon_key,
      'category',c.category,
      'family',case
        when c.metadata->>'family' in ('seasonal','static_frame','animated_frame','background','name_effect','profile_effect')
          then c.metadata->>'family'
        else 'collectible'
      end,
      'rarity',c.rarity,
      'shopEnabled',c.shop_enabled,
      'available',(
        coalesce(policy_ready,false) and c.shop_enabled and sp.price_id is not null
      ),
      'price',case when coalesce(policy_ready,false) and c.shop_enabled and sp.price_id is not null
        then jsonb_build_object(
          'currency',sp.currency,'amount',sp.unit_amount,'taxBehavior',sp.tax_behavior
        ) else null end,
      'owned',exists(
        select 1 from snoozer.achievement_awards a
        where a.owner_id=actor and a.profile_id is null
          and a.achievement_slug=c.slug and a.revoked_at is null
      ),
      'ownedAt',(
        select a.awarded_at from snoozer.achievement_awards a
        where a.owner_id=actor and a.profile_id is null
          and a.achievement_slug=c.slug and a.revoked_at is null
        order by a.awarded_at desc limit 1
      )
    ) order by c.sort_order,c.name)
    from snoozer.achievement_catalog c
    left join snoozer.achievement_shop_prices sp
      on sp.achievement_slug=c.slug and sp.retired_at is null
    where c.enabled and c.is_shop_item and c.award_mode='cosmetic'
  ),'[]'::jsonb);
end
$function$;

revoke all on function public.get_my_achievement_shop_catalogue()
  from public,anon,authenticated,service_role;
grant execute on function public.get_my_achievement_shop_catalogue() to authenticated;

create or replace function public.get_seasonal_cosmetic_archive(
  p_from_year integer,
  p_to_year integer
)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $function$
begin
  if p_from_year is null or p_to_year is null
    or p_from_year < 2026 or p_to_year > 2100
    or p_to_year < p_from_year or p_to_year - p_from_year > 4 then
    raise exception 'Invalid seasonal archive range' using errcode='22023';
  end if;

  return coalesce((
    select jsonb_agg(jsonb_build_object(
      'slug',c.slug,
      'name',c.name,
      'description',c.description,
      'iconKey',c.icon_key,
      'rarity',c.rarity,
      'eventId',c.metadata->>'event_id',
      'releaseYear',(c.metadata->>'release_year')::integer,
      'collection',c.metadata->>'collection',
      'shopEnabled',c.shop_enabled
    ) order by (c.metadata->>'release_year')::integer,c.sort_order,c.name)
    from snoozer.achievement_catalog c
    where c.enabled
      and c.award_mode='cosmetic'
      and c.category='seasonal'
      and c.metadata->>'family'='seasonal'
      and (c.metadata->>'release_year')::integer between p_from_year and p_to_year
  ),'[]'::jsonb);
end
$function$;

revoke all on function public.get_seasonal_cosmetic_archive(integer,integer)
  from public,anon,authenticated,service_role;
grant execute on function public.get_seasonal_cosmetic_archive(integer,integer)
  to anon,authenticated;

commit;
