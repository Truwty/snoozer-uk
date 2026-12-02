begin;

create or replace function public.assert_status_owner_aal2()
returns uuid
language plpgsql
stable
security definer
set search_path = ''
as $function$
declare
  v_actor uuid := auth.uid();
begin
  if v_actor is null
    or coalesce(auth.jwt()->>'aal', '') <> 'aal2'
    or coalesce(public.is_platform_owner(), false) is not true then
    raise exception 'Status administration requires Owner MFA (AAL2)'
      using errcode = '42501';
  end if;
  return v_actor;
end
$function$;

revoke all on function public.assert_status_owner_aal2() from public, anon, authenticated, service_role;

create or replace function public.owner_status_set_component(
  p_component text,
  p_enabled boolean
)
returns boolean
language plpgsql
security definer
set search_path = ''
as $function$
declare
  v_actor uuid := public.assert_status_owner_aal2();
  v_name text;
begin
  update public.status_components
  set enabled = p_enabled, updated_at = now()
  where id = p_component
  returning name into v_name;

  if v_name is null then
    return false;
  end if;

  insert into public.status_admin_audit(actor_id, action, entity_type, entity_id, summary)
  values (
    v_actor,
    case when p_enabled then 'component.enable' else 'component.disable' end,
    'component',
    p_component,
    case when p_enabled then 'Enabled monitoring for ' else 'Disabled monitoring for ' end || v_name
  );
  return true;
end
$function$;

