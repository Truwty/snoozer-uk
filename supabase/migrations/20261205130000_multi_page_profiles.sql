begin;

-- Multi-page Profiles 2.0. Page counts are a separate per-profile quota:
-- the root profile is included in each allowance, and existing profile
-- allowances, plan prices, Stripe products and subscription states are unchanged.
alter table snoozer.plan_versions
  add column pages_per_profile integer not null default 1
  check (pages_per_profile between 1 and 50);

-- This is a new entitlement dimension only. Existing plan version numbers,
-- profile/link/media quotas, active grant references, subscriptions and prices
-- are intentionally not rewritten.
update snoozer.plan_versions
set pages_per_profile = case plan
  when 'free' then 3
  when 'plus' then 10
  when 'pro' then 25
  else 50
end;

-- This validator deliberately reuses the existing strict allow-list validators
-- for profile blocks, widgets, appearance and page layout. Text is always
-- rendered as text by React; no HTML, CSS or JavaScript is accepted as a block.
create or replace function snoozer.profile_page_content_valid(p_value jsonb)
returns boolean
language plpgsql immutable
set search_path = ''
as $function$
declare
  item jsonb;
  target text;
begin
  if jsonb_typeof(p_value) is distinct from 'object'
    or p_value - array['sections','links','widgets','blocks','pageLayout'] <> '{}'::jsonb
    or jsonb_typeof(p_value->'sections') is distinct from 'array'
    or jsonb_array_length(p_value->'sections') > 6
    or jsonb_typeof(p_value->'links') is distinct from 'array'
    or jsonb_array_length(p_value->'links') > 2000
    or jsonb_typeof(p_value->'blocks') is distinct from 'array'
    or not snoozer.valid_profile_blocks(p_value->'blocks')
    or jsonb_typeof(p_value->'pageLayout') is distinct from 'object'
    or not snoozer.valid_profile_page_layout(p_value->'pageLayout')
  then
    return false;
  end if;

  if p_value ? 'widgets' and not snoozer.valid_profile_widgets(p_value->'widgets') then
    return false;
  end if;

  for item in select value from jsonb_array_elements(p_value->'sections') loop
    if jsonb_typeof(item) is distinct from 'object'
      or item - array['kind','target','hidden','locked','heading','body'] <> '{}'::jsonb
      or jsonb_typeof(item->'heading') is distinct from 'string'
      or char_length(btrim(item->>'heading')) not between 1 and 80
      or jsonb_typeof(item->'body') is distinct from 'string'
      or char_length(btrim(item->>'body')) not between 1 and 800
      or (item ? 'hidden' and jsonb_typeof(item->'hidden') is distinct from 'boolean')
      or (item ? 'locked' and jsonb_typeof(item->'locked') is distinct from 'boolean')
      or (item ? 'kind' and item->>'kind' not in ('text','callout','quote','countdown','project'))
    then
      return false;
    end if;
    if item ? 'target' then
      target := item->>'target';
      if item->>'kind' = 'project' and (target is null or not snoozer.valid_project_url(target)) then
        return false;
      elsif item->>'kind' = 'countdown' and (target is null or target !~ '^\\d{4}-\\d{2}-\\d{2}T') then
        return false;
      elsif coalesce(item->>'kind','text') not in ('project','countdown') then
        return false;
      end if;
    end if;
  end loop;

  for item in select value from jsonb_array_elements(p_value->'links') loop
    if jsonb_typeof(item) is distinct from 'object'
      or item - array['label','url','hidden','mode','iconImage','audioCoverImage'] <> '{}'::jsonb
      or jsonb_typeof(item->'label') is distinct from 'string'
      or char_length(btrim(item->>'label')) not between 1 and 80
      or jsonb_typeof(item->'url') is distinct from 'string'
      or char_length(item->>'url') > 2048
      or not (
        snoozer.valid_project_url(item->>'url')
        or (item->>'url') ~* '^/media/audio/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}[.](mp3|m4a|ogg|wav|aac|flac)
      or (item ? 'hidden' and jsonb_typeof(item->'hidden') is distinct from 'boolean')
      or (item ? 'mode' and item->>'mode' not in ('icon','text'))
    then
      return false;
    end if;
  end loop;
  return true;
exception when others then
  return false;
end
$function$;
revoke execute on function snoozer.profile_page_content_valid(jsonb) from public, anon, authenticated, service_role;

create table snoozer.profile_pages (
  id uuid primary key default gen_random_uuid(),
  profile_id uuid not null references snoozer.profiles(id) on delete cascade,
  owner_id uuid not null references auth.users(id) on delete cascade,
  slug text not null check (slug ~ '^[a-z0-9]+(-[a-z0-9]+)*$' and char_length(slug) between 1 and 48),
  title text not null check (char_length(btrim(title)) between 1 and 70),
  nav_label text not null check (char_length(btrim(nav_label)) between 1 and 32),
  sort_order integer not null default 1 check (sort_order between 1 and 49),
  show_in_nav boolean not null default true,
  indexable boolean not null default false,
  seo_title text not null default '' check (char_length(seo_title) <= 70),
  seo_description text not null default '' check (char_length(seo_description) <= 160),
  content jsonb not null default '{"sections":[],"links":[],"blocks":[],"pageLayout":{"version":1,"items":[]}}'::jsonb,
  revision integer not null default 0 check (revision >= 0),
  published_revision integer,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  published_at timestamptz,
  unique (profile_id, slug),
  check (published_revision is null or published_revision <= revision),
  check (snoozer.profile_page_content_valid(content))
);

create index profile_pages_profile_order_idx
  on snoozer.profile_pages(profile_id, sort_order, created_at);
create index profile_pages_owner_profile_idx
  on snoozer.profile_pages(owner_id, profile_id);

create table snoozer.published_profile_pages (
  page_id uuid not null references snoozer.profile_pages(id) on delete cascade,
  profile_id uuid not null references snoozer.profiles(id) on delete cascade,
  revision integer not null check (revision >= 0),
  slug text not null,
  title text not null,
  nav_label text not null,
  sort_order integer not null,
  show_in_nav boolean not null,
  indexable boolean not null,
  seo_title text not null,
  seo_description text not null,
  content jsonb not null,
  published_at timestamptz not null default now(),
  primary key (page_id, revision),
  unique (profile_id, slug, revision),
  check (slug ~ '^[a-z0-9]+(-[a-z0-9]+)*$' and char_length(slug) between 1 and 48),
  check (snoozer.profile_page_content_valid(content))
);

create index published_profile_pages_profile_nav_idx
  on snoozer.published_profile_pages(profile_id, sort_order)
  where show_in_nav;

alter table snoozer.profile_pages enable row level security;
alter table snoozer.published_profile_pages enable row level security;
revoke all on snoozer.profile_pages, snoozer.published_profile_pages from public, anon, authenticated, service_role;



-- Current plan payload now includes the new per-profile page allowance.
create or replace function public.get_my_plan()
returns jsonb
language sql stable security definer
set search_path = ''
as $function$
  with actor as materialized (
    select snoozer.verified_user() as id
  )
  select jsonb_build_object(
    'plan', p.plan,
    'version', p.version,
    'quotas', jsonb_build_object(
      'profiles', p.profiles,
      'links', p.links,
      'mediaBytes', p.media_bytes,
      'domains', p.domains,
      'aliases', p.aliases,
      'analyticsDays', p.analytics_days,
      'teamSeats', p.team_seats,
      'pages', p.pages_per_profile
    ),
    'capabilities', jsonb_build_object(
      'premiumLayouts', p.premium_layouts,
      'advancedEffects', p.advanced_effects,
      'scheduledPublishing', p.scheduled_publishing,
      'abTesting', p.ab_testing,
      'removeBranding', p.remove_branding,
      'advancedSeo', p.advanced_seo,
      'prioritySupport', p.priority_support,
      'apiAccess', p.api_access
    ),
    'expiresAt', e.expires_at,
    'usage', jsonb_build_object(
      'publishedProfiles', (
        select count(*) from snoozer.profiles
        where owner_id = actor.id and published_revision is not null
      ),
      'draftLinks', (
        (select count(*) from snoozer.links where owner_id = actor.id)
        + coalesce((
          select sum(jsonb_array_length(page_row.content->'links'))
          from snoozer.profile_pages page_row
          where page_row.owner_id = actor.id
        ), 0)
      ),
      'mediaBytes', coalesce((
        select sum(snoozer.retained_media_bytes(media_scope))
        from snoozer.profiles where owner_id = actor.id
      ), 0)
    )
  )
  from actor
  cross join lateral snoozer.effective_plan(actor.id) e
  cross join lateral (select (e.plan).*) p
$function$;
revoke all on function public.get_my_plan() from public, anon, authenticated, service_role;
grant execute on function public.get_my_plan() to authenticated;

create or replace function public.list_my_profile_pages(p_profile uuid)
returns jsonb
language plpgsql stable security definer
set search_path = ''
as $function$
declare
  actor uuid := snoozer.verified_user();
  result jsonb;
begin
  if not exists (
    select 1 from snoozer.profiles p where p.id = p_profile and p.owner_id = actor
  ) then
    raise exception 'Profile not found' using errcode = '42501';
  end if;
  select coalesce(jsonb_agg(jsonb_build_object(
    'id', id, 'slug', slug, 'title', title, 'nav_label', nav_label,
    'sort_order', sort_order, 'show_in_nav', show_in_nav, 'indexable', indexable,
    'seo_title', seo_title, 'seo_description', seo_description,
    'revision', revision, 'published_revision', published_revision,
    'published_at', published_at
  ) order by sort_order, created_at), '[]'::jsonb)
  into result
  from snoozer.profile_pages where profile_id = p_profile and owner_id = actor;
  return result;
end
$function$;

create or replace function public.create_profile_page(p_profile uuid, p_slug text, p_title text)
returns uuid
language plpgsql security definer
set search_path = ''
as $function$
declare
  actor uuid := snoozer.verified_user();
  profile_row snoozer.profiles%rowtype;
  page_limit integer;
  current_count integer;
  new_id uuid;
  safe_slug text := lower(btrim(coalesce(p_slug,'')));
  safe_title text := btrim(coalesce(p_title,''));
begin
  select * into profile_row
  from snoozer.profiles
  where id = p_profile and owner_id = actor
  for update;
  if not found then raise exception 'Profile not found' using errcode='42501'; end if;

  if safe_slug !~ '^[a-z0-9]+(-[a-z0-9]+)*$'
    or char_length(safe_slug) not between 1 and 48
    or safe_slug = any(array[
      'api','studio','owner','sign-in','sign-up','help','forgot-password','reset-password',
      'media','auth','account','status','terms','privacy','legal','report','gift',
      'leaderboard','discover','templates','pricing','maintenance','profile-not-found',
      'events','collections','paste','store','appeal','account-restricted'
    ]::text[])
    or safe_title = '' or char_length(safe_title) > 70
  then
    raise exception 'Invalid page details' using errcode='22023';
  end if;

  select (plan_row.plan).pages_per_profile into page_limit
  from snoozer.effective_plan(actor) plan_row;
  select count(*) + 1 into current_count
  from snoozer.profile_pages where profile_id = p_profile;
  if current_count >= coalesce(page_limit,1) then
    raise exception 'Page allowance reached' using errcode='P1012';
  end if;

  insert into snoozer.profile_pages(
    profile_id, owner_id, slug, title, nav_label, sort_order, content
  ) values (
    p_profile, actor, safe_slug, safe_title, left(safe_title,32),
    coalesce((select max(sort_order) + 1 from snoozer.profile_pages where profile_id=p_profile),1),
    jsonb_build_object(
      'sections','[]'::jsonb,
      'links','[]'::jsonb,
      'blocks','[]'::jsonb,
      'pageLayout',jsonb_build_object('version',1,'items','[]'::jsonb)
    )
  )
  returning id into new_id;
  return new_id;
exception when unique_violation then
  raise exception 'That page address is already in use.' using errcode='23505';
end
$function$;

create or replace function public.update_profile_page(
  p_profile uuid, p_page uuid, p_expected integer, p_slug text, p_title text,
  p_nav_label text, p_sort_order integer, p_show_in_nav boolean, p_indexable boolean,
  p_seo_title text, p_seo_description text
)
returns integer
language plpgsql security definer
set search_path = ''
as $function$
declare
  actor uuid := snoozer.verified_user();
  safe_slug text := lower(btrim(coalesce(p_slug,'')));
  safe_title text := btrim(coalesce(p_title,''));
  safe_nav text := btrim(coalesce(p_nav_label,''));
  saved_revision integer;
begin
  if safe_slug !~ '^[a-z0-9]+(-[a-z0-9]+)*$'
    or char_length(safe_slug) not between 1 and 48
    or safe_slug = any(array[
      'api','studio','owner','sign-in','sign-up','help','forgot-password','reset-password',
      'media','auth','account','status','terms','privacy','legal','report','gift',
      'leaderboard','discover','templates','pricing','maintenance','profile-not-found',
      'events','collections','paste','store','appeal','account-restricted'
    ]::text[])
    or safe_title = '' or char_length(safe_title) > 70
    or safe_nav = '' or char_length(safe_nav) > 32
    or p_sort_order not between 1 and 49
    or char_length(coalesce(p_seo_title,'')) > 70
    or char_length(coalesce(p_seo_description,'')) > 160
  then
    raise exception 'Invalid page details' using errcode='22023';
  end if;

  update snoozer.profile_pages
  set slug=safe_slug, title=safe_title, nav_label=safe_nav, sort_order=p_sort_order,
      show_in_nav=p_show_in_nav, indexable=p_indexable,
      seo_title=coalesce(p_seo_title,''), seo_description=coalesce(p_seo_description,''),
      revision=revision+1, updated_at=now()
  where id=p_page and profile_id=p_profile and owner_id=actor and revision=p_expected
  returning revision into saved_revision;
  if not found then
    if exists(select 1 from snoozer.profile_pages where id=p_page and profile_id=p_profile and owner_id=actor) then
      raise exception 'Page revision conflict' using errcode='40001';
    end if;
    raise exception 'Page not found' using errcode='42501';
  end if;
  return saved_revision;
exception when unique_violation then
  raise exception 'That page address is already in use.' using errcode='23505';
end
$function$;

create or replace function public.delete_profile_page(p_profile uuid, p_page uuid, p_expected integer)
returns void
language plpgsql security definer
set search_path = ''
as $function$
declare actor uuid := snoozer.verified_user();
begin
  delete from snoozer.profile_pages
  where id=p_page and profile_id=p_profile and owner_id=actor and revision=p_expected;
  if not found then
    if exists(select 1 from snoozer.profile_pages where id=p_page and profile_id=p_profile and owner_id=actor) then
      raise exception 'Page revision conflict' using errcode='40001';
    end if;
    raise exception 'Page not found' using errcode='42501';
  end if;
end
$function$;



create or replace function public.get_my_profile_page(p_profile uuid, p_page uuid)
returns jsonb
language plpgsql stable security definer
set search_path = ''
as $function$
declare
  actor uuid := snoozer.verified_user();
  result jsonb;
begin
  select jsonb_build_object(
    'id', id, 'slug', slug, 'title', title, 'nav_label', nav_label,
    'sort_order', sort_order, 'show_in_nav', show_in_nav, 'indexable', indexable,
    'seo_title', seo_title, 'seo_description', seo_description,
    'revision', revision, 'published_revision', published_revision,
    'published_at', published_at, 'content', content
  )
  into result
  from snoozer.profile_pages
  where id=p_page and profile_id=p_profile and owner_id=actor;
  if result is null then raise exception 'Page not found' using errcode='42501'; end if;
  return result;
end
$function$;

create or replace function public.save_profile_page_content(
  p_profile uuid, p_page uuid, p_expected integer, p_content jsonb
)
returns integer
language plpgsql security definer
set search_path = ''
as $function$
declare
  actor uuid := snoozer.verified_user();
  saved integer;
  page_row snoozer.profile_pages;
  profile_row snoozer.profiles;
  current_link_count integer;
  prior_page_links integer;
  next_link_count integer;
  allowed_links integer;
begin
  -- Serialize page edits against homepage edits for this profile, then apply
  -- the existing profile-wide Links allowance across homepage + all subpages.
  select * into profile_row
  from snoozer.profiles
  where id=p_profile and owner_id=actor
  for update;
  if not found then raise exception 'Profile not found' using errcode='42501'; end if;

  select * into page_row
  from snoozer.profile_pages
  where id=p_page and profile_id=p_profile and owner_id=actor;
  if not found then raise exception 'Page not found' using errcode='42501'; end if;
  if page_row.revision <> p_expected then
    raise exception 'Page revision conflict' using errcode='40001';
  end if;

  select (effective.plan).links into allowed_links
  from snoozer.effective_plan(actor) effective;

  select
    (select count(*)::integer from snoozer.links where profile_id=p_profile)
    + coalesce((
      select sum(jsonb_array_length(existing_page.content->'links'))::integer
      from snoozer.profile_pages existing_page
      where existing_page.profile_id=p_profile
    ), 0)
  into current_link_count;

  prior_page_links := jsonb_array_length(page_row.content->'links');
  next_link_count := greatest(0,current_link_count-prior_page_links)
    + jsonb_array_length(p_content->'links');

  if next_link_count > coalesce(allowed_links,20)
    and next_link_count > current_link_count then
    raise exception 'Profile Links allowance reached' using errcode='P1004';
  end if;

  if not snoozer.profile_page_content_valid(p_content) then
    raise exception 'Invalid page content' using errcode='22023';
  end if;

  -- Page-specific custom icons and audio covers may reference only media
  -- already owned by this profile. This is enforced in SQL, not just Studio.
  if exists (
    select 1
    from jsonb_array_elements(p_content->'links') item
    where
      (item->>'iconImage' is not null and (
        item->>'iconImage' !~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$'
        or not exists (
          select 1 from snoozer.gallery_items g
          where g.profile_id=p_profile and g.id::text=item->>'iconImage' and g.blocked_at is null
        )
      ))
      or (item->>'audioCoverImage' is not null and (
        item->>'audioCoverImage' !~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$'
        or coalesce(item->>'url','') !~* '[.](mp3|m4a|ogg|wav|aac|flac)([?#].*)?$'
        or not exists (
          select 1 from snoozer.gallery_items g
          where g.profile_id=p_profile and g.id::text=item->>'audioCoverImage' and g.blocked_at is null
        )
      ))
  ) then
    raise exception 'Invalid page link artwork' using errcode='22023';
  end if;

  update snoozer.profile_pages
  set content=p_content, revision=revision+1, updated_at=now()
  where id=p_page and profile_id=p_profile and owner_id=actor and revision=p_expected
  returning revision into saved;
  if not found then
    if exists(select 1 from snoozer.profile_pages where id=p_page and profile_id=p_profile and owner_id=actor) then
      raise exception 'Page revision conflict' using errcode='40001';
    end if;
    raise exception 'Page not found' using errcode='42501';
  end if;
  return saved;
end
$function$;

create or replace function public.publish_profile_pages(p_profile uuid)
returns integer
language plpgsql security definer
set search_path = ''
as $function$
declare
  actor uuid := snoozer.verified_user();
  published_count integer;
begin
  perform 1 from snoozer.profiles
  where id=p_profile and owner_id=actor
  for update;
  if not found then raise exception 'Profile not found' using errcode='42501'; end if;

  insert into snoozer.published_profile_pages(
    page_id, profile_id, revision, slug, title, nav_label, sort_order,
    show_in_nav, indexable, seo_title, seo_description, content, published_at
  )
  select id, profile_id, revision, slug, title, nav_label, sort_order,
    show_in_nav, indexable, seo_title, seo_description, content, now()
  from snoozer.profile_pages
  where profile_id=p_profile and owner_id=actor
  on conflict (page_id,revision) do nothing;
  get diagnostics published_count = row_count;

  update snoozer.profile_pages
  set published_revision=revision,published_at=now()
  where profile_id=p_profile and owner_id=actor;

  return published_count;
end
$function$;

create or replace function public.unpublish_profile_page(p_profile uuid, p_page uuid, p_expected integer)
returns void
language plpgsql security definer
set search_path = ''
as $function$
declare actor uuid := snoozer.verified_user();
begin
  update snoozer.profile_pages set published_revision=null
  where id=p_page and profile_id=p_profile and owner_id=actor and revision=p_expected;
  if not found then raise exception 'Page revision conflict or page not found' using errcode='40001'; end if;
end
$function$;

create or replace function public.list_published_profile_pages(p_name text)
returns jsonb
language sql stable security definer
set search_path = ''
as $function$
  select coalesce(jsonb_agg(jsonb_build_object(
    'slug', v.slug, 'title', v.title, 'nav_label', v.nav_label, 'sort_order', v.sort_order
  ) order by v.sort_order, v.published_at), '[]'::jsonb)
  from snoozer.profiles p
  join snoozer.profile_pages page_row on page_row.profile_id=p.id
  join snoozer.published_profile_pages v
    on v.page_id=page_row.id and v.revision=page_row.published_revision
  where p.username=public.resolve_public_address(p_name)
    and p.published_revision is not null
    and not snoozer.public_profile_blocked(p.id,p.owner_id)
    and page_row.published_revision is not null
    and v.show_in_nav
$function$;

create or replace function public.get_published_profile_page(p_name text, p_slug text)
returns jsonb
language sql stable security definer
set search_path = ''
as $function$
  select jsonb_build_object(
    'slug', v.slug, 'title', v.title, 'nav_label', v.nav_label,
    'sort_order', v.sort_order, 'show_in_nav', v.show_in_nav,
    'indexable', v.indexable, 'seo_title', v.seo_title,
    'seo_description', v.seo_description, 'revision', v.revision,
    'content', v.content, 'published_at', v.published_at
  )
  from snoozer.profiles p
  join snoozer.profile_pages page_row on page_row.profile_id=p.id
  join snoozer.published_profile_pages v
    on v.page_id=page_row.id and v.revision=page_row.published_revision
  where p.username=public.resolve_public_address(p_name)
    and p.published_revision is not null
    and not snoozer.public_profile_blocked(p.id,p.owner_id)
    and page_row.slug=p_slug
    and page_row.published_revision is not null
    and v.slug=p_slug
  limit 1
$function$;

revoke all on function public.list_my_profile_pages(uuid),
  public.get_my_profile_page(uuid,uuid),
  public.create_profile_page(uuid,text,text),
  public.update_profile_page(uuid,uuid,integer,text,text,text,integer,boolean,boolean,text,text),
  public.delete_profile_page(uuid,uuid,integer),
  public.save_profile_page_content(uuid,uuid,integer,jsonb),
  public.publish_profile_pages(uuid),
  public.unpublish_profile_page(uuid,uuid,integer)
  from public, anon, authenticated, service_role;
grant execute on function public.list_my_profile_pages(uuid),
  public.get_my_profile_page(uuid,uuid),
  public.create_profile_page(uuid,text,text),
  public.update_profile_page(uuid,uuid,integer,text,text,text,integer,boolean,boolean,text,text),
  public.delete_profile_page(uuid,uuid,integer),
  public.save_profile_page_content(uuid,uuid,integer,jsonb),
  public.publish_profile_pages(uuid),
  public.unpublish_profile_page(uuid,uuid,integer)
  to authenticated;


create or replace function public.list_indexable_profile_page_sitemap()
returns table(username text, slug text, last_modified timestamptz)
language sql stable security definer
set search_path = ''
as $function$
  select p.username, v.slug, v.published_at
  from snoozer.profiles p
  join snoozer.profile_pages page_row on page_row.profile_id=p.id
  join snoozer.published_profile_pages v
    on v.page_id=page_row.id and v.revision=page_row.published_revision
  where p.published_revision is not null
    and not snoozer.public_profile_blocked(p.id,p.owner_id)
    and page_row.published_revision is not null
    and page_row.indexable
  order by p.username, v.slug
$function$;

revoke all on function public.list_indexable_profile_page_sitemap() from public, anon, authenticated, service_role;
grant execute on function public.list_indexable_profile_page_sitemap() to anon, authenticated;

revoke all on function public.list_published_profile_pages(text),
  public.get_published_profile_page(text,text)
  from public, anon, authenticated, service_role;
grant execute on function public.list_published_profile_pages(text),
  public.get_published_profile_page(text,text)
  to anon, authenticated;

notify pgrst, 'reload schema';
commit;

      )
      or (item ? 'hidden' and jsonb_typeof(item->'hidden') is distinct from 'boolean')
      or (item ? 'mode' and item->>'mode' not in ('icon','text'))
    then
      return false;
    end if;
  end loop;
  return true;
