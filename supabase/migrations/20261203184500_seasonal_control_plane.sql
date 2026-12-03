begin;

-- Event control-plane records. All application data remains in the private
-- snoozer schema and is read or changed only through bounded RPCs.
create table if not exists snoozer.seasonal_campaigns (
  id uuid primary key default gen_random_uuid(),
  event_id text not null check (event_id in ('new-year','valentines','halloween','thanksgiving','anniversary','christmas')),
  event_year integer not null check (event_year between 2020 and 2200),
  title text not null check (char_length(btrim(title)) between 3 and 100),
  tagline text not null default '' check (char_length(tagline) <= 180),
  start_date date not null,
  end_date date not null,
  status text not null default 'draft' check (status in ('draft','scheduled','active','completed','paused','cancelled')),
  enabled boolean not null default true,
  assets jsonb not null default '{}'::jsonb check (jsonb_typeof(assets)='object' and octet_length(assets::text)<=8192),
  created_by uuid references auth.users(id) on delete set null,
  updated_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique(event_id,event_year),
  check (end_date >= start_date),
  check (end_date - start_date between 0 and 35)
);

create index if not exists seasonal_campaigns_dates_status_idx
  on snoozer.seasonal_campaigns(status,start_date,end_date);

create table if not exists snoozer.seasonal_event_overrides (
  id uuid primary key default gen_random_uuid(),
  override_mode text not null check (override_mode in ('force_event','force_standard')),
  event_id text check (event_id is null or event_id in ('new-year','valentines','halloween','thanksgiving','anniversary','christmas')),
  starts_at timestamptz not null,
  ends_at timestamptz not null,
  reason text not null check (char_length(btrim(reason)) between 8 and 500),
  created_by uuid not null references auth.users(id) on delete restrict,
  created_at timestamptz not null default now(),
  revoked_at timestamptz,
  check (ends_at > starts_at),
  check (ends_at - starts_at <= interval '30 days'),
  check ((override_mode='force_event' and event_id is not null) or (override_mode='force_standard' and event_id is null))
);

create unique index if not exists seasonal_event_overrides_one_unrevoked_idx
  on snoozer.seasonal_event_overrides((true))
  where revoked_at is null;

create table if not exists snoozer.seasonal_promotions (
  id uuid primary key default gen_random_uuid(),
  campaign_id uuid not null references snoozer.seasonal_campaigns(id) on delete restrict,
  name text not null check (char_length(btrim(name)) between 3 and 100),
  description text not null default '' check (char_length(description)<=240),
  discount_percent numeric(5,2),
  discount_amount_pence integer,
  eligible_cosmetic_slugs text[] not null default '{}',
  eligible_plan_keys text[] not null default '{}',
  starts_at timestamptz not null,
  ends_at timestamptz not null,
  max_redemptions integer check (max_redemptions is null or max_redemptions>0),
  max_per_customer integer not null default 1 check (max_per_customer between 1 and 20),
  stripe_coupon_id text,
  stripe_promotion_code_id text,
  status text not null default 'draft' check (status in ('draft','review_required','approved','active','paused','expired','cancelled')),
  approved_by uuid references auth.users(id) on delete set null,
  approved_at timestamptz,
  created_by uuid references auth.users(id) on delete set null,
  updated_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (ends_at > starts_at),
  check (ends_at - starts_at <= interval '45 days'),
  check (
    (discount_percent is not null and discount_amount_pence is null and discount_percent>0 and discount_percent<=90)
    or (discount_percent is null and discount_amount_pence is not null and discount_amount_pence between 50 and 1000000)
  ),
  check (cardinality(eligible_plan_keys)=0 or eligible_plan_keys <@ array['plus','pro','studio']::text[])
);
create index if not exists seasonal_promotions_campaign_status_idx
  on snoozer.seasonal_promotions(campaign_id,status,starts_at,ends_at);

create table if not exists snoozer.seasonal_promotion_redemptions (
  id uuid primary key default gen_random_uuid(),
  promotion_id uuid not null references snoozer.seasonal_promotions(id) on delete restrict,
  owner_id uuid not null references auth.users(id) on delete restrict,
  stripe_checkout_session_id text not null unique,
  amount_discounted_pence integer not null check (amount_discounted_pence>=0),
  redeemed_at timestamptz not null default now(),
  unique(promotion_id,owner_id,stripe_checkout_session_id)
);
create index if not exists seasonal_promotion_redemptions_owner_idx
  on snoozer.seasonal_promotion_redemptions(owner_id,redeemed_at desc);

