begin;

-- Extend the existing one-time cosmetic purchase record. The existing amount
-- remains the final amount charged to Stripe; original_amount and
-- discount_amount provide an auditable reconciliation back to the approved
-- one-time Price. Existing purchases are backfilled without changing amount.
alter table snoozer.achievement_shop_purchases
  add column if not exists original_amount integer,
  add column if not exists discount_amount integer not null default 0,
  add column if not exists seasonal_promotion_id uuid
    references snoozer.seasonal_promotions(id) on delete restrict;

update snoozer.achievement_shop_purchases
set original_amount=amount
where original_amount is null;

alter table snoozer.achievement_shop_purchases
  alter column original_amount set not null;

alter table snoozer.achievement_shop_purchases
  drop constraint if exists achievement_shop_purchases_discount_check;
alter table snoozer.achievement_shop_purchases
  add constraint achievement_shop_purchases_discount_check
  check (
    original_amount between 50 and 1000000
    and discount_amount between 0 and original_amount-50
    and amount=original_amount-discount_amount
  );

alter table snoozer.seasonal_promotions
  add column if not exists stripe_product_id text,
  add column if not exists original_price_pence integer,
  add column if not exists computed_discount_pence integer;

alter table snoozer.seasonal_promotions
  drop constraint if exists seasonal_promotions_product_price_check;
alter table snoozer.seasonal_promotions
  add constraint seasonal_promotions_product_price_check
  check (
    (stripe_product_id is null and original_price_pence is null and computed_discount_pence is null)
    or (
      stripe_product_id ~ '^prod_[A-Za-z0-9]{1,128}$'
      and original_price_pence between 50 and 1000000
      and computed_discount_pence between 1 and original_price_pence-50
    )
  );

create table if not exists snoozer.seasonal_promotion_reservations (
  id uuid primary key default gen_random_uuid(),
  promotion_id uuid not null references snoozer.seasonal_promotions(id) on delete restrict,
  owner_id uuid not null references auth.users(id) on delete restrict,
  purchase_attempt_id uuid not null references snoozer.achievement_shop_purchases(id) on delete restrict,
  original_amount integer not null check (original_amount between 50 and 1000000),
  discount_amount integer not null check (discount_amount between 1 and 999950),
  checkout_session_id text unique check (checkout_session_id is null or checkout_session_id ~ '^cs_live_[A-Za-z0-9]{1,128}$'),
  state text not null default 'reserved' check (state in ('reserved','redeemed','released','expired')),
  expires_at timestamptz not null,
  created_at timestamptz not null default now(),
  redeemed_at timestamptz,
  unique(purchase_attempt_id),
  check (discount_amount < original_amount),
  check ((state='redeemed') = (redeemed_at is not null))
);
create index if not exists seasonal_promotion_reservations_capacity_idx
  on snoozer.seasonal_promotion_reservations(promotion_id,state,expires_at);
create index if not exists seasonal_promotion_reservations_customer_idx
  on snoozer.seasonal_promotion_reservations(promotion_id,owner_id,state,expires_at);

alter table snoozer.seasonal_promotion_reservations enable row level security;
revoke all on snoozer.seasonal_promotion_reservations from public,anon,authenticated,service_role;

