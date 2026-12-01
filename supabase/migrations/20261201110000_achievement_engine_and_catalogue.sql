begin;

-- Phase 2: replace the retired badge engine with a private, event-backed achievement system.
-- The legacy profile_badges rows are copied verbatim to a dedicated archive and are
-- deliberately not converted into new achievement awards.

create table snoozer.achievement_catalog (
  slug text primary key check (slug ~ '^[a-z0-9][a-z0-9-]{1,63}
  name text not null check (char_length(name) between 1 and 64),
  description text not null check (char_length(description) between 1 and 240),
  icon_key text not null check (icon_key ~ '^[a-z][a-z0-9-]{1,63}$'),
  category text not null check (category in (
    'identity','contribution','community','reach','activity','growth','seasonal','collectible'
  )),
  rarity text not null check (rarity in ('common','uncommon','rare','epic','legendary','mythic')),
  subject_scope text not null check (subject_scope in ('account','profile')),
  award_mode text not null check (award_mode in ('automatic','manual','event','cosmetic')),
  metric_key text,
  target_value bigint,
  window_days integer not null default 0 check (window_days between 0 and 365),
  is_shop_item boolean not null default false,
  shop_enabled boolean not null default false,
  enabled boolean not null default true,
  sort_order integer not null default 0,
  metadata jsonb not null default '{}'::jsonb
    check (jsonb_typeof(metadata) = 'object' and octet_length(metadata::text) <= 2048),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (
    (award_mode = 'automatic' and metric_key is not null and target_value > 0 and not is_shop_item)
    or
    (award_mode = 'cosmetic' and metric_key is null and target_value is null and is_shop_item)
    or
    (award_mode in ('manual','event') and metric_key is null and target_value is null and not is_shop_item)
  ),
  check (not shop_enabled or is_shop_item),
  check ((metric_key='window_views' and window_days between 1 and 365)
    or (metric_key is distinct from 'window_views' and window_days=0))
);
create index achievement_catalog_order
  on snoozer.achievement_catalog(enabled,category,sort_order,slug);
create index achievement_catalog_metric
  on snoozer.achievement_catalog(metric_key,subject_scope)
  where enabled and award_mode = 'automatic';

create table snoozer.achievement_legacy_awards (
  legacy_award_id uuid primary key,
  profile_id uuid not null,
  owner_id uuid not null references auth.users(id) on delete cascade,
  slug text not null,
  name text not null,
  description text not null,
  icon text not null,
  category text not null,
  rarity text not null,
  source text not null,
  awarded_by uuid references auth.users(id) on delete set null,
  award_reason text,
  awarded_at timestamptz not null,
  revoked_at timestamptz,
  is_public boolean not null,
  archived_at timestamptz not null default now()
);
create index achievement_legacy_awards_owner
  on snoozer.achievement_legacy_awards(owner_id,awarded_at desc);
insert into snoozer.achievement_legacy_awards(
  legacy_award_id,profile_id,owner_id,slug,name,description,icon,category,rarity,
  source,awarded_by,award_reason,awarded_at,revoked_at,is_public
)
select b.id,b.profile_id,p.owner_id,b.slug,b.name,b.description,b.icon,b.category,b.rarity,
  b.source,b.awarded_by,b.award_reason,b.awarded_at,b.revoked_at,b.is_public
from snoozer.profile_badges b
join snoozer.profiles p on p.id=b.profile_id
on conflict(legacy_award_id) do nothing;

create table snoozer.achievement_legacy_mappings (
  legacy_slug text primary key,
  replacement_slug text references snoozer.achievement_catalog(slug),
  decision text not null default 'pending'
    check (decision in ('pending','mapped','excluded')),
  decision_reason text,
  decided_by uuid references auth.users(id),
  decided_at timestamptz,
  check (
    (decision = 'mapped' and replacement_slug is not null)
    or (decision in ('pending','excluded') and replacement_slug is null)
  )
);
insert into snoozer.achievement_legacy_mappings(legacy_slug)
select slug from snoozer.badge_catalog
on conflict(legacy_slug) do nothing;

create table snoozer.achievement_events (
  id uuid primary key default gen_random_uuid(),
  event_key text not null unique check (char_length(event_key) between 1 and 200),
  owner_id uuid not null references auth.users(id) on delete cascade,
  profile_id uuid,
  event_type text not null check (event_type ~ '^[a-z][a-z0-9_.-]{2,79}$'),
  event_source text not null check (event_source in ('system','owner','event','shop')),
  quantity bigint not null default 1 check (quantity > 0),
  details jsonb not null default '{}'::jsonb
    check (jsonb_typeof(details) = 'object' and octet_length(details::text) <= 2048),
  occurred_at timestamptz not null default now(),
  created_at timestamptz not null default now(),
  foreign key (owner_id,profile_id)
    references snoozer.profiles(owner_id,id) on delete cascade
);
create index achievement_events_owner_recent
  on snoozer.achievement_events(owner_id,occurred_at desc);
create index achievement_events_profile_recent
  on snoozer.achievement_events(profile_id,occurred_at desc)
  where profile_id is not null;

create table snoozer.achievement_activity_days (
  owner_id uuid not null references auth.users(id) on delete cascade,
  activity_day date not null,
  last_seen_at timestamptz not null default now(),
  night_owl_utc boolean not null default false,
  primary key(owner_id,activity_day)
);
create index achievement_activity_recent
  on snoozer.achievement_activity_days(owner_id,activity_day desc);

create table snoozer.achievement_profile_stats (
  profile_id uuid primary key,
  owner_id uuid not null references auth.users(id) on delete cascade,
  total_views bigint not null default 0 check (total_views >= 0),
  total_clicks bigint not null default 0 check (total_clicks >= 0),
  updated_at timestamptz not null default now(),
  foreign key (owner_id,profile_id)
    references snoozer.profiles(owner_id,id) on delete cascade
);
create index achievement_profile_stats_owner
  on snoozer.achievement_profile_stats(owner_id,profile_id);

create table snoozer.achievement_profile_days (
  profile_id uuid not null,
  owner_id uuid not null references auth.users(id) on delete cascade,
  activity_day date not null,
  views integer not null default 0 check (views between 0 and 10000),
  clicks integer not null default 0 check (clicks between 0 and 10000),
  primary key(profile_id,activity_day),
  foreign key (owner_id,profile_id)
    references snoozer.profiles(owner_id,id) on delete cascade
);
create index achievement_profile_days_window
  on snoozer.achievement_profile_days(profile_id,activity_day desc);

-- Durable lifetime counters are separate from plan-retained analytics. The
-- daily table is intentionally limited to award windows and contains no visitor IDs.
insert into snoozer.achievement_profile_stats(profile_id,owner_id,total_views,total_clicks)
select p.id,p.owner_id,
  greatest(coalesce(l.total_views,0),coalesce(sum(d.views),0))::bigint,
  0::bigint
from snoozer.profiles p
left join snoozer.profile_view_leaderboard l on l.profile_id=p.id
left join snoozer.profile_view_days d on d.profile_id=p.id
group by p.id,p.owner_id,l.total_views
on conflict(profile_id) do nothing;

-- Only the last 60 days are backfilled for rolling-window achievements.
-- Click totals start at zero and accumulate from this migration forward: the
-- existing analytics retention is plan-limited and cannot prove lifetime clicks.
insert into snoozer.achievement_profile_days(profile_id,owner_id,activity_day,views,clicks)
select d.profile_id,p.owner_id,d.day,d.views,0
from snoozer.profile_view_days d
join snoozer.profiles p on p.id=d.profile_id
where d.day >= (now() at time zone 'UTC')::date-60
on conflict(profile_id,activity_day) do nothing;

create table snoozer.achievement_awards (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references auth.users(id) on delete cascade,
  profile_id uuid,
  achievement_slug text not null references snoozer.achievement_catalog(slug),
  award_source text not null check (award_source in ('automatic','owner','event','shop','legacy')),
  awarded_by uuid references auth.users(id) on delete set null,
  award_reason text check (award_reason is null or char_length(award_reason) between 8 and 500),
  source_event_id uuid references snoozer.achievement_events(id) on delete set null,
  is_public boolean not null default true,
  awarded_at timestamptz not null default now(),
  revoked_at timestamptz,
  revoked_by uuid references auth.users(id) on delete set null,
  revocation_reason text check (revocation_reason is null or char_length(revocation_reason) between 8 and 500),
  created_at timestamptz not null default now(),
  foreign key (owner_id,profile_id)
    references snoozer.profiles(owner_id,id) on delete cascade
);
create unique index achievement_awards_account_unique
  on snoozer.achievement_awards(owner_id,achievement_slug)
  where profile_id is null;
create unique index achievement_awards_profile_unique
  on snoozer.achievement_awards(owner_id,profile_id,achievement_slug)
  where profile_id is not null;
create index achievement_awards_public_profile
  on snoozer.achievement_awards(profile_id,awarded_at desc)
  where profile_id is not null and is_public and revoked_at is null;
create index achievement_awards_owner
  on snoozer.achievement_awards(owner_id,awarded_at desc);

create table snoozer.achievement_progress (
  owner_id uuid not null references auth.users(id) on delete cascade,
  profile_id uuid,
  achievement_slug text not null references snoozer.achievement_catalog(slug),
  current_value bigint not null default 0 check (current_value >= 0),
  target_value bigint not null check (target_value > 0),
  state text not null default 'locked'
    check (state in ('locked','in_progress','earned','revoked')),
  last_evaluated_at timestamptz not null default now(),
  earned_at timestamptz,
  foreign key (owner_id,profile_id)
    references snoozer.profiles(owner_id,id) on delete cascade
);
-- NULL account scope is enforced separately from non-NULL profile scope using
-- partial unique indexes, so account progress can have only one row per slug.
create unique index achievement_progress_account_unique
  on snoozer.achievement_progress(owner_id,achievement_slug)
  where profile_id is null;
create unique index achievement_progress_profile_unique
  on snoozer.achievement_progress(owner_id,profile_id,achievement_slug)
  where profile_id is not null;
create index achievement_progress_owner_state
  on snoozer.achievement_progress(owner_id,state,achievement_slug);

alter table snoozer.achievement_catalog enable row level security;
alter table snoozer.achievement_legacy_awards enable row level security;
alter table snoozer.achievement_legacy_mappings enable row level security;
alter table snoozer.achievement_events enable row level security;
alter table snoozer.achievement_activity_days enable row level security;
alter table snoozer.achievement_profile_stats enable row level security;
alter table snoozer.achievement_profile_days enable row level security;
alter table snoozer.achievement_awards enable row level security;
alter table snoozer.achievement_progress enable row level security;
revoke all on snoozer.achievement_catalog,snoozer.achievement_legacy_awards,
  snoozer.achievement_legacy_mappings,snoozer.achievement_events,
  snoozer.achievement_activity_days,snoozer.achievement_profile_stats,
  snoozer.achievement_profile_days,snoozer.achievement_awards,
  snoozer.achievement_progress from public,anon,authenticated,service_role;

-- The catalogue is seeded with Snoozer-specific criteria. Cosmetic-only entries
-- are purchase candidates but checkout remains disabled until the shop phase.
insert into snoozer.achievement_catalog(
  slug,name,description,icon_key,category,rarity,subject_scope,award_mode,
  metric_key,target_value,window_days,is_shop_item,shop_enabled,enabled,sort_order
) values
  ('first-impression','First Impression','Publish your first Snoozer profile.','badge-check','community','common','profile','automatic','profile_published',1,0,false,false,true,10),
  ('profile-complete','Portfolio Complete','Publish a complete profile with an avatar, a substantial bio, three visible links and one gallery item.','layout-dashboard','contribution','epic','profile','automatic','profile_complete',1,0,false,false,true,20),
  ('plug','The Plug','Add at least three visible links to your profile.','link','community','common','profile','automatic','visible_links',3,0,false,false,true,30),
  ('big-plug','The Big Plug','Build a profile with at least ten visible links.','network','community','rare','profile','automatic','visible_links',10,0,false,false,true,40),
  ('gallery-curator','Gallery Curator','Publish at least five approved gallery items.','images','contribution','uncommon','profile','automatic','gallery_items',5,0,false,false,true,50),

  ('first-250-views','First Wave','Reach 250 eligible profile views.','eye','reach','common','profile','automatic','profile_views',250,0,false,false,true,100),
  ('2-5k-views','Momentum','Reach 2,500 eligible profile views.','trending-up','reach','uncommon','profile','automatic','profile_views',2500,0,false,false,true,110),
  ('25k-views','Crowd Favourite','Reach 25,000 eligible profile views.','users','reach','rare','profile','automatic','profile_views',25000,0,false,false,true,120),
  ('250k-views','Profile Spotlight','Reach 250,000 eligible profile views.','sparkles','reach','epic','profile','automatic','profile_views',250000,0,false,false,true,130),
  ('million-views','Million Club','Reach one million eligible profile views.','crown','reach','legendary','profile','automatic','profile_views',1000000,0,false,false,true,140),
  ('first-100-clicks','Click Through','Receive 100 eligible profile link clicks.','mouse-pointer-click','reach','common','profile','automatic','profile_clicks',100,0,false,false,true,150),
  ('1k-clicks','Click Momentum','Receive 1,000 eligible profile link clicks.','mouse-pointer-click','reach','uncommon','profile','automatic','profile_clicks',1000,0,false,false,true,160),
  ('5k-clicks','Click Magnet','Receive 5,000 eligible profile link clicks.','mouse-pointer-click','reach','rare','profile','automatic','profile_clicks',5000,0,false,false,true,170),
  ('25k-clicks','Traffic Driver','Receive 25,000 eligible profile link clicks.','mouse-pointer-click','reach','epic','profile','automatic','profile_clicks',25000,0,false,false,true,180),
  ('100k-clicks','Click Legend','Receive 100,000 eligible profile link clicks.','mouse-pointer-click','reach','legendary','profile','automatic','profile_clicks',100000,0,false,false,true,190),
  ('viral-week','Viral Week','Reach 10,000 eligible profile views within a rolling seven-day window.','flame','reach','legendary','profile','automatic','window_views',10000,7,false,false,true,200),
  ('trendsetter-one','Trendsetter I','Reach 2,000 eligible profile views in a rolling 30-day window.','chart-no-axes-combined','growth','uncommon','profile','automatic','window_views',2000,30,false,false,true,210),
  ('trendsetter-two','Trendsetter II','Reach 10,000 eligible profile views in a rolling 30-day window.','chart-no-axes-combined','growth','epic','profile','automatic','window_views',10000,30,false,false,true,220),
  ('trendsetter-three','Trendsetter III','Reach 50,000 eligible profile views in a rolling 30-day window.','chart-no-axes-combined','growth','mythic','profile','automatic','window_views',50000,30,false,false,true,230),

  ('week-one','Seven Day Run','Stay active in Snoozer on seven consecutive UTC days.','calendar-check','activity','common','account','automatic','longest_activity_streak',7,0,false,false,true,300),
  ('fortnight-run','Two Week Run','Stay active in Snoozer on fourteen consecutive UTC days.','calendar-range','activity','uncommon','account','automatic','longest_activity_streak',14,0,false,false,true,310),
  ('month-run','Monthly Regular','Stay active in Snoozer on thirty consecutive UTC days.','calendar-days','activity','rare','account','automatic','longest_activity_streak',30,0,false,false,true,320),
  ('quarter-run','Quarter Century','Stay active in Snoozer on ninety consecutive UTC days.','calendar-clock','activity','epic','account','automatic','longest_activity_streak',90,0,false,false,true,330),
  ('half-year-run','Half-Year Habit','Stay active in Snoozer on 180 consecutive UTC days.','calendar-heart','activity','legendary','account','automatic','longest_activity_streak',180,0,false,false,true,340),
  ('year-run','Year of Snoozer','Stay active in Snoozer on 365 consecutive UTC days.','calendar-star','activity','mythic','account','automatic','longest_activity_streak',365,0,false,false,true,350),
  ('one-month-old','One Month In','Your Snoozer account has been active for at least thirty days.','calendar','activity','common','account','automatic','account_age_days',30,0,false,false,true,360),
  ('six-months-old','Six Month Club','Your Snoozer account has been active for at least 180 days.','calendar-check','activity','uncommon','account','automatic','account_age_days',180,0,false,false,true,370),
  ('one-year-old','First Anniversary','Your Snoozer account has been active for at least one year.','cake','activity','rare','account','automatic','account_age_days',365,0,false,false,true,380),
  ('two-years-old','Long Haul','Your Snoozer account has been active for at least two years.','hourglass','activity','epic','account','automatic','account_age_days',730,0,false,false,true,390),
  ('night-owl','Night Owl','Sign in during the 00:00–04:59 UTC window on five different days.','moon-star','activity','rare','account','automatic','night_owl_days',5,0,false,false,true,400),
  ('linked-accounts','Linked Up','Connect two supported external sign-in identities to your Snoozer account.','cable','community','uncommon','account','automatic','linked_accounts',2,0,false,false,true,410),
  ('social-butterfly','Social Butterfly','Connect all three supported external identity types: Google, Discord and Yapper.','users-round','community','epic','account','automatic','linked_accounts',3,0,false,false,true,420),
  ('trendsetter-referrals-one','Word Gets Around','Refer three verified members who keep their referral attribution.','user-plus','growth','uncommon','account','automatic','successful_referrals',3,0,false,false,true,430),
  ('trendsetter-referrals-two','Community Builder','Refer ten verified members who keep their referral attribution.','users','growth','rare','account','automatic','successful_referrals',10,0,false,false,true,440),
  ('trendsetter-referrals-three','Network Effect','Refer twenty-five verified members who keep their referral attribution.','network','growth','legendary','account','automatic','successful_referrals',25,0,false,false,true,450),
  ('premium-member','Premium Member','Hold an active paid Snoozer plan.','gem','identity','rare','account','automatic','premium_active',1,0,false,false,true,460),
  ('collector','Collector','Earn fifteen non-cosmetic Snoozer achievements.','trophy','growth','legendary','account','automatic','earned_achievement_count',15,0,false,false,true,470),

  ('owner','Owner','A platform Owner award.','crown','identity','mythic','account','manual',null,null,0,false,false,true,600),
  ('staff','Staff','A Snoozer staff award.','shield-check','identity','legendary','account','manual',null,null,0,false,false,true,610),
  ('appreciated','Appreciated','A personal recognition award from the Snoozer team.','heart-handshake','identity','rare','account','manual',null,null,0,false,false,true,620),
  ('verified','Verified','A manually reviewed Snoozer verification award.','badge-check','identity','legendary','account','manual',null,null,0,false,false,true,630),
  ('og','Original Member','An early community recognition award.','sunrise','identity','epic','account','manual',null,null,0,false,false,true,640),
  ('og-two','Original Member II','A second-generation early community recognition award.','sunrise','identity','legendary','account','manual',null,null,0,false,false,true,650),
  ('rare-find','Rare Find','A one-off recognition award.','gem','identity','mythic','account','manual',null,null,0,false,false,true,660),
  ('founder','Founder','A founding-team recognition award.','flag','identity','mythic','account','manual',null,null,0,false,false,true,670),
  ('early-access','Early Access','A limited early-access recognition award.','door-open','identity','epic','account','manual',null,null,0,false,false,true,680),
  ('beta-tester','Beta Tester','Helped test a Snoozer beta release.','flask-conical','contribution','rare','account','event',null,null,0,false,false,true,690),
  ('partner','Partner','An approved Snoozer partner recognition award.','handshake','identity','epic','account','manual',null,null,0,false,false,true,700),
  ('donor','Donor','A verified donation recognition award.','heart','identity','rare','account','manual',null,null,0,false,false,true,710),
  ('supporter','Supporter','A community support recognition award.','hand-heart','identity','uncommon','account','manual',null,null,0,false,false,true,720),
  ('booster','Booster','A verified community server booster recognition award.','zap','identity','rare','account','manual',null,null,0,false,false,true,730),
  ('pre-launch','Pre-Launch','Joined during the pre-launch access period.','rocket','identity','legendary','account','manual',null,null,0,false,false,true,740),

  ('bug-hunter','Bug Hunter','Reported a reproducible bug that was confirmed by the team.','bug','contribution','rare','account','event',null,null,0,false,false,true,800),
  ('bug-hunter-two','Bug Hunter II','Helped resolve multiple confirmed defects.','bug-off','contribution','epic','account','event',null,null,0,false,false,true,810),
  ('developer','Developer','Made an approved contribution to Snoozer development.','code','contribution','epic','account','event',null,null,0,false,false,true,820),
  ('editor','Editor','Helped improve official Snoozer content or documentation.','file-pen-line','contribution','rare','account','event',null,null,0,false,false,true,830),
  ('designer','Designer','Contributed approved visual design work.','palette','contribution','epic','account','event',null,null,0,false,false,true,840),
  ('artist','Artist','Contributed approved original artwork.','brush','contribution','epic','account','event',null,null,0,false,false,true,850),
  ('idea','Idea Maker','Submitted an idea selected for implementation.','lightbulb','contribution','rare','account','event',null,null,0,false,false,true,860),
  ('better-together','Better Together','Helped another creator or community member in an approved collaboration.','users-round','contribution','rare','account','event',null,null,0,false,false,true,870),
  ('completionist','Completionist','Completed an official Snoozer challenge or checklist.','list-checks','contribution','legendary','account','event',null,null,0,false,false,true,880),
  ('hall-of-fame','Hall of Fame','Selected for the Snoozer community Hall of Fame.','award','contribution','mythic','account','manual',null,null,0,false,false,true,890),

  ('guest-list','Guest List','Invited to an official Snoozer community event.','ticket','community','rare','account','event',null,null,0,false,false,true,920),
  ('was-there','Was There','Attended an official Snoozer community event.','calendar-check','community','rare','account','event',null,null,0,false,false,true,930),
  ('loved','Loved','Received an official community appreciation award.','heart','community','epic','account','event',null,null,0,false,false,true,940),
  ('adored','Adored','Received a second official community appreciation award.','heart-filled','community','legendary','account','event',null,null,0,false,false,true,950),
  ('romantic','Romantic','Received an official seasonal community award.','heart-handshake','seasonal','epic','account','event',null,null,0,false,false,true,960),
  ('wears-the-tag','Wears the Tag','Recognised for representing the Snoozer community.','tags','community','rare','account','event',null,null,0,false,false,true,970),
  ('survivor','Survivor','Completed an official community survival challenge.','shield','seasonal','epic','account','event',null,null,0,false,false,true,980),
  ('page-of-the-week','Page of the Week','Selected by Snoozer for the weekly profile spotlight.','calendar-star','growth','epic','profile','event',null,null,0,false,false,true,990),

  ('gifter-one','Gifter I','Recognised for sending a verified Snoozer gift.','gift','community','uncommon','account','event',null,null,0,false,false,true,1020),
  ('gifter-two','Gifter II','Recognised for sending multiple verified Snoozer gifts.','gift','community','rare','account','event',null,null,0,false,false,true,1030),
  ('gifter-three','Gifter III','Recognised for sustained verified gifting.','gift','community','legendary','account','event',null,null,0,false,false,true,1040),
  ('giver','Giver','Recognised for a verified community contribution.','hand-heart','community','epic','account','event',null,null,0,false,false,true,1050),

  ('rich','Rich','A purely cosmetic collectible.','coins','collectible','rare','account','cosmetic',null,null,0,true,false,true,1100),
  ('vampire','Vampire','A purely cosmetic collectible.','moon','collectible','epic','account','cosmetic',null,null,0,true,false,true,1110),
  ('ghost','Ghost','A purely cosmetic collectible.','ghost','collectible','uncommon','account','cosmetic',null,null,0,true,false,true,1120),
  ('fairy','Fairy','A purely cosmetic collectible.','sparkles','collectible','rare','account','cosmetic',null,null,0,true,false,true,1130),
  ('lover','Lover','A purely cosmetic collectible.','heart','collectible','rare','account','cosmetic',null,null,0,true,false,true,1140),
  ('trader','Trader','A purely cosmetic collectible.','arrow-left-right','collectible','rare','account','cosmetic',null,null,0,true,false,true,1150),
  ('mysterious','Mysterious','A purely cosmetic collectible.','eye-off','collectible','epic','account','cosmetic',null,null,0,true,false,true,1160),
  ('angel-number','Angel Number','A purely cosmetic collectible.','sparkle','collectible','rare','account','cosmetic',null,null,0,true,false,true,1170),
  ('lucky-number','Lucky Number','A purely cosmetic collectible.','clover','collectible','uncommon','account','cosmetic',null,null,0,true,false,true,1180),
  ('advent','Advent','A limited seasonal collectible.','calendar-heart','seasonal','epic','account','event',null,null,0,false,false,true,1190),
  ('season-sweep','Season Sweep','A limited seasonal event award.','trophy','seasonal','legendary','account','event',null,null,0,false,false,true,1200)
on conflict(slug) do update set
  name=excluded.name,
  description=excluded.description,
  icon_key=excluded.icon_key,
  category=excluded.category,
  rarity=excluded.rarity,
  subject_scope=excluded.subject_scope,
  award_mode=excluded.award_mode,
  metric_key=excluded.metric_key,
  target_value=excluded.target_value,
  window_days=excluded.window_days,
  is_shop_item=excluded.is_shop_item,
  enabled=excluded.enabled,
  sort_order=excluded.sort_order,
  updated_at=now();

create or replace function snoozer.achievement_longest_activity_streak(p_owner uuid)
returns bigint
language sql
stable
security definer
set search_path = ''
as $function$
  select coalesce(max(streak_length),0)::bigint
  from (
    select count(*)::bigint as streak_length
    from (
      select activity_day,
        activity_day - (row_number() over(order by activity_day))::integer as streak_group
      from snoozer.achievement_activity_days
      where owner_id=p_owner
    ) days
    group by streak_group
  ) streaks
$function$;

create or replace function snoozer.achievement_metric_value(
  p_owner uuid,
  p_profile uuid,
  p_metric_key text,
  p_window_days integer default 0
)
returns bigint
language plpgsql
stable
security definer
set search_path = ''
as $function$
declare value bigint := 0;
begin
  if p_owner is null or p_metric_key is null then return 0; end if;

  if p_metric_key='account_age_days' then
    select greatest(floor(extract(epoch from (now()-u.created_at))/86400),0)::bigint
      into value from auth.users u where u.id=p_owner;
  elsif p_metric_key='activity_days' then
    select count(*)::bigint into value
      from snoozer.achievement_activity_days d where d.owner_id=p_owner;
  elsif p_metric_key='longest_activity_streak' then
    value:=snoozer.achievement_longest_activity_streak(p_owner);
  elsif p_metric_key='night_owl_days' then
    select count(*)::bigint into value
      from snoozer.achievement_activity_days d
      where d.owner_id=p_owner and d.night_owl_utc;
  elsif p_metric_key='linked_accounts' then
    select (
      select count(*)::bigint from (
        select i.provider
        from auth.identities i
        where i.user_id=p_owner and i.provider in ('google','discord')
        group by i.provider
        union
        select 'yapper'
        from snoozer.yapper_auth_identities y
        where y.user_id=p_owner
      ) linked
    ) into value;
  elsif p_metric_key='successful_referrals' then
    select count(*)::bigint into value
    from snoozer.referral_attributions r
    join auth.users referred on referred.id=r.member_id and referred.email_confirmed_at is not null
    where r.referrer_id=p_owner and r.withdrawn_at is null;
  elsif p_metric_key='premium_active' then
    select case
      when not exists(select 1 from snoozer.platform_owners o where o.owner_id=p_owner)
        and (e.plan).plan in ('plus','pro','studio') then 1
      else 0
    end into value from snoozer.effective_plan(p_owner) e;
  elsif p_metric_key='earned_achievement_count' then
    select count(*)::bigint into value
    from snoozer.achievement_awards a
    join snoozer.achievement_catalog c on c.slug=a.achievement_slug
    where a.owner_id=p_owner and a.revoked_at is null
      and c.award_mode <> 'cosmetic' and a.achievement_slug <> 'collector';
  else
    if p_profile is null or not exists (
      select 1 from snoozer.profiles p where p.id=p_profile and p.owner_id=p_owner
    ) then return 0; end if;

    if p_metric_key='profile_published' then
      select case when p.published_revision is not null then 1 else 0 end
        into value from snoozer.profiles p where p.id=p_profile and p.owner_id=p_owner;
    elsif p_metric_key='profile_views' then
      select coalesce(m.total_views,0) into value
        from snoozer.achievement_profile_stats m where m.profile_id=p_profile and m.owner_id=p_owner;
    elsif p_metric_key='profile_clicks' then
      select coalesce(m.total_clicks,0) into value
        from snoozer.achievement_profile_stats m where m.profile_id=p_profile and m.owner_id=p_owner;
    elsif p_metric_key='window_views' then
      select coalesce(sum(d.views),0)::bigint into value
        from snoozer.achievement_profile_days d
        where d.profile_id=p_profile and d.owner_id=p_owner
          and d.activity_day >= (now() at time zone 'UTC')::date - greatest(p_window_days-1,0)
          and d.activity_day <= (now() at time zone 'UTC')::date;
    elsif p_metric_key='visible_links' then
      select count(*)::bigint into value
        from snoozer.links l
        where l.profile_id=p_profile and l.owner_id=p_owner and not l.hidden;
    elsif p_metric_key='gallery_items' then
      select count(*)::bigint into value
        from snoozer.gallery_items g
        where g.profile_id=p_profile and g.owner_id=p_owner
          and g.position is not null and g.blocked_at is null;
    elsif p_metric_key='profile_complete' then
      select case when p.published_revision is not null
        and p.avatar is not null
        and char_length(btrim(p.bio)) >= 40
        and (select count(*) from snoozer.links l
          where l.profile_id=p.id and l.owner_id=p_owner and not l.hidden) >= 3
        and exists(select 1 from snoozer.gallery_items g
          where g.profile_id=p.id and g.owner_id=p_owner
            and g.position is not null and g.blocked_at is null)
        then 1 else 0 end
      into value from snoozer.profiles p where p.id=p_profile and p.owner_id=p_owner;
    end if;
  end if;

  return coalesce(value,0);
end
$function$;

create or replace function snoozer.refresh_achievements(p_owner uuid,p_profile uuid default null)
returns integer
language plpgsql
security definer
set search_path = ''
as $function$
declare
  definition record;
  current_value bigint;
  award_id uuid;
  award_state text;
  changed integer := 0;
begin
  if p_owner is null or not exists(select 1 from auth.users u where u.id=p_owner) then
    return 0;
  end if;
  if p_profile is not null and not exists(
    select 1 from snoozer.profiles p where p.id=p_profile and p.owner_id=p_owner
  ) then
    return 0;
  end if;

  for definition in
    select * from snoozer.achievement_catalog c
    where c.enabled and c.award_mode='automatic'
      and (c.subject_scope='account' or (c.subject_scope='profile' and p_profile is not null))
    order by c.sort_order,c.slug
  loop
    current_value:=snoozer.achievement_metric_value(
      p_owner,p_profile,definition.metric_key,definition.window_days
    );
    award_id:=null;
    award_state:=null;

    if current_value >= definition.target_value then
      if definition.subject_scope='account' then
        insert into snoozer.achievement_awards(
          owner_id,profile_id,achievement_slug,award_source,is_public
        ) values (p_owner,null,definition.slug,'automatic',true)
        on conflict (owner_id,achievement_slug) where profile_id is null do nothing
        returning id into award_id;

        if award_id is not null then
          insert into snoozer.achievement_events(
            event_key,owner_id,event_type,event_source,details
          ) values (
            'automatic-award:'||p_owner::text||':'||definition.slug,
            p_owner,'achievement.awarded','system',
            jsonb_build_object('slug',definition.slug,'scope','account','value',current_value)
          ) on conflict(event_key) do nothing;
          changed:=changed+1;
        end if;

        select case when a.revoked_at is null then 'earned' else 'revoked' end
          into award_state
        from snoozer.achievement_awards a
        where a.owner_id=p_owner and a.profile_id is null and a.achievement_slug=definition.slug;
        insert into snoozer.achievement_progress(
          owner_id,profile_id,achievement_slug,current_value,target_value,state,earned_at
        ) values (
          p_owner,null,definition.slug,current_value,definition.target_value,
          coalesce(award_state,'earned'),now()
        )
        on conflict (owner_id,achievement_slug) where profile_id is null
        do update set current_value=excluded.current_value,target_value=excluded.target_value,
          state=excluded.state,last_evaluated_at=now(),
          earned_at=coalesce(snoozer.achievement_progress.earned_at,excluded.earned_at);
      else
        insert into snoozer.achievement_awards(
          owner_id,profile_id,achievement_slug,award_source,is_public
        ) values (p_owner,p_profile,definition.slug,'automatic',true)
        on conflict (owner_id,profile_id,achievement_slug) where profile_id is not null do nothing
        returning id into award_id;

        if award_id is not null then
          insert into snoozer.achievement_events(
            event_key,owner_id,profile_id,event_type,event_source,details
          ) values (
            'automatic-award:'||p_owner::text||':'||p_profile::text||':'||definition.slug,
            p_owner,p_profile,'achievement.awarded','system',
            jsonb_build_object('slug',definition.slug,'scope','profile','value',current_value)
          ) on conflict(event_key) do nothing;
          changed:=changed+1;
        end if;

        select case when a.revoked_at is null then 'earned' else 'revoked' end
          into award_state
        from snoozer.achievement_awards a
        where a.owner_id=p_owner and a.profile_id=p_profile and a.achievement_slug=definition.slug;
        insert into snoozer.achievement_progress(
          owner_id,profile_id,achievement_slug,current_value,target_value,state,earned_at
        ) values (
          p_owner,p_profile,definition.slug,current_value,definition.target_value,
          coalesce(award_state,'earned'),now()
        )
        on conflict (owner_id,profile_id,achievement_slug) where profile_id is not null
        do update set current_value=excluded.current_value,target_value=excluded.target_value,
          state=excluded.state,last_evaluated_at=now(),
          earned_at=coalesce(snoozer.achievement_progress.earned_at,excluded.earned_at);
      end if;
    else
      if definition.subject_scope='account' then
        select case when a.revoked_at is null then 'earned' else 'revoked' end
          into award_state
        from snoozer.achievement_awards a
        where a.owner_id=p_owner and a.profile_id is null and a.achievement_slug=definition.slug;
        insert into snoozer.achievement_progress(
          owner_id,profile_id,achievement_slug,current_value,target_value,state
        ) values (
          p_owner,null,definition.slug,current_value,definition.target_value,
          coalesce(award_state,case when current_value>0 then 'in_progress' else 'locked' end)
        )
        on conflict (owner_id,achievement_slug) where profile_id is null
        do update set current_value=excluded.current_value,target_value=excluded.target_value,
          state=excluded.state,last_evaluated_at=now();
      else
        select case when a.revoked_at is null then 'earned' else 'revoked' end
          into award_state
        from snoozer.achievement_awards a
        where a.owner_id=p_owner and a.profile_id=p_profile and a.achievement_slug=definition.slug;
        insert into snoozer.achievement_progress(
          owner_id,profile_id,achievement_slug,current_value,target_value,state
        ) values (
          p_owner,p_profile,definition.slug,current_value,definition.target_value,
          coalesce(award_state,case when current_value>0 then 'in_progress' else 'locked' end)
        )
        on conflict (owner_id,profile_id,achievement_slug) where profile_id is not null
        do update set current_value=excluded.current_value,target_value=excluded.target_value,
          state=excluded.state,last_evaluated_at=now();
      end if;
    end if;
  end loop;

  return changed;
end
$function$;

create or replace function public.record_my_achievement_activity()
returns jsonb
language plpgsql
security definer
set search_path = ''
as $function$
declare
  actor uuid:=snoozer.verified_user();
  utc_now timestamptz:=now();
  utc_day date:=(now() at time zone 'UTC')::date;
  night_owl boolean:=(extract(hour from now() at time zone 'UTC') between 0 and 4);
  had_activity_day boolean:=false;
  already_night_owl boolean:=false;
  streak bigint;
begin
  select d.night_owl_utc into already_night_owl
  from snoozer.achievement_activity_days d
  where d.owner_id=actor and d.activity_day=utc_day;
  had_activity_day:=found;

  insert into snoozer.achievement_activity_days(owner_id,activity_day,last_seen_at,night_owl_utc)
  values(actor,utc_day,utc_now,night_owl)
  on conflict(owner_id,activity_day) do update
    set last_seen_at=greatest(snoozer.achievement_activity_days.last_seen_at,excluded.last_seen_at),
        night_owl_utc=snoozer.achievement_activity_days.night_owl_utc or excluded.night_owl_utc;

  insert into snoozer.achievement_events(event_key,owner_id,event_type,event_source,details,occurred_at)
  values(
    'activity:'||actor::text||':'||utc_day::text,
    actor,'activity.day_recorded','system',
    jsonb_build_object('night_owl_utc',night_owl),utc_now
  ) on conflict(event_key) do nothing;

  -- Recalculate account achievements only on a newly recorded UTC day or when
  -- today's first late-night activity is observed; repeated same-day logins do no work.
  if not had_activity_day or (night_owl and not coalesce(already_night_owl,false)) then
    perform snoozer.refresh_achievements(actor,null);
  end if;

  streak:=snoozer.achievement_longest_activity_streak(actor);
  return jsonb_build_object('activityDay',utc_day,'longestStreak',streak);
end
$function$;

create or replace function public.get_my_achievements(p_profile uuid default null)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $function$
declare
  actor uuid:=snoozer.verified_user();
  target uuid;
begin
  if p_profile is null then
    select p.id into target from snoozer.profiles p
    where p.owner_id=actor order by p.created_at,p.id limit 1;
  else
    select p.id into target from snoozer.profiles p
    where p.owner_id=actor and p.id=p_profile;
    if target is null then
      raise exception 'Profile not found' using errcode='P0002';
    end if;
  end if;

  if target is not null then perform snoozer.refresh_achievements(actor,target); end if;
  perform snoozer.refresh_achievements(actor,null);

  return jsonb_build_object(
    'profileId',target,
    'account',jsonb_build_object(
      'catalogue',coalesce((
        select jsonb_agg(jsonb_build_object(
          'slug',c.slug,'name',c.name,'description',c.description,'iconKey',c.icon_key,
          'category',c.category,'rarity',c.rarity,'awardMode',c.award_mode,
          'isShopItem',c.is_shop_item,'shopEnabled',c.shop_enabled,
          'target',c.target_value,'progress',coalesce(g.current_value,0),
          'state',coalesce((
            select case when a.revoked_at is null then 'earned' else 'revoked' end
            from snoozer.achievement_awards a
            where a.owner_id=actor and a.profile_id is null and a.achievement_slug=c.slug
          ),g.state,'locked'),
          'earnedAt',coalesce(g.earned_at,(
            select a.awarded_at from snoozer.achievement_awards a
            where a.owner_id=actor and a.profile_id is null and a.achievement_slug=c.slug
          ))
        ) order by c.sort_order,c.name)
        from snoozer.achievement_catalog c
        left join snoozer.achievement_progress g
          on g.owner_id=actor and g.profile_id is null and g.achievement_slug=c.slug
        where c.enabled and c.subject_scope='account'
      ),'[]'::jsonb),
      'awards',coalesce((
        select jsonb_agg(jsonb_build_object(
          'id',a.id,'slug',a.achievement_slug,'awardedAt',a.awarded_at,
          'source',a.award_source,'reason',a.award_reason,'isPublic',a.is_public
        ) order by a.awarded_at desc)
        from snoozer.achievement_awards a
        where a.owner_id=actor and a.profile_id is null and a.revoked_at is null
      ),'[]'::jsonb)
    ),
    'profile',jsonb_build_object(
      'catalogue',coalesce((
        select jsonb_agg(jsonb_build_object(
          'slug',c.slug,'name',c.name,'description',c.description,'iconKey',c.icon_key,
          'category',c.category,'rarity',c.rarity,'awardMode',c.award_mode,
          'isShopItem',c.is_shop_item,'shopEnabled',c.shop_enabled,
          'target',c.target_value,'progress',coalesce(g.current_value,0),
          'state',coalesce((
            select case when a.revoked_at is null then 'earned' else 'revoked' end
            from snoozer.achievement_awards a
            where a.owner_id=actor and a.profile_id=target and a.achievement_slug=c.slug
          ),g.state,'locked'),
          'earnedAt',coalesce(g.earned_at,(
            select a.awarded_at from snoozer.achievement_awards a
            where a.owner_id=actor and a.profile_id=target and a.achievement_slug=c.slug
          ))
        ) order by c.sort_order,c.name)
        from snoozer.achievement_catalog c
        left join snoozer.achievement_progress g
          on g.owner_id=actor and g.profile_id=target and g.achievement_slug=c.slug
        where c.enabled and c.subject_scope='profile' and target is not null
      ),'[]'::jsonb),
      'awards',coalesce((
        select jsonb_agg(jsonb_build_object(
          'id',a.id,'slug',a.achievement_slug,'awardedAt',a.awarded_at,
          'source',a.award_source,'reason',a.award_reason,'isPublic',a.is_public
        ) order by a.awarded_at desc)
        from snoozer.achievement_awards a
        where a.owner_id=actor and a.profile_id=target and a.revoked_at is null
      ),'[]'::jsonb)
    )
  );
end
$function$;

create or replace function public.get_public_profile_achievements(p_username text)
returns jsonb
language sql
stable
security definer
set search_path = ''
as $function$
  select coalesce(jsonb_agg(jsonb_build_object(
    'slug',a.achievement_slug,'name',c.name,'description',c.description,
    'iconKey',c.icon_key,'category',c.category,'rarity',c.rarity,
    'awardedAt',a.awarded_at
  ) order by c.sort_order,a.awarded_at,a.achievement_slug),'[]'::jsonb)
  from snoozer.profiles p
  join snoozer.achievement_awards a on a.owner_id=p.owner_id
    and (a.profile_id is null or a.profile_id=p.id)
  join snoozer.achievement_catalog c on c.slug=a.achievement_slug and c.enabled
  where p.username=public.resolve_public_address(p_username)
    and p.published_revision is not null
    and not snoozer.public_profile_blocked(p.id,p.owner_id)
    and a.is_public and a.revoked_at is null
$function$;

create or replace function public.owner_award_achievement(
  p_owner uuid,p_profile uuid,p_slug text,p_reason text
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $function$
declare
  actor uuid:=snoozer.admin_actor(true);
  definition snoozer.achievement_catalog;
  award_id uuid;
begin
  if p_owner is null or p_slug is null
    or length(btrim(coalesce(p_reason,''))) not between 8 and 500 then
    raise exception 'A target, achievement and reason are required' using errcode='22023';
  end if;
  select * into definition from snoozer.achievement_catalog c
    where c.slug=p_slug and c.enabled and c.award_mode in ('manual','event');
  if not found then
    raise exception 'This achievement is not available for manual award' using errcode='22023';
  end if;
  if not exists(select 1 from auth.users u where u.id=p_owner and u.email_confirmed_at is not null) then
    raise exception 'Verified account required' using errcode='P0002';
  end if;
  if definition.subject_scope='profile' then
    if p_profile is null or not exists(
      select 1 from snoozer.profiles p where p.id=p_profile and p.owner_id=p_owner
    ) then raise exception 'Target profile not found' using errcode='P0002'; end if;
  elsif p_profile is not null then
    raise exception 'Account awards must not include a profile' using errcode='22023';
  end if;

  if definition.subject_scope='account' then
    insert into snoozer.achievement_awards(
      owner_id,profile_id,achievement_slug,award_source,awarded_by,award_reason,is_public
    ) values(
      p_owner,null,p_slug,
      case when definition.award_mode='event' then 'event' else 'owner' end,
      actor,btrim(p_reason),true
    )
    on conflict(owner_id,achievement_slug) where profile_id is null
    do update set award_source=excluded.award_source,awarded_by=excluded.awarded_by,
      award_reason=excluded.award_reason,awarded_at=now(),revoked_at=null,
      revoked_by=null,revocation_reason=null
    returning id into award_id;
  else
    insert into snoozer.achievement_awards(
      owner_id,profile_id,achievement_slug,award_source,awarded_by,award_reason,is_public
    ) values(
      p_owner,p_profile,p_slug,
      case when definition.award_mode='event' then 'event' else 'owner' end,
      actor,btrim(p_reason),true
    )
    on conflict(owner_id,profile_id,achievement_slug) where profile_id is not null
    do update set award_source=excluded.award_source,awarded_by=excluded.awarded_by,
      award_reason=excluded.award_reason,awarded_at=now(),revoked_at=null,
      revoked_by=null,revocation_reason=null
    returning id into award_id;
  end if;

  insert into snoozer.achievement_events(
    event_key,owner_id,profile_id,event_type,event_source,details
  ) values (
    'owner-award:'||award_id::text||':'||gen_random_uuid()::text,
    p_owner,p_profile,'achievement.awarded','owner',
    jsonb_build_object('slug',p_slug,'actor_id',actor,'reason',btrim(p_reason))
  ) on conflict(event_key) do nothing;

  insert into snoozer.admin_audit_events(actor_id,target_id,action,reason,details)
  values(actor,p_owner,'achievement.award',btrim(p_reason),
    jsonb_build_object('achievement_id',award_id,'slug',p_slug,'profile_id',p_profile));
  return award_id;
end
$function$;

create or replace function public.record_achievement_event(
  p_event_key text,
  p_owner uuid,
  p_profile uuid,
  p_event_type text,
  p_event_source text,
  p_quantity bigint default 1,
  p_details jsonb default '{}'::jsonb,
  p_occurred_at timestamptz default now()
)
returns boolean
language plpgsql
security definer
set search_path = ''
as $function$
declare inserted_rows integer;
begin
  if coalesce(auth.jwt()->>'role','') is distinct from 'service_role' then
    raise exception 'Service role required' using errcode='42501';
  end if;
  if p_event_key is null or char_length(p_event_key) not between 1 and 200
    or p_owner is null or p_event_type is null
    or p_event_type not in (
      'gift.sent','gift.received','donation.verified','referral.accepted',
      'community.event.invited','community.event.attended','community.event.won',
      'contribution.approved','bug.confirmed','profile.spotlight.selected',
      'seasonal.reward.granted','cosmetic.purchased','cosmetic.gifted'
    )
    or p_event_source is null or p_event_source not in ('system','event','shop')
    or p_quantity is null or p_quantity<1 or p_quantity>1000000
    or p_details is null or jsonb_typeof(p_details)<>'object'
    or octet_length(p_details::text)>2048
    or p_occurred_at is null
    or p_occurred_at>now()+interval '1 day'
    or p_occurred_at<now()-interval '730 days' then
    raise exception 'Invalid achievement event' using errcode='22023';
  end if;
  if not exists(
    select 1 from auth.users u where u.id=p_owner and u.email_confirmed_at is not null
  ) then
    raise exception 'Verified account required' using errcode='42501';
  end if;
  if p_profile is not null and not exists(
    select 1 from snoozer.profiles p where p.id=p_profile and p.owner_id=p_owner
  ) then
    raise exception 'Profile not found' using errcode='P0002';
  end if;

  insert into snoozer.achievement_events(
    event_key,owner_id,profile_id,event_type,event_source,quantity,details,occurred_at
  ) values(
    p_event_key,p_owner,p_profile,p_event_type,p_event_source,p_quantity,p_details,p_occurred_at
  ) on conflict(event_key) do nothing;
  get diagnostics inserted_rows=row_count;
  return inserted_rows=1;
end
$function$;

create or replace function public.owner_revoke_achievement(p_award uuid,p_reason text)
returns boolean
language plpgsql
security definer
set search_path = ''
as $function$
declare
  actor uuid:=snoozer.admin_actor(true);
  award snoozer.achievement_awards;
begin
  if p_award is null or length(btrim(coalesce(p_reason,''))) not between 8 and 500 then
    raise exception 'A reason is required' using errcode='22023';
  end if;
  update snoozer.achievement_awards a
    set revoked_at=now(),revoked_by=actor,revocation_reason=btrim(p_reason)
    where a.id=p_award and a.revoked_at is null
    returning a.* into award;
  if not found then return false; end if;

  insert into snoozer.achievement_events(
    event_key,owner_id,profile_id,event_type,event_source,details
  ) values (
    'owner-revoke:'||award.id::text||':'||gen_random_uuid()::text,
    award.owner_id,award.profile_id,'achievement.revoked','owner',
    jsonb_build_object('slug',award.achievement_slug,'actor_id',actor,'reason',btrim(p_reason))
  );

  insert into snoozer.admin_audit_events(actor_id,target_id,action,reason,details)
  values(actor,award.owner_id,'achievement.revoke',btrim(p_reason),
    jsonb_build_object('achievement_id',award.id,'slug',award.achievement_slug,'profile_id',award.profile_id));
  return true;
end
$function$;

-- Aggregate only verified, deduplicated analytics deltas. This trigger does not
-- store browser hashes, visitor IDs, URLs or per-view raw events.
create or replace function snoozer.capture_achievement_profile_metrics()
returns trigger
language plpgsql
security definer
set search_path = ''
as $function$
declare
  profile_owner uuid;
  delta_views bigint;
  delta_clicks bigint;
begin
  select p.owner_id into profile_owner
  from snoozer.profiles p where p.id=new.profile_id;
  if profile_owner is null then return new; end if;

  if tg_op='INSERT' then
    delta_views:=new.views;
    delta_clicks:=new.clicks;
  else
    delta_views:=greatest(new.views-old.views,0);
    delta_clicks:=greatest(new.clicks-old.clicks,0);
  end if;

  if delta_views=0 and delta_clicks=0 then return new; end if;

  -- Write daily data first so the lifetime-statistics trigger can evaluate
  -- rolling seven/30-day milestones using this event's already-deduplicated delta.
  insert into snoozer.achievement_profile_days(
    profile_id,owner_id,activity_day,views,clicks
  ) values(profile_owner,new.profile_id,new.day,delta_views::integer,delta_clicks::integer)
  on conflict(profile_id,activity_day) do update set
    views=least(10000,snoozer.achievement_profile_days.views+excluded.views),
    clicks=least(10000,snoozer.achievement_profile_days.clicks+excluded.clicks);

  insert into snoozer.achievement_profile_stats(
    profile_id,owner_id,total_views,total_clicks,updated_at
  ) values(profile_owner,new.profile_id,delta_views,delta_clicks,now())
  on conflict(profile_id) do update set
    total_views=snoozer.achievement_profile_stats.total_views+excluded.total_views,
    total_clicks=snoozer.achievement_profile_stats.total_clicks+excluded.total_clicks,
    updated_at=now();

  -- Keep enough daily data for 30-day rolling creator-growth rules.
  if tg_op='INSERT' then
    delete from snoozer.achievement_profile_days d
    where d.profile_id=new.profile_id
      and d.activity_day < (now() at time zone 'UTC')::date-60;
  end if;
  return new;
end
$function$;

create trigger achievement_profile_analytics_capture
after insert or update of views,clicks on snoozer.profile_view_days
for each row execute function snoozer.capture_achievement_profile_metrics();

create or replace function snoozer.refresh_achievement_thresholds()
returns trigger
language plpgsql
security definer
set search_path = ''
as $function$
declare
  threshold_reached boolean;
begin
  select exists (
    select 1
    from snoozer.achievement_catalog c
    where c.enabled
      and c.award_mode='automatic'
      and c.subject_scope='profile'
      and c.metric_key in ('profile_views','profile_clicks','window_views')
      and (
        (c.metric_key='profile_views' and new.total_views>=c.target_value)
        or (c.metric_key='profile_clicks' and new.total_clicks>=c.target_value)
        or (
          c.metric_key='window_views'
          and (
            select coalesce(sum(d.views),0)
            from snoozer.achievement_profile_days d
            where d.profile_id=new.profile_id
              and d.owner_id=new.owner_id
              and d.activity_day >= (now() at time zone 'UTC')::date-c.window_days+1
              and d.activity_day <= (now() at time zone 'UTC')::date
          ) >= c.target_value
        )
      )
      and not exists (
        select 1
        from snoozer.achievement_awards a
        where a.owner_id=new.owner_id
          and a.profile_id=new.profile_id
          and a.achievement_slug=c.slug
      )
  ) into threshold_reached;

  if threshold_reached then
    perform snoozer.refresh_achievements(new.owner_id,new.profile_id);
  end if;
  return new;
end
$function$;

create trigger achievement_stats_threshold_refresh
after insert or update of total_views,total_clicks on snoozer.achievement_profile_stats
for each row execute function snoozer.refresh_achievement_thresholds();

create or replace function snoozer.refresh_profile_achievements_on_publication()
returns trigger
language plpgsql
security definer
set search_path = ''
as $function$
begin
  if new.published_revision is not null
    and new.published_revision is distinct from old.published_revision then
    perform snoozer.refresh_achievements(new.owner_id,new.id);
  end if;
  return new;
end
$function$;

create trigger achievement_profile_publish_refresh
after update of published_revision on snoozer.profiles
for each row
when (new.published_revision is not null and new.published_revision is distinct from old.published_revision)
execute function snoozer.refresh_profile_achievements_on_publication();

create or replace function snoozer.refresh_referral_achievement_owner()
returns trigger
language plpgsql
security definer
set search_path = ''
as $function$
declare target_owner uuid;
begin
  if tg_op='UPDATE' and old.referrer_id is not null
    and old.referrer_id is distinct from new.referrer_id then
    perform snoozer.refresh_achievements(old.referrer_id,null);
  end if;
  target_owner:=case when tg_op='DELETE' then old.referrer_id else new.referrer_id end;
  if target_owner is not null then
    perform snoozer.refresh_achievements(target_owner,null);
  end if;
  if tg_op='DELETE' then return old; else return new; end if;
end
$function$;

create trigger achievement_referral_attribution_refresh
after insert or update of referrer_id,withdrawn_at on snoozer.referral_attributions
for each row execute function snoozer.refresh_referral_achievement_owner();

create or replace function snoozer.refresh_plan_achievement_owner()
returns trigger
language plpgsql
security definer
set search_path = ''
as $function$
declare target_owner uuid;
begin
  target_owner:=case when tg_op='DELETE' then old.owner_id else new.owner_id end;
  if target_owner is not null then
    perform snoozer.refresh_achievements(target_owner,null);
  end if;
  if tg_op='DELETE' then return old; else return new; end if;
end
$function$;

create trigger achievement_plan_entitlement_refresh
after insert or update of owner_id,plan,plan_version,starts_at,revoked_at,expires_at on snoozer.entitlement_grants
for each row execute function snoozer.refresh_plan_achievement_owner();

revoke all on function snoozer.achievement_longest_activity_streak(uuid),
  snoozer.achievement_metric_value(uuid,uuid,text,integer),
  snoozer.refresh_achievements(uuid,uuid),
  snoozer.capture_achievement_profile_metrics(),
  snoozer.refresh_achievement_thresholds(),
  snoozer.refresh_profile_achievements_on_publication(),
  snoozer.refresh_referral_achievement_owner(),
  snoozer.refresh_plan_achievement_owner()
  from public,anon,authenticated,service_role;
revoke all on function public.record_my_achievement_activity(),
  public.get_my_achievements(uuid),
  public.get_public_profile_achievements(text),
  public.owner_award_achievement(uuid,uuid,text,text),
  public.owner_revoke_achievement(uuid,text),
  public.record_achievement_event(text,uuid,uuid,text,text,bigint,jsonb,timestamptz)
  from public,anon,authenticated,service_role;
grant execute on function public.record_my_achievement_activity(),
  public.get_my_achievements(uuid) to authenticated;
grant execute on function public.get_public_profile_achievements(text) to anon,authenticated;
grant execute on function public.owner_award_achievement(uuid,uuid,text,text),
  public.owner_revoke_achievement(uuid,text) to authenticated;

grant execute on function public.record_achievement_event(text,uuid,uuid,text,text,bigint,jsonb,timestamptz)
  to service_role;

-- Re-evaluate current Snoozer facts against the new criteria. This is a
-- fresh achievement evaluation, not a conversion of any legacy badge row.
do $block$
declare
  account record;
  profile record;
begin
  for account in
    select u.id from auth.users u where u.email_confirmed_at is not null
  loop
    for profile in
      select p.id from snoozer.profiles p where p.owner_id=account.id
    loop
      perform snoozer.refresh_achievements(account.id,profile.id);
    end loop;
    perform snoozer.refresh_achievements(account.id,null);
  end loop;
end
$block$;

comment on table snoozer.achievement_catalog is
  'Private replacement catalogue. Cosmetic shop candidates are not purchasable until shop_enabled is deliberately activated.';
comment on table snoozer.achievement_awards is
  'Permanent award ledger for the replacement achievement programme; revoke fields preserve corrections and audit history.';
comment on table snoozer.achievement_events is
  'Append-only, deduplicated achievement event journal. No raw profile visitor or browser identity data is stored.';
comment on table snoozer.achievement_legacy_awards is
  'Verbatim private archive of legacy official badge awards. These rows are not converted into replacement achievements automatically.';

commit;
),
  name text not null check (char_length(name) between 1 and 64),
  description text not null check (char_length(description) between 1 and 240),
  icon_key text not null check (icon_key ~ '^[a-z][a-z0-9-]{1,63}$'),
  category text not null check (category in (
    'identity','contribution','community','reach','activity','growth','seasonal','collectible'
  )),
  rarity text not null check (rarity in ('common','uncommon','rare','epic','legendary','mythic')),
  subject_scope text not null check (subject_scope in ('account','profile')),
  award_mode text not null check (award_mode in ('automatic','manual','event','cosmetic')),
  metric_key text,
  target_value bigint,
  window_days integer not null default 0 check (window_days between 0 and 365),
  is_shop_item boolean not null default false,
  shop_enabled boolean not null default false,
  enabled boolean not null default true,
  sort_order integer not null default 0,
  metadata jsonb not null default '{}'::jsonb
    check (jsonb_typeof(metadata) = 'object' and octet_length(metadata::text) <= 2048),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (
    (award_mode = 'automatic' and metric_key is not null and target_value > 0 and not is_shop_item)
    or
    (award_mode = 'cosmetic' and metric_key is null and target_value is null and is_shop_item)
    or
    (award_mode in ('manual','event') and metric_key is null and target_value is null and not is_shop_item)
  ),
  check (not shop_enabled or is_shop_item),
  check ((metric_key='window_views' and window_days between 1 and 365)
    or (metric_key is distinct from 'window_views' and window_days=0))
);
create index achievement_catalog_order
  on snoozer.achievement_catalog(enabled,category,sort_order,slug);
