begin;

alter table snoozer.account_notifications
  drop constraint if exists account_notifications_kind_check;
alter table snoozer.account_notifications
  add constraint account_notifications_kind_check
  check (kind in (
    'restriction',
    'reinstatement',
    'premium_granted',
    'premium_revoked',
    'appeal_review',
    'guestbook_message',
    'achievement_awarded',
    'achievement_revoked',
    'seasonal_giveaway_won'
  ));

-- A completed, random seasonal draw creates one generic in-app notice for the
-- selected account. The existing account-notice trigger queues optional email
-- delivery only through the established server-side notification worker.
create or replace function snoozer.notify_seasonal_giveaway_winner()
returns trigger
language plpgsql
security definer
set search_path = ''
as $function$
declare winner uuid;
begin
  if new.action <> 'seasonal.giveaway_drawn' then return new; end if;
  if jsonb_typeof(new.details) <> 'object'
    or coalesce(new.details->>'winner_selected','false') <> 'true' then
    return new;
  end if;

  winner := nullif(new.details->>'winner_owner_id','')::uuid;
  if winner is null then return new; end if;

  insert into snoozer.account_notifications(user_id,kind,title,body)
  values(
    winner,
    'seasonal_giveaway_won',
    'You won a Snoozer seasonal giveaway',
    'You were selected as the winner of a seasonal Snoozer giveaway. Open your account notifications and contact Snoozer Support to arrange prize fulfilment.'
  );

  return new;
end
$function$;

revoke all on function snoozer.notify_seasonal_giveaway_winner()
  from public,anon,authenticated,service_role;

drop trigger if exists seasonal_giveaway_winner_notification
  on snoozer.admin_audit_events;
create trigger seasonal_giveaway_winner_notification
after insert on snoozer.admin_audit_events
for each row
when (new.action='seasonal.giveaway_drawn')
execute function snoozer.notify_seasonal_giveaway_winner();

comment on function snoozer.notify_seasonal_giveaway_winner() is
  'Creates one generic private inbox notification for the selected seasonal giveaway winner. Public APIs never expose winner identity.';

commit;