create or replace function public.owner_create_seasonal_promotion(
  p_campaign_id uuid,p_name text,p_description text,p_cosmetic_slug text,
  p_discount_percent numeric,p_discount_amount_pence integer,
  p_starts_at timestamptz,p_ends_at timestamptz,
  p_max_redemptions integer,p_max_per_customer integer,p_reason text
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $function$
declare
  actor uuid := snoozer.admin_actor(true);
  campaign snoozer.seasonal_campaigns;
  offer_count integer;
  promotion_id uuid;
begin
  if p_campaign_id is null
    or p_name is null or char_length(btrim(p_name)) not between 3 and 100
    or p_description is null or char_length(p_description)>240
    or p_cosmetic_slug is null or p_cosmetic_slug !~ '^[a-z][a-z0-9-]{1,63}$'
    or p_starts_at is null or p_ends_at is null or p_ends_at<=p_starts_at
    or p_max_redemptions is not null and p_max_redemptions not between 1 and 100000
    or p_max_per_customer is null or p_max_per_customer not between 1 and 20
    or p_reason is null or char_length(btrim(p_reason)) not between 8 and 500
    or not (
      (p_discount_percent is not null and p_discount_amount_pence is null
        and p_discount_percent>0 and p_discount_percent<=90)
      or (p_discount_percent is null and p_discount_amount_pence is not null
        and p_discount_amount_pence between 50 and 1000000)
    ) then
    raise exception 'Invalid seasonal promotion configuration' using errcode='22023';
  end if;

  select * into campaign from snoozer.seasonal_campaigns c
    where c.id=p_campaign_id and c.enabled and c.status in ('scheduled','active')
    for update;
  if not found then raise exception 'Seasonal campaign not found' using errcode='22023'; end if;

  if p_starts_at < campaign.start_date::timestamp at time zone 'Europe/London'
    or p_ends_at > (campaign.end_date+1)::timestamp at time zone 'Europe/London' then
    raise exception 'Promotion dates must fit inside the event window' using errcode='22023';
  end if;

  if not exists(
    select 1 from snoozer.achievement_catalog c
    where c.slug=p_cosmetic_slug and c.enabled and c.is_shop_item
      and c.shop_enabled and c.award_mode='cosmetic'
      and c.metadata->>'season'=campaign.event_id
  ) then
    raise exception 'Promotion must target an enabled seasonal cosmetic' using errcode='22023';
  end if;

  select count(*) into offer_count from snoozer.achievement_shop_prices p
    where p.achievement_slug=p_cosmetic_slug and p.retired_at is null
      and p.currency='gbp';
  if offer_count<>1 then
    raise exception 'The seasonal cosmetic needs exactly one active GBP Price mapping' using errcode='22023';
  end if;

  insert into snoozer.seasonal_promotions(
    campaign_id,name,description,discount_percent,discount_amount_pence,
    eligible_cosmetic_slugs,eligible_plan_keys,starts_at,ends_at,
    max_redemptions,max_per_customer,status,created_by,updated_by
  ) values(
    p_campaign_id,btrim(p_name),btrim(p_description),p_discount_percent,p_discount_amount_pence,
    array[p_cosmetic_slug],array[]::text[],p_starts_at,p_ends_at,
    p_max_redemptions,p_max_per_customer,'review_required',actor,actor
  ) returning id into promotion_id;

  insert into snoozer.admin_audit_events(actor_id,target_id,action,reason,details)
  values(actor,promotion_id,'seasonal.promotion_created',btrim(p_reason),
    jsonb_build_object('campaign_id',p_campaign_id,'cosmetic_slug',p_cosmetic_slug,
      'discount_percent',p_discount_percent,'discount_amount_pence',p_discount_amount_pence,
      'starts_at',p_starts_at,'ends_at',p_ends_at,'max_redemptions',p_max_redemptions,
      'max_per_customer',p_max_per_customer));
  return promotion_id;
end
$function$;

create or replace function public.owner_get_seasonal_promotions()
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $function$
declare actor uuid := snoozer.admin_actor(true);
begin
  return coalesce((
    select jsonb_agg(jsonb_build_object(
      'id',p.id,'campaignId',p.campaign_id,'eventId',c.event_id,
      'eventYear',c.event_year,'name',p.name,'description',p.description,
      'discountPercent',p.discount_percent,'discountAmountPence',p.discount_amount_pence,
      'cosmeticSlug',p.eligible_cosmetic_slugs[1],
      'startsAt',p.starts_at,'endsAt',p.ends_at,
      'maxRedemptions',p.max_redemptions,'maxPerCustomer',p.max_per_customer,
      'status',p.status,'stripeCouponId',p.stripe_coupon_id,
      'originalPricePence',p.original_price_pence,
      'computedDiscountPence',p.computed_discount_pence,
      'updatedAt',p.updated_at
    ) order by p.created_at desc)
    from snoozer.seasonal_promotions p
    join snoozer.seasonal_campaigns c on c.id=p.campaign_id
    where c.event_year between extract(year from (now() at time zone 'Europe/London'))::integer-1
      and extract(year from (now() at time zone 'Europe/London'))::integer+2
  ),'[]'::jsonb);
end
$function$;

create or replace function public.owner_get_seasonal_promotion_activation_data(p_promotion_id uuid)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $function$
declare actor uuid := snoozer.admin_actor(true);
begin
  if p_promotion_id is null then raise exception 'Promotion required' using errcode='22023'; end if;
  return (
    select jsonb_build_object(
      'id',p.id,'name',p.name,'description',p.description,
      'discountPercent',p.discount_percent,'discountAmountPence',p.discount_amount_pence,
      'cosmeticSlug',p.eligible_cosmetic_slugs[1],
      'startsAt',p.starts_at,'endsAt',p.ends_at,
      'maxRedemptions',p.max_redemptions,'status',p.status,
      'priceId',sp.price_id,'productId',sp.product_id,
      'originalPricePence',sp.unit_amount,'currency',sp.currency,
      'taxBehavior',sp.tax_behavior
    )
    from snoozer.seasonal_promotions p
    join snoozer.achievement_shop_prices sp
      on sp.achievement_slug=p.eligible_cosmetic_slugs[1] and sp.retired_at is null
    where p.id=p_promotion_id and p.status='review_required'
      and p.stripe_coupon_id is null and p.eligible_plan_keys='{}'::text[]
      and cardinality(p.eligible_cosmetic_slugs)=1
      and sp.currency='gbp'
  );
end
$function$;

create or replace function public.activate_seasonal_shop_promotion(
  p_promotion_id uuid,p_coupon_id text,p_product_id text,
  p_original_price integer,p_discount_amount integer
)
returns boolean
language plpgsql
security definer
set search_path = ''
as $function$
declare
  promotion snoozer.seasonal_promotions;
  price_row snoozer.achievement_shop_prices;
begin
  if auth.jwt()->>'role' is distinct from 'service_role'
    or p_promotion_id is null or p_coupon_id is null
    or p_coupon_id !~ '^coupon_[A-Za-z0-9]{1,128}$'
    or p_product_id is null or p_product_id !~ '^prod_[A-Za-z0-9]{1,128}$'
    or p_original_price is null or p_discount_amount is null then
    raise exception 'Service role required' using errcode='42501';
  end if;

  select * into promotion from snoozer.seasonal_promotions
    where id=p_promotion_id and status='review_required' and stripe_coupon_id is null
      and eligible_plan_keys='{}'::text[] and cardinality(eligible_cosmetic_slugs)=1
    for update;
  if not found or promotion.starts_at<=now() or promotion.ends_at<=now() then
    raise exception 'Promotion is no longer eligible for activation' using errcode='22023';
  end if;

  select * into price_row from snoozer.achievement_shop_prices sp
    where sp.achievement_slug=promotion.eligible_cosmetic_slugs[1]
      and sp.retired_at is null and sp.currency='gbp';
  if not found or price_row.product_id<>p_product_id or price_row.unit_amount<>p_original_price then
    raise exception 'The approved cosmetic Price changed during activation' using errcode='22023';
  end if;

  update snoozer.seasonal_promotions
  set stripe_coupon_id=p_coupon_id,stripe_product_id=p_product_id,
      original_price_pence=p_original_price,computed_discount_pence=p_discount_amount,
      status='active',approved_by=null,approved_at=now(),updated_at=now()
  where id=p_promotion_id;

  return true;
end
$function$;

create or replace function public.reserve_seasonal_shop_promotion(
  p_owner uuid,p_attempt uuid,p_slug text,p_original_amount integer,p_product_id text
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $function$
declare
  attempt snoozer.achievement_shop_purchases;
  promotion snoozer.seasonal_promotions;
  campaign snoozer.seasonal_campaigns;
  discount integer;
  reserved snoozer.seasonal_promotion_reservations;
  redeemed_count integer;
  reserved_count integer;
  customer_count integer;
begin
  if auth.jwt()->>'role' is distinct from 'service_role'
    or p_owner is null or p_attempt is null or p_slug is null
    or p_original_amount is null or p_product_id is null then
    raise exception 'Service role required' using errcode='42501';
  end if;

  select * into attempt from snoozer.achievement_shop_purchases a
    where a.id=p_attempt and a.owner_id=p_owner and a.achievement_slug=p_slug
    for update;
  if not found or attempt.currency<>'gbp' or attempt.expires_at<=now()
    or attempt.status not in ('reserved','pending') then
    raise exception 'Cosmetic purchase attempt is not reservable' using errcode='22023';
  end if;

  if coalesce(attempt.original_amount,attempt.amount)<>p_original_amount then
    raise exception 'Approved original price mismatch' using errcode='22023';
  end if;

  if attempt.seasonal_promotion_id is not null then
    select * into reserved from snoozer.seasonal_promotion_reservations r
      where r.purchase_attempt_id=p_attempt and r.state='reserved' and r.expires_at>now();
    if found then
      select * into promotion from snoozer.seasonal_promotions p where p.id=reserved.promotion_id;
      if promotion.stripe_coupon_id is null then
        raise exception 'Seasonal coupon is not active' using errcode='22023';
      end if;
      return jsonb_build_object(
        'available',true,'promotionId',promotion.id,
        'couponId',promotion.stripe_coupon_id,'discountAmount',reserved.discount_amount,
        'originalAmount',reserved.original_amount
      );
    end if;
    return jsonb_build_object('available',false);
  end if;

  select p.* into promotion
  from snoozer.seasonal_promotions p
  join snoozer.seasonal_campaigns c on c.id=p.campaign_id
  where p.status='active' and p.stripe_coupon_id is not null
    and p.stripe_product_id=p_product_id
    and p.original_price_pence=p_original_amount
    and p.eligible_cosmetic_slugs @> array[p_slug]
    and cardinality(p.eligible_cosmetic_slugs)=1
    and p.eligible_plan_keys='{}'::text[]
    and p.starts_at<=now() and p.ends_at>now()
    and c.enabled and c.status in ('scheduled','active')
    and c.start_date<=(now() at time zone 'Europe/London')::date
    and c.end_date>=(now() at time zone 'Europe/London')::date
  order by p.created_at desc
  limit 1
  for update of p;

  if not found then return jsonb_build_object('available',false); end if;

  perform pg_advisory_xact_lock(hashtextextended(promotion.id::text,0));

  update snoozer.seasonal_promotion_reservations
  set state='expired'
  where promotion_id=promotion.id and state='reserved' and expires_at<=now();

  select count(*) into redeemed_count
  from snoozer.seasonal_promotion_redemptions r
  where r.promotion_id=promotion.id;

  select count(*) into reserved_count
  from snoozer.seasonal_promotion_reservations r
  where r.promotion_id=promotion.id and r.state='reserved' and r.expires_at>now();

  select count(*) into customer_count
  from snoozer.seasonal_promotion_redemptions r
  where r.promotion_id=promotion.id and r.owner_id=p_owner;
  customer_count := customer_count + (
    select count(*) from snoozer.seasonal_promotion_reservations r
    where r.promotion_id=promotion.id and r.owner_id=p_owner
      and r.state='reserved' and r.expires_at>now()
  );

  if promotion.max_redemptions is not null
    and redeemed_count+reserved_count>=promotion.max_redemptions then
    return jsonb_build_object('available',false);
  end if;
  if customer_count>=promotion.max_per_customer then
    return jsonb_build_object('available',false);
  end if;

  if promotion.discount_percent is not null then
    discount := round(p_original_amount*promotion.discount_percent/100)::integer;
  else
    discount := promotion.discount_amount_pence;
  end if;
  if discount is null or discount<1 or discount>p_original_amount-50 then
    return jsonb_build_object('available',false);
  end if;

  insert into snoozer.seasonal_promotion_reservations(
    promotion_id,owner_id,purchase_attempt_id,original_amount,
    discount_amount,expires_at
  ) values (
    promotion.id,p_owner,p_attempt,p_original_amount,discount,
    least(attempt.expires_at,now()+interval '30 minutes')
  ) on conflict(purchase_attempt_id) do nothing;

  update snoozer.achievement_shop_purchases
  set original_amount=p_original_amount,discount_amount=discount,
      seasonal_promotion_id=promotion.id
  where id=p_attempt and owner_id=p_owner;

  return jsonb_build_object(
    'available',true,'promotionId',promotion.id,
    'couponId',promotion.stripe_coupon_id,'discountAmount',discount,
    'originalAmount',p_original_amount
  );
end
$function$;

create or replace function public.bind_achievement_shop_discount_session(
  p_owner uuid,p_attempt uuid,p_session text,p_promotion_id uuid,
  p_original_amount integer,p_discount_amount integer,p_final_amount integer
)
returns boolean
language plpgsql
security definer
set search_path = ''
as $function$
declare
  attempt snoozer.achievement_shop_purchases;
  reservation snoozer.seasonal_promotion_reservations;
begin
  if auth.jwt()->>'role' is distinct from 'service_role'
    or p_owner is null or p_attempt is null or p_session is null
    or p_session !~ '^cs_live_[A-Za-z0-9]{1,128}$'
    or p_promotion_id is null or p_original_amount is null
    or p_discount_amount is null or p_final_amount is null
    or p_final_amount<>p_original_amount-p_discount_amount then
    raise exception 'Service role required' using errcode='42501';
  end if;

  select * into attempt from snoozer.achievement_shop_purchases a
    where a.id=p_attempt and a.owner_id=p_owner and a.status in ('reserved','pending')
    for update;
  if not found or attempt.expires_at<=now()
    or coalesce(attempt.original_amount,attempt.amount)<>p_original_amount
    or attempt.seasonal_promotion_id<>p_promotion_id
    or attempt.discount_amount<>p_discount_amount then return false; end if;

  select * into reservation from snoozer.seasonal_promotion_reservations r
    where r.purchase_attempt_id=p_attempt and r.promotion_id=p_promotion_id
      and r.owner_id=p_owner and r.state='reserved' and r.expires_at>now()
    for update;
  if not found or reservation.original_amount<>p_original_amount
    or reservation.discount_amount<>p_discount_amount then return false; end if;

  update snoozer.achievement_shop_purchases
  set amount=p_final_amount,original_amount=p_original_amount,
      discount_amount=p_discount_amount,session_id=coalesce(session_id,p_session),status='pending'
  where id=p_attempt and owner_id=p_owner
    and (session_id is null or session_id=p_session);

  if not found then return false; end if;

  update snoozer.seasonal_promotion_reservations
  set checkout_session_id=coalesce(checkout_session_id,p_session)
  where id=reservation.id and (checkout_session_id is null or checkout_session_id=p_session);

  return found;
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
      'productId',p.product_id,'amount',a.amount,
      'originalAmount',a.original_amount,'discountAmount',a.discount_amount,
      'seasonalPromotionId',a.seasonal_promotion_id,
      'sessionId',a.session_id,'expiresAt',a.expires_at,
      'couponId',sp.stripe_coupon_id,
      'currency',a.currency,'taxBehavior',p.tax_behavior,'status',a.status
    )
    from snoozer.achievement_shop_purchases a
    join snoozer.achievement_shop_prices p on p.price_id=a.price_id
    left join snoozer.seasonal_promotions sp on sp.id=a.seasonal_promotion_id
    where a.id=p_attempt and a.owner_id=p_owner
      and a.status in ('reserved','pending','active','refunded','disputed','fraud','reinstated')
  );
