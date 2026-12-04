begin;

-- Keep the old validator available so v1 payloads can still be checked by
-- compatibility callers while all profile columns move to the new validator.
alter function snoozer.valid_profile_widgets(jsonb) rename to valid_profile_widgets_v1;

create function snoozer.valid_profile_widgets(p_value jsonb) returns boolean
language plpgsql immutable set search_path = '' as $$
declare item jsonb;
declare legacy_value jsonb;
declare entry_count integer;
declare unique_count integer;
declare pinned_count integer;
declare target timestamptz;
begin
  if jsonb_typeof(p_value) is distinct from 'object'
    or pg_column_size(p_value) > 32768 then
    return false;
  end if;

  if p_value->>'version' = '1' then
    return snoozer.valid_profile_widgets_v1(p_value);
  end if;

  if p_value->>'version' is distinct from '2'
    or p_value - array[
      'version','order','guestbook','testimonials','poll','faq',
      'tabs','updates','availability','reactions','presentation'
    ] <> '{}'::jsonb
    or jsonb_typeof(p_value->'order') is distinct from 'array'
    or jsonb_array_length(p_value->'order') <> 8
    or jsonb_typeof(p_value->'tabs') is distinct from 'object'
    or jsonb_typeof(p_value->'updates') is distinct from 'object'
    or jsonb_typeof(p_value->'availability') is distinct from 'object'
    or jsonb_typeof(p_value->'reactions') is distinct from 'object'
    or jsonb_typeof(p_value->'presentation') is distinct from 'object'
  then
    return false;
  end if;

  select count(*),count(distinct value) into entry_count,unique_count
    from jsonb_array_elements_text(p_value->'order');
  if entry_count <> 8 or unique_count <> 8 or exists (
    select 1 from jsonb_array_elements_text(p_value->'order') x(value)
    where x.value not in ('guestbook','testimonials','poll','faq','tabs','updates','availability','reactions')
  ) then return false; end if;

  -- Validate the original four widget objects with the original strict rules.
  legacy_value := jsonb_build_object(
    'version',1,
    'order',jsonb_build_array('guestbook','testimonials','poll','faq'),
    'guestbook',p_value->'guestbook',
    'testimonials',p_value->'testimonials',
    'poll',p_value->'poll',
    'faq',p_value->'faq'
  );
  if not snoozer.valid_profile_widgets_v1(legacy_value) then return false; end if;

  if (p_value->'tabs') - array['enabled','heading','items'] <> '{}'::jsonb
    or jsonb_typeof(p_value->'tabs'->'enabled') is distinct from 'boolean'
    or jsonb_typeof(p_value->'tabs'->'heading') is distinct from 'string'
    or char_length(btrim(p_value->'tabs'->>'heading')) not between 1 and 80
    or jsonb_typeof(p_value->'tabs'->'items') is distinct from 'array'
    or jsonb_array_length(p_value->'tabs'->'items') > 5
    or ((p_value->'tabs'->>'enabled')::boolean and jsonb_array_length(p_value->'tabs'->'items') < 1)
  then return false; end if;
  for item in select value from jsonb_array_elements(p_value->'tabs'->'items') loop
    if jsonb_typeof(item) is distinct from 'object'
      or item - array['id','title','body','url','buttonLabel'] <> '{}'::jsonb
      or coalesce(item->>'id','') !~ '^[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[1-8][0-9a-fA-F]{3}-[89abAB][0-9a-fA-F]{3}-[0-9a-fA-F]{12}$'
      or jsonb_typeof(item->'title') is distinct from 'string'
      or char_length(btrim(item->>'title')) not between 1 and 40
      or jsonb_typeof(item->'body') is distinct from 'string'
      or char_length(btrim(item->>'body')) not between 1 and 1000
      or (item ? 'url' and (jsonb_typeof(item->'url') is distinct from 'string'
        or char_length(item->>'url') > 2048 or item->>'url' !~* '^https?://[^[:space:]]+$'))
      or (item ? 'buttonLabel' and (jsonb_typeof(item->'buttonLabel') is distinct from 'string'
        or char_length(item->>'buttonLabel') > 40))
    then return false; end if;
  end loop;
  select count(*),count(distinct value->>'id') into entry_count,unique_count
    from jsonb_array_elements(p_value->'tabs'->'items');
  if entry_count <> unique_count then return false; end if;

  if (p_value->'updates') - array['enabled','heading','items'] <> '{}'::jsonb
    or jsonb_typeof(p_value->'updates'->'enabled') is distinct from 'boolean'
    or jsonb_typeof(p_value->'updates'->'heading') is distinct from 'string'
    or char_length(btrim(p_value->'updates'->>'heading')) not between 1 and 80
    or jsonb_typeof(p_value->'updates'->'items') is distinct from 'array'
    or jsonb_array_length(p_value->'updates'->'items') > 8
    or ((p_value->'updates'->>'enabled')::boolean and jsonb_array_length(p_value->'updates'->'items') < 1)
  then return false; end if;
  pinned_count := 0;
  for item in select value from jsonb_array_elements(p_value->'updates'->'items') loop
    if jsonb_typeof(item) is distinct from 'object'
      or item - array['id','title','body','url','buttonLabel','pinned'] <> '{}'::jsonb
      or coalesce(item->>'id','') !~ '^[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[1-8][0-9a-fA-F]{3}-[89abAB][0-9a-fA-F]{3}-[0-9a-fA-F]{12}$'
      or jsonb_typeof(item->'title') is distinct from 'string'
      or char_length(btrim(item->>'title')) not between 1 and 80
      or jsonb_typeof(item->'body') is distinct from 'string'
      or char_length(btrim(item->>'body')) not between 1 and 500
      or jsonb_typeof(item->'pinned') is distinct from 'boolean'
      or (item ? 'url' and (jsonb_typeof(item->'url') is distinct from 'string'
        or char_length(item->>'url') > 2048 or item->>'url' !~* '^https?://[^[:space:]]+$'))
      or (item ? 'buttonLabel' and (jsonb_typeof(item->'buttonLabel') is distinct from 'string'
        or char_length(item->>'buttonLabel') > 40))
    then return false; end if;
    if item->>'pinned' = 'true' then pinned_count := pinned_count + 1; end if;
  end loop;
  if pinned_count > 1 then return false; end if;
  select count(*),count(distinct value->>'id') into entry_count,unique_count
    from jsonb_array_elements(p_value->'updates'->'items');
  if entry_count <> unique_count then return false; end if;

  if (p_value->'availability') - array['enabled','heading','status','message','nextAvailableAt','layout'] <> '{}'::jsonb
    or jsonb_typeof(p_value->'availability'->'enabled') is distinct from 'boolean'
    or jsonb_typeof(p_value->'availability'->'heading') is distinct from 'string'
    or char_length(btrim(p_value->'availability'->>'heading')) not between 1 and 80
    or jsonb_typeof(p_value->'availability'->'status') is distinct from 'string'
    or p_value->'availability'->>'status' not in ('available','limited','unavailable')
    or jsonb_typeof(p_value->'availability'->'message') is distinct from 'string'
    or char_length(p_value->'availability'->>'message') > 160
    or not (p_value->'availability' ? 'nextAvailableAt')
    or jsonb_typeof(p_value->'availability'->'nextAvailableAt') not in ('string','null')
    or jsonb_typeof(p_value->'availability'->'layout') is distinct from 'string'
    or p_value->'availability'->>'layout' not in ('compact','detailed')
  then return false; end if;
  if p_value->'availability'->'nextAvailableAt' is distinct from 'null'::jsonb then
    if (p_value->'availability'->>'nextAvailableAt') !~ '^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}(:\d{2}(\.\d{1,6})?)?(Z|[+-]\d{2}:\d{2})$' then
      return false;
    end if;
    begin
      target := (p_value->'availability'->>'nextAvailableAt')::timestamptz;
    exception when others then
      return false;
    end;
  end if;

  if (p_value->'reactions') - array['enabled','heading','style'] <> '{}'::jsonb
    or jsonb_typeof(p_value->'reactions'->'enabled') is distinct from 'boolean'
    or jsonb_typeof(p_value->'reactions'->'heading') is distinct from 'string'
    or char_length(btrim(p_value->'reactions'->>'heading')) not between 1 and 80
    or jsonb_typeof(p_value->'reactions'->'style') is distinct from 'string'
    or p_value->'reactions'->>'style' not in ('compact','pills')
  then return false; end if;

  if (p_value->'presentation') - array['guestbook','testimonials','poll','faq'] <> '{}'::jsonb
    or jsonb_typeof(p_value->'presentation'->'guestbook') is distinct from 'string'
    or p_value->'presentation'->>'guestbook' not in ('list','compact')
    or jsonb_typeof(p_value->'presentation'->'testimonials') is distinct from 'string'
    or p_value->'presentation'->>'testimonials' not in ('stacked','carousel')
    or jsonb_typeof(p_value->'presentation'->'poll') is distinct from 'string'
    or p_value->'presentation'->>'poll' not in ('list','grid')
    or jsonb_typeof(p_value->'presentation'->'faq') is distinct from 'string'
    or p_value->'presentation'->>'faq' not in ('accordion','compact')
  then return false; end if;

  return true;
