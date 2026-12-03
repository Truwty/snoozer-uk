begin;

-- Preserve the payment attempt that currently backs each shop achievement.
-- This prevents a late risk event for an older payment from revoking a newer
-- repurchase of the same cosmetic.
alter table snoozer.achievement_awards
  add column if not exists shop_purchase_id uuid;

do $constraint$
begin
  if not exists (
    select 1 from pg_constraint
    where conrelid='snoozer.achievement_awards'::regclass
      and conname='achievement_awards_shop_purchase_id_fkey'
  ) then
    alter table snoozer.achievement_awards
      add constraint achievement_awards_shop_purchase_id_fkey
      foreign key (shop_purchase_id)
      references snoozer.achievement_shop_purchases(id)
      on delete set null;
  end if;
  if not exists (
    select 1 from pg_constraint
    where conrelid='snoozer.achievement_awards'::regclass
      and conname='achievement_awards_shop_purchase_source_check'
  ) then
    alter table snoozer.achievement_awards
      add constraint achievement_awards_shop_purchase_source_check
      check (shop_purchase_id is null or award_source='shop');
  end if;
end
$constraint$;

create index if not exists achievement_awards_shop_purchase
  on snoozer.achievement_awards(shop_purchase_id)
  where shop_purchase_id is not null;

-- Backfill the purchase that currently owns each award. Prefer a live
-- purchase over historical holds; otherwise retain the latest verified attempt.
-- This also links awards revoked by pre-existing refund/dispute/fraud events.
update snoozer.achievement_awards a
set shop_purchase_id = (
  select p.id
  from snoozer.achievement_shop_purchases p
  where p.owner_id=a.owner_id
    and p.achievement_slug=a.achievement_slug
    and p.verified_at is not null
    and p.status in ('active','reinstated','disputed','refunded','fraud')
  order by
    case p.status
      when 'active' then 0
      when 'reinstated' then 1
      when 'disputed' then 2
      when 'refunded' then 3
      else 4
    end,
    p.created_at desc
  limit 1
)
where a.shop_purchase_id is null
  and a.profile_id is null
  and a.award_source='shop'
  and (a.revoked_at is null
    or a.revocation_reason='Cosmetic purchase is on hold after a Stripe refund, dispute or fraud alert.')
  and exists (
    select 1
    from snoozer.achievement_shop_purchases p
    where p.owner_id=a.owner_id
      and p.achievement_slug=a.achievement_slug
      and p.verified_at is not null
      and p.status in ('active','reinstated','disputed','refunded','fraud')
  );

-- Existing holds are retained as audit records when a dispute is won.
alter table snoozer.achievement_shop_payment_holds
  add column if not exists resolved_at timestamptz,
  add column if not exists resolution_event_id text,
  add column if not exists resolution text;

do $hold_constraint$
begin
  if not exists (
    select 1 from pg_constraint
    where conrelid='snoozer.achievement_shop_payment_holds'::regclass
      and conname='achievement_shop_payment_holds_resolution_check'
  ) then
    alter table snoozer.achievement_shop_payment_holds
      add constraint achievement_shop_payment_holds_resolution_check
      check (
        (resolved_at is null and resolution_event_id is null and resolution is null)
        or
        (resolved_at is not null
          and resolution_event_id is not null
          and resolution_event_id ~ ('^evt_[A-Za-z0-9]{1,128}' || chr(36))
          and resolution is not null
          and resolution='dispute_won')
      );
  end if;
end
$hold_constraint$;

create unique index if not exists achievement_shop_payment_holds_resolution_event
  on snoozer.achievement_shop_payment_holds(resolution_event_id)
  where resolution_event_id is not null;

-- A merchant-won dispute restores the payment to a separate terminal state.
-- It must not collide with a newer active purchase for the same cosmetic.
alter table snoozer.achievement_shop_purchases
  drop constraint if exists achievement_shop_purchases_status_check;
alter table snoozer.achievement_shop_purchases
  add constraint achievement_shop_purchases_status_check
  check (status = any (array[
    'reserved','pending','active','expired','refunded','disputed','fraud','reinstated'
  ]));

alter table snoozer.achievement_shop_purchases
  drop constraint if exists achievement_shop_purchases_check1;