create index achievement_catalog_metric
  on snoozer.achievement_catalog(metric_key,subject_scope)
  where enabled and award_mode = 'automatic';

create table snoozer.achievement_legacy_awards (
  legacy_award_id uuid primary key,
  profile_id uuid not null,
  owner_id uuid not null references auth.users(id) on delete cascade,
  slug text not null,
  name text not null,
  description text not null,
  icon text not null,
  category text not null,
  rarity text not null,
  source text not null,
  awarded_by uuid references auth.users(id) on delete set null,
  award_reason text,
  awarded_at timestamptz not null,
  revoked_at timestamptz,
  is_public boolean not null,
  archived_at timestamptz not null default now()
);
create index achievement_legacy_awards_owner
  on snoozer.achievement_legacy_awards(owner_id,awarded_at desc);
insert into snoozer.achievement_legacy_awards(
  legacy_award_id,profile_id,owner_id,slug,name,description,icon,category,rarity,
  source,awarded_by,award_reason,awarded_at,revoked_at,is_public
)
select b.id,b.profile_id,p.owner_id,b.slug,b.name,b.description,b.icon,b.category,b.rarity,
  b.source,b.awarded_by,b.award_reason,b.awarded_at,b.revoked_at,b.is_public
from snoozer.profile_badges b
join snoozer.profiles p on p.id=b.profile_id
on conflict(legacy_award_id) do nothing;

