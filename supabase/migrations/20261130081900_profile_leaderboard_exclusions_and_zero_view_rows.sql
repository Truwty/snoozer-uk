begin;

-- Keep account-level ranking exclusions private and independent of public profile
-- preferences. One excluded owner is excluded across every profile they own.
create table if not exists snoozer.profile_leaderboard_exclusions (
  owner_id uuid primary key,
  reason text not null default 'manual exclusion',
  created_at timestamptz not null default now()
);

comment on table snoozer.profile_leaderboard_exclusions is
  'Private owner-level exclusions from public profile views leaderboards.';

alter table snoozer.profile_leaderboard_exclusions enable row level security;
revoke all on table snoozer.profile_leaderboard_exclusions
  from public, anon, authenticated, service_role;

-- Exclude the gift QA account by matching its current Auth user record. This
-- suppresses all profiles owned by the account without publishing its email.
insert into snoozer.profile_leaderboard_exclusions(owner_id, reason)
select id, 'QA gift account'
from auth.users
where lower(email) = lower('gift-qa-1794929092408@example.com')
on conflict (owner_id) do update set reason = excluded.reason;

-- Build the list from current public profiles, not from the view-counter table.
-- This means every published, activated and unrestricted profile is listed,
-- with zero views until it receives its first eligible view.
create or replace function public.get_views_leaderboard(p_period text default 'all')
returns table(username text, display_name text, avatar text, views bigint)
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  current_month date := date_trunc('month', now() at time zone 'UTC')::date;
begin
  if p_period is null or p_period not in ('all','month') then
    raise exception 'Invalid leaderboard period' using errcode='22023';
  end if;

  return query
    select
      p.username,
      v.display_name,
      v.avatar::text,
      case
        when p_period = 'month' and t.month_start = current_month
          then coalesce(t.month_views, 0)
        when p_period = 'month'
          then 0::bigint
        else coalesce(t.total_views, 0)
      end::bigint
    from snoozer.profiles p
    join snoozer.published_profiles v
      on v.profile_id = p.id and v.revision = p.published_revision
    left join snoozer.profile_view_leaderboard t
      on t.profile_id = p.id
    where p.published_revision is not null
      and v.activated_at is not null
      and not snoozer.public_profile_blocked(p.id, p.owner_id)
      and not exists (
        select 1
        from snoozer.profile_leaderboard_exclusions x
        where x.owner_id = p.owner_id
      )
    order by 4 desc, p.username asc
    limit 50;
end
$$;

commit;
