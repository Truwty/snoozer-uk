
create or replace function public.yapper_bot_event_seen(p_event_id text)
returns boolean language sql stable security definer set search_path='' as $$
  select exists(select 1 from snoozer.yapper_bot_event_receipts where event_id=p_event_id)
$$;

revoke all on function public.yapper_bot_event_seen(text) from public,anon,authenticated;
grant execute on function public.yapper_bot_event_seen(text) to service_role;

create or replace function public.yapper_bot_record_event(p_event_id text,p_event_type text)
returns boolean language plpgsql security definer set search_path='' as $$
declare inserted integer;
begin
  if char_length(coalesce(p_event_id,'')) not between 1 and 120
    or char_length(coalesce(p_event_type,'')) not between 1 and 80 then raise exception 'Invalid Yapper event receipt'; end if;
  delete from snoozer.yapper_bot_event_receipts where processed_at<now()-interval '2 days';
  insert into snoozer.yapper_bot_event_receipts(event_id,event_type) values(p_event_id,p_event_type)
    on conflict(event_id) do nothing;
  get diagnostics inserted=row_count;
  return inserted=1;
end $$;
revoke all on function public.yapper_bot_record_event(text,text) from public,anon,authenticated;
grant execute on function public.yapper_bot_record_event(text,text) to service_role;
;