create table if not exists snoozer.seasonal_challenges (
  id uuid primary key default gen_random_uuid(),
  campaign_id uuid not null references snoozer.seasonal_campaigns(id) on delete restrict,
  slug text not null check (slug ~ '^[a-z][a-z0-9-]{1,63}$'),
  title text not null check (char_length(btrim(title)) between 3 and 100),
  description text not null check (char_length(btrim(description)) between 10 and 240),
  challenge_type text not null check (challenge_type in ('visit_days','profile_collection','community_milestone')),
  required_count integer not null check (required_count between 1 and 1000000),
  points_reward integer not null default 0 check (points_reward between 0 and 10000),
  reward_cosmetic_slug text references snoozer.achievement_catalog(slug) on delete restrict,
  starts_at timestamptz not null,
  ends_at timestamptz not null,
  enabled boolean not null default false,
  sort_order integer not null default 0,
  created_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique(campaign_id,slug),
  check (ends_at>starts_at)
);
create index if not exists seasonal_challenges_active_idx
  on snoozer.seasonal_challenges(campaign_id,enabled,starts_at,ends_at);

create table if not exists snoozer.seasonal_challenge_progress (
  challenge_id uuid not null references snoozer.seasonal_challenges(id) on delete restrict,
  owner_id uuid not null references auth.users(id) on delete cascade,
  progress integer not null default 0 check (progress>=0),
  completed_at timestamptz,
  claimed_at timestamptz,
  updated_at timestamptz not null default now(),
  primary key(challenge_id,owner_id),
  check (claimed_at is null or completed_at is not null)
);
create index if not exists seasonal_challenge_progress_owner_idx
  on snoozer.seasonal_challenge_progress(owner_id,updated_at desc);

create table if not exists snoozer.seasonal_points_ledger (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references auth.users(id) on delete restrict,
  campaign_id uuid not null references snoozer.seasonal_campaigns(id) on delete restrict,
  points_delta integer not null check (points_delta between -10000 and 10000 and points_delta<>0),
  source text not null check (source in ('challenge','owner_adjustment','reversal')),
  source_reference text not null check (char_length(source_reference) between 1 and 128),
  idempotency_key text not null check (char_length(idempotency_key) between 8 and 160),
  reason text,
  created_at timestamptz not null default now(),
  unique(owner_id,campaign_id,idempotency_key)
);
create index if not exists seasonal_points_ledger_owner_campaign_idx
  on snoozer.seasonal_points_ledger(owner_id,campaign_id,created_at desc);

create table if not exists snoozer.seasonal_giveaways (
  id uuid primary key default gen_random_uuid(),
  campaign_id uuid not null references snoozer.seasonal_campaigns(id) on delete restrict,
  slug text not null check (slug ~ '^[a-z][a-z0-9-]{1,63}$'),
  title text not null check (char_length(btrim(title)) between 3 and 120),
  description text not null check (char_length(btrim(description)) between 10 and 1000),
  prize_description text not null check (char_length(btrim(prize_description)) between 3 and 240),
  starts_at timestamptz not null,
  ends_at timestamptz not null,
  status text not null default 'draft' check (status in ('draft','scheduled','open','closed','drawn','cancelled')),
  purchase_required boolean not null default false check (purchase_required=false),
  winner_owner_id uuid references auth.users(id) on delete set null,
  drawn_at timestamptz,
  created_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique(campaign_id,slug),
  check (ends_at>starts_at),
  check ((status='drawn' and winner_owner_id is not null and drawn_at is not null) or status<>'drawn')
);
create table if not exists snoozer.seasonal_giveaway_entries (
  id uuid primary key default gen_random_uuid(),
  giveaway_id uuid not null references snoozer.seasonal_giveaways(id) on delete restrict,
  owner_id uuid not null references auth.users(id) on delete cascade,
  entered_at timestamptz not null default now(),
  eligibility_checked_at timestamptz not null default now(),
  unique(giveaway_id,owner_id)
);
create index if not exists seasonal_giveaway_entries_owner_idx
  on snoozer.seasonal_giveaway_entries(owner_id,entered_at desc);

-- Existing tables are private, so RLS is enabled and all direct client access
-- is revoked. Explicit RPCs are the only supported application boundary.
do $block$
declare table_name text;
begin
  foreach table_name in array array[
    'seasonal_campaigns','seasonal_event_overrides','seasonal_promotions',
    'seasonal_promotion_redemptions','seasonal_challenges','seasonal_challenge_progress',
    'seasonal_points_ledger','seasonal_giveaways','seasonal_giveaway_entries'
  ] loop
    execute format('alter table snoozer.%I enable row level security',table_name);
    execute format('revoke all on snoozer.%I from public,anon,authenticated,service_role',table_name);
  end loop;
end
$block$;

