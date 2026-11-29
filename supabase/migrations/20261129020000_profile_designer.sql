begin;

-- Version-two validator preserves the original appearance contract while adding
-- strict, bounded schemas for the new profile designer settings.
create or replace function snoozer.valid_profile_appearance_v2(p_value jsonb)
returns boolean language sql immutable set search_path = '' as $$
 select case
  when jsonb_typeof(p_value) <> 'object' then false
  when not snoozer.valid_profile_appearance(
    p_value - array['avatarFrame','backgroundAdjustments','linkDesign','entranceAnimations']
  ) then false
  when p_value ? 'avatarFrame' and not (
    jsonb_typeof(p_value->'avatarFrame')='object'
    and not exists (
      select 1 from jsonb_object_keys(case when jsonb_typeof(p_value->'avatarFrame')='object'
        then p_value->'avatarFrame' else '{}'::jsonb end) k(key_name)
      where k.key_name <> all(array['style','color','secondaryColor','width','glow','motion']::text[])
    )
    and p_value->'avatarFrame'->>'style' in
      ('none','minimal','double','neon','gradient','orbit','chrome','glass','pulse','holographic','royal','cyber','eclipse')
    and (not (p_value->'avatarFrame' ? 'color') or
      (jsonb_typeof(p_value->'avatarFrame'->'color')='string' and p_value->'avatarFrame'->>'color' ~ '^#[0-9a-fA-F]{6}$'))
    and (not (p_value->'avatarFrame' ? 'secondaryColor') or
      (jsonb_typeof(p_value->'avatarFrame'->'secondaryColor')='string' and p_value->'avatarFrame'->>'secondaryColor' ~ '^#[0-9a-fA-F]{6}$'))
    and (not (p_value->'avatarFrame' ? 'width') or
      (jsonb_typeof(p_value->'avatarFrame'->'width')='number' and (p_value->'avatarFrame'->>'width') ~ '^(1[0-6]|[1-9])$'))
    and (not (p_value->'avatarFrame' ? 'glow') or
      (jsonb_typeof(p_value->'avatarFrame'->'glow')='number' and (p_value->'avatarFrame'->>'glow') ~ '^(100|[1-9][0-9]?|0)$'))
    and (not (p_value->'avatarFrame' ? 'motion') or p_value->'avatarFrame'->>'motion' in ('none','pulse','rotate','shimmer'))
  ) then false
  when p_value ? 'backgroundAdjustments' and not (
    jsonb_typeof(p_value->'backgroundAdjustments')='object'
    and not exists (
      select 1 from jsonb_object_keys(case when jsonb_typeof(p_value->'backgroundAdjustments')='object'
        then p_value->'backgroundAdjustments' else '{}'::jsonb end) k(key_name)
      where k.key_name <> all(array['zoom','positionX','positionY','brightness','contrast','saturation','overlayColor','overlayOpacity','blur','fit']::text[])
    )
    and (not (p_value->'backgroundAdjustments' ? 'zoom') or
      (jsonb_typeof(p_value->'backgroundAdjustments'->'zoom')='number' and (p_value->'backgroundAdjustments'->>'zoom') ~ '^(1[0-9][0-9]|2[01][0-9]|220)$'))
    and (not (p_value->'backgroundAdjustments' ? 'positionX') or
      (jsonb_typeof(p_value->'backgroundAdjustments'->'positionX')='number' and (p_value->'backgroundAdjustments'->>'positionX') ~ '^-?(100|[1-9]?[0-9])$'))
    and (not (p_value->'backgroundAdjustments' ? 'positionY') or
      (jsonb_typeof(p_value->'backgroundAdjustments'->'positionY')='number' and (p_value->'backgroundAdjustments'->>'positionY') ~ '^-?(100|[1-9]?[0-9])$'))
    and (not (p_value->'backgroundAdjustments' ? 'brightness') or
      (jsonb_typeof(p_value->'backgroundAdjustments'->'brightness')='number' and (p_value->'backgroundAdjustments'->>'brightness') ~ '^(150|1[0-4][0-9]|[5-9][0-9])$'))
    and (not (p_value->'backgroundAdjustments' ? 'contrast') or
      (jsonb_typeof(p_value->'backgroundAdjustments'->'contrast')='number' and (p_value->'backgroundAdjustments'->>'contrast') ~ '^(150|1[0-4][0-9]|[5-9][0-9])$'))
    and (not (p_value->'backgroundAdjustments' ? 'saturation') or
      (jsonb_typeof(p_value->'backgroundAdjustments'->'saturation')='number' and (p_value->'backgroundAdjustments'->>'saturation') ~ '^(200|1[0-9][0-9]|[1-9]?[0-9])$'))
    and (not (p_value->'backgroundAdjustments' ? 'overlayColor') or
      (jsonb_typeof(p_value->'backgroundAdjustments'->'overlayColor')='string' and p_value->'backgroundAdjustments'->>'overlayColor' ~ '^#[0-9a-fA-F]{6}$'))
    and (not (p_value->'backgroundAdjustments' ? 'overlayOpacity') or
      (jsonb_typeof(p_value->'backgroundAdjustments'->'overlayOpacity')='number' and (p_value->'backgroundAdjustments'->>'overlayOpacity') ~ '^(80|[1-7]?[0-9]|0)$'))
    and (not (p_value->'backgroundAdjustments' ? 'blur') or
      (jsonb_typeof(p_value->'backgroundAdjustments'->'blur')='number' and (p_value->'backgroundAdjustments'->>'blur') ~ '^(20|1[0-9]|[0-9])$'))
    and (not (p_value->'backgroundAdjustments' ? 'fit') or p_value->'backgroundAdjustments'->>'fit' in ('cover','contain','fill'))
  ) then false
  when p_value ? 'linkDesign' and not (
    jsonb_typeof(p_value->'linkDesign')='array'
    and (case when jsonb_typeof(p_value->'linkDesign')='array' then jsonb_array_length(p_value->'linkDesign') <= 2000 else false end)
    and not exists (
      select 1 from jsonb_array_elements(case when jsonb_typeof(p_value->'linkDesign')='array'
        then p_value->'linkDesign' else '[]'::jsonb end) item
      where jsonb_typeof(item) <> 'object'
        or item - array['url','style','shape','background','foreground','borderColor','borderWidth','shadow','hover'] <> '{}'::jsonb
        or not (item ? 'url') or jsonb_typeof(item->'url') <> 'string'
        or char_length(item->>'url') not between 1 and 2048
        or not (item ? 'style') or item->>'style' not in ('solid','outline','minimal','glass','gradient','neon')
        or (item ? 'shape' and (jsonb_typeof(item->'shape') <> 'string' or item->>'shape' not in ('square','soft','pill')))
        or (item ? 'background' and (jsonb_typeof(item->'background') <> 'string' or item->>'background' !~ '^#[0-9a-fA-F]{6}$'))
        or (item ? 'foreground' and (jsonb_typeof(item->'foreground') <> 'string' or item->>'foreground' !~ '^#[0-9a-fA-F]{6}$'))
        or (item ? 'borderColor' and (jsonb_typeof(item->'borderColor') <> 'string' or item->>'borderColor' !~ '^#[0-9a-fA-F]{6}$'))
        or (item ? 'borderWidth' and (jsonb_typeof(item->'borderWidth') <> 'number' or (item->>'borderWidth') !~ '^(0|[1-5])$'))
        or (item ? 'shadow' and jsonb_typeof(item->'shadow') <> 'boolean')
        or (item ? 'hover' and (jsonb_typeof(item->'hover') <> 'string' or item->>'hover' not in ('none','lift','glow','scale','shine')))
    )
  ) then false
  when p_value ? 'entranceAnimations' and not (
    jsonb_typeof(p_value->'entranceAnimations')='object'
    and not exists (
      select 1 from jsonb_object_keys(case when jsonb_typeof(p_value->'entranceAnimations')='object'
        then p_value->'entranceAnimations' else '{}'::jsonb end) k(key_name)
      where k.key_name <> all(array['enabled','duration','delay','stagger','easing','elements']::text[])
    )
    and jsonb_typeof(p_value->'entranceAnimations'->'enabled')='boolean'
    and (not (p_value->'entranceAnimations' ? 'duration') or
      (jsonb_typeof(p_value->'entranceAnimations'->'duration')='number' and (p_value->'entranceAnimations'->>'duration') ~ '^(1[5-9][0-9]|[2-9][0-9][0-9]|1[0-9]{3}|2[0-3][0-9]{2}|2400)$'))
    and (not (p_value->'entranceAnimations' ? 'delay') or
      (jsonb_typeof(p_value->'entranceAnimations'->'delay')='number' and (p_value->'entranceAnimations'->>'delay') ~ '^(0|[1-9][0-9]{0,2}|1[0-9]{3}|2000)$'))
    and (not (p_value->'entranceAnimations' ? 'stagger') or
      (jsonb_typeof(p_value->'entranceAnimations'->'stagger')='number' and (p_value->'entranceAnimations'->>'stagger') ~ '^(0|[1-9][0-9]{0,2}|1000)$'))
    and (not (p_value->'entranceAnimations' ? 'easing') or p_value->'entranceAnimations'->>'easing' in ('ease','ease-in','ease-out','ease-in-out','spring'))
    and (not (p_value->'entranceAnimations' ? 'elements') or (
      jsonb_typeof(p_value->'entranceAnimations'->'elements')='object'
      and not exists (
        select 1 from jsonb_object_keys(case when jsonb_typeof(p_value->'entranceAnimations'->'elements')='object'
          then p_value->'entranceAnimations'->'elements' else '{}'::jsonb end) k(key_name)
        where k.key_name <> all(array['avatar','username','bio','socials','links','sections','blocks','widgets']::text[])
      )
      and not exists (
        select 1 from jsonb_each_text(case when jsonb_typeof(p_value->'entranceAnimations'->'elements')='object'
          then p_value->'entranceAnimations'->'elements' else '{}'::jsonb end) e(key_name,value)
        where e.value not in ('none','fade','rise','slide-left','slide-right','zoom','blur','flip','bounce','glitch')
      )
    ))
  ) then false
  else true
 end
$$;

revoke all on function snoozer.valid_profile_appearance_v2(jsonb) from public,anon,authenticated,service_role;

alter table snoozer.profiles drop constraint if exists profiles_appearance_check;
alter table snoozer.published_profiles drop constraint if exists published_profiles_appearance_check;
alter table snoozer.profiles add constraint profiles_appearance_check
  check (appearance is null or snoozer.valid_profile_appearance_v2(appearance));
alter table snoozer.published_profiles add constraint published_profiles_appearance_check
  check (appearance is null or snoozer.valid_profile_appearance_v2(appearance));