create table snoozer.achievement_legacy_mappings (
  legacy_slug text primary key,
  replacement_slug text references snoozer.achievement_catalog(slug),
  decision text not null default 'pending'
    check (decision in ('pending','mapped','excluded')),
  decision_reason text,
  decided_by uuid references auth.users(id),
  decided_at timestamptz,
  check (
    (decision = 'mapped' and replacement_slug is not null)
    or (decision in ('pending','excluded') and replacement_slug is null)
  )
);
insert into snoozer.achievement_legacy_mappings(legacy_slug)
select slug from snoozer.badge_catalog
on conflict(legacy_slug) do nothing;

create table snoozer.achievement_events (
  id uuid primary key default gen_random_uuid(),
  event_key text not null unique check (char_length(event_key) between 1 and 200),
  owner_id uuid not null references auth.users(id) on delete cascade,
  profile_id uuid,
  event_type text not null check (event_type ~ '^[a-z][a-z0-9_.-]{2,79}$'),
  event_source text not null check (event_source in ('system','owner','event','shop')),
  quantity bigint not null default 1 check (quantity > 0),
  details jsonb not null default '{}'::jsonb
    check (jsonb_typeof(details) = 'object' and octet_length(details::text) <= 2048),
  occurred_at timestamptz not null default now(),
  created_at timestamptz not null default now(),
  foreign key (owner_id,profile_id)
    references snoozer.profiles(owner_id,id) on delete cascade
);
create index achievement_events_owner_recent
  on snoozer.achievement_events(owner_id,occurred_at desc);
