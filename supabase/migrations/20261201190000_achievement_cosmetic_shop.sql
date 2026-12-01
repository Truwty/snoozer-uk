begin;

-- Phase 7: a separate one-time purchase path for cosmetic achievements only.
-- Prices and policy are Owner-managed; every checkout remains disabled by default.
-- Trust, Owner, verification, contribution and earned milestones are not shop items.

create table snoozer.achievement_shop_policy (
  singleton boolean primary key default true check (singleton),
  checkout_enabled boolean not null default false,
  tax_reviewed boolean not null default false,
  legal_reviewed boolean not null default false,
  automatic_tax_enabled boolean not null default false,
  reviewed_at timestamptz
);
insert into snoozer.achievement_shop_policy(singleton) values (true);

create table snoozer.achievement_shop_prices (
  price_id text primary key check (price_id ~ '^price_[A-Za-z0-9]{1,128}$'),
  product_id text not null check (product_id ~ '^prod_[A-Za-z0-9]{1,128}$'),
  achievement_slug text not null references snoozer.achievement_catalog(slug),
  currency text not null check (currency = 'gbp'),
  unit_amount integer not null check (unit_amount between 50 and 1000000),
  tax_behavior text not null check (tax_behavior in ('inclusive','exclusive')),
  created_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now(),
  retired_at timestamptz
);
create unique index achievement_shop_one_current_price
  on snoozer.achievement_shop_prices(achievement_slug)
  where retired_at is null;
create index achievement_shop_prices_product
  on snoozer.achievement_shop_prices(product_id);

create table snoozer.achievement_shop_purchases (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references auth.users(id) on delete cascade,
  achievement_slug text not null references snoozer.achievement_catalog(slug),
  price_id text not null references snoozer.achievement_shop_prices(price_id),
  session_id text unique check (session_id is null or session_id ~ '^cs_live_[A-Za-z0-9]{1,128}$'),
  payment_intent_id text unique check (payment_intent_id is null or payment_intent_id ~ '^pi_[A-Za-z0-9]{1,128}$'),
  amount integer not null check (amount between 50 and 1000000),
  currency text not null check (currency = 'gbp'),
  status text not null default 'reserved'
    check (status in ('reserved','pending','active','expired','refunded','disputed','fraud')),
  created_at timestamptz not null default date_trunc('second',now()),
  expires_at timestamptz not null default date_trunc('second',now()) + interval '60 minutes',
  verified_at timestamptz,
  last_checked_at timestamptz,
  check (expires_at > created_at),
  check ((status in ('active','refunded','disputed','fraud')) = (verified_at is not null))
);
create unique index achievement_shop_one_open_or_owned_per_item
  on snoozer.achievement_shop_purchases(owner_id,achievement_slug)
  where status in ('reserved','pending','active');
create index achievement_shop_purchase_owner_history
  on snoozer.achievement_shop_purchases(owner_id,created_at desc);

create table snoozer.achievement_shop_payment_holds (
  payment_intent_id text primary key check (payment_intent_id ~ '^pi_[A-Za-z0-9]{1,128}$'),
  reason text not null check (reason in ('refund','dispute','fraud')),
  event_id text not null check (event_id ~ '^evt_[A-Za-z0-9]{1,128}$'),
  created_at timestamptz not null default now()
);

alter table snoozer.achievement_shop_policy enable row level security;
alter table snoozer.achievement_shop_prices enable row level security;
alter table snoozer.achievement_shop_purchases enable row level security;
alter table snoozer.achievement_shop_payment_holds enable row level security;
revoke all on snoozer.achievement_shop_policy,snoozer.achievement_shop_prices,
  snoozer.achievement_shop_purchases,snoozer.achievement_shop_payment_holds
  from public,anon,authenticated,service_role;

create function public.get_my_achievement_shop_catalogue()
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $function$
declare actor uuid := snoozer.verified_user();
declare policy_ready boolean := false;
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

create function public.list_achievement_shop_offers()
returns table(
  achievement_slug text,
  product_id text,
  price_id text,
  currency text,
  unit_amount integer,
  tax_behavior text,
  automatic_tax_enabled boolean
)
language sql
stable
security definer
set search_path = ''
as $function$
  select c.slug,p.product_id,p.price_id,p.currency,p.unit_amount,p.tax_behavior,k.automatic_tax_enabled
  from snoozer.achievement_shop_policy k
  join snoozer.achievement_shop_prices p on p.retired_at is null
  join snoozer.achievement_catalog c on c.slug=p.achievement_slug
  where k.singleton and k.checkout_enabled and k.tax_reviewed and k.legal_reviewed
    and c.enabled and c.is_shop_item and c.shop_enabled and c.award_mode='cosmetic'
  order by c.sort_order,c.name
$function$;

create function public.prepare_achievement_shop_checkout(p_owner uuid,p_slug text)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $function$
declare offer snoozer.achievement_shop_prices;
declare attempt snoozer.achievement_shop_purchases;
begin
  perform 1 from auth.users u
    where u.id=p_owner and u.email_confirmed_at is not null
    for update;
  if not found then raise exception 'Verified account required' using errcode='42501'; end if;

  if not exists(
    select 1 from snoozer.achievement_shop_policy p
    where p.singleton and p.checkout_enabled and p.tax_reviewed and p.legal_reviewed
  ) then return null; end if;

  if exists(
    select 1 from snoozer.achievement_awards a
    where a.owner_id=p_owner and a.profile_id is null
      and a.achievement_slug=p_slug and a.revoked_at is null
  ) then return null; end if;

  select p.* into offer
  from snoozer.achievement_shop_prices p
  join snoozer.achievement_catalog c on c.slug=p.achievement_slug
  where p.achievement_slug=p_slug and p.retired_at is null
    and c.enabled and c.is_shop_item and c.shop_enabled and c.award_mode='cosmetic';
  if not found then return null; end if;

  select * into attempt from snoozer.achievement_shop_purchases
  where owner_id=p_owner and achievement_slug=p_slug
    and status in ('reserved','pending')
  order by created_at desc limit 1
  for update;

  if found and (attempt.price_id<>offer.price_id or attempt.expires_at<=now()) then
    update snoozer.achievement_shop_purchases set status='expired'
      where id=attempt.id and status in ('reserved','pending');
    attempt:=null;
  end if;

  if attempt.id is null then
    insert into snoozer.achievement_shop_purchases(
      owner_id,achievement_slug,price_id,amount,currency
    ) values (p_owner,p_slug,offer.price_id,offer.unit_amount,offer.currency)
    returning * into attempt;
  end if;

  return jsonb_build_object(
    'id',attempt.id,'slug',attempt.achievement_slug,'priceId',attempt.price_id,
    'productId',offer.product_id,'amount',attempt.amount,'currency',attempt.currency,
    'taxBehavior',offer.tax_behavior,'automaticTaxEnabled',(
      select p.automatic_tax_enabled from snoozer.achievement_shop_policy p where p.singleton
    ),
    'sessionId',attempt.session_id,
    'expires',extract(epoch from attempt.expires_at)::bigint
  );
end
$function$;