-- Plan-aware access for the additional visual designer controls.
create or replace function snoozer.profile_designer_permitted(p_value jsonb,p_tier text)
returns boolean language sql immutable set search_path = '' as $$
 select case
  when p_value is null then true
  when p_tier not in ('free','plus','pro','studio') then false
  when p_value->'avatarFrame' is not null and
    (case p_value->'avatarFrame'->>'style'
      when 'none' then 0 when 'minimal' then 0 when 'double' then 1 when 'glass' then 1
      when 'neon' then 2 when 'gradient' then 2 when 'pulse' then 2
      when 'orbit' then 3 when 'chrome' then 3 when 'holographic' then 3
      when 'royal' then 3 when 'cyber' then 3 when 'eclipse' then 3 else 99 end) >
    (case p_tier when 'free' then 0 when 'plus' then 1 when 'pro' then 2 else 3 end) then false
  when p_value->'avatarFrame'->>'motion' is not null and
    (case p_value->'avatarFrame'->>'motion' when 'none' then 0 when 'pulse' then 1 when 'rotate' then 2 when 'shimmer' then 3 else 99 end) >
    (case p_tier when 'free' then 0 when 'plus' then 1 when 'pro' then 2 else 3 end) then false
  when jsonb_typeof(p_value->'avatarFrame')='object' and
    (case when p_value->'avatarFrame'->>'glow' is null then 0
      when (p_value->'avatarFrame'->>'glow') ~ '^[0-9]{1,3}
  when p_value->'backgroundAdjustments' is not null and
    (((case when p_value->'backgroundAdjustments'->>'brightness' is null then 100 when (p_value->'backgroundAdjustments'->>'brightness') ~ '^[0-9]{1,3}<>100)
      or ((case when p_value->'backgroundAdjustments'->>'contrast' is null then 100 when (p_value->'backgroundAdjustments'->>'contrast') ~ '^[0-9]{1,3}<>100)
      or ((case when p_value->'backgroundAdjustments'->>'saturation' is null then 100 when (p_value->'backgroundAdjustments'->>'saturation') ~ '^[0-9]{1,3}<>100))
    and p_tier='free' then false
  when p_value->'backgroundAdjustments' is not null and
    ((p_value->'backgroundAdjustments'->>'overlayColor' is not null)
      or (case when p_value->'backgroundAdjustments'->>'overlayOpacity' is null then 0 when (p_value->'backgroundAdjustments'->>'overlayOpacity') ~ '^[0-9]{1,3}>0
      or (case when p_value->'backgroundAdjustments'->>'blur' is null then 0 when (p_value->'backgroundAdjustments'->>'blur') ~ '^[0-9]{1,3}>0)
    and p_tier in ('free','plus') then false
  when jsonb_typeof(p_value->'backgroundAdjustments')='object' and
    (case when p_value->'backgroundAdjustments'->>'zoom' is null then 100
      when (p_value->'backgroundAdjustments'->>'zoom') ~ '^[0-9]{1,3}
  when jsonb_typeof(p_value->'linkDesign')='array' and exists (
    select 1 from jsonb_array_elements(case when jsonb_typeof(p_value->'linkDesign')='array' then p_value->'linkDesign' else '[]'::jsonb end) d
    where (case d->>'style'
      when 'solid' then 0 when 'outline' then 1 when 'minimal' then 1
      when 'glass' then 2 when 'gradient' then 2 when 'neon' then 3 else 99 end) >
      (case p_tier when 'free' then 0 when 'plus' then 1 when 'pro' then 2 else 3 end)
      or (d->>'hover' in ('lift','scale','shine') and p_tier='free')
      or (d->>'hover'='glow' and p_tier in ('free','plus'))
      or ((case when d->>'borderWidth' is null then 0 when (d->>'borderWidth') ~ '^[0-9]{1,2}>2 and p_tier in ('free','plus'))
  ) then false
  when (case when p_value->'entranceAnimations'->>'enabled' in ('true','false') then (p_value->'entranceAnimations'->>'enabled')::boolean else false end) and exists (
    select 1 from jsonb_each_text(case when jsonb_typeof(p_value->'entranceAnimations'->'elements')='object'
      then p_value->'entranceAnimations'->'elements' else '{}'::jsonb end) a
    where (case a.value
      when 'none' then 0 when 'fade' then 0
      when 'rise' then 1 when 'slide-left' then 1 when 'slide-right' then 1 when 'zoom' then 1
      when 'blur' then 2 when 'flip' then 2 when 'bounce' then 2 when 'glitch' then 3 else 99 end) >
      (case p_tier when 'free' then 0 when 'plus' then 1 when 'pro' then 2 else 3 end)
  ) then false
  when (case when p_value->'entranceAnimations'->>'enabled' in ('true','false') then (p_value->'entranceAnimations'->>'enabled')::boolean else false end) and
    (((case when p_value->'entranceAnimations'->>'duration' is null then 700 when (p_value->'entranceAnimations'->>'duration') ~ '^[0-9]{1,4}<>700)
      or (case when p_value->'entranceAnimations'->>'delay' is null then 0 when (p_value->'entranceAnimations'->>'delay') ~ '^[0-9]{1,4}>0
      or coalesce(p_value->'entranceAnimations'->>'easing','ease-out')<>'ease-out')
    and p_tier='free' then false
  when (case when p_value->'entranceAnimations'->>'enabled' in ('true','false') then (p_value->'entranceAnimations'->>'enabled')::boolean else false end)
    and (case when p_value->'entranceAnimations'->>'stagger' is null then 0 when (p_value->'entranceAnimations'->>'stagger') ~ '^[0-9]{1,4}>0
    and p_tier in ('free','plus') then false
  else true
 end
$$;
revoke all on function snoozer.profile_designer_permitted(jsonb,text) from public,anon,authenticated,service_role;

create table if not exists snoozer.profile_themes (
 id uuid primary key default gen_random_uuid(),
 owner_id uuid not null references auth.users(id) on delete cascade,
 name text not null check (char_length(btrim(name)) between 1 and 32 and name !~ '[[:cntrl:]]'),
 theme text not null check (theme in ('midnight','daybreak','lagoon')),
 appearance jsonb not null check (snoozer.valid_profile_appearance_v2(appearance)),
 created_at timestamptz not null default now(),
 updated_at timestamptz not null default now(),
 constraint profile_themes_no_private_media check (
  not (appearance ?| array['backgroundImage','backgroundVideo','customCursorImage'])
 )
);
create unique index if not exists profile_themes_owner_name_unique on snoozer.profile_themes(owner_id,lower(name));
create index if not exists profile_themes_owner_created on snoozer.profile_themes(owner_id,created_at desc);
alter table snoozer.profile_themes enable row level security;
revoke all on snoozer.profile_themes from public,anon,authenticated,service_role;

create or replace function public.list_my_profile_themes()
returns jsonb language sql stable security definer set search_path = '' as $$
 select coalesce(jsonb_agg(jsonb_build_object('id',t.id,'name',t.name,'theme',t.theme,'appearance',t.appearance)
   order by t.updated_at desc,t.created_at desc),'[]'::jsonb)
 from snoozer.profile_themes t where t.owner_id=snoozer.verified_user()
$$;
revoke all on function public.list_my_profile_themes() from public,anon,authenticated,service_role;
grant execute on function public.list_my_profile_themes() to authenticated;

create or replace function public.save_my_profile_theme(p_id uuid,p_name text,p_theme text,p_appearance jsonb)
returns uuid language plpgsql security definer set search_path = '' as $$
declare actor uuid:=snoozer.verified_user(); tier text; theme_limit integer; saved_id uuid;
begin
 if actor is null then raise exception 'Authentication required' using errcode='42501'; end if;
 perform pg_advisory_xact_lock(hashtext(actor::text));
 if char_length(btrim(coalesce(p_name,''))) not between 1 and 32 or p_name ~ '[[:cntrl:]]'
  or p_theme not in ('midnight','daybreak','lagoon') or not snoozer.valid_profile_appearance_v2(p_appearance)
  or p_appearance ?| array['backgroundImage','backgroundVideo','customCursorImage'] then
  raise exception 'Invalid profile theme' using errcode='22023';
 end if;
 select case when coalesce((e.plan).advanced_effects,false) then coalesce((e.plan).plan,'free') else 'free' end
 into tier from snoozer.effective_plan(actor) e;
 tier:=coalesce(tier,'free');
 if not snoozer.profile_designer_permitted(p_appearance,tier)
   or not snoozer.effects_permitted(p_appearance->'effects',tier) then
  raise exception 'Theme exceeds plan access' using errcode='P1010';
 end if;
 theme_limit:=case tier when 'plus' then 5 when 'pro' then 20 when 'studio' then 50 else 1 end;
 if p_id is null then
  if (select count(*) from snoozer.profile_themes where owner_id=actor)>=theme_limit then
   raise exception 'Saved theme limit reached' using errcode='P1007';
  end if;
  insert into snoozer.profile_themes(owner_id,name,theme,appearance)
   values(actor,btrim(p_name),p_theme,p_appearance) returning id into saved_id;
 else
  update snoozer.profile_themes set name=btrim(p_name),theme=p_theme,appearance=p_appearance,updated_at=now()
   where id=p_id and owner_id=actor returning id into saved_id;
  if saved_id is null then raise exception 'Theme not found' using errcode='P1002'; end if;
 end if;
 return saved_id;
end;
$$;
revoke all on function public.save_my_profile_theme(uuid,text,text,jsonb) from public,anon,authenticated,service_role;
grant execute on function public.save_my_profile_theme(uuid,text,text,jsonb) to authenticated;

create or replace function public.delete_my_profile_theme(p_id uuid)
returns boolean language plpgsql security definer set search_path = '' as $$
declare actor uuid:=snoozer.verified_user();
begin
 if actor is null then raise exception 'Authentication required' using errcode='42501'; end if;
 delete from snoozer.profile_themes where id=p_id and owner_id=actor;
 return found;
end;
$$;
revoke all on function public.delete_my_profile_theme(uuid) from public,anon,authenticated,service_role;
grant execute on function public.delete_my_profile_theme(uuid) to authenticated;

create or replace function snoozer.guard_profile_designer_entitlement()
returns trigger language plpgsql security definer set search_path = '' as $$
declare tier text;
begin
 if tg_op='UPDATE' and new.appearance is not distinct from old.appearance then return new; end if;
 select case when coalesce((e.plan).advanced_effects,false) then coalesce((e.plan).plan,'free') else 'free' end
 into tier from snoozer.effective_plan(new.owner_id) e;
 tier:=coalesce(tier,'free');
 if not snoozer.profile_designer_permitted(new.appearance,tier) then
  raise exception 'Profile designer settings exceed plan access' using errcode='P1010';
 end if;
 return new;
end;
$$;
revoke all on function snoozer.guard_profile_designer_entitlement() from public,anon,authenticated,service_role;

drop trigger if exists profiles_designer_entitlement_guard on snoozer.profiles;
create trigger profiles_designer_entitlement_guard before insert or update of appearance on snoozer.profiles
 for each row execute function snoozer.guard_profile_designer_entitlement();
drop trigger if exists published_profiles_designer_entitlement_guard on snoozer.published_profiles;
create trigger published_profiles_designer_entitlement_guard before insert or update of appearance on snoozer.published_profiles
 for each row execute function snoozer.guard_profile_designer_entitlement();

notify pgrst,'reload schema';
commit; then (d->>'borderWidth')::integer else 999 end)>2 and p_tier in ('free','plus'))
  ) then false
  when (case when p_value->'entranceAnimations'->>'enabled' in ('true','false') then (p_value->'entranceAnimations'->>'enabled')::boolean else false end) and exists (
    select 1 from jsonb_each_text(case when jsonb_typeof(p_value->'entranceAnimations'->'elements')='object'
      then p_value->'entranceAnimations'->'elements' else '{}'::jsonb end) a
    where (case a.value
      when 'none' then 0 when 'fade' then 0
      when 'rise' then 1 when 'slide-left' then 1 when 'slide-right' then 1 when 'zoom' then 1
      when 'blur' then 2 when 'flip' then 2 when 'bounce' then 2 when 'glitch' then 3 else 99 end) >
      (case p_tier when 'free' then 0 when 'plus' then 1 when 'pro' then 2 else 3 end)
  ) then false
  when (case when p_value->'entranceAnimations'->>'enabled' in ('true','false') then (p_value->'entranceAnimations'->>'enabled')::boolean else false end) and
    (((case when (p_value->'entranceAnimations'->>'duration') ~ '^[0-9]{1,4}$' then (p_value->'entranceAnimations'->>'duration')::integer else 9999 end)<>700)
      or (case when (p_value->'entranceAnimations'->>'delay') ~ '^[0-9]{1,4}$' then (p_value->'entranceAnimations'->>'delay')::integer else 9999 end)>0
      or coalesce(p_value->'entranceAnimations'->>'easing','ease-out')<>'ease-out')
    and p_tier='free' then false
  when (case when p_value->'entranceAnimations'->>'enabled' in ('true','false') then (p_value->'entranceAnimations'->>'enabled')::boolean else false end)
    and (case when (p_value->'entranceAnimations'->>'stagger') ~ '^[0-9]{1,4}$' then (p_value->'entranceAnimations'->>'stagger')::integer else 9999 end)>0
    and p_tier in ('free','plus') then false
  else true
 end
$$;
revoke all on function snoozer.profile_designer_permitted(jsonb,text) from public,anon,authenticated,service_role;

create table if not exists snoozer.profile_themes (
 id uuid primary key default gen_random_uuid(),
 owner_id uuid not null references auth.users(id) on delete cascade,
 name text not null check (char_length(btrim(name)) between 1 and 32 and name !~ '[[:cntrl:]]'),
 theme text not null check (theme in ('midnight','daybreak','lagoon')),
 appearance jsonb not null check (snoozer.valid_profile_appearance_v2(appearance)),
 created_at timestamptz not null default now(),
 updated_at timestamptz not null default now(),
 constraint profile_themes_no_private_media check (
  not (appearance ?| array['backgroundImage','backgroundVideo','customCursorImage'])
 )
);
create unique index if not exists profile_themes_owner_name_unique on snoozer.profile_themes(owner_id,lower(name));
create index if not exists profile_themes_owner_created on snoozer.profile_themes(owner_id,created_at desc);
alter table snoozer.profile_themes enable row level security;
revoke all on snoozer.profile_themes from public,anon,authenticated,service_role;

create or replace function public.list_my_profile_themes()
returns jsonb language sql stable security definer set search_path = '' as $$
 select coalesce(jsonb_agg(jsonb_build_object('id',t.id,'name',t.name,'theme',t.theme,'appearance',t.appearance)
   order by t.updated_at desc,t.created_at desc),'[]'::jsonb)
 from snoozer.profile_themes t where t.owner_id=snoozer.verified_user()
$$;
revoke all on function public.list_my_profile_themes() from public,anon,authenticated,service_role;
grant execute on function public.list_my_profile_themes() to authenticated;

create or replace function public.save_my_profile_theme(p_id uuid,p_name text,p_theme text,p_appearance jsonb)
returns uuid language plpgsql security definer set search_path = '' as $$
declare actor uuid:=snoozer.verified_user(); tier text; theme_limit integer; saved_id uuid;
begin
 if actor is null then raise exception 'Authentication required' using errcode='42501'; end if;
 perform pg_advisory_xact_lock(hashtext(actor::text));
 if char_length(btrim(coalesce(p_name,''))) not between 1 and 32 or p_name ~ '[[:cntrl:]]'
  or p_theme not in ('midnight','daybreak','lagoon') or not snoozer.valid_profile_appearance_v2(p_appearance)
  or p_appearance ?| array['backgroundImage','backgroundVideo','customCursorImage'] then
  raise exception 'Invalid profile theme' using errcode='22023';
 end if;
 select case when coalesce((e.plan).advanced_effects,false) then coalesce((e.plan).plan,'free') else 'free' end
 into tier from snoozer.effective_plan(actor) e;
 tier:=coalesce(tier,'free');
 if not snoozer.profile_designer_permitted(p_appearance,tier)
   or not snoozer.effects_permitted(p_appearance->'effects',tier) then
  raise exception 'Theme exceeds plan access' using errcode='P1010';
 end if;
 theme_limit:=case tier when 'plus' then 5 when 'pro' then 20 when 'studio' then 50 else 1 end;
 if p_id is null then
  if (select count(*) from snoozer.profile_themes where owner_id=actor)>=theme_limit then
   raise exception 'Saved theme limit reached' using errcode='P1007';
  end if;
  insert into snoozer.profile_themes(owner_id,name,theme,appearance)
   values(actor,btrim(p_name),p_theme,p_appearance) returning id into saved_id;
 else
  update snoozer.profile_themes set name=btrim(p_name),theme=p_theme,appearance=p_appearance,updated_at=now()
   where id=p_id and owner_id=actor returning id into saved_id;
  if saved_id is null then raise exception 'Theme not found' using errcode='P1002'; end if;
 end if;
 return saved_id;
end;
$$;
revoke all on function public.save_my_profile_theme(uuid,text,text,jsonb) from public,anon,authenticated,service_role;
grant execute on function public.save_my_profile_theme(uuid,text,text,jsonb) to authenticated;

create or replace function public.delete_my_profile_theme(p_id uuid)
returns boolean language plpgsql security definer set search_path = '' as $$
declare actor uuid:=snoozer.verified_user();
begin
 if actor is null then raise exception 'Authentication required' using errcode='42501'; end if;
 delete from snoozer.profile_themes where id=p_id and owner_id=actor;
 return found;
end;
$$;
revoke all on function public.delete_my_profile_theme(uuid) from public,anon,authenticated,service_role;
grant execute on function public.delete_my_profile_theme(uuid) to authenticated;

create or replace function snoozer.guard_profile_designer_entitlement()
returns trigger language plpgsql security definer set search_path = '' as $$
declare tier text;
begin
 if tg_op='UPDATE' and new.appearance is not distinct from old.appearance then return new; end if;
 select case when coalesce((e.plan).advanced_effects,false) then coalesce((e.plan).plan,'free') else 'free' end
 into tier from snoozer.effective_plan(new.owner_id) e;
 tier:=coalesce(tier,'free');
 if not snoozer.profile_designer_permitted(new.appearance,tier) then
  raise exception 'Profile designer settings exceed plan access' using errcode='P1010';
 end if;
 return new;
end;
$$;
revoke all on function snoozer.guard_profile_designer_entitlement() from public,anon,authenticated,service_role;

drop trigger if exists profiles_designer_entitlement_guard on snoozer.profiles;
create trigger profiles_designer_entitlement_guard before insert or update of appearance on snoozer.profiles
 for each row execute function snoozer.guard_profile_designer_entitlement();
drop trigger if exists published_profiles_designer_entitlement_guard on snoozer.published_profiles;
create trigger published_profiles_designer_entitlement_guard before insert or update of appearance on snoozer.published_profiles
 for each row execute function snoozer.guard_profile_designer_entitlement();

notify pgrst,'reload schema';
commit; then (p_value->'entranceAnimations'->>'duration')::integer else 9999 end)<>700)
      or (case when (p_value->'entranceAnimations'->>'delay') ~ '^[0-9]{1,4}$' then (p_value->'entranceAnimations'->>'delay')::integer else 9999 end)>0
      or coalesce(p_value->'entranceAnimations'->>'easing','ease-out')<>'ease-out')
    and p_tier='free' then false
  when (case when p_value->'entranceAnimations'->>'enabled' in ('true','false') then (p_value->'entranceAnimations'->>'enabled')::boolean else false end)
    and (case when (p_value->'entranceAnimations'->>'stagger') ~ '^[0-9]{1,4}$' then (p_value->'entranceAnimations'->>'stagger')::integer else 9999 end)>0
    and p_tier in ('free','plus') then false
  else true
 end
$$;
revoke all on function snoozer.profile_designer_permitted(jsonb,text) from public,anon,authenticated,service_role;

create table if not exists snoozer.profile_themes (
 id uuid primary key default gen_random_uuid(),
 owner_id uuid not null references auth.users(id) on delete cascade,
 name text not null check (char_length(btrim(name)) between 1 and 32 and name !~ '[[:cntrl:]]'),
 theme text not null check (theme in ('midnight','daybreak','lagoon')),
 appearance jsonb not null check (snoozer.valid_profile_appearance_v2(appearance)),
 created_at timestamptz not null default now(),
 updated_at timestamptz not null default now(),
 constraint profile_themes_no_private_media check (
  not (appearance ?| array['backgroundImage','backgroundVideo','customCursorImage'])
 )
);
create unique index if not exists profile_themes_owner_name_unique on snoozer.profile_themes(owner_id,lower(name));
create index if not exists profile_themes_owner_created on snoozer.profile_themes(owner_id,created_at desc);
alter table snoozer.profile_themes enable row level security;
revoke all on snoozer.profile_themes from public,anon,authenticated,service_role;

create or replace function public.list_my_profile_themes()
returns jsonb language sql stable security definer set search_path = '' as $$
 select coalesce(jsonb_agg(jsonb_build_object('id',t.id,'name',t.name,'theme',t.theme,'appearance',t.appearance)
   order by t.updated_at desc,t.created_at desc),'[]'::jsonb)
 from snoozer.profile_themes t where t.owner_id=snoozer.verified_user()
$$;
revoke all on function public.list_my_profile_themes() from public,anon,authenticated,service_role;
grant execute on function public.list_my_profile_themes() to authenticated;

create or replace function public.save_my_profile_theme(p_id uuid,p_name text,p_theme text,p_appearance jsonb)
returns uuid language plpgsql security definer set search_path = '' as $$
declare actor uuid:=snoozer.verified_user(); tier text; theme_limit integer; saved_id uuid;
begin
 if actor is null then raise exception 'Authentication required' using errcode='42501'; end if;
 perform pg_advisory_xact_lock(hashtext(actor::text));
 if char_length(btrim(coalesce(p_name,''))) not between 1 and 32 or p_name ~ '[[:cntrl:]]'
  or p_theme not in ('midnight','daybreak','lagoon') or not snoozer.valid_profile_appearance_v2(p_appearance)
  or p_appearance ?| array['backgroundImage','backgroundVideo','customCursorImage'] then
  raise exception 'Invalid profile theme' using errcode='22023';
 end if;
 select case when coalesce((e.plan).advanced_effects,false) then coalesce((e.plan).plan,'free') else 'free' end
 into tier from snoozer.effective_plan(actor) e;
 tier:=coalesce(tier,'free');
 if not snoozer.profile_designer_permitted(p_appearance,tier)
   or not snoozer.effects_permitted(p_appearance->'effects',tier) then
  raise exception 'Theme exceeds plan access' using errcode='P1010';
 end if;
 theme_limit:=case tier when 'plus' then 5 when 'pro' then 20 when 'studio' then 50 else 1 end;
 if p_id is null then
  if (select count(*) from snoozer.profile_themes where owner_id=actor)>=theme_limit then
   raise exception 'Saved theme limit reached' using errcode='P1007';
  end if;
  insert into snoozer.profile_themes(owner_id,name,theme,appearance)
   values(actor,btrim(p_name),p_theme,p_appearance) returning id into saved_id;
 else
  update snoozer.profile_themes set name=btrim(p_name),theme=p_theme,appearance=p_appearance,updated_at=now()
   where id=p_id and owner_id=actor returning id into saved_id;
  if saved_id is null then raise exception 'Theme not found' using errcode='P1002'; end if;
 end if;
 return saved_id;
end;
$$;
revoke all on function public.save_my_profile_theme(uuid,text,text,jsonb) from public,anon,authenticated,service_role;
grant execute on function public.save_my_profile_theme(uuid,text,text,jsonb) to authenticated;

create or replace function public.delete_my_profile_theme(p_id uuid)
returns boolean language plpgsql security definer set search_path = '' as $$
declare actor uuid:=snoozer.verified_user();
begin
 if actor is null then raise exception 'Authentication required' using errcode='42501'; end if;
 delete from snoozer.profile_themes where id=p_id and owner_id=actor;
 return found;
end;
$$;
revoke all on function public.delete_my_profile_theme(uuid) from public,anon,authenticated,service_role;
grant execute on function public.delete_my_profile_theme(uuid) to authenticated;

create or replace function snoozer.guard_profile_designer_entitlement()
returns trigger language plpgsql security definer set search_path = '' as $$
declare tier text;
begin
 if tg_op='UPDATE' and new.appearance is not distinct from old.appearance then return new; end if;
 select case when coalesce((e.plan).advanced_effects,false) then coalesce((e.plan).plan,'free') else 'free' end
 into tier from snoozer.effective_plan(new.owner_id) e;
 tier:=coalesce(tier,'free');
 if not snoozer.profile_designer_permitted(new.appearance,tier) then
  raise exception 'Profile designer settings exceed plan access' using errcode='P1010';
 end if;
 return new;
end;
$$;
revoke all on function snoozer.guard_profile_designer_entitlement() from public,anon,authenticated,service_role;

drop trigger if exists profiles_designer_entitlement_guard on snoozer.profiles;
create trigger profiles_designer_entitlement_guard before insert or update of appearance on snoozer.profiles
 for each row execute function snoozer.guard_profile_designer_entitlement();
drop trigger if exists published_profiles_designer_entitlement_guard on snoozer.published_profiles;
create trigger published_profiles_designer_entitlement_guard before insert or update of appearance on snoozer.published_profiles
 for each row execute function snoozer.guard_profile_designer_entitlement();

notify pgrst,'reload schema';
commit; then (d->>'borderWidth')::integer else 999 end)>2 and p_tier in ('free','plus'))
  ) then false
  when (case when p_value->'entranceAnimations'->>'enabled' in ('true','false') then (p_value->'entranceAnimations'->>'enabled')::boolean else false end) and exists (
    select 1 from jsonb_each_text(case when jsonb_typeof(p_value->'entranceAnimations'->'elements')='object'
      then p_value->'entranceAnimations'->'elements' else '{}'::jsonb end) a
    where (case a.value
      when 'none' then 0 when 'fade' then 0
      when 'rise' then 1 when 'slide-left' then 1 when 'slide-right' then 1 when 'zoom' then 1
      when 'blur' then 2 when 'flip' then 2 when 'bounce' then 2 when 'glitch' then 3 else 99 end) >
      (case p_tier when 'free' then 0 when 'plus' then 1 when 'pro' then 2 else 3 end)
  ) then false
  when (case when p_value->'entranceAnimations'->>'enabled' in ('true','false') then (p_value->'entranceAnimations'->>'enabled')::boolean else false end) and
    (((case when (p_value->'entranceAnimations'->>'duration') ~ '^[0-9]{1,4}$' then (p_value->'entranceAnimations'->>'duration')::integer else 9999 end)<>700)
      or (case when (p_value->'entranceAnimations'->>'delay') ~ '^[0-9]{1,4}$' then (p_value->'entranceAnimations'->>'delay')::integer else 9999 end)>0
      or coalesce(p_value->'entranceAnimations'->>'easing','ease-out')<>'ease-out')
    and p_tier='free' then false
  when (case when p_value->'entranceAnimations'->>'enabled' in ('true','false') then (p_value->'entranceAnimations'->>'enabled')::boolean else false end)
    and (case when (p_value->'entranceAnimations'->>'stagger') ~ '^[0-9]{1,4}$' then (p_value->'entranceAnimations'->>'stagger')::integer else 9999 end)>0
    and p_tier in ('free','plus') then false
  else true
 end
$$;
revoke all on function snoozer.profile_designer_permitted(jsonb,text) from public,anon,authenticated,service_role;

create table if not exists snoozer.profile_themes (
 id uuid primary key default gen_random_uuid(),
 owner_id uuid not null references auth.users(id) on delete cascade,
 name text not null check (char_length(btrim(name)) between 1 and 32 and name !~ '[[:cntrl:]]'),
 theme text not null check (theme in ('midnight','daybreak','lagoon')),
 appearance jsonb not null check (snoozer.valid_profile_appearance_v2(appearance)),
 created_at timestamptz not null default now(),
 updated_at timestamptz not null default now(),
 constraint profile_themes_no_private_media check (
  not (appearance ?| array['backgroundImage','backgroundVideo','customCursorImage'])
 )
);
create unique index if not exists profile_themes_owner_name_unique on snoozer.profile_themes(owner_id,lower(name));
create index if not exists profile_themes_owner_created on snoozer.profile_themes(owner_id,created_at desc);
alter table snoozer.profile_themes enable row level security;
revoke all on snoozer.profile_themes from public,anon,authenticated,service_role;

create or replace function public.list_my_profile_themes()
returns jsonb language sql stable security definer set search_path = '' as $$
 select coalesce(jsonb_agg(jsonb_build_object('id',t.id,'name',t.name,'theme',t.theme,'appearance',t.appearance)
   order by t.updated_at desc,t.created_at desc),'[]'::jsonb)
 from snoozer.profile_themes t where t.owner_id=snoozer.verified_user()
$$;
revoke all on function public.list_my_profile_themes() from public,anon,authenticated,service_role;
grant execute on function public.list_my_profile_themes() to authenticated;

create or replace function public.save_my_profile_theme(p_id uuid,p_name text,p_theme text,p_appearance jsonb)
returns uuid language plpgsql security definer set search_path = '' as $$
declare actor uuid:=snoozer.verified_user(); tier text; theme_limit integer; saved_id uuid;
begin
 if actor is null then raise exception 'Authentication required' using errcode='42501'; end if;
 perform pg_advisory_xact_lock(hashtext(actor::text));
 if char_length(btrim(coalesce(p_name,''))) not between 1 and 32 or p_name ~ '[[:cntrl:]]'
  or p_theme not in ('midnight','daybreak','lagoon') or not snoozer.valid_profile_appearance_v2(p_appearance)
  or p_appearance ?| array['backgroundImage','backgroundVideo','customCursorImage'] then
  raise exception 'Invalid profile theme' using errcode='22023';
 end if;
 select case when coalesce((e.plan).advanced_effects,false) then coalesce((e.plan).plan,'free') else 'free' end
 into tier from snoozer.effective_plan(actor) e;
 tier:=coalesce(tier,'free');
 if not snoozer.profile_designer_permitted(p_appearance,tier)
   or not snoozer.effects_permitted(p_appearance->'effects',tier) then
  raise exception 'Theme exceeds plan access' using errcode='P1010';
 end if;
 theme_limit:=case tier when 'plus' then 5 when 'pro' then 20 when 'studio' then 50 else 1 end;
 if p_id is null then
  if (select count(*) from snoozer.profile_themes where owner_id=actor)>=theme_limit then
   raise exception 'Saved theme limit reached' using errcode='P1007';
  end if;
  insert into snoozer.profile_themes(owner_id,name,theme,appearance)
   values(actor,btrim(p_name),p_theme,p_appearance) returning id into saved_id;
 else
  update snoozer.profile_themes set name=btrim(p_name),theme=p_theme,appearance=p_appearance,updated_at=now()
   where id=p_id and owner_id=actor returning id into saved_id;
  if saved_id is null then raise exception 'Theme not found' using errcode='P1002'; end if;
 end if;
 return saved_id;
end;
$$;
revoke all on function public.save_my_profile_theme(uuid,text,text,jsonb) from public,anon,authenticated,service_role;
grant execute on function public.save_my_profile_theme(uuid,text,text,jsonb) to authenticated;

create or replace function public.delete_my_profile_theme(p_id uuid)
returns boolean language plpgsql security definer set search_path = '' as $$
declare actor uuid:=snoozer.verified_user();
begin
 if actor is null then raise exception 'Authentication required' using errcode='42501'; end if;
 delete from snoozer.profile_themes where id=p_id and owner_id=actor;
 return found;
end;
$$;
revoke all on function public.delete_my_profile_theme(uuid) from public,anon,authenticated,service_role;
grant execute on function public.delete_my_profile_theme(uuid) to authenticated;

create or replace function snoozer.guard_profile_designer_entitlement()
returns trigger language plpgsql security definer set search_path = '' as $$
declare tier text;
begin
 if tg_op='UPDATE' and new.appearance is not distinct from old.appearance then return new; end if;
 select case when coalesce((e.plan).advanced_effects,false) then coalesce((e.plan).plan,'free') else 'free' end
 into tier from snoozer.effective_plan(new.owner_id) e;
 tier:=coalesce(tier,'free');
 if not snoozer.profile_designer_permitted(new.appearance,tier) then
  raise exception 'Profile designer settings exceed plan access' using errcode='P1010';
 end if;
 return new;
end;
$$;
revoke all on function snoozer.guard_profile_designer_entitlement() from public,anon,authenticated,service_role;

drop trigger if exists profiles_designer_entitlement_guard on snoozer.profiles;
create trigger profiles_designer_entitlement_guard before insert or update of appearance on snoozer.profiles
 for each row execute function snoozer.guard_profile_designer_entitlement();
drop trigger if exists published_profiles_designer_entitlement_guard on snoozer.published_profiles;
create trigger published_profiles_designer_entitlement_guard before insert or update of appearance on snoozer.published_profiles
 for each row execute function snoozer.guard_profile_designer_entitlement();

notify pgrst,'reload schema';
commit; then (p_value->'entranceAnimations'->>'delay')::integer else 9999 end)>0
      or coalesce(p_value->'entranceAnimations'->>'easing','ease-out')<>'ease-out')
    and p_tier='free' then false
  when (case when p_value->'entranceAnimations'->>'enabled' in ('true','false') then (p_value->'entranceAnimations'->>'enabled')::boolean else false end)
    and (case when (p_value->'entranceAnimations'->>'stagger') ~ '^[0-9]{1,4}$' then (p_value->'entranceAnimations'->>'stagger')::integer else 9999 end)>0
    and p_tier in ('free','plus') then false
  else true
 end
$$;
revoke all on function snoozer.profile_designer_permitted(jsonb,text) from public,anon,authenticated,service_role;

create table if not exists snoozer.profile_themes (
 id uuid primary key default gen_random_uuid(),
 owner_id uuid not null references auth.users(id) on delete cascade,
 name text not null check (char_length(btrim(name)) between 1 and 32 and name !~ '[[:cntrl:]]'),
 theme text not null check (theme in ('midnight','daybreak','lagoon')),
 appearance jsonb not null check (snoozer.valid_profile_appearance_v2(appearance)),
 created_at timestamptz not null default now(),
 updated_at timestamptz not null default now(),
 constraint profile_themes_no_private_media check (
  not (appearance ?| array['backgroundImage','backgroundVideo','customCursorImage'])
 )
);
create unique index if not exists profile_themes_owner_name_unique on snoozer.profile_themes(owner_id,lower(name));
create index if not exists profile_themes_owner_created on snoozer.profile_themes(owner_id,created_at desc);
alter table snoozer.profile_themes enable row level security;
revoke all on snoozer.profile_themes from public,anon,authenticated,service_role;

create or replace function public.list_my_profile_themes()
returns jsonb language sql stable security definer set search_path = '' as $$
 select coalesce(jsonb_agg(jsonb_build_object('id',t.id,'name',t.name,'theme',t.theme,'appearance',t.appearance)
   order by t.updated_at desc,t.created_at desc),'[]'::jsonb)
 from snoozer.profile_themes t where t.owner_id=snoozer.verified_user()
$$;
revoke all on function public.list_my_profile_themes() from public,anon,authenticated,service_role;
grant execute on function public.list_my_profile_themes() to authenticated;

create or replace function public.save_my_profile_theme(p_id uuid,p_name text,p_theme text,p_appearance jsonb)
returns uuid language plpgsql security definer set search_path = '' as $$
declare actor uuid:=snoozer.verified_user(); tier text; theme_limit integer; saved_id uuid;
begin
 if actor is null then raise exception 'Authentication required' using errcode='42501'; end if;
 perform pg_advisory_xact_lock(hashtext(actor::text));
 if char_length(btrim(coalesce(p_name,''))) not between 1 and 32 or p_name ~ '[[:cntrl:]]'
  or p_theme not in ('midnight','daybreak','lagoon') or not snoozer.valid_profile_appearance_v2(p_appearance)
  or p_appearance ?| array['backgroundImage','backgroundVideo','customCursorImage'] then
  raise exception 'Invalid profile theme' using errcode='22023';
 end if;
 select case when coalesce((e.plan).advanced_effects,false) then coalesce((e.plan).plan,'free') else 'free' end
 into tier from snoozer.effective_plan(actor) e;
 tier:=coalesce(tier,'free');
 if not snoozer.profile_designer_permitted(p_appearance,tier)
   or not snoozer.effects_permitted(p_appearance->'effects',tier) then
  raise exception 'Theme exceeds plan access' using errcode='P1010';
 end if;
 theme_limit:=case tier when 'plus' then 5 when 'pro' then 20 when 'studio' then 50 else 1 end;
 if p_id is null then
  if (select count(*) from snoozer.profile_themes where owner_id=actor)>=theme_limit then
   raise exception 'Saved theme limit reached' using errcode='P1007';
  end if;
  insert into snoozer.profile_themes(owner_id,name,theme,appearance)
   values(actor,btrim(p_name),p_theme,p_appearance) returning id into saved_id;
 else
  update snoozer.profile_themes set name=btrim(p_name),theme=p_theme,appearance=p_appearance,updated_at=now()
   where id=p_id and owner_id=actor returning id into saved_id;
  if saved_id is null then raise exception 'Theme not found' using errcode='P1002'; end if;
 end if;
 return saved_id;
end;
$$;
revoke all on function public.save_my_profile_theme(uuid,text,text,jsonb) from public,anon,authenticated,service_role;
grant execute on function public.save_my_profile_theme(uuid,text,text,jsonb) to authenticated;

create or replace function public.delete_my_profile_theme(p_id uuid)
returns boolean language plpgsql security definer set search_path = '' as $$
declare actor uuid:=snoozer.verified_user();
begin
 if actor is null then raise exception 'Authentication required' using errcode='42501'; end if;
 delete from snoozer.profile_themes where id=p_id and owner_id=actor;
 return found;
end;
$$;
revoke all on function public.delete_my_profile_theme(uuid) from public,anon,authenticated,service_role;
grant execute on function public.delete_my_profile_theme(uuid) to authenticated;

create or replace function snoozer.guard_profile_designer_entitlement()
returns trigger language plpgsql security definer set search_path = '' as $$
declare tier text;
begin
 if tg_op='UPDATE' and new.appearance is not distinct from old.appearance then return new; end if;
 select case when coalesce((e.plan).advanced_effects,false) then coalesce((e.plan).plan,'free') else 'free' end
 into tier from snoozer.effective_plan(new.owner_id) e;
 tier:=coalesce(tier,'free');
 if not snoozer.profile_designer_permitted(new.appearance,tier) then
  raise exception 'Profile designer settings exceed plan access' using errcode='P1010';
 end if;
 return new;
end;
$$;
revoke all on function snoozer.guard_profile_designer_entitlement() from public,anon,authenticated,service_role;

drop trigger if exists profiles_designer_entitlement_guard on snoozer.profiles;
create trigger profiles_designer_entitlement_guard before insert or update of appearance on snoozer.profiles
 for each row execute function snoozer.guard_profile_designer_entitlement();
drop trigger if exists published_profiles_designer_entitlement_guard on snoozer.published_profiles;
create trigger published_profiles_designer_entitlement_guard before insert or update of appearance on snoozer.published_profiles
 for each row execute function snoozer.guard_profile_designer_entitlement();

notify pgrst,'reload schema';
commit; then (d->>'borderWidth')::integer else 999 end)>2 and p_tier in ('free','plus'))
  ) then false
  when (case when p_value->'entranceAnimations'->>'enabled' in ('true','false') then (p_value->'entranceAnimations'->>'enabled')::boolean else false end) and exists (
    select 1 from jsonb_each_text(case when jsonb_typeof(p_value->'entranceAnimations'->'elements')='object'
      then p_value->'entranceAnimations'->'elements' else '{}'::jsonb end) a
    where (case a.value
      when 'none' then 0 when 'fade' then 0
      when 'rise' then 1 when 'slide-left' then 1 when 'slide-right' then 1 when 'zoom' then 1
      when 'blur' then 2 when 'flip' then 2 when 'bounce' then 2 when 'glitch' then 3 else 99 end) >
      (case p_tier when 'free' then 0 when 'plus' then 1 when 'pro' then 2 else 3 end)
  ) then false
  when (case when p_value->'entranceAnimations'->>'enabled' in ('true','false') then (p_value->'entranceAnimations'->>'enabled')::boolean else false end) and
    (((case when (p_value->'entranceAnimations'->>'duration') ~ '^[0-9]{1,4}$' then (p_value->'entranceAnimations'->>'duration')::integer else 9999 end)<>700)
      or (case when (p_value->'entranceAnimations'->>'delay') ~ '^[0-9]{1,4}$' then (p_value->'entranceAnimations'->>'delay')::integer else 9999 end)>0
      or coalesce(p_value->'entranceAnimations'->>'easing','ease-out')<>'ease-out')
    and p_tier='free' then false
  when (case when p_value->'entranceAnimations'->>'enabled' in ('true','false') then (p_value->'entranceAnimations'->>'enabled')::boolean else false end)
    and (case when (p_value->'entranceAnimations'->>'stagger') ~ '^[0-9]{1,4}$' then (p_value->'entranceAnimations'->>'stagger')::integer else 9999 end)>0
    and p_tier in ('free','plus') then false
  else true
 end
$$;
revoke all on function snoozer.profile_designer_permitted(jsonb,text) from public,anon,authenticated,service_role;

create table if not exists snoozer.profile_themes (
 id uuid primary key default gen_random_uuid(),
 owner_id uuid not null references auth.users(id) on delete cascade,
 name text not null check (char_length(btrim(name)) between 1 and 32 and name !~ '[[:cntrl:]]'),
 theme text not null check (theme in ('midnight','daybreak','lagoon')),
 appearance jsonb not null check (snoozer.valid_profile_appearance_v2(appearance)),
 created_at timestamptz not null default now(),
 updated_at timestamptz not null default now(),
 constraint profile_themes_no_private_media check (
  not (appearance ?| array['backgroundImage','backgroundVideo','customCursorImage'])
 )
);
create unique index if not exists profile_themes_owner_name_unique on snoozer.profile_themes(owner_id,lower(name));
create index if not exists profile_themes_owner_created on snoozer.profile_themes(owner_id,created_at desc);
alter table snoozer.profile_themes enable row level security;
revoke all on snoozer.profile_themes from public,anon,authenticated,service_role;

create or replace function public.list_my_profile_themes()
returns jsonb language sql stable security definer set search_path = '' as $$
 select coalesce(jsonb_agg(jsonb_build_object('id',t.id,'name',t.name,'theme',t.theme,'appearance',t.appearance)
   order by t.updated_at desc,t.created_at desc),'[]'::jsonb)
 from snoozer.profile_themes t where t.owner_id=snoozer.verified_user()
$$;
revoke all on function public.list_my_profile_themes() from public,anon,authenticated,service_role;
grant execute on function public.list_my_profile_themes() to authenticated;

create or replace function public.save_my_profile_theme(p_id uuid,p_name text,p_theme text,p_appearance jsonb)
returns uuid language plpgsql security definer set search_path = '' as $$
declare actor uuid:=snoozer.verified_user(); tier text; theme_limit integer; saved_id uuid;
begin
 if actor is null then raise exception 'Authentication required' using errcode='42501'; end if;
 perform pg_advisory_xact_lock(hashtext(actor::text));
 if char_length(btrim(coalesce(p_name,''))) not between 1 and 32 or p_name ~ '[[:cntrl:]]'
  or p_theme not in ('midnight','daybreak','lagoon') or not snoozer.valid_profile_appearance_v2(p_appearance)
  or p_appearance ?| array['backgroundImage','backgroundVideo','customCursorImage'] then
  raise exception 'Invalid profile theme' using errcode='22023';
 end if;
 select case when coalesce((e.plan).advanced_effects,false) then coalesce((e.plan).plan,'free') else 'free' end
 into tier from snoozer.effective_plan(actor) e;
 tier:=coalesce(tier,'free');
 if not snoozer.profile_designer_permitted(p_appearance,tier)
   or not snoozer.effects_permitted(p_appearance->'effects',tier) then
  raise exception 'Theme exceeds plan access' using errcode='P1010';
 end if;
 theme_limit:=case tier when 'plus' then 5 when 'pro' then 20 when 'studio' then 50 else 1 end;
 if p_id is null then
  if (select count(*) from snoozer.profile_themes where owner_id=actor)>=theme_limit then
   raise exception 'Saved theme limit reached' using errcode='P1007';
  end if;
  insert into snoozer.profile_themes(owner_id,name,theme,appearance)
   values(actor,btrim(p_name),p_theme,p_appearance) returning id into saved_id;
 else
  update snoozer.profile_themes set name=btrim(p_name),theme=p_theme,appearance=p_appearance,updated_at=now()
   where id=p_id and owner_id=actor returning id into saved_id;
  if saved_id is null then raise exception 'Theme not found' using errcode='P1002'; end if;
 end if;
 return saved_id;
end;
$$;
revoke all on function public.save_my_profile_theme(uuid,text,text,jsonb) from public,anon,authenticated,service_role;
grant execute on function public.save_my_profile_theme(uuid,text,text,jsonb) to authenticated;

create or replace function public.delete_my_profile_theme(p_id uuid)
returns boolean language plpgsql security definer set search_path = '' as $$
declare actor uuid:=snoozer.verified_user();
begin
 if actor is null then raise exception 'Authentication required' using errcode='42501'; end if;
 delete from snoozer.profile_themes where id=p_id and owner_id=actor;
 return found;
end;
$$;
revoke all on function public.delete_my_profile_theme(uuid) from public,anon,authenticated,service_role;
grant execute on function public.delete_my_profile_theme(uuid) to authenticated;

create or replace function snoozer.guard_profile_designer_entitlement()
returns trigger language plpgsql security definer set search_path = '' as $$
declare tier text;
begin
 if tg_op='UPDATE' and new.appearance is not distinct from old.appearance then return new; end if;
 select case when coalesce((e.plan).advanced_effects,false) then coalesce((e.plan).plan,'free') else 'free' end
 into tier from snoozer.effective_plan(new.owner_id) e;
 tier:=coalesce(tier,'free');
 if not snoozer.profile_designer_permitted(new.appearance,tier) then
  raise exception 'Profile designer settings exceed plan access' using errcode='P1010';
 end if;
 return new;
end;
$$;
revoke all on function snoozer.guard_profile_designer_entitlement() from public,anon,authenticated,service_role;

drop trigger if exists profiles_designer_entitlement_guard on snoozer.profiles;
create trigger profiles_designer_entitlement_guard before insert or update of appearance on snoozer.profiles
 for each row execute function snoozer.guard_profile_designer_entitlement();
drop trigger if exists published_profiles_designer_entitlement_guard on snoozer.published_profiles;
create trigger published_profiles_designer_entitlement_guard before insert or update of appearance on snoozer.published_profiles
 for each row execute function snoozer.guard_profile_designer_entitlement();

notify pgrst,'reload schema';
commit; then (p_value->'entranceAnimations'->>'duration')::integer else 9999 end)<>700)
      or (case when (p_value->'entranceAnimations'->>'delay') ~ '^[0-9]{1,4}$' then (p_value->'entranceAnimations'->>'delay')::integer else 9999 end)>0
      or coalesce(p_value->'entranceAnimations'->>'easing','ease-out')<>'ease-out')
    and p_tier='free' then false
  when (case when p_value->'entranceAnimations'->>'enabled' in ('true','false') then (p_value->'entranceAnimations'->>'enabled')::boolean else false end)
    and (case when (p_value->'entranceAnimations'->>'stagger') ~ '^[0-9]{1,4}$' then (p_value->'entranceAnimations'->>'stagger')::integer else 9999 end)>0
    and p_tier in ('free','plus') then false
  else true
 end
$$;
revoke all on function snoozer.profile_designer_permitted(jsonb,text) from public,anon,authenticated,service_role;

create table if not exists snoozer.profile_themes (
 id uuid primary key default gen_random_uuid(),
 owner_id uuid not null references auth.users(id) on delete cascade,
 name text not null check (char_length(btrim(name)) between 1 and 32 and name !~ '[[:cntrl:]]'),
 theme text not null check (theme in ('midnight','daybreak','lagoon')),
 appearance jsonb not null check (snoozer.valid_profile_appearance_v2(appearance)),
 created_at timestamptz not null default now(),
 updated_at timestamptz not null default now(),
 constraint profile_themes_no_private_media check (
  not (appearance ?| array['backgroundImage','backgroundVideo','customCursorImage'])
 )
);
create unique index if not exists profile_themes_owner_name_unique on snoozer.profile_themes(owner_id,lower(name));
create index if not exists profile_themes_owner_created on snoozer.profile_themes(owner_id,created_at desc);
alter table snoozer.profile_themes enable row level security;
revoke all on snoozer.profile_themes from public,anon,authenticated,service_role;

create or replace function public.list_my_profile_themes()
returns jsonb language sql stable security definer set search_path = '' as $$
 select coalesce(jsonb_agg(jsonb_build_object('id',t.id,'name',t.name,'theme',t.theme,'appearance',t.appearance)
   order by t.updated_at desc,t.created_at desc),'[]'::jsonb)
 from snoozer.profile_themes t where t.owner_id=snoozer.verified_user()
$$;
revoke all on function public.list_my_profile_themes() from public,anon,authenticated,service_role;
grant execute on function public.list_my_profile_themes() to authenticated;

create or replace function public.save_my_profile_theme(p_id uuid,p_name text,p_theme text,p_appearance jsonb)
returns uuid language plpgsql security definer set search_path = '' as $$
declare actor uuid:=snoozer.verified_user(); tier text; theme_limit integer; saved_id uuid;
begin
 if actor is null then raise exception 'Authentication required' using errcode='42501'; end if;
 perform pg_advisory_xact_lock(hashtext(actor::text));
 if char_length(btrim(coalesce(p_name,''))) not between 1 and 32 or p_name ~ '[[:cntrl:]]'
  or p_theme not in ('midnight','daybreak','lagoon') or not snoozer.valid_profile_appearance_v2(p_appearance)
  or p_appearance ?| array['backgroundImage','backgroundVideo','customCursorImage'] then
  raise exception 'Invalid profile theme' using errcode='22023';
 end if;
 select case when coalesce((e.plan).advanced_effects,false) then coalesce((e.plan).plan,'free') else 'free' end
 into tier from snoozer.effective_plan(actor) e;
 tier:=coalesce(tier,'free');
 if not snoozer.profile_designer_permitted(p_appearance,tier)
   or not snoozer.effects_permitted(p_appearance->'effects',tier) then
  raise exception 'Theme exceeds plan access' using errcode='P1010';
 end if;
 theme_limit:=case tier when 'plus' then 5 when 'pro' then 20 when 'studio' then 50 else 1 end;
 if p_id is null then
  if (select count(*) from snoozer.profile_themes where owner_id=actor)>=theme_limit then
   raise exception 'Saved theme limit reached' using errcode='P1007';
  end if;
  insert into snoozer.profile_themes(owner_id,name,theme,appearance)
   values(actor,btrim(p_name),p_theme,p_appearance) returning id into saved_id;
 else
  update snoozer.profile_themes set name=btrim(p_name),theme=p_theme,appearance=p_appearance,updated_at=now()
   where id=p_id and owner_id=actor returning id into saved_id;
  if saved_id is null then raise exception 'Theme not found' using errcode='P1002'; end if;
 end if;
 return saved_id;
end;
$$;
revoke all on function public.save_my_profile_theme(uuid,text,text,jsonb) from public,anon,authenticated,service_role;
grant execute on function public.save_my_profile_theme(uuid,text,text,jsonb) to authenticated;

create or replace function public.delete_my_profile_theme(p_id uuid)
returns boolean language plpgsql security definer set search_path = '' as $$
declare actor uuid:=snoozer.verified_user();
begin
 if actor is null then raise exception 'Authentication required' using errcode='42501'; end if;
 delete from snoozer.profile_themes where id=p_id and owner_id=actor;
 return found;
end;
$$;
revoke all on function public.delete_my_profile_theme(uuid) from public,anon,authenticated,service_role;
grant execute on function public.delete_my_profile_theme(uuid) to authenticated;

create or replace function snoozer.guard_profile_designer_entitlement()
returns trigger language plpgsql security definer set search_path = '' as $$
declare tier text;
begin
 if tg_op='UPDATE' and new.appearance is not distinct from old.appearance then return new; end if;
 select case when coalesce((e.plan).advanced_effects,false) then coalesce((e.plan).plan,'free') else 'free' end
 into tier from snoozer.effective_plan(new.owner_id) e;
 tier:=coalesce(tier,'free');
 if not snoozer.profile_designer_permitted(new.appearance,tier) then
  raise exception 'Profile designer settings exceed plan access' using errcode='P1010';
 end if;
 return new;
end;
$$;
revoke all on function snoozer.guard_profile_designer_entitlement() from public,anon,authenticated,service_role;

drop trigger if exists profiles_designer_entitlement_guard on snoozer.profiles;
create trigger profiles_designer_entitlement_guard before insert or update of appearance on snoozer.profiles
 for each row execute function snoozer.guard_profile_designer_entitlement();
drop trigger if exists published_profiles_designer_entitlement_guard on snoozer.published_profiles;
create trigger published_profiles_designer_entitlement_guard before insert or update of appearance on snoozer.published_profiles
 for each row execute function snoozer.guard_profile_designer_entitlement();

notify pgrst,'reload schema';
commit; then (d->>'borderWidth')::integer else 999 end)>2 and p_tier in ('free','plus'))
  ) then false
  when (case when p_value->'entranceAnimations'->>'enabled' in ('true','false') then (p_value->'entranceAnimations'->>'enabled')::boolean else false end) and exists (
    select 1 from jsonb_each_text(case when jsonb_typeof(p_value->'entranceAnimations'->'elements')='object'
      then p_value->'entranceAnimations'->'elements' else '{}'::jsonb end) a
    where (case a.value
      when 'none' then 0 when 'fade' then 0
      when 'rise' then 1 when 'slide-left' then 1 when 'slide-right' then 1 when 'zoom' then 1
      when 'blur' then 2 when 'flip' then 2 when 'bounce' then 2 when 'glitch' then 3 else 99 end) >
      (case p_tier when 'free' then 0 when 'plus' then 1 when 'pro' then 2 else 3 end)
  ) then false
  when (case when p_value->'entranceAnimations'->>'enabled' in ('true','false') then (p_value->'entranceAnimations'->>'enabled')::boolean else false end) and
    (((case when (p_value->'entranceAnimations'->>'duration') ~ '^[0-9]{1,4}$' then (p_value->'entranceAnimations'->>'duration')::integer else 9999 end)<>700)
      or (case when (p_value->'entranceAnimations'->>'delay') ~ '^[0-9]{1,4}$' then (p_value->'entranceAnimations'->>'delay')::integer else 9999 end)>0
      or coalesce(p_value->'entranceAnimations'->>'easing','ease-out')<>'ease-out')
    and p_tier='free' then false
  when (case when p_value->'entranceAnimations'->>'enabled' in ('true','false') then (p_value->'entranceAnimations'->>'enabled')::boolean else false end)
    and (case when (p_value->'entranceAnimations'->>'stagger') ~ '^[0-9]{1,4}$' then (p_value->'entranceAnimations'->>'stagger')::integer else 9999 end)>0
    and p_tier in ('free','plus') then false
  else true
 end
