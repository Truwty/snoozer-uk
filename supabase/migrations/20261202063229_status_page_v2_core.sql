begin;

create schema if not exists extensions;

-- Local migration tests use PGlite, which does not ship optional Supabase
-- extensions. Install pg_net when the target PostgreSQL server provides it.
do $status_extensions$
begin
  if pg_catalog.to_regclass('pg_catalog.pg_available_extensions') is not null
    and exists (
      select 1 from pg_catalog.pg_available_extensions
      where name = 'pg_net'
    ) then
    execute 'create extension if not exists pg_net with schema extensions';
  end if;
end
$status_extensions$;

create table if not exists public.status_components (
  id text primary key check (id ~ '^[a-z0-9][a-z0-9-]{1,63}$'),
  group_key text not null check (group_key in ('core', 'dependencies')),
  name text not null check (char_length(name) between 2 and 100),
  description text not null default '' check (char_length(description) <= 500),
  icon text not null default 'activity' check (char_length(icon) <= 40),
  sort_order integer not null default 100,
  monitor_interval_seconds integer not null default 300 check (monitor_interval_seconds between 60 and 3600),
  enabled boolean not null default true,
  public_visible boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.status_probe_results (
  id bigint generated always as identity primary key,
  component_id text not null references public.status_components(id) on delete cascade,
  state text not null check (state in ('operational', 'degraded', 'outage', 'unknown')),
  checked_at timestamptz not null default now(),
  latency_ms integer check (latency_ms is null or latency_ms between 0 and 60000),
  http_status integer check (http_status is null or http_status between 100 and 599),
  error_code text check (error_code is null or char_length(error_code) <= 80),
  source text not null default 'scheduled' check (source in ('scheduled', 'manual'))
);

create index if not exists status_probe_results_component_checked_idx
  on public.status_probe_results(component_id, checked_at desc, id desc);
create index if not exists status_probe_results_checked_idx
  on public.status_probe_results(checked_at desc);

create table if not exists public.status_uptime_rollups (
  component_id text not null references public.status_components(id) on delete cascade,
  bucket_start timestamptz not null,
  total_checks integer not null default 0 check (total_checks >= 0),
  operational_checks integer not null default 0 check (operational_checks >= 0),
  degraded_checks integer not null default 0 check (degraded_checks >= 0),
  outage_checks integer not null default 0 check (outage_checks >= 0),
  unknown_checks integer not null default 0 check (unknown_checks >= 0),
  average_latency_ms integer check (average_latency_ms is null or average_latency_ms >= 0),
  p95_latency_ms integer check (p95_latency_ms is null or p95_latency_ms >= 0),
  updated_at timestamptz not null default now(),
  primary key (component_id, bucket_start),
  check (operational_checks + degraded_checks + outage_checks + unknown_checks = total_checks)
);

create index if not exists status_uptime_rollups_bucket_idx
  on public.status_uptime_rollups(bucket_start desc);

create table if not exists public.status_incidents (
  id uuid primary key default gen_random_uuid(),
  slug text unique check (slug is null or slug ~ '^[a-z0-9][a-z0-9-]{1,119}$'),
  title text not null check (char_length(title) between 6 and 160),
  severity text not null check (severity in ('minor', 'major', 'critical')),
  status text not null default 'investigating' check (status in ('investigating', 'identified', 'monitoring', 'resolved')),
  description text not null check (char_length(description) between 10 and 2000),
  source text not null default 'owner' check (source in ('automatic', 'owner', 'legacy')),
  primary_component_id text references public.status_components(id) on delete set null,
  public_visible boolean not null default true,
  started_at timestamptz not null default now(),
  resolved_at timestamptz,
  created_by uuid references auth.users(id) on delete set null,
  updated_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (resolved_at is null or resolved_at >= started_at),
  check ((status = 'resolved') = (resolved_at is not null))
);

create index if not exists status_incidents_public_started_idx
  on public.status_incidents(public_visible, started_at desc);
create index if not exists status_incidents_status_started_idx
  on public.status_incidents(status, started_at desc);
create unique index if not exists status_incidents_one_open_auto_per_component
  on public.status_incidents(primary_component_id)
  where source = 'automatic' and resolved_at is null and primary_component_id is not null;

create table if not exists public.status_incident_components (
  incident_id uuid not null references public.status_incidents(id) on delete cascade,
  component_id text not null references public.status_components(id) on delete cascade,
  primary key (incident_id, component_id)
);

create table if not exists public.status_incident_updates (
  id uuid primary key default gen_random_uuid(),
  incident_id uuid not null references public.status_incidents(id) on delete cascade,
  status text not null check (status in ('investigating', 'identified', 'monitoring', 'resolved')),
  message text not null check (char_length(message) between 3 and 2000),
  visibility text not null default 'public' check (visibility in ('public', 'internal')),
  created_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now()
);

create index if not exists status_incident_updates_public_idx
  on public.status_incident_updates(incident_id, visibility, created_at);

create table if not exists public.status_maintenance_windows (
  id uuid primary key default gen_random_uuid(),
  slug text unique check (slug is null or slug ~ '^[a-z0-9][a-z0-9-]{1,119}$'),
  title text not null check (char_length(title) between 6 and 160),
  description text not null check (char_length(description) between 10 and 2000),
  starts_at timestamptz not null,
  ends_at timestamptz not null,
  status text not null default 'scheduled' check (status in ('scheduled', 'in_progress', 'completed', 'cancelled')),
  public_visible boolean not null default true,
  created_by uuid references auth.users(id) on delete set null,
  updated_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (ends_at > starts_at)
);

create index if not exists status_maintenance_public_start_idx
  on public.status_maintenance_windows(public_visible, status, starts_at);

create table if not exists public.status_maintenance_components (
  maintenance_id uuid not null references public.status_maintenance_windows(id) on delete cascade,
  component_id text not null references public.status_components(id) on delete cascade,
  primary key (maintenance_id, component_id)
);

create table if not exists public.status_admin_audit (
  id bigint generated always as identity primary key,
  actor_id uuid not null references auth.users(id) on delete restrict,
  action text not null check (char_length(action) between 3 and 80),
  entity_type text not null check (entity_type in ('component', 'incident', 'incident_update', 'maintenance')),
  entity_id text not null check (char_length(entity_id) between 1 and 120),
  summary text not null check (char_length(summary) between 3 and 500),
  created_at timestamptz not null default now()
);

create index if not exists status_admin_audit_created_idx
  on public.status_admin_audit(created_at desc);
create index if not exists status_admin_audit_entity_idx
  on public.status_admin_audit(entity_type, entity_id, created_at desc);

insert into public.status_components(id, group_key, name, description, icon, sort_order, monitor_interval_seconds, enabled, public_visible)
values
  ('website', 'core', 'Snoozer website', 'Main website liveness endpoint.', 'globe', 10, 300, true, true),
  ('readiness', 'core', 'Application readiness', 'Critical application dependencies and readiness endpoint.', 'activity', 20, 300, true, true),
  ('auth', 'core', 'Authentication', 'Public sign-in route availability.', 'lock', 30, 300, true, true),
  ('profile', 'core', 'Public profiles', 'Public creator profile rendering.', 'user-round', 40, 300, true, true),
  ('database', 'core', 'Database', 'Read-only database RPC availability.', 'database', 50, 300, true, true),
  ('media-storage', 'core', 'Media storage', 'Required private media bucket availability.', 'images', 60, 300, true, true),
  ('plans', 'core', 'Pricing and plans', 'Public pricing route availability.', 'credit-card', 70, 300, true, true),
  ('billing', 'core', 'Billing integration', 'Read-only verification of Snoozer’s configured Stripe account connection.', 'credit-card', 80, 300, true, true),
  ('discord-presence', 'core', 'Discord presence worker', 'Discord gateway connectivity and guild readiness heartbeat.', 'message-circle', 90, 300, true, true)
on conflict (id) do update set
  group_key = excluded.group_key,
  name = excluded.name,
  description = excluded.description,
  icon = excluded.icon,
  sort_order = excluded.sort_order,
  monitor_interval_seconds = excluded.monitor_interval_seconds,
  enabled = true,
  public_visible = true,
  updated_at = now();

alter table public.status_components enable row level security;
alter table public.status_probe_results enable row level security;
alter table public.status_uptime_rollups enable row level security;
alter table public.status_incidents enable row level security;
alter table public.status_incident_components enable row level security;
alter table public.status_incident_updates enable row level security;
alter table public.status_maintenance_windows enable row level security;
alter table public.status_maintenance_components enable row level security;
alter table public.status_admin_audit enable row level security;

revoke all on table
  public.status_components,
  public.status_probe_results,
  public.status_uptime_rollups,
  public.status_incidents,
  public.status_incident_components,
  public.status_incident_updates,
  public.status_maintenance_windows,
  public.status_maintenance_components,
  public.status_admin_audit
from public, anon, authenticated;

grant select, insert, update, delete on table
  public.status_components,
  public.status_probe_results,
  public.status_uptime_rollups,
  public.status_incidents,
  public.status_incident_components,
  public.status_incident_updates,
  public.status_maintenance_windows,
  public.status_maintenance_components,
  public.status_admin_audit
to service_role;

grant usage, select on sequence public.status_probe_results_id_seq to service_role;
grant usage, select on sequence public.status_admin_audit_id_seq to service_role;

create or replace function public.record_status_probe_batch(p_results jsonb)
returns integer
language plpgsql
set search_path = ''
as $function$
declare
  item jsonb;
  v_component text;
  v_state text;
  v_checked_at timestamptz;
  v_latency integer;
  v_http_status integer;
  v_error_code text;
  v_source text;
  v_states text[];
  v_incident_id uuid;
  v_incident_status text;
  v_slug text;
  v_severity text;
  v_title text;
  v_description text;
  v_saved integer := 0;
begin
  if p_results is null or pg_catalog.jsonb_typeof(p_results) <> 'array'
    or pg_catalog.jsonb_array_length(p_results) > 24 then
    raise exception 'invalid_status_probe_batch' using errcode = '22023';
  end if;

  for item in select value from pg_catalog.jsonb_array_elements(p_results)
  loop
    v_component := nullif(item->>'component_id', '');
    v_state := item->>'state';
    v_checked_at := coalesce(nullif(item->>'checked_at', '')::timestamptz, pg_catalog.now());
    v_latency := nullif(item->>'latency_ms', '')::integer;
    v_http_status := nullif(item->>'http_status', '')::integer;
    v_error_code := left(nullif(item->>'error_code', ''), 80);
    v_source := coalesce(nullif(item->>'source', ''), 'scheduled');

    if v_component is null
      or v_state not in ('operational', 'degraded', 'outage', 'unknown')
      or v_source not in ('scheduled', 'manual')
      or (v_latency is not null and (v_latency < 0 or v_latency > 60000))
      or (v_http_status is not null and (v_http_status < 100 or v_http_status > 599))
      or not exists (
        select 1 from public.status_components c
        where c.id = v_component and c.enabled
      ) then
      raise exception 'invalid_status_probe' using errcode = '22023';
    end if;

    insert into public.status_probe_results(
      component_id, state, checked_at, latency_ms, http_status, error_code, source
    ) values (
      v_component, v_state, v_checked_at, v_latency, v_http_status, v_error_code, v_source
    );
    v_saved := v_saved + 1;

    select pg_catalog.array_agg(recent.state order by recent.checked_at desc, recent.id desc)
    into v_states
    from (
      select p.state, p.checked_at, p.id
      from public.status_probe_results p
      where p.component_id = v_component
      order by p.checked_at desc, p.id desc
      limit 2
    ) recent;

    select i.id, i.status into v_incident_id, v_incident_status
    from public.status_incidents i
    where i.primary_component_id = v_component
      and i.source = 'automatic'
      and i.resolved_at is null
    order by i.started_at desc
    limit 1;

    if pg_catalog.cardinality(v_states) = 2
      and v_states[1] = 'outage'
      and v_states[2] = 'outage'
      and v_incident_id is null then
      select c.name into v_title
      from public.status_components c where c.id = v_component;

      v_title := coalesce(v_title, 'A Snoozer component') || ' is experiencing an outage';
      v_description := 'Automated monitoring has confirmed that this component is unavailable. Snoozer is investigating.';
      v_severity := case
        when v_component in ('website', 'readiness', 'database', 'auth') then 'critical'
        else 'major'
      end;
      v_slug := v_component || '-' || pg_catalog.substr(pg_catalog.gen_random_uuid()::text, 1, 8);

      insert into public.status_incidents(
        slug, title, severity, status, description, source, primary_component_id, public_visible, started_at
      ) values (
        v_slug, v_title, v_severity, 'investigating', v_description, 'automatic', v_component, true, v_checked_at
      )
      on conflict do nothing
      returning id into v_incident_id;

      if v_incident_id is not null then
        insert into public.status_incident_components(incident_id, component_id)
        values (v_incident_id, v_component)
        on conflict do nothing;

        insert into public.status_incident_updates(incident_id, status, message, visibility)
        values (v_incident_id, 'investigating', v_description, 'public');
      end if;
    elsif v_incident_id is not null and v_states[1] = 'operational' then
      if v_incident_status in ('investigating', 'identified') then
        update public.status_incidents
        set status = 'monitoring', updated_at = v_checked_at
        where id = v_incident_id;

        insert into public.status_incident_updates(incident_id, status, message, visibility)
        values (
          v_incident_id,
          'monitoring',
          'The affected component has passed a probe. Monitoring continues while recovery is verified.',
          'public'
        );
      elsif v_incident_status = 'monitoring'
        and pg_catalog.cardinality(v_states) = 2
        and v_states[2] = 'operational' then
        update public.status_incidents
        set status = 'resolved', resolved_at = v_checked_at, updated_at = v_checked_at
        where id = v_incident_id;

        insert into public.status_incident_updates(incident_id, status, message, visibility)
        values (
          v_incident_id,
          'resolved',
          'Two consecutive successful probes confirmed that the affected component has recovered.',
          'public'
        );
      end if;
    end if;
  end loop;

  return v_saved;
end
$function$;

revoke all on function public.record_status_probe_batch(jsonb) from public, anon, authenticated, service_role;
grant execute on function public.record_status_probe_batch(jsonb) to service_role;

create or replace function public.aggregate_status_uptime()
returns integer
language plpgsql
set search_path = ''
as $function$
declare
  v_rows integer;
begin
  insert into public.status_uptime_rollups(
    component_id, bucket_start, total_checks, operational_checks, degraded_checks,
    outage_checks, unknown_checks, average_latency_ms, p95_latency_ms, updated_at
  )
  select
    p.component_id,
    pg_catalog.date_trunc('hour', p.checked_at),
    pg_catalog.count(*)::integer,
    pg_catalog.count(*) filter (where p.state = 'operational')::integer,
    pg_catalog.count(*) filter (where p.state = 'degraded')::integer,
    pg_catalog.count(*) filter (where p.state = 'outage')::integer,
    pg_catalog.count(*) filter (where p.state = 'unknown')::integer,
    pg_catalog.round(pg_catalog.avg(p.latency_ms))::integer,
    pg_catalog.percentile_disc(0.95) within group (order by p.latency_ms) filter (where p.latency_ms is not null),
    pg_catalog.now()
  from public.status_probe_results p
  where p.checked_at >= pg_catalog.now() - interval '90 days'
  group by p.component_id, pg_catalog.date_trunc('hour', p.checked_at)
  on conflict (component_id, bucket_start) do update set
    total_checks = excluded.total_checks,
    operational_checks = excluded.operational_checks,
    degraded_checks = excluded.degraded_checks,
    outage_checks = excluded.outage_checks,
    unknown_checks = excluded.unknown_checks,
    average_latency_ms = excluded.average_latency_ms,
    p95_latency_ms = excluded.p95_latency_ms,
    updated_at = excluded.updated_at;

  get diagnostics v_rows = row_count;
  return v_rows;
end
$function$;

create or replace function public.refresh_status_maintenance_windows()
returns integer
language plpgsql
set search_path = ''
as $function$
declare
  v_started integer;
  v_completed integer;
begin
  update public.status_maintenance_windows
  set status = 'in_progress', updated_at = pg_catalog.now()
  where status = 'scheduled'
    and starts_at <= pg_catalog.now()
    and ends_at > pg_catalog.now();
  get diagnostics v_started = row_count;

  update public.status_maintenance_windows
  set status = 'completed', updated_at = pg_catalog.now()
  where status in ('scheduled', 'in_progress')
    and ends_at <= pg_catalog.now();
  get diagnostics v_completed = row_count;

  return v_started + v_completed;
end
$function$;

create or replace function public.cleanup_status_probe_history()
returns integer
language plpgsql
set search_path = ''
as $function$
declare
  v_deleted integer;
  v_rollups_deleted integer;
begin
  delete from public.status_probe_results
  where checked_at < pg_catalog.now() - interval '90 days';
  get diagnostics v_deleted = row_count;

  delete from public.status_uptime_rollups
  where bucket_start < pg_catalog.now() - interval '365 days';
  get diagnostics v_rollups_deleted = row_count;

  return v_deleted + v_rollups_deleted;
end
$function$;

revoke all on function public.aggregate_status_uptime() from public, anon, authenticated;
revoke all on function public.cleanup_status_probe_history() from public, anon, authenticated;
revoke all on function public.refresh_status_maintenance_windows() from public, anon, authenticated;
grant execute on function public.aggregate_status_uptime() to service_role;
grant execute on function public.cleanup_status_probe_history() to service_role;
grant execute on function public.refresh_status_maintenance_windows() to service_role;

-- Supabase provides pg_cron. Keep schema migrations portable to local
-- PostgreSQL test engines which do not include this optional extension.
do $status_cron$
begin
  if pg_catalog.to_regnamespace('cron') is not null then
    execute $schedule$
      select cron.schedule(
        'snoozer-status-v2-hourly-rollup',
        '12 * * * *',
        'select public.aggregate_status_uptime();'
      )
    $schedule$;
    execute $schedule$
      select cron.schedule(
        'snoozer-status-v2-maintenance-state',
        '*/5 * * * *',
        'select public.refresh_status_maintenance_windows();'
      )
    $schedule$;
    execute $schedule$
      select cron.schedule(
        'snoozer-status-v2-daily-retention',
        '25 3 * * *',
        'select public.cleanup_status_probe_history();'
      )
    $schedule$;
  end if;
end
$status_cron$;

commit;

