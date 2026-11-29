-- The first 50 new Snoozer accounts receive a one-month Studio entitlement.
-- The account insert and slot reservation share one transaction, so failed grants cannot consume a place.

create table if not exists snoozer.launch_offer_campaigns (
  campaign_key text primary key check (campaign_key = 'first50-studio-month'),
  max_claims integer not null check (max_claims = 50),
  claimed_count integer not null default 0 check (claimed_count >= 0 and claimed_count <= max_claims),
  created_at timestamptz not null default now(),
  closed_at timestamptz
);

insert into snoozer.launch_offer_campaigns(campaign_key, max_claims)
values ('first50-studio-month', 50)
on conflict (campaign_key) do nothing;

alter table snoozer.launch_offer_campaigns enable row level security;
revoke all on table snoozer.launch_offer_campaigns from public, anon, authenticated, service_role;

alter table snoozer.entitlement_grants
  drop constraint if exists entitlement_grants_source_check;
alter table snoozer.entitlement_grants
  add constraint entitlement_grants_source_check
  check (source in ('stripe', 'kofi', 'gift', 'staff', 'launch_offer'));

-- Public pages receive only an aggregate count. The campaign table remains private;
-- this fixed, read-only SECURITY DEFINER function accepts no user-controlled input.
create or replace function public.get_launch_offer_status()
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  select jsonb_build_object(
    'total', max_claims,
    'claimed', claimed_count,
    'remaining', max_claims - claimed_count,
    'active', closed_at is null and claimed_count < max_claims
  )
  from snoozer.launch_offer_campaigns
  where campaign_key = 'first50-studio-month';
$$;

revoke all on function public.get_launch_offer_status() from public, anon, authenticated, service_role;
grant execute on function public.get_launch_offer_status() to anon, authenticated;

create or replace function snoozer.grant_launch_studio_signup_offer()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  reserved_count integer;
  studio_version integer;
  granted_at timestamptz;
begin
  -- Supabase anonymous sessions are not completed account registrations.
  if coalesce((to_jsonb(new)->>'is_anonymous')::boolean, false) then
    return new;
  end if;

  -- UPDATE takes a row lock and rechecks the predicate after concurrent signups
  -- finish waiting. Exactly 50 transactions can reserve a slot.
  update snoozer.launch_offer_campaigns
  set claimed_count = claimed_count + 1,
      closed_at = case
        when claimed_count + 1 >= max_claims then clock_timestamp()
        else closed_at
      end
  where campaign_key = 'first50-studio-month'
    and closed_at is null
    and claimed_count < max_claims
  returning claimed_count into reserved_count;

  if reserved_count is null then
    return new;
  end if;

  select max(version)
  into studio_version
  from snoozer.plan_versions
  where plan = 'studio';

  if studio_version is null then
    raise exception 'The Studio plan catalogue is unavailable.';
  end if;

  granted_at := clock_timestamp();
  insert into snoozer.entitlement_grants(
    owner_id, plan, plan_version, source, source_ref, starts_at, expires_at
  )
  values (
    new.id,
    'studio',
    studio_version,
    'launch_offer',
    'first50-studio-month:' || new.id::text,
    granted_at,
    granted_at + interval '1 month'
  );

  return new;
end;
$$;

revoke all on function snoozer.grant_launch_studio_signup_offer() from public, anon, authenticated, service_role;
drop trigger if exists grant_first_50_studio_month on auth.users;
create trigger grant_first_50_studio_month
after insert on auth.users
for each row
execute function snoozer.grant_launch_studio_signup_offer();