exception when others then
  return false;
end $$;
revoke execute on function snoozer.valid_profile_widgets_v1(jsonb) from public,anon,authenticated,service_role;
revoke execute on function snoozer.valid_profile_widgets(jsonb) from public,anon,authenticated,service_role;

-- Rebind both CHECK constraints to the new v1/v2-aware validator.
alter table snoozer.profiles drop constraint if exists profiles_widgets_check;
alter table snoozer.profiles add constraint profiles_widgets_check
  check (snoozer.valid_profile_widgets(widgets)) not valid;
alter table snoozer.published_profiles drop constraint if exists published_profiles_widgets_check;
alter table snoozer.published_profiles add constraint published_profiles_widgets_check
  check (snoozer.valid_profile_widgets(widgets)) not valid;

-- Normalise editable drafts and publication snapshots without changing the
-- original four widget objects or any poll identifiers/votes.
update snoozer.profiles
set widgets = widgets || jsonb_build_object(
  'version', 2,
  'order', (widgets->'order') || '["tabs","updates","availability","reactions"]'::jsonb,
  'tabs', '{"enabled":false,"heading":"More about me","items":[]}'::jsonb,
  'updates', '{"enabled":false,"heading":"Latest updates","items":[]}'::jsonb,
  'availability', '{"enabled":false,"heading":"Availability","status":"available","message":"","nextAvailableAt":null,"layout":"compact"}'::jsonb,
  'reactions', '{"enabled":false,"heading":"Leave a reaction","style":"pills"}'::jsonb,
  'presentation', '{"guestbook":"list","testimonials":"stacked","poll":"list","faq":"accordion"}'::jsonb
)
where widgets->>'version'='1';

