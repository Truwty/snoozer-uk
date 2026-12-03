begin;

-- Profile cosmetics are an equipment layer over the existing account-level
-- cosmetic achievement awards. The achievement award remains the ownership
-- source of truth; this table only records which owned cosmetic is equipped.
create table snoozer.profile_cosmetic_catalog (
  slug text primary key references snoozer.achievement_catalog(slug) on delete restrict,
  slot text not null check (slot in ('avatar','border','name','background','links','glow')),
  variant text not null check (variant in (
    'rich-gold','vampire-crimson','ghost-mist','fairy-sparkle','mysterious-veil','lucky-emerald'
  )),
  enabled boolean not null default true,
  created_at timestamptz not null default now(),
  constraint profile_cosmetic_catalog_slug_slot_unique unique (slug,slot)
);

insert into snoozer.profile_cosmetic_catalog(slug,slot,variant) values
  ('rich','border','rich-gold'),
  ('vampire','avatar','vampire-crimson'),
  ('ghost','background','ghost-mist'),
  ('fairy','name','fairy-sparkle'),
  ('mysterious','links','mysterious-veil'),
  ('lucky-number','glow','lucky-emerald')
on conflict (slug) do update set slot=excluded.slot,variant=excluded.variant,enabled=true;

create table snoozer.profile_cosmetic_equipment (
  owner_id uuid not null references auth.users(id) on delete cascade,
  profile_id uuid not null,
  cosmetic_slug text not null,
  slot text not null,
  equipped_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  primary key (profile_id,cosmetic_slug),
  constraint profile_cosmetic_equipment_one_per_slot unique (profile_id,slot),
  constraint profile_cosmetic_equipment_profile_owner_fk
    foreign key (owner_id,profile_id)
    references snoozer.profiles(owner_id,id) on delete cascade,
  constraint profile_cosmetic_equipment_catalog_fk
    foreign key (cosmetic_slug,slot)
    references snoozer.profile_cosmetic_catalog(slug,slot) on delete restrict
);

create index profile_cosmetic_equipment_owner_profile
  on snoozer.profile_cosmetic_equipment(owner_id,profile_id);

alter table snoozer.profile_cosmetic_catalog enable row level security;
alter table snoozer.profile_cosmetic_equipment enable row level security;
revoke all on snoozer.profile_cosmetic_catalog,snoozer.profile_cosmetic_equipment
  from public,anon,authenticated,service_role;

create function public.get_my_profile_cosmetic_inventory(p_profile uuid)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $function$
declare
  actor uuid := snoozer.verified_user();
  inventory jsonb;
begin
  if not exists (
    select 1 from snoozer.profiles p where p.id=p_profile and p.owner_id=actor
  ) then
    raise exception 'Profile not found' using errcode='42501';
  end if;

  select coalesce(jsonb_agg(jsonb_build_object(
    'slug',c.slug,
    'name',a.name,
    'description',a.description,
    'iconKey',a.icon_key,
    'rarity',a.rarity,
    'slot',c.slot,
    'variant',c.variant,
    'owned',ownership.awarded_at is not null,
    'ownedAt',ownership.awarded_at,
    'equipped',equipment.cosmetic_slug is not null
  ) order by a.sort_order,a.name),'[]'::jsonb)
  into inventory
  from snoozer.profile_cosmetic_catalog c
  join snoozer.achievement_catalog a on a.slug=c.slug
  left join lateral (
    select aw.awarded_at
    from snoozer.achievement_awards aw
    where aw.owner_id=actor and aw.profile_id is null
      and aw.achievement_slug=c.slug and aw.revoked_at is null
    order by aw.awarded_at desc
    limit 1
  ) ownership on true
  left join snoozer.profile_cosmetic_equipment equipment
    on equipment.owner_id=actor and equipment.profile_id=p_profile
    and equipment.cosmetic_slug=c.slug and ownership.awarded_at is not null
  where c.enabled and a.enabled and a.is_shop_item and a.award_mode='cosmetic';

  return inventory;