$$;
revoke all on function snoozer.profile_designer_permitted(jsonb,text) from public,anon,authenticated,service_role;

create table if not exists snoozer.profile_themes (
 id uuid primary key default gen_random_uuid(),
 owner_id uuid not null references auth.users(id) on delete cascade,
 name text not null check (char_length(btrim(name)) between 1 and 32 and name !~ '[[:cntrl:]]'),
 theme text not null check (theme in ('midnight','daybreak','lagoon')),
 appearance jsonb not null check (snoozer.valid_profile_appearance_v2(appearance)),
 created_at timestamptz not null default now(),
 updated_at timestamptz not null default now(),
 constraint profile_themes_no_private_media check (
  not (appearance ?| array['backgroundImage','backgroundVideo','customCursorImage'])
 )
);
create unique index if not exists profile_themes_owner_name_unique on snoozer.profile_themes(owner_id,lower(name));
create index if not exists profile_themes_owner_created on snoozer.profile_themes(owner_id,created_at desc);
alter table snoozer.profile_themes enable row level security;
revoke all on snoozer.profile_themes from public,anon,authenticated,service_role;

create or replace function public.list_my_profile_themes()
returns jsonb language sql stable security definer set search_path = '' as $$
 select coalesce(jsonb_agg(jsonb_build_object('id',t.id,'name',t.name,'theme',t.theme,'appearance',t.appearance)
   order by t.updated_at desc,t.created_at desc),'[]'::jsonb)
 from snoozer.profile_themes t where t.owner_id=snoozer.verified_user()
