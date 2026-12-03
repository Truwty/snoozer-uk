begin;

-- Expose the fixed, server-authored cosmetic product family to the storefront.
-- Family is read from catalogue metadata; customers cannot choose or mutate it.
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
        when c.metadata->>'family' in ('static_frame','animated_frame','background','name_effect','profile_effect')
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

commit;