create function public.bind_achievement_shop_session(p_owner uuid,p_attempt uuid,p_session text)
returns boolean
language plpgsql
security definer
set search_path = ''
as $function$
begin
  if auth.jwt()->>'role' is distinct from 'service_role'
    or p_session !~ '^cs_live_[A-Za-z0-9]{1,128}$' then
    raise exception 'Service role required' using errcode='42501';
  end if;
  update snoozer.achievement_shop_purchases a
    set session_id=coalesce(a.session_id,p_session),status='pending'
    where a.id=p_attempt and a.owner_id=p_owner
      and a.status in ('reserved','pending')
      and (a.session_id is null or a.session_id=p_session)
      and a.expires_at>now();
  return found;
end
$function$;

create function public.complete_achievement_shop_purchase(
  p_owner uuid,p_attempt uuid,p_session text,p_payment_intent text,
  p_slug text,p_price text,p_currency text,p_amount integer,p_paid boolean
)
returns boolean
language plpgsql
security definer
set search_path = ''
as $function$
declare attempt snoozer.achievement_shop_purchases;
declare existing snoozer.achievement_awards;
begin
  if auth.jwt()->>'role' is distinct from 'service_role'
    or p_payment_intent is null or p_currency is distinct from 'gbp'
    or p_amount is null or p_paid is not true
    or p_payment_intent !~ '^pi_[A-Za-z0-9]{1,128}
    raise exception 'Verified service payment required' using errcode='42501';
  end if;

  select * into attempt from snoozer.achievement_shop_purchases
  where id=p_attempt and owner_id=p_owner and achievement_slug=p_slug
    and price_id=p_price and session_id=p_session
  for update;
  if not found then return false; end if;
  if attempt.status='active' and attempt.payment_intent_id=p_payment_intent then return true; end if;
  if attempt.status<>'pending' or attempt.amount<>p_amount or attempt.currency<>p_currency then return false; end if;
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
    owner_id,profile_id,achievement_slug,award_source,award_reason,is_public
  ) values (
    p_owner,null,p_slug,'shop','Purchased cosmetic collectible',true
  )
  on conflict(owner_id,achievement_slug) where profile_id is null
  do update set award_source='shop',award_reason=excluded.award_reason,
    awarded_at=now(),revoked_at=null,revoked_by=null,revocation_reason=null
  where snoozer.achievement_awards.revoked_at is not null;

  return true;
end
$function$;

create function public.expire_achievement_shop_checkout(p_owner uuid,p_attempt uuid,p_session text)
returns boolean
language plpgsql
security definer
set search_path = ''
as $function$
begin
  if auth.jwt()->>'role' is distinct from 'service_role' then
    raise exception 'Service role required' using errcode='42501';
  end if;
  update snoozer.achievement_shop_purchases a set status='expired'
  where a.id=p_attempt and a.owner_id=p_owner and a.session_id=p_session
    and a.status='pending' and a.payment_intent_id is null;
  return found;
end
$function$;

create function public.hold_achievement_shop_payment(
  p_event text,p_payment_intent text,p_reason text
)
returns boolean
language plpgsql
security definer
set search_path = ''
as $function$
declare purchase snoozer.achievement_shop_purchases;
begin
  if auth.jwt()->>'role' is distinct from 'service_role'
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
  where payment_intent_id=p_payment_intent and status in ('active','refunded','disputed','fraud')
  for update;
  if not found then return false; end if;

  insert into snoozer.achievement_shop_payment_holds(payment_intent_id,reason,event_id)
  values(p_payment_intent,p_reason,p_event)
  on conflict(payment_intent_id) do nothing;

  update snoozer.achievement_shop_purchases
  set status=case p_reason when 'refund' then 'refunded' when 'dispute' then 'disputed' else 'fraud' end,
      last_checked_at=now()
  where id=purchase.id;

  update snoozer.achievement_awards
  set revoked_at=coalesce(revoked_at,now()),
      revocation_reason='Cosmetic purchase is on hold after a Stripe refund, dispute or fraud alert.'
  where owner_id=purchase.owner_id and profile_id is null
    and achievement_slug=purchase.achievement_slug and award_source='shop'
    and revoked_at is null;

  return true;
end
$function$;


create function public.get_achievement_shop_checkout_attempt(p_owner uuid,p_attempt uuid)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $function$
begin
  if auth.jwt()->>'role' is distinct from 'service_role' then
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
    where a.id=p_attempt and a.owner_id=p_owner and a.status in ('pending','active')
  );
end
$function$;

create function public.owner_get_achievement_shop_admin_data()
returns jsonb
language plpgsql
security definer
set search_path = ''
as $function$
declare actor uuid := snoozer.admin_actor(true);
begin
  return jsonb_build_object(
    'policy',(select to_jsonb(p) from snoozer.achievement_shop_policy p where p.singleton),
    'items',coalesce((
      select jsonb_agg(jsonb_build_object(
        'slug',c.slug,'name',c.name,'description',c.description,'iconKey',c.icon_key,
        'rarity',c.rarity,'enabled',c.shop_enabled,
        'priceId',sp.price_id,'productId',sp.product_id,'currency',sp.currency,
        'amount',sp.unit_amount,'taxBehavior',sp.tax_behavior,'retiredAt',sp.retired_at
      ) order by c.sort_order,c.name)
      from snoozer.achievement_catalog c
      left join snoozer.achievement_shop_prices sp
        on sp.achievement_slug=c.slug and sp.retired_at is null
      where c.enabled and c.is_shop_item and c.award_mode='cosmetic'
    ),'[]'::jsonb)
  );
end
$function$;

create function public.owner_set_achievement_shop_price(
  p_slug text,p_product text,p_price text,p_amount integer,p_tax_behavior text,p_reason text
)
returns boolean
language plpgsql
security definer
set search_path = ''
as $function$
declare actor uuid := snoozer.admin_actor(true);
begin
  if p_slug is null or p_product is null or p_price is null
    or p_amount is null or p_tax_behavior is null or p_reason is null
    or p_product !~ '^prod_[A-Za-z0-9]{1,128}
    raise exception 'Invalid shop price configuration' using errcode='22023';
  end if;
  if not exists(
    select 1 from snoozer.achievement_catalog c
    where c.slug=p_slug and c.enabled and c.is_shop_item and c.award_mode='cosmetic'
  ) then raise exception 'Only cosmetic shop candidates may be priced' using errcode='42501'; end if;

  update snoozer.achievement_shop_prices
    set retired_at=now()
    where achievement_slug=p_slug and retired_at is null;

  insert into snoozer.achievement_shop_prices(
    price_id,product_id,achievement_slug,currency,unit_amount,tax_behavior,created_by
  ) values(p_price,p_product,p_slug,'gbp',p_amount,p_tax_behavior,actor);

  insert into snoozer.admin_audit_events(actor_id,target_id,action,reason,details)
  values(actor,actor,'achievement.shop.price_configured',btrim(p_reason),
    jsonb_build_object('slug',p_slug,'price_id',p_price,'product_id',p_product,
      'currency','gbp','amount',p_amount,'tax_behavior',p_tax_behavior));
  return true;
end
$function$;