update snoozer.published_profiles
set widgets = widgets || jsonb_build_object(
  'version', 2,
  'order', (widgets->'order') || '["tabs","updates","availability","reactions"]'::jsonb,
  'tabs', '{"enabled":false,"heading":"More about me","items":[]}'::jsonb,
  'updates', '{"enabled":false,"heading":"Latest updates","items":[]}'::jsonb,
  'availability', '{"enabled":false,"heading":"Availability","status":"available","message":"","nextAvailableAt":null,"layout":"compact"}'::jsonb,
  'reactions', '{"enabled":false,"heading":"Leave a reaction","style":"pills"}'::jsonb,
  'presentation', '{"guestbook":"list","testimonials":"stacked","poll":"list","faq":"accordion"}'::jsonb
)
where widgets->>'version'='1';

alter table snoozer.profiles alter column widgets set default
'{"version":2,"order":["guestbook","testimonials","poll","faq","tabs","updates","availability","reactions"],"guestbook":{"enabled":false,"heading":"Guestbook","description":"Leave a message.","maxEntries":10,"submissionsOpen":true},"testimonials":{"enabled":false,"heading":"Testimonials","items":[]},"poll":{"enabled":false,"id":"00000000-0000-4000-8000-000000000001","question":"","options":[],"open":true,"closesAt":null,"showResultsBeforeVote":false},"faq":{"enabled":false,"heading":"Frequently asked questions","items":[]},"tabs":{"enabled":false,"heading":"More about me","items":[]},"updates":{"enabled":false,"heading":"Latest updates","items":[]},"availability":{"enabled":false,"heading":"Availability","status":"available","message":"","nextAvailableAt":null,"layout":"compact"},"reactions":{"enabled":false,"heading":"Leave a reaction","style":"pills"},"presentation":{"guestbook":"list","testimonials":"stacked","poll":"list","faq":"accordion"}}'::jsonb;
alter table snoozer.published_profiles alter column widgets set default
'{"version":2,"order":["guestbook","testimonials","poll","faq","tabs","updates","availability","reactions"],"guestbook":{"enabled":false,"heading":"Guestbook","description":"Leave a message.","maxEntries":10,"submissionsOpen":true},"testimonials":{"enabled":false,"heading":"Testimonials","items":[]},"poll":{"enabled":false,"id":"00000000-0000-4000-8000-000000000001","question":"","options":[],"open":true,"closesAt":null,"showResultsBeforeVote":false},"faq":{"enabled":false,"heading":"Frequently asked questions","items":[]},"tabs":{"enabled":false,"heading":"More about me","items":[]},"updates":{"enabled":false,"heading":"Latest updates","items":[]},"availability":{"enabled":false,"heading":"Availability","status":"available","message":"","nextAvailableAt":null,"layout":"compact"},"reactions":{"enabled":false,"heading":"Leave a reaction","style":"pills"},"presentation":{"guestbook":"list","testimonials":"stacked","poll":"list","faq":"accordion"}}'::jsonb;

