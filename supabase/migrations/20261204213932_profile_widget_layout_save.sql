begin;

-- Extend the existing profile save contract for all twelve widget types while
-- preserving the legacy grouped marker used by older published snapshots.
create or replace function public.save_profile_without_blocks(
  p_profile uuid, p_expected integer, p_name text, p_bio text, p_theme text, p_indexable boolean,
  p_links jsonb, p_publish boolean, p_remove_avatar boolean, p_sections jsonb,
  p_appearance jsonb, p_seo jsonb, p_widgets jsonb, p_page_layout jsonb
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
  expected_links_count integer;
  expected_widgets_count integer;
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
    count(*) filter (where item->>'type'='gallery')
  into layout_section_count,layout_links_count,layout_widgets_count,layout_gallery_count
  from jsonb_array_elements(p_page_layout->'items') item;

  expected_links_count := case when coalesce(jsonb_array_length(p_links),0)>0 then 1 else 0 end;
  expected_widgets_count := case when has_widgets then 1 else 0 end;

  if exists (
      select 1 from jsonb_array_elements(p_page_layout->'items') item
      where item->>'type'='section' and (item->>'index')::integer >= section_count
    )
    or layout_section_count <> section_count
    or layout_links_count <> expected_links_count
    or layout_widgets_count <> expected_widgets_count
    or layout_gallery_count <> 0 then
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
end $$;

commit;
