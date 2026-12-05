begin;

-- Bind each page snapshot to the exact root-profile publication revision.
-- Page ids are intentionally not foreign keys: deleting a draft must not erase
-- the immutable historical snapshot or orphan public interactions.
alter table snoozer.profile_pages
  add column is_published boolean not null default true;
alter table snoozer.published_profile_pages
  add column profile_revision integer not null default 0 check (profile_revision >= 0),
  add column is_published boolean not null default true;

alter table snoozer.published_profile_pages
  drop constraint if exists published_profile_pages_page_id_fkey,
  drop constraint if exists published_profile_pages_profile_id_slug_revision_key,
  drop constraint if exists published_profile_pages_pkey;
alter table snoozer.published_profile_pages
  add constraint published_profile_pages_pkey
  primary key (page_id, profile_revision);
create index published_profile_pages_root_idx
  on snoozer.published_profile_pages(profile_id, profile_revision, sort_order);
alter table snoozer.published_profile_pages
  add constraint published_profile_pages_root_fkey
  foreign key (profile_id, profile_revision)
  references snoozer.published_profiles(profile_id, revision)
  on delete cascade;

alter table snoozer.guestbook_entries drop constraint if exists guestbook_entries_page_id_fkey;
alter table snoozer.poll_votes drop constraint if exists poll_votes_page_id_fkey;
alter table snoozer.profile_widget_reactions drop constraint if exists profile_widget_reactions_page_id_fkey;
alter table snoozer.profile_page_view_days drop constraint if exists profile_page_view_days_page_id_fkey;

-- Keep homepage one-vote/one-reaction behaviour and add an independent
-- unique key for each page without letting old NULL-scoped rows collide.
alter table snoozer.poll_votes
  drop constraint if exists poll_votes_profile_id_poll_id_visitor_hash_key;
create unique index poll_votes_home_visitor_key
  on snoozer.poll_votes(profile_id,poll_id,visitor_hash) where page_id is null;
create unique index poll_votes_page_visitor_key
  on snoozer.poll_votes(profile_id,page_id,poll_id,visitor_hash) where page_id is not null;

alter table snoozer.profile_widget_reactions
  drop constraint if exists profile_widget_reactions_profile_id_visitor_hash_key;
create unique index profile_widget_reactions_home_visitor_key
  on snoozer.profile_widget_reactions(profile_id,visitor_hash) where page_id is null;
create unique index profile_widget_reactions_page_visitor_key
  on snoozer.profile_widget_reactions(profile_id,page_id,visitor_hash) where page_id is not null;

create or replace function snoozer.snapshot_profile_pages(
  p_profile uuid,p_owner uuid,p_profile_revision integer
)
returns void
language plpgsql security definer
set search_path = ''
as $function$
begin
  insert into snoozer.published_profile_pages(
    page_id,profile_id,profile_revision,revision,slug,title,nav_label,sort_order,
    show_in_nav,indexable,seo_title,seo_description,content,published_at,is_published
  )
  select id,profile_id,p_profile_revision,revision,slug,title,nav_label,sort_order,
    show_in_nav,indexable,seo_title,seo_description,content,now(),is_published
  from snoozer.profile_pages
  where profile_id=p_profile and owner_id=p_owner
  order by sort_order,created_at;

  update snoozer.profile_pages
  set published_revision=case when is_published then revision else null end,
      published_at=case when is_published then now() else published_at end
  where profile_id=p_profile and owner_id=p_owner;
end
$function$;
revoke all on function snoozer.snapshot_profile_pages(uuid,uuid,integer)
  from public,anon,authenticated,service_role;

-- Preserve the existing root-profile save contract, validation and link-media
-- ownership checks; append the page snapshot inside the same transaction.
create or replace function public.save_profile(
  p_profile uuid,p_expected integer,p_name text,p_bio text,p_theme text,
  p_indexable boolean,p_links jsonb,p_publish boolean,p_remove_avatar boolean,
  p_sections jsonb,p_appearance jsonb,p_seo jsonb,p_widgets jsonb,
  p_page_layout jsonb,p_blocks jsonb
)
returns integer
language plpgsql security definer
set search_path = ''
as $function$
declare
  actor uuid := snoozer.verified_user();
  saved integer;
  current_root_links integer;
  current_page_links integer;
  current_profile_links integer;
  next_profile_links integer;
  allowed_links integer;
  page_limit integer;
  total_pages integer;
begin
  if not snoozer.valid_profile_blocks(p_blocks) then
    raise exception 'Invalid profile blocks' using errcode='22023';
  end if;
  if not snoozer.valid_profile_page_layout(p_page_layout) then
    raise exception 'Invalid profile page layout' using errcode='22023';
  end if;
  if jsonb_typeof(p_links) is distinct from 'array' then
    raise exception 'Invalid links' using errcode='22023';
  end if;

  if exists (
    select 1
    from jsonb_array_elements(p_links) item
    where
      (item->>'mode' is not null and item->>'mode' not in ('icon','text'))
      or (item->>'iconImage' is not null and (
        item->>'iconImage' !~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$'
        or not exists (
          select 1 from snoozer.gallery_items g
          where g.profile_id=p_profile and g.id::text=item->>'iconImage' and g.blocked_at is null
        )
      ))
      or (item->>'audioCoverImage' is not null and (
        item->>'audioCoverImage' !~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$'
        or coalesce(item->>'url','') !~* '\.(mp3|m4a|ogg|wav|aac|flac)([?#].*)?$'
        or not exists (
          select 1 from snoozer.gallery_items g
          where g.profile_id=p_profile and g.id::text=item->>'audioCoverImage' and g.blocked_at is null
        )
      ))
  ) then
    raise exception 'Invalid link icon or audio artwork' using errcode='22023';
  end if;

  -- Preserve the layout's explicit block order, but allow blocks that are
  -- intentionally not placed in the visible canvas (for example newly added
  -- drafts or blocks hidden by an older saved layout).
  if exists (
      select 1 from jsonb_array_elements(p_page_layout->'items') layout_item
      where layout_item->>'type' = 'block'
        and not exists (
          select 1 from jsonb_array_elements(p_blocks) block_item
          where lower(block_item->>'id') = lower(layout_item->>'id')
            and coalesce(block_item->>'hidden','false') <> 'true'
        )
    ) then
    raise exception 'Page layout does not match profile blocks' using errcode='22023';
  end if;

  update snoozer.profiles set blocks=p_blocks
  where id=p_profile and owner_id=actor and revision=p_expected;
  if not found then raise exception 'Profile revision conflict' using errcode='40001'; end if;

  -- The existing Links quota is profile-wide: count the homepage and every
  -- page draft together. The root row is already locked by the update above,
  -- serialising homepage and subpage saves for this profile.
  select (effective.plan).links,(effective.plan).pages_per_profile
    into allowed_links,page_limit
  from snoozer.effective_plan(actor) effective;
  select count(*)::integer+1 into total_pages
  from snoozer.profile_pages where profile_id=p_profile;
  if p_publish and total_pages > coalesce(page_limit,1) then
    raise exception 'Profile page allowance reached' using errcode='P1012';
  end if;
  select count(*)::integer into current_root_links
  from snoozer.links where profile_id=p_profile;
  select coalesce(sum(jsonb_array_length(page_row.content->'links')),0)::integer
  into current_page_links
  from snoozer.profile_pages page_row where page_row.profile_id=p_profile;
  current_profile_links := coalesce(current_root_links,0)+coalesce(current_page_links,0);
  next_profile_links := greatest(0,current_profile_links-coalesce(current_root_links,0))
    + jsonb_array_length(p_links);

  if next_profile_links > coalesce(allowed_links,20)
    and (p_publish or next_profile_links > current_profile_links) then
    raise exception 'Profile Links allowance reached' using errcode='P1004';
  end if;

  saved := public.save_profile_without_blocks(
    p_profile,p_expected,p_name,p_bio,p_theme,p_indexable,p_links,p_publish,
    p_remove_avatar,p_sections,p_appearance,p_seo,p_widgets,p_page_layout
  );

  update snoozer.links l
  set mode=nullif(item.value->>'mode',''),
      icon_image=nullif(item.value->>'iconImage','')::uuid,
      audio_cover_image=nullif(item.value->>'audioCoverImage','')::uuid
  from jsonb_array_elements(p_links) with ordinality as item(value,ordinality)
  where l.profile_id=p_profile and l.position=item.ordinality;

  if p_publish then
    update snoozer.published_links l
    set mode=source.mode,icon_image=source.icon_image,audio_cover_image=source.audio_cover_image
    from snoozer.links source
    where l.profile_id=p_profile and l.revision=saved
      and source.profile_id=p_profile and source.position=l.position;

    perform snoozer.snapshot_profile_pages(p_profile,actor,saved);
  end if;

  return saved;
