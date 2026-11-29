
create or replace function public.yapper_bot_ticket_action(
  p_ticket_id uuid,p_actor text,p_action text,p_payload jsonb default '{}'::jsonb
) returns jsonb language plpgsql security definer set search_path='' as $$
declare ticket snoozer.yapper_bot_tickets;
begin
  if p_ticket_id is null or p_actor !~* '^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{12}$'
    or p_action not in ('claim','priority','close','reopen','waiting_member','waiting_staff','note')
    or jsonb_typeof(coalesce(p_payload,'{}'::jsonb))<>'object' then raise exception 'Invalid Yapper ticket action'; end if;
  select * into ticket from snoozer.yapper_bot_tickets where id=p_ticket_id for update;
  if not found then raise exception 'Ticket not found'; end if;
  if p_action='claim' then
    update snoozer.yapper_bot_tickets set assigned_to=p_actor,status='claimed',updated_at=now() where id=p_ticket_id returning * into ticket;
  elsif p_action='priority' then
    if p_payload->>'priority' not in ('low','normal','high','urgent') then raise exception 'Invalid ticket priority'; end if;
    update snoozer.yapper_bot_tickets set priority=p_payload->>'priority',updated_at=now() where id=p_ticket_id returning * into ticket;
  elsif p_action='close' then
    update snoozer.yapper_bot_tickets set status='closed',closed_at=now(),updated_at=now()
      where id=p_ticket_id returning * into ticket;
  elsif p_action in ('waiting_member','waiting_staff') then
    update snoozer.yapper_bot_tickets set status=p_action,closed_at=null,updated_at=now()
      where id=p_ticket_id returning * into ticket;
  elsif p_action='reopen' then
    update snoozer.yapper_bot_tickets set status='open',closed_at=null,updated_at=now() where id=p_ticket_id returning * into ticket;
  else
    if char_length(coalesce(p_payload->>'body','')) not between 1 and 3000 then raise exception 'Invalid staff note'; end if;
    insert into snoozer.yapper_bot_ticket_events(ticket_id,actor_id,event_type,payload)
      values(p_ticket_id,p_actor,'note',jsonb_build_object('body',p_payload->>'body'));
  end if;
  if p_action<>'note' then
    insert into snoozer.yapper_bot_ticket_events(ticket_id,actor_id,event_type,payload)
      values(p_ticket_id,p_actor,case when p_action='close' then 'closed' when p_action='reopen' then 'reopened'
        when p_action='claim' then 'claimed' when p_action='priority' then 'priority' else 'status' end,
        jsonb_build_object('action',p_action,'payload',coalesce(p_payload,'{}'::jsonb)));
  end if;
  return to_jsonb(ticket);
end $$;
revoke all on function public.yapper_bot_ticket_action(uuid,text,text,jsonb) from public,anon,authenticated;
grant execute on function public.yapper_bot_ticket_action(uuid,text,text,jsonb) to service_role;
;