create index achievement_events_profile_recent
  on snoozer.achievement_events(profile_id,occurred_at desc)
  where profile_id is not null;

create table snoozer.achievement_activity_days (
  owner_id uuid not null references auth.users(id) on delete cascade,
  activity_day date not null,
  last_seen_at timestamptz not null default now(),
  night_owl_utc boolean not null default false,
  primary key(owner_id,activity_day)
);
create index achievement_activity_recent
  on snoozer.achievement_activity_days(owner_id,activity_day desc);

create table snoozer.achievement_profile_stats (
  profile_id uuid primary key,
  owner_id uuid not null references auth.users(id) on delete cascade,
  total_views bigint not null default 0 check (total_views >= 0),
  total_clicks bigint not null default 0 check (total_clicks >= 0),
  updated_at timestamptz not null default now(),
  foreign key (owner_id,profile_id)
    references snoozer.profiles(owner_id,id) on delete cascade
);
create index achievement_profile_stats_owner
  on snoozer.achievement_profile_stats(owner_id,profile_id);

create table snoozer.achievement_profile_days (
  profile_id uuid not null,
  owner_id uuid not null references auth.users(id) on delete cascade,
  activity_day date not null,
  views integer not null default 0 check (views between 0 and 10000),
  clicks integer not null default 0 check (clicks between 0 and 10000),
  primary key(profile_id,activity_day),
  foreign key (owner_id,profile_id)
    references snoozer.profiles(owner_id,id) on delete cascade
);
create index achievement_profile_days_window
  on snoozer.achievement_profile_days(profile_id,activity_day desc);