alter table snoozer.achievement_shop_purchases
  add constraint achievement_shop_purchases_check1
  check (
    (status = any (array['active','refunded','disputed','fraud','reinstated']))
      = (verified_at is not null)
  );

create or replace function public.hold_achievement_shop_payment(
  p_event text,p_payment_intent text,p_reason text,p_attempt uuid,p_owner uuid
)
returns boolean
language plpgsql
security definer
set search_path = ''
as $function$
declare
  purchase snoozer.achievement_shop_purchases;
  next_status text;
  effective_reason text;
begin
  if auth.jwt()->>'role' is distinct from 'service_role'
    or p_event is null or p_payment_intent is null or p_reason is null
    or p_attempt is null or p_owner is null
    or p_event !~ '^evt_[A-Za-z0-9]{1,128}$'
    or p_payment_intent !~ '^pi_[A-Za-z0-9]{1,128}$'
    or p_reason not in ('refund','dispute','fraud') then
    raise exception 'Service role required' using errcode='42501';
  end if;

  if not exists(
    select 1 from snoozer.premium_live_receipts r where r.event_id=p_event
  ) then
    raise exception 'Verified Stripe event receipt required' using errcode='42501';
  end if;

  select * into purchase from snoozer.achievement_shop_purchases
  where id=p_attempt and owner_id=p_owner
    and status in ('pending','active','refunded','disputed','fraud','reinstated')
    and (payment_intent_id is null or payment_intent_id=p_payment_intent)
  for update;
  if not found then return false; end if;

  -- Refund/fraud are terminal safety holds. A later dispute delivery must
  -- not downgrade either the effective reason or its audit record.
  insert into snoozer.achievement_shop_payment_holds(payment_intent_id,reason,event_id)
  values(p_payment_intent,p_reason,p_event)
  on conflict(payment_intent_id) do update
    set reason = case
          when snoozer.achievement_shop_payment_holds.reason in ('refund','fraud')
            then snoozer.achievement_shop_payment_holds.reason
          else excluded.reason
        end,
        event_id = case
          when snoozer.achievement_shop_payment_holds.reason in ('refund','fraud')
            then snoozer.achievement_shop_payment_holds.event_id
          else excluded.event_id
        end,
        resolved_at = case
          when snoozer.achievement_shop_payment_holds.reason in ('refund','fraud')
            then snoozer.achievement_shop_payment_holds.resolved_at
          else null
        end,
        resolution_event_id = case
          when snoozer.achievement_shop_payment_holds.reason in ('refund','fraud')
            then snoozer.achievement_shop_payment_holds.resolution_event_id
          else null
        end,
        resolution = case
          when snoozer.achievement_shop_payment_holds.reason in ('refund','fraud')
            then snoozer.achievement_shop_payment_holds.resolution
          else null
        end
  returning reason into effective_reason;

  -- The purchase state follows the effective hold, not merely the latest event.
  next_status := case
    when purchase.status='refunded' or effective_reason='refund' then 'refunded'
    when purchase.status='fraud' or effective_reason='fraud' then 'fraud'
    else 'disputed'
  end;

  update snoozer.achievement_shop_purchases
  set payment_intent_id=coalesce(payment_intent_id,p_payment_intent),
      status=next_status,
      verified_at=coalesce(verified_at,now()),
      last_checked_at=now()
  where id=purchase.id;

  -- Revoke only the award granted by this exact purchase. A later purchase
  -- of the same cosmetic has a different shop_purchase_id and is untouched.
  update snoozer.achievement_awards
  set revoked_at=coalesce(revoked_at,now()),
      revocation_reason='Cosmetic purchase is on hold after a Stripe refund, dispute or fraud alert.'
  where owner_id=purchase.owner_id and profile_id is null
    and achievement_slug=purchase.achievement_slug
    and award_source='shop' and shop_purchase_id=purchase.id
    and revoked_at is null;

  return true;
end
$function$;

create or replace function public.restore_achievement_shop_payment(
  p_event text,p_payment_intent text,p_attempt uuid,p_owner uuid
)
returns boolean
language plpgsql
security definer
set search_path = ''
as $function$
declare
  purchase snoozer.achievement_shop_purchases;
  payment_hold snoozer.achievement_shop_payment_holds;