end
$function$;

-- Publishing the Pages manager creates a new immutable root publication so
-- pages, homepage, SEO, scheduled jobs and history all share one revision.
create or replace function public.publish_profile_pages(p_profile uuid)
returns integer
language plpgsql security definer
set search_path = ''
as $function$
declare
  actor uuid := snoozer.verified_user();
  current snoozer.profiles;
  content jsonb;
  saved integer;
begin
  select * into current from snoozer.profiles
  where id=p_profile and owner_id=actor
  for update;
  if not found then raise exception 'Profile not found' using errcode='42501'; end if;

  content := snoozer.profile_draft(p_profile);
  saved := public.save_profile(
    p_profile,current.revision,current.display_name,current.bio,current.theme,
    current.indexable,content->'links',true,false,
    (select coalesce(jsonb_agg(jsonb_build_object('hidden',false,'locked',false)||value),'[]'::jsonb)
      from jsonb_array_elements(content->'sections')),
    current.appearance,content->'seo',current.widgets,current.page_layout,current.blocks
  );
  return saved;
end
$function$;

create or replace function public.publish_profile_page(p_profile uuid,p_page uuid,p_expected integer)
returns integer
language plpgsql security definer
set search_path = ''
as $function$
declare
  actor uuid := snoozer.verified_user();
  changed integer;
begin
  update snoozer.profile_pages
  set is_published=true,revision=revision+1,updated_at=now()
  where id=p_page and profile_id=p_profile and owner_id=actor and revision=p_expected;
  if not found then
    if exists(select 1 from snoozer.profile_pages where id=p_page and profile_id=p_profile and owner_id=actor) then
      raise exception 'Page revision conflict' using errcode='40001';
    end if;
    raise exception 'Page not found' using errcode='42501';
  end if;
  changed := public.publish_profile_pages(p_profile);
  return changed;
end
$function$;

create or replace function public.unpublish_profile_page(p_profile uuid,p_page uuid,p_expected integer)
returns void
language plpgsql security definer
set search_path = ''
as $function$
declare
  actor uuid := snoozer.verified_user();
  has_live_profile boolean;
begin
  select published_revision is not null into has_live_profile
  from snoozer.profiles where id=p_profile and owner_id=actor for update;
  if not found then raise exception 'Profile not found' using errcode='42501'; end if;

  update snoozer.profile_pages
  set is_published=false,revision=revision+1,updated_at=now()
  where id=p_page and profile_id=p_profile and owner_id=actor and revision=p_expected;
  if not found then
    if exists(select 1 from snoozer.profile_pages where id=p_page and profile_id=p_profile and owner_id=actor) then
      raise exception 'Page revision conflict' using errcode='40001';
    end if;
    raise exception 'Page not found' using errcode='42501';
  end if;

  if has_live_profile then perform public.publish_profile_pages(p_profile); end if;
end
$function$;

-- Deleting a page from an already-live profile publishes the removal while
-- retaining its historical snapshot and page-scoped interactions for restore.
create or replace function public.delete_profile_page(p_profile uuid,p_page uuid,p_expected integer)
returns void
language plpgsql security definer
set search_path = ''
as $function$
declare
  actor uuid := snoozer.verified_user();
  has_live_profile boolean;
begin
  select published_revision is not null into has_live_profile
  from snoozer.profiles where id=p_profile and owner_id=actor for update;
  if not found then raise exception 'Profile not found' using errcode='42501'; end if;

  delete from snoozer.profile_pages
  where id=p_page and profile_id=p_profile and owner_id=actor and revision=p_expected;
  if not found then
    if exists(select 1 from snoozer.profile_pages where id=p_page and profile_id=p_profile and owner_id=actor) then
      raise exception 'Page revision conflict' using errcode='40001';
    end if;
    raise exception 'Page not found' using errcode='42501';
  end if;
  if has_live_profile then perform public.publish_profile_pages(p_profile); end if;
end
$function$;

create or replace function public.get_my_profile_page(p_profile uuid,p_page uuid)
returns jsonb
language plpgsql stable security definer
set search_path = ''
as $function$
declare actor uuid := snoozer.verified_user(); result jsonb;
begin
  select jsonb_build_object(
    'id',page_row.id,'slug',page_row.slug,'title',page_row.title,
    'nav_label',page_row.nav_label,'sort_order',page_row.sort_order,
    'show_in_nav',page_row.show_in_nav,'indexable',page_row.indexable,
    'is_published',page_row.is_published,
    'seo_title',page_row.seo_title,'seo_description',page_row.seo_description,
    'revision',page_row.revision,
    'published_revision',(
      select snapshot.revision
      from snoozer.profiles profile_row
      join snoozer.published_profile_pages snapshot
        on snapshot.profile_id=profile_row.id
       and snapshot.profile_revision=profile_row.published_revision
      where profile_row.id=p_profile and snapshot.page_id=page_row.id
        and snapshot.is_published
      limit 1
    ),
    'published_at',page_row.published_at,
    'content',page_row.content
  ) into result
  from snoozer.profile_pages page_row
  where page_row.id=p_page and page_row.profile_id=p_profile and page_row.owner_id=actor;
  if result is null then raise exception 'Page not found' using errcode='42501'; end if;
  return result;
end
$function$;

create or replace function public.list_my_profile_pages(p_profile uuid)
returns jsonb
language plpgsql stable security definer
set search_path = ''
as $function$
declare
  actor uuid := snoozer.verified_user();
  result jsonb;
begin
  if not exists(select 1 from snoozer.profiles p where p.id=p_profile and p.owner_id=actor) then
    raise exception 'Profile not found' using errcode='42501';
  end if;
  select coalesce(jsonb_agg(jsonb_build_object(
    'id',page_row.id,'slug',page_row.slug,'title',page_row.title,'nav_label',page_row.nav_label,
    'sort_order',page_row.sort_order,'show_in_nav',page_row.show_in_nav,'indexable',page_row.indexable,
    'seo_title',page_row.seo_title,'seo_description',page_row.seo_description,
    'revision',page_row.revision,'is_published',page_row.is_published,
    'is_published',page_row.is_published,
    'published_revision',(
      select snapshot.revision
      from snoozer.profiles profile_row
      join snoozer.published_profile_pages snapshot
        on snapshot.profile_id=profile_row.id
       and snapshot.profile_revision=profile_row.published_revision
      where profile_row.id=p_profile and snapshot.page_id=page_row.id
        and snapshot.is_published
      limit 1
    ),
    'published_at',page_row.published_at
  ) order by page_row.sort_order,page_row.created_at),'[]'::jsonb)
  into result
  from snoozer.profile_pages page_row
  where page_row.profile_id=p_profile and page_row.owner_id=actor;
  return result;