end
$function$;


create or replace function public.get_achievement_shop_checkout_discount_data(p_owner uuid,p_attempt uuid)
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
      'amount',a.amount,
      'originalAmount',coalesce(a.original_amount,a.amount),
      'discountAmount',coalesce(a.discount_amount,0),
      'seasonalPromotionId',a.seasonal_promotion_id,
      'couponId',p.stripe_coupon_id,
      'sessionId',a.session_id,
      'expiresAt',a.expires_at
    )
    from snoozer.achievement_shop_purchases a
    left join snoozer.seasonal_promotions p on p.id=a.seasonal_promotion_id
    where a.id=p_attempt and a.owner_id=p_owner
  );
end
$function$;

create or replace function public.get_seasonal_promotion_coupon(p_promotion_id uuid)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $function$
begin
  if auth.jwt()->>'role' is distinct from 'service_role' or p_promotion_id is null then
    raise exception 'Service role required' using errcode='42501';
  end if;
  return (
    select jsonb_build_object(
      'id',p.id,'couponId',p.stripe_coupon_id,'productId',p.stripe_product_id,
      'originalPrice',p.original_price_pence,'discountAmount',p.computed_discount_pence,
      'startsAt',p.starts_at,'endsAt',p.ends_at
    ) from snoozer.seasonal_promotions p where p.id=p_promotion_id and p.status='active'
  );
