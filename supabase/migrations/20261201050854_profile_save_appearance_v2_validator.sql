begin;

-- Profile Designer introduced a version-two appearance validator for its four
-- additional settings, but the profile save helper still called the legacy
-- validator. That made valid Studio saves fail with SQLSTATE 22023.
-- Use the same strict v2 validator used by the profiles/theme constraints.
create or replace function snoozer.save_profile_content(
  p_profile uuid,
  p_expected integer,
  p_name text,
  p_bio text,
  p_theme text,
  p_indexable boolean,
  p_links jsonb,
  p_publish boolean,
  p_remove_avatar boolean,
  p_sections jsonb default null::jsonb,
  p_appearance jsonb default null::jsonb
)
returns integer
language plpgsql
security definer
set search_path to ''
as $function$
declare
  actor uuid := snoozer.verified_user();
  saved integer;
begin
  if p_appearance is not null and not snoozer.valid_profile_appearance_v2(p_appearance) then
    raise exception 'Invalid appearance' using errcode = '22023';
  end if;

  saved := snoozer.save_profile_sections_for_id(
    p_profile, p_expected, p_name, p_bio, p_theme,
    p_indexable, p_links, p_publish, p_remove_avatar, p_sections
  );

  if p_appearance is not null then
    update snoozer.profiles
    set appearance = nullif(p_appearance, '{"density":"balanced","corners":"soft"}'::jsonb)
    where id = p_profile;
  end if;

  if p_publish then
    update snoozer.published_profiles v
    set appearance = p.appearance
    from snoozer.profiles p
    where v.profile_id = p_profile and v.revision = saved and p.id = p_profile;

    insert into snoozer.published_gallery(owner_id, revision, position, item, profile_id)
    select actor, saved, position, id, profile_id
    from snoozer.gallery_items
    where profile_id = p_profile and position is not null;
  end if;

  return saved;
end
$function$;

-- This helper is only callable by the SECURITY DEFINER save RPC chain.
revoke all on function snoozer.save_profile_content(
  uuid, integer, text, text, text, boolean, jsonb, boolean, boolean, jsonb, jsonb
) from public, anon, authenticated, service_role;

notify pgrst, 'reload schema';
commit;