create function public.owner_set_achievement_shop_item(p_slug text,p_enabled boolean,p_reason text)
returns boolean
language plpgsql
security definer
set search_path = ''
as $function$
declare actor uuid := snoozer.admin_actor(true);
begin
  if p_slug is null or p_enabled is null
    or char_length(btrim(coalesce(p_reason,''))) not between 8 and 500 then
    raise exception 'Invalid shop item decision' using errcode='22023';
  end if;
  if not exists(
    select 1 from snoozer.achievement_catalog c
    where c.slug=p_slug and c.enabled and c.is_shop_item and c.award_mode='cosmetic'
  ) then raise exception 'Only cosmetic shop candidates can be changed' using errcode='42501'; end if;
  if p_enabled and not exists(
    select 1 from snoozer.achievement_shop_prices p
    where p.achievement_slug=p_slug and p.retired_at is null
  ) then raise exception 'An approved Stripe Price is required before listing this item' using errcode='22023'; end if;

  update snoozer.achievement_catalog set shop_enabled=p_enabled,updated_at=now()
  where slug=p_slug;

  insert into snoozer.admin_audit_events(actor_id,target_id,action,reason,details)
  values(actor,actor,'achievement.shop.item_changed',btrim(p_reason),
    jsonb_build_object('slug',p_slug,'shop_enabled',p_enabled));
  return true;
end
$function$;

create function public.owner_set_achievement_shop_policy(
  p_checkout_enabled boolean,p_tax_reviewed boolean,p_legal_reviewed boolean,
  p_automatic_tax_enabled boolean,p_reason text
)
returns boolean
language plpgsql
security definer
set search_path = ''
as $function$
declare actor uuid := snoozer.admin_actor(true);
begin
  if p_checkout_enabled is null or p_tax_reviewed is null or p_legal_reviewed is null
    or p_automatic_tax_enabled is null
    or char_length(btrim(coalesce(p_reason,''))) not between 8 and 500 then
    raise exception 'Invalid shop policy decision' using errcode='22023';
  end if;
  if p_checkout_enabled and (
    not p_tax_reviewed or not p_legal_reviewed or not exists(
      select 1 from snoozer.achievement_catalog c
      join snoozer.achievement_shop_prices p
        on p.achievement_slug=c.slug and p.retired_at is null
      where c.enabled and c.is_shop_item and c.shop_enabled and c.award_mode='cosmetic'
    )
  ) then raise exception 'Tax/legal review and at least one priced cosmetic are required' using errcode='22023'; end if;

  update snoozer.achievement_shop_policy set
    checkout_enabled=p_checkout_enabled,tax_reviewed=p_tax_reviewed,
    legal_reviewed=p_legal_reviewed,automatic_tax_enabled=p_automatic_tax_enabled,
    reviewed_at=case when p_tax_reviewed and p_legal_reviewed then now() else null end
  where singleton;

  insert into snoozer.admin_audit_events(actor_id,target_id,action,reason,details)
  values(actor,actor,'achievement.shop.policy_changed',btrim(p_reason),
    jsonb_build_object('checkout_enabled',p_checkout_enabled,'tax_reviewed',p_tax_reviewed,
      'legal_reviewed',p_legal_reviewed,'automatic_tax_enabled',p_automatic_tax_enabled));
  return true;
end
$function$;

revoke all on function public.get_my_achievement_shop_catalogue(),
  public.list_achievement_shop_offers(),
  public.prepare_achievement_shop_checkout(uuid,text),
  public.bind_achievement_shop_session(uuid,uuid,text),
  public.complete_achievement_shop_purchase(uuid,uuid,text,text,text,text,text,integer,boolean),
  public.expire_achievement_shop_checkout(uuid,uuid,text),
  public.hold_achievement_shop_payment(text,text,text),
  public.get_achievement_shop_checkout_attempt(uuid,uuid),
  public.owner_get_achievement_shop_admin_data(),
  public.owner_set_achievement_shop_price(text,text,text,integer,text,text),
  public.owner_set_achievement_shop_item(text,boolean,text),
  public.owner_set_achievement_shop_policy(boolean,boolean,boolean,boolean,text)
  from public,anon,authenticated,service_role;

grant execute on function public.get_my_achievement_shop_catalogue() to authenticated;
grant execute on function public.owner_get_achievement_shop_admin_data(),
  public.owner_set_achievement_shop_price(text,text,text,integer,text,text),
  public.owner_set_achievement_shop_item(text,boolean,text),
  public.owner_set_achievement_shop_policy(boolean,boolean,boolean,boolean,text)
  to authenticated;
grant execute on function public.list_achievement_shop_offers(),
  public.prepare_achievement_shop_checkout(uuid,text),
  public.bind_achievement_shop_session(uuid,uuid,text),
  public.complete_achievement_shop_purchase(uuid,uuid,text,text,text,text,text,integer,boolean),
  public.expire_achievement_shop_checkout(uuid,uuid,text),
  public.hold_achievement_shop_payment(text,text,text),
  public.get_achievement_shop_checkout_attempt(uuid,uuid)
  to service_role;

comment on table snoozer.achievement_shop_prices is
  'Owner-approved one-time Stripe Price mappings for cosmetic-only achievement shop items. Prices are read back and verified against Stripe before Checkout.';
comment on table snoozer.achievement_shop_purchases is
  'Verified one-time cosmetic badge purchases. An award is granted only after a paid live Stripe Checkout is read back and reconciled.';
comment on table snoozer.achievement_shop_policy is
  'Cosmetic badge shop release gates. Checkout is disabled until Owner tax and legal review and Stripe offer configuration are complete.';

commit;

    or p_price !~ '^price_[A-Za-z0-9]{1,128}
    raise exception 'Invalid shop price configuration' using errcode='22023';
  end if;
  if not exists(
    select 1 from snoozer.achievement_catalog c
    where c.slug=p_slug and c.enabled and c.is_shop_item and c.award_mode='cosmetic'
  ) then raise exception 'Only cosmetic shop candidates may be priced' using errcode='42501'; end if;

  update snoozer.achievement_shop_prices
    set retired_at=now()
    where achievement_slug=p_slug and retired_at is null;

  insert into snoozer.achievement_shop_prices(
    price_id,product_id,achievement_slug,currency,unit_amount,tax_behavior,created_by
  ) values(p_price,p_product,p_slug,'gbp',p_amount,p_tax_behavior,actor);

  insert into snoozer.admin_audit_events(actor_id,target_id,action,reason,details)
  values(actor,actor,'achievement.shop.price_configured',btrim(p_reason),
    jsonb_build_object('slug',p_slug,'price_id',p_price,'product_id',p_product,
      'currency','gbp','amount',p_amount,'tax_behavior',p_tax_behavior));
  return true;
end
$function$;

create function public.owner_set_achievement_shop_item(p_slug text,p_enabled boolean,p_reason text)
returns boolean
language plpgsql
security definer
set search_path = ''
as $function$
declare actor uuid := snoozer.admin_actor(true);
begin
  if p_slug is null or p_enabled is null
    or char_length(btrim(coalesce(p_reason,''))) not between 8 and 500 then
    raise exception 'Invalid shop item decision' using errcode='22023';
  end if;
  if not exists(
    select 1 from snoozer.achievement_catalog c
    where c.slug=p_slug and c.enabled and c.is_shop_item and c.award_mode='cosmetic'
  ) then raise exception 'Only cosmetic shop candidates can be changed' using errcode='42501'; end if;
  if p_enabled and not exists(
    select 1 from snoozer.achievement_shop_prices p
    where p.achievement_slug=p_slug and p.retired_at is null
  ) then raise exception 'An approved Stripe Price is required before listing this item' using errcode='22023'; end if;

  update snoozer.achievement_catalog set shop_enabled=p_enabled,updated_at=now()
  where slug=p_slug;

  insert into snoozer.admin_audit_events(actor_id,target_id,action,reason,details)
  values(actor,actor,'achievement.shop.item_changed',btrim(p_reason),
    jsonb_build_object('slug',p_slug,'shop_enabled',p_enabled));
  return true;