$$;
revoke all on function public.list_my_profile_themes() from public,anon,authenticated,service_role;
grant execute on function public.list_my_profile_themes() to authenticated;

create or replace function public.save_my_profile_theme(p_id uuid,p_name text,p_theme text,p_appearance jsonb)
returns uuid language plpgsql security definer set search_path = '' as $$
declare actor uuid:=snoozer.verified_user(); tier text; theme_limit integer; saved_id uuid;
begin
 if actor is null then raise exception 'Authentication required' using errcode='42501'; end if;
 perform pg_advisory_xact_lock(hashtext(actor::text));
 if char_length(btrim(coalesce(p_name,''))) not between 1 and 32 or p_name ~ '[[:cntrl:]]'
  or p_theme not in ('midnight','daybreak','lagoon') or not snoozer.valid_profile_appearance_v2(p_appearance)
  or p_appearance ?| array['backgroundImage','backgroundVideo','customCursorImage'] then
  raise exception 'Invalid profile theme' using errcode='22023';
 end if;
 select case when coalesce((e.plan).advanced_effects,false) then coalesce((e.plan).plan,'free') else 'free' end
 into tier from snoozer.effective_plan(actor) e;
 tier:=coalesce(tier,'free');
 if not snoozer.profile_designer_permitted(p_appearance,tier)
   or not snoozer.effects_permitted(p_appearance->'effects',tier) then
  raise exception 'Theme exceeds plan access' using errcode='P1010';
 end if;
 theme_limit:=case tier when 'plus' then 5 when 'pro' then 20 when 'studio' then 50 else 1 end;
 if p_id is null then
  if (select count(*) from snoozer.profile_themes where owner_id=actor)>=theme_limit then
   raise exception 'Saved theme limit reached' using errcode='P1007';
  end if;
  insert into snoozer.profile_themes(owner_id,name,theme,appearance)
   values(actor,btrim(p_name),p_theme,p_appearance) returning id into saved_id;
 else
  update snoozer.profile_themes set name=btrim(p_name),theme=p_theme,appearance=p_appearance,updated_at=now()
   where id=p_id and owner_id=actor returning id into saved_id;
  if saved_id is null then raise exception 'Theme not found' using errcode='P1002'; end if;
 end if;
 return saved_id;