insert into snoozer.seasonal_campaigns(event_id,event_year,title,tagline,start_date,end_date,status,enabled,assets)
values
  ('new-year',2026,'New Year''s','A new year, a new look.','2025-12-28'::date,'2026-01-05'::date,
    case when '2026-01-05'::date < (now() at time zone 'Europe/London')::date then 'completed' else 'scheduled' end,true,'{}'::jsonb),
  ('valentines',2026,'Valentine''s','A little more colour, a little more love.','2026-02-12'::date,'2026-02-16'::date,
    case when '2026-02-16'::date < (now() at time zone 'Europe/London')::date then 'completed' else 'scheduled' end,true,'{}'::jsonb),
  ('halloween',2026,'Halloween','A darker side of Snoozer.','2026-10-25'::date,'2026-11-01'::date,
    case when '2026-11-01'::date < (now() at time zone 'Europe/London')::date then 'completed' else 'scheduled' end,true,'{}'::jsonb),
  ('thanksgiving',2026,'Thanksgiving','A warm moment for the Snoozer community.','2026-11-23'::date,'2026-11-29'::date,
    case when '2026-11-29'::date < (now() at time zone 'Europe/London')::date then 'completed' else 'scheduled' end,true,'{}'::jsonb),
  ('anniversary',2026,'Snoozer Anniversary','Celebrating another year of Snoozer.','2026-11-09'::date,'2026-11-15'::date,
    case when '2026-11-15'::date < (now() at time zone 'Europe/London')::date then 'completed' else 'scheduled' end,true,'{}'::jsonb),
  ('christmas',2026,'Christmas','A little winter magic across Snoozer.','2026-12-05'::date,'2026-12-27'::date,
    case when '2026-12-27'::date < (now() at time zone 'Europe/London')::date then 'completed' else 'scheduled' end,true,'{}'::jsonb),
  ('new-year',2027,'New Year''s','A new year, a new look.','2026-12-28'::date,'2027-01-05'::date,
    case when '2027-01-05'::date < (now() at time zone 'Europe/London')::date then 'completed' else 'scheduled' end,true,'{}'::jsonb),
  ('valentines',2027,'Valentine''s','A little more colour, a little more love.','2027-02-12'::date,'2027-02-16'::date,
    case when '2027-02-16'::date < (now() at time zone 'Europe/London')::date then 'completed' else 'scheduled' end,true,'{}'::jsonb),
  ('halloween',2027,'Halloween','A darker side of Snoozer.','2027-10-25'::date,'2027-11-01'::date,
    case when '2027-11-01'::date < (now() at time zone 'Europe/London')::date then 'completed' else 'scheduled' end,true,'{}'::jsonb),
  ('thanksgiving',2027,'Thanksgiving','A warm moment for the Snoozer community.','2027-11-22'::date,'2027-11-28'::date,
    case when '2027-11-28'::date < (now() at time zone 'Europe/London')::date then 'completed' else 'scheduled' end,true,'{}'::jsonb),
  ('anniversary',2027,'Snoozer Anniversary','Celebrating another year of Snoozer.','2027-11-09'::date,'2027-11-15'::date,
    case when '2027-11-15'::date < (now() at time zone 'Europe/London')::date then 'completed' else 'scheduled' end,true,'{}'::jsonb),
  ('christmas',2027,'Christmas','A little winter magic across Snoozer.','2027-12-05'::date,'2027-12-27'::date,
    case when '2027-12-27'::date < (now() at time zone 'Europe/London')::date then 'completed' else 'scheduled' end,true,'{}'::jsonb),
  ('new-year',2028,'New Year''s','A new year, a new look.','2027-12-28'::date,'2028-01-05'::date,
    case when '2028-01-05'::date < (now() at time zone 'Europe/London')::date then 'completed' else 'scheduled' end,true,'{}'::jsonb),
  ('valentines',2028,'Valentine''s','A little more colour, a little more love.','2028-02-12'::date,'2028-02-16'::date,
    case when '2028-02-16'::date < (now() at time zone 'Europe/London')::date then 'completed' else 'scheduled' end,true,'{}'::jsonb),
  ('halloween',2028,'Halloween','A darker side of Snoozer.','2028-10-25'::date,'2028-11-01'::date,
    case when '2028-11-01'::date < (now() at time zone 'Europe/London')::date then 'completed' else 'scheduled' end,true,'{}'::jsonb),
  ('thanksgiving',2028,'Thanksgiving','A warm moment for the Snoozer community.','2028-11-20'::date,'2028-11-26'::date,
    case when '2028-11-26'::date < (now() at time zone 'Europe/London')::date then 'completed' else 'scheduled' end,true,'{}'::jsonb),
  ('anniversary',2028,'Snoozer Anniversary','Celebrating another year of Snoozer.','2028-11-09'::date,'2028-11-15'::date,
    case when '2028-11-15'::date < (now() at time zone 'Europe/London')::date then 'completed' else 'scheduled' end,true,'{}'::jsonb),
  ('christmas',2028,'Christmas','A little winter magic across Snoozer.','2028-12-05'::date,'2028-12-27'::date,
    case when '2028-12-27'::date < (now() at time zone 'Europe/London')::date then 'completed' else 'scheduled' end,true,'{}'::jsonb),
  ('new-year',2029,'New Year''s','A new year, a new look.','2028-12-28'::date,'2029-01-05'::date,
    case when '2029-01-05'::date < (now() at time zone 'Europe/London')::date then 'completed' else 'scheduled' end,true,'{}'::jsonb),
  ('valentines',2029,'Valentine''s','A little more colour, a little more love.','2029-02-12'::date,'2029-02-16'::date,
    case when '2029-02-16'::date < (now() at time zone 'Europe/London')::date then 'completed' else 'scheduled' end,true,'{}'::jsonb),
  ('halloween',2029,'Halloween','A darker side of Snoozer.','2029-10-25'::date,'2029-11-01'::date,
    case when '2029-11-01'::date < (now() at time zone 'Europe/London')::date then 'completed' else 'scheduled' end,true,'{}'::jsonb),
  ('thanksgiving',2029,'Thanksgiving','A warm moment for the Snoozer community.','2029-11-19'::date,'2029-11-25'::date,
    case when '2029-11-25'::date < (now() at time zone 'Europe/London')::date then 'completed' else 'scheduled' end,true,'{}'::jsonb),
  ('anniversary',2029,'Snoozer Anniversary','Celebrating another year of Snoozer.','2029-11-09'::date,'2029-11-15'::date,
    case when '2029-11-15'::date < (now() at time zone 'Europe/London')::date then 'completed' else 'scheduled' end,true,'{}'::jsonb),
  ('christmas',2029,'Christmas','A little winter magic across Snoozer.','2029-12-05'::date,'2029-12-27'::date,
    case when '2029-12-27'::date < (now() at time zone 'Europe/London')::date then 'completed' else 'scheduled' end,true,'{}'::jsonb),
  ('new-year',2030,'New Year''s','A new year, a new look.','2029-12-28'::date,'2030-01-05'::date,
    case when '2030-01-05'::date < (now() at time zone 'Europe/London')::date then 'completed' else 'scheduled' end,true,'{}'::jsonb),
  ('valentines',2030,'Valentine''s','A little more colour, a little more love.','2030-02-12'::date,'2030-02-16'::date,
    case when '2030-02-16'::date < (now() at time zone 'Europe/London')::date then 'completed' else 'scheduled' end,true,'{}'::jsonb),
  ('halloween',2030,'Halloween','A darker side of Snoozer.','2030-10-25'::date,'2030-11-01'::date,
    case when '2030-11-01'::date < (now() at time zone 'Europe/London')::date then 'completed' else 'scheduled' end,true,'{}'::jsonb),
  ('thanksgiving',2030,'Thanksgiving','A warm moment for the Snoozer community.','2030-11-25'::date,'2030-12-01'::date,
    case when '2030-12-01'::date < (now() at time zone 'Europe/London')::date then 'completed' else 'scheduled' end,true,'{}'::jsonb),
  ('anniversary',2030,'Snoozer Anniversary','Celebrating another year of Snoozer.','2030-11-09'::date,'2030-11-15'::date,
    case when '2030-11-15'::date < (now() at time zone 'Europe/London')::date then 'completed' else 'scheduled' end,true,'{}'::jsonb),
  ('christmas',2030,'Christmas','A little winter magic across Snoozer.','2030-12-05'::date,'2030-12-27'::date,
    case when '2030-12-27'::date < (now() at time zone 'Europe/London')::date then 'completed' else 'scheduled' end,true,'{}'::jsonb),
  ('new-year',2031,'New Year''s','A new year, a new look.','2030-12-28'::date,'2031-01-05'::date,
    case when '2031-01-05'::date < (now() at time zone 'Europe/London')::date then 'completed' else 'scheduled' end,true,'{}'::jsonb),
  ('valentines',2031,'Valentine''s','A little more colour, a little more love.','2031-02-12'::date,'2031-02-16'::date,
    case when '2031-02-16'::date < (now() at time zone 'Europe/London')::date then 'completed' else 'scheduled' end,true,'{}'::jsonb),
  ('halloween',2031,'Halloween','A darker side of Snoozer.','2031-10-25'::date,'2031-11-01'::date,
    case when '2031-11-01'::date < (now() at time zone 'Europe/London')::date then 'completed' else 'scheduled' end,true,'{}'::jsonb),
  ('thanksgiving',2031,'Thanksgiving','A warm moment for the Snoozer community.','2031-11-24'::date,'2031-11-30'::date,
    case when '2031-11-30'::date < (now() at time zone 'Europe/London')::date then 'completed' else 'scheduled' end,true,'{}'::jsonb),
  ('anniversary',2031,'Snoozer Anniversary','Celebrating another year of Snoozer.','2031-11-09'::date,'2031-11-15'::date,
    case when '2031-11-15'::date < (now() at time zone 'Europe/London')::date then 'completed' else 'scheduled' end,true,'{}'::jsonb),
  ('christmas',2031,'Christmas','A little winter magic across Snoozer.','2031-12-05'::date,'2031-12-27'::date,
    case when '2031-12-27'::date < (now() at time zone 'Europe/London')::date then 'completed' else 'scheduled' end,true,'{}'::jsonb),
  ('new-year',2032,'New Year''s','A new year, a new look.','2031-12-28'::date,'2032-01-05'::date,
    case when '2032-01-05'::date < (now() at time zone 'Europe/London')::date then 'completed' else 'scheduled' end,true,'{}'::jsonb),
  ('valentines',2032,'Valentine''s','A little more colour, a little more love.','2032-02-12'::date,'2032-02-16'::date,
    case when '2032-02-16'::date < (now() at time zone 'Europe/London')::date then 'completed' else 'scheduled' end,true,'{}'::jsonb),
  ('halloween',2032,'Halloween','A darker side of Snoozer.','2032-10-25'::date,'2032-11-01'::date,
    case when '2032-11-01'::date < (now() at time zone 'Europe/London')::date then 'completed' else 'scheduled' end,true,'{}'::jsonb),
  ('thanksgiving',2032,'Thanksgiving','A warm moment for the Snoozer community.','2032-11-22'::date,'2032-11-28'::date,
    case when '2032-11-28'::date < (now() at time zone 'Europe/London')::date then 'completed' else 'scheduled' end,true,'{}'::jsonb),
  ('anniversary',2032,'Snoozer Anniversary','Celebrating another year of Snoozer.','2032-11-09'::date,'2032-11-15'::date,
    case when '2032-11-15'::date < (now() at time zone 'Europe/London')::date then 'completed' else 'scheduled' end,true,'{}'::jsonb),
  ('christmas',2032,'Christmas','A little winter magic across Snoozer.','2032-12-05'::date,'2032-12-27'::date,
    case when '2032-12-27'::date < (now() at time zone 'Europe/London')::date then 'completed' else 'scheduled' end,true,'{}'::jsonb),
  ('new-year',2033,'New Year''s','A new year, a new look.','2032-12-28'::date,'2033-01-05'::date,
    case when '2033-01-05'::date < (now() at time zone 'Europe/London')::date then 'completed' else 'scheduled' end,true,'{}'::jsonb),
  ('valentines',2033,'Valentine''s','A little more colour, a little more love.','2033-02-12'::date,'2033-02-16'::date,
    case when '2033-02-16'::date < (now() at time zone 'Europe/London')::date then 'completed' else 'scheduled' end,true,'{}'::jsonb),
  ('halloween',2033,'Halloween','A darker side of Snoozer.','2033-10-25'::date,'2033-11-01'::date,
    case when '2033-11-01'::date < (now() at time zone 'Europe/London')::date then 'completed' else 'scheduled' end,true,'{}'::jsonb),
  ('thanksgiving',2033,'Thanksgiving','A warm moment for the Snoozer community.','2033-11-21'::date,'2033-11-27'::date,
    case when '2033-11-27'::date < (now() at time zone 'Europe/London')::date then 'completed' else 'scheduled' end,true,'{}'::jsonb),
  ('anniversary',2033,'Snoozer Anniversary','Celebrating another year of Snoozer.','2033-11-09'::date,'2033-11-15'::date,
    case when '2033-11-15'::date < (now() at time zone 'Europe/London')::date then 'completed' else 'scheduled' end,true,'{}'::jsonb),
  ('christmas',2033,'Christmas','A little winter magic across Snoozer.','2033-12-05'::date,'2033-12-27'::date,
    case when '2033-12-27'::date < (now() at time zone 'Europe/London')::date then 'completed' else 'scheduled' end,true,'{}'::jsonb),
  ('new-year',2034,'New Year''s','A new year, a new look.','2033-12-28'::date,'2034-01-05'::date,
    case when '2034-01-05'::date < (now() at time zone 'Europe/London')::date then 'completed' else 'scheduled' end,true,'{}'::jsonb),
  ('valentines',2034,'Valentine''s','A little more colour, a little more love.','2034-02-12'::date,'2034-02-16'::date,
    case when '2034-02-16'::date < (now() at time zone 'Europe/London')::date then 'completed' else 'scheduled' end,true,'{}'::jsonb),
  ('halloween',2034,'Halloween','A darker side of Snoozer.','2034-10-25'::date,'2034-11-01'::date,
    case when '2034-11-01'::date < (now() at time zone 'Europe/London')::date then 'completed' else 'scheduled' end,true,'{}'::jsonb),
  ('thanksgiving',2034,'Thanksgiving','A warm moment for the Snoozer community.','2034-11-20'::date,'2034-11-26'::date,
    case when '2034-11-26'::date < (now() at time zone 'Europe/London')::date then 'completed' else 'scheduled' end,true,'{}'::jsonb),
  ('anniversary',2034,'Snoozer Anniversary','Celebrating another year of Snoozer.','2034-11-09'::date,'2034-11-15'::date,
    case when '2034-11-15'::date < (now() at time zone 'Europe/London')::date then 'completed' else 'scheduled' end,true,'{}'::jsonb),
  ('christmas',2034,'Christmas','A little winter magic across Snoozer.','2034-12-05'::date,'2034-12-27'::date,
    case when '2034-12-27'::date < (now() at time zone 'Europe/London')::date then 'completed' else 'scheduled' end,true,'{}'::jsonb),
  ('new-year',2035,'New Year''s','A new year, a new look.','2034-12-28'::date,'2035-01-05'::date,
    case when '2035-01-05'::date < (now() at time zone 'Europe/London')::date then 'completed' else 'scheduled' end,true,'{}'::jsonb),
  ('valentines',2035,'Valentine''s','A little more colour, a little more love.','2035-02-12'::date,'2035-02-16'::date,
    case when '2035-02-16'::date < (now() at time zone 'Europe/London')::date then 'completed' else 'scheduled' end,true,'{}'::jsonb),
  ('halloween',2035,'Halloween','A darker side of Snoozer.','2035-10-25'::date,'2035-11-01'::date,
    case when '2035-11-01'::date < (now() at time zone 'Europe/London')::date then 'completed' else 'scheduled' end,true,'{}'::jsonb),
  ('thanksgiving',2035,'Thanksgiving','A warm moment for the Snoozer community.','2035-11-19'::date,'2035-11-25'::date,
    case when '2035-11-25'::date < (now() at time zone 'Europe/London')::date then 'completed' else 'scheduled' end,true,'{}'::jsonb),
  ('anniversary',2035,'Snoozer Anniversary','Celebrating another year of Snoozer.','2035-11-09'::date,'2035-11-15'::date,
    case when '2035-11-15'::date < (now() at time zone 'Europe/London')::date then 'completed' else 'scheduled' end,true,'{}'::jsonb),
  ('christmas',2035,'Christmas','A little winter magic across Snoozer.','2035-12-05'::date,'2035-12-27'::date,
    case when '2035-12-27'::date < (now() at time zone 'Europe/London')::date then 'completed' else 'scheduled' end,true,'{}'::jsonb)