end
$function$;

create function public.owner_set_achievement_shop_policy(
  p_checkout_enabled boolean,p_tax_reviewed boolean,p_legal_reviewed boolean,
  p_automatic_tax_enabled boolean,p_reason text
)
returns boolean
language plpgsql
security definer
set search_path = ''
as $function$
declare actor uuid := snoozer.admin_actor(true);
begin
  if p_checkout_enabled is null or p_tax_reviewed is null or p_legal_reviewed is null
    or p_automatic_tax_enabled is null
    or char_length(btrim(coalesce(p_reason,''))) not between 8 and 500 then
    raise exception 'Invalid shop policy decision' using errcode='22023';
  end if;
  if p_checkout_enabled and (
    not p_tax_reviewed or not p_legal_reviewed or not exists(
      select 1 from snoozer.achievement_catalog c
      join snoozer.achievement_shop_prices p
        on p.achievement_slug=c.slug and p.retired_at is null
      where c.enabled and c.is_shop_item and c.shop_enabled and c.award_mode='cosmetic'
    )
  ) then raise exception 'Tax/legal review and at least one priced cosmetic are required' using errcode='22023'; end if;

  update snoozer.achievement_shop_policy set
    checkout_enabled=p_checkout_enabled,tax_reviewed=p_tax_reviewed,
    legal_reviewed=p_legal_reviewed,automatic_tax_enabled=p_automatic_tax_enabled,
    reviewed_at=case when p_tax_reviewed and p_legal_reviewed then now() else null end
  where singleton;

  insert into snoozer.admin_audit_events(actor_id,target_id,action,reason,details)
  values(actor,actor,'achievement.shop.policy_changed',btrim(p_reason),
    jsonb_build_object('checkout_enabled',p_checkout_enabled,'tax_reviewed',p_tax_reviewed,
      'legal_reviewed',p_legal_reviewed,'automatic_tax_enabled',p_automatic_tax_enabled));
  return true;
end
$function$;

revoke all on function public.get_my_achievement_shop_catalogue(),
  public.list_achievement_shop_offers(),
  public.prepare_achievement_shop_checkout(uuid,text),
  public.bind_achievement_shop_session(uuid,uuid,text),
  public.complete_achievement_shop_purchase(uuid,uuid,text,text,text,text,text,integer,boolean),
  public.expire_achievement_shop_checkout(uuid,uuid,text),
  public.hold_achievement_shop_payment(text,text,text),
  public.get_achievement_shop_checkout_attempt(uuid,uuid),
  public.owner_get_achievement_shop_admin_data(),
  public.owner_set_achievement_shop_price(text,text,text,integer,text,text),
  public.owner_set_achievement_shop_item(text,boolean,text),
  public.owner_set_achievement_shop_policy(boolean,boolean,boolean,boolean,text)
  from public,anon,authenticated,service_role;

grant execute on function public.get_my_achievement_shop_catalogue() to authenticated;
grant execute on function public.owner_get_achievement_shop_admin_data(),
  public.owner_set_achievement_shop_price(text,text,text,integer,text,text),
  public.owner_set_achievement_shop_item(text,boolean,text),
  public.owner_set_achievement_shop_policy(boolean,boolean,boolean,boolean,text)
  to authenticated;
grant execute on function public.list_achievement_shop_offers(),
  public.prepare_achievement_shop_checkout(uuid,text),
  public.bind_achievement_shop_session(uuid,uuid,text),
  public.complete_achievement_shop_purchase(uuid,uuid,text,text,text,text,text,integer,boolean),
  public.expire_achievement_shop_checkout(uuid,uuid,text),
  public.hold_achievement_shop_payment(text,text,text),
  public.get_achievement_shop_checkout_attempt(uuid,uuid)
  to service_role;

comment on table snoozer.achievement_shop_prices is
  'Owner-approved one-time Stripe Price mappings for cosmetic-only achievement shop items. Prices are read back and verified against Stripe before Checkout.';
comment on table snoozer.achievement_shop_purchases is
  'Verified one-time cosmetic badge purchases. An award is granted only after a paid live Stripe Checkout is read back and reconciled.';
comment on table snoozer.achievement_shop_policy is
  'Cosmetic badge shop release gates. Checkout is disabled until Owner tax and legal review and Stripe offer configuration are complete.';

commit;

    or p_amount not between 50 and 1000000
    or p_tax_behavior not in ('inclusive','exclusive')
    or char_length(btrim(p_reason)) not between 8 and 500 then
    raise exception 'Invalid shop price configuration' using errcode='22023';
  end if;
  if not exists(
    select 1 from snoozer.achievement_catalog c
    where c.slug=p_slug and c.enabled and c.is_shop_item and c.award_mode='cosmetic'
  ) then raise exception 'Only cosmetic shop candidates may be priced' using errcode='42501'; end if;

  update snoozer.achievement_shop_prices
    set retired_at=now()
    where achievement_slug=p_slug and retired_at is null;

  insert into snoozer.achievement_shop_prices(
    price_id,product_id,achievement_slug,currency,unit_amount,tax_behavior,created_by
  ) values(p_price,p_product,p_slug,'gbp',p_amount,p_tax_behavior,actor);

  insert into snoozer.admin_audit_events(actor_id,target_id,action,reason,details)
  values(actor,actor,'achievement.shop.price_configured',btrim(p_reason),
    jsonb_build_object('slug',p_slug,'price_id',p_price,'product_id',p_product,
      'currency','gbp','amount',p_amount,'tax_behavior',p_tax_behavior));
  return true;
end
$function$;

create function public.owner_set_achievement_shop_item(p_slug text,p_enabled boolean,p_reason text)
returns boolean
language plpgsql
security definer
set search_path = ''
as $function$
declare actor uuid := snoozer.admin_actor(true);
begin
  if p_slug is null or p_enabled is null
    or char_length(btrim(coalesce(p_reason,''))) not between 8 and 500 then
    raise exception 'Invalid shop item decision' using errcode='22023';
  end if;
  if not exists(
    select 1 from snoozer.achievement_catalog c
    where c.slug=p_slug and c.enabled and c.is_shop_item and c.award_mode='cosmetic'
  ) then raise exception 'Only cosmetic shop candidates can be changed' using errcode='42501'; end if;
  if p_enabled and not exists(
    select 1 from snoozer.achievement_shop_prices p
    where p.achievement_slug=p_slug and p.retired_at is null
  ) then raise exception 'An approved Stripe Price is required before listing this item' using errcode='22023'; end if;

  update snoozer.achievement_catalog set shop_enabled=p_enabled,updated_at=now()
  where slug=p_slug;

  insert into snoozer.admin_audit_events(actor_id,target_id,action,reason,details)
  values(actor,actor,'achievement.shop.item_changed',btrim(p_reason),
    jsonb_build_object('slug',p_slug,'shop_enabled',p_enabled));
  return true;
end
$function$;