begin
  if auth.jwt()->>'role' is distinct from 'service_role'
    or p_event is null or p_payment_intent is null
    or p_attempt is null or p_owner is null
    or p_event !~ '^evt_[A-Za-z0-9]{1,128}$'
    or p_payment_intent !~ '^pi_[A-Za-z0-9]{1,128}$' then
    raise exception 'Service role required' using errcode='42501';
  end if;

  if not exists(
    select 1 from snoozer.premium_live_receipts r where r.event_id=p_event
  ) then
    raise exception 'Verified Stripe event receipt required' using errcode='42501';
  end if;

  select * into purchase from snoozer.achievement_shop_purchases
  where id=p_attempt and owner_id=p_owner
    and payment_intent_id=p_payment_intent
    and status in ('disputed','reinstated')
  for update;
  if not found then return false; end if;

  select * into payment_hold from snoozer.achievement_shop_payment_holds
  where payment_intent_id=p_payment_intent
  for update;
  if not found or payment_hold.reason <> 'dispute' then return false; end if;

  -- Repeated closed/funds-reinstated deliveries are safe and idempotent.
  if purchase.status='reinstated'
    and payment_hold.resolution='dispute_won'
    and payment_hold.resolved_at is not null then
    return true;
  end if;

  if purchase.status <> 'disputed'
    or payment_hold.resolved_at is not null then
    return false;
  end if;

  update snoozer.achievement_shop_purchases
  set status='reinstated',last_checked_at=now()
  where id=purchase.id and status='disputed';

  if not found then return false; end if;

  update snoozer.achievement_shop_payment_holds
  set resolved_at=now(),
      resolution_event_id=p_event,
      resolution='dispute_won'
  where payment_intent_id=p_payment_intent
    and reason='dispute'
    and resolved_at is null;

  if not found then
    raise exception 'Dispute hold resolution could not be recorded.';
  end if;

  -- Restore only the exact shop award revoked by this purchase hold.
  -- Manual Owner revocations and newer purchases remain untouched.
  update snoozer.achievement_awards
  set revoked_at=null,
      revoked_by=null,
      revocation_reason=null
  where owner_id=purchase.owner_id and profile_id is null
    and achievement_slug=purchase.achievement_slug
    and award_source='shop'
    and shop_purchase_id=purchase.id
    and revoked_at is not null
    and revocation_reason='Cosmetic purchase is on hold after a Stripe refund, dispute or fraud alert.';

  return true;
end
$function$;

create or replace function public.get_achievement_shop_checkout_attempt(p_owner uuid,p_attempt uuid)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $function$
begin
  if auth.jwt()->>'role' is distinct from 'service_role'
    or p_owner is null or p_attempt is null then
    raise exception 'Service role required' using errcode='42501';
  end if;
  return (
    select jsonb_build_object(
      'id',a.id,'slug',a.achievement_slug,'priceId',a.price_id,
      'productId',p.product_id,'amount',a.amount,'currency',a.currency,
      'taxBehavior',p.tax_behavior,'status',a.status
    )
    from snoozer.achievement_shop_purchases a
    join snoozer.achievement_shop_prices p on p.price_id=a.price_id
    where a.id=p_attempt and a.owner_id=p_owner
      and a.status in ('pending','active','refunded','disputed','fraud','reinstated')
  );
end
$function$;

create or replace function public.complete_achievement_shop_purchase(
  p_owner uuid,p_attempt uuid,p_session text,p_payment_intent text,
  p_slug text,p_price text,p_currency text,p_amount integer,p_paid boolean
)
returns boolean
language plpgsql
security definer
set search_path = ''
as $function$
declare
  attempt snoozer.achievement_shop_purchases;
  existing snoozer.achievement_awards;