exception when others then
  return false;
end
$function$;
revoke execute on function snoozer.profile_page_content_valid(jsonb) from public, anon, authenticated, service_role;

create table snoozer.profile_pages (
  id uuid primary key default gen_random_uuid(),
  profile_id uuid not null references snoozer.profiles(id) on delete cascade,
  owner_id uuid not null references auth.users(id) on delete cascade,
  slug text not null check (slug ~ '^[a-z0-9]+(-[a-z0-9]+)*$' and char_length(slug) between 1 and 48),
  title text not null check (char_length(btrim(title)) between 1 and 70),
  nav_label text not null check (char_length(btrim(nav_label)) between 1 and 32),
  sort_order integer not null default 1 check (sort_order between 1 and 49),
  show_in_nav boolean not null default true,
  indexable boolean not null default false,
  seo_title text not null default '' check (char_length(seo_title) <= 70),
  seo_description text not null default '' check (char_length(seo_description) <= 160),
  content jsonb not null default '{"sections":[],"links":[],"blocks":[],"pageLayout":{"version":1,"items":[]}}'::jsonb,
  revision integer not null default 0 check (revision >= 0),
  published_revision integer,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  published_at timestamptz,
  unique (profile_id, slug),
  check (published_revision is null or published_revision <= revision),
  check (snoozer.profile_page_content_valid(content))
);

