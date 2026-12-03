begin;

-- Owner Control Centre 4.0 foundations.
-- Private feature registry, deterministic rollout evaluation, scheduled Owner
-- reminders and immutable execution/notification history. No payment,
-- entitlement, moderation, account deletion or provider-worker mutations.

create table if not exists snoozer.owner_feature_flags (
  feature_key text primary key check (feature_key ~ '^[a-z][a-z0-9_]{2,79}$'),
  label text not null check (char_length(label) between 2 and 100),
  description text not null default '' check (char_length(description) <= 500),
  category text not null check (category in ('profiles','analytics','widgets','community','platform','other')),
  enabled boolean not null default false,
  rollout_percentage smallint not null default 0 check (rollout_percentage between 0 and 100),
  created_by uuid references auth.users(id) on delete set null,
  updated_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);


create table if not exists snoozer.owner_dashboard_preferences (
  owner_id uuid primary key references snoozer.platform_owners(owner_id) on delete cascade,
  hidden_widgets text[] not null default '{}'::text[],
  default_days smallint not null default 30 check (default_days in (7,30,90)),
  pinned_paths text[] not null default '{}'::text[],
  updated_at timestamptz not null default now()
);

alter table snoozer.owner_dashboard_preferences enable row level security;
revoke all on table snoozer.owner_dashboard_preferences from public, anon, authenticated, service_role;

create index if not exists owner_feature_flags_category_idx
  on snoozer.owner_feature_flags(category, feature_key);

alter table snoozer.owner_feature_flags enable row level security;
revoke all on table snoozer.owner_feature_flags from public, anon, authenticated, service_role;

insert into snoozer.owner_feature_flags(feature_key,label,description,category,enabled,rollout_percentage)
values
 ('profile_discovery_relevance_v2','Creator discovery relevance 2.0','Registry flag for a future discovery-ranking rollout. No ranking code is activated by this seed.','profiles',false,0),
 ('creator_analytics_trends_v2','Creator analytics trends 2.0','Registry flag for expanded creator analytics presentation. Existing analytics remain unchanged.','analytics',false,0),
 ('profile_widgets_extended_v2','Extended profile widgets','Registry flag for future additional profile widget types. Existing widgets remain unchanged.','widgets',false,0),
 ('community_events_v2','Community events expansion','Registry flag for future expanded event experiences. Existing announcements and event records remain unchanged.','community',false,0)
on conflict (feature_key) do nothing;

