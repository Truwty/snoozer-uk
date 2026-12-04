begin;
update snoozer.achievement_catalog set icon_key='list-checks',updated_at=now() where slug='staff-ticket-support';
notify pgrst,'reload schema';
commit;