end
$function$;

-- A successful purchase permanently records the promotion redemption. Failed,
-- expired and held purchases release only their outstanding reservation.
create or replace function snoozer.reconcile_seasonal_shop_promotion_purchase()
returns trigger
language plpgsql
security definer
set search_path = ''
as $function$
begin
  if new.seasonal_promotion_id is null then return new; end if;

  if new.status in ('active','reinstated') then
    update snoozer.seasonal_promotion_reservations
      set state='redeemed',redeemed_at=coalesce(redeemed_at,now())
      where purchase_attempt_id=new.id and owner_id=new.owner_id
        and state in ('reserved','redeemed');
    insert into snoozer.seasonal_promotion_redemptions(
      promotion_id,owner_id,stripe_checkout_session_id,amount_discounted_pence
    )
    select new.seasonal_promotion_id,new.owner_id,new.session_id,new.discount_amount
    where new.session_id is not null and new.discount_amount>0
    on conflict(stripe_checkout_session_id) do nothing;
  elsif new.status in ('expired','refunded','disputed','fraud') then
    update snoozer.seasonal_promotion_reservations
      set state=case when expires_at<=now() then 'expired' else 'released' end
      where purchase_attempt_id=new.id and state='reserved';
  end if;
  return new;
end
$function$;

drop trigger if exists seasonal_shop_promotion_purchase_reconcile
  on snoozer.achievement_shop_purchases;