end
$function$;

-- All public page reads are selected from the exact immutable root revision.
create or replace function public.list_published_profile_pages(p_name text)
returns jsonb
language sql stable security definer
set search_path = ''
as $function$
  select coalesce(jsonb_agg(jsonb_build_object(
    'slug',v.slug,'title',v.title,'nav_label',v.nav_label,'sort_order',v.sort_order
  ) order by v.sort_order,v.published_at),'[]'::jsonb)
  from snoozer.profiles p
  join snoozer.published_profiles root
    on root.profile_id=p.id and root.revision=p.published_revision
  join snoozer.published_profile_pages v
    on v.profile_id=root.profile_id and v.profile_revision=root.revision
  where p.username=public.resolve_public_address(p_name)
    and p.published_revision is not null
    and not snoozer.public_profile_blocked(p.id,p.owner_id)
    and v.is_published and v.show_in_nav
$function$;

create or replace function public.get_published_profile_page(p_name text,p_slug text)
returns jsonb
language sql stable security definer
set search_path = ''
as $function$
  select jsonb_build_object(
    'id',v.page_id,'slug',v.slug,'title',v.title,'nav_label',v.nav_label,
    'sort_order',v.sort_order,'show_in_nav',v.show_in_nav,
    'indexable',v.indexable,'seo_title',v.seo_title,
    'seo_description',v.seo_description,'revision',v.revision,
    'content',v.content,'published_at',v.published_at
  )
  from snoozer.profiles p
  join snoozer.published_profiles root
    on root.profile_id=p.id and root.revision=p.published_revision
  join snoozer.published_profile_pages v
    on v.profile_id=root.profile_id and v.profile_revision=root.revision
  where p.username=public.resolve_public_address(p_name)
    and p.published_revision is not null
    and not snoozer.public_profile_blocked(p.id,p.owner_id)
    and v.slug=p_slug and v.is_published
  limit 1
$function$;

create or replace function public.get_published_profile_page_by_id(p_name text,p_page uuid)
returns jsonb
language sql stable security definer
set search_path = ''
as $function$
  select jsonb_build_object(
    'id',v.page_id,'slug',v.slug,'title',v.title,'nav_label',v.nav_label,
    'sort_order',v.sort_order,'show_in_nav',v.show_in_nav,
    'indexable',v.indexable,'seo_title',v.seo_title,
    'seo_description',v.seo_description,'revision',v.revision,
    'content',v.content,'published_at',v.published_at
  )
  from snoozer.profiles p
  join snoozer.published_profiles root
    on root.profile_id=p.id and root.revision=p.published_revision
  join snoozer.published_profile_pages v
    on v.profile_id=root.profile_id and v.profile_revision=root.revision
  where p.username=public.resolve_public_address(p_name)
    and p.published_revision is not null
    and not snoozer.public_profile_blocked(p.id,p.owner_id)
    and v.page_id=p_page and v.is_published
  limit 1
$function$;

create or replace function public.list_indexable_profile_page_sitemap()
returns table(username text,slug text,last_modified timestamptz)
language sql stable security definer
set search_path = ''
as $function$
  select p.username,v.slug,v.published_at
  from snoozer.profiles p
  join snoozer.published_profiles root
    on root.profile_id=p.id and root.revision=p.published_revision
  join snoozer.published_profile_pages v
    on v.profile_id=root.profile_id and v.profile_revision=root.revision
  where p.published_revision is not null
    and root.activated_at is not null
    and not snoozer.public_profile_blocked(p.id,p.owner_id)
    and snoozer.ready_profile_domain(p.id) is null
    and v.is_published and v.indexable
  order by p.username,v.slug
$function$;

-- Scoped widget reads and writes never consult draft rows: a deleted or edited
-- draft cannot alter the public widget state until a new root revision ships.
create or replace function public.get_public_guestbook_page_entries(
  p_username text,p_page uuid,p_limit integer
)
returns jsonb
language sql stable security definer
set search_path = ''
as $function$
  select coalesce(jsonb_agg(jsonb_build_object(
    'id',items.id,'displayName',items.display_name,'message',items.message,'createdAt',items.created_at
  ) order by items.created_at asc),'[]'::jsonb)
  from (
    select e.id,e.display_name,e.message,e.created_at
    from snoozer.profiles p
    join snoozer.published_profiles root on root.profile_id=p.id and root.revision=p.published_revision
    join snoozer.published_profile_pages v on v.profile_id=root.profile_id and v.profile_revision=root.revision
    join snoozer.guestbook_entries e on e.profile_id=p.id and e.page_id=p_page and e.status='approved'
    where p.username=public.resolve_public_address(p_username)
      and p.published_revision is not null
      and not snoozer.public_profile_blocked(p.id,p.owner_id)
      and v.page_id=p_page and v.is_published
      and v.content->'widgets'->'guestbook'->>'enabled'='true'
    order by e.created_at desc
    limit greatest(1,least(coalesce(p_limit,10),10))
  ) items
$function$;

create or replace function public.submit_profile_guestbook_page_entry(
  p_username text,p_page uuid,p_display_name text,p_message text,p_visitor_hash text
)
returns uuid
language plpgsql security definer
set search_path = ''
as $function$
declare
  v_profile_id uuid;
  owner_id uuid;
  widget jsonb;
  entry_id uuid;
begin
  if p_display_name is null or char_length(btrim(p_display_name)) not between 1 and 80
    or p_message is null or char_length(btrim(p_message)) not between 3 and 500
    or p_visitor_hash is null or p_visitor_hash !~ '^[0-9a-f]{64}$' then
    raise exception 'Invalid guestbook submission' using errcode='22023';
  end if;

  select p.id,p.owner_id,v.content->'widgets'->'guestbook'
    into v_profile_id,owner_id,widget
  from snoozer.profiles p
  join snoozer.published_profiles root on root.profile_id=p.id and root.revision=p.published_revision
  join snoozer.published_profile_pages v on v.profile_id=root.profile_id and v.profile_revision=root.revision
  where p.username=public.resolve_public_address(p_username)
    and p.published_revision is not null
    and not snoozer.public_profile_blocked(p.id,p.owner_id)
    and v.page_id=p_page and v.is_published;
  if v_profile_id is null or widget->>'enabled'<>'true' or widget->>'submissionsOpen'<>'true' then
    raise exception 'Guestbook is unavailable' using errcode='P2011';
  end if;

  perform pg_advisory_xact_lock(hashtextextended(v_profile_id::text||':'||p_page::text||':'||p_visitor_hash,0));
  if (select count(*) from snoozer.guestbook_entries e
      where e.profile_id=v_profile_id and e.page_id=p_page
        and e.visitor_hash=p_visitor_hash and e.created_at>now()-interval '24 hours')>=5 then
    raise exception 'Guestbook submission limit reached' using errcode='P2012';
  end if;
  if (select count(*) from snoozer.guestbook_entries e
      where e.profile_id=v_profile_id and e.page_id=p_page
        and e.created_at>now()-interval '24 hours')>=500 then
    raise exception 'Guestbook is temporarily full' using errcode='P2013';
  end if;

  with old_entries as (
    select id from snoozer.guestbook_entries
    where profile_id=v_profile_id and page_id=p_page
      and status='rejected' and created_at<now()-interval '30 days'
    order by created_at limit 100
  )
  delete from snoozer.guestbook_entries e using old_entries o where e.id=o.id;

  insert into snoozer.guestbook_entries(profile_id,page_id,display_name,message,visitor_hash)
  values(v_profile_id,p_page,btrim(p_display_name),btrim(p_message),p_visitor_hash)
  returning id into entry_id;

  if not exists(select 1 from snoozer.account_notifications
    where user_id=owner_id and kind='guestbook_message'
      and created_at>now()-interval '1 hour') then
    insert into snoozer.account_notifications(user_id,kind,title,body)
    values(owner_id,'guestbook_message','New guestbook message',
      'A visitor left a message on one of your profile pages. Review it in Studio.');
  end if;
  return entry_id;