on conflict(event_id,event_year) do nothing;

-- Public campaign metadata contains no personal or financial information.
create or replace function public.get_seasonal_campaigns(p_from_year integer default null)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $function$
declare selected_year integer := coalesce(p_from_year,extract(year from (now() at time zone 'Europe/London'))::integer);
begin
  if selected_year not between 2020 and 2200 then
    raise exception 'Invalid campaign year' using errcode='22023';
  end if;
  return coalesce((
    select jsonb_agg(jsonb_build_object(
      'eventId',c.event_id,'year',c.event_year,'title',c.title,'tagline',c.tagline,
      'startDate',c.start_date,'endDate',c.end_date,'status',c.status
    ) order by c.start_date,c.event_id)
    from snoozer.seasonal_campaigns c
    where c.enabled and c.event_year between selected_year-1 and selected_year+1
      and c.status in ('scheduled','active','completed')
  ),'[]'::jsonb);
end
$function$;

create or replace function public.get_active_seasonal_theme_override()
returns jsonb
language sql
stable
security definer
set search_path = ''
as $function$
  select jsonb_build_object(
    'override_mode',o.override_mode,
    'event_id',o.event_id,
    'starts_at',o.starts_at,
    'ends_at',o.ends_at
  )
  from snoozer.seasonal_event_overrides o
  where o.revoked_at is null and o.starts_at<=now() and o.ends_at>now()
  order by o.created_at desc
  limit 1