create trigger seasonal_shop_promotion_purchase_reconcile
after update of status on snoozer.achievement_shop_purchases
for each row when (old.status is distinct from new.status)
execute function snoozer.reconcile_seasonal_shop_promotion_purchase();


create or replace function public.owner_audit_seasonal_promotion_activation(p_promotion_id uuid,p_reason text)
returns boolean
language plpgsql
security definer
set search_path = ''
as $function$
declare
  actor uuid := snoozer.admin_actor(true);
  promotion snoozer.seasonal_promotions;
begin
  if p_promotion_id is null or p_reason is null
    or char_length(btrim(p_reason)) not between 8 and 500 then
    raise exception 'Promotion audit reason is required' using errcode='22023';
  end if;
  select * into promotion from snoozer.seasonal_promotions
    where id=p_promotion_id and status='active' for update;
  if not found then raise exception 'Active promotion not found' using errcode='22023'; end if;
  update snoozer.seasonal_promotions set approved_by=actor,approved_at=now(),updated_by=actor,updated_at=now()
    where id=p_promotion_id;
  insert into snoozer.admin_audit_events(actor_id,target_id,action,reason,details)
  values(actor,p_promotion_id,'seasonal.promotion_activated',btrim(p_reason),
    jsonb_build_object('stripe_coupon_id',promotion.stripe_coupon_id,
      'stripe_product_id',promotion.stripe_product_id,
      'original_price_pence',promotion.original_price_pence,
      'discount_pence',promotion.computed_discount_pence));
  return true;