end
$function$;

create or replace function public.get_public_poll_page_results(
  p_username text,p_page uuid,p_poll uuid,p_visitor_hash text
)
returns jsonb
language sql stable security definer
set search_path = ''
as $function$
  select case when v.content->'widgets'->'poll'->>'enabled'='true'
    and v.content->'widgets'->'poll'->>'id'=p_poll::text
    and (
      v.content->'widgets'->'poll'->>'showResultsBeforeVote'='true'
      or v.content->'widgets'->'poll'->>'open'='false'
      or (v.content->'widgets'->'poll'->>'closesAt' is not null
        and (v.content->'widgets'->'poll'->>'closesAt')::timestamptz<=now())
      or exists(select 1 from snoozer.poll_votes mine
        where mine.profile_id=p.id and mine.page_id=p_page
          and mine.poll_id=p_poll and mine.visitor_hash=p_visitor_hash)
    )
    then jsonb_build_object('pollId',p_poll,'total',coalesce(t.total,0),'counts',coalesce(t.counts,'{}'::jsonb))
    else null end
  from snoozer.profiles p
  join snoozer.published_profiles root on root.profile_id=p.id and root.revision=p.published_revision
  join snoozer.published_profile_pages v on v.profile_id=root.profile_id and v.profile_revision=root.revision
  left join lateral (
    select count(*)::integer as total,
      coalesce(jsonb_object_agg(counts.option_id::text,counts.votes),'{}'::jsonb) as counts
    from (
      select option_id,count(*)::integer as votes
      from snoozer.poll_votes
      where profile_id=p.id and page_id=p_page and poll_id=p_poll
      group by option_id
    ) counts
  ) t on true
  where p.username=public.resolve_public_address(p_username)
    and p.published_revision is not null
    and not snoozer.public_profile_blocked(p.id,p.owner_id)
    and v.page_id=p_page and v.is_published
    and v.content->'widgets'->'poll'->>'id'=p_poll::text
  limit 1
$function$;

create or replace function public.submit_public_poll_page_vote(
  p_username text,p_page uuid,p_poll uuid,p_option uuid,p_visitor_hash text
)
returns jsonb
language plpgsql security definer
set search_path = ''
as $function$
declare
  v_profile uuid;
  poll_config jsonb;
  inserted_count integer;
  total integer;
  counts jsonb;
begin
  if p_visitor_hash is null or p_visitor_hash !~ '^[0-9a-f]{64}$' then
    raise exception 'Invalid voting token' using errcode='22023';
  end if;
  select p.id,v.content->'widgets'->'poll' into v_profile,poll_config
  from snoozer.profiles p
  join snoozer.published_profiles root on root.profile_id=p.id and root.revision=p.published_revision
  join snoozer.published_profile_pages v on v.profile_id=root.profile_id and v.profile_revision=root.revision
  where p.username=public.resolve_public_address(p_username)
    and p.published_revision is not null
    and not snoozer.public_profile_blocked(p.id,p.owner_id)
    and v.page_id=p_page and v.is_published;
  if v_profile is null or poll_config is null or poll_config->>'enabled'<>'true'
    or poll_config->>'id'<>p_poll::text then
    raise exception 'Poll unavailable' using errcode='P2020';
  end if;
  if poll_config->>'open'<>'true'
    or (poll_config->>'closesAt' is not null and (poll_config->>'closesAt')::timestamptz<=now()) then
    raise exception 'Poll is closed' using errcode='P2021';
  end if;
  if not exists(select 1 from jsonb_array_elements(poll_config->'options') o where o->>'id'=p_option::text) then
    raise exception 'Invalid poll option' using errcode='22023';
  end if;

  perform pg_advisory_xact_lock(hashtextextended(p_page::text||':'||p_poll::text||':'||p_visitor_hash,0));
  insert into snoozer.poll_votes(profile_id,page_id,poll_id,option_id,visitor_hash)
  values(v_profile,p_page,p_poll,p_option,p_visitor_hash)
  on conflict do nothing;
  get diagnostics inserted_count=row_count;

  select coalesce(sum(votes),0)::integer,
    coalesce(jsonb_object_agg(option_id::text,votes),'{}'::jsonb)
  into total,counts
  from (
    select option_id,count(*)::integer as votes
    from snoozer.poll_votes
    where profile_id=v_profile and page_id=p_page and poll_id=p_poll
    group by option_id
  ) grouped;
  return jsonb_build_object('accepted',inserted_count=1,'pollId',p_poll,'total',coalesce(total,0),'counts',coalesce(counts,'{}'::jsonb));
end
$function$;

create or replace function public.get_public_profile_page_reactions(
  p_username text,p_page uuid,p_visitor_hash text
)
returns jsonb
language plpgsql stable security definer
set search_path = ''
as $function$
declare
  v_profile uuid;
  v_counts jsonb;
  v_total integer;
  v_selected text;
begin
  if p_username is null
    or (p_visitor_hash is not null and p_visitor_hash !~ '^[0-9a-f]{64}$') then
    raise exception 'Invalid reaction lookup' using errcode='22023';
  end if;

  select p.id into v_profile
  from snoozer.profiles p
  join snoozer.published_profiles root
    on root.profile_id=p.id and root.revision=p.published_revision
  join snoozer.published_profile_pages v
    on v.profile_id=root.profile_id and v.profile_revision=root.revision
  where p.username=public.resolve_public_address(p_username)
    and p.published_revision is not null
    and not snoozer.public_profile_blocked(p.id,p.owner_id)
    and v.page_id=p_page and v.is_published
    and v.content->'widgets'->'reactions'->>'enabled'='true';
  if v_profile is null then
    raise exception 'Reactions unavailable' using errcode='P2020';
  end if;

  select jsonb_build_object(
    'heart',count(*) filter(where reaction_key='heart')::integer,
    'fire',count(*) filter(where reaction_key='fire')::integer,
    'clap',count(*) filter(where reaction_key='clap')::integer,
    'sparkles',count(*) filter(where reaction_key='sparkles')::integer,
    'eyes',count(*) filter(where reaction_key='eyes')::integer
  ),count(*)::integer
  into v_counts,v_total
  from snoozer.profile_widget_reactions
  where profile_id=v_profile and page_id=p_page and reaction_key is not null;

  if p_visitor_hash is not null then
    select reaction_key into v_selected from snoozer.profile_widget_reactions
    where profile_id=v_profile and page_id=p_page and visitor_hash=p_visitor_hash;
  end if;

  return jsonb_build_object(
    'counts',coalesce(v_counts,'{}'::jsonb),
    'total',coalesce(v_total,0),
    'selected',v_selected
  );