alter table snoozer.profiles validate constraint profiles_widgets_check;
alter table snoozer.published_profiles validate constraint published_profiles_widgets_check;

create table snoozer.profile_widget_reactions (
  id uuid primary key default gen_random_uuid(),
  profile_id uuid not null references snoozer.profiles(id) on delete cascade,
  visitor_hash text not null check (visitor_hash ~ '^[0-9a-f]{64}$'),
  reaction_key text check (reaction_key is null or reaction_key in ('heart','fire','clap','sparkles','eyes')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique(profile_id,visitor_hash)
);
create index profile_widget_reactions_profile_key
  on snoozer.profile_widget_reactions(profile_id,reaction_key)
  where reaction_key is not null;
alter table snoozer.profile_widget_reactions enable row level security;
revoke all on table snoozer.profile_widget_reactions from public,anon,authenticated,service_role;

create function public.get_public_profile_reactions(p_username text,p_visitor_hash text default null)
returns jsonb language plpgsql stable security definer set search_path='' as $$
declare v_profile uuid;
declare v_counts jsonb;
declare v_total integer;
declare v_selected text;
begin
  if p_username is null or p_username !~ '^[a-z][a-z0-9-]{1,28}[a-z0-9]$'
    or (p_visitor_hash is not null and p_visitor_hash !~ '^[0-9a-f]{64}$') then
    raise exception 'Invalid reaction lookup' using errcode='22023';
  end if;
  select p.id into v_profile
  from snoozer.profiles p
  join snoozer.published_profiles v on v.profile_id=p.id and v.revision=p.published_revision
  where p.username=p_username and p.published_revision is not null
    and v.widgets->'reactions'->>'enabled'='true';
  if v_profile is null then raise exception 'Reactions unavailable' using errcode='P2020'; end if;

  select jsonb_build_object(
    'heart',count(*) filter(where reaction_key='heart')::integer,
    'fire',count(*) filter(where reaction_key='fire')::integer,
    'clap',count(*) filter(where reaction_key='clap')::integer,
    'sparkles',count(*) filter(where reaction_key='sparkles')::integer,
    'eyes',count(*) filter(where reaction_key='eyes')::integer
  ),count(*)::integer
  into v_counts,v_total
  from snoozer.profile_widget_reactions
  where profile_id=v_profile and reaction_key is not null;

  if p_visitor_hash is not null then
    select reaction_key into v_selected from snoozer.profile_widget_reactions
    where profile_id=v_profile and visitor_hash=p_visitor_hash;
  end if;
  return jsonb_build_object('counts',v_counts,'total',coalesce(v_total,0),'selected',v_selected);
end $$;

create function public.set_public_profile_reaction(p_username text,p_visitor_hash text,p_reaction text)
returns jsonb language plpgsql security definer set search_path='' as $$
declare v_profile uuid;
declare last_change timestamptz;
begin
  if p_username is null or p_username !~ '^[a-z][a-z0-9-]{1,28}[a-z0-9]$'
    or p_visitor_hash is null or p_visitor_hash !~ '^[0-9a-f]{64}$'
    or (p_reaction is not null and p_reaction not in ('heart','fire','clap','sparkles','eyes')) then
    raise exception 'Invalid reaction' using errcode='22023';
  end if;
  select p.id into v_profile
  from snoozer.profiles p
  join snoozer.published_profiles v on v.profile_id=p.id and v.revision=p.published_revision
  where p.username=p_username and p.published_revision is not null
    and v.widgets->'reactions'->>'enabled'='true';
  if v_profile is null then raise exception 'Reactions unavailable' using errcode='P2020'; end if;

  perform pg_advisory_xact_lock(hashtextextended(v_profile::text||':'||p_visitor_hash,0));
  select updated_at into last_change from snoozer.profile_widget_reactions
    where profile_id=v_profile and visitor_hash=p_visitor_hash;
  if found and last_change>now()-interval '10 seconds' then
    raise exception 'Reaction changes are rate limited' using errcode='P2601';
  end if;

  insert into snoozer.profile_widget_reactions(profile_id,visitor_hash,reaction_key)
  values(v_profile,p_visitor_hash,p_reaction)
  on conflict(profile_id,visitor_hash) do update
    set reaction_key=excluded.reaction_key,updated_at=now();

  return public.get_public_profile_reactions(p_username,p_visitor_hash);
end $$;

revoke execute on function public.get_public_profile_reactions(text,text) from public,anon,authenticated,service_role;
revoke execute on function public.set_public_profile_reaction(text,text,text) from public,anon,authenticated,service_role;
grant execute on function public.get_public_profile_reactions(text,text) to service_role;
grant execute on function public.set_public_profile_reaction(text,text,text) to service_role;

commit;

