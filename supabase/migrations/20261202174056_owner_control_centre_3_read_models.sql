-- Owner Control Centre 3.0 read models.
-- Read access is performed through authenticated Owner-checked SECURITY DEFINER RPCs.
-- Direct table access remains revoked from anon, authenticated and service_role.

create or replace function public.owner_control_centre_dashboard()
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
    'discord_failed_jobs', (
      select count(*)::bigint from snoozer.discord_bot_jobs where status = 'failed'
    ),
    'yapper_failed_announcements', (
      select count(*)::bigint from snoozer.yapper_bot_announcement_queue where status = 'failed'
    ),
    'failed_community_deliveries', (
      select count(*)::bigint from snoozer.community_announcement_deliveries where status = 'failed'
    ),
    'discord_open_tickets', (
      select count(*)::bigint from snoozer.discord_bot_tickets where status not in ('closed','resolved')
    ),
    'yapper_open_tickets', (
      select count(*)::bigint from snoozer.yapper_bot_tickets where status not in ('closed','resolved')
    ),
    'discord_latest_interaction', (
      select processed_at from snoozer.discord_bot_interaction_receipts order by processed_at desc limit 1
    ),
    'yapper_latest_state', (
      select max(updated_at) from snoozer.yapper_bot_state
    )
  );
end
$function$;

create or replace function public.owner_discord_control_snapshot()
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
    'resources', (
      select coalesce(jsonb_agg(to_jsonb(r)), '[]'::jsonb) from (
        select guild_id,resource_key,resource_type,discord_id,name,updated_at
        from snoozer.discord_bot_resources order by resource_type,name limit 120
      ) r
    ),
    'tickets', (
      select coalesce(jsonb_agg(to_jsonb(t)), '[]'::jsonb) from (
        select id,guild_id,owner_discord_id,owner_user_id,category,subject,status,priority,
               assigned_to,claimed_by,created_at,updated_at
        from snoozer.discord_bot_tickets order by updated_at desc limit 20
      ) t
    ),
    'jobs', (
      select coalesce(jsonb_agg(to_jsonb(j)), '[]'::jsonb) from (
        select id,guild_id,job_type,status,attempts,run_at,last_error,updated_at
        from snoozer.discord_bot_jobs order by updated_at desc limit 20
      ) j
    ),
    'cases', (
      select coalesce(jsonb_agg(to_jsonb(c)), '[]'::jsonb) from (
        select id,case_number,action,status,created_at,expires_at
        from snoozer.discord_bot_moderation_cases order by created_at desc limit 12
      ) c
    ),
    'appeals', (
      select coalesce(jsonb_agg(to_jsonb(a)), '[]'::jsonb) from (
        select id,case_id,appellant_discord_id,status,created_at
        from snoozer.discord_bot_appeals order by created_at desc limit 12
      ) a
    ),
    'verifications', (
      select coalesce(jsonb_agg(to_jsonb(v)), '[]'::jsonb) from (
        select id,discord_user_id,profile_url,status,created_at
        from snoozer.discord_bot_creator_verifications order by created_at desc limit 12
      ) v
    ),
    'backups', (
      select coalesce(jsonb_agg(to_jsonb(b)), '[]'::jsonb) from (
        select id,guild_id,created_by,created_at
        from snoozer.discord_bot_server_backups order by created_at desc limit 8
      ) b
    ),
    'events', (
      select coalesce(jsonb_agg(to_jsonb(e)), '[]'::jsonb) from (
        select id,name,status,starts_at,ends_at,created_at
        from snoozer.discord_bot_scheduled_events order by starts_at desc limit 10
      ) e
    ),
    'interactions', (
      select to_jsonb(i) from (
        select interaction_type,processed_at
        from snoozer.discord_bot_interaction_receipts order by processed_at desc limit 1
      ) i
    )
  );
end
$function$;

