begin;

-- Extend the existing Owner-only financial read model with a per-item,
-- currency-separated breakdown of completed cosmetic shop purchases.
-- This is reporting-only: it does not change payment state or entitlement rows.
create or replace function public.owner_revenue_snapshot()
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $function$
declare
  v_actor uuid := snoozer.admin_actor(false);
begin
  return jsonb_build_object(
    'grants', (
      select coalesce(jsonb_agg(to_jsonb(g)), '[]'::jsonb) from (
        select plan,source,starts_at,expires_at,revoked_at,payment_held
        from snoozer.entitlement_grants
        where revoked_at is null and payment_held=false and starts_at<=now() and expires_at>now()
        order by expires_at desc limit 5000
      ) g
    ),
    'prices', (
      select coalesce(jsonb_agg(to_jsonb(p)), '[]'::jsonb) from (
        select plan,plan_version,billing_interval,currency,unit_amount,retired_at
        from snoozer.premium_live_prices order by plan,billing_interval
      ) p
    ),
    'checkouts', (
      select coalesce(jsonb_agg(to_jsonb(c)), '[]'::jsonb) from (
        select status,last_status,created_at,last_checked_at
        from snoozer.premium_live_checkouts order by created_at desc limit 30
      ) c
    ),
    'holds', (
      select coalesce(jsonb_agg(to_jsonb(h)), '[]'::jsonb) from (
        select reason,created_at
        from snoozer.premium_live_invoice_holds order by created_at desc limit 30
      ) h
    ),
    'policy', (
      select to_jsonb(p) from snoozer.premium_live_policy p where singleton=true limit 1
    ),
    'cosmetics', (
      select coalesce(jsonb_agg(to_jsonb(c)), '[]'::jsonb) from (
        select p.achievement_slug as slug,a.name,p.amount,p.currency,p.status,
               p.verified_at,p.created_at
        from snoozer.achievement_shop_purchases p
        join snoozer.achievement_catalog a on a.slug=p.achievement_slug
        where p.verified_at is not null
        order by p.verified_at desc limit 1000
      ) c
    ),
    'cosmetic_sales_by_item', (
      select coalesce(jsonb_agg(to_jsonb(s) order by s.name,s.currency), '[]'::jsonb) from (
        select
          p.achievement_slug as slug,
          a.name,
          p.currency,
          count(*) filter (where p.status in ('active','refunded','disputed','fraud'))::integer as verified_purchases,
          count(*) filter (where p.status='active')::integer as active_purchases,
          coalesce(sum(p.amount) filter (where p.status='active'),0)::bigint as active_gross_amount,
          count(*) filter (where p.status='refunded')::integer as refunded_purchases,
          count(*) filter (where p.status='disputed')::integer as disputed_purchases,
          count(*) filter (where p.status='fraud')::integer as fraud_holds
        from snoozer.achievement_shop_purchases p
        join snoozer.achievement_catalog a on a.slug=p.achievement_slug
        where p.verified_at is not null
        group by p.achievement_slug,a.name,p.currency
      ) s
    )
  );
end
$function$;

revoke all on function public.owner_revenue_snapshot() from public,anon;
grant execute on function public.owner_revenue_snapshot() to authenticated;

commit;