create table if not exists snoozer.owner_automation_rules (
  id uuid primary key default gen_random_uuid(),
  name text not null check (char_length(name) between 3 and 100),
  description text not null default '' check (char_length(description) <= 500),
  cadence text not null check (cadence in ('daily','weekly')),
  local_time time not null,
  timezone text not null default 'Europe/London' check (timezone = 'Europe/London'),
  notification_title text not null check (char_length(notification_title) between 4 and 120),
  notification_body text not null check (char_length(notification_body) between 10 and 1200),
  enabled boolean not null default true,
  next_run_at timestamptz not null,
  last_run_at timestamptz,
  created_by uuid references auth.users(id) on delete set null,
  updated_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists owner_automation_rules_due_idx
  on snoozer.owner_automation_rules(next_run_at)
  where enabled = true;

create table if not exists snoozer.owner_automation_runs (
  id uuid primary key default gen_random_uuid(),
  rule_id uuid not null references snoozer.owner_automation_rules(id) on delete restrict,
  scheduled_for timestamptz not null,
  status text not null check (status in ('succeeded','failed')),
  notification_count integer not null default 0 check (notification_count >= 0),
  error_code text check (error_code is null or char_length(error_code) <= 80),
  created_at timestamptz not null default now(),
  completed_at timestamptz,
  unique(rule_id, scheduled_for)
);

create index if not exists owner_automation_runs_created_idx
  on snoozer.owner_automation_runs(created_at desc);

create table if not exists snoozer.owner_automation_notifications (
  id uuid primary key default gen_random_uuid(),
  run_id uuid not null references snoozer.owner_automation_runs(id) on delete cascade,
  owner_id uuid not null references snoozer.platform_owners(owner_id) on delete cascade,
  title text not null check (char_length(title) between 4 and 120),
  body text not null check (char_length(body) between 10 and 1200),
  created_at timestamptz not null default now(),
  read_at timestamptz,
  unique(run_id, owner_id)
);

create index if not exists owner_automation_notifications_owner_created_idx
  on snoozer.owner_automation_notifications(owner_id, created_at desc);

alter table snoozer.owner_automation_rules enable row level security;
alter table snoozer.owner_automation_runs enable row level security;
alter table snoozer.owner_automation_notifications enable row level security;
revoke all on table snoozer.owner_automation_rules from public, anon, authenticated, service_role;
revoke all on table snoozer.owner_automation_runs from public, anon, authenticated, service_role;
revoke all on table snoozer.owner_automation_notifications from public, anon, authenticated, service_role;


create or replace function public.owner_dashboard_preferences_get()
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $function$
declare
  v_actor uuid := snoozer.admin_actor(false);
  v_result jsonb;
begin
  select jsonb_build_object(
    'hidden_widgets',hidden_widgets,
    'default_days',default_days,
    'pinned_paths',pinned_paths,
    'updated_at',updated_at
  ) into v_result
  from snoozer.owner_dashboard_preferences
  where owner_id=v_actor;

  return coalesce(v_result,jsonb_build_object(
    'hidden_widgets','[]'::jsonb,
    'default_days',30,
    'pinned_paths','[]'::jsonb,
    'updated_at',null
  ));
end
$function$;

create or replace function public.owner_dashboard_preferences_set(
  p_hidden_widgets text[],
  p_default_days integer,
  p_pinned_paths text[],
  p_reason text
)
returns boolean
language plpgsql
security definer
set search_path = ''
as $function$
declare
  v_actor uuid := snoozer.admin_actor(true);
  v_hidden text[] := coalesce(p_hidden_widgets,'{}'::text[]);
  v_pinned text[] := coalesce(p_pinned_paths,'{}'::text[]);
begin
  if p_default_days not in (7,30,90)
    or pg_catalog.cardinality(v_hidden)>8
    or pg_catalog.cardinality(v_pinned)>8
    or not (v_hidden <@ array['accounts','profiles','views','clicks','alerts','activity','recent_profiles','community']::text[])
    or not (v_pinned <@ array['/owner/users','/owner/profiles','/owner/moderation','/owner/support','/owner/discord','/owner/yapper','/owner/analytics','/owner/revenue','/owner/infrastructure','/owner/features','/owner/automations']::text[])
    or char_length(trim(coalesce(p_reason,''))) not between 8 and 500 then
    raise exception 'Invalid Owner dashboard preferences' using errcode = '22023';
  end if;

  insert into snoozer.owner_dashboard_preferences(owner_id,hidden_widgets,default_days,pinned_paths,updated_at)
  values(v_actor,v_hidden,p_default_days,v_pinned,now())
  on conflict(owner_id) do update set
    hidden_widgets=excluded.hidden_widgets,
    default_days=excluded.default_days,
    pinned_paths=excluded.pinned_paths,
    updated_at=now();

  insert into snoozer.admin_audit_events(actor_id,action,reason,details)
  values(v_actor,'owner.dashboard.preferences.updated',trim(p_reason),
    jsonb_build_object('hidden_widgets',v_hidden,'default_days',p_default_days,'pinned_paths',v_pinned));
  return true;
end
$function$;

create or replace function public.owner_feature_flags_snapshot()
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $function$
declare
  v_actor uuid := snoozer.admin_actor(false);
begin
  return coalesce((
    select jsonb_agg(to_jsonb(f) order by f.category, f.label)
    from (
      select feature_key,label,description,category,enabled,rollout_percentage,created_at,updated_at
      from snoozer.owner_feature_flags limit 200
    ) f
  ), '[]'::jsonb);
end
$function$;

create or replace function public.owner_feature_flag_create(
  p_key text,
  p_label text,
  p_description text,
  p_category text,
  p_enabled boolean,
  p_rollout_percentage integer,
  p_reason text
)
returns boolean
language plpgsql
security definer
set search_path = ''
as $function$
declare
  v_actor uuid := snoozer.admin_actor(true);
begin
  if p_key !~ '^[a-z][a-z0-9_]{2,79}$'
    or char_length(coalesce(p_label,'')) not between 2 and 100
    or char_length(coalesce(p_description,'')) > 500
    or p_category not in ('profiles','analytics','widgets','community','platform','other')
    or p_rollout_percentage not between 0 and 100
    or char_length(trim(coalesce(p_reason,''))) not between 8 and 500 then
    raise exception 'Invalid feature flag details' using errcode = '22023';
  end if;

  insert into snoozer.owner_feature_flags(
    feature_key,label,description,category,enabled,rollout_percentage,created_by,updated_by
  ) values (
    p_key,p_label,coalesce(p_description,''),p_category,p_enabled,p_rollout_percentage,v_actor,v_actor
  );

  insert into snoozer.admin_audit_events(actor_id,action,reason,details)
  values (v_actor,'owner.feature_flag.created',trim(p_reason),
    jsonb_build_object('feature_key',p_key,'enabled',p_enabled,'rollout_percentage',p_rollout_percentage));
  return true;
end
$function$;

create or replace function public.owner_feature_flag_set(
  p_key text,
  p_enabled boolean,
  p_rollout_percentage integer,
  p_reason text
)
returns boolean
language plpgsql
security definer
set search_path = ''
as $function$
declare
  v_actor uuid := snoozer.admin_actor(true);
  v_old_enabled boolean;
  v_old_rollout integer;
begin
  if p_key !~ '^[a-z][a-z0-9_]{2,79}$'
    or p_rollout_percentage not between 0 and 100
    or char_length(trim(coalesce(p_reason,''))) not between 8 and 500 then
    raise exception 'Invalid feature flag update' using errcode = '22023';
  end if;

  select enabled, rollout_percentage into v_old_enabled, v_old_rollout
  from snoozer.owner_feature_flags where feature_key = p_key for update;
  if not found then raise exception 'Feature flag not found' using errcode = 'P0002'; end if;

  update snoozer.owner_feature_flags
  set enabled = p_enabled, rollout_percentage = p_rollout_percentage,
      updated_by = v_actor, updated_at = now()
  where feature_key = p_key;

  insert into snoozer.admin_audit_events(actor_id,action,reason,details)
  values (v_actor,'owner.feature_flag.updated',trim(p_reason),
    jsonb_build_object('feature_key',p_key,'before',jsonb_build_object('enabled',v_old_enabled,'rollout_percentage',v_old_rollout),
      'after',jsonb_build_object('enabled',p_enabled,'rollout_percentage',p_rollout_percentage)));
  return true;
end
$function$;

create or replace function public.snoozer_feature_enabled(p_key text)
returns boolean
language plpgsql
stable
security definer
set search_path = ''
as $function$
declare
  v_user uuid := auth.uid();
  v_enabled boolean;
  v_rollout integer;
  v_bucket integer;
begin
  if v_user is null or p_key !~ '^[a-z][a-z0-9_]{2,79}$' then return false; end if;
  select enabled, rollout_percentage into v_enabled, v_rollout
  from snoozer.owner_feature_flags where feature_key = p_key;
  if not coalesce(v_enabled,false) or coalesce(v_rollout,0) <= 0 then return false; end if;
  if v_rollout >= 100 then return true; end if;
  v_bucket := mod(('x' || pg_catalog.substr(pg_catalog.md5(v_user::text || ':' || p_key),1,8))::bit(32)::bigint,100)::integer;
  return v_bucket < v_rollout;
end
$function$;

create or replace function public.owner_automation_snapshot()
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
    'rules', coalesce((
      select jsonb_agg(to_jsonb(r) order by r.enabled desc,r.next_run_at)
      from (
        select id,name,description,cadence,local_time,timezone,notification_title,notification_body,
          enabled,next_run_at,last_run_at,created_at,updated_at
        from snoozer.owner_automation_rules order by created_at desc limit 100
      ) r
    ),'[]'::jsonb),
    'runs', coalesce((
      select jsonb_agg(to_jsonb(r) order by r.created_at desc)
      from (
        select id,rule_id,scheduled_for,status,notification_count,error_code,created_at,completed_at
        from snoozer.owner_automation_runs order by created_at desc limit 50
      ) r
    ),'[]'::jsonb),
    'notifications', coalesce((
      select jsonb_agg(to_jsonb(n) order by n.created_at desc)
      from (
        select id,run_id,title,body,created_at,read_at
        from snoozer.owner_automation_notifications
        where owner_id = v_actor
        order by created_at desc limit 20
      ) n
    ),'[]'::jsonb)
  );