create or replace function public.owner_yapper_control_snapshot()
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
    'resources', (
      select coalesce(jsonb_agg(to_jsonb(r)), '[]'::jsonb) from (
        select server_id,resource_key,resource_type,external_id,name,updated_at
        from snoozer.yapper_bot_resources order by resource_type,name limit 120
      ) r
    ),
    'states', (
      select coalesce(jsonb_agg(to_jsonb(s)), '[]'::jsonb) from (
        select server_id,bot_user_id,updated_at
        from snoozer.yapper_bot_state order by updated_at desc limit 10
      ) s
    ),
    'tickets', (
      select coalesce(jsonb_agg(to_jsonb(t)), '[]'::jsonb) from (
        select id,server_id,owner_id,category,subject,status,priority,assigned_to,created_at,updated_at
        from snoozer.yapper_bot_tickets order by updated_at desc limit 20
      ) t
    ),
    'queue', (
      select coalesce(jsonb_agg(to_jsonb(q)), '[]'::jsonb) from (
        select id,server_id,channel_key,title,status,attempts,last_error,updated_at
        from snoozer.yapper_bot_announcement_queue order by updated_at desc limit 20
      ) q
    ),
    'cases', (
      select coalesce(jsonb_agg(to_jsonb(c)), '[]'::jsonb) from (
        select id,case_number,action,status,target_id,created_at
        from snoozer.yapper_bot_moderation_cases order by created_at desc limit 12
      ) c
    ),
    'appeals', (
      select coalesce(jsonb_agg(to_jsonb(a)), '[]'::jsonb) from (
        select id,case_id,appellant_id,status,created_at
        from snoozer.yapper_bot_appeals order by created_at desc limit 12
      ) a
    ),
    'backups', (
      select coalesce(jsonb_agg(to_jsonb(b)), '[]'::jsonb) from (
        select id,server_id,created_by,created_at
        from snoozer.yapper_bot_backups order by created_at desc limit 8
      ) b
    )
  );
end
$function$;

create or replace function public.owner_support_queue(p_limit integer default 60)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $function$
declare
  v_actor uuid := snoozer.admin_actor(false);
  v_limit integer := least(greatest(coalesce(p_limit,60),1),100);
begin
  return jsonb_build_object(
    'discord', (
      select coalesce(jsonb_agg(to_jsonb(t)), '[]'::jsonb) from (
        select t.id,t.owner_discord_id,t.owner_user_id,t.category,t.subject,t.details,
               (select coalesce(jsonb_agg(m.message order by m.ordinality),'[]'::jsonb)
                from (select message,ordinality
                      from jsonb_array_elements(case
                  when jsonb_typeof(coalesce(t.transcript,'[]'::jsonb))='array'
                    then coalesce(t.transcript,'[]'::jsonb)
                  else '[]'::jsonb
                end) with ordinality as x(message,ordinality)
                      order by ordinality desc limit 30) m) as transcript,
               t.status,t.priority,t.assigned_to,t.created_at,t.updated_at
        from snoozer.discord_bot_tickets t order by t.updated_at desc limit v_limit
      ) t
    ),
    'yapper', (
      select coalesce(jsonb_agg(to_jsonb(t)), '[]'::jsonb) from (
        select t.id,t.owner_id,t.category,t.subject,t.details,
               (select coalesce(jsonb_agg(m.message order by m.ordinality),'[]'::jsonb)
                from (select message,ordinality
                      from jsonb_array_elements(case
                  when jsonb_typeof(coalesce(t.transcript,'[]'::jsonb))='array'
                    then coalesce(t.transcript,'[]'::jsonb)
                  else '[]'::jsonb
                end) with ordinality as x(message,ordinality)
                      order by ordinality desc limit 30) m) as transcript,
               t.status,t.priority,t.assigned_to,t.created_at,t.updated_at
        from snoozer.yapper_bot_tickets t order by t.updated_at desc limit v_limit
      ) t
    )
  );
end
$function$;

create or replace function public.owner_revenue_snapshot()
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
    'grants', (
      select coalesce(jsonb_agg(to_jsonb(g)), '[]'::jsonb) from (
        select plan,source,starts_at,expires_at,revoked_at,payment_held
        from snoozer.entitlement_grants
        where revoked_at is null and payment_held=false and starts_at<=now() and expires_at>now()
        order by expires_at desc limit 5000
      ) g
    ),
    'prices', (
      select coalesce(jsonb_agg(to_jsonb(p)), '[]'::jsonb) from (
        select plan,plan_version,billing_interval,currency,unit_amount,retired_at
        from snoozer.premium_live_prices order by plan,billing_interval
      ) p
    ),
    'checkouts', (
      select coalesce(jsonb_agg(to_jsonb(c)), '[]'::jsonb) from (
        select status,last_status,created_at,last_checked_at
        from snoozer.premium_live_checkouts order by created_at desc limit 30
      ) c
    ),
    'holds', (
      select coalesce(jsonb_agg(to_jsonb(h)), '[]'::jsonb) from (
        select reason,created_at
        from snoozer.premium_live_invoice_holds order by created_at desc limit 30
      ) h
    ),
    'policy', (
      select to_jsonb(p) from snoozer.premium_live_policy p where singleton=true limit 1
    ),
    'cosmetics', (
      select coalesce(jsonb_agg(to_jsonb(c)), '[]'::jsonb) from (
        select amount,currency,verified_at,created_at
        from snoozer.achievement_shop_purchases
        where verified_at is not null order by verified_at desc limit 1000
      ) c
    )
  );