create index profile_pages_profile_order_idx
  on snoozer.profile_pages(profile_id, sort_order, created_at);
create index profile_pages_owner_profile_idx
  on snoozer.profile_pages(owner_id, profile_id);

create table snoozer.published_profile_pages (
  page_id uuid not null references snoozer.profile_pages(id) on delete cascade,
  profile_id uuid not null references snoozer.profiles(id) on delete cascade,
  revision integer not null check (revision >= 0),
  slug text not null,
  title text not null,
  nav_label text not null,
  sort_order integer not null,
  show_in_nav boolean not null,
  indexable boolean not null,
  seo_title text not null,
  seo_description text not null,
  content jsonb not null,
  published_at timestamptz not null default now(),
  primary key (page_id, revision),
  unique (profile_id, slug, revision),
  check (slug ~ '^[a-z0-9]+(-[a-z0-9]+)*$' and char_length(slug) between 1 and 48),
  check (snoozer.profile_page_content_valid(content))
);

create index published_profile_pages_profile_nav_idx
  on snoozer.published_profile_pages(profile_id, sort_order)
  where show_in_nav;

alter table snoozer.profile_pages enable row level security;
alter table snoozer.published_profile_pages enable row level security;
revoke all on snoozer.profile_pages, snoozer.published_profile_pages from public, anon, authenticated, service_role;



