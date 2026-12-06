begin;

-- Persist only the progress of the first-time Studio guide. Profile content,
-- publication state and billing entitlements remain on their existing paths.
create table snoozer.profile_onboarding_progress (
  owner_id uuid not null references auth.users(id) on delete cascade,
  profile_id uuid not null,
  flow_version smallint not null default 1 check (flow_version = 1),
  current_step smallint not null default 0 check (current_step between 0 and 4),
  completed boolean not null default false,
  dismissed boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  primary key (owner_id, profile_id),
  foreign key (owner_id, profile_id)
    references snoozer.profiles(owner_id, id) on delete cascade,
  check (not completed or current_step = 4)
);

alter table snoozer.profile_onboarding_progress enable row level security;
revoke all on table snoozer.profile_onboarding_progress from public, anon, authenticated, service_role;
grant usage on schema snoozer to authenticated;

create or replace function snoozer.get_my_profile_onboarding(
  p_profile uuid,
  p_initialise boolean default false
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $function$
declare
  v_owner uuid := auth.uid();
  v_progress jsonb;
begin
  if v_owner is null then
    raise exception 'Authentication required' using errcode = '28000';
  end if;

  if not exists (
    select 1 from snoozer.profiles p
    where p.id = p_profile and p.owner_id = v_owner
  ) then
    raise exception 'Profile not found' using errcode = '42501';
  end if;

  if p_initialise then
    insert into snoozer.profile_onboarding_progress (owner_id, profile_id)
    values (v_owner, p_profile)
    on conflict (owner_id, profile_id) do nothing;
  end if;

  select jsonb_build_object(
    'flow_version', progress.flow_version,
    'current_step', progress.current_step,
    'completed', progress.completed,
    'dismissed', progress.dismissed,
    'updated_at', progress.updated_at
  )
  into v_progress
  from snoozer.profile_onboarding_progress progress
  where progress.owner_id = v_owner and progress.profile_id = p_profile;

  return v_progress;
end
$function$;

create or replace function snoozer.update_my_profile_onboarding(
  p_profile uuid,
  p_current_step integer,
  p_completed boolean default false,
  p_dismissed boolean default false
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $function$
declare
  v_owner uuid := auth.uid();
  v_progress jsonb;
begin
  if v_owner is null then
    raise exception 'Authentication required' using errcode = '28000';
  end if;

  if p_current_step is null or p_current_step not between 0 and 4
    or p_completed is null or p_dismissed is null
    or (p_completed and p_current_step <> 4)
  then
    raise exception 'Invalid onboarding progress' using errcode = '22023';
  end if;

  if not exists (
    select 1 from snoozer.profiles p
    where p.id = p_profile and p.owner_id = v_owner
  ) then
    raise exception 'Profile not found' using errcode = '42501';
  end if;

  insert into snoozer.profile_onboarding_progress (
    owner_id, profile_id, current_step, completed, dismissed, updated_at
  )
  values (
    v_owner, p_profile, p_current_step, p_completed, p_dismissed, now()
  )
  on conflict (owner_id, profile_id) do update
  set current_step = excluded.current_step,
      completed = excluded.completed,
      dismissed = excluded.dismissed,
      updated_at = now()
  returning jsonb_build_object(
    'flow_version', flow_version,
    'current_step', current_step,
    'completed', completed,
    'dismissed', dismissed,
    'updated_at', updated_at
  ) into v_progress;

  return v_progress;
end
$function$;

-- The application uses Supabase's exposed public schema. These narrow
-- wrappers delegate to the internal owner-checked functions; the progress
-- table itself remains inaccessible to browser roles.
create or replace function public.get_my_profile_onboarding(
  p_profile uuid,
  p_initialise boolean default false
)
returns jsonb
language sql
set search_path = ''
as $function$
  select snoozer.get_my_profile_onboarding(p_profile, p_initialise)
$function$;

create or replace function public.update_my_profile_onboarding(
  p_profile uuid,
  p_current_step integer,
  p_completed boolean default false,
  p_dismissed boolean default false
)
returns jsonb
language sql
set search_path = ''
as $function$
  select snoozer.update_my_profile_onboarding(
    p_profile, p_current_step, p_completed, p_dismissed
  )
$function$;

revoke execute on function snoozer.get_my_profile_onboarding(uuid, boolean) from public, anon, service_role;
revoke execute on function snoozer.update_my_profile_onboarding(uuid, integer, boolean, boolean) from public, anon, service_role;
grant execute on function snoozer.get_my_profile_onboarding(uuid, boolean) to authenticated;
grant execute on function snoozer.update_my_profile_onboarding(uuid, integer, boolean, boolean) to authenticated;
revoke execute on function public.get_my_profile_onboarding(uuid, boolean) from public, anon, service_role;
revoke execute on function public.update_my_profile_onboarding(uuid, integer, boolean, boolean) from public, anon, service_role;
grant execute on function public.get_my_profile_onboarding(uuid, boolean) to authenticated;
grant execute on function public.update_my_profile_onboarding(uuid, integer, boolean, boolean) to authenticated;

commit;