-- Durable lifetime counters are separate from plan-retained analytics. The
-- daily table is intentionally limited to award windows and contains no visitor IDs.
insert into snoozer.achievement_profile_stats(profile_id,owner_id,total_views,total_clicks)
select p.id,p.owner_id,
  greatest(coalesce(l.total_views,0),coalesce(sum(d.views),0))::bigint,
  0::bigint
from snoozer.profiles p
left join snoozer.profile_view_leaderboard l on l.profile_id=p.id
left join snoozer.profile_view_days d on d.profile_id=p.id
group by p.id,p.owner_id,l.total_views
on conflict(profile_id) do nothing;

-- Only the last 60 days are backfilled for rolling-window achievements.
-- Click totals start at zero and accumulate from this migration forward: the
-- existing analytics retention is plan-limited and cannot prove lifetime clicks.
insert into snoozer.achievement_profile_days(profile_id,owner_id,activity_day,views,clicks)
select d.profile_id,p.owner_id,d.day,d.views,0
from snoozer.profile_view_days d
join snoozer.profiles p on p.id=d.profile_id
where d.day >= (now() at time zone 'UTC')::date-60
on conflict(profile_id,activity_day) do nothing;

create table snoozer.achievement_awards (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references auth.users(id) on delete cascade,
  profile_id uuid,
  achievement_slug text not null references snoozer.achievement_catalog(slug),
  award_source text not null check (award_source in ('automatic','owner','event','shop','legacy')),
  awarded_by uuid references auth.users(id) on delete set null,
  award_reason text check (award_reason is null or char_length(award_reason) between 8 and 500),
  source_event_id uuid references snoozer.achievement_events(id) on delete set null,
  is_public boolean not null default true,
  awarded_at timestamptz not null default now(),
  revoked_at timestamptz,
  revoked_by uuid references auth.users(id) on delete set null,
  revocation_reason text check (revocation_reason is null or char_length(revocation_reason) between 8 and 500),
  created_at timestamptz not null default now(),
  foreign key (owner_id,profile_id)
    references snoozer.profiles(owner_id,id) on delete cascade
);
create unique index achievement_awards_account_unique
  on snoozer.achievement_awards(owner_id,achievement_slug)
  where profile_id is null;
create unique index achievement_awards_profile_unique
  on snoozer.achievement_awards(owner_id,profile_id,achievement_slug)
  where profile_id is not null;
create index achievement_awards_public_profile
  on snoozer.achievement_awards(profile_id,awarded_at desc)
  where profile_id is not null and is_public and revoked_at is null;
create index achievement_awards_owner
  on snoozer.achievement_awards(owner_id,awarded_at desc);

create table snoozer.achievement_progress (
  owner_id uuid not null references auth.users(id) on delete cascade,
  profile_id uuid,
  achievement_slug text not null references snoozer.achievement_catalog(slug),
  current_value bigint not null default 0 check (current_value >= 0),
  target_value bigint not null check (target_value > 0),
  state text not null default 'locked'
    check (state in ('locked','in_progress','earned','revoked')),
  last_evaluated_at timestamptz not null default now(),
  earned_at timestamptz,
  foreign key (owner_id,profile_id)
    references snoozer.profiles(owner_id,id) on delete cascade
);
-- NULL account scope is enforced separately from non-NULL profile scope using
-- partial unique indexes, so account progress can have only one row per slug.
create unique index achievement_progress_account_unique
  on snoozer.achievement_progress(owner_id,achievement_slug)
  where profile_id is null;
create unique index achievement_progress_profile_unique
  on snoozer.achievement_progress(owner_id,profile_id,achievement_slug)
  where profile_id is not null;
create index achievement_progress_owner_state
  on snoozer.achievement_progress(owner_id,state,achievement_slug);

alter table snoozer.achievement_catalog enable row level security;
alter table snoozer.achievement_legacy_awards enable row level security;
alter table snoozer.achievement_legacy_mappings enable row level security;
alter table snoozer.achievement_events enable row level security;
alter table snoozer.achievement_activity_days enable row level security;
alter table snoozer.achievement_profile_stats enable row level security;
alter table snoozer.achievement_profile_days enable row level security;
alter table snoozer.achievement_awards enable row level security;
alter table snoozer.achievement_progress enable row level security;
revoke all on snoozer.achievement_catalog,snoozer.achievement_legacy_awards,
  snoozer.achievement_legacy_mappings,snoozer.achievement_events,
  snoozer.achievement_activity_days,snoozer.achievement_profile_stats,
  snoozer.achievement_profile_days,snoozer.achievement_awards,
  snoozer.achievement_progress from public,anon,authenticated,service_role;