end
$function$;

create or replace function public.set_public_profile_page_reaction(
  p_username text,p_page uuid,p_visitor_hash text,p_reaction text
)
returns jsonb
language plpgsql security definer
set search_path = ''
as $function$
declare
  v_profile uuid;
  last_change timestamptz;
begin
  if p_username is null or p_visitor_hash is null or p_visitor_hash !~ '^[0-9a-f]{64}$'
    or (p_reaction is not null and p_reaction not in ('heart','fire','clap','sparkles','eyes')) then
    raise exception 'Invalid reaction' using errcode='22023';
  end if;
  select p.id into v_profile
  from snoozer.profiles p
  join snoozer.published_profiles root on root.profile_id=p.id and root.revision=p.published_revision
  join snoozer.published_profile_pages v on v.profile_id=root.profile_id and v.profile_revision=root.revision
  where p.username=public.resolve_public_address(p_username)
    and p.published_revision is not null
    and not snoozer.public_profile_blocked(p.id,p.owner_id)
    and v.page_id=p_page and v.is_published
    and v.content->'widgets'->'reactions'->>'enabled'='true';
  if v_profile is null then raise exception 'Reactions unavailable' using errcode='P2020'; end if;

  perform pg_advisory_xact_lock(hashtextextended(v_profile::text||':'||p_page::text||':'||p_visitor_hash,0));
  select updated_at into last_change from snoozer.profile_widget_reactions
    where profile_id=v_profile and page_id=p_page and visitor_hash=p_visitor_hash;
  if found and last_change>now()-interval '10 seconds' then
    raise exception 'Reaction changes are rate limited' using errcode='P2601';
  end if;

  insert into snoozer.profile_widget_reactions(profile_id,page_id,visitor_hash,reaction_key)
  values(v_profile,p_page,p_visitor_hash,p_reaction)
  on conflict(profile_id,page_id,visitor_hash) where page_id is not null
    do update set reaction_key=excluded.reaction_key,updated_at=now();

  return public.get_public_profile_page_reactions(p_username,p_page,p_visitor_hash);
end
$function$;

-- Homepage widget rows remain in the NULL page scope.
create or replace function public.get_public_guestbook_entries(p_username text,p_limit integer default 10)
returns jsonb
language sql stable security definer
set search_path = ''
as $function$
  select coalesce(jsonb_agg(jsonb_build_object(
    'id',items.id,'displayName',items.display_name,'message',items.message,'createdAt',items.created_at
  ) order by items.created_at asc),'[]'::jsonb)
  from (
    select e.id,e.display_name,e.message,e.created_at
    from snoozer.profiles p
    join snoozer.published_profiles v on v.profile_id=p.id and v.revision=p.published_revision
    join snoozer.guestbook_entries e on e.profile_id=p.id and e.page_id is null and e.status='approved'
    where p.username=p_username and p.published_revision is not null
      and v.widgets->'guestbook'->>'enabled'='true'
    order by e.created_at desc limit greatest(1,least(coalesce(p_limit,10),10))
  ) items
$function$;

create or replace function public.submit_profile_guestbook_entry(
  p_username text,p_display_name text,p_message text,p_visitor_hash text
)
returns uuid
language plpgsql security definer
set search_path = ''
as $function$
declare v_profile_id uuid; entry_id uuid;
begin
  if p_display_name is null or char_length(btrim(p_display_name)) not between 1 and 80
    or p_message is null or char_length(btrim(p_message)) not between 3 and 500
    or p_visitor_hash is null or p_visitor_hash !~ '^[0-9a-f]{64}$' then
    raise exception 'Invalid guestbook submission' using errcode='22023';
  end if;
  select p.id into v_profile_id
  from snoozer.profiles p join snoozer.published_profiles v
    on v.profile_id=p.id and v.revision=p.published_revision
  where p.username=p_username and p.published_revision is not null
    and v.widgets->'guestbook'->>'enabled'='true'
    and v.widgets->'guestbook'->>'submissionsOpen'='true';
  if v_profile_id is null then raise exception 'Guestbook is unavailable' using errcode='P2011'; end if;
  perform pg_advisory_xact_lock(hashtextextended(v_profile_id::text||':'||p_visitor_hash,0));
  if (select count(*) from snoozer.guestbook_entries e where e.profile_id=v_profile_id and e.page_id is null
      and e.visitor_hash=p_visitor_hash and e.created_at>now()-interval '24 hours')>=5 then
    raise exception 'Guestbook submission limit reached' using errcode='P2012';
  end if;
  if (select count(*) from snoozer.guestbook_entries e where e.profile_id=v_profile_id and e.page_id is null
      and e.created_at>now()-interval '24 hours')>=500 then
    raise exception 'Guestbook is temporarily full' using errcode='P2013';
  end if;
  with old_entries as (
    select id from snoozer.guestbook_entries where profile_id=v_profile_id and page_id is null
      and status='rejected' and created_at<now()-interval '30 days'
    order by created_at limit 100
  )
  delete from snoozer.guestbook_entries e using old_entries o where e.id=o.id;
  insert into snoozer.guestbook_entries(profile_id,page_id,display_name,message,visitor_hash)
  values(v_profile_id,null,btrim(p_display_name),btrim(p_message),p_visitor_hash)
  returning id into entry_id;
  insert into snoozer.account_notifications(user_id,kind,title,body)
  select p.owner_id,'guestbook_message','New guestbook message',
    'A visitor left a message in your Guestbook. Review it in Studio.'
  from snoozer.profiles p where p.id=v_profile_id
    and not exists(select 1 from snoozer.account_notifications n
      where n.user_id=p.owner_id and n.kind='guestbook_message'
        and n.created_at>now()-interval '1 hour');
  return entry_id;
end
$function$;

create or replace function public.get_public_poll_results(
  p_username text,p_poll uuid,p_visitor_hash text
)
returns jsonb
language sql stable security definer
set search_path = ''
as $function$
  select case when v.widgets->'poll'->>'enabled'='true'
    and v.widgets->'poll'->>'id'=p_poll::text
    and (
      v.widgets->'poll'->>'showResultsBeforeVote'='true'
      or v.widgets->'poll'->>'open'='false'
      or (v.widgets->'poll'->>'closesAt' is not null and (v.widgets->'poll'->>'closesAt')::timestamptz<=now())
      or exists(select 1 from snoozer.poll_votes mine
        where mine.profile_id=p.id and mine.page_id is null and mine.poll_id=p_poll and mine.visitor_hash=p_visitor_hash)
    )
    then jsonb_build_object('pollId',p_poll,'total',coalesce(t.total,0),'counts',coalesce(t.counts,'{}'::jsonb))
    else null end
  from snoozer.profiles p join snoozer.published_profiles v
    on v.profile_id=p.id and v.revision=p.published_revision
  left join lateral (
    select count(*)::integer as total,
      coalesce(jsonb_object_agg(counts.option_id::text,counts.votes),'{}'::jsonb) as counts
    from (select option_id,count(*)::integer as votes from snoozer.poll_votes
      where profile_id=p.id and page_id is null and poll_id=p_poll group by option_id) counts
  ) t on true
  where p.username=p_username and p.published_revision is not null
$function$;

create or replace function public.submit_public_poll_vote(
  p_username text,p_poll uuid,p_option uuid,p_visitor_hash text
)
returns jsonb
language plpgsql security definer
set search_path = ''
as $function$
declare
  v_profile uuid;
  poll_config jsonb;
  inserted_count integer;
  total integer;
  counts jsonb;