begin
  if auth.jwt()->>'role' is distinct from 'service_role'
    or p_owner is null or p_attempt is null or p_session is null
    or p_payment_intent is null or p_slug is null or p_price is null
    or p_currency is distinct from 'gbp' or p_amount is null or p_paid is not true
    or p_payment_intent !~ '^pi_[A-Za-z0-9]{1,128}$' then
    raise exception 'Verified service payment required' using errcode='42501';
  end if;

  select * into attempt from snoozer.achievement_shop_purchases
  where id=p_attempt and owner_id=p_owner and achievement_slug=p_slug
    and price_id=p_price and session_id=p_session
  for update;
  if not found then return false; end if;
  if attempt.payment_intent_id is not null and attempt.payment_intent_id<>p_payment_intent then
    return false;
  end if;
  if attempt.status='active' and attempt.payment_intent_id=p_payment_intent then return true; end if;

  if attempt.status='reinstated' and attempt.payment_intent_id=p_payment_intent then
    select * into existing from snoozer.achievement_awards a
    where a.owner_id=p_owner and a.profile_id is null and a.achievement_slug=p_slug
    for update;

    if not found then
      insert into snoozer.achievement_awards(
        owner_id,profile_id,achievement_slug,award_source,award_reason,
        is_public,shop_purchase_id
      ) values (
        p_owner,null,p_slug,'shop','Purchased cosmetic collectible',
        true,attempt.id
      )
      on conflict(owner_id,achievement_slug) where profile_id is null do nothing;
    elsif existing.award_source='shop'
      and existing.shop_purchase_id=attempt.id
      and existing.revoked_at is not null
      and existing.revocation_reason='Cosmetic purchase is on hold after a Stripe refund, dispute or fraud alert.' then
      update snoozer.achievement_awards
      set revoked_at=null,revoked_by=null,revocation_reason=null
      where id=existing.id;
    end if;
    return true;
  end if;

  if attempt.status<>'pending' or attempt.amount<>p_amount or attempt.currency<>p_currency then
    return false;
  end if;
  if exists(
    select 1 from snoozer.achievement_shop_payment_holds h
    where h.payment_intent_id=p_payment_intent
  ) then return false; end if;

  select * into existing from snoozer.achievement_awards a
  where a.owner_id=p_owner and a.profile_id is null and a.achievement_slug=p_slug
  for update;
  if found and existing.revoked_at is null then return false; end if;

  update snoozer.achievement_shop_purchases
  set payment_intent_id=coalesce(payment_intent_id,p_payment_intent),
      status='active',verified_at=coalesce(verified_at,now()),last_checked_at=now()
  where id=attempt.id and (payment_intent_id is null or payment_intent_id=p_payment_intent);
  if not found then return false; end if;

  insert into snoozer.achievement_awards(
    owner_id,profile_id,achievement_slug,award_source,award_reason,
    is_public,shop_purchase_id
  ) values (
    p_owner,null,p_slug,'shop','Purchased cosmetic collectible',
    true,attempt.id
  )
  on conflict(owner_id,achievement_slug) where profile_id is null
  do update set award_source='shop',award_reason=excluded.award_reason,
    awarded_at=now(),revoked_at=null,revoked_by=null,revocation_reason=null,
    shop_purchase_id=excluded.shop_purchase_id
  where snoozer.achievement_awards.revoked_at is not null;

  return true;
end
$function$;

revoke all on function public.hold_achievement_shop_payment(text,text,text,uuid,uuid) from public,anon,authenticated;
grant execute on function public.hold_achievement_shop_payment(text,text,text,uuid,uuid) to service_role;
revoke all on function public.restore_achievement_shop_payment(text,text,uuid,uuid) from public,anon,authenticated;
grant execute on function public.restore_achievement_shop_payment(text,text,uuid,uuid) to service_role;
revoke all on function public.get_achievement_shop_checkout_attempt(uuid,uuid) from public,anon,authenticated;
grant execute on function public.get_achievement_shop_checkout_attempt(uuid,uuid) to service_role;
revoke all on function public.complete_achievement_shop_purchase(uuid,uuid,text,text,text,text,text,integer,boolean) from public,anon,authenticated;
grant execute on function public.complete_achievement_shop_purchase(uuid,uuid,text,text,text,text,text,integer,boolean) to service_role;


-- Keep the Owner financial summary in step with the additional terminal
-- purchase state. A won dispute is a retained payment, not an open dispute.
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
          count(*) filter (where p.status in ('active','refunded','disputed','fraud','reinstated'))::integer as verified_purchases,
          count(*) filter (where p.status in ('active','reinstated'))::integer as active_purchases,
          coalesce(sum(p.amount) filter (where p.status in ('active','reinstated')),0)::bigint as active_gross_amount,
          count(*) filter (where p.status='refunded')::integer as refunded_purchases,
          count(*) filter (where p.status='disputed')::integer as disputed_purchases,
          count(*) filter (where p.status='fraud')::integer as fraud_holds,
          count(*) filter (where p.status='reinstated')::integer as reinstated_purchases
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

          and resolution is not null
          and resolution='dispute_won')
      );
  end if;