$function$;

create or replace function public.get_active_seasonal_theme()
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $function$
declare
  today date := (now() at time zone 'Europe/London')::date;
  override_row record;
  campaign_row record;
begin
  select o.override_mode,o.event_id,o.starts_at,o.ends_at
    into override_row
  from snoozer.seasonal_event_overrides o
  where o.revoked_at is null and o.starts_at<=now() and o.ends_at>now()
  order by o.created_at desc
  limit 1;

  if found then
    if override_row.override_mode='force_standard' then
      return jsonb_build_object('mode','standard');
    end if;
    return jsonb_build_object(
      'mode','event','eventId',override_row.event_id,
      'eventYear',extract(year from (now() at time zone 'Europe/London'))::integer
        + case when override_row.event_id='new-year'
          and extract(month from (now() at time zone 'Europe/London'))::integer=12 then 1 else 0 end
    );
  end if;

  select c.event_id,c.event_year,c.start_date,c.end_date
    into campaign_row
  from snoozer.seasonal_campaigns c
  where c.enabled and c.status in ('scheduled','active')
    and c.start_date<=today and c.end_date>=today
  order by
    case c.event_id
      when 'anniversary' then 100
      when 'thanksgiving' then 90
      when 'halloween' then 80
      when 'new-year' then 70
      when 'christmas' then 70
      when 'valentines' then 60
      else 0
    end desc,
    c.start_date desc
  limit 1;

  if found then
    return jsonb_build_object(
      'mode','event','eventId',campaign_row.event_id,'eventYear',campaign_row.event_year
    );
  end if;
  return null;