end
$function$;

create or replace function public.owner_registry_list()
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
    select jsonb_agg(jsonb_build_object('owner_id',owner_id,'granted_at',granted_at) order by granted_at asc)
    from snoozer.platform_owners
  ),'[]'::jsonb);
end
$function$;

create or replace function public.owner_identity_search(p_query text default '')
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $function$
declare
  v_actor uuid := snoozer.admin_actor(false);
  v_query text := left(trim(coalesce(p_query,'')),120);
  v_uuid uuid := case
    when left(trim(coalesce(p_query,'')),120) ~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$'
    then left(trim(coalesce(p_query,'')),120)::uuid else null end;
  v_pattern text := '%' || replace(replace(v_query,'%','\%'),'_','\_') || '%';
begin
  return jsonb_build_object(
    'discord', (
      select coalesce(jsonb_agg(to_jsonb(d)), '[]'::jsonb) from (
        select owner_id,discord_user_id,linked_at
        from snoozer.discord_presence_links
        where v_query='' or (v_uuid is not null and owner_id=v_uuid) or (v_uuid is null and discord_user_id=v_query)
        order by linked_at desc limit 100
      ) d
    ),
    'yapper', (
      select coalesce(jsonb_agg(to_jsonb(y)), '[]'::jsonb) from (
        select user_id,yapper_user_id,username,display_name,linked_at,last_authenticated_at
        from snoozer.yapper_auth_identities
        where v_query='' or (
          v_uuid is not null and user_id=v_uuid
        ) or (
          v_uuid is null and (
            yapper_user_id=v_query
            or username ilike v_pattern escape '\'
            or coalesce(display_name,'') ilike v_pattern escape '\'
          )
        )
        order by linked_at desc limit 100
      ) y
    )
  );
end
$function$;

create or replace function public.owner_user_linked_identities(p_user uuid)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $function$
declare
  v_actor uuid := snoozer.admin_actor(false);
begin
  if p_user is null then raise exception 'User required' using errcode='22023'; end if;
  return jsonb_build_object(
    'discord', (
      select to_jsonb(d) from (
        select discord_user_id,linked_at
        from snoozer.discord_presence_links where owner_id=p_user limit 1
      ) d
    ),
    'yapper', (
      select to_jsonb(y) from (
        select yapper_user_id,username,display_name,linked_at,last_authenticated_at
        from snoozer.yapper_auth_identities where user_id=p_user limit 1
      ) y
    )
  );
end
$function$;

create or replace function public.owner_ticket_search(p_query text)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $function$
declare
  v_actor uuid := snoozer.admin_actor(false);
  v_query text := left(trim(coalesce(p_query,'')),120);
  v_uuid uuid := case
    when left(trim(coalesce(p_query,'')),120) ~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$'
    then left(trim(coalesce(p_query,'')),120)::uuid else null end;
  v_pattern text := '%' || replace(replace(v_query,'%','\%'),'_','\_') || '%';
begin
  if char_length(v_query)<2 then raise exception 'Search term too short' using errcode='22023'; end if;
  return jsonb_build_object(
    'discord', (
      select coalesce(jsonb_agg(to_jsonb(d)), '[]'::jsonb) from (
        select id,owner_discord_id,subject,category,status,updated_at
        from snoozer.discord_bot_tickets
        where subject ilike v_pattern escape '\'
          or owner_discord_id=v_query
          or (v_uuid is not null and (owner_user_id=v_uuid or id=v_uuid))
        order by updated_at desc limit 8
      ) d
    ),
    'yapper', (
      select coalesce(jsonb_agg(to_jsonb(y)), '[]'::jsonb) from (
        select id,owner_id,subject,category,status,updated_at
        from snoozer.yapper_bot_tickets
        where subject ilike v_pattern escape '\'
          or owner_id=v_query
          or (v_uuid is not null and id=v_uuid)
        order by updated_at desc limit 8
      ) y
    )
  );
end
$function$;