end;
$$;
revoke all on function public.save_my_profile_theme(uuid,text,text,jsonb) from public,anon,authenticated,service_role;
grant execute on function public.save_my_profile_theme(uuid,text,text,jsonb) to authenticated;

create or replace function public.delete_my_profile_theme(p_id uuid)
returns boolean language plpgsql security definer set search_path = '' as $$
declare actor uuid:=snoozer.verified_user();
begin
 if actor is null then raise exception 'Authentication required' using errcode='42501'; end if;
 delete from snoozer.profile_themes where id=p_id and owner_id=actor;
 return found;
end;
$$;
revoke all on function public.delete_my_profile_theme(uuid) from public,anon,authenticated,service_role;
grant execute on function public.delete_my_profile_theme(uuid) to authenticated;

create or replace function snoozer.guard_profile_designer_entitlement()
returns trigger language plpgsql security definer set search_path = '' as $$
declare tier text;
begin
 if tg_op='UPDATE' and new.appearance is not distinct from old.appearance then return new; end if;
 select case when coalesce((e.plan).advanced_effects,false) then coalesce((e.plan).plan,'free') else 'free' end
 into tier from snoozer.effective_plan(new.owner_id) e;
 tier:=coalesce(tier,'free');
 if not snoozer.profile_designer_permitted(new.appearance,tier) then
  raise exception 'Profile designer settings exceed plan access' using errcode='P1010';
 end if;
 return new;
end;
$$;
revoke all on function snoozer.guard_profile_designer_entitlement() from public,anon,authenticated,service_role;

drop trigger if exists profiles_designer_entitlement_guard on snoozer.profiles;
create trigger profiles_designer_entitlement_guard before insert or update of appearance on snoozer.profiles
 for each row execute function snoozer.guard_profile_designer_entitlement();
drop trigger if exists published_profiles_designer_entitlement_guard on snoozer.published_profiles;
create trigger published_profiles_designer_entitlement_guard before insert or update of appearance on snoozer.published_profiles
 for each row execute function snoozer.guard_profile_designer_entitlement();

notify pgrst,'reload schema';
commit; then (p_value->'entranceAnimations'->>'stagger')::integer else 9999 end)>0
    and p_tier in ('free','plus') then false
  else true
 end
$$;
revoke all on function snoozer.profile_designer_permitted(jsonb,text) from public,anon,authenticated,service_role;

create table if not exists snoozer.profile_themes (
 id uuid primary key default gen_random_uuid(),
 owner_id uuid not null references auth.users(id) on delete cascade,
 name text not null check (char_length(btrim(name)) between 1 and 32 and name !~ '[[:cntrl:]]'),
 theme text not null check (theme in ('midnight','daybreak','lagoon')),
 appearance jsonb not null check (snoozer.valid_profile_appearance_v2(appearance)),
 created_at timestamptz not null default now(),
 updated_at timestamptz not null default now(),
 constraint profile_themes_no_private_media check (
  not (appearance ?| array['backgroundImage','backgroundVideo','customCursorImage'])
 )
);
create unique index if not exists profile_themes_owner_name_unique on snoozer.profile_themes(owner_id,lower(name));
create index if not exists profile_themes_owner_created on snoozer.profile_themes(owner_id,created_at desc);
alter table snoozer.profile_themes enable row level security;
revoke all on snoozer.profile_themes from public,anon,authenticated,service_role;

create or replace function public.list_my_profile_themes()
returns jsonb language sql stable security definer set search_path = '' as $$
 select coalesce(jsonb_agg(jsonb_build_object('id',t.id,'name',t.name,'theme',t.theme,'appearance',t.appearance)
   order by t.updated_at desc,t.created_at desc),'[]'::jsonb)
 from snoozer.profile_themes t where t.owner_id=snoozer.verified_user()
$$;
revoke all on function public.list_my_profile_themes() from public,anon,authenticated,service_role;
grant execute on function public.list_my_profile_themes() to authenticated;

create or replace function public.save_my_profile_theme(p_id uuid,p_name text,p_theme text,p_appearance jsonb)
returns uuid language plpgsql security definer set search_path = '' as $$
declare actor uuid:=snoozer.verified_user(); tier text; theme_limit integer; saved_id uuid;
begin
 if actor is null then raise exception 'Authentication required' using errcode='42501'; end if;
 perform pg_advisory_xact_lock(hashtext(actor::text));
 if char_length(btrim(coalesce(p_name,''))) not between 1 and 32 or p_name ~ '[[:cntrl:]]'
  or p_theme not in ('midnight','daybreak','lagoon') or not snoozer.valid_profile_appearance_v2(p_appearance)
  or p_appearance ?| array['backgroundImage','backgroundVideo','customCursorImage'] then
  raise exception 'Invalid profile theme' using errcode='22023';
 end if;
 select case when coalesce((e.plan).advanced_effects,false) then coalesce((e.plan).plan,'free') else 'free' end
 into tier from snoozer.effective_plan(actor) e;
 tier:=coalesce(tier,'free');
 if not snoozer.profile_designer_permitted(p_appearance,tier)
   or not snoozer.effects_permitted(p_appearance->'effects',tier) then
  raise exception 'Theme exceeds plan access' using errcode='P1010';
 end if;
 theme_limit:=case tier when 'plus' then 5 when 'pro' then 20 when 'studio' then 50 else 1 end;
 if p_id is null then
  if (select count(*) from snoozer.profile_themes where owner_id=actor)>=theme_limit then
   raise exception 'Saved theme limit reached' using errcode='P1007';
  end if;
  insert into snoozer.profile_themes(owner_id,name,theme,appearance)
   values(actor,btrim(p_name),p_theme,p_appearance) returning id into saved_id;
 else
  update snoozer.profile_themes set name=btrim(p_name),theme=p_theme,appearance=p_appearance,updated_at=now()
   where id=p_id and owner_id=actor returning id into saved_id;
  if saved_id is null then raise exception 'Theme not found' using errcode='P1002'; end if;
 end if;
 return saved_id;
end;
$$;
revoke all on function public.save_my_profile_theme(uuid,text,text,jsonb) from public,anon,authenticated,service_role;
grant execute on function public.save_my_profile_theme(uuid,text,text,jsonb) to authenticated;

create or replace function public.delete_my_profile_theme(p_id uuid)
returns boolean language plpgsql security definer set search_path = '' as $$
declare actor uuid:=snoozer.verified_user();
begin
 if actor is null then raise exception 'Authentication required' using errcode='42501'; end if;
 delete from snoozer.profile_themes where id=p_id and owner_id=actor;
 return found;
end;
$$;
revoke all on function public.delete_my_profile_theme(uuid) from public,anon,authenticated,service_role;
grant execute on function public.delete_my_profile_theme(uuid) to authenticated;

create or replace function snoozer.guard_profile_designer_entitlement()
returns trigger language plpgsql security definer set search_path = '' as $$
declare tier text;
begin
 if tg_op='UPDATE' and new.appearance is not distinct from old.appearance then return new; end if;
 select case when coalesce((e.plan).advanced_effects,false) then coalesce((e.plan).plan,'free') else 'free' end
 into tier from snoozer.effective_plan(new.owner_id) e;
 tier:=coalesce(tier,'free');
 if not snoozer.profile_designer_permitted(new.appearance,tier) then
  raise exception 'Profile designer settings exceed plan access' using errcode='P1010';
 end if;
 return new;
end;
$$;
revoke all on function snoozer.guard_profile_designer_entitlement() from public,anon,authenticated,service_role;

drop trigger if exists profiles_designer_entitlement_guard on snoozer.profiles;
create trigger profiles_designer_entitlement_guard before insert or update of appearance on snoozer.profiles
 for each row execute function snoozer.guard_profile_designer_entitlement();
drop trigger if exists published_profiles_designer_entitlement_guard on snoozer.published_profiles;
create trigger published_profiles_designer_entitlement_guard before insert or update of appearance on snoozer.published_profiles
 for each row execute function snoozer.guard_profile_designer_entitlement();

notify pgrst,'reload schema';
commit; then (d->>'borderWidth')::integer else 999 end)>2 and p_tier in ('free','plus'))
  ) then false
  when (case when p_value->'entranceAnimations'->>'enabled' in ('true','false') then (p_value->'entranceAnimations'->>'enabled')::boolean else false end) and exists (
    select 1 from jsonb_each_text(case when jsonb_typeof(p_value->'entranceAnimations'->'elements')='object'
      then p_value->'entranceAnimations'->'elements' else '{}'::jsonb end) a
    where (case a.value
      when 'none' then 0 when 'fade' then 0
      when 'rise' then 1 when 'slide-left' then 1 when 'slide-right' then 1 when 'zoom' then 1
      when 'blur' then 2 when 'flip' then 2 when 'bounce' then 2 when 'glitch' then 3 else 99 end) >
      (case p_tier when 'free' then 0 when 'plus' then 1 when 'pro' then 2 else 3 end)
  ) then false
  when (case when p_value->'entranceAnimations'->>'enabled' in ('true','false') then (p_value->'entranceAnimations'->>'enabled')::boolean else false end) and
    (((case when (p_value->'entranceAnimations'->>'duration') ~ '^[0-9]{1,4}$' then (p_value->'entranceAnimations'->>'duration')::integer else 9999 end)<>700)
      or (case when (p_value->'entranceAnimations'->>'delay') ~ '^[0-9]{1,4}$' then (p_value->'entranceAnimations'->>'delay')::integer else 9999 end)>0
      or coalesce(p_value->'entranceAnimations'->>'easing','ease-out')<>'ease-out')
    and p_tier='free' then false
  when (case when p_value->'entranceAnimations'->>'enabled' in ('true','false') then (p_value->'entranceAnimations'->>'enabled')::boolean else false end)
    and (case when (p_value->'entranceAnimations'->>'stagger') ~ '^[0-9]{1,4}$' then (p_value->'entranceAnimations'->>'stagger')::integer else 9999 end)>0
    and p_tier in ('free','plus') then false
  else true
 end
$$;
revoke all on function snoozer.profile_designer_permitted(jsonb,text) from public,anon,authenticated,service_role;