end
$function$;

create or replace function public.owner_get_seasonal_admin_data()
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $function$
declare actor uuid := snoozer.admin_actor();
begin
  return jsonb_build_object(
    'campaigns',coalesce((
      select jsonb_agg(jsonb_build_object(
        'id',c.id,'event_id',c.event_id,'event_year',c.event_year,'title',c.title,
        'tagline',c.tagline,'start_date',c.start_date,'end_date',c.end_date,
        'status',c.status,'enabled',c.enabled,'assets',c.assets,'updated_at',c.updated_at
      ) order by c.start_date desc,c.event_id)
      from snoozer.seasonal_campaigns c
      where c.event_year between extract(year from (now() at time zone 'Europe/London'))::integer-1
        and extract(year from (now() at time zone 'Europe/London'))::integer+2
    ),'[]'::jsonb),
    'override',(
      select jsonb_build_object(
        'id',o.id,'override_mode',o.override_mode,'event_id',o.event_id,
        'starts_at',o.starts_at,'ends_at',o.ends_at,'reason',o.reason,'created_at',o.created_at
      )
      from snoozer.seasonal_event_overrides o
      where o.revoked_at is null and o.starts_at<=now() and o.ends_at>now()
      order by o.created_at desc limit 1
    ),
    'cosmetic_count',(select count(*) from snoozer.achievement_catalog c
      where c.metadata->>'family'='seasonal' and c.enabled),
    'promotion_count',(select count(*) from snoozer.seasonal_promotions p
      where p.status in ('review_required','approved','active','paused')),
    'challenge_count',(select count(*) from snoozer.seasonal_challenges ch where ch.enabled)
  );