begin
  if p_visitor_hash is null or p_visitor_hash !~ '^[0-9a-f]{64}$' then
    raise exception 'Invalid voting token' using errcode='22023';
  end if;
  select p.id,v.widgets->'poll' into v_profile,poll_config
  from snoozer.profiles p join snoozer.published_profiles v
    on v.profile_id=p.id and v.revision=p.published_revision
  where p.username=p_username and p.published_revision is not null;
  if v_profile is null or poll_config is null or poll_config->>'enabled'<>'true'
    or poll_config->>'id'<>p_poll::text then raise exception 'Poll unavailable' using errcode='P2020'; end if;
  if poll_config->>'open'<>'true'
    or (poll_config->>'closesAt' is not null and (poll_config->>'closesAt')::timestamptz<=now()) then
    raise exception 'Poll is closed' using errcode='P2021';
  end if;
  if not exists(select 1 from jsonb_array_elements(poll_config->'options') o where o->>'id'=p_option::text) then
    raise exception 'Invalid poll option' using errcode='22023';
  end if;
  perform pg_advisory_xact_lock(hashtextextended(p_poll::text||':'||p_visitor_hash,0));
  insert into snoozer.poll_votes(profile_id,page_id,poll_id,option_id,visitor_hash)
  values(v_profile,null,p_poll,p_option,p_visitor_hash)
  on conflict(profile_id,poll_id,visitor_hash) where page_id is null do nothing;
  get diagnostics inserted_count=row_count;
  select coalesce(sum(votes),0)::integer,
    coalesce(jsonb_object_agg(option_id::text,votes),'{}'::jsonb)
  into total,counts from (
    select option_id,count(*)::integer as votes from snoozer.poll_votes
    where profile_id=v_profile and page_id is null and poll_id=p_poll group by option_id
  ) grouped;
  return jsonb_build_object('accepted',inserted_count=1,'pollId',p_poll,'total',coalesce(total,0),'counts',coalesce(counts,'{}'::jsonb));
end
$function$;

create or replace function public.get_public_profile_reactions(
  p_username text,p_visitor_hash text default null
)
returns jsonb
language plpgsql stable security definer
set search_path = ''
as $function$
declare
  v_profile uuid;
  v_counts jsonb;
  v_total integer;
  v_selected text;
begin
  if p_username is null or p_username !~ '^[a-z][a-z0-9-]{1,28}[a-z0-9]$'
    or (p_visitor_hash is not null and p_visitor_hash !~ '^[0-9a-f]{64}$') then
    raise exception 'Invalid reaction lookup' using errcode='22023';
  end if;
  select p.id into v_profile
  from snoozer.profiles p join snoozer.published_profiles v
    on v.profile_id=p.id and v.revision=p.published_revision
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
  where profile_id=v_profile and page_id is null and reaction_key is not null;
  if p_visitor_hash is not null then
    select reaction_key into v_selected from snoozer.profile_widget_reactions
    where profile_id=v_profile and page_id is null and visitor_hash=p_visitor_hash;
  end if;
  return jsonb_build_object('counts',v_counts,'total',coalesce(v_total,0),'selected',v_selected);
end
$function$;

create or replace function public.set_public_profile_reaction(
  p_username text,p_visitor_hash text,p_reaction text
)
returns jsonb
language plpgsql security definer
set search_path = ''
as $function$
declare v_profile uuid; last_change timestamptz;
begin
  if p_username is null or p_username !~ '^[a-z][a-z0-9-]{1,28}[a-z0-9]$'
    or p_visitor_hash is null or p_visitor_hash !~ '^[0-9a-f]{64}$'
    or (p_reaction is not null and p_reaction not in ('heart','fire','clap','sparkles','eyes')) then
    raise exception 'Invalid reaction' using errcode='22023';
  end if;
  select p.id into v_profile
  from snoozer.profiles p join snoozer.published_profiles v
    on v.profile_id=p.id and v.revision=p.published_revision
  where p.username=p_username and p.published_revision is not null
    and v.widgets->'reactions'->>'enabled'='true';
  if v_profile is null then raise exception 'Reactions unavailable' using errcode='P2020'; end if;
  perform pg_advisory_xact_lock(hashtextextended(v_profile::text||':'||p_visitor_hash,0));
  select updated_at into last_change from snoozer.profile_widget_reactions
    where profile_id=v_profile and page_id is null and visitor_hash=p_visitor_hash;
  if found and last_change>now()-interval '10 seconds' then
    raise exception 'Reaction changes are rate limited' using errcode='P2601';
  end if;
  insert into snoozer.profile_widget_reactions(profile_id,page_id,visitor_hash,reaction_key)
  values(v_profile,null,p_visitor_hash,p_reaction)
  on conflict(profile_id,visitor_hash) where page_id is null
    do update set reaction_key=excluded.reaction_key,updated_at=now();
  return public.get_public_profile_reactions(p_username,p_visitor_hash);
end
$function$;

-- Guestbook reports remain reportable after a draft page has been deleted,
-- but only while the relevant immutable page snapshot is publicly live.
create or replace function public.submit_guestbook_entry_report(
  p_name text,p_entry uuid,p_category text,p_reason text
)
returns uuid
language plpgsql security definer
set search_path = ''
as $function$
declare actor uuid := snoozer.verified_user(); target uuid; report_id uuid;
begin
  if p_category not in ('spam','phishing','impersonation','harassment','malware','copyright','other')
    or length(coalesce(p_reason,'')) not between 15 and 1000 then
    raise exception 'Invalid report' using errcode='22023';
  end if;
  select p.id into target
  from snoozer.profiles p
  join snoozer.published_profiles root on root.profile_id=p.id and root.revision=p.published_revision
  join snoozer.guestbook_entries e on e.profile_id=p.id and e.id=p_entry and e.status='approved'
  where p.username=p_name and p.published_revision is not null
    and (
      (e.page_id is null and root.widgets->'guestbook'->>'enabled'='true')
      or exists(
        select 1 from snoozer.published_profile_pages v
        where v.profile_id=root.profile_id and v.profile_revision=root.revision
          and v.page_id=e.page_id and v.is_published
          and v.content->'widgets'->'guestbook'->>'enabled'='true'
      )
    );
  if target is null then raise exception 'Guestbook entry not found' using errcode='22023'; end if;
  if exists(select 1 from snoozer.profiles where id=target and owner_id=actor) then
    raise exception 'Cannot report own Guestbook entry' using errcode='42501';
  end if;
  perform pg_advisory_xact_lock(hashtextextended(actor::text,527));
  if (select count(*) from snoozer.moderation_reports
      where reporter_id=actor and created_at>now()-interval '24 hours')>=3
    or exists(select 1 from snoozer.moderation_reports
      where reporter_id=actor and guestbook_entry_id=p_entry
        and created_at>now()-interval '24 hours') then
    raise exception 'Reporting limit reached' using errcode='42901';
  end if;
  insert into snoozer.moderation_reports(reporter_id,profile_id,category,reason,guestbook_entry_id)
  values(actor,target,p_category,p_reason,p_entry) returning id into report_id;
  return report_id;
end
$function$;

-- A restore restores the page draft set from the same selected publication.
-- Its live pointer is not changed: the creator must publish the restored draft.
create or replace function public.restore_publication(
  p_profile uuid,p_revision integer,p_expected integer
)
returns void
language plpgsql security definer
set search_path = ''
as $function$
declare
  actor uuid := snoozer.verified_user();
  page_limit integer;
  link_limit integer;
  total_pages integer;
  total_links integer;