-- The catalogue is seeded with Snoozer-specific criteria. Cosmetic-only entries
-- are purchase candidates but checkout remains disabled until the shop phase.
insert into snoozer.achievement_catalog(
  slug,name,description,icon_key,category,rarity,subject_scope,award_mode,
  metric_key,target_value,window_days,is_shop_item,shop_enabled,enabled,sort_order
) values
  ('first-impression','First Impression','Publish your first Snoozer profile.','badge-check','community','common','profile','automatic','profile_published',1,0,false,false,true,10),
  ('profile-complete','Portfolio Complete','Publish a complete profile with an avatar, a substantial bio, three visible links and one gallery item.','layout-dashboard','contribution','epic','profile','automatic','profile_complete',1,0,false,false,true,20),
  ('plug','The Plug','Add at least three visible links to your profile.','link','community','common','profile','automatic','visible_links',3,0,false,false,true,30),
  ('big-plug','The Big Plug','Build a profile with at least ten visible links.','network','community','rare','profile','automatic','visible_links',10,0,false,false,true,40),
  ('gallery-curator','Gallery Curator','Publish at least five approved gallery items.','images','contribution','uncommon','profile','automatic','gallery_items',5,0,false,false,true,50),

  ('first-250-views','First Wave','Reach 250 eligible profile views.','eye','reach','common','profile','automatic','profile_views',250,0,false,false,true,100),
  ('2-5k-views','Momentum','Reach 2,500 eligible profile views.','trending-up','reach','uncommon','profile','automatic','profile_views',2500,0,false,false,true,110),
  ('25k-views','Crowd Favourite','Reach 25,000 eligible profile views.','users','reach','rare','profile','automatic','profile_views',25000,0,false,false,true,120),
  ('250k-views','Profile Spotlight','Reach 250,000 eligible profile views.','sparkles','reach','epic','profile','automatic','profile_views',250000,0,false,false,true,130),
  ('million-views','Million Club','Reach one million eligible profile views.','crown','reach','legendary','profile','automatic','profile_views',1000000,0,false,false,true,140),
  ('first-100-clicks','Click Through','Receive 100 eligible profile link clicks.','mouse-pointer-click','reach','common','profile','automatic','profile_clicks',100,0,false,false,true,150),
  ('1k-clicks','Click Momentum','Receive 1,000 eligible profile link clicks.','mouse-pointer-click','reach','uncommon','profile','automatic','profile_clicks',1000,0,false,false,true,160),
  ('5k-clicks','Click Magnet','Receive 5,000 eligible profile link clicks.','mouse-pointer-click','reach','rare','profile','automatic','profile_clicks',5000,0,false,false,true,170),
  ('25k-clicks','Traffic Driver','Receive 25,000 eligible profile link clicks.','mouse-pointer-click','reach','epic','profile','automatic','profile_clicks',25000,0,false,false,true,180),
  ('100k-clicks','Click Legend','Receive 100,000 eligible profile link clicks.','mouse-pointer-click','reach','legendary','profile','automatic','profile_clicks',100000,0,false,false,true,190),
  ('viral-week','Viral Week','Reach 10,000 eligible profile views within a rolling seven-day window.','flame','reach','legendary','profile','automatic','window_views',10000,7,false,false,true,200),
  ('trendsetter-one','Trendsetter I','Reach 2,000 eligible profile views in a rolling 30-day window.','chart-no-axes-combined','growth','uncommon','profile','automatic','window_views',2000,30,false,false,true,210),
  ('trendsetter-two','Trendsetter II','Reach 10,000 eligible profile views in a rolling 30-day window.','chart-no-axes-combined','growth','epic','profile','automatic','window_views',10000,30,false,false,true,220),
  ('trendsetter-three','Trendsetter III','Reach 50,000 eligible profile views in a rolling 30-day window.','chart-no-axes-combined','growth','mythic','profile','automatic','window_views',50000,30,false,false,true,230),

  ('week-one','Seven Day Run','Stay active in Snoozer on seven consecutive UTC days.','calendar-check','activity','common','account','automatic','longest_activity_streak',7,0,false,false,true,300),
  ('fortnight-run','Two Week Run','Stay active in Snoozer on fourteen consecutive UTC days.','calendar-range','activity','uncommon','account','automatic','longest_activity_streak',14,0,false,false,true,310),
  ('month-run','Monthly Regular','Stay active in Snoozer on thirty consecutive UTC days.','calendar-days','activity','rare','account','automatic','longest_activity_streak',30,0,false,false,true,320),
  ('quarter-run','Quarter Century','Stay active in Snoozer on ninety consecutive UTC days.','calendar-clock','activity','epic','account','automatic','longest_activity_streak',90,0,false,false,true,330),
  ('half-year-run','Half-Year Habit','Stay active in Snoozer on 180 consecutive UTC days.','calendar-heart','activity','legendary','account','automatic','longest_activity_streak',180,0,false,false,true,340),
  ('year-run','Year of Snoozer','Stay active in Snoozer on 365 consecutive UTC days.','calendar-star','activity','mythic','account','automatic','longest_activity_streak',365,0,false,false,true,350),
  ('one-month-old','One Month In','Your Snoozer account has been active for at least thirty days.','calendar','activity','common','account','automatic','account_age_days',30,0,false,false,true,360),
  ('six-months-old','Six Month Club','Your Snoozer account has been active for at least 180 days.','calendar-check','activity','uncommon','account','automatic','account_age_days',180,0,false,false,true,370),
  ('one-year-old','First Anniversary','Your Snoozer account has been active for at least one year.','cake','activity','rare','account','automatic','account_age_days',365,0,false,false,true,380),
  ('two-years-old','Long Haul','Your Snoozer account has been active for at least two years.','hourglass','activity','epic','account','automatic','account_age_days',730,0,false,false,true,390),
  ('night-owl','Night Owl','Sign in during the 00:00–04:59 UTC window on five different days.','moon-star','activity','rare','account','automatic','night_owl_days',5,0,false,false,true,400),
  ('linked-accounts','Linked Up','Connect two supported external sign-in identities to your Snoozer account.','cable','community','uncommon','account','automatic','linked_accounts',2,0,false,false,true,410),
  ('social-butterfly','Social Butterfly','Connect all three supported external identity types: Google, Discord and Yapper.','users-round','community','epic','account','automatic','linked_accounts',3,0,false,false,true,420),
  ('trendsetter-referrals-one','Word Gets Around','Refer three verified members who keep their referral attribution.','user-plus','growth','uncommon','account','automatic','successful_referrals',3,0,false,false,true,430),
  ('trendsetter-referrals-two','Community Builder','Refer ten verified members who keep their referral attribution.','users','growth','rare','account','automatic','successful_referrals',10,0,false,false,true,440),
  ('trendsetter-referrals-three','Network Effect','Refer twenty-five verified members who keep their referral attribution.','network','growth','legendary','account','automatic','successful_referrals',25,0,false,false,true,450),
  ('premium-member','Premium Member','Hold an active paid Snoozer plan.','gem','identity','rare','account','automatic','premium_active',1,0,false,false,true,460),
  ('collector','Collector','Earn fifteen non-cosmetic Snoozer achievements.','trophy','growth','legendary','account','automatic','earned_achievement_count',15,0,false,false,true,470),

  ('owner','Owner','A platform Owner award.','crown','identity','mythic','account','manual',null,null,0,false,false,true,600),
  ('staff','Staff','A Snoozer staff award.','shield-check','identity','legendary','account','manual',null,null,0,false,false,true,610),
  ('appreciated','Appreciated','A personal recognition award from the Snoozer team.','heart-handshake','identity','rare','account','manual',null,null,0,false,false,true,620),
  ('verified','Verified','A manually reviewed Snoozer verification award.','badge-check','identity','legendary','account','manual',null,null,0,false,false,true,630),
  ('og','Original Member','An early community recognition award.','sunrise','identity','epic','account','manual',null,null,0,false,false,true,640),
  ('og-two','Original Member II','A second-generation early community recognition award.','sunrise','identity','legendary','account','manual',null,null,0,false,false,true,650),
  ('rare-find','Rare Find','A one-off recognition award.','gem','identity','mythic','account','manual',null,null,0,false,false,true,660),
  ('founder','Founder','A founding-team recognition award.','flag','identity','mythic','account','manual',null,null,0,false,false,true,670),
  ('early-access','Early Access','A limited early-access recognition award.','door-open','identity','epic','account','manual',null,null,0,false,false,true,680),
  ('beta-tester','Beta Tester','Helped test a Snoozer beta release.','flask-conical','contribution','rare','account','event',null,null,0,false,false,true,690),
  ('partner','Partner','An approved Snoozer partner recognition award.','handshake','identity','epic','account','manual',null,null,0,false,false,true,700),
  ('donor','Donor','A verified donation recognition award.','heart','identity','rare','account','manual',null,null,0,false,false,true,710),
  ('supporter','Supporter','A community support recognition award.','hand-heart','identity','uncommon','account','manual',null,null,0,false,false,true,720),
  ('booster','Booster','A verified community server booster recognition award.','zap','identity','rare','account','manual',null,null,0,false,false,true,730),
  ('pre-launch','Pre-Launch','Joined during the pre-launch access period.','rocket','identity','legendary','account','manual',null,null,0,false,false,true,740),

  ('bug-hunter','Bug Hunter','Reported a reproducible bug that was confirmed by the team.','bug','contribution','rare','account','event',null,null,0,false,false,true,800),
  ('bug-hunter-two','Bug Hunter II','Helped resolve multiple confirmed defects.','bug-off','contribution','epic','account','event',null,null,0,false,false,true,810),
  ('developer','Developer','Made an approved contribution to Snoozer development.','code','contribution','epic','account','event',null,null,0,false,false,true,820),
  ('editor','Editor','Helped improve official Snoozer content or documentation.','file-pen-line','contribution','rare','account','event',null,null,0,false,false,true,830),
  ('designer','Designer','Contributed approved visual design work.','palette','contribution','epic','account','event',null,null,0,false,false,true,840),
  ('artist','Artist','Contributed approved original artwork.','brush','contribution','epic','account','event',null,null,0,false,false,true,850),
  ('idea','Idea Maker','Submitted an idea selected for implementation.','lightbulb','contribution','rare','account','event',null,null,0,false,false,true,860),
  ('better-together','Better Together','Helped another creator or community member in an approved collaboration.','users-round','contribution','rare','account','event',null,null,0,false,false,true,870),
  ('completionist','Completionist','Completed an official Snoozer challenge or checklist.','list-checks','contribution','legendary','account','event',null,null,0,false,false,true,880),
  ('hall-of-fame','Hall of Fame','Selected for the Snoozer community Hall of Fame.','award','contribution','mythic','account','manual',null,null,0,false,false,true,890),

  ('guest-list','Guest List','Invited to an official Snoozer community event.','ticket','community','rare','account','event',null,null,0,false,false,true,920),
  ('was-there','Was There','Attended an official Snoozer community event.','calendar-check','community','rare','account','event',null,null,0,false,false,true,930),
  ('loved','Loved','Received an official community appreciation award.','heart','community','epic','account','event',null,null,0,false,false,true,940),
  ('adored','Adored','Received a second official community appreciation award.','heart-filled','community','legendary','account','event',null,null,0,false,false,true,950),
  ('romantic','Romantic','Received an official seasonal community award.','heart-handshake','seasonal','epic','account','event',null,null,0,false,false,true,960),
  ('wears-the-tag','Wears the Tag','Recognised for representing the Snoozer community.','tags','community','rare','account','event',null,null,0,false,false,true,970),
  ('survivor','Survivor','Completed an official community survival challenge.','shield','seasonal','epic','account','event',null,null,0,false,false,true,980),
  ('page-of-the-week','Page of the Week','Selected by Snoozer for the weekly profile spotlight.','calendar-star','growth','epic','profile','event',null,null,0,false,false,true,990),

  ('gifter-one','Gifter I','Recognised for sending a verified Snoozer gift.','gift','community','uncommon','account','event',null,null,0,false,false,true,1020),
  ('gifter-two','Gifter II','Recognised for sending multiple verified Snoozer gifts.','gift','community','rare','account','event',null,null,0,false,false,true,1030),
  ('gifter-three','Gifter III','Recognised for sustained verified gifting.','gift','community','legendary','account','event',null,null,0,false,false,true,1040),
  ('giver','Giver','Recognised for a verified community contribution.','hand-heart','community','epic','account','event',null,null,0,false,false,true,1050),

  ('rich','Rich','A purely cosmetic collectible.','coins','collectible','rare','account','cosmetic',null,null,0,true,false,true,1100),
  ('vampire','Vampire','A purely cosmetic collectible.','moon','collectible','epic','account','cosmetic',null,null,0,true,false,true,1110),
  ('ghost','Ghost','A purely cosmetic collectible.','ghost','collectible','uncommon','account','cosmetic',null,null,0,true,false,true,1120),
  ('fairy','Fairy','A purely cosmetic collectible.','sparkles','collectible','rare','account','cosmetic',null,null,0,true,false,true,1130),
  ('lover','Lover','A purely cosmetic collectible.','heart','collectible','rare','account','cosmetic',null,null,0,true,false,true,1140),
  ('trader','Trader','A purely cosmetic collectible.','arrow-left-right','collectible','rare','account','cosmetic',null,null,0,true,false,true,1150),
  ('mysterious','Mysterious','A purely cosmetic collectible.','eye-off','collectible','epic','account','cosmetic',null,null,0,true,false,true,1160),
  ('angel-number','Angel Number','A purely cosmetic collectible.','sparkle','collectible','rare','account','cosmetic',null,null,0,true,false,true,1170),
  ('lucky-number','Lucky Number','A purely cosmetic collectible.','clover','collectible','uncommon','account','cosmetic',null,null,0,true,false,true,1180),
  ('advent','Advent','A limited seasonal collectible.','calendar-heart','seasonal','epic','account','event',null,null,0,false,false,true,1190),
  ('season-sweep','Season Sweep','A limited seasonal event award.','trophy','seasonal','legendary','account','event',null,null,0,false,false,true,1200)
on conflict(slug) do update set
  name=excluded.name,
  description=excluded.description,
  icon_key=excluded.icon_key,
  category=excluded.category,
  rarity=excluded.rarity,
  subject_scope=excluded.subject_scope,
  award_mode=excluded.award_mode,
  metric_key=excluded.metric_key,
  target_value=excluded.target_value,
  window_days=excluded.window_days,
  is_shop_item=excluded.is_shop_item,
  enabled=excluded.enabled,
  sort_order=excluded.sort_order,
  updated_at=now();

create or replace function snoozer.achievement_longest_activity_streak(p_owner uuid)
returns bigint
language sql
stable
security definer
set search_path = ''
as $function$
  select coalesce(max(streak_length),0)::bigint
  from (
    select count(*)::bigint as streak_length
    from (
      select activity_day,
        activity_day - (row_number() over(order by activity_day))::integer as streak_group
      from snoozer.achievement_activity_days
      where owner_id=p_owner
    ) days
    group by streak_group
  ) streaks
$function$;

create or replace function snoozer.achievement_metric_value(
  p_owner uuid,
  p_profile uuid,
  p_metric_key text,
  p_window_days integer default 0
)
returns bigint
language plpgsql
stable
security definer
set search_path = ''
as $function$
declare value bigint := 0;
begin
  if p_owner is null or p_metric_key is null then return 0; end if;

  if p_metric_key='account_age_days' then
    select greatest(floor(extract(epoch from (now()-u.created_at))/86400),0)::bigint
      into value from auth.users u where u.id=p_owner;
  elsif p_metric_key='activity_days' then
    select count(*)::bigint into value
      from snoozer.achievement_activity_days d where d.owner_id=p_owner;
  elsif p_metric_key='longest_activity_streak' then
    value:=snoozer.achievement_longest_activity_streak(p_owner);
  elsif p_metric_key='night_owl_days' then
    select count(*)::bigint into value
      from snoozer.achievement_activity_days d
      where d.owner_id=p_owner and d.night_owl_utc;
  elsif p_metric_key='linked_accounts' then
    select (
      select count(*)::bigint from (
        select i.provider
        from auth.identities i
        where i.user_id=p_owner and i.provider in ('google','discord')
        group by i.provider
        union
        select 'yapper'
        from snoozer.yapper_auth_identities y
        where y.user_id=p_owner
      ) linked
    ) into value;
  elsif p_metric_key='successful_referrals' then
    select count(*)::bigint into value
    from snoozer.referral_attributions r
    join auth.users referred on referred.id=r.member_id and referred.email_confirmed_at is not null
    where r.referrer_id=p_owner and r.withdrawn_at is null;
  elsif p_metric_key='premium_active' then
    select case
      when not exists(select 1 from snoozer.platform_owners o where o.owner_id=p_owner)
        and (e.plan).plan in ('plus','pro','studio') then 1
      else 0
    end into value from snoozer.effective_plan(p_owner) e;
  elsif p_metric_key='earned_achievement_count' then
    select count(*)::bigint into value
    from snoozer.achievement_awards a
    join snoozer.achievement_catalog c on c.slug=a.achievement_slug
    where a.owner_id=p_owner and a.revoked_at is null
      and c.award_mode <> 'cosmetic' and a.achievement_slug <> 'collector';
  else
    if p_profile is null or not exists (
      select 1 from snoozer.profiles p where p.id=p_profile and p.owner_id=p_owner
    ) then return 0; end if;

    if p_metric_key='profile_published' then
      select case when p.published_revision is not null then 1 else 0 end
        into value from snoozer.profiles p where p.id=p_profile and p.owner_id=p_owner;
    elsif p_metric_key='profile_views' then
      select coalesce(m.total_views,0) into value
        from snoozer.achievement_profile_stats m where m.profile_id=p_profile and m.owner_id=p_owner;
    elsif p_metric_key='profile_clicks' then
      select coalesce(m.total_clicks,0) into value
        from snoozer.achievement_profile_stats m where m.profile_id=p_profile and m.owner_id=p_owner;
    elsif p_metric_key='window_views' then
      select coalesce(sum(d.views),0)::bigint into value
        from snoozer.achievement_profile_days d
        where d.profile_id=p_profile and d.owner_id=p_owner
          and d.activity_day >= (now() at time zone 'UTC')::date - greatest(p_window_days-1,0)
          and d.activity_day <= (now() at time zone 'UTC')::date;
    elsif p_metric_key='visible_links' then
      select count(*)::bigint into value
        from snoozer.links l
        where l.profile_id=p_profile and l.owner_id=p_owner and not l.hidden;
    elsif p_metric_key='gallery_items' then
      select count(*)::bigint into value
        from snoozer.gallery_items g
        where g.profile_id=p_profile and g.owner_id=p_owner
          and g.position is not null and g.blocked_at is null;
    elsif p_metric_key='profile_complete' then
      select case when p.published_revision is not null
        and p.avatar is not null
        and char_length(btrim(p.bio)) >= 40
        and (select count(*) from snoozer.links l
          where l.profile_id=p.id and l.owner_id=p_owner and not l.hidden) >= 3
        and exists(select 1 from snoozer.gallery_items g
          where g.profile_id=p.id and g.owner_id=p_owner
            and g.position is not null and g.blocked_at is null)
        then 1 else 0 end
      into value from snoozer.profiles p where p.id=p_profile and p.owner_id=p_owner;
    end if;
  end if;

  return coalesce(value,0);