end
$function$;

revoke all on function public.owner_create_seasonal_promotion(uuid,text,text,text,numeric,integer,timestamptz,timestamptz,integer,integer,text),
  public.owner_get_seasonal_promotions(),
  public.owner_get_seasonal_promotion_activation_data(uuid),
  public.owner_audit_seasonal_promotion_activation(uuid,text),
  public.owner_activate_seasonal_shop_promotion(uuid,text,text,integer,integer,text),
  public.activate_seasonal_shop_promotion(uuid,text,text,integer,integer),
  public.reserve_seasonal_shop_promotion(uuid,uuid,text,integer,text),
  public.bind_achievement_shop_discount_session(uuid,uuid,text,uuid,integer,integer,integer),
  public.get_achievement_shop_checkout_attempt(uuid,uuid),
  public.get_achievement_shop_checkout_discount_data(uuid,uuid),
  public.get_seasonal_promotion_coupon(uuid)
  from public,anon,authenticated,service_role;


create or replace function public.owner_activate_seasonal_shop_promotion(
  p_promotion_id uuid,p_coupon_id text,p_product_id text,
  p_original_price integer,p_discount_amount integer,p_reason text
)
returns boolean
language plpgsql
security definer
set search_path = ''
as $function$
declare
  actor uuid := snoozer.admin_actor(true);
  promotion snoozer.seasonal_promotions;
  price_row snoozer.achievement_shop_prices;
  expected_discount integer;
