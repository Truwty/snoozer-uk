begin;

-- Keep the stored page layout bounded while allowing every supported profile
-- widget to be an independently positioned item on the page canvas.
create or replace function snoozer.valid_profile_page_layout(p_value jsonb) returns boolean
language plpgsql immutable set search_path = '' as $$
declare
  item jsonb;
  item_type text;
  item_key text;
  seen text[] := array[]::text[];
begin
  if jsonb_typeof(p_value) is distinct from 'object'
    or p_value - 'version'::text - 'items'::text <> '{}'::jsonb
    or p_value->>'version' is distinct from '1'
    or jsonb_typeof(p_value->'items') is distinct from 'array'
    or jsonb_array_length(p_value->'items') > 53 then
    return false;
  end if;

  for item in select value from jsonb_array_elements(p_value->'items') loop
    if jsonb_typeof(item) is distinct from 'object' then return false; end if;
    item_type := item->>'type';
    if item_type = 'section' then
      if item - 'type'::text - 'index'::text <> '{}'
        or jsonb_typeof(item->'index') is distinct from 'number'
        or coalesce(item->>'index','') !~ '^[0-5]$' then return false; end if;
      item_key := 'section:' || (item->>'index');
    elsif item_type = 'block' then
      if item - 'type'::text - 'id'::text <> '{}'
        or jsonb_typeof(item->'id') is distinct from 'string'
        or item->>'id' !~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$' then return false; end if;
      item_key := 'block:' || lower(item->>'id');
    elsif item_type = 'widget' then
      if item - 'type'::text - 'kind'::text <> '{}'
        or jsonb_typeof(item->'kind') is distinct from 'string'
        or item->>'kind' not in (
          'guestbook','testimonials','poll','faq','tabs','updates',
          'availability','reactions','events','progress','timeline','team'
        ) then return false; end if;
      item_key := 'widget:' || item->>'kind';
    elsif item_type in ('links','widgets','gallery') then
      if item <> jsonb_build_object('type',item_type) then return false; end if;
      item_key := item_type;
    else
      return false;
    end if;

    if item_key = any(seen) then return false; end if;
    seen := array_append(seen,item_key);
  end loop;

  return true;
exception when others then
  return false;
end $$;
revoke execute on function snoozer.valid_profile_page_layout(jsonb)
  from public, anon, authenticated, service_role;

-- Keep the historic 'widgets' marker for older clients, while validating the
-- independent widget items sent by the new full-page drag-and-drop canvas.
create or replace function public.save_profile_without_blocks(
  p_profile uuid,
  p_expected integer,
  p_name text,
  p_bio text,
  p_theme text,
  p_indexable boolean,
  p_links jsonb,
  p_publish boolean,
  p_remove_avatar boolean,
  p_sections jsonb,
  p_appearance jsonb,
  p_seo jsonb,
  p_widgets jsonb,
  p_page_layout jsonb
) returns integer
language plpgsql security definer set search_path = '' as $$
declare
  actor uuid := snoozer.verified_user();
  saved integer;
  section_count integer;
  has_widgets boolean;
  layout_section_count integer;
  layout_links_count integer;
  layout_widgets_count integer;
  layout_gallery_count integer;
  layout_widget_count integer;
  expected_links_count integer;
  expected_widgets_count integer;
  expected_widget_count integer;
begin
  if not snoozer.valid_profile_page_layout(p_page_layout) then
    raise exception 'Invalid profile page layout' using errcode = '22023';
  end if;

  section_count := coalesce(jsonb_array_length(p_sections),0);
  has_widgets := coalesce(p_widgets->'guestbook'->>'enabled'='true',false)
    or coalesce(p_widgets->'testimonials'->>'enabled'='true',false)
    or coalesce(p_widgets->'poll'->>'enabled'='true',false)
    or coalesce(p_widgets->'faq'->>'enabled'='true',false)
    or coalesce(p_widgets->'tabs'->>'enabled'='true',false)
    or coalesce(p_widgets->'updates'->>'enabled'='true',false)
    or coalesce(p_widgets->'availability'->>'enabled'='true',false)
    or coalesce(p_widgets->'reactions'->>'enabled'='true',false)
    or coalesce(p_widgets->'events'->>'enabled'='true',false)
    or coalesce(p_widgets->'progress'->>'enabled'='true',false)
    or coalesce(p_widgets->'timeline'->>'enabled'='true',false)
    or coalesce(p_widgets->'team'->>'enabled'='true',false);

  select
    count(*) filter (where item->>'type'='section'),
    count(*) filter (where item->>'type'='links'),
    count(*) filter (where item->>'type'='widgets'),
    count(*) filter (where item->>'type'='gallery'),
    count(*) filter (where item->>'type'='widget')
  into layout_section_count,layout_links_count,layout_widgets_count,layout_gallery_count,layout_widget_count
  from jsonb_array_elements(p_page_layout->'items') item;

  expected_links_count := case when coalesce(jsonb_array_length(p_links),0)>0 then 1 else 0 end;
  expected_widgets_count := case when has_widgets then 1 else 0 end;

  select count(*) into expected_widget_count
  from unnest(array[
    'guestbook','testimonials','poll','faq','tabs','updates',
    'availability','reactions','events','progress','timeline','team'
  ]::text[]) as widget_kind
  where coalesce(p_widgets->widget_kind->>'enabled','false')='true';

  if exists (
      select 1 from jsonb_array_elements(p_page_layout->'items') item
      where item->>'type'='section' and (item->>'index')::integer >= section_count
    )
    or layout_section_count <> section_count
    or layout_links_count <> expected_links_count
    or layout_widgets_count <> expected_widgets_count
    or layout_gallery_count <> 0
    or (layout_widget_count <> expected_widget_count
        and not (layout_widget_count=0 and expected_widgets_count=1))
    or exists (
      select 1 from jsonb_array_elements(p_page_layout->'items') item
      where item->>'type'='widget'
        and coalesce(p_widgets->(item->>'kind')->>'enabled','false') <> 'true'
    ) then
    raise exception 'Page layout does not match profile content' using errcode='22023';
  end if;

  update snoozer.profiles set page_layout=p_page_layout
  where id=p_profile and owner_id=actor and revision=p_expected;
  if not found then raise exception 'Profile revision conflict' using errcode='40001'; end if;

  saved := public.save_profile_without_page_layout(
    p_profile,p_expected,p_name,p_bio,p_theme,p_indexable,p_links,p_publish,p_remove_avatar,
    p_sections,p_appearance,p_seo,p_widgets
  );
  return saved;
end $function$;

commit;