end
$hold_constraint$;

create unique index if not exists achievement_shop_payment_holds_resolution_event
  on snoozer.achievement_shop_payment_holds(resolution_event_id)
  where resolution_event_id is not null;

-- A merchant-won dispute restores the payment to a separate terminal state.
-- It must not collide with a newer active purchase for the same cosmetic.
alter table snoozer.achievement_shop_purchases
  drop constraint if exists achievement_shop_purchases_status_check;
alter table snoozer.achievement_shop_purchases
  add constraint achievement_shop_purchases_status_check
  check (status = any (array[
    'reserved','pending','active','expired','refunded','disputed','fraud','reinstated'
  ]));

alter table snoozer.achievement_shop_purchases
  drop constraint if exists achievement_shop_purchases_check1;
alter table snoozer.achievement_shop_purchases
  add constraint achievement_shop_purchases_check1
  check (
    (status = any (array['active','refunded','disputed','fraud','reinstated']))
      = (verified_at is not null)
  );

create or replace function public.hold_achievement_shop_payment(
  p_event text,p_payment_intent text,p_reason text,p_attempt uuid,p_owner uuid
)
returns boolean
language plpgsql
security definer
set search_path = ''
as $function$
declare
  purchase snoozer.achievement_shop_purchases;
  next_status text;
begin
  if auth.jwt()->>'role' is distinct from 'service_role'
    or p_event is null or p_payment_intent is null or p_reason is null
    or p_attempt is null or p_owner is null
    or p_event !~ '^evt_[A-Za-z0-9]{1,128}$'
    or p_payment_intent !~ '^pi_[A-Za-z0-9]{1,128}$'
    or p_reason not in ('refund','dispute','fraud') then
    raise exception 'Service role required' using errcode='42501';
  end if;

  if not exists(
    select 1 from snoozer.premium_live_receipts r where r.event_id=p_event
  ) then
    raise exception 'Verified Stripe event receipt required' using errcode='42501';
  end if;

  select * into purchase from snoozer.achievement_shop_purchases
  where id=p_attempt and owner_id=p_owner
    and status in ('pending','active','refunded','disputed','fraud','reinstated')
    and (payment_intent_id is null or payment_intent_id=p_payment_intent)
  for update;
  if not found then return false; end if;

  -- Update the active hold to the newest verified risk event. The receipt
  -- ledger retains every event; this row tracks the currently effective hold.
  insert into snoozer.achievement_shop_payment_holds(payment_intent_id,reason,event_id)
  values(p_payment_intent,p_reason,p_event)
  on conflict(payment_intent_id) do update
    set reason=excluded.reason,
        event_id=excluded.event_id,
        resolved_at=null,
        resolution_event_id=null,
        resolution=null;

  -- Refund and fraud holds must never be downgraded by a later dispute event.
  next_status := case
    when purchase.status='refunded' or p_reason='refund' then 'refunded'
    when purchase.status='fraud' or p_reason='fraud' then 'fraud'
    else 'disputed'
  end;

  update snoozer.achievement_shop_purchases
  set payment_intent_id=coalesce(payment_intent_id,p_payment_intent),
      status=next_status,
      verified_at=coalesce(verified_at,now()),
      last_checked_at=now()
  where id=purchase.id;

  -- Revoke only the award granted by this exact purchase. A later purchase
  -- of the same cosmetic has a different shop_purchase_id and is untouched.
  update snoozer.achievement_awards
  set revoked_at=coalesce(revoked_at,now()),
      revocation_reason='Cosmetic purchase is on hold after a Stripe refund, dispute or fraud alert.'
  where owner_id=purchase.owner_id and profile_id is null
    and achievement_slug=purchase.achievement_slug
    and award_source='shop' and shop_purchase_id=purchase.id
    and revoked_at is null;

  return true;
end
$function$;

create or replace function public.restore_achievement_shop_payment(
  p_event text,p_payment_intent text,p_attempt uuid,p_owner uuid
)
returns boolean
language plpgsql
security definer
set search_path = ''
as $function$
declare
  purchase snoozer.achievement_shop_purchases;
  payment_hold snoozer.achievement_shop_payment_holds;