create table if not exists snoozer.profile_themes (
 id uuid primary key default gen_random_uuid(),
 owner_id uuid not null references auth.users(id) on delete cascade,
 name text not null check (char_length(btrim(name)) between 1 and 32 and name !~ '[[:cntrl:]]'),
 theme text not null check (theme in ('midnight','daybreak','lagoon')),
 appearance jsonb not null check (snoozer.valid_profile_appearance_v2(appearance)),
 created_at timestamptz not null default now(),
 updated_at timestamptz not null default now(),
 constraint profile_themes_no_private_media check (
  not (appearance ?| array['backgroundImage','backgroundVideo','customCursorImage'])
 )
);
create unique index if not exists profile_themes_owner_name_unique on snoozer.profile_themes(owner_id,lower(name));
create index if not exists profile_themes_owner_created on snoozer.profile_themes(owner_id,created_at desc);
alter table snoozer.profile_themes enable row level security;
revoke all on snoozer.profile_themes from public,anon,authenticated,service_role;

create or replace function public.list_my_profile_themes()
returns jsonb language sql stable security definer set search_path = '' as $$
 select coalesce(jsonb_agg(jsonb_build_object('id',t.id,'name',t.name,'theme',t.theme,'appearance',t.appearance)
   order by t.updated_at desc,t.created_at desc),'[]'::jsonb)
 from snoozer.profile_themes t where t.owner_id=snoozer.verified_user()
$$;
revoke all on function public.list_my_profile_themes() from public,anon,authenticated,service_role;
grant execute on function public.list_my_profile_themes() to authenticated;

create or replace function public.save_my_profile_theme(p_id uuid,p_name text,p_theme text,p_appearance jsonb)
returns uuid language plpgsql security definer set search_path = '' as $$
declare actor uuid:=snoozer.verified_user(); tier text; theme_limit integer; saved_id uuid;
begin
 if actor is null then raise exception 'Authentication required' using errcode='42501'; end if;
 perform pg_advisory_xact_lock(hashtext(actor::text));
 if char_length(btrim(coalesce(p_name,''))) not between 1 and 32 or p_name ~ '[[:cntrl:]]'
  or p_theme not in ('midnight','daybreak','lagoon') or not snoozer.valid_profile_appearance_v2(p_appearance)
  or p_appearance ?| array['backgroundImage','backgroundVideo','customCursorImage'] then
  raise exception 'Invalid profile theme' using errcode='22023';
 end if;
 select case when coalesce((e.plan).advanced_effects,false) then coalesce((e.plan).plan,'free') else 'free' end
 into tier from snoozer.effective_plan(actor) e;
 tier:=coalesce(tier,'free');
 if not snoozer.profile_designer_permitted(p_appearance,tier)
   or not snoozer.effects_permitted(p_appearance->'effects',tier) then
  raise exception 'Theme exceeds plan access' using errcode='P1010';
 end if;
 theme_limit:=case tier when 'plus' then 5 when 'pro' then 20 when 'studio' then 50 else 1 end;
 if p_id is null then
  if (select count(*) from snoozer.profile_themes where owner_id=actor)>=theme_limit then
   raise exception 'Saved theme limit reached' using errcode='P1007';
  end if;
  insert into snoozer.profile_themes(owner_id,name,theme,appearance)
   values(actor,btrim(p_name),p_theme,p_appearance) returning id into saved_id;
 else
  update snoozer.profile_themes set name=btrim(p_name),theme=p_theme,appearance=p_appearance,updated_at=now()
   where id=p_id and owner_id=actor returning id into saved_id;
  if saved_id is null then raise exception 'Theme not found' using errcode='P1002'; end if;
 end if;
 return saved_id;
end;
$$;
revoke all on function public.save_my_profile_theme(uuid,text,text,jsonb) from public,anon,authenticated,service_role;
grant execute on function public.save_my_profile_theme(uuid,text,text,jsonb) to authenticated;

create or replace function public.delete_my_profile_theme(p_id uuid)
returns boolean language plpgsql security definer set search_path = '' as $$
declare actor uuid:=snoozer.verified_user();
begin
 if actor is null then raise exception 'Authentication required' using errcode='42501'; end if;
 delete from snoozer.profile_themes where id=p_id and owner_id=actor;
 return found;
end;
$$;
revoke all on function public.delete_my_profile_theme(uuid) from public,anon,authenticated,service_role;
grant execute on function public.delete_my_profile_theme(uuid) to authenticated;

create or replace function snoozer.guard_profile_designer_entitlement()
returns trigger language plpgsql security definer set search_path = '' as $$
declare tier text;
begin
 if tg_op='UPDATE' and new.appearance is not distinct from old.appearance then return new; end if;
 select case when coalesce((e.plan).advanced_effects,false) then coalesce((e.plan).plan,'free') else 'free' end
 into tier from snoozer.effective_plan(new.owner_id) e;
 tier:=coalesce(tier,'free');
 if not snoozer.profile_designer_permitted(new.appearance,tier) then
  raise exception 'Profile designer settings exceed plan access' using errcode='P1010';
 end if;
 return new;
end;
$$;
revoke all on function snoozer.guard_profile_designer_entitlement() from public,anon,authenticated,service_role;

drop trigger if exists profiles_designer_entitlement_guard on snoozer.profiles;
create trigger profiles_designer_entitlement_guard before insert or update of appearance on snoozer.profiles
 for each row execute function snoozer.guard_profile_designer_entitlement();
drop trigger if exists published_profiles_designer_entitlement_guard on snoozer.published_profiles;
create trigger published_profiles_designer_entitlement_guard before insert or update of appearance on snoozer.published_profiles
 for each row execute function snoozer.guard_profile_designer_entitlement();

notify pgrst,'reload schema';
commit; then (p_value->'entranceAnimations'->>'duration')::integer else 9999 end)<>700)
      or (case when (p_value->'entranceAnimations'->>'delay') ~ '^[0-9]{1,4}$' then (p_value->'entranceAnimations'->>'delay')::integer else 9999 end)>0
      or coalesce(p_value->'entranceAnimations'->>'easing','ease-out')<>'ease-out')
    and p_tier='free' then false
  when (case when p_value->'entranceAnimations'->>'enabled' in ('true','false') then (p_value->'entranceAnimations'->>'enabled')::boolean else false end)
    and (case when (p_value->'entranceAnimations'->>'stagger') ~ '^[0-9]{1,4}$' then (p_value->'entranceAnimations'->>'stagger')::integer else 9999 end)>0
    and p_tier in ('free','plus') then false
  else true
 end
$$;
revoke all on function snoozer.profile_designer_permitted(jsonb,text) from public,anon,authenticated,service_role;

create table if not exists snoozer.profile_themes (
 id uuid primary key default gen_random_uuid(),
 owner_id uuid not null references auth.users(id) on delete cascade,
 name text not null check (char_length(btrim(name)) between 1 and 32 and name !~ '[[:cntrl:]]'),
 theme text not null check (theme in ('midnight','daybreak','lagoon')),
 appearance jsonb not null check (snoozer.valid_profile_appearance_v2(appearance)),
 created_at timestamptz not null default now(),
 updated_at timestamptz not null default now(),
 constraint profile_themes_no_private_media check (
  not (appearance ?| array['backgroundImage','backgroundVideo','customCursorImage'])
 )
);
create unique index if not exists profile_themes_owner_name_unique on snoozer.profile_themes(owner_id,lower(name));
create index if not exists profile_themes_owner_created on snoozer.profile_themes(owner_id,created_at desc);
alter table snoozer.profile_themes enable row level security;
revoke all on snoozer.profile_themes from public,anon,authenticated,service_role;

create or replace function public.list_my_profile_themes()
returns jsonb language sql stable security definer set search_path = '' as $$
 select coalesce(jsonb_agg(jsonb_build_object('id',t.id,'name',t.name,'theme',t.theme,'appearance',t.appearance)
   order by t.updated_at desc,t.created_at desc),'[]'::jsonb)
 from snoozer.profile_themes t where t.owner_id=snoozer.verified_user()
$$;
revoke all on function public.list_my_profile_themes() from public,anon,authenticated,service_role;
grant execute on function public.list_my_profile_themes() to authenticated;

create or replace function public.save_my_profile_theme(p_id uuid,p_name text,p_theme text,p_appearance jsonb)
returns uuid language plpgsql security definer set search_path = '' as $$
declare actor uuid:=snoozer.verified_user(); tier text; theme_limit integer; saved_id uuid;
begin
 if actor is null then raise exception 'Authentication required' using errcode='42501'; end if;
 perform pg_advisory_xact_lock(hashtext(actor::text));
 if char_length(btrim(coalesce(p_name,''))) not between 1 and 32 or p_name ~ '[[:cntrl:]]'
  or p_theme not in ('midnight','daybreak','lagoon') or not snoozer.valid_profile_appearance_v2(p_appearance)
  or p_appearance ?| array['backgroundImage','backgroundVideo','customCursorImage'] then
  raise exception 'Invalid profile theme' using errcode='22023';
 end if;
 select case when coalesce((e.plan).advanced_effects,false) then coalesce((e.plan).plan,'free') else 'free' end
 into tier from snoozer.effective_plan(actor) e;
 tier:=coalesce(tier,'free');
 if not snoozer.profile_designer_permitted(p_appearance,tier)
   or not snoozer.effects_permitted(p_appearance->'effects',tier) then
  raise exception 'Theme exceeds plan access' using errcode='P1010';
 end if;
 theme_limit:=case tier when 'plus' then 5 when 'pro' then 20 when 'studio' then 50 else 1 end;
 if p_id is null then
  if (select count(*) from snoozer.profile_themes where owner_id=actor)>=theme_limit then
   raise exception 'Saved theme limit reached' using errcode='P1007';
  end if;
  insert into snoozer.profile_themes(owner_id,name,theme,appearance)
   values(actor,btrim(p_name),p_theme,p_appearance) returning id into saved_id;
 else
  update snoozer.profile_themes set name=btrim(p_name),theme=p_theme,appearance=p_appearance,updated_at=now()
   where id=p_id and owner_id=actor returning id into saved_id;
  if saved_id is null then raise exception 'Theme not found' using errcode='P1002'; end if;
 end if;
 return saved_id;
end;
$$;
revoke all on function public.save_my_profile_theme(uuid,text,text,jsonb) from public,anon,authenticated,service_role;
grant execute on function public.save_my_profile_theme(uuid,text,text,jsonb) to authenticated;

create or replace function public.delete_my_profile_theme(p_id uuid)
returns boolean language plpgsql security definer set search_path = '' as $$
declare actor uuid:=snoozer.verified_user();
begin
 if actor is null then raise exception 'Authentication required' using errcode='42501'; end if;
 delete from snoozer.profile_themes where id=p_id and owner_id=actor;
 return found;
end;
$$;
revoke all on function public.delete_my_profile_theme(uuid) from public,anon,authenticated,service_role;
grant execute on function public.delete_my_profile_theme(uuid) to authenticated;

create or replace function snoozer.guard_profile_designer_entitlement()
returns trigger language plpgsql security definer set search_path = '' as $$
declare tier text;
begin
 if tg_op='UPDATE' and new.appearance is not distinct from old.appearance then return new; end if;
 select case when coalesce((e.plan).advanced_effects,false) then coalesce((e.plan).plan,'free') else 'free' end
 into tier from snoozer.effective_plan(new.owner_id) e;
 tier:=coalesce(tier,'free');
 if not snoozer.profile_designer_permitted(new.appearance,tier) then
  raise exception 'Profile designer settings exceed plan access' using errcode='P1010';
 end if;
 return new;
end;
$$;
revoke all on function snoozer.guard_profile_designer_entitlement() from public,anon,authenticated,service_role;

drop trigger if exists profiles_designer_entitlement_guard on snoozer.profiles;
create trigger profiles_designer_entitlement_guard before insert or update of appearance on snoozer.profiles
 for each row execute function snoozer.guard_profile_designer_entitlement();
drop trigger if exists published_profiles_designer_entitlement_guard on snoozer.published_profiles;
create trigger published_profiles_designer_entitlement_guard before insert or update of appearance on snoozer.published_profiles
 for each row execute function snoozer.guard_profile_designer_entitlement();

notify pgrst,'reload schema';
commit; then (d->>'borderWidth')::integer else 999 end)>2 and p_tier in ('free','plus'))
  ) then false
  when (case when p_value->'entranceAnimations'->>'enabled' in ('true','false') then (p_value->'entranceAnimations'->>'enabled')::boolean else false end) and exists (
    select 1 from jsonb_each_text(case when jsonb_typeof(p_value->'entranceAnimations'->'elements')='object'
      then p_value->'entranceAnimations'->'elements' else '{}'::jsonb end) a
    where (case a.value
      when 'none' then 0 when 'fade' then 0
      when 'rise' then 1 when 'slide-left' then 1 when 'slide-right' then 1 when 'zoom' then 1
      when 'blur' then 2 when 'flip' then 2 when 'bounce' then 2 when 'glitch' then 3 else 99 end) >
      (case p_tier when 'free' then 0 when 'plus' then 1 when 'pro' then 2 else 3 end)
  ) then false
  when (case when p_value->'entranceAnimations'->>'enabled' in ('true','false') then (p_value->'entranceAnimations'->>'enabled')::boolean else false end) and
    (((case when (p_value->'entranceAnimations'->>'duration') ~ '^[0-9]{1,4}$' then (p_value->'entranceAnimations'->>'duration')::integer else 9999 end)<>700)
      or (case when (p_value->'entranceAnimations'->>'delay') ~ '^[0-9]{1,4}$' then (p_value->'entranceAnimations'->>'delay')::integer else 9999 end)>0
      or coalesce(p_value->'entranceAnimations'->>'easing','ease-out')<>'ease-out')
    and p_tier='free' then false
  when (case when p_value->'entranceAnimations'->>'enabled' in ('true','false') then (p_value->'entranceAnimations'->>'enabled')::boolean else false end)
    and (case when (p_value->'entranceAnimations'->>'stagger') ~ '^[0-9]{1,4}$' then (p_value->'entranceAnimations'->>'stagger')::integer else 9999 end)>0
    and p_tier in ('free','plus') then false
  else true
 end
$$;
revoke all on function snoozer.profile_designer_permitted(jsonb,text) from public,anon,authenticated,service_role;

create table if not exists snoozer.profile_themes (
 id uuid primary key default gen_random_uuid(),
 owner_id uuid not null references auth.users(id) on delete cascade,
 name text not null check (char_length(btrim(name)) between 1 and 32 and name !~ '[[:cntrl:]]'),
 theme text not null check (theme in ('midnight','daybreak','lagoon')),
 appearance jsonb not null check (snoozer.valid_profile_appearance_v2(appearance)),
 created_at timestamptz not null default now(),
 updated_at timestamptz not null default now(),
 constraint profile_themes_no_private_media check (
  not (appearance ?| array['backgroundImage','backgroundVideo','customCursorImage'])
 )
);
create unique index if not exists profile_themes_owner_name_unique on snoozer.profile_themes(owner_id,lower(name));
create index if not exists profile_themes_owner_created on snoozer.profile_themes(owner_id,created_at desc);
alter table snoozer.profile_themes enable row level security;
revoke all on snoozer.profile_themes from public,anon,authenticated,service_role;

create or replace function public.list_my_profile_themes()
returns jsonb language sql stable security definer set search_path = '' as $$
 select coalesce(jsonb_agg(jsonb_build_object('id',t.id,'name',t.name,'theme',t.theme,'appearance',t.appearance)
   order by t.updated_at desc,t.created_at desc),'[]'::jsonb)
 from snoozer.profile_themes t where t.owner_id=snoozer.verified_user()
$$;
revoke all on function public.list_my_profile_themes() from public,anon,authenticated,service_role;
grant execute on function public.list_my_profile_themes() to authenticated;