end
$function$;

create function public.set_profile_cosmetic_equipped(
  p_profile uuid,
  p_slug text,
  p_equipped boolean
)
returns boolean
language plpgsql
security definer
set search_path = ''
as $function$
declare
  actor uuid := snoozer.verified_user();
  cosmetic snoozer.profile_cosmetic_catalog;
begin
  if p_profile is null or p_slug is null or p_equipped is null then
    raise exception 'A profile, cosmetic and equipment state are required' using errcode='22023';
  end if;

  perform 1 from snoozer.profiles p
    where p.id=p_profile and p.owner_id=actor
    for update;
  if not found then raise exception 'Profile not found' using errcode='42501'; end if;

  if p_equipped then
    select c.* into cosmetic
    from snoozer.profile_cosmetic_catalog c
    join snoozer.achievement_catalog a on a.slug=c.slug
    where c.slug=p_slug and c.enabled and a.enabled
      and a.is_shop_item and a.award_mode='cosmetic';
    if not found then raise exception 'Cosmetic is unavailable' using errcode='22023'; end if;

    if not exists (
      select 1 from snoozer.achievement_awards aw
      where aw.owner_id=actor and aw.profile_id is null
        and aw.achievement_slug=p_slug and aw.revoked_at is null
    ) then
      raise exception 'This cosmetic is not owned by your account' using errcode='42501';
    end if;

    insert into snoozer.profile_cosmetic_equipment(owner_id,profile_id,cosmetic_slug,slot)
      values(actor,p_profile,cosmetic.slug,cosmetic.slot)
    on conflict (profile_id,slot) do update
      set owner_id=excluded.owner_id,
          cosmetic_slug=excluded.cosmetic_slug,
          updated_at=now();
    return true;
  end if;

  delete from snoozer.profile_cosmetic_equipment
    where owner_id=actor and profile_id=p_profile and cosmetic_slug=p_slug;
  return true;
end
$function$;

create function public.get_published_profile_cosmetics(p_username text)
returns jsonb
language sql
stable
security definer
set search_path = ''
as $function$
  select coalesce(jsonb_agg(jsonb_build_object(
    'slug',c.slug,'slot',c.slot,'variant',c.variant
  ) order by c.slot,c.slug),'[]'::jsonb)
  from snoozer.profiles p
  join snoozer.published_profiles published
    on published.profile_id=p.id and published.revision=p.published_revision
  join snoozer.profile_cosmetic_equipment equipped
    on equipped.owner_id=p.owner_id and equipped.profile_id=p.id
  join snoozer.profile_cosmetic_catalog c
    on c.slug=equipped.cosmetic_slug and c.slot=equipped.slot and c.enabled
  join snoozer.achievement_catalog a
    on a.slug=c.slug and a.enabled and a.is_shop_item and a.award_mode='cosmetic'
  where p.username=public.resolve_public_address(p_username)
    and p.published_revision is not null
    and not snoozer.public_profile_blocked(p.id,p.owner_id)
    and exists (
      select 1 from snoozer.achievement_awards aw
      where aw.owner_id=p.owner_id and aw.profile_id is null
        and aw.achievement_slug=c.slug and aw.revoked_at is null
    )
$function$;

revoke all on function public.get_my_profile_cosmetic_inventory(uuid)
  from public,anon,authenticated,service_role;
revoke all on function public.set_profile_cosmetic_equipped(uuid,text,boolean)
  from public,anon,authenticated,service_role;
revoke all on function public.get_published_profile_cosmetics(text)
  from public,anon,authenticated,service_role;
grant execute on function public.get_my_profile_cosmetic_inventory(uuid) to authenticated;
grant execute on function public.set_profile_cosmetic_equipped(uuid,text,boolean) to authenticated;
grant execute on function public.get_published_profile_cosmetics(text) to anon,authenticated;

commit;
