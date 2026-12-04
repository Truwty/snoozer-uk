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
      item_key := 'widget:' || (item->>'kind');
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

commit;
