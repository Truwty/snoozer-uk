-- Fix the Owner community worker claim query.
-- PostgreSQL requires data-modifying CTEs to be at the top level of a statement.
-- Keep exhausted-lease auditing and queue claiming in one top-level WITH query.

create or replace function public.owner_community_dispatch_claim(
  p_platform text,
  p_server_id text,
  p_limit integer default 5
) returns jsonb
language plpgsql
security definer
set search_path = ''
as $function$
declare
  v_role text := coalesce(auth.jwt()->>'role','');
  v_limit integer := least(greatest(coalesce(p_limit,5),1),20);
  v_result jsonb;
begin
  if v_role <> 'service_role' then
    raise exception 'Worker service role required' using errcode='42501';
  end if;
  if p_platform not in ('discord','yapper') or coalesce(p_server_id,'')='' then
    raise exception 'Invalid worker dispatch scope' using errcode='22023';
  end if;

  with exhausted as (
    update snoozer.owner_community_dispatch_queue q
    set status='failed',
        locked_at=null,
        last_error='Worker lease expired after the maximum delivery attempts',
        updated_at=now()
    where q.platform=p_platform
      and q.server_id=p_server_id
      and q.status='processing'
      and q.attempts>=3
      and q.locked_at<now()-interval '2 minutes'
    returning q.id,q.platform,q.ticket_id,q.actor_id,q.last_error
  ),
  exhausted_audit as (
    insert into snoozer.admin_audit_events(actor_id,action,reason,details)
    select actor_id,
      'community.ticket.reply.failed',
      'The worker lease expired after the maximum delivery attempts',
      jsonb_build_object(
        'dispatch_id',id,
        'platform',platform,
        'ticket_id',ticket_id,
        'error',last_error
      )
    from exhausted
    returning id
  ),
  audit_guard as (
    select count(*) as audited_count from exhausted_audit
  ),
  ready as (
    select q.id
    from snoozer.owner_community_dispatch_queue q
    where q.platform=p_platform
      and q.server_id=p_server_id
      and q.attempts<3
      and (
        (q.status='queued' and q.next_attempt_at<=now())
        or (q.status='processing' and q.locked_at<now()-interval '2 minutes')
      )
    order by q.created_at asc
    limit v_limit
    for update skip locked
  ),
  claimed as (
    update snoozer.owner_community_dispatch_queue q
    set status='processing',
        attempts=q.attempts+1,
        locked_at=now(),
        updated_at=now()
    from ready r
    where q.id=r.id
    returning q.id,q.platform,q.server_id,q.destination_id,q.ticket_id,
              q.actor_id,q.action,q.payload,q.attempts
  )
  select coalesce(jsonb_agg(to_jsonb(c2)),'[]'::jsonb)
  into v_result
  from (
    select c.*,
      case
        when c.platform='discord' then d.owner_discord_id
        else y.owner_id
      end as target_member_id
    from claimed c
    left join snoozer.discord_bot_tickets d
      on c.platform='discord' and d.id=c.ticket_id
    left join snoozer.yapper_bot_tickets y
      on c.platform='yapper' and y.id=c.ticket_id
  ) c2
  cross join audit_guard;

  return coalesce(v_result,'[]'::jsonb);
end
$function$;

revoke all on function public.owner_community_dispatch_claim(text,text,integer)
  from public,anon,authenticated,service_role;
grant execute on function public.owner_community_dispatch_claim(text,text,integer)
  to service_role;

notify pgrst, 'reload schema';