create or replace function public.save_my_profile_theme(p_id uuid,p_name text,p_theme text,p_appearance jsonb)
returns uuid language plpgsql security definer set search_path = '' as $$
declare actor uuid:=snoozer.verified_user(); tier text; theme_limit integer; saved_id uuid;
begin
 if actor is null then raise exception 'Authentication required' using errcode='42501'; end if;
 perform pg_advisory_xact_lock(hashtext(actor::text));
 if char_length(btrim(coalesce(p_name,''))) not between 1 and 32 or p_name ~ '[[:cntrl:]]'
  or p_theme not in ('midnight','daybreak','lagoon') or not snoozer.valid_profile_appearance_v2(p_appearance)
  or p_appearance ?| array['backgroundImage','backgroundVideo','customCursorImage'] then
  raise exception 'Invalid profile theme' using errcode='22023';
 end if;
 select case when coalesce((e.plan).advanced_effects,false) then coalesce((e.plan).plan,'free') else 'free' end
 into tier from snoozer.effective_plan(actor) e;
 tier:=coalesce(tier,'free');
 if not snoozer.profile_designer_permitted(p_appearance,tier)
   or not snoozer.effects_permitted(p_appearance->'effects',tier) then
  raise exception 'Theme exceeds plan access' using errcode='P1010';
 end if;
 theme_limit:=case tier when 'plus' then 5 when 'pro' then 20 when 'studio' then 50 else 1 end;
 if p_id is null then
  if (select count(*) from snoozer.profile_themes where owner_id=actor)>=theme_limit then
   raise exception 'Saved theme limit reached' using errcode='P1007';
  end if;
  insert into snoozer.profile_themes(owner_id,name,theme,appearance)
   values(actor,btrim(p_name),p_theme,p_appearance) returning id into saved_id;
 else
  update snoozer.profile_themes set name=btrim(p_name),theme=p_theme,appearance=p_appearance,updated_at=now()
   where id=p_id and owner_id=actor returning id into saved_id;
  if saved_id is null then raise exception 'Theme not found' using errcode='P1002'; end if;
 end if;
 return saved_id;
end;
$$;
revoke all on function public.save_my_profile_theme(uuid,text,text,jsonb) from public,anon,authenticated,service_role;
grant execute on function public.save_my_profile_theme(uuid,text,text,jsonb) to authenticated;

create or replace function public.delete_my_profile_theme(p_id uuid)
returns boolean language plpgsql security definer set search_path = '' as $$
declare actor uuid:=snoozer.verified_user();
begin
 if actor is null then raise exception 'Authentication required' using errcode='42501'; end if;
 delete from snoozer.profile_themes where id=p_id and owner_id=actor;
 return found;
end;
$$;
revoke all on function public.delete_my_profile_theme(uuid) from public,anon,authenticated,service_role;
grant execute on function public.delete_my_profile_theme(uuid) to authenticated;

create or replace function snoozer.guard_profile_designer_entitlement()
returns trigger language plpgsql security definer set search_path = '' as $$
declare tier text;
begin
 if tg_op='UPDATE' and new.appearance is not distinct from old.appearance then return new; end if;
 select case when coalesce((e.plan).advanced_effects,false) then coalesce((e.plan).plan,'free') else 'free' end
 into tier from snoozer.effective_plan(new.owner_id) e;
 tier:=coalesce(tier,'free');
 if not snoozer.profile_designer_permitted(new.appearance,tier) then
  raise exception 'Profile designer settings exceed plan access' using errcode='P1010';
 end if;
 return new;
end;
$$;
revoke all on function snoozer.guard_profile_designer_entitlement() from public,anon,authenticated,service_role;

drop trigger if exists profiles_designer_entitlement_guard on snoozer.profiles;
create trigger profiles_designer_entitlement_guard before insert or update of appearance on snoozer.profiles
 for each row execute function snoozer.guard_profile_designer_entitlement();
drop trigger if exists published_profiles_designer_entitlement_guard on snoozer.published_profiles;
create trigger published_profiles_designer_entitlement_guard before insert or update of appearance on snoozer.published_profiles
 for each row execute function snoozer.guard_profile_designer_entitlement();

notify pgrst,'reload schema';
commit; then (p_value->'entranceAnimations'->>'delay')::integer else 9999 end)>0
      or coalesce(p_value->'entranceAnimations'->>'easing','ease-out')<>'ease-out')
    and p_tier='free' then false
  when (case when p_value->'entranceAnimations'->>'enabled' in ('true','false') then (p_value->'entranceAnimations'->>'enabled')::boolean else false end)
    and (case when (p_value->'entranceAnimations'->>'stagger') ~ '^[0-9]{1,4}$' then (p_value->'entranceAnimations'->>'stagger')::integer else 9999 end)>0
    and p_tier in ('free','plus') then false
  else true
 end
$$;
revoke all on function snoozer.profile_designer_permitted(jsonb,text) from public,anon,authenticated,service_role;

create table if not exists snoozer.profile_themes (
 id uuid primary key default gen_random_uuid(),
 owner_id uuid not null references auth.users(id) on delete cascade,
 name text not null check (char_length(btrim(name)) between 1 and 32 and name !~ '[[:cntrl:]]'),
 theme text not null check (theme in ('midnight','daybreak','lagoon')),
 appearance jsonb not null check (snoozer.valid_profile_appearance_v2(appearance)),
 created_at timestamptz not null default now(),
 updated_at timestamptz not null default now(),
 constraint profile_themes_no_private_media check (
  not (appearance ?| array['backgroundImage','backgroundVideo','customCursorImage'])
 )
);
create unique index if not exists profile_themes_owner_name_unique on snoozer.profile_themes(owner_id,lower(name));
create index if not exists profile_themes_owner_created on snoozer.profile_themes(owner_id,created_at desc);
alter table snoozer.profile_themes enable row level security;
revoke all on snoozer.profile_themes from public,anon,authenticated,service_role;

create or replace function public.list_my_profile_themes()
returns jsonb language sql stable security definer set search_path = '' as $$
 select coalesce(jsonb_agg(jsonb_build_object('id',t.id,'name',t.name,'theme',t.theme,'appearance',t.appearance)
   order by t.updated_at desc,t.created_at desc),'[]'::jsonb)
 from snoozer.profile_themes t where t.owner_id=snoozer.verified_user()
$$;
revoke all on function public.list_my_profile_themes() from public,anon,authenticated,service_role;
grant execute on function public.list_my_profile_themes() to authenticated;

create or replace function public.save_my_profile_theme(p_id uuid,p_name text,p_theme text,p_appearance jsonb)
returns uuid language plpgsql security definer set search_path = '' as $$
declare actor uuid:=snoozer.verified_user(); tier text; theme_limit integer; saved_id uuid;
begin
 if actor is null then raise exception 'Authentication required' using errcode='42501'; end if;
 perform pg_advisory_xact_lock(hashtext(actor::text));
 if char_length(btrim(coalesce(p_name,''))) not between 1 and 32 or p_name ~ '[[:cntrl:]]'
  or p_theme not in ('midnight','daybreak','lagoon') or not snoozer.valid_profile_appearance_v2(p_appearance)
  or p_appearance ?| array['backgroundImage','backgroundVideo','customCursorImage'] then
  raise exception 'Invalid profile theme' using errcode='22023';
 end if;
 select case when coalesce((e.plan).advanced_effects,false) then coalesce((e.plan).plan,'free') else 'free' end
 into tier from snoozer.effective_plan(actor) e;
 tier:=coalesce(tier,'free');
 if not snoozer.profile_designer_permitted(p_appearance,tier)
   or not snoozer.effects_permitted(p_appearance->'effects',tier) then
  raise exception 'Theme exceeds plan access' using errcode='P1010';
 end if;
 theme_limit:=case tier when 'plus' then 5 when 'pro' then 20 when 'studio' then 50 else 1 end;
 if p_id is null then
  if (select count(*) from snoozer.profile_themes where owner_id=actor)>=theme_limit then
   raise exception 'Saved theme limit reached' using errcode='P1007';
  end if;
  insert into snoozer.profile_themes(owner_id,name,theme,appearance)
   values(actor,btrim(p_name),p_theme,p_appearance) returning id into saved_id;
 else
  update snoozer.profile_themes set name=btrim(p_name),theme=p_theme,appearance=p_appearance,updated_at=now()
   where id=p_id and owner_id=actor returning id into saved_id;
  if saved_id is null then raise exception 'Theme not found' using errcode='P1002'; end if;
 end if;
 return saved_id;
end;
$$;
revoke all on function public.save_my_profile_theme(uuid,text,text,jsonb) from public,anon,authenticated,service_role;
grant execute on function public.save_my_profile_theme(uuid,text,text,jsonb) to authenticated;

create or replace function public.delete_my_profile_theme(p_id uuid)
returns boolean language plpgsql security definer set search_path = '' as $$
declare actor uuid:=snoozer.verified_user();
begin
 if actor is null then raise exception 'Authentication required' using errcode='42501'; end if;
 delete from snoozer.profile_themes where id=p_id and owner_id=actor;
 return found;
end;
$$;
revoke all on function public.delete_my_profile_theme(uuid) from public,anon,authenticated,service_role;
grant execute on function public.delete_my_profile_theme(uuid) to authenticated;

create or replace function snoozer.guard_profile_designer_entitlement()
returns trigger language plpgsql security definer set search_path = '' as $$
declare tier text;
begin
 if tg_op='UPDATE' and new.appearance is not distinct from old.appearance then return new; end if;
 select case when coalesce((e.plan).advanced_effects,false) then coalesce((e.plan).plan,'free') else 'free' end
 into tier from snoozer.effective_plan(new.owner_id) e;
 tier:=coalesce(tier,'free');
 if not snoozer.profile_designer_permitted(new.appearance,tier) then
  raise exception 'Profile designer settings exceed plan access' using errcode='P1010';
 end if;
 return new;
end;
$$;
revoke all on function snoozer.guard_profile_designer_entitlement() from public,anon,authenticated,service_role;

drop trigger if exists profiles_designer_entitlement_guard on snoozer.profiles;
create trigger profiles_designer_entitlement_guard before insert or update of appearance on snoozer.profiles
 for each row execute function snoozer.guard_profile_designer_entitlement();
drop trigger if exists published_profiles_designer_entitlement_guard on snoozer.published_profiles;
create trigger published_profiles_designer_entitlement_guard before insert or update of appearance on snoozer.published_profiles
 for each row execute function snoozer.guard_profile_designer_entitlement();

notify pgrst,'reload schema';
commit; then (d->>'borderWidth')::integer else 999 end)>2 and p_tier in ('free','plus'))
  ) then false
  when (case when p_value->'entranceAnimations'->>'enabled' in ('true','false') then (p_value->'entranceAnimations'->>'enabled')::boolean else false end) and exists (
    select 1 from jsonb_each_text(case when jsonb_typeof(p_value->'entranceAnimations'->'elements')='object'
      then p_value->'entranceAnimations'->'elements' else '{}'::jsonb end) a
    where (case a.value
      when 'none' then 0 when 'fade' then 0
      when 'rise' then 1 when 'slide-left' then 1 when 'slide-right' then 1 when 'zoom' then 1
      when 'blur' then 2 when 'flip' then 2 when 'bounce' then 2 when 'glitch' then 3 else 99 end) >
      (case p_tier when 'free' then 0 when 'plus' then 1 when 'pro' then 2 else 3 end)
  ) then false
  when (case when p_value->'entranceAnimations'->>'enabled' in ('true','false') then (p_value->'entranceAnimations'->>'enabled')::boolean else false end) and
    (((case when (p_value->'entranceAnimations'->>'duration') ~ '^[0-9]{1,4}$' then (p_value->'entranceAnimations'->>'duration')::integer else 9999 end)<>700)
      or (case when (p_value->'entranceAnimations'->>'delay') ~ '^[0-9]{1,4}$' then (p_value->'entranceAnimations'->>'delay')::integer else 9999 end)>0
      or coalesce(p_value->'entranceAnimations'->>'easing','ease-out')<>'ease-out')
    and p_tier='free' then false
  when (case when p_value->'entranceAnimations'->>'enabled' in ('true','false') then (p_value->'entranceAnimations'->>'enabled')::boolean else false end)
    and (case when (p_value->'entranceAnimations'->>'stagger') ~ '^[0-9]{1,4}$' then (p_value->'entranceAnimations'->>'stagger')::integer else 9999 end)>0
    and p_tier in ('free','plus') then false
  else true
 end
$$;
revoke all on function snoozer.profile_designer_permitted(jsonb,text) from public,anon,authenticated,service_role;

create table if not exists snoozer.profile_themes (
 id uuid primary key default gen_random_uuid(),
 owner_id uuid not null references auth.users(id) on delete cascade,
 name text not null check (char_length(btrim(name)) between 1 and 32 and name !~ '[[:cntrl:]]'),
 theme text not null check (theme in ('midnight','daybreak','lagoon')),
 appearance jsonb not null check (snoozer.valid_profile_appearance_v2(appearance)),
 created_at timestamptz not null default now(),
 updated_at timestamptz not null default now(),
 constraint profile_themes_no_private_media check (
  not (appearance ?| array['backgroundImage','backgroundVideo','customCursorImage'])
 )
);
create unique index if not exists profile_themes_owner_name_unique on snoozer.profile_themes(owner_id,lower(name));
create index if not exists profile_themes_owner_created on snoozer.profile_themes(owner_id,created_at desc);
alter table snoozer.profile_themes enable row level security;
revoke all on snoozer.profile_themes from public,anon,authenticated,service_role;

create or replace function public.list_my_profile_themes()
returns jsonb language sql stable security definer set search_path = '' as $$
 select coalesce(jsonb_agg(jsonb_build_object('id',t.id,'name',t.name,'theme',t.theme,'appearance',t.appearance)
   order by t.updated_at desc,t.created_at desc),'[]'::jsonb)
 from snoozer.profile_themes t where t.owner_id=snoozer.verified_user()
$$;
revoke all on function public.list_my_profile_themes() from public,anon,authenticated,service_role;
grant execute on function public.list_my_profile_themes() to authenticated;

create or replace function public.save_my_profile_theme(p_id uuid,p_name text,p_theme text,p_appearance jsonb)
returns uuid language plpgsql security definer set search_path = '' as $$
declare actor uuid:=snoozer.verified_user(); tier text; theme_limit integer; saved_id uuid;
begin
 if actor is null then raise exception 'Authentication required' using errcode='42501'; end if;
 perform pg_advisory_xact_lock(hashtext(actor::text));
 if char_length(btrim(coalesce(p_name,''))) not between 1 and 32 or p_name ~ '[[:cntrl:]]'
  or p_theme not in ('midnight','daybreak','lagoon') or not snoozer.valid_profile_appearance_v2(p_appearance)
  or p_appearance ?| array['backgroundImage','backgroundVideo','customCursorImage'] then
  raise exception 'Invalid profile theme' using errcode='22023';
 end if;
 select case when coalesce((e.plan).advanced_effects,false) then coalesce((e.plan).plan,'free') else 'free' end
 into tier from snoozer.effective_plan(actor) e;
 tier:=coalesce(tier,'free');
 if not snoozer.profile_designer_permitted(p_appearance,tier)
   or not snoozer.effects_permitted(p_appearance->'effects',tier) then
  raise exception 'Theme exceeds plan access' using errcode='P1010';
 end if;
 theme_limit:=case tier when 'plus' then 5 when 'pro' then 20 when 'studio' then 50 else 1 end;
 if p_id is null then
  if (select count(*) from snoozer.profile_themes where owner_id=actor)>=theme_limit then
   raise exception 'Saved theme limit reached' using errcode='P1007';
  end if;
  insert into snoozer.profile_themes(owner_id,name,theme,appearance)
   values(actor,btrim(p_name),p_theme,p_appearance) returning id into saved_id;
 else
  update snoozer.profile_themes set name=btrim(p_name),theme=p_theme,appearance=p_appearance,updated_at=now()
   where id=p_id and owner_id=actor returning id into saved_id;
  if saved_id is null then raise exception 'Theme not found' using errcode='P1002'; end if;
 end if;
 return saved_id;
end;
$$;
revoke all on function public.save_my_profile_theme(uuid,text,text,jsonb) from public,anon,authenticated,service_role;
grant execute on function public.save_my_profile_theme(uuid,text,text,jsonb) to authenticated;