begin
  if auth.jwt()->>'role' is distinct from 'service_role'
    or p_event is null or p_payment_intent is null
    or p_attempt is null or p_owner is null
    or p_event !~ '^evt_[A-Za-z0-9]{1,128}$'
    or p_payment_intent !~ '^pi_[A-Za-z0-9]{1,128}$' then
    raise exception 'Service role required' using errcode='42501';
  end if;

  if not exists(
    select 1 from snoozer.premium_live_receipts r where r.event_id=p_event
  ) then
    raise exception 'Verified Stripe event receipt required' using errcode='42501';
  end if;

  select * into purchase from snoozer.achievement_shop_purchases
  where id=p_attempt and owner_id=p_owner
    and payment_intent_id=p_payment_intent
    and status in ('disputed','reinstated')
  for update;
  if not found then return false; end if;

  select * into payment_hold from snoozer.achievement_shop_payment_holds
  where payment_intent_id=p_payment_intent
  for update;
  if not found or payment_hold.reason <> 'dispute' then return false; end if;

  -- Repeated closed/funds-reinstated deliveries are safe and idempotent.
  if purchase.status='reinstated'
    and payment_hold.resolution='dispute_won'
    and payment_hold.resolved_at is not null then
    return true;
  end if;

  if purchase.status <> 'disputed'
    or payment_hold.resolved_at is not null then
    return false;
  end if;

  update snoozer.achievement_shop_purchases
  set status='reinstated',last_checked_at=now()
  where id=purchase.id and status='disputed';

  if not found then return false; end if;

  update snoozer.achievement_shop_payment_holds
  set resolved_at=now(),
      resolution_event_id=p_event,
      resolution='dispute_won'
  where payment_intent_id=p_payment_intent
    and reason='dispute'
    and resolved_at is null;

  if not found then
    raise exception 'Dispute hold resolution could not be recorded.';
  end if;

  -- Restore only the exact shop award revoked by this purchase hold.
  -- Manual Owner revocations and newer purchases remain untouched.
  update snoozer.achievement_awards
  set revoked_at=null,
      revoked_by=null,
      revocation_reason=null
  where owner_id=purchase.owner_id and profile_id is null
    and achievement_slug=purchase.achievement_slug
    and award_source='shop'
    and shop_purchase_id=purchase.id
    and revoked_at is not null
    and revocation_reason='Cosmetic purchase is on hold after a Stripe refund, dispute or fraud alert.';

  return true;
end
$function$;

create or replace function public.get_achievement_shop_checkout_attempt(p_owner uuid,p_attempt uuid)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $function$
begin
  if auth.jwt()->>'role' is distinct from 'service_role'
    or p_owner is null or p_attempt is null then
    raise exception 'Service role required' using errcode='42501';
  end if;
  return (
    select jsonb_build_object(
      'id',a.id,'slug',a.achievement_slug,'priceId',a.price_id,
      'productId',p.product_id,'amount',a.amount,'currency',a.currency,
      'taxBehavior',p.tax_behavior,'status',a.status
    )
    from snoozer.achievement_shop_purchases a
    join snoozer.achievement_shop_prices p on p.price_id=a.price_id
    where a.id=p_attempt and a.owner_id=p_owner
      and a.status in ('pending','active','refunded','disputed','fraud','reinstated')
  );
end
$function$;

create or replace function public.complete_achievement_shop_purchase(
  p_owner uuid,p_attempt uuid,p_session text,p_payment_intent text,
  p_slug text,p_price text,p_currency text,p_amount integer,p_paid boolean
)
returns boolean
language plpgsql
security definer
set search_path = ''
as $function$
declare
  attempt snoozer.achievement_shop_purchases;
  existing snoozer.achievement_awards;