-- Current plan payload now includes the new per-profile page allowance.
create or replace function public.get_my_plan()
returns jsonb
language sql stable security definer
set search_path = ''
as $function$
  with actor as materialized (
    select snoozer.verified_user() as id
  )
  select jsonb_build_object(
    'plan', p.plan,
    'version', p.version,
    'quotas', jsonb_build_object(
      'profiles', p.profiles,
      'links', p.links,
      'mediaBytes', p.media_bytes,
      'domains', p.domains,
      'aliases', p.aliases,
      'analyticsDays', p.analytics_days,
      'teamSeats', p.team_seats,
      'pages', p.pages_per_profile
    ),
    'capabilities', jsonb_build_object(
      'premiumLayouts', p.premium_layouts,
      'advancedEffects', p.advanced_effects,
      'scheduledPublishing', p.scheduled_publishing,
      'abTesting', p.ab_testing,
      'removeBranding', p.remove_branding,
      'advancedSeo', p.advanced_seo,
      'prioritySupport', p.priority_support,
      'apiAccess', p.api_access
    ),
    'expiresAt', e.expires_at,
    'usage', jsonb_build_object(
      'publishedProfiles', (
        select count(*) from snoozer.profiles
        where owner_id = actor.id and published_revision is not null
      ),
      'draftLinks', (select count(*) from snoozer.links where owner_id = actor.id),
      'mediaBytes', coalesce((
        select sum(snoozer.retained_media_bytes(media_scope))
        from snoozer.profiles where owner_id = actor.id
      ), 0)
    )
  )
  from actor
  cross join lateral snoozer.effective_plan(actor.id) e
  cross join lateral (select (e.plan).*) p