end
$function$;

create or replace function public.owner_set_seasonal_campaign(
  p_event_id text,p_event_year integer,p_title text,p_tagline text,
  p_start_date date,p_end_date date,p_status text,p_enabled boolean,p_reason text
)
returns boolean
language plpgsql
security definer
set search_path = ''
as $function$
declare actor uuid := snoozer.admin_actor(true); prior snoozer.seasonal_campaigns;
begin
  if p_event_id is null or p_event_id not in ('new-year','valentines','halloween','thanksgiving','anniversary','christmas')
    or p_event_year not between 2020 and 2200
    or p_title is null or char_length(btrim(p_title)) not between 3 and 100
    or p_tagline is null or char_length(p_tagline)>180
    or p_start_date is null or p_end_date is null or p_end_date<p_start_date
    or p_end_date-p_start_date>35
    or p_status is null or p_status not in ('draft','scheduled','active','completed','paused','cancelled')
    or p_enabled is null or p_reason is null
    or char_length(btrim(p_reason)) not between 8 and 500 then
    raise exception 'Invalid seasonal campaign configuration' using errcode='22023';
  end if;

  select * into prior from snoozer.seasonal_campaigns
    where event_id=p_event_id and event_year=p_event_year for update;
  insert into snoozer.seasonal_campaigns(
    event_id,event_year,title,tagline,start_date,end_date,status,enabled,created_by,updated_by
  ) values(p_event_id,p_event_year,btrim(p_title),p_tagline,p_start_date,p_end_date,p_status,p_enabled,actor,actor)
  on conflict(event_id,event_year) do update set
    title=excluded.title,tagline=excluded.tagline,start_date=excluded.start_date,
    end_date=excluded.end_date,status=excluded.status,enabled=excluded.enabled,
    updated_by=actor,updated_at=now();

  insert into snoozer.admin_audit_events(actor_id,target_id,action,reason,details)
  values(actor,prior.id,'seasonal.campaign_changed',btrim(p_reason),
    jsonb_build_object('event_id',p_event_id,'event_year',p_event_year,
      'start_date',p_start_date,'end_date',p_end_date,'status',p_status,'enabled',p_enabled));
  return true;