begin
  perform snoozer.restore_profile_sections_for_id(p_profile,p_revision,p_expected);

  select (effective.plan).pages_per_profile,(effective.plan).links
    into page_limit,link_limit
  from snoozer.effective_plan(actor) effective;

  select count(*)::integer+1 into total_pages
  from snoozer.published_profile_pages
  where profile_id=p_profile and profile_revision=p_revision;
  if total_pages > coalesce(page_limit,1) then
    raise exception 'Publication exceeds the current page allowance' using errcode='P1012';
  end if;

  select
    (select count(*)::integer from snoozer.published_links
      where profile_id=p_profile and revision=p_revision)
    + coalesce((
      select sum(jsonb_array_length(page.content->'links'))::integer
      from snoozer.published_profile_pages page
      where page.profile_id=p_profile and page.profile_revision=p_revision
    ),0)
  into total_links;
  if total_links > coalesce(link_limit,20) then
    raise exception 'Publication exceeds the current Links allowance' using errcode='P1004';
  end if;
  update snoozer.gallery_items set position=null
  where profile_id=p_profile and position is not null;
  with visible_items as (
    select g.id,row_number() over(order by s.position) as position
    from snoozer.published_gallery s
    join snoozer.gallery_items g on g.profile_id=s.profile_id and g.id=s.item
    where s.profile_id=p_profile and s.revision=p_revision and g.blocked_at is null
  )
  update snoozer.gallery_items g set position=v.position
  from visible_items v where g.profile_id=p_profile and g.id=v.id;

  update snoozer.profiles p
  set appearance=v.appearance,seo_title=v.seo_title,seo_description=v.seo_description,
      widgets=v.widgets,page_layout=v.page_layout,blocks=v.blocks
  from snoozer.published_profiles v
  where p.id=p_profile and v.profile_id=p_profile and v.revision=p_revision
    and p.owner_id=actor;
  if not found then raise exception 'Publication unavailable' using errcode='42501'; end if;

  delete from snoozer.profile_pages where profile_id=p_profile;
  insert into snoozer.profile_pages(
    id,profile_id,owner_id,slug,title,nav_label,sort_order,show_in_nav,indexable,
    seo_title,seo_description,content,revision,published_revision,is_published,published_at
  )
  select v.page_id,v.profile_id,actor,v.slug,v.title,v.nav_label,v.sort_order,
    v.show_in_nav,v.indexable,v.seo_title,v.seo_description,v.content,
    v.revision,null,v.is_published,null
  from snoozer.published_profile_pages v
  where v.profile_id=p_profile and v.profile_revision=p_revision
  order by v.sort_order;
end
$function$;

-- Scheduled publication calls the newest save overload, so the prepared page
-- set is stored beside the scheduled root revision and appears only on activation.
create or replace function public.schedule_publication(
  p_profile uuid,p_expected integer,p_run_at timestamptz
)
returns integer
language plpgsql security definer
set search_path = ''
as $function$
declare
  actor uuid := snoozer.verified_user();
  current snoozer.profiles;
  content jsonb;
  saved integer;
begin
  if p_run_at is null or p_run_at<=clock_timestamp()+interval '1 minute'
    or p_run_at>now()+interval '365 days' then
    raise exception 'Choose a UTC time between one minute and 365 days ahead' using errcode='22023';
  end if;
  perform pg_advisory_xact_lock(hashtextextended('profile-publication:'||actor::text,0));
  select * into current from snoozer.profiles
  where id=p_profile and owner_id=actor for update;
  if not found or current.revision is distinct from p_expected then
    raise exception 'Profile revision conflict' using errcode='40001';
  end if;
  if not coalesce((select (plan).scheduled_publishing from snoozer.effective_plan(actor)),false) then
    raise exception 'Scheduled publishing requires an eligible plan' using errcode='P1009';
  end if;

  content := snoozer.profile_draft(p_profile);

  -- Preserve the long-standing 12-argument save path: it accepts the legacy
  -- section/page-layout representation used by existing scheduled drafts.
  -- The immutable page set is captured immediately afterwards, under the same
  -- transaction and root revision, so scheduled activation remains atomic.
  saved := public.save_profile(
    p_profile,p_expected,current.display_name,current.bio,current.theme,
    current.indexable,content->'links',true,false,
    (select coalesce(jsonb_agg(jsonb_build_object('hidden',false,'locked',false)||value),'[]'::jsonb)
      from jsonb_array_elements(content->'sections')),
    current.appearance,
    jsonb_build_object('title',current.seo_title,'description',current.seo_description)
  );
  perform snoozer.snapshot_profile_pages(p_profile,actor,saved);

  update snoozer.published_profiles set activated_at=null
  where profile_id=p_profile and revision=saved;
  update snoozer.profiles set published_revision=current.published_revision where id=p_profile;

  insert into snoozer.publication_schedules(profile_id,revision,expected_live_revision,run_at,state)
  values(p_profile,saved,current.published_revision,p_run_at,'pending')
  on conflict(profile_id) do update set revision=excluded.revision,
    expected_live_revision=excluded.expected_live_revision,run_at=excluded.run_at,
    state='pending',reason=null,created_at=now(),completed_at=null;
  return saved;
end
$function$;

-- Profile-wide analytics now accepts only the homepage NULL scope. A subpage's
-- events remain independent in page tables.
create or replace function public.record_profile_page_event(
  p_username text,p_page uuid,p_event uuid,p_kind text,p_actor uuid,
  p_position integer default null,p_url text default null,
  p_source text default 'direct',p_campaign uuid default null,p_device text default 'unknown'
)
returns void
language plpgsql security definer
set search_path = ''
as $function$
declare
  target uuid;
  owner uuid;
  content jsonb;
  keep_days integer;
  utc_day date := (now() at time zone 'UTC')::date;
begin
  if p_event is null or p_page is null or p_kind not in ('view','click') then return; end if;
  if p_source not in ('direct','search','social','video','developer','email','other')
    or p_device not in ('mobile','tablet','desktop','unknown') then return; end if;

  select p.id,p.owner_id,v.content into target,owner,content
  from snoozer.profiles p
  join snoozer.published_profiles root on root.profile_id=p.id and root.revision=p.published_revision
  join snoozer.published_profile_pages v on v.profile_id=root.profile_id and v.profile_revision=root.revision
  where p.username=p_username and p.published_revision is not null
    and not snoozer.public_profile_blocked(p.id,p.owner_id)
    and v.page_id=p_page and v.is_published limit 1;
  if target is null or owner=p_actor then return; end if;

  if p_kind='click' and not exists(
    select 1 from jsonb_array_elements(coalesce(content->'links','[]'::jsonb))
      with ordinality as item(value,ordinality)
    where item.ordinality=p_position and item.value->>'url'=p_url
      and coalesce(item.value->>'hidden','false')<>'true'
  ) then return; end if;

  select (e.plan).analytics_days into keep_days from snoozer.effective_plan(owner) e;
  if keep_days is null or keep_days<=0 then return; end if;
  delete from snoozer.profile_page_view_days
  where profile_id=target and day<=utc_day-keep_days;
  insert into snoozer.profile_page_view_days(profile_id,page_id,day)
  values(target,p_page,utc_day) on conflict do nothing;
  perform 1 from snoozer.profile_page_view_days
  where profile_id=target and page_id=p_page and day=utc_day
    and case when p_kind='view' then views<10000 else clicks<10000 end for update;
  if not found then return; end if;

  insert into snoozer.profile_page_view_receipts(profile_id,page_id,day,event_id,kind)
  values(target,p_page,utc_day,p_event,p_kind) on conflict do nothing;
  if not found then return; end if;

  update snoozer.profile_page_view_days
  set views=views+case when p_kind='view' then 1 else 0 end,
      clicks=clicks+case when p_kind='click' then 1 else 0 end
  where profile_id=target and page_id=p_page and day=utc_day;

  if p_kind='view' then
    perform public.record_profile_event_with_browser(
      p_username,p_event,'view',p_actor,null,null,p_source,p_campaign,p_device,null
    );
  else
    delete from snoozer.profile_view_days where profile_id=target and day<=utc_day-keep_days;
    insert into snoozer.profile_view_days(profile_id,day) values(target,utc_day) on conflict do nothing;
    perform 1 from snoozer.profile_view_days where profile_id=target and day=utc_day and clicks<10000 for update;
    if found then
      insert into snoozer.profile_view_receipts(profile_id,day,event_id,kind)
      values(target,utc_day,p_event,'click') on conflict do nothing;
      if found then update snoozer.profile_view_days set clicks=clicks+1
        where profile_id=target and day=utc_day; end if;
    end if;
  end if;