create function public.owner_set_achievement_shop_policy(
  p_checkout_enabled boolean,p_tax_reviewed boolean,p_legal_reviewed boolean,
  p_automatic_tax_enabled boolean,p_reason text
)
returns boolean
language plpgsql
security definer
set search_path = ''
as $function$
declare actor uuid := snoozer.admin_actor(true);
begin
  if p_checkout_enabled is null or p_tax_reviewed is null or p_legal_reviewed is null
    or p_automatic_tax_enabled is null
    or char_length(btrim(coalesce(p_reason,''))) not between 8 and 500 then
    raise exception 'Invalid shop policy decision' using errcode='22023';
  end if;
  if p_checkout_enabled and (
    not p_tax_reviewed or not p_legal_reviewed or not exists(
      select 1 from snoozer.achievement_catalog c
      join snoozer.achievement_shop_prices p
        on p.achievement_slug=c.slug and p.retired_at is null
      where c.enabled and c.is_shop_item and c.shop_enabled and c.award_mode='cosmetic'
    )
  ) then raise exception 'Tax/legal review and at least one priced cosmetic are required' using errcode='22023'; end if;

  update snoozer.achievement_shop_policy set
    checkout_enabled=p_checkout_enabled,tax_reviewed=p_tax_reviewed,
    legal_reviewed=p_legal_reviewed,automatic_tax_enabled=p_automatic_tax_enabled,
    reviewed_at=case when p_tax_reviewed and p_legal_reviewed then now() else null end
  where singleton;

  insert into snoozer.admin_audit_events(actor_id,target_id,action,reason,details)
  values(actor,actor,'achievement.shop.policy_changed',btrim(p_reason),
    jsonb_build_object('checkout_enabled',p_checkout_enabled,'tax_reviewed',p_tax_reviewed,
      'legal_reviewed',p_legal_reviewed,'automatic_tax_enabled',p_automatic_tax_enabled));
  return true;
end
$function$;

revoke all on function public.get_my_achievement_shop_catalogue(),
  public.list_achievement_shop_offers(),
  public.prepare_achievement_shop_checkout(uuid,text),
  public.bind_achievement_shop_session(uuid,uuid,text),
  public.complete_achievement_shop_purchase(uuid,uuid,text,text,text,text,text,integer,boolean),
  public.expire_achievement_shop_checkout(uuid,uuid,text),
  public.hold_achievement_shop_payment(text,text,text),
  public.get_achievement_shop_checkout_attempt(uuid,uuid),
  public.owner_get_achievement_shop_admin_data(),
  public.owner_set_achievement_shop_price(text,text,text,integer,text,text),
  public.owner_set_achievement_shop_item(text,boolean,text),
  public.owner_set_achievement_shop_policy(boolean,boolean,boolean,boolean,text)
  from public,anon,authenticated,service_role;

grant execute on function public.get_my_achievement_shop_catalogue() to authenticated;
grant execute on function public.owner_get_achievement_shop_admin_data(),
  public.owner_set_achievement_shop_price(text,text,text,integer,text,text),
  public.owner_set_achievement_shop_item(text,boolean,text),
  public.owner_set_achievement_shop_policy(boolean,boolean,boolean,boolean,text)
  to authenticated;
grant execute on function public.list_achievement_shop_offers(),
  public.prepare_achievement_shop_checkout(uuid,text),
  public.bind_achievement_shop_session(uuid,uuid,text),
  public.complete_achievement_shop_purchase(uuid,uuid,text,text,text,text,text,integer,boolean),
  public.expire_achievement_shop_checkout(uuid,uuid,text),
  public.hold_achievement_shop_payment(text,text,text),
  public.get_achievement_shop_checkout_attempt(uuid,uuid)
  to service_role;

comment on table snoozer.achievement_shop_prices is
  'Owner-approved one-time Stripe Price mappings for cosmetic-only achievement shop items. Prices are read back and verified against Stripe before Checkout.';
comment on table snoozer.achievement_shop_purchases is
  'Verified one-time cosmetic badge purchases. An award is granted only after a paid live Stripe Checkout is read back and reconciled.';
comment on table snoozer.achievement_shop_policy is
  'Cosmetic badge shop release gates. Checkout is disabled until Owner tax and legal review and Stripe offer configuration are complete.';

commit;
 then
    raise exception 'Verified service payment required' using errcode='42501';
  end if;

  select * into attempt from snoozer.achievement_shop_purchases
  where id=p_attempt and owner_id=p_owner and achievement_slug=p_slug
    and price_id=p_price and session_id=p_session
  for update;
  if not found then return false; end if;
  if attempt.status='active' and attempt.payment_intent_id=p_payment_intent then return true; end if;
  if attempt.status<>'pending' or attempt.amount<>p_amount or attempt.currency<>p_currency then return false; end if;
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
    owner_id,profile_id,achievement_slug,award_source,award_reason,is_public
  ) values (
    p_owner,null,p_slug,'shop','Purchased cosmetic collectible',true
  )
  on conflict(owner_id,achievement_slug) where profile_id is null
  do update set award_source='shop',award_reason=excluded.award_reason,
    awarded_at=now(),revoked_at=null,revoked_by=null,revocation_reason=null
  where snoozer.achievement_awards.revoked_at is not null;

  return true;
end
$function$;

create function public.expire_achievement_shop_checkout(p_owner uuid,p_attempt uuid,p_session text)
returns boolean
language plpgsql
security definer
set search_path = ''
as $function$
begin
  if auth.jwt()->>'role' is distinct from 'service_role' then
    raise exception 'Service role required' using errcode='42501';
  end if;
  update snoozer.achievement_shop_purchases a set status='expired'
  where a.id=p_attempt and a.owner_id=p_owner and a.session_id=p_session
    and a.status='pending' and a.payment_intent_id is null;
  return found;
end
$function$;

create function public.hold_achievement_shop_payment(
  p_event text,p_payment_intent text,p_reason text
)
returns boolean
language plpgsql
security definer
set search_path = ''
as $function$
declare purchase snoozer.achievement_shop_purchases;
begin
  if auth.jwt()->>'role' is distinct from 'service_role'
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
  where payment_intent_id=p_payment_intent and status in ('active','refunded','disputed','fraud')
  for update;
  if not found then return false; end if;

  insert into snoozer.achievement_shop_payment_holds(payment_intent_id,reason,event_id)
  values(p_payment_intent,p_reason,p_event)
  on conflict(payment_intent_id) do nothing;

  update snoozer.achievement_shop_purchases
  set status=case p_reason when 'refund' then 'refunded' when 'dispute' then 'disputed' else 'fraud' end,
      last_checked_at=now()
  where id=purchase.id;

  update snoozer.achievement_awards
  set revoked_at=coalesce(revoked_at,now()),
      revocation_reason='Cosmetic purchase is on hold after a Stripe refund, dispute or fraud alert.'
  where owner_id=purchase.owner_id and profile_id is null
    and achievement_slug=purchase.achievement_slug and award_source='shop'
    and revoked_at is null;

  return true;
end
$function$;


create function public.get_achievement_shop_checkout_attempt(p_owner uuid,p_attempt uuid)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $function$
begin
  if auth.jwt()->>'role' is distinct from 'service_role' then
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
    where a.id=p_attempt and a.owner_id=p_owner and a.status in ('pending','active')
  );