end
$function$;

create or replace function public.owner_set_seasonal_event_override(
  p_override_mode text,p_event_id text,p_starts_at timestamptz,p_ends_at timestamptz,p_reason text
)
returns boolean
language plpgsql
security definer
set search_path = ''
as $function$
declare actor uuid := snoozer.admin_actor(true);
begin
  if p_override_mode is null or p_override_mode not in ('force_event','force_standard')
    or (p_override_mode='force_event' and (p_event_id is null or p_event_id not in ('new-year','valentines','halloween','thanksgiving','anniversary','christmas')))
    or (p_override_mode='force_standard' and p_event_id is not null)
    or p_starts_at is null or p_ends_at is null or p_ends_at<=p_starts_at
    or p_ends_at-p_starts_at>interval '30 days'
    or p_ends_at<=now() or p_starts_at>now()+interval '24 hours'
    or p_reason is null or char_length(btrim(p_reason)) not between 8 and 500 then
    raise exception 'Invalid seasonal override' using errcode='22023';
  end if;

  update snoozer.seasonal_event_overrides set revoked_at=now()
    where revoked_at is null;
  insert into snoozer.seasonal_event_overrides(
    override_mode,event_id,starts_at,ends_at,reason,created_by
  ) values(p_override_mode,p_event_id,p_starts_at,p_ends_at,btrim(p_reason),actor);

  insert into snoozer.admin_audit_events(actor_id,target_id,action,reason,details)
  values(actor,actor,'seasonal.override_changed',btrim(p_reason),
    jsonb_build_object('override_mode',p_override_mode,'event_id',p_event_id,
      'starts_at',p_starts_at,'ends_at',p_ends_at));
  return true;
end
$function$;

create or replace function public.owner_revoke_seasonal_event_override(p_reason text)
returns boolean
language plpgsql
security definer
set search_path = ''
as $function$
declare actor uuid := snoozer.admin_actor(true); changed integer;
begin
  if p_reason is null or char_length(btrim(p_reason)) not between 8 and 500 then
    raise exception 'A reason is required' using errcode='22023';
  end if;
  update snoozer.seasonal_event_overrides set revoked_at=now()
    where revoked_at is null;
  get diagnostics changed = row_count;
  insert into snoozer.admin_audit_events(actor_id,target_id,action,reason,details)
  values(actor,actor,'seasonal.override_revoked',btrim(p_reason),jsonb_build_object('rows_changed',changed));
  return changed>0;
end
$function$;

revoke all on function public.get_seasonal_campaigns(integer),
  public.get_active_seasonal_theme(),
  public.get_active_seasonal_theme_override(),
  public.owner_get_seasonal_admin_data(),
  public.owner_set_seasonal_campaign(text,integer,text,text,date,date,text,boolean,text),
  public.owner_set_seasonal_event_override(text,text,timestamptz,timestamptz,text),
  public.owner_revoke_seasonal_event_override(text)
  from public,anon,authenticated,service_role;
grant execute on function public.get_seasonal_campaigns(integer),
  public.get_active_seasonal_theme(),
  public.get_active_seasonal_theme_override() to anon,authenticated;
grant execute on function public.owner_get_seasonal_admin_data(),
  public.owner_set_seasonal_campaign(text,integer,text,text,date,date,text,boolean,text),
  public.owner_set_seasonal_event_override(text,text,timestamptz,timestamptz,text),
  public.owner_revoke_seasonal_event_override(text) to authenticated;

comment on table snoozer.seasonal_campaigns is
  'Year-specific seasonal campaigns. Public fields are exposed only through get_seasonal_campaigns.';
comment on table snoozer.seasonal_event_overrides is
  'Time-boxed Owner AAL2 override of the computed seasonal theme. All changes are audited.';
comment on table snoozer.seasonal_promotions is
  'Owner-managed seasonal promotion drafts. Stripe discounts remain inactive until separately integrated and approved.';
comment on table snoozer.seasonal_challenge_progress is
  'Per-account verified seasonal challenge progress. Claims are not trusted from browser input.';
comment on table snoozer.seasonal_points_ledger is
  'Append-only, idempotent seasonal points ledger.';
comment on table snoozer.seasonal_giveaways is
  'Seasonal giveaway configuration. Purchase entry is explicitly prohibited.';
commit;
