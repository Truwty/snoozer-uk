begin;

-- Phase 6: notify members when replacement achievements are awarded or revoked.
-- Keep the existing account inbox and optional email outbox as the delivery path.
-- Notification copy is generic: award reasons, private notes and identity data stay private.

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
    'achievement_revoked'
  ));

create or replace function snoozer.notify_achievement_award()
returns trigger
language plpgsql
security definer
set search_path = ''
as $function$
declare
  notification_kind text;
  notification_title text;
  notification_body text;
begin
  if tg_op = 'INSERT' then
    if new.revoked_at is not null or new.award_source = 'legacy' then
      return new;
    end if;

    notification_kind := 'achievement_awarded';
    notification_title := 'Achievement unlocked';
    notification_body := 'You earned a Snoozer achievement. Open Studio → Achievements to view your collection.';
  else
    if old.revoked_at is null and new.revoked_at is not null then
      notification_kind := 'achievement_revoked';
      notification_title := 'Achievement revoked';
      notification_body := 'A Snoozer achievement was removed from your account or one of your profiles. Open Studio → Achievements to review your collection.';
    elsif old.revoked_at is not null and new.revoked_at is null then
      notification_kind := 'achievement_awarded';
      notification_title := 'Achievement restored';
      notification_body := 'A Snoozer achievement was restored to your account or one of your profiles. Open Studio → Achievements to view your collection.';
    elsif new.revoked_at is null and new.awarded_at is distinct from old.awarded_at then
      notification_kind := 'achievement_awarded';
      notification_title := 'Achievement awarded';
      notification_body := 'A Snoozer achievement was awarded to your account or one of your profiles. Open Studio → Achievements to view your collection.';
    else
      return new;
    end if;
  end if;

  insert into snoozer.account_notifications(user_id,kind,title,body)
  values(new.owner_id,notification_kind,notification_title,notification_body);

  return new;
end
$function$;

revoke all on function snoozer.notify_achievement_award()
  from public, anon, authenticated, service_role;

create trigger achievement_account_notification
after insert or update on snoozer.achievement_awards
for each row execute function snoozer.notify_achievement_award();

comment on function snoozer.notify_achievement_award() is
  'Creates generic account inbox notices for new, restored and revoked achievements. Does not copy achievement reasons or private award metadata into notices.';

commit;