create or replace function public.owner_attention_inbox()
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
    with items as (
      select r.id::text as id,'Moderation report'::text as category,
             replace(r.category,'_',' ') as title,r.reason as detail,
             r.created_at,'/owner/moderation'::text as href,'urgent'::text as priority
      from snoozer.moderation_reports r where r.case_id is null
      union all
      select a.id::text,'Moderation appeal','Appeal awaiting review',
             'Status: '||a.status||' · '||a.reason,a.created_at,'/owner/moderation','urgent'
      from snoozer.moderation_appeals a where a.status in ('open','review')
      union all
      select p.id::text,'Privacy request',
             case when p.kind='export' then 'Personal data export request' else 'Account deletion request' end,
             'Status: '||p.status,p.requested_at,'/owner/privacy','urgent'
      from snoozer.privacy_requests p where p.status in ('open','review')
      union all
      select d.id::text,'Announcement delivery',
             coalesce(a.title,'Announcement')||' · '||d.provider,
             'Attempts: '||d.attempts::text||coalesce(' · '||d.last_error,''),d.updated_at,
             '/owner/announcements','normal'
      from snoozer.community_announcement_deliveries d
      left join snoozer.community_announcements a on a.id=d.announcement_id
      where d.status='failed'
      union all
      select j.id::text,'Discord job',replace(j.job_type,'_',' ')||' failed',
             'Attempts: '||j.attempts::text||coalesce(' · '||j.last_error,''),j.updated_at,
             '/owner/discord','normal'
      from snoozer.discord_bot_jobs j where j.status='failed'
      union all
      select q.id::text,'Yapper announcement',q.title,
             q.channel_key||' · attempts: '||q.attempts::text||coalesce(' · '||q.last_error,''),q.updated_at,
             '/owner/yapper','normal'
      from snoozer.yapper_bot_announcement_queue q where q.status='failed'
      union all
      select b.id::text,'Status bug report',b.title,
             b.category||' · '||b.status,b.created_at,'/owner/system','normal'
      from public.status_bug_reports b where b.status in ('new','reviewing')
      union all
      select i.id::text,'Public incident',i.title,
             i.severity||' · '||i.status,i.started_at,'/owner/status','urgent'
      from public.status_incidents i where i.status<>'resolved' and i.public_visible=true
    )
    select jsonb_agg(to_jsonb(i) order by i.created_at desc)
    from (select * from items order by created_at desc limit 150) i
  ),'[]'::jsonb);
end
$function$;

-- Every function is callable only through an authenticated session whose
-- current user is present in the private platform Owner registry.
revoke all on function public.owner_control_centre_dashboard() from public,anon,authenticated,service_role;
revoke all on function public.owner_discord_control_snapshot() from public,anon,authenticated,service_role;
revoke all on function public.owner_yapper_control_snapshot() from public,anon,authenticated,service_role;
revoke all on function public.owner_support_queue(integer) from public,anon,authenticated,service_role;
revoke all on function public.owner_revenue_snapshot() from public,anon,authenticated,service_role;
revoke all on function public.owner_registry_list() from public,anon,authenticated,service_role;
revoke all on function public.owner_identity_search(text) from public,anon,authenticated,service_role;
revoke all on function public.owner_user_linked_identities(uuid) from public,anon,authenticated,service_role;
revoke all on function public.owner_ticket_search(text) from public,anon,authenticated,service_role;
revoke all on function public.owner_attention_inbox() from public,anon,authenticated,service_role;

grant execute on function public.owner_control_centre_dashboard() to authenticated;
grant execute on function public.owner_discord_control_snapshot() to authenticated;
grant execute on function public.owner_yapper_control_snapshot() to authenticated;
grant execute on function public.owner_support_queue(integer) to authenticated;
grant execute on function public.owner_revenue_snapshot() to authenticated;
grant execute on function public.owner_registry_list() to authenticated;
grant execute on function public.owner_identity_search(text) to authenticated;
grant execute on function public.owner_user_linked_identities(uuid) to authenticated;
grant execute on function public.owner_ticket_search(text) to authenticated;
grant execute on function public.owner_attention_inbox() to authenticated;

comment on function public.owner_control_centre_dashboard() is 'Owner-checked aggregate operational counts and persisted activity timestamps. Does not claim live provider connectivity.';
comment on function public.owner_discord_control_snapshot() is 'Owner-only read model for Discord community operations.';
comment on function public.owner_yapper_control_snapshot() is 'Owner-only read model for Yapper community operations.';
comment on function public.owner_support_queue(integer) is 'Owner-only consolidated read model for private Discord and Yapper support tickets.';
comment on function public.owner_revenue_snapshot() is 'Owner-only view of product entitlements and verified payment configuration; not an accounting ledger.';
comment on function public.owner_registry_list() is 'Owner-only read-only view of the private platform Owner registry.';
comment on function public.owner_identity_search(text) is 'Owner-only search of explicitly linked Discord and Yapper identities.';
comment on function public.owner_user_linked_identities(uuid) is 'Owner-only linked identity details for a single Snoozer account.';
comment on function public.owner_ticket_search(text) is 'Owner-only search of ticket subjects and external account references; message bodies are excluded.';
comment on function public.owner_attention_inbox() is 'Owner-only aggregation of moderation, privacy, status and failed integration queues.';

notify pgrst, 'reload schema';