$function$;
revoke all on function public.get_my_plan() from public, anon, authenticated, service_role;
grant execute on function public.get_my_plan() to authenticated;

create or replace function public.list_my_profile_pages(p_profile uuid)
returns jsonb
language plpgsql stable security definer
set search_path = ''
as $function$
declare
  actor uuid := snoozer.verified_user();
  result jsonb;
begin
  if not exists (
    select 1 from snoozer.profiles p where p.id = p_profile and p.owner_id = actor
  ) then
    raise exception 'Profile not found' using errcode = '42501';
  end if;
  select coalesce(jsonb_agg(jsonb_build_object(
    'id', id, 'slug', slug, 'title', title, 'nav_label', nav_label,
    'sort_order', sort_order, 'show_in_nav', show_in_nav, 'indexable', indexable,
    'seo_title', seo_title, 'seo_description', seo_description,
    'revision', revision, 'published_revision', published_revision,
    'published_at', published_at
  ) order by sort_order, created_at), '[]'::jsonb)
  into result
  from snoozer.profile_pages where profile_id = p_profile and owner_id = actor;
  return result;
end
$function$;

create or replace function public.create_profile_page(p_profile uuid, p_slug text, p_title text)
returns uuid
language plpgsql security definer
set search_path = ''
as $function$
declare
  actor uuid := snoozer.verified_user();
  profile_row snoozer.profiles%rowtype;
  page_limit integer;
  current_count integer;
  new_id uuid;
  safe_slug text := lower(btrim(coalesce(p_slug,'')));
  safe_title text := btrim(coalesce(p_title,''));