end
$function$;

create function public.owner_get_achievement_shop_admin_data()
returns jsonb
language plpgsql
security definer
set search_path = ''
as $function$
declare actor uuid := snoozer.admin_actor(true);
begin
  return jsonb_build_object(
    'policy',(select to_jsonb(p) from snoozer.achievement_shop_policy p where p.singleton),
    'items',coalesce((
      select jsonb_agg(jsonb_build_object(
        'slug',c.slug,'name',c.name,'description',c.description,'iconKey',c.icon_key,
        'rarity',c.rarity,'enabled',c.shop_enabled,
        'priceId',sp.price_id,'productId',sp.product_id,'currency',sp.currency,
        'amount',sp.unit_amount,'taxBehavior',sp.tax_behavior,'retiredAt',sp.retired_at
      ) order by c.sort_order,c.name)
      from snoozer.achievement_catalog c
      left join snoozer.achievement_shop_prices sp
        on sp.achievement_slug=c.slug and sp.retired_at is null
      where c.enabled and c.is_shop_item and c.award_mode='cosmetic'
    ),'[]'::jsonb)
  );
end
$function$;

create function public.owner_set_achievement_shop_price(
  p_slug text,p_product text,p_price text,p_amount integer,p_tax_behavior text,p_reason text
)
returns boolean
language plpgsql
security definer
set search_path = ''
as $function$
declare actor uuid := snoozer.admin_actor(true);
begin
  if p_slug is null or p_product is null or p_price is null
    or p_amount is null or p_tax_behavior is null or p_reason is null
    or p_product !~ '^prod_[A-Za-z0-9]{1,128}
    raise exception 'Invalid shop price configuration' using errcode='22023';
  end if;
  if not exists(
    select 1 from snoozer.achievement_catalog c
    where c.slug=p_slug and c.enabled and c.is_shop_item and c.award_mode='cosmetic'
  ) then raise exception 'Only cosmetic shop candidates may be priced' using errcode='42501'; end if;

  update snoozer.achievement_shop_prices
    set retired_at=now()
    where achievement_slug=p_slug and retired_at is null;

  insert into snoozer.achievement_shop_prices(
    price_id,product_id,achievement_slug,currency,unit_amount,tax_behavior,created_by
  ) values(p_price,p_product,p_slug,'gbp',p_amount,p_tax_behavior,actor);

  insert into snoozer.admin_audit_events(actor_id,target_id,action,reason,details)
  values(actor,actor,'achievement.shop.price_configured',btrim(p_reason),
    jsonb_build_object('slug',p_slug,'price_id',p_price,'product_id',p_product,
      'currency','gbp','amount',p_amount,'tax_behavior',p_tax_behavior));
  return true;
end
$function$;

create function public.owner_set_achievement_shop_item(p_slug text,p_enabled boolean,p_reason text)
returns boolean
language plpgsql
security definer
set search_path = ''
as $function$
declare actor uuid := snoozer.admin_actor(true);
begin
  if p_slug is null or p_enabled is null
    or char_length(btrim(coalesce(p_reason,''))) not between 8 and 500 then
    raise exception 'Invalid shop item decision' using errcode='22023';
  end if;
  if not exists(
    select 1 from snoozer.achievement_catalog c
    where c.slug=p_slug and c.enabled and c.is_shop_item and c.award_mode='cosmetic'
  ) then raise exception 'Only cosmetic shop candidates can be changed' using errcode='42501'; end if;
  if p_enabled and not exists(
    select 1 from snoozer.achievement_shop_prices p
    where p.achievement_slug=p_slug and p.retired_at is null
  ) then raise exception 'An approved Stripe Price is required before listing this item' using errcode='22023'; end if;

  update snoozer.achievement_catalog set shop_enabled=p_enabled,updated_at=now()
  where slug=p_slug;

  insert into snoozer.admin_audit_events(actor_id,target_id,action,reason,details)
  values(actor,actor,'achievement.shop.item_changed',btrim(p_reason),
    jsonb_build_object('slug',p_slug,'shop_enabled',p_enabled));
  return true;
end
$function$;

create function public.owner_set_achievement_shop_policy(
  p_checkout_enabled boolean,p_tax_reviewed boolean,p_legal_reviewed boolean,
  p_automatic_tax_enabled boolean,p_reason text
)
returns boolean
language plpgsql
security definer
set search_path = ''
as $function$
declare actor uuid := snoozer.admin_actor(true);
begin
  if p_checkout_enabled is null or p_tax_reviewed is null or p_legal_reviewed is null
    or p_automatic_tax_enabled is null
    or char_length(btrim(coalesce(p_reason,''))) not between 8 and 500 then
    raise exception 'Invalid shop policy decision' using errcode='22023';
  end if;
  if p_checkout_enabled and (
    not p_tax_reviewed or not p_legal_reviewed or not exists(
      select 1 from snoozer.achievement_catalog c
      join snoozer.achievement_shop_prices p
        on p.achievement_slug=c.slug and p.retired_at is null
      where c.enabled and c.is_shop_item and c.shop_enabled and c.award_mode='cosmetic'
    )
  ) then raise exception 'Tax/legal review and at least one priced cosmetic are required' using errcode='22023'; end if;

  update snoozer.achievement_shop_policy set
    checkout_enabled=p_checkout_enabled,tax_reviewed=p_tax_reviewed,
    legal_reviewed=p_legal_reviewed,automatic_tax_enabled=p_automatic_tax_enabled,
    reviewed_at=case when p_tax_reviewed and p_legal_reviewed then now() else null end
  where singleton;

  insert into snoozer.admin_audit_events(actor_id,target_id,action,reason,details)
  values(actor,actor,'achievement.shop.policy_changed',btrim(p_reason),
    jsonb_build_object('checkout_enabled',p_checkout_enabled,'tax_reviewed',p_tax_reviewed,
      'legal_reviewed',p_legal_reviewed,'automatic_tax_enabled',p_automatic_tax_enabled));
  return true;
end
$function$;

revoke all on function public.get_my_achievement_shop_catalogue(),
  public.list_achievement_shop_offers(),
  public.prepare_achievement_shop_checkout(uuid,text),
  public.bind_achievement_shop_session(uuid,uuid,text),
  public.complete_achievement_shop_purchase(uuid,uuid,text,text,text,text,text,integer,boolean),
  public.expire_achievement_shop_checkout(uuid,uuid,text),
  public.hold_achievement_shop_payment(text,text,text),
  public.get_achievement_shop_checkout_attempt(uuid,uuid),
  public.owner_get_achievement_shop_admin_data(),
  public.owner_set_achievement_shop_price(text,text,text,integer,text,text),
  public.owner_set_achievement_shop_item(text,boolean,text),
  public.owner_set_achievement_shop_policy(boolean,boolean,boolean,boolean,text)
  from public,anon,authenticated,service_role;

grant execute on function public.get_my_achievement_shop_catalogue() to authenticated;
grant execute on function public.owner_get_achievement_shop_admin_data(),
  public.owner_set_achievement_shop_price(text,text,text,integer,text,text),
  public.owner_set_achievement_shop_item(text,boolean,text),
  public.owner_set_achievement_shop_policy(boolean,boolean,boolean,boolean,text)
  to authenticated;