end
$function$;

create or replace function public.owner_automation_create(
  p_name text,
  p_description text,
  p_cadence text,
  p_local_time time,
  p_notification_title text,
  p_notification_body text,
  p_reason text
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $function$
declare
  v_actor uuid := snoozer.admin_actor(true);
  v_local_now timestamp without time zone := now() at time zone 'Europe/London';
  v_next_local timestamp without time zone;
  v_id uuid;
begin
  if char_length(trim(coalesce(p_name,''))) not between 3 and 100
    or char_length(coalesce(p_description,'')) > 500
    or p_cadence not in ('daily','weekly')
    or p_local_time is null
    or char_length(trim(coalesce(p_notification_title,''))) not between 4 and 120
    or char_length(trim(coalesce(p_notification_body,''))) not between 10 and 1200
    or char_length(trim(coalesce(p_reason,''))) not between 8 and 500 then
    raise exception 'Invalid automation rule' using errcode = '22023';
  end if;

  v_next_local := pg_catalog.date_trunc('day',v_local_now) + (p_local_time - time '00:00:00');
  if v_next_local <= v_local_now then
    v_next_local := v_next_local + case when p_cadence = 'daily' then interval '1 day' else interval '7 days' end;
  end if;

  insert into snoozer.owner_automation_rules(
    name,description,cadence,local_time,notification_title,notification_body,
    next_run_at,created_by,updated_by
  ) values (
    trim(p_name),coalesce(trim(p_description),''),p_cadence,p_local_time,
    trim(p_notification_title),trim(p_notification_body),
    v_next_local at time zone 'Europe/London',v_actor,v_actor
  ) returning id into v_id;

  insert into snoozer.admin_audit_events(actor_id,action,reason,details)
  values (v_actor,'owner.automation.created',trim(p_reason),
    jsonb_build_object('rule_id',v_id,'cadence',p_cadence,'local_time',p_local_time,'timezone','Europe/London'));
  return v_id;
end
$function$;

create or replace function public.owner_automation_set_enabled(
  p_id uuid,
  p_enabled boolean,
  p_reason text
)
returns boolean
language plpgsql
security definer
set search_path = ''
as $function$
declare
  v_actor uuid := snoozer.admin_actor(true);
  v_cadence text;
  v_local_time time;
  v_next_local timestamp without time zone;
  v_old_enabled boolean;
begin
  if char_length(trim(coalesce(p_reason,''))) not between 8 and 500 then
    raise exception 'A reason is required' using errcode = '22023';
  end if;

  select cadence,local_time,enabled into v_cadence,v_local_time,v_old_enabled
  from snoozer.owner_automation_rules where id=p_id for update;
  if not found then raise exception 'Automation rule not found' using errcode = 'P0002'; end if;

  v_next_local := pg_catalog.date_trunc('day',now() at time zone 'Europe/London') + (v_local_time - time '00:00:00');
  if v_next_local <= now() at time zone 'Europe/London' then
    v_next_local := v_next_local + case when v_cadence='daily' then interval '1 day' else interval '7 days' end;
  end if;

  update snoozer.owner_automation_rules
  set enabled=p_enabled,
      next_run_at=case when p_enabled then v_next_local at time zone 'Europe/London' else next_run_at end,
      updated_by=v_actor,updated_at=now()
  where id=p_id;

  insert into snoozer.admin_audit_events(actor_id,action,reason,details)
  values(v_actor,'owner.automation.toggled',trim(p_reason),
    jsonb_build_object('rule_id',p_id,'before_enabled',v_old_enabled,'after_enabled',p_enabled));
  return true;
end
$function$;

create or replace function public.owner_automation_notification_read(p_id uuid)
returns boolean
language plpgsql
security definer
set search_path = ''
as $function$
declare
  v_actor uuid := snoozer.admin_actor(true);
begin
  update snoozer.owner_automation_notifications
  set read_at=coalesce(read_at,now())
  where id=p_id and owner_id=v_actor;
  return found;
end
$function$;

create or replace function snoozer.owner_automation_tick()
returns integer
language plpgsql
security definer
set search_path = ''
as $function$
declare
  v_rule record;
  v_run_id uuid;
  v_count integer := 0;
  v_notification_count integer;
  v_next_local timestamp without time zone;
  v_error_code text;
begin
  loop
    select * into v_rule
    from snoozer.owner_automation_rules
    where enabled=true and next_run_at <= now()
    order by next_run_at
    limit 1
    for update skip locked;

    exit when not found;

    v_run_id := null;
    v_error_code := null;
    v_next_local := (v_rule.next_run_at at time zone 'Europe/London')
      + case when v_rule.cadence='daily' then interval '1 day' else interval '7 days' end;

    begin
      insert into snoozer.owner_automation_runs(rule_id,scheduled_for,status)
      values(v_rule.id,v_rule.next_run_at,'succeeded')
      on conflict(rule_id,scheduled_for) do nothing
      returning id into v_run_id;

      if v_run_id is not null then
        insert into snoozer.owner_automation_notifications(run_id,owner_id,title,body)
        select v_run_id,po.owner_id,v_rule.notification_title,v_rule.notification_body
        from snoozer.platform_owners po
        on conflict(run_id,owner_id) do nothing;
        get diagnostics v_notification_count = row_count;

        update snoozer.owner_automation_runs
        set notification_count=v_notification_count,completed_at=now()
        where id=v_run_id;
        v_count := v_count + 1;
      end if;
    exception when others then
      v_error_code := sqlstate;
      insert into snoozer.owner_automation_runs(
        rule_id,scheduled_for,status,notification_count,error_code,completed_at
      ) values (
        v_rule.id,v_rule.next_run_at,'failed',0,v_error_code,now()
      )
      on conflict(rule_id,scheduled_for) do nothing;
      v_count := v_count + 1;
    end;

    update snoozer.owner_automation_rules
    set last_run_at=now(),next_run_at=v_next_local at time zone 'Europe/London',updated_at=now()
    where id=v_rule.id;
  end loop;
  return v_count;
end
$function$;

create or replace function public.owner_cron_jobs_snapshot()
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $function$
declare
  v_actor uuid := snoozer.admin_actor(false);
  v_jobs jsonb := '[]'::jsonb;
  v_runs jsonb := '[]'::jsonb;
begin
  if pg_catalog.to_regclass('cron.job') is not null then
    execute $query$
      select coalesce(jsonb_agg(to_jsonb(j) order by j.jobname),'[]'::jsonb)
      from (
        select jobid,jobname,schedule,active,username
        from cron.job
        where jobname like 'snoozer-%'
        order by jobname
        limit 100
      ) j
    $query$ into v_jobs;
  end if;

  if pg_catalog.to_regclass('cron.job_run_details') is not null
    and pg_catalog.to_regclass('cron.job') is not null then
    execute $query$
      select coalesce(jsonb_agg(to_jsonb(r) order by r.started_at desc),'[]'::jsonb)
      from (
        select j.jobname,d.status,d.start_time as started_at,d.end_time as finished_at
        from cron.job_run_details d
        join cron.job j on j.jobid=d.jobid
        where j.jobname like 'snoozer-%'
        order by d.start_time desc
        limit 50
      ) r
    $query$ into v_runs;
  end if;

  return jsonb_build_object('jobs',v_jobs,'recent_runs',v_runs);
end
$function$;

-- All private functions are unreachable from client roles. The cron job runs
-- as its database owner and calls the private tick function internally.
revoke all on function snoozer.owner_automation_tick() from public,anon,authenticated,service_role;

revoke all on function public.owner_dashboard_preferences_get() from public,anon,authenticated,service_role;
revoke all on function public.owner_dashboard_preferences_set(text[],integer,text[],text) from public,anon,authenticated,service_role;
revoke all on function public.owner_feature_flags_snapshot() from public,anon,authenticated,service_role;
revoke all on function public.owner_cron_jobs_snapshot() from public,anon,authenticated,service_role;
revoke all on function public.owner_feature_flag_create(text,text,text,text,boolean,integer,text) from public,anon,authenticated,service_role;
revoke all on function public.owner_feature_flag_set(text,boolean,integer,text) from public,anon,authenticated,service_role;
revoke all on function public.snoozer_feature_enabled(text) from public,anon,authenticated,service_role;
revoke all on function public.owner_automation_snapshot() from public,anon,authenticated,service_role;
revoke all on function public.owner_automation_create(text,text,text,time,text,text,text) from public,anon,authenticated,service_role;
revoke all on function public.owner_automation_set_enabled(uuid,boolean,text) from public,anon,authenticated,service_role;
revoke all on function public.owner_automation_notification_read(uuid) from public,anon,authenticated,service_role;

grant execute on function public.owner_dashboard_preferences_get() to authenticated;
grant execute on function public.owner_dashboard_preferences_set(text[],integer,text[],text) to authenticated;
grant execute on function public.owner_feature_flags_snapshot() to authenticated;
grant execute on function public.owner_cron_jobs_snapshot() to authenticated;
grant execute on function public.owner_feature_flag_create(text,text,text,text,boolean,integer,text) to authenticated;
grant execute on function public.owner_feature_flag_set(text,boolean,integer,text) to authenticated;
grant execute on function public.snoozer_feature_enabled(text) to authenticated;
grant execute on function public.owner_automation_snapshot() to authenticated;
grant execute on function public.owner_automation_create(text,text,text,time,text,text,text) to authenticated;
grant execute on function public.owner_automation_set_enabled(uuid,boolean,text) to authenticated;
grant execute on function public.owner_automation_notification_read(uuid) to authenticated;

do $owner_automation_cron$
begin
  if pg_catalog.to_regnamespace('cron') is not null then
    perform cron.unschedule(jobid)
    from cron.job
    where jobname = 'snoozer-owner-automation-tick';

    perform cron.schedule(
      'snoozer-owner-automation-tick',
      '* * * * *',
      'select snoozer.owner_automation_tick();'
    );
  end if;
end
$owner_automation_cron$;

comment on table snoozer.owner_feature_flags is 'Private Owner-managed feature registry; evaluation uses deterministic account bucketing and never grants entitlements.';
comment on table snoozer.owner_automation_rules is 'Private scheduled Owner reminder rules. The only supported action is creating internal Owner notifications.';
comment on table snoozer.owner_automation_runs is 'Immutable execution history for scheduled Owner reminders.';
comment on table snoozer.owner_automation_notifications is 'Private per-Owner notifications produced by approved scheduled reminder rules.';

commit;