begin
  select * into profile_row
  from snoozer.profiles
  where id = p_profile and owner_id = actor
  for update;
  if not found then raise exception 'Profile not found' using errcode='42501'; end if;

  if safe_slug !~ '^[a-z0-9]+(-[a-z0-9]+)*$'
    or char_length(safe_slug) not between 1 and 48
    or safe_slug = any(array[
      'api','studio','owner','sign-in','sign-up','help','forgot-password','reset-password',
      'media','auth','account','status','terms','privacy','legal','report','gift',
      'leaderboard','discover','templates','pricing','maintenance','profile-not-found',
      'events','collections','paste','store','appeal','account-restricted'
    ]::text[])
    or safe_title = '' or char_length(safe_title) > 70
  then
    raise exception 'Invalid page details' using errcode='22023';
  end if;

  select (plan_row.plan).pages_per_profile into page_limit
  from snoozer.effective_plan(actor) plan_row;
  select count(*) + 1 into current_count
  from snoozer.profile_pages where profile_id = p_profile;
  if current_count >= coalesce(page_limit,1) then
    raise exception 'Page allowance reached' using errcode='P1012';
  end if;

  insert into snoozer.profile_pages(
    profile_id, owner_id, slug, title, nav_label, sort_order, content
  ) values (
    p_profile, actor, safe_slug, safe_title, left(safe_title,32),
    coalesce((select max(sort_order) + 1 from snoozer.profile_pages where profile_id=p_profile),1),
    jsonb_build_object(
      'sections','[]'::jsonb,
      'links','[]'::jsonb,
      'blocks','[]'::jsonb,
      'pageLayout',jsonb_build_object('version',1,'items','[]'::jsonb)
    )
  )
  returning id into new_id;
  return new_id;
exception when unique_violation then
  raise exception 'That page address is already in use.' using errcode='23505';
end
$function$;