grant execute on function public.list_achievement_shop_offers(),
  public.prepare_achievement_shop_checkout(uuid,text),
  public.bind_achievement_shop_session(uuid,uuid,text),
  public.complete_achievement_shop_purchase(uuid,uuid,text,text,text,text,text,integer,boolean),
  public.expire_achievement_shop_checkout(uuid,uuid,text),
  public.hold_achievement_shop_payment(text,text,text),
  public.get_achievement_shop_checkout_attempt(uuid,uuid)
  to service_role;

comment on table snoozer.achievement_shop_prices is
  'Owner-approved one-time Stripe Price mappings for cosmetic-only achievement shop items. Prices are read back and verified against Stripe before Checkout.';
comment on table snoozer.achievement_shop_purchases is
  'Verified one-time cosmetic badge purchases. An award is granted only after a paid live Stripe Checkout is read back and reconciled.';
comment on table snoozer.achievement_shop_policy is
  'Cosmetic badge shop release gates. Checkout is disabled until Owner tax and legal review and Stripe offer configuration are complete.';

commit;

    or p_price !~ '^price_[A-Za-z0-9]{1,128}
    raise exception 'Invalid shop price configuration' using errcode='22023';
  end if;
  if not exists(
    select 1 from snoozer.achievement_catalog c
    where c.slug=p_slug and c.enabled and c.is_shop_item and c.award_mode='cosmetic'
  ) then raise exception 'Only cosmetic shop candidates may be priced' using errcode='42501'; end if;

  update snoozer.achievement_shop_prices
    set retired_at=now()
    where achievement_slug=p_slug and retired_at is null;

  insert into snoozer.achievement_shop_prices(
    price_id,product_id,achievement_slug,currency,unit_amount,tax_behavior,created_by
  ) values(p_price,p_product,p_slug,'gbp',p_amount,p_tax_behavior,actor);

  insert into snoozer.admin_audit_events(actor_id,target_id,action,reason,details)
  values(actor,actor,'achievement.shop.price_configured',btrim(p_reason),
    jsonb_build_object('slug',p_slug,'price_id',p_price,'product_id',p_product,
      'currency','gbp','amount',p_amount,'tax_behavior',p_tax_behavior));
  return true;
end
$function$;

create function public.owner_set_achievement_shop_item(p_slug text,p_enabled boolean,p_reason text)
returns boolean
language plpgsql
security definer
set search_path = ''
as $function$
declare actor uuid := snoozer.admin_actor(true);
begin
  if p_slug is null or p_enabled is null
    or char_length(btrim(coalesce(p_reason,''))) not between 8 and 500 then
    raise exception 'Invalid shop item decision' using errcode='22023';
  end if;
  if not exists(
    select 1 from snoozer.achievement_catalog c
    where c.slug=p_slug and c.enabled and c.is_shop_item and c.award_mode='cosmetic'
  ) then raise exception 'Only cosmetic shop candidates can be changed' using errcode='42501'; end if;
  if p_enabled and not exists(
    select 1 from snoozer.achievement_shop_prices p
    where p.achievement_slug=p_slug and p.retired_at is null
  ) then raise exception 'An approved Stripe Price is required before listing this item' using errcode='22023'; end if;

  update snoozer.achievement_catalog set shop_enabled=p_enabled,updated_at=now()
  where slug=p_slug;

  insert into snoozer.admin_audit_events(actor_id,target_id,action,reason,details)
  values(actor,actor,'achievement.shop.item_changed',btrim(p_reason),
    jsonb_build_object('slug',p_slug,'shop_enabled',p_enabled));
  return true;
end
$function$;

create function public.owner_set_achievement_shop_policy(
  p_checkout_enabled boolean,p_tax_reviewed boolean,p_legal_reviewed boolean,
  p_automatic_tax_enabled boolean,p_reason text
)
returns boolean
language plpgsql
security definer
set search_path = ''
as $function$
declare actor uuid := snoozer.admin_actor(true);
begin
  if p_checkout_enabled is null or p_tax_reviewed is null or p_legal_reviewed is null
    or p_automatic_tax_enabled is null
    or char_length(btrim(coalesce(p_reason,''))) not between 8 and 500 then
    raise exception 'Invalid shop policy decision' using errcode='22023';
  end if;
  if p_checkout_enabled and (
    not p_tax_reviewed or not p_legal_reviewed or not exists(
      select 1 from snoozer.achievement_catalog c
      join snoozer.achievement_shop_prices p
        on p.achievement_slug=c.slug and p.retired_at is null
      where c.enabled and c.is_shop_item and c.shop_enabled and c.award_mode='cosmetic'
    )
  ) then raise exception 'Tax/legal review and at least one priced cosmetic are required' using errcode='22023'; end if;

  update snoozer.achievement_shop_policy set
    checkout_enabled=p_checkout_enabled,tax_reviewed=p_tax_reviewed,
    legal_reviewed=p_legal_reviewed,automatic_tax_enabled=p_automatic_tax_enabled,
    reviewed_at=case when p_tax_reviewed and p_legal_reviewed then now() else null end
  where singleton;

  insert into snoozer.admin_audit_events(actor_id,target_id,action,reason,details)
  values(actor,actor,'achievement.shop.policy_changed',btrim(p_reason),
    jsonb_build_object('checkout_enabled',p_checkout_enabled,'tax_reviewed',p_tax_reviewed,
      'legal_reviewed',p_legal_reviewed,'automatic_tax_enabled',p_automatic_tax_enabled));
  return true;
end
$function$;

revoke all on function public.get_my_achievement_shop_catalogue(),
  public.list_achievement_shop_offers(),
  public.prepare_achievement_shop_checkout(uuid,text),
  public.bind_achievement_shop_session(uuid,uuid,text),
  public.complete_achievement_shop_purchase(uuid,uuid,text,text,text,text,text,integer,boolean),
  public.expire_achievement_shop_checkout(uuid,uuid,text),
  public.hold_achievement_shop_payment(text,text,text),
  public.get_achievement_shop_checkout_attempt(uuid,uuid),
  public.owner_get_achievement_shop_admin_data(),
  public.owner_set_achievement_shop_price(text,text,text,integer,text,text),
  public.owner_set_achievement_shop_item(text,boolean,text),
  public.owner_set_achievement_shop_policy(boolean,boolean,boolean,boolean,text)
  from public,anon,authenticated,service_role;

grant execute on function public.get_my_achievement_shop_catalogue() to authenticated;
grant execute on function public.owner_get_achievement_shop_admin_data(),
  public.owner_set_achievement_shop_price(text,text,text,integer,text,text),
  public.owner_set_achievement_shop_item(text,boolean,text),
  public.owner_set_achievement_shop_policy(boolean,boolean,boolean,boolean,text)
  to authenticated;
grant execute on function public.list_achievement_shop_offers(),
  public.prepare_achievement_shop_checkout(uuid,text),
  public.bind_achievement_shop_session(uuid,uuid,text),
  public.complete_achievement_shop_purchase(uuid,uuid,text,text,text,text,text,integer,boolean),
  public.expire_achievement_shop_checkout(uuid,uuid,text),
  public.hold_achievement_shop_payment(text,text,text),
  public.get_achievement_shop_checkout_attempt(uuid,uuid)
  to service_role;

comment on table snoozer.achievement_shop_prices is
  'Owner-approved one-time Stripe Price mappings for cosmetic-only achievement shop items. Prices are read back and verified against Stripe before Checkout.';