begin
  if p_promotion_id is null or p_coupon_id is null
    or p_coupon_id !~ '^coupon_[A-Za-z0-9]{1,128}(uuid,text,text,text,numeric,integer,timestamptz,timestamptz,integer,integer,text),
  public.owner_get_seasonal_promotions(),
  public.owner_get_seasonal_promotion_activation_data(uuid),
  public.owner_audit_seasonal_promotion_activation(uuid,text),
  public.owner_activate_seasonal_shop_promotion(uuid,text,text,integer,integer,text)
  to authenticated;

grant execute on function public.activate_seasonal_shop_promotion(uuid,text,text,integer,integer),
  public.reserve_seasonal_shop_promotion(uuid,uuid,text,integer,text),
  public.bind_achievement_shop_discount_session(uuid,uuid,text,uuid,integer,integer,integer),
  public.get_achievement_shop_checkout_attempt(uuid,uuid),
  public.get_achievement_shop_checkout_discount_data(uuid,uuid),
  public.get_seasonal_promotion_coupon(uuid)
  to service_role;

comment on table snoozer.seasonal_promotion_reservations is
  'Short-lived, idempotent reservations for one-time seasonal cosmetic discounts, limited by promotion and customer.';
comment on column snoozer.achievement_shop_purchases.original_amount is
  'Original approved one-time Stripe Price amount before any seasonal cosmetic discount.';
comment on column snoozer.achievement_shop_purchases.discount_amount is
  'Exact Stripe coupon discount in GBP pence, reconciled against Checkout Session totals.';
commit;

    or p_product_id is null or p_product_id !~ '^prod_[A-Za-z0-9]{1,128}(uuid,text,text,text,numeric,integer,timestamptz,timestamptz,integer,integer,text),
  public.owner_get_seasonal_promotions(),
  public.owner_get_seasonal_promotion_activation_data(uuid),
  public.owner_audit_seasonal_promotion_activation(uuid,text)
  to authenticated;

grant execute on function public.activate_seasonal_shop_promotion(uuid,text,text,integer,integer),
  public.reserve_seasonal_shop_promotion(uuid,uuid,text,integer,text),
  public.bind_achievement_shop_discount_session(uuid,uuid,text,uuid,integer,integer,integer),
  public.get_achievement_shop_checkout_attempt(uuid,uuid),
  public.get_achievement_shop_checkout_discount_data(uuid,uuid),
  public.get_seasonal_promotion_coupon(uuid)
  to service_role;