create or replace function public.update_profile_page(
  p_profile uuid, p_page uuid, p_expected integer, p_slug text, p_title text,
  p_nav_label text, p_sort_order integer, p_show_in_nav boolean, p_indexable boolean,
  p_seo_title text, p_seo_description text
)
returns integer
language plpgsql security definer
set search_path = ''
as $function$
declare
  actor uuid := snoozer.verified_user();
  safe_slug text := lower(btrim(coalesce(p_slug,'')));
  safe_title text := btrim(coalesce(p_title,''));
  safe_nav text := btrim(coalesce(p_nav_label,''));
  saved_revision integer;
begin
  if safe_slug !~ '^[a-z0-9]+(-[a-z0-9]+)*$'
    or char_length(safe_slug) not between 1 and 48
    or safe_slug = any(array[
      'api','studio','owner','sign-in','sign-up','help','forgot-password','reset-password',
      'media','auth','account','status','terms','privacy','legal','report','gift',
      'leaderboard','discover','templates','pricing','maintenance','profile-not-found',
      'events','collections','paste','store','appeal','account-restricted'
    ]::text[])
    or safe_title = '' or char_length(safe_title) > 70
    or safe_nav = '' or char_length(safe_nav) > 32
    or p_sort_order not between 1 and 49
    or char_length(coalesce(p_seo_title,'')) > 70
    or char_length(coalesce(p_seo_description,'')) > 160
  then
    raise exception 'Invalid page details' using errcode='22023';
  end if;

  update snoozer.profile_pages
  set slug=safe_slug, title=safe_title, nav_label=safe_nav, sort_order=p_sort_order,
      show_in_nav=p_show_in_nav, indexable=p_indexable,
      seo_title=coalesce(p_seo_title,''), seo_description=coalesce(p_seo_description,''),
      revision=revision+1, updated_at=now()
  where id=p_page and profile_id=p_profile and owner_id=actor and revision=p_expected
  returning revision into saved_revision;
  if not found then
    if exists(select 1 from snoozer.profile_pages where id=p_page and profile_id=p_profile and owner_id=actor) then
      raise exception 'Page revision conflict' using errcode='40001';
    end if;
    raise exception 'Page not found' using errcode='42501';
  end if;
  return saved_revision;
exception when unique_violation then
  raise exception 'That page address is already in use.' using errcode='23505';
end
$function$;

create or replace function public.delete_profile_page(p_profile uuid, p_page uuid, p_expected integer)
returns void
language plpgsql security definer
set search_path = ''
as $function$
declare actor uuid := snoozer.verified_user();
begin
  delete from snoozer.profile_pages
  where id=p_page and profile_id=p_profile and owner_id=actor and revision=p_expected;
  if not found then
    if exists(select 1 from snoozer.profile_pages where id=p_page and profile_id=p_profile and owner_id=actor) then
      raise exception 'Page revision conflict' using errcode='40001';
    end if;
    raise exception 'Page not found' using errcode='42501';
  end if;
end
$function$;



create or replace function public.get_my_profile_page(p_profile uuid, p_page uuid)
returns jsonb
language plpgsql stable security definer
set search_path = ''
as $function$
declare
  actor uuid := snoozer.verified_user();
  result jsonb;
begin
  select jsonb_build_object(
    'id', id, 'slug', slug, 'title', title, 'nav_label', nav_label,
    'sort_order', sort_order, 'show_in_nav', show_in_nav, 'indexable', indexable,
    'seo_title', seo_title, 'seo_description', seo_description,
    'revision', revision, 'published_revision', published_revision,
    'published_at', published_at, 'content', content
  )
  into result
  from snoozer.profile_pages
  where id=p_page and profile_id=p_profile and owner_id=actor;
  if result is null then raise exception 'Page not found' using errcode='42501'; end if;
  return result;
end
$function$;

create or replace function public.save_profile_page_content(
  p_profile uuid, p_page uuid, p_expected integer, p_content jsonb
)
returns integer
language plpgsql security definer
set search_path = ''
as $function$
declare
  actor uuid := snoozer.verified_user();
  saved integer;
begin
  if not snoozer.profile_page_content_valid(p_content) then
    raise exception 'Invalid page content' using errcode='22023';
  end if;

  -- Page-specific custom icons and audio covers may reference only media
  -- already owned by this profile. This is enforced in SQL, not just Studio.
  if exists (
    select 1
    from jsonb_array_elements(p_content->'links') item
    where
      (item->>'iconImage' is not null and (
        item->>'iconImage' !~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$'
        or not exists (
          select 1 from snoozer.gallery_items g
          where g.profile_id=p_profile and g.id::text=item->>'iconImage' and g.blocked_at is null
        )
      ))
      or (item->>'audioCoverImage' is not null and (
        item->>'audioCoverImage' !~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$'
        or coalesce(item->>'url','') !~* '[.](mp3|m4a|ogg|wav|aac|flac)([?#].*)?$'
        or not exists (
          select 1 from snoozer.gallery_items g
          where g.profile_id=p_profile and g.id::text=item->>'audioCoverImage' and g.blocked_at is null
        )
      ))
  ) then
    raise exception 'Invalid page link artwork' using errcode='22023';
  end if;

  update snoozer.profile_pages
  set content=p_content, revision=revision+1, updated_at=now()
  where id=p_page and profile_id=p_profile and owner_id=actor and revision=p_expected
  returning revision into saved;
  if not found then
    if exists(select 1 from snoozer.profile_pages where id=p_page and profile_id=p_profile and owner_id=actor) then
      raise exception 'Page revision conflict' using errcode='40001';
    end if;
    raise exception 'Page not found' using errcode='42501';
  end if;
  return saved;
end
$function$;