end
$function$;

create or replace function snoozer.activate_publication_schedule(p_profile uuid)
returns text
language plpgsql
security definer
set search_path = ''
as $function$
declare
  current snoozer.profiles;
  job snoozer.publication_schedules;
  snapshot snoozer.published_profiles;
  plan snoozer.plan_versions;
  problem text;
  selected_owner uuid;
  page_count integer;
  combined_link_count integer;
begin
  select owner_id into selected_owner from snoozer.profiles where id=p_profile;
  if not found then return 'missing'; end if;
  if not pg_try_advisory_xact_lock(hashtextextended('profile-publication:' || selected_owner::text,0)) then return 'busy'; end if;
  select * into current from snoozer.profiles
    where id=p_profile and owner_id=selected_owner for update skip locked;
  if not found then return 'busy'; end if;
  select * into job from snoozer.publication_schedules where profile_id=p_profile for update;
  if not found or job.state<>'pending' then return 'missing'; end if;
  if job.run_at>now() then return 'not_due'; end if;
  if current.published_revision is distinct from job.expected_live_revision then
    update snoozer.publication_schedules
    set state='cancelled',reason='superseded',completed_at=now()
    where profile_id=p_profile;
    return 'cancelled';
  end if;

  select * into snapshot from snoozer.published_profiles
  where profile_id=p_profile and revision=job.revision;
  select (e.plan).* into plan from snoozer.effective_plan(current.owner_id) e;

  select count(*)::integer into page_count
  from snoozer.published_profile_pages
  where profile_id=p_profile and profile_revision=job.revision;
  select
    (select count(*)::integer from snoozer.published_links
      where profile_id=p_profile and revision=job.revision)
    + coalesce((
      select sum(jsonb_array_length(page.content->'links'))::integer
      from snoozer.published_profile_pages page
      where page.profile_id=p_profile and page.profile_revision=job.revision
    ),0)
  into combined_link_count;

  if snapshot.profile_id is null or snapshot.owner_id is distinct from current.owner_id then
    problem := 'snapshot_unavailable';
  elsif not exists(select 1 from auth.users where id=current.owner_id and email_confirmed_at is not null) then
    problem := 'owner_unavailable';
  elsif not coalesce(plan.scheduled_publishing,false)
    or ((snapshot.seo_title<>'' or snapshot.seo_description<>'') and not coalesce(plan.advanced_seo,false)) then
    problem := 'plan_changed';
  elsif (select count(*) from snoozer.profiles where owner_id=current.owner_id and published_revision is not null)
      +(case when current.published_revision is null then 1 else 0 end)>plan.profiles
    or (select count(*) from snoozer.published_links where profile_id=p_profile and revision=job.revision)>plan.links
    or page_count+1>plan.pages_per_profile
    or combined_link_count>plan.links then
    problem := 'quota';
  end if;

  if problem is not null then
    update snoozer.publication_schedules
    set state='blocked',reason=problem,completed_at=now()
    where profile_id=p_profile;
    return 'blocked';
  end if;

  -- The account lock was acquired before the profile lock.
  update snoozer.published_profiles
  set activated_at=coalesce(activated_at,now())
  where profile_id=p_profile and revision=job.revision;
  update snoozer.profiles
  set published_revision=job.revision,updated_at=now()
  where id=p_profile;
  update snoozer.publication_schedules
  set state='published',reason=null,completed_at=now()
  where profile_id=p_profile;
  return 'published';
end
$function$;

-- Recreate only the RPC privileges required by the browser and Studio layers.
revoke all on function public.publish_profile_page(uuid,uuid,integer),
  public.publish_profile_pages(uuid),public.unpublish_profile_page(uuid,uuid,integer),
  public.list_my_profile_pages(uuid),public.get_published_profile_page(text,text),
  public.get_published_profile_page_by_id(text,uuid),public.list_published_profile_pages(text),
  public.list_indexable_profile_page_sitemap(),
  public.get_public_guestbook_page_entries(text,uuid,integer),
  public.submit_profile_guestbook_page_entry(text,uuid,text,text,text),
  public.get_public_poll_page_results(text,uuid,uuid,text),
  public.submit_public_poll_page_vote(text,uuid,uuid,uuid,text),
  public.get_public_profile_page_reactions(text,uuid,text),
  public.set_public_profile_page_reaction(text,uuid,text,text),
  public.get_public_guestbook_entries(text,integer),
  public.submit_profile_guestbook_entry(text,text,text,text),
  public.get_public_poll_results(text,uuid,text),
  public.submit_public_poll_vote(text,uuid,uuid,text),
  public.get_public_profile_reactions(text,text),
  public.set_public_profile_reaction(text,text,text),
  public.submit_guestbook_entry_report(text,uuid,text,text),
  public.restore_publication(uuid,integer,integer),
  public.schedule_publication(uuid,integer,timestamptz)
  from public,anon,authenticated,service_role;

grant execute on function public.publish_profile_page(uuid,uuid,integer),
  public.publish_profile_pages(uuid),public.unpublish_profile_page(uuid,uuid,integer),
  public.list_my_profile_pages(uuid)
  to authenticated;
grant execute on function public.get_published_profile_page(text,text),
  public.get_published_profile_page_by_id(text,uuid),
  public.list_published_profile_pages(text),
  public.get_public_guestbook_page_entries(text,uuid,integer),
  public.get_public_poll_page_results(text,uuid,uuid,text),
  public.get_public_profile_page_reactions(text,uuid,text),
  public.get_public_guestbook_entries(text,integer),
  public.get_public_poll_results(text,uuid,text),
  public.get_public_profile_reactions(text,text)
  to service_role;
grant execute on function public.list_indexable_profile_page_sitemap() to anon,authenticated;
grant execute on function public.submit_profile_guestbook_page_entry(text,uuid,text,text,text),
  public.submit_public_poll_page_vote(text,uuid,uuid,uuid,text),
  public.set_public_profile_page_reaction(text,uuid,text,text),
  public.submit_profile_guestbook_entry(text,text,text,text),
  public.submit_public_poll_vote(text,uuid,uuid,text),
  public.set_public_profile_reaction(text,text,text)
  to service_role;
grant execute on function public.submit_guestbook_entry_report(text,uuid,text,text),
  public.restore_publication(uuid,integer,integer),
  public.schedule_publication(uuid,integer,timestamptz)
  to authenticated;

notify pgrst,'reload schema';
commit;