end
$function$;

create or replace function snoozer.refresh_achievements(p_owner uuid,p_profile uuid default null)
returns integer
language plpgsql
security definer
set search_path = ''
as $function$
declare
  definition record;
  current_value bigint;
  award_id uuid;
  award_state text;
  changed integer := 0;
begin
  if p_owner is null or not exists(select 1 from auth.users u where u.id=p_owner) then
    return 0;
  end if;
  if p_profile is not null and not exists(
    select 1 from snoozer.profiles p where p.id=p_profile and p.owner_id=p_owner
  ) then
    return 0;
  end if;

  for definition in
    select * from snoozer.achievement_catalog c
    where c.enabled and c.award_mode='automatic'
      and (c.subject_scope='account' or (c.subject_scope='profile' and p_profile is not null))
    order by c.sort_order,c.slug
  loop
    current_value:=snoozer.achievement_metric_value(
      p_owner,p_profile,definition.metric_key,definition.window_days
    );
    award_id:=null;
    award_state:=null;

    if current_value >= definition.target_value then
      if definition.subject_scope='account' then
        insert into snoozer.achievement_awards(
          owner_id,profile_id,achievement_slug,award_source,is_public
        ) values (p_owner,null,definition.slug,'automatic',true)
        on conflict (owner_id,achievement_slug) where profile_id is null do nothing
        returning id into award_id;

        if award_id is not null then
          insert into snoozer.achievement_events(
            event_key,owner_id,event_type,event_source,details
          ) values (
            'automatic-award:'||p_owner::text||':'||definition.slug,
            p_owner,'achievement.awarded','system',
            jsonb_build_object('slug',definition.slug,'scope','account','value',current_value)
          ) on conflict(event_key) do nothing;
          changed:=changed+1;
        end if;

        select case when a.revoked_at is null then 'earned' else 'revoked' end
          into award_state
        from snoozer.achievement_awards a
        where a.owner_id=p_owner and a.profile_id is null and a.achievement_slug=definition.slug;
        insert into snoozer.achievement_progress(
          owner_id,profile_id,achievement_slug,current_value,target_value,state,earned_at
        ) values (
          p_owner,null,definition.slug,current_value,definition.target_value,
          coalesce(award_state,'earned'),now()
        )
        on conflict (owner_id,achievement_slug) where profile_id is null
        do update set current_value=excluded.current_value,target_value=excluded.target_value,
          state=excluded.state,last_evaluated_at=now(),
          earned_at=coalesce(snoozer.achievement_progress.earned_at,excluded.earned_at);
      else
        insert into snoozer.achievement_awards(
          owner_id,profile_id,achievement_slug,award_source,is_public
        ) values (p_owner,p_profile,definition.slug,'automatic',true)
        on conflict (owner_id,profile_id,achievement_slug) where profile_id is not null do nothing
        returning id into award_id;

        if award_id is not null then
          insert into snoozer.achievement_events(
            event_key,owner_id,profile_id,event_type,event_source,details
          ) values (
            'automatic-award:'||p_owner::text||':'||p_profile::text||':'||definition.slug,
            p_owner,p_profile,'achievement.awarded','system',
            jsonb_build_object('slug',definition.slug,'scope','profile','value',current_value)
          ) on conflict(event_key) do nothing;
          changed:=changed+1;
        end if;

        select case when a.revoked_at is null then 'earned' else 'revoked' end
          into award_state
        from snoozer.achievement_awards a
        where a.owner_id=p_owner and a.profile_id=p_profile and a.achievement_slug=definition.slug;
        insert into snoozer.achievement_progress(
          owner_id,profile_id,achievement_slug,current_value,target_value,state,earned_at
        ) values (
          p_owner,p_profile,definition.slug,current_value,definition.target_value,
          coalesce(award_state,'earned'),now()
        )
        on conflict (owner_id,profile_id,achievement_slug) where profile_id is not null
        do update set current_value=excluded.current_value,target_value=excluded.target_value,
          state=excluded.state,last_evaluated_at=now(),
          earned_at=coalesce(snoozer.achievement_progress.earned_at,excluded.earned_at);
      end if;
    else
      if definition.subject_scope='account' then
        select case when a.revoked_at is null then 'earned' else 'revoked' end
          into award_state
        from snoozer.achievement_awards a
        where a.owner_id=p_owner and a.profile_id is null and a.achievement_slug=definition.slug;
        insert into snoozer.achievement_progress(
          owner_id,profile_id,achievement_slug,current_value,target_value,state
        ) values (
          p_owner,null,definition.slug,current_value,definition.target_value,
          coalesce(award_state,case when current_value>0 then 'in_progress' else 'locked' end)
        )
        on conflict (owner_id,achievement_slug) where profile_id is null
        do update set current_value=excluded.current_value,target_value=excluded.target_value,
          state=excluded.state,last_evaluated_at=now();
      else
        select case when a.revoked_at is null then 'earned' else 'revoked' end
          into award_state
        from snoozer.achievement_awards a
        where a.owner_id=p_owner and a.profile_id=p_profile and a.achievement_slug=definition.slug;
        insert into snoozer.achievement_progress(
          owner_id,profile_id,achievement_slug,current_value,target_value,state
        ) values (
          p_owner,p_profile,definition.slug,current_value,definition.target_value,
          coalesce(award_state,case when current_value>0 then 'in_progress' else 'locked' end)
        )
        on conflict (owner_id,profile_id,achievement_slug) where profile_id is not null
        do update set current_value=excluded.current_value,target_value=excluded.target_value,
          state=excluded.state,last_evaluated_at=now();
      end if;
    end if;
  end loop;

  return changed;
end
$function$;

create or replace function public.record_my_achievement_activity()
returns jsonb
language plpgsql
security definer
set search_path = ''
as $function$
declare
  actor uuid:=snoozer.verified_user();
  utc_now timestamptz:=now();
  utc_day date:=(now() at time zone 'UTC')::date;
  night_owl boolean:=(extract(hour from now() at time zone 'UTC') between 0 and 4);
  had_activity_day boolean:=false;
  already_night_owl boolean:=false;
  streak bigint;
begin
  select d.night_owl_utc into already_night_owl
  from snoozer.achievement_activity_days d
  where d.owner_id=actor and d.activity_day=utc_day;
  had_activity_day:=found;

  insert into snoozer.achievement_activity_days(owner_id,activity_day,last_seen_at,night_owl_utc)
  values(actor,utc_day,utc_now,night_owl)
  on conflict(owner_id,activity_day) do update
    set last_seen_at=greatest(snoozer.achievement_activity_days.last_seen_at,excluded.last_seen_at),
        night_owl_utc=snoozer.achievement_activity_days.night_owl_utc or excluded.night_owl_utc;

  insert into snoozer.achievement_events(event_key,owner_id,event_type,event_source,details,occurred_at)
  values(
    'activity:'||actor::text||':'||utc_day::text,
    actor,'activity.day_recorded','system',
    jsonb_build_object('night_owl_utc',night_owl),utc_now
  ) on conflict(event_key) do nothing;

  -- Recalculate account achievements only on a newly recorded UTC day or when
  -- today's first late-night activity is observed; repeated same-day logins do no work.
  if not had_activity_day or (night_owl and not coalesce(already_night_owl,false)) then
    perform snoozer.refresh_achievements(actor,null);
  end if;

  streak:=snoozer.achievement_longest_activity_streak(actor);
  return jsonb_build_object('activityDay',utc_day,'longestStreak',streak);
end
$function$;

create or replace function public.get_my_achievements(p_profile uuid default null)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $function$
declare
  actor uuid:=snoozer.verified_user();
  target uuid;
begin
  if p_profile is null then
    select p.id into target from snoozer.profiles p
    where p.owner_id=actor order by p.created_at,p.id limit 1;
  else
    select p.id into target from snoozer.profiles p
    where p.owner_id=actor and p.id=p_profile;
    if target is null then
      raise exception 'Profile not found' using errcode='P0002';
    end if;
  end if;

  if target is not null then perform snoozer.refresh_achievements(actor,target); end if;
  perform snoozer.refresh_achievements(actor,null);

  return jsonb_build_object(
    'profileId',target,
    'account',jsonb_build_object(
      'catalogue',coalesce((
        select jsonb_agg(jsonb_build_object(
          'slug',c.slug,'name',c.name,'description',c.description,'iconKey',c.icon_key,
          'category',c.category,'rarity',c.rarity,'awardMode',c.award_mode,
          'isShopItem',c.is_shop_item,'shopEnabled',c.shop_enabled,
          'target',c.target_value,'progress',coalesce(g.current_value,0),
          'state',coalesce((
            select case when a.revoked_at is null then 'earned' else 'revoked' end
            from snoozer.achievement_awards a
            where a.owner_id=actor and a.profile_id is null and a.achievement_slug=c.slug
          ),g.state,'locked'),
          'earnedAt',coalesce(g.earned_at,(
            select a.awarded_at from snoozer.achievement_awards a
            where a.owner_id=actor and a.profile_id is null and a.achievement_slug=c.slug
          ))
        ) order by c.sort_order,c.name)
        from snoozer.achievement_catalog c
        left join snoozer.achievement_progress g
          on g.owner_id=actor and g.profile_id is null and g.achievement_slug=c.slug
        where c.enabled and c.subject_scope='account'
      ),'[]'::jsonb),
      'awards',coalesce((
        select jsonb_agg(jsonb_build_object(
          'id',a.id,'slug',a.achievement_slug,'awardedAt',a.awarded_at,
          'source',a.award_source,'reason',a.award_reason,'isPublic',a.is_public
        ) order by a.awarded_at desc)
        from snoozer.achievement_awards a
        where a.owner_id=actor and a.profile_id is null and a.revoked_at is null
      ),'[]'::jsonb)
    ),
    'profile',jsonb_build_object(
      'catalogue',coalesce((
        select jsonb_agg(jsonb_build_object(
          'slug',c.slug,'name',c.name,'description',c.description,'iconKey',c.icon_key,
          'category',c.category,'rarity',c.rarity,'awardMode',c.award_mode,
          'isShopItem',c.is_shop_item,'shopEnabled',c.shop_enabled,
          'target',c.target_value,'progress',coalesce(g.current_value,0),
          'state',coalesce((
            select case when a.revoked_at is null then 'earned' else 'revoked' end
            from snoozer.achievement_awards a
            where a.owner_id=actor and a.profile_id=target and a.achievement_slug=c.slug
          ),g.state,'locked'),
          'earnedAt',coalesce(g.earned_at,(
            select a.awarded_at from snoozer.achievement_awards a
            where a.owner_id=actor and a.profile_id=target and a.achievement_slug=c.slug
          ))
        ) order by c.sort_order,c.name)
        from snoozer.achievement_catalog c
        left join snoozer.achievement_progress g
          on g.owner_id=actor and g.profile_id=target and g.achievement_slug=c.slug
        where c.enabled and c.subject_scope='profile' and target is not null
      ),'[]'::jsonb),
      'awards',coalesce((
        select jsonb_agg(jsonb_build_object(
          'id',a.id,'slug',a.achievement_slug,'awardedAt',a.awarded_at,
          'source',a.award_source,'reason',a.award_reason,'isPublic',a.is_public
        ) order by a.awarded_at desc)
        from snoozer.achievement_awards a
        where a.owner_id=actor and a.profile_id=target and a.revoked_at is null
      ),'[]'::jsonb)
    )
  );
end
$function$;

create or replace function public.get_public_profile_achievements(p_username text)
returns jsonb
language sql
stable
security definer
set search_path = ''
as $function$
  select coalesce(jsonb_agg(jsonb_build_object(
    'slug',a.achievement_slug,'name',c.name,'description',c.description,
    'iconKey',c.icon_key,'category',c.category,'rarity',c.rarity,
    'awardedAt',a.awarded_at
  ) order by c.sort_order,a.awarded_at,a.achievement_slug),'[]'::jsonb)
  from snoozer.profiles p
  join snoozer.achievement_awards a on a.owner_id=p.owner_id
    and (a.profile_id is null or a.profile_id=p.id)
  join snoozer.achievement_catalog c on c.slug=a.achievement_slug and c.enabled
  where p.username=public.resolve_public_address(p_username)
    and p.published_revision is not null
    and not snoozer.public_profile_blocked(p.id,p.owner_id)
    and a.is_public and a.revoked_at is null
$function$;