create or replace function public.owner_status_create_incident(
  p_title text,
  p_description text,
  p_severity text,
  p_component_ids text[]
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $function$
declare
  v_actor uuid := public.assert_status_owner_aal2();
  v_id uuid := gen_random_uuid();
  v_slug text;
  v_component_count integer;
begin
  if char_length(btrim(coalesce(p_title, ''))) not between 6 and 160
    or char_length(btrim(coalesce(p_description, ''))) not between 10 and 2000
    or p_severity not in ('minor', 'major', 'critical') then
    raise exception 'Invalid incident details' using errcode = '22023';
  end if;

  v_component_count := coalesce(cardinality(p_component_ids), 0);
  if v_component_count < 1 or v_component_count > 10
    or exists (
      select 1
      from unnest(p_component_ids) selected(component_id)
      left join public.status_components c on c.id = selected.component_id and c.enabled
      where c.id is null
    ) then
    raise exception 'Select between one and ten enabled components' using errcode = '22023';
  end if;

  v_slug := pg_catalog.left(
    pg_catalog.trim(both '-' from pg_catalog.regexp_replace(pg_catalog.lower(p_title), '[^a-z0-9]+', '-', 'g')),
    90
  ) || '-' || pg_catalog.substr(v_id::text, 1, 8);

  insert into public.status_incidents(
    id, slug, title, severity, status, description, source,
    public_visible, started_at, created_by, updated_by
  ) values (
    v_id, v_slug, btrim(p_title), p_severity, 'investigating',
    btrim(p_description), 'owner', true, now(), v_actor, v_actor
  );

  insert into public.status_incident_components(incident_id, component_id)
  select v_id, selected.component_id
  from unnest(p_component_ids) selected(component_id)
  on conflict do nothing;

  insert into public.status_incident_updates(incident_id, status, message, visibility, created_by)
  values (v_id, 'investigating', btrim(p_description), 'public', v_actor);

  insert into public.status_admin_audit(actor_id, action, entity_type, entity_id, summary)
  values (v_actor, 'incident.create', 'incident', v_id::text, 'Created incident: ' || btrim(p_title));

  return v_id;
end
$function$;

create or replace function public.owner_status_update_incident(
  p_incident uuid,
  p_status text,
  p_severity text,
  p_message text
)
returns boolean
language plpgsql
security definer
set search_path = ''
as $function$
declare
  v_actor uuid := public.assert_status_owner_aal2();
  v_title text;
begin
  if p_status not in ('investigating', 'identified', 'monitoring', 'resolved')
    or p_severity not in ('minor', 'major', 'critical')
    or char_length(btrim(coalesce(p_message, ''))) not between 3 and 2000 then
    raise exception 'Invalid incident update' using errcode = '22023';
  end if;

  update public.status_incidents
  set status = p_status,
      severity = p_severity,
      resolved_at = case when p_status = 'resolved' then coalesce(resolved_at, now()) else null end,
      updated_at = now(),
      updated_by = v_actor
  where id = p_incident
  returning title into v_title;

  if v_title is null then
    return false;
  end if;

  insert into public.status_incident_updates(incident_id, status, message, visibility, created_by)
  values (p_incident, p_status, btrim(p_message), 'public', v_actor);

  insert into public.status_admin_audit(actor_id, action, entity_type, entity_id, summary)
  values (v_actor, 'incident.update', 'incident', p_incident::text, 'Updated incident: ' || v_title || ' → ' || p_status);

  return true;
end
$function$;

create or replace function public.owner_status_create_maintenance(
  p_title text,
  p_description text,
  p_starts_at timestamptz,
  p_ends_at timestamptz,
  p_component_ids text[]
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $function$
declare
  v_actor uuid := public.assert_status_owner_aal2();
  v_id uuid := gen_random_uuid();
  v_slug text;
  v_component_count integer;
  v_state text;
begin
  if char_length(btrim(coalesce(p_title, ''))) not between 6 and 160
    or char_length(btrim(coalesce(p_description, ''))) not between 10 and 2000
    or p_starts_at is null or p_ends_at is null or p_ends_at <= p_starts_at
    or p_ends_at <= now() then
    raise exception 'Invalid maintenance window' using errcode = '22023';
  end if;

  v_component_count := coalesce(cardinality(p_component_ids), 0);
  if v_component_count < 1 or v_component_count > 10
    or exists (
      select 1
      from unnest(p_component_ids) selected(component_id)
      left join public.status_components c on c.id = selected.component_id and c.enabled
      where c.id is null
    ) then
    raise exception 'Select between one and ten enabled components' using errcode = '22023';
  end if;

  v_slug := pg_catalog.left(
    pg_catalog.trim(both '-' from pg_catalog.regexp_replace(pg_catalog.lower(p_title), '[^a-z0-9]+', '-', 'g')),
    90
  ) || '-' || pg_catalog.substr(v_id::text, 1, 8);
  v_state := case when p_starts_at <= now() then 'in_progress' else 'scheduled' end;

  insert into public.status_maintenance_windows(
    id, slug, title, description, starts_at, ends_at, status, public_visible, created_by, updated_by
  ) values (
    v_id, v_slug, btrim(p_title), btrim(p_description), p_starts_at, p_ends_at,
    v_state, true, v_actor, v_actor
  );

  insert into public.status_maintenance_components(maintenance_id, component_id)
  select v_id, selected.component_id
  from unnest(p_component_ids) selected(component_id)
  on conflict do nothing;

  insert into public.status_admin_audit(actor_id, action, entity_type, entity_id, summary)
  values (v_actor, 'maintenance.create', 'maintenance', v_id::text, 'Scheduled maintenance: ' || btrim(p_title));

  return v_id;
end
$function$;

create or replace function public.owner_status_update_maintenance(
  p_maintenance uuid,
  p_status text
)
returns boolean
language plpgsql
security definer
set search_path = ''
as $function$
declare
  v_actor uuid := public.assert_status_owner_aal2();
  v_title text;
begin
  if p_status not in ('in_progress', 'completed', 'cancelled') then
    raise exception 'Invalid maintenance state' using errcode = '22023';
  end if;

  update public.status_maintenance_windows
  set status = p_status, updated_at = now(), updated_by = v_actor
  where id = p_maintenance and status <> 'completed' and status <> 'cancelled'
  returning title into v_title;

  if v_title is null then
    return false;
  end if;

  insert into public.status_admin_audit(actor_id, action, entity_type, entity_id, summary)
  values (v_actor, 'maintenance.update', 'maintenance', p_maintenance::text, 'Updated maintenance: ' || v_title || ' → ' || p_status);

  return true;
end
$function$;

revoke all on function public.owner_status_set_component(text, boolean) from public, anon, service_role;
revoke all on function public.owner_status_create_incident(text, text, text, text[]) from public, anon, service_role;
revoke all on function public.owner_status_update_incident(uuid, text, text, text) from public, anon, service_role;
revoke all on function public.owner_status_create_maintenance(text, text, timestamptz, timestamptz, text[]) from public, anon, service_role;
revoke all on function public.owner_status_update_maintenance(uuid, text) from public, anon, service_role;

grant execute on function public.owner_status_set_component(text, boolean) to authenticated;
grant execute on function public.owner_status_create_incident(text, text, text, text[]) to authenticated;
grant execute on function public.owner_status_update_incident(uuid, text, text, text) to authenticated;
grant execute on function public.owner_status_create_maintenance(text, text, timestamptz, timestamptz, text[]) to authenticated;
grant execute on function public.owner_status_update_maintenance(uuid, text) to authenticated;

commit;