begin
  if auth.jwt()->>'role' is distinct from 'service_role'
    or p_owner is null or p_attempt is null or p_session is null
    or p_payment_intent is null or p_slug is null or p_price is null
    or p_currency is distinct from 'gbp' or p_amount is null or p_paid is not true
    or p_payment_intent !~ '^pi_[A-Za-z0-9]{1,128}$' then
    raise exception 'Verified service payment required' using errcode='42501';
  end if;

  select * into attempt from snoozer.achievement_shop_purchases
  where id=p_attempt and owner_id=p_owner and achievement_slug=p_slug
    and price_id=p_price and session_id=p_session
  for update;
  if not found then return false; end if;
  if attempt.payment_intent_id is not null and attempt.payment_intent_id<>p_payment_intent then
    return false;
  end if;
  if attempt.status='active' and attempt.payment_intent_id=p_payment_intent then return true; end if;

  if attempt.status='reinstated' and attempt.payment_intent_id=p_payment_intent then
    select * into existing from snoozer.achievement_awards a
    where a.owner_id=p_owner and a.profile_id is null and a.achievement_slug=p_slug
    for update;

    if not found then
      insert into snoozer.achievement_awards(
        owner_id,profile_id,achievement_slug,award_source,award_reason,
        is_public,shop_purchase_id
      ) values (
        p_owner,null,p_slug,'shop','Purchased cosmetic collectible',
        true,attempt.id
      )
      on conflict(owner_id,achievement_slug) where profile_id is null do nothing;
    elsif existing.award_source='shop'
      and existing.shop_purchase_id=attempt.id
      and existing.revoked_at is not null
      and existing.revocation_reason='Cosmetic purchase is on hold after a Stripe refund, dispute or fraud alert.' then
      update snoozer.achievement_awards
      set revoked_at=null,revoked_by=null,revocation_reason=null
      where id=existing.id;
    end if;
    return true;
  end if;

  if attempt.status<>'pending' or attempt.amount<>p_amount or attempt.currency<>p_currency then
    return false;
  end if;
  if exists(
    select 1 from snoozer.achievement_shop_payment_holds h
    where h.payment_intent_id=p_payment_intent
  ) then return false; end if;

  select * into existing from snoozer.achievement_awards a
  where a.owner_id=p_owner and a.profile_id is null and a.achievement_slug=p_slug
  for update;
  if found and existing.revoked_at is null then return false; end if;

  update snoozer.achievement_shop_purchases
  set payment_intent_id=coalesce(payment_intent_id,p_payment_intent),
      status='active',verified_at=coalesce(verified_at,now()),last_checked_at=now()
  where id=attempt.id and (payment_intent_id is null or payment_intent_id=p_payment_intent);
  if not found then return false; end if;

  insert into snoozer.achievement_awards(
    owner_id,profile_id,achievement_slug,award_source,award_reason,
    is_public,shop_purchase_id
  ) values (
    p_owner,null,p_slug,'shop','Purchased cosmetic collectible',
    true,attempt.id
  )
  on conflict(owner_id,achievement_slug) where profile_id is null
  do update set award_source='shop',award_reason=excluded.award_reason,
    awarded_at=now(),revoked_at=null,revoked_by=null,revocation_reason=null,
    shop_purchase_id=excluded.shop_purchase_id
  where snoozer.achievement_awards.revoked_at is not null;

  return true;
end
$function$;

revoke all on function public.hold_achievement_shop_payment(text,text,text,uuid,uuid) from public,anon,authenticated;
grant execute on function public.hold_achievement_shop_payment(text,text,text,uuid,uuid) to service_role;
revoke all on function public.restore_achievement_shop_payment(text,text,uuid,uuid) from public,anon,authenticated;
grant execute on function public.restore_achievement_shop_payment(text,text,uuid,uuid) to service_role;
revoke all on function public.get_achievement_shop_checkout_attempt(uuid,uuid) from public,anon,authenticated;
grant execute on function public.get_achievement_shop_checkout_attempt(uuid,uuid) to service_role;
revoke all on function public.complete_achievement_shop_purchase(uuid,uuid,text,text,text,text,text,integer,boolean) from public,anon,authenticated;
grant execute on function public.complete_achievement_shop_purchase(uuid,uuid,text,text,text,text,text,integer,boolean) to service_role;


-- Keep the Owner financial summary in step with the additional terminal
-- purchase state. A won dispute is a retained payment, not an open dispute.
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
          count(*) filter (where p.status in ('active','refunded','disputed','fraud','reinstated'))::integer as verified_purchases,
          count(*) filter (where p.status in ('active','reinstated'))::integer as active_purchases,
          coalesce(sum(p.amount) filter (where p.status in ('active','reinstated')),0)::bigint as active_gross_amount,
          count(*) filter (where p.status='refunded')::integer as refunded_purchases,
          count(*) filter (where p.status='disputed')::integer as disputed_purchases,
          count(*) filter (where p.status='fraud')::integer as fraud_holds,
          count(*) filter (where p.status='reinstated')::integer as reinstated_purchases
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