comment on table snoozer.seasonal_promotion_reservations is
  'Short-lived, idempotent reservations for one-time seasonal cosmetic discounts, limited by promotion and customer.';
comment on column snoozer.achievement_shop_purchases.original_amount is
  'Original approved one-time Stripe Price amount before any seasonal cosmetic discount.';
comment on column snoozer.achievement_shop_purchases.discount_amount is
  'Exact Stripe coupon discount in GBP pence, reconciled against Checkout Session totals.';
commit;

    or p_original_price is null or p_discount_amount is null
    or p_reason is null or char_length(btrim(p_reason)) not between 8 and 500 then
    raise exception 'Invalid seasonal promotion activation' using errcode='22023';
  end if;

  select * into promotion from snoozer.seasonal_promotions
    where id=p_promotion_id and status='review_required'
      and stripe_coupon_id is null and eligible_plan_keys='{}'::text[]
      and cardinality(eligible_cosmetic_slugs)=1
    for update;
  if not found or promotion.starts_at>now() or promotion.ends_at<=now() then
    raise exception 'Promotion is not currently eligible for activation' using errcode='22023';
  end if;

  select * into price_row from snoozer.achievement_shop_prices sp
    where sp.achievement_slug=promotion.eligible_cosmetic_slugs[1]
      and sp.retired_at is null and sp.currency='gbp';
  if not found or price_row.product_id<>p_product_id or price_row.unit_amount<>p_original_price then
    raise exception 'The approved cosmetic Price changed during activation' using errcode='22023';
  end if;

  if promotion.discount_percent is not null then
    expected_discount := round(p_original_price*promotion.discount_percent/100)::integer;
  else
    expected_discount := promotion.discount_amount_pence;
  end if;
  if expected_discount is distinct from p_discount_amount
    or expected_discount<1 or expected_discount>p_original_price-50 then
    raise exception 'Coupon amount does not match the configured promotion' using errcode='22023';
  end if;

  update snoozer.seasonal_promotions
  set stripe_coupon_id=p_coupon_id,stripe_product_id=p_product_id,
      original_price_pence=p_original_price,computed_discount_pence=p_discount_amount,
      status='active',approved_by=actor,approved_at=now(),
      updated_by=actor,updated_at=now()
  where id=p_promotion_id;

  insert into snoozer.admin_audit_events(actor_id,target_id,action,reason,details)
  values(actor,p_promotion_id,'seasonal.promotion_activated',btrim(p_reason),
    jsonb_build_object('stripe_coupon_id',p_coupon_id,'stripe_product_id',p_product_id,
      'original_price_pence',p_original_price,'discount_pence',p_discount_amount));
  return true;
end
$function$;

grant execute on function public.owner_create_seasonal_promotion(uuid,text,text,text,numeric,integer,timestamptz,timestamptz,integer,integer,text),
  public.owner_get_seasonal_promotions(),
  public.owner_get_seasonal_promotion_activation_data(uuid),
  public.owner_audit_seasonal_promotion_activation(uuid,text)
  to authenticated;

grant execute on function public.activate_seasonal_shop_promotion(uuid,text,text,integer,integer),
  public.reserve_seasonal_shop_promotion(uuid,uuid,text,integer,text),
  public.bind_achievement_shop_discount_session(uuid,uuid,text,uuid,integer,integer,integer),
  public.get_achievement_shop_checkout_attempt(uuid,uuid),
  public.get_achievement_shop_checkout_discount_data(uuid,uuid),
  public.get_seasonal_promotion_coupon(uuid)
  to service_role;

comment on table snoozer.seasonal_promotion_reservations is
  'Short-lived, idempotent reservations for one-time seasonal cosmetic discounts, limited by promotion and customer.';
comment on column snoozer.achievement_shop_purchases.original_amount is
  'Original approved one-time Stripe Price amount before any seasonal cosmetic discount.';
comment on column snoozer.achievement_shop_purchases.discount_amount is
  'Exact Stripe coupon discount in GBP pence, reconciled against Checkout Session totals.';
commit;