comment on table snoozer.achievement_shop_purchases is
  'Verified one-time cosmetic badge purchases. An award is granted only after a paid live Stripe Checkout is read back and reconciled.';
comment on table snoozer.achievement_shop_policy is
  'Cosmetic badge shop release gates. Checkout is disabled until Owner tax and legal review and Stripe offer configuration are complete.';

commit;

    or p_amount not between 50 and 1000000
    or p_tax_behavior not in ('inclusive','exclusive')
    or char_length(btrim(p_reason)) not between 8 and 500 then
    raise exception 'Invalid shop price configuration' using errcode='22023';
  end if;
  if not exists(
    select 1 from snoozer.achievement_catalog c
    where c.slug=p_slug and c.enabled and c.is_shop_item and c.award_mode='cosmetic'
  ) then raise exception 'Only cosmetic shop candidates may be priced' using errcode='42501'; end if;

  update snoozer.achievement_shop_prices
    set retired_at=now()
    where achievement_slug=p_slug and retired_at is null;

  insert into snoozer.achievement_shop_prices(
    price_id,product_id,achievement_slug,currency,unit_amount,tax_behavior,created_by
  ) values(p_price,p_product,p_slug,'gbp',p_amount,p_tax_behavior,actor);

  insert into snoozer.admin_audit_events(actor_id,target_id,action,reason,details)
  values(actor,actor,'achievement.shop.price_configured',btrim(p_reason),
    jsonb_build_object('slug',p_slug,'price_id',p_price,'product_id',p_product,
      'currency','gbp','amount',p_amount,'tax_behavior',p_tax_behavior));
  return true;
end
$function$;

create function public.owner_set_achievement_shop_item(p_slug text,p_enabled boolean,p_reason text)
returns boolean
language plpgsql
security definer
set search_path = ''
as $function$
declare actor uuid := snoozer.admin_actor(true);
begin
  if p_slug is null or p_enabled is null
    or char_length(btrim(coalesce(p_reason,''))) not between 8 and 500 then
    raise exception 'Invalid shop item decision' using errcode='22023';
  end if;
  if not exists(
    select 1 from snoozer.achievement_catalog c
    where c.slug=p_slug and c.enabled and c.is_shop_item and c.award_mode='cosmetic'
  ) then raise exception 'Only cosmetic shop candidates can be changed' using errcode='42501'; end if;
  if p_enabled and not exists(
    select 1 from snoozer.achievement_shop_prices p
    where p.achievement_slug=p_slug and p.retired_at is null
  ) then raise exception 'An approved Stripe Price is required before listing this item' using errcode='22023'; end if;

  update snoozer.achievement_catalog set shop_enabled=p_enabled,updated_at=now()
  where slug=p_slug;

  insert into snoozer.admin_audit_events(actor_id,target_id,action,reason,details)
  values(actor,actor,'achievement.shop.item_changed',btrim(p_reason),
    jsonb_build_object('slug',p_slug,'shop_enabled',p_enabled));
  return true;
end
$function$;

create function public.owner_set_achievement_shop_policy(
  p_checkout_enabled boolean,p_tax_reviewed boolean,p_legal_reviewed boolean,
  p_automatic_tax_enabled boolean,p_reason text
)
returns boolean
language plpgsql
security definer
set search_path = ''
as $function$
declare actor uuid := snoozer.admin_actor(true);
begin
  if p_checkout_enabled is null or p_tax_reviewed is null or p_legal_reviewed is null
    or p_automatic_tax_enabled is null
    or char_length(btrim(coalesce(p_reason,''))) not between 8 and 500 then
    raise exception 'Invalid shop policy decision' using errcode='22023';
  end if;
  if p_checkout_enabled and (
    not p_tax_reviewed or not p_legal_reviewed or not exists(
      select 1 from snoozer.achievement_catalog c
      join snoozer.achievement_shop_prices p
        on p.achievement_slug=c.slug and p.retired_at is null
      where c.enabled and c.is_shop_item and c.shop_enabled and c.award_mode='cosmetic'
    )
  ) then raise exception 'Tax/legal review and at least one priced cosmetic are required' using errcode='22023'; end if;

  update snoozer.achievement_shop_policy set
    checkout_enabled=p_checkout_enabled,tax_reviewed=p_tax_reviewed,
    legal_reviewed=p_legal_reviewed,automatic_tax_enabled=p_automatic_tax_enabled,
    reviewed_at=case when p_tax_reviewed and p_legal_reviewed then now() else null end
  where singleton;

  insert into snoozer.admin_audit_events(actor_id,target_id,action,reason,details)
  values(actor,actor,'achievement.shop.policy_changed',btrim(p_reason),
    jsonb_build_object('checkout_enabled',p_checkout_enabled,'tax_reviewed',p_tax_reviewed,
      'legal_reviewed',p_legal_reviewed,'automatic_tax_enabled',p_automatic_tax_enabled));
  return true;
end
$function$;

revoke all on function public.get_my_achievement_shop_catalogue(),
  public.list_achievement_shop_offers(),
  public.prepare_achievement_shop_checkout(uuid,text),
  public.bind_achievement_shop_session(uuid,uuid,text),
  public.complete_achievement_shop_purchase(uuid,uuid,text,text,text,text,text,integer,boolean),
  public.expire_achievement_shop_checkout(uuid,uuid,text),
  public.hold_achievement_shop_payment(text,text,text),
  public.get_achievement_shop_checkout_attempt(uuid,uuid),
  public.owner_get_achievement_shop_admin_data(),
  public.owner_set_achievement_shop_price(text,text,text,integer,text,text),
  public.owner_set_achievement_shop_item(text,boolean,text),
  public.owner_set_achievement_shop_policy(boolean,boolean,boolean,boolean,text)
  from public,anon,authenticated,service_role;

grant execute on function public.get_my_achievement_shop_catalogue() to authenticated;
grant execute on function public.owner_get_achievement_shop_admin_data(),
  public.owner_set_achievement_shop_price(text,text,text,integer,text,text),
  public.owner_set_achievement_shop_item(text,boolean,text),
  public.owner_set_achievement_shop_policy(boolean,boolean,boolean,boolean,text)
  to authenticated;
grant execute on function public.list_achievement_shop_offers(),
  public.prepare_achievement_shop_checkout(uuid,text),
  public.bind_achievement_shop_session(uuid,uuid,text),
  public.complete_achievement_shop_purchase(uuid,uuid,text,text,text,text,text,integer,boolean),
  public.expire_achievement_shop_checkout(uuid,uuid,text),
  public.hold_achievement_shop_payment(text,text,text),
  public.get_achievement_shop_checkout_attempt(uuid,uuid)
  to service_role;

comment on table snoozer.achievement_shop_prices is
  'Owner-approved one-time Stripe Price mappings for cosmetic-only achievement shop items. Prices are read back and verified against Stripe before Checkout.';
comment on table snoozer.achievement_shop_purchases is
  'Verified one-time cosmetic badge purchases. An award is granted only after a paid live Stripe Checkout is read back and reconciled.';
comment on table snoozer.achievement_shop_policy is
  'Cosmetic badge shop release gates. Checkout is disabled until Owner tax and legal review and Stripe offer configuration are complete.';

commit;