create or replace function public.publish_profile_pages(p_profile uuid)
returns integer
language plpgsql security definer
set search_path = ''
as $function$
declare
  actor uuid := snoozer.verified_user();
  published_count integer;
begin
  perform 1 from snoozer.profiles
  where id=p_profile and owner_id=actor
  for update;
  if not found then raise exception 'Profile not found' using errcode='42501'; end if;

  insert into snoozer.published_profile_pages(
    page_id, profile_id, revision, slug, title, nav_label, sort_order,
    show_in_nav, indexable, seo_title, seo_description, content, published_at
  )
  select id, profile_id, revision, slug, title, nav_label, sort_order,
    show_in_nav, indexable, seo_title, seo_description, content, now()
  from snoozer.profile_pages
  where profile_id=p_profile and owner_id=actor
  on conflict (page_id,revision) do nothing;
  get diagnostics published_count = row_count;

  update snoozer.profile_pages
  set published_revision=revision,published_at=now()
  where profile_id=p_profile and owner_id=actor;

  return published_count;
end
$function$;

create or replace function public.unpublish_profile_page(p_profile uuid, p_page uuid, p_expected integer)
returns void
language plpgsql security definer
set search_path = ''
as $function$
declare actor uuid := snoozer.verified_user();
begin
  update snoozer.profile_pages set published_revision=null
  where id=p_page and profile_id=p_profile and owner_id=actor and revision=p_expected;
  if not found then raise exception 'Page revision conflict or page not found' using errcode='40001'; end if;
end
$function$;

create or replace function public.list_published_profile_pages(p_name text)
returns jsonb
language sql stable security definer
set search_path = ''
as $function$
  select coalesce(jsonb_agg(jsonb_build_object(
    'slug', v.slug, 'title', v.title, 'nav_label', v.nav_label, 'sort_order', v.sort_order
  ) order by v.sort_order, v.published_at), '[]'::jsonb)
  from snoozer.profiles p
  join snoozer.profile_pages page_row on page_row.profile_id=p.id
  join snoozer.published_profile_pages v
    on v.page_id=page_row.id and v.revision=page_row.published_revision
  where p.username=public.resolve_public_address(p_name)
    and p.published_revision is not null
    and not snoozer.public_profile_blocked(p.id,p.owner_id)
    and page_row.published_revision is not null
    and v.show_in_nav
$function$;

create or replace function public.get_published_profile_page(p_name text, p_slug text)
returns jsonb
language sql stable security definer
set search_path = ''
as $function$
  select jsonb_build_object(
    'slug', v.slug, 'title', v.title, 'nav_label', v.nav_label,
    'sort_order', v.sort_order, 'show_in_nav', v.show_in_nav,
    'indexable', v.indexable, 'seo_title', v.seo_title,
    'seo_description', v.seo_description, 'revision', v.revision,
    'content', v.content, 'published_at', v.published_at
  )
  from snoozer.profiles p
  join snoozer.profile_pages page_row on page_row.profile_id=p.id
  join snoozer.published_profile_pages v
    on v.page_id=page_row.id and v.revision=page_row.published_revision
  where p.username=public.resolve_public_address(p_name)
    and p.published_revision is not null
    and not snoozer.public_profile_blocked(p.id,p.owner_id)
    and page_row.slug=p_slug
    and page_row.published_revision is not null
    and v.slug=p_slug
  limit 1
$function$;

revoke all on function public.list_my_profile_pages(uuid),
  public.get_my_profile_page(uuid,uuid),
  public.create_profile_page(uuid,text,text),
  public.update_profile_page(uuid,uuid,integer,text,text,text,integer,boolean,boolean,text,text),
  public.delete_profile_page(uuid,uuid,integer),
  public.save_profile_page_content(uuid,uuid,integer,jsonb),
  public.publish_profile_pages(uuid),
  public.unpublish_profile_page(uuid,uuid,integer)
  from public, anon, authenticated, service_role;
grant execute on function public.list_my_profile_pages(uuid),
  public.get_my_profile_page(uuid,uuid),
  public.create_profile_page(uuid,text,text),
  public.update_profile_page(uuid,uuid,integer,text,text,text,integer,boolean,boolean,text,text),
  public.delete_profile_page(uuid,uuid,integer),
  public.save_profile_page_content(uuid,uuid,integer,jsonb),
  public.publish_profile_pages(uuid),
  public.unpublish_profile_page(uuid,uuid,integer)
  to authenticated;


create or replace function public.list_indexable_profile_page_sitemap()
returns table(username text, slug text, last_modified timestamptz)
language sql stable security definer
set search_path = ''
as $function$
  select p.username, v.slug, v.published_at
  from snoozer.profiles p
  join snoozer.profile_pages page_row on page_row.profile_id=p.id
  join snoozer.published_profile_pages v
    on v.page_id=page_row.id and v.revision=page_row.published_revision
  where p.published_revision is not null
    and not snoozer.public_profile_blocked(p.id,p.owner_id)
    and page_row.published_revision is not null
    and page_row.indexable
  order by p.username, v.slug
$function$;

revoke all on function public.list_indexable_profile_page_sitemap() from public, anon, authenticated, service_role;
grant execute on function public.list_indexable_profile_page_sitemap() to anon, authenticated;

revoke all on function public.list_published_profile_pages(text),
  public.get_published_profile_page(text,text)
  from public, anon, authenticated, service_role;
grant execute on function public.list_published_profile_pages(text),
  public.get_published_profile_page(text,text)
  to anon, authenticated;

notify pgrst, 'reload schema';
commit;