create or replace function public.delete_my_profile_theme(p_id uuid)
returns boolean language plpgsql security definer set search_path = '' as $$
declare actor uuid:=snoozer.verified_user();
begin
 if actor is null then raise exception 'Authentication required' using errcode='42501'; end if;
 delete from snoozer.profile_themes where id=p_id and owner_id=actor;
 return found;
end;
$$;
revoke all on function public.delete_my_profile_theme(uuid) from public,anon,authenticated,service_role;
grant execute on function public.delete_my_profile_theme(uuid) to authenticated;

create or replace function snoozer.guard_profile_designer_entitlement()
returns trigger language plpgsql security definer set search_path = '' as $$
declare tier text;
begin
 if tg_op='UPDATE' and new.appearance is not distinct from old.appearance then return new; end if;
 select case when coalesce((e.plan).advanced_effects,false) then coalesce((e.plan).plan,'free') else 'free' end
 into tier from snoozer.effective_plan(new.owner_id) e;
 tier:=coalesce(tier,'free');
 if not snoozer.profile_designer_permitted(new.appearance,tier) then
  raise exception 'Profile designer settings exceed plan access' using errcode='P1010';
 end if;
 return new;
end;
$$;
revoke all on function snoozer.guard_profile_designer_entitlement() from public,anon,authenticated,service_role;

drop trigger if exists profiles_designer_entitlement_guard on snoozer.profiles;
create trigger profiles_designer_entitlement_guard before insert or update of appearance on snoozer.profiles
 for each row execute function snoozer.guard_profile_designer_entitlement();
drop trigger if exists published_profiles_designer_entitlement_guard on snoozer.published_profiles;
create trigger published_profiles_designer_entitlement_guard before insert or update of appearance on snoozer.published_profiles
 for each row execute function snoozer.guard_profile_designer_entitlement();

notify pgrst,'reload schema';
commit; then (p_value->'entranceAnimations'->>'duration')::integer else 9999 end)<>700)
      or (case when (p_value->'entranceAnimations'->>'delay') ~ '^[0-9]{1,4}$' then (p_value->'entranceAnimations'->>'delay')::integer else 9999 end)>0
      or coalesce(p_value->'entranceAnimations'->>'easing','ease-out')<>'ease-out')
    and p_tier='free' then false
  when (case when p_value->'entranceAnimations'->>'enabled' in ('true','false') then (p_value->'entranceAnimations'->>'enabled')::boolean else false end)
    and (case when (p_value->'entranceAnimations'->>'stagger') ~ '^[0-9]{1,4}$' then (p_value->'entranceAnimations'->>'stagger')::integer else 9999 end)>0
    and p_tier in ('free','plus') then false
  else true
 end
$$;
revoke all on function snoozer.profile_designer_permitted(jsonb,text) from public,anon,authenticated,service_role;

create table if not exists snoozer.profile_themes (
 id uuid primary key default gen_random_uuid(),
 owner_id uuid not null references auth.users(id) on delete cascade,
 name text not null check (char_length(btrim(name)) between 1 and 32 and name !~ '[[:cntrl:]]'),
 theme text not null check (theme in ('midnight','daybreak','lagoon')),
 appearance jsonb not null check (snoozer.valid_profile_appearance_v2(appearance)),
 created_at timestamptz not null default now(),
 updated_at timestamptz not null default now(),
 constraint profile_themes_no_private_media check (
  not (appearance ?| array['backgroundImage','backgroundVideo','customCursorImage'])
 )
);
create unique index if not exists profile_themes_owner_name_unique on snoozer.profile_themes(owner_id,lower(name));
create index if not exists profile_themes_owner_created on snoozer.profile_themes(owner_id,created_at desc);
alter table snoozer.profile_themes enable row level security;
revoke all on snoozer.profile_themes from public,anon,authenticated,service_role;

create or replace function public.list_my_profile_themes()
returns jsonb language sql stable security definer set search_path = '' as $$
 select coalesce(jsonb_agg(jsonb_build_object('id',t.id,'name',t.name,'theme',t.theme,'appearance',t.appearance)
   order by t.updated_at desc,t.created_at desc),'[]'::jsonb)
 from snoozer.profile_themes t where t.owner_id=snoozer.verified_user()
$$;
revoke all on function public.list_my_profile_themes() from public,anon,authenticated,service_role;
grant execute on function public.list_my_profile_themes() to authenticated;

create or replace function public.save_my_profile_theme(p_id uuid,p_name text,p_theme text,p_appearance jsonb)
returns uuid language plpgsql security definer set search_path = '' as $$
declare actor uuid:=snoozer.verified_user(); tier text; theme_limit integer; saved_id uuid;
begin
 if actor is null then raise exception 'Authentication required' using errcode='42501'; end if;
 perform pg_advisory_xact_lock(hashtext(actor::text));
 if char_length(btrim(coalesce(p_name,''))) not between 1 and 32 or p_name ~ '[[:cntrl:]]'
  or p_theme not in ('midnight','daybreak','lagoon') or not snoozer.valid_profile_appearance_v2(p_appearance)
  or p_appearance ?| array['backgroundImage','backgroundVideo','customCursorImage'] then
  raise exception 'Invalid profile theme' using errcode='22023';
 end if;
 select case when coalesce((e.plan).advanced_effects,false) then coalesce((e.plan).plan,'free') else 'free' end
 into tier from snoozer.effective_plan(actor) e;
 tier:=coalesce(tier,'free');
 if not snoozer.profile_designer_permitted(p_appearance,tier)
   or not snoozer.effects_permitted(p_appearance->'effects',tier) then
  raise exception 'Theme exceeds plan access' using errcode='P1010';
 end if;
 theme_limit:=case tier when 'plus' then 5 when 'pro' then 20 when 'studio' then 50 else 1 end;
 if p_id is null then
  if (select count(*) from snoozer.profile_themes where owner_id=actor)>=theme_limit then
   raise exception 'Saved theme limit reached' using errcode='P1007';
  end if;
  insert into snoozer.profile_themes(owner_id,name,theme,appearance)
   values(actor,btrim(p_name),p_theme,p_appearance) returning id into saved_id;
 else
  update snoozer.profile_themes set name=btrim(p_name),theme=p_theme,appearance=p_appearance,updated_at=now()
   where id=p_id and owner_id=actor returning id into saved_id;
  if saved_id is null then raise exception 'Theme not found' using errcode='P1002'; end if;
 end if;
 return saved_id;
end;
$$;
revoke all on function public.save_my_profile_theme(uuid,text,text,jsonb) from public,anon,authenticated,service_role;
grant execute on function public.save_my_profile_theme(uuid,text,text,jsonb) to authenticated;

create or replace function public.delete_my_profile_theme(p_id uuid)
returns boolean language plpgsql security definer set search_path = '' as $$
declare actor uuid:=snoozer.verified_user();
begin
 if actor is null then raise exception 'Authentication required' using errcode='42501'; end if;
 delete from snoozer.profile_themes where id=p_id and owner_id=actor;
 return found;
end;
$$;
revoke all on function public.delete_my_profile_theme(uuid) from public,anon,authenticated,service_role;
grant execute on function public.delete_my_profile_theme(uuid) to authenticated;

create or replace function snoozer.guard_profile_designer_entitlement()
returns trigger language plpgsql security definer set search_path = '' as $$
declare tier text;
begin
 if tg_op='UPDATE' and new.appearance is not distinct from old.appearance then return new; end if;
 select case when coalesce((e.plan).advanced_effects,false) then coalesce((e.plan).plan,'free') else 'free' end
 into tier from snoozer.effective_plan(new.owner_id) e;
 tier:=coalesce(tier,'free');
 if not snoozer.profile_designer_permitted(new.appearance,tier) then
  raise exception 'Profile designer settings exceed plan access' using errcode='P1010';
 end if;
 return new;
end;
$$;
revoke all on function snoozer.guard_profile_designer_entitlement() from public,anon,authenticated,service_role;

drop trigger if exists profiles_designer_entitlement_guard on snoozer.profiles;
create trigger profiles_designer_entitlement_guard before insert or update of appearance on snoozer.profiles
 for each row execute function snoozer.guard_profile_designer_entitlement();
drop trigger if exists published_profiles_designer_entitlement_guard on snoozer.published_profiles;
create trigger published_profiles_designer_entitlement_guard before insert or update of appearance on snoozer.published_profiles
 for each row execute function snoozer.guard_profile_designer_entitlement();

notify pgrst,'reload schema';
commit; then (d->>'borderWidth')::integer else 999 end)>2 and p_tier in ('free','plus'))
  ) then false
  when (case when p_value->'entranceAnimations'->>'enabled' in ('true','false') then (p_value->'entranceAnimations'->>'enabled')::boolean else false end) and exists (
    select 1 from jsonb_each_text(case when jsonb_typeof(p_value->'entranceAnimations'->'elements')='object'
      then p_value->'entranceAnimations'->'elements' else '{}'::jsonb end) a
    where (case a.value
      when 'none' then 0 when 'fade' then 0
      when 'rise' then 1 when 'slide-left' then 1 when 'slide-right' then 1 when 'zoom' then 1
      when 'blur' then 2 when 'flip' then 2 when 'bounce' then 2 when 'glitch' then 3 else 99 end) >
      (case p_tier when 'free' then 0 when 'plus' then 1 when 'pro' then 2 else 3 end)
  ) then false
  when (case when p_value->'entranceAnimations'->>'enabled' in ('true','false') then (p_value->'entranceAnimations'->>'enabled')::boolean else false end) and
    (((case when (p_value->'entranceAnimations'->>'duration') ~ '^[0-9]{1,4}$' then (p_value->'entranceAnimations'->>'duration')::integer else 9999 end)<>700)
      or (case when (p_value->'entranceAnimations'->>'delay') ~ '^[0-9]{1,4}$' then (p_value->'entranceAnimations'->>'delay')::integer else 9999 end)>0
      or coalesce(p_value->'entranceAnimations'->>'easing','ease-out')<>'ease-out')
    and p_tier='free' then false
  when (case when p_value->'entranceAnimations'->>'enabled' in ('true','false') then (p_value->'entranceAnimations'->>'enabled')::boolean else false end)
    and (case when (p_value->'entranceAnimations'->>'stagger') ~ '^[0-9]{1,4}$' then (p_value->'entranceAnimations'->>'stagger')::integer else 9999 end)>0
    and p_tier in ('free','plus') then false
  else true
 end
$$;
revoke all on function snoozer.profile_designer_permitted(jsonb,text) from public,anon,authenticated,service_role;

create table if not exists snoozer.profile_themes (
 id uuid primary key default gen_random_uuid(),
 owner_id uuid not null references auth.users(id) on delete cascade,
 name text not null check (char_length(btrim(name)) between 1 and 32 and name !~ '[[:cntrl:]]'),
 theme text not null check (theme in ('midnight','daybreak','lagoon')),
 appearance jsonb not null check (snoozer.valid_profile_appearance_v2(appearance)),
 created_at timestamptz not null default now(),
 updated_at timestamptz not null default now(),
 constraint profile_themes_no_private_media check (
  not (appearance ?| array['backgroundImage','backgroundVideo','customCursorImage'])
 )
);
create unique index if not exists profile_themes_owner_name_unique on snoozer.profile_themes(owner_id,lower(name));
create index if not exists profile_themes_owner_created on snoozer.profile_themes(owner_id,created_at desc);
alter table snoozer.profile_themes enable row level security;
revoke all on snoozer.profile_themes from public,anon,authenticated,service_role;

create or replace function public.list_my_profile_themes()
returns jsonb language sql stable security definer set search_path = '' as $$
 select coalesce(jsonb_agg(jsonb_build_object('id',t.id,'name',t.name,'theme',t.theme,'appearance',t.appearance)
   order by t.updated_at desc,t.created_at desc),'[]'::jsonb)
 from snoozer.profile_themes t where t.owner_id=snoozer.verified_user()
$$;
revoke all on function public.list_my_profile_themes() from public,anon,authenticated,service_role;
grant execute on function public.list_my_profile_themes() to authenticated;

create or replace function public.save_my_profile_theme(p_id uuid,p_name text,p_theme text,p_appearance jsonb)
returns uuid language plpgsql security definer set search_path = '' as $$
declare actor uuid:=snoozer.verified_user(); tier text; theme_limit integer; saved_id uuid;
begin
 if actor is null then raise exception 'Authentication required' using errcode='42501'; end if;
 perform pg_advisory_xact_lock(hashtext(actor::text));
 if char_length(btrim(coalesce(p_name,''))) not between 1 and 32 or p_name ~ '[[:cntrl:]]'
  or p_theme not in ('midnight','daybreak','lagoon') or not snoozer.valid_profile_appearance_v2(p_appearance)
  or p_appearance ?| array['backgroundImage','backgroundVideo','customCursorImage'] then
  raise exception 'Invalid profile theme' using errcode='22023';
 end if;
 select case when coalesce((e.plan).advanced_effects,false) then coalesce((e.plan).plan,'free') else 'free' end
 into tier from snoozer.effective_plan(actor) e;
 tier:=coalesce(tier,'free');
 if not snoozer.profile_designer_permitted(p_appearance,tier)
   or not snoozer.effects_permitted(p_appearance->'effects',tier) then
  raise exception 'Theme exceeds plan access' using errcode='P1010';
 end if;
 theme_limit:=case tier when 'plus' then 5 when 'pro' then 20 when 'studio' then 50 else 1 end;
 if p_id is null then
  if (select count(*) from snoozer.profile_themes where owner_id=actor)>=theme_limit then
   raise exception 'Saved theme limit reached' using errcode='P1007';
  end if;
  insert into snoozer.profile_themes(owner_id,name,theme,appearance)
   values(actor,btrim(p_name),p_theme,p_appearance) returning id into saved_id;
 else
  update snoozer.profile_themes set name=btrim(p_name),theme=p_theme,appearance=p_appearance,updated_at=now()
   where id=p_id and owner_id=actor returning id into saved_id;
  if saved_id is null then raise exception 'Theme not found' using errcode='P1002'; end if;
 end if;
 return saved_id;
end;
$$;
revoke all on function public.save_my_profile_theme(uuid,text,text,jsonb) from public,anon,authenticated,service_role;
grant execute on function public.save_my_profile_theme(uuid,text,text,jsonb) to authenticated;

create or replace function public.delete_my_profile_theme(p_id uuid)
returns boolean language plpgsql security definer set search_path = '' as $$
declare actor uuid:=snoozer.verified_user();
begin
 if actor is null then raise exception 'Authentication required' using errcode='42501'; end if;
 delete from snoozer.profile_themes where id=p_id and owner_id=actor;
 return found;
end;
$$;
revoke all on function public.delete_my_profile_theme(uuid) from public,anon,authenticated,service_role;
grant execute on function public.delete_my_profile_theme(uuid) to authenticated;

create or replace function snoozer.guard_profile_designer_entitlement()
returns trigger language plpgsql security definer set search_path = '' as $$
declare tier text;
begin
 if tg_op='UPDATE' and new.appearance is not distinct from old.appearance then return new; end if;
 select case when coalesce((e.plan).advanced_effects,false) then coalesce((e.plan).plan,'free') else 'free' end
 into tier from snoozer.effective_plan(new.owner_id) e;
 tier:=coalesce(tier,'free');
 if not snoozer.profile_designer_permitted(new.appearance,tier) then
  raise exception 'Profile designer settings exceed plan access' using errcode='P1010';
 end if;
 return new;
end;
$$;
revoke all on function snoozer.guard_profile_designer_entitlement() from public,anon,authenticated,service_role;

drop trigger if exists profiles_designer_entitlement_guard on snoozer.profiles;
create trigger profiles_designer_entitlement_guard before insert or update of appearance on snoozer.profiles
 for each row execute function snoozer.guard_profile_designer_entitlement();
drop trigger if exists published_profiles_designer_entitlement_guard on snoozer.published_profiles;
create trigger published_profiles_designer_entitlement_guard before insert or update of appearance on snoozer.published_profiles
 for each row execute function snoozer.guard_profile_designer_entitlement();

notify pgrst,'reload schema';
commit;