create or replace function public.owner_award_achievement(
  p_owner uuid,p_profile uuid,p_slug text,p_reason text
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $function$
declare
  actor uuid:=snoozer.admin_actor(true);
  definition snoozer.achievement_catalog;
  award_id uuid;
begin
  if p_owner is null or p_slug is null
    or length(btrim(coalesce(p_reason,''))) not between 8 and 500 then
    raise exception 'A target, achievement and reason are required' using errcode='22023';
  end if;
  select * into definition from snoozer.achievement_catalog c
    where c.slug=p_slug and c.enabled and c.award_mode in ('manual','event');
  if not found then
    raise exception 'This achievement is not available for manual award' using errcode='22023';
  end if;
  if not exists(select 1 from auth.users u where u.id=p_owner and u.email_confirmed_at is not null) then
    raise exception 'Verified account required' using errcode='P0002';
  end if;
  if definition.subject_scope='profile' then
    if p_profile is null or not exists(
      select 1 from snoozer.profiles p where p.id=p_profile and p.owner_id=p_owner
    ) then raise exception 'Target profile not found' using errcode='P0002'; end if;
  elsif p_profile is not null then
    raise exception 'Account awards must not include a profile' using errcode='22023';
  end if;

  if definition.subject_scope='account' then
    insert into snoozer.achievement_awards(
      owner_id,profile_id,achievement_slug,award_source,awarded_by,award_reason,is_public
    ) values(
      p_owner,null,p_slug,
      case when definition.award_mode='event' then 'event' else 'owner' end,
      actor,btrim(p_reason),true
    )
    on conflict(owner_id,achievement_slug) where profile_id is null
    do update set award_source=excluded.award_source,awarded_by=excluded.awarded_by,
      award_reason=excluded.award_reason,awarded_at=now(),revoked_at=null,
      revoked_by=null,revocation_reason=null
    returning id into award_id;
  else
    insert into snoozer.achievement_awards(
      owner_id,profile_id,achievement_slug,award_source,awarded_by,award_reason,is_public
    ) values(
      p_owner,p_profile,p_slug,
      case when definition.award_mode='event' then 'event' else 'owner' end,
      actor,btrim(p_reason),true
    )
    on conflict(owner_id,profile_id,achievement_slug) where profile_id is not null
    do update set award_source=excluded.award_source,awarded_by=excluded.awarded_by,
      award_reason=excluded.award_reason,awarded_at=now(),revoked_at=null,
      revoked_by=null,revocation_reason=null
    returning id into award_id;
  end if;

  insert into snoozer.achievement_events(
    event_key,owner_id,profile_id,event_type,event_source,details
  ) values (
    'owner-award:'||award_id::text||':'||gen_random_uuid()::text,
    p_owner,p_profile,'achievement.awarded','owner',
    jsonb_build_object('slug',p_slug,'actor_id',actor,'reason',btrim(p_reason))
  ) on conflict(event_key) do nothing;

  insert into snoozer.admin_audit_events(actor_id,target_id,action,reason,details)
  values(actor,p_owner,'achievement.award',btrim(p_reason),
    jsonb_build_object('achievement_id',award_id,'slug',p_slug,'profile_id',p_profile));
  return award_id;
end
$function$;

create or replace function public.record_achievement_event(
  p_event_key text,
  p_owner uuid,
  p_profile uuid,
  p_event_type text,
  p_event_source text,
  p_quantity bigint default 1,
  p_details jsonb default '{}'::jsonb,
  p_occurred_at timestamptz default now()
)
returns boolean
language plpgsql
security definer
set search_path = ''
as $function$
declare inserted_rows integer;
begin
  if coalesce(auth.jwt()->>'role','') is distinct from 'service_role' then
    raise exception 'Service role required' using errcode='42501';
  end if;
  if p_event_key is null or char_length(p_event_key) not between 1 and 200
    or p_owner is null or p_event_type is null
    or p_event_type not in (
      'gift.sent','gift.received','donation.verified','referral.accepted',
      'community.event.invited','community.event.attended','community.event.won',
      'contribution.approved','bug.confirmed','profile.spotlight.selected',
      'seasonal.reward.granted','cosmetic.purchased','cosmetic.gifted'
    )
    or p_event_source is null or p_event_source not in ('system','event','shop')
    or p_quantity is null or p_quantity<1 or p_quantity>1000000
    or p_details is null or jsonb_typeof(p_details)<>'object'
    or octet_length(p_details::text)>2048
    or p_occurred_at is null
    or p_occurred_at>now()+interval '1 day'
    or p_occurred_at<now()-interval '730 days' then
    raise exception 'Invalid achievement event' using errcode='22023';
  end if;
  if not exists(
    select 1 from auth.users u where u.id=p_owner and u.email_confirmed_at is not null
  ) then
    raise exception 'Verified account required' using errcode='42501';
  end if;
  if p_profile is not null and not exists(
    select 1 from snoozer.profiles p where p.id=p_profile and p.owner_id=p_owner
  ) then
    raise exception 'Profile not found' using errcode='P0002';
  end if;

  insert into snoozer.achievement_events(
    event_key,owner_id,profile_id,event_type,event_source,quantity,details,occurred_at
  ) values(
    p_event_key,p_owner,p_profile,p_event_type,p_event_source,p_quantity,p_details,p_occurred_at
  ) on conflict(event_key) do nothing;
  get diagnostics inserted_rows=row_count;
  return inserted_rows=1;
end
$function$;

create or replace function public.owner_revoke_achievement(p_award uuid,p_reason text)
returns boolean
language plpgsql
security definer
set search_path = ''
as $function$
declare
  actor uuid:=snoozer.admin_actor(true);
  award snoozer.achievement_awards;
begin
  if p_award is null or length(btrim(coalesce(p_reason,''))) not between 8 and 500 then
    raise exception 'A reason is required' using errcode='22023';
  end if;
  update snoozer.achievement_awards a
    set revoked_at=now(),revoked_by=actor,revocation_reason=btrim(p_reason)
    where a.id=p_award and a.revoked_at is null
    returning a.* into award;
  if not found then return false; end if;

  insert into snoozer.achievement_events(
    event_key,owner_id,profile_id,event_type,event_source,details
  ) values (
    'owner-revoke:'||award.id::text||':'||gen_random_uuid()::text,
    award.owner_id,award.profile_id,'achievement.revoked','owner',
    jsonb_build_object('slug',award.achievement_slug,'actor_id',actor,'reason',btrim(p_reason))
  );

  insert into snoozer.admin_audit_events(actor_id,target_id,action,reason,details)
  values(actor,award.owner_id,'achievement.revoke',btrim(p_reason),
    jsonb_build_object('achievement_id',award.id,'slug',award.achievement_slug,'profile_id',award.profile_id));
  return true;
end
$function$;

-- Aggregate only verified, deduplicated analytics deltas. This trigger does not
-- store browser hashes, visitor IDs, URLs or per-view raw events.
create or replace function snoozer.capture_achievement_profile_metrics()
returns trigger
language plpgsql
security definer
set search_path = ''
as $function$
declare
  profile_owner uuid;
  delta_views bigint;
  delta_clicks bigint;
begin
  select p.owner_id into profile_owner
  from snoozer.profiles p where p.id=new.profile_id;
  if profile_owner is null then return new; end if;

  if tg_op='INSERT' then
    delta_views:=new.views;
    delta_clicks:=new.clicks;
  else
    delta_views:=greatest(new.views-old.views,0);
    delta_clicks:=greatest(new.clicks-old.clicks,0);
  end if;

  if delta_views=0 and delta_clicks=0 then return new; end if;

  -- Write daily data first so the lifetime-statistics trigger can evaluate
  -- rolling seven/30-day milestones using this event's already-deduplicated delta.
  insert into snoozer.achievement_profile_days(
    profile_id,owner_id,activity_day,views,clicks
  ) values(profile_owner,new.profile_id,new.day,delta_views::integer,delta_clicks::integer)
  on conflict(profile_id,activity_day) do update set
    views=least(10000,snoozer.achievement_profile_days.views+excluded.views),
    clicks=least(10000,snoozer.achievement_profile_days.clicks+excluded.clicks);

  insert into snoozer.achievement_profile_stats(
    profile_id,owner_id,total_views,total_clicks,updated_at
  ) values(profile_owner,new.profile_id,delta_views,delta_clicks,now())
  on conflict(profile_id) do update set
    total_views=snoozer.achievement_profile_stats.total_views+excluded.total_views,
    total_clicks=snoozer.achievement_profile_stats.total_clicks+excluded.total_clicks,
    updated_at=now();

  -- Keep enough daily data for 30-day rolling creator-growth rules.
  if tg_op='INSERT' then
    delete from snoozer.achievement_profile_days d
    where d.profile_id=new.profile_id
      and d.activity_day < (now() at time zone 'UTC')::date-60;
  end if;
  return new;
end
$function$;

create trigger achievement_profile_analytics_capture
after insert or update of views,clicks on snoozer.profile_view_days
for each row execute function snoozer.capture_achievement_profile_metrics();

create or replace function snoozer.refresh_achievement_thresholds()
returns trigger
language plpgsql
security definer
set search_path = ''
as $function$
declare
  threshold_reached boolean;
begin
  select exists (
    select 1
    from snoozer.achievement_catalog c
    where c.enabled
      and c.award_mode='automatic'
      and c.subject_scope='profile'
      and c.metric_key in ('profile_views','profile_clicks','window_views')
      and (
        (c.metric_key='profile_views' and new.total_views>=c.target_value)
        or (c.metric_key='profile_clicks' and new.total_clicks>=c.target_value)
        or (
          c.metric_key='window_views'
          and (
            select coalesce(sum(d.views),0)
            from snoozer.achievement_profile_days d
            where d.profile_id=new.profile_id
              and d.owner_id=new.owner_id
              and d.activity_day >= (now() at time zone 'UTC')::date-c.window_days+1
              and d.activity_day <= (now() at time zone 'UTC')::date
          ) >= c.target_value
        )
      )
      and not exists (
        select 1
        from snoozer.achievement_awards a
        where a.owner_id=new.owner_id
          and a.profile_id=new.profile_id
          and a.achievement_slug=c.slug
      )
  ) into threshold_reached;

  if threshold_reached then
    perform snoozer.refresh_achievements(new.owner_id,new.profile_id);
  end if;
  return new;
end
$function$;

create trigger achievement_stats_threshold_refresh
after insert or update of total_views,total_clicks on snoozer.achievement_profile_stats
for each row execute function snoozer.refresh_achievement_thresholds();

create or replace function snoozer.refresh_profile_achievements_on_publication()
returns trigger
language plpgsql
security definer
set search_path = ''
as $function$
begin
  if new.published_revision is not null
    and new.published_revision is distinct from old.published_revision then
    perform snoozer.refresh_achievements(new.owner_id,new.id);
  end if;
  return new;
end
$function$;

create trigger achievement_profile_publish_refresh
after update of published_revision on snoozer.profiles
for each row
when (new.published_revision is not null and new.published_revision is distinct from old.published_revision)
execute function snoozer.refresh_profile_achievements_on_publication();

create or replace function snoozer.refresh_referral_achievement_owner()
returns trigger
language plpgsql
security definer
set search_path = ''
as $function$
declare target_owner uuid;
begin
  if tg_op='UPDATE' and old.referrer_id is not null
    and old.referrer_id is distinct from new.referrer_id then
    perform snoozer.refresh_achievements(old.referrer_id,null);
  end if;
  target_owner:=case when tg_op='DELETE' then old.referrer_id else new.referrer_id end;
  if target_owner is not null then
    perform snoozer.refresh_achievements(target_owner,null);
  end if;
  if tg_op='DELETE' then return old; else return new; end if;
end
$function$;

create trigger achievement_referral_attribution_refresh
after insert or update of referrer_id,withdrawn_at on snoozer.referral_attributions
for each row execute function snoozer.refresh_referral_achievement_owner();

create or replace function snoozer.refresh_plan_achievement_owner()
returns trigger
language plpgsql
security definer
set search_path = ''
as $function$
declare target_owner uuid;
begin
  target_owner:=case when tg_op='DELETE' then old.owner_id else new.owner_id end;
  if target_owner is not null then
    perform snoozer.refresh_achievements(target_owner,null);
  end if;
  if tg_op='DELETE' then return old; else return new; end if;
end
$function$;

create trigger achievement_plan_entitlement_refresh
after insert or update of owner_id,plan,plan_version,starts_at,revoked_at,expires_at on snoozer.entitlement_grants
for each row execute function snoozer.refresh_plan_achievement_owner();

revoke all on function snoozer.achievement_longest_activity_streak(uuid),
  snoozer.achievement_metric_value(uuid,uuid,text,integer),
  snoozer.refresh_achievements(uuid,uuid),
  snoozer.capture_achievement_profile_metrics(),
  snoozer.refresh_achievement_thresholds(),
  snoozer.refresh_profile_achievements_on_publication(),
  snoozer.refresh_referral_achievement_owner(),
  snoozer.refresh_plan_achievement_owner()
  from public,anon,authenticated,service_role;
revoke all on function public.record_my_achievement_activity(),
  public.get_my_achievements(uuid),
  public.get_public_profile_achievements(text),
  public.owner_award_achievement(uuid,uuid,text,text),
  public.owner_revoke_achievement(uuid,text),
  public.record_achievement_event(text,uuid,uuid,text,text,bigint,jsonb,timestamptz)
  from public,anon,authenticated,service_role;
grant execute on function public.record_my_achievement_activity(),
  public.get_my_achievements(uuid) to authenticated;
grant execute on function public.get_public_profile_achievements(text) to anon,authenticated;
grant execute on function public.owner_award_achievement(uuid,uuid,text,text),
  public.owner_revoke_achievement(uuid,text) to authenticated;

grant execute on function public.record_achievement_event(text,uuid,uuid,text,text,bigint,jsonb,timestamptz)
  to service_role;

-- Re-evaluate current Snoozer facts against the new criteria. This is a
-- fresh achievement evaluation, not a conversion of any legacy badge row.
do $block$
declare
  account record;
  profile record;
begin
  for account in
    select u.id from auth.users u where u.email_confirmed_at is not null
  loop
    for profile in
      select p.id from snoozer.profiles p where p.owner_id=account.id
    loop
      perform snoozer.refresh_achievements(account.id,profile.id);
    end loop;
    perform snoozer.refresh_achievements(account.id,null);
  end loop;
end
$block$;

comment on table snoozer.achievement_catalog is
  'Private replacement catalogue. Cosmetic shop candidates are not purchasable until shop_enabled is deliberately activated.';
comment on table snoozer.achievement_awards is
  'Permanent award ledger for the replacement achievement programme; revoke fields preserve corrections and audit history.';
comment on table snoozer.achievement_events is
  'Append-only, deduplicated achievement event journal. No raw profile visitor or browser identity data is stored.';
comment on table snoozer.achievement_legacy_awards is
  'Verbatim private archive of legacy official badge awards. These rows are not converted into replacement achievements automatically.';

commit;
