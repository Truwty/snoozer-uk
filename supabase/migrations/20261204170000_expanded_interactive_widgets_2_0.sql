begin;

-- Widget V3: retain the exact V2 validator for old drafts/publications and
-- add a strict V3 validator for the four new modules and internal canvas layout.
alter function snoozer.valid_profile_widgets(jsonb) rename to valid_profile_widgets_v2;

create function snoozer.valid_profile_widgets(p_value jsonb) returns boolean
language plpgsql immutable security definer set search_path = '' as $
declare item jsonb;
declare entry record;
declare base_value jsonb;
declare base_order jsonb;
declare entry_count integer;
declare unique_count integer;
declare target_time timestamptz;
begin
  if jsonb_typeof(p_value) is distinct from 'object' or pg_column_size(p_value) > 65536 then
    raise notice 'V3 validator rejected root object or size'; return false;
  end if;

  -- Version 1 and 2 payloads continue through the existing audited validator.
  if p_value->>'version' in ('1','2') then
    return snoozer.valid_profile_widgets_v2(p_value);
  end if;

  if p_value->>'version' is distinct from '3'
    or p_value - array['version','order','guestbook','testimonials','poll','faq','tabs','updates','availability','reactions','presentation','events','progress','timeline','team','layout'] <> '{}'::jsonb
    or jsonb_typeof(p_value->'order') is distinct from 'array'
    or jsonb_array_length(p_value->'order') <> 12 then
    raise notice 'V3 validator rejected version or top-level shape'; return false;
  end if;

  select count(*), count(distinct value) into entry_count, unique_count
  from jsonb_array_elements_text(p_value->'order');
  if entry_count <> 12 or unique_count <> 12 or exists (
    select 1 from jsonb_array_elements_text(p_value->'order') x(value)
    where x.value not in ('guestbook','testimonials','poll','faq','tabs','updates','availability','reactions','events','progress','timeline','team')
  ) then raise notice 'V3 validator rejected widget order'; return false; end if;

  -- Validate the original eight widget structures with the unchanged V2 rules.
  select coalesce(jsonb_agg(to_jsonb(x.value) order by x.ordinality), '[]'::jsonb) into base_order
  from jsonb_array_elements_text(p_value->'order') with ordinality x(value, ordinality)
  where x.value in ('guestbook','testimonials','poll','faq','tabs','updates','availability','reactions');
  base_value := p_value - array['events','progress','timeline','team','layout'];
  base_value := jsonb_set(base_value, '{version}', '2'::jsonb, false);
  base_value := jsonb_set(base_value, '{order}', base_order, false);
  if not snoozer.valid_profile_widgets_v2(base_value) then raise notice 'V3 validator rejected V2 base projection'; return false; end if;

  -- Events & Schedule: maximum eight creator-provided events.
  if (p_value->'events') - array['enabled','heading','items','presentation'] <> '{}'::jsonb
    or jsonb_typeof(p_value->'events'->'enabled') is distinct from 'boolean'
    or jsonb_typeof(p_value->'events'->'heading') is distinct from 'string'
    or char_length(btrim(p_value->'events'->>'heading')) not between 1 and 80
    or jsonb_typeof(p_value->'events'->'items') is distinct from 'array'
    or jsonb_array_length(p_value->'events'->'items') > 8
    or jsonb_typeof(p_value->'events'->'presentation') is distinct from 'string'
    or p_value->'events'->>'presentation' not in ('list','cards')
    or ((p_value->'events'->>'enabled')::boolean and jsonb_array_length(p_value->'events'->'items') = 0) then
    raise notice 'V3 validator rejected events section'; return false;
  end if;
  for item in select value from jsonb_array_elements(p_value->'events'->'items') loop
    if jsonb_typeof(item) is distinct from 'object'
      or item - array['id','title','description','startsAt','timezone','location','url'] <> '{}'::jsonb
      or coalesce(item->>'id','') !~ '^[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[1-8][0-9a-fA-F]{3}-[89abAB][0-9a-fA-F]{3}-[0-9a-fA-F]{12}$'
      or jsonb_typeof(item->'title') is distinct from 'string' or char_length(btrim(item->>'title')) not between 1 and 80
      or jsonb_typeof(item->'description') is distinct from 'string' or char_length(item->>'description') > 240
      or jsonb_typeof(item->'startsAt') is distinct from 'string'
      or (item->>'startsAt') !~ '^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}(:\d{2}(\.\d{1,6})?)?(Z|[+-]\d{2}:\d{2})$'
      or jsonb_typeof(item->'timezone') is distinct from 'string' or char_length(btrim(item->>'timezone')) not between 1 and 80
      or char_length(btrim(item->>'timezone')) not between 1 and 80
      or jsonb_typeof(item->'location') is distinct from 'string' or char_length(item->>'location') > 120
      or (item ? 'url' and (jsonb_typeof(item->'url') is distinct from 'string' or char_length(item->>'url') > 2048 or item->>'url' !~* '^https?://[^[:space:]]+
    end if;
    begin target_time := (item->>'startsAt')::timestamptz; exception when others then return false; end;
  end loop;
  select count(*), count(distinct value->>'id') into entry_count, unique_count from jsonb_array_elements(p_value->'events'->'items');
  if entry_count <> unique_count then raise notice 'V3 validator rejected duplicate item identifiers'; return false; end if;

  -- Project Progress: bounded numeric values and a non-zero target.
  if (p_value->'progress') - array['enabled','heading','items','presentation'] <> '{}'::jsonb
    or jsonb_typeof(p_value->'progress'->'enabled') is distinct from 'boolean'
    or jsonb_typeof(p_value->'progress'->'heading') is distinct from 'string'
    or char_length(btrim(p_value->'progress'->>'heading')) not between 1 and 80
    or jsonb_typeof(p_value->'progress'->'items') is distinct from 'array'
    or jsonb_array_length(p_value->'progress'->'items') > 4
    or jsonb_typeof(p_value->'progress'->'presentation') is distinct from 'string'
    or p_value->'progress'->>'presentation' not in ('bar','ring','number')
    or ((p_value->'progress'->>'enabled')::boolean and jsonb_array_length(p_value->'progress'->'items') = 0) then
    raise notice 'V3 validator rejected progress section'; return false;
  end if;
  for item in select value from jsonb_array_elements(p_value->'progress'->'items') loop
    if jsonb_typeof(item) is distinct from 'object'
      or item - array['id','title','description','current','target','unit'] <> '{}'::jsonb
      or coalesce(item->>'id','') !~ '^[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[1-8][0-9a-fA-F]{3}-[89abAB][0-9a-fA-F]{3}-[0-9a-fA-F]{12}$'
      or jsonb_typeof(item->'title') is distinct from 'string' or char_length(btrim(item->>'title')) not between 1 and 80
      or jsonb_typeof(item->'description') is distinct from 'string' or char_length(item->>'description') > 160
      or jsonb_typeof(item->'current') is distinct from 'number' or (item->>'current')::numeric < 0 or (item->>'current')::numeric > 1000000000
      or jsonb_typeof(item->'target') is distinct from 'number' or (item->>'target')::numeric <= 0 or (item->>'target')::numeric > 1000000000
      or jsonb_typeof(item->'unit') is distinct from 'string' or char_length(item->>'unit') > 20 then
      raise notice 'V3 validator rejected progress item'; return false;
    end if;
  end loop;
  select count(*), count(distinct value->>'id') into entry_count, unique_count from jsonb_array_elements(p_value->'progress'->'items');
  if entry_count <> unique_count then return false; end if;

  -- Milestone Timeline: at most twelve dated milestones.
  if (p_value->'timeline') - array['enabled','heading','items','presentation'] <> '{}'::jsonb
    or jsonb_typeof(p_value->'timeline'->'enabled') is distinct from 'boolean'
    or jsonb_typeof(p_value->'timeline'->'heading') is distinct from 'string'
    or char_length(btrim(p_value->'timeline'->>'heading')) not between 1 and 80
    or jsonb_typeof(p_value->'timeline'->'items') is distinct from 'array'
    or jsonb_array_length(p_value->'timeline'->'items') > 12
    or jsonb_typeof(p_value->'timeline'->'presentation') is distinct from 'string'
    or p_value->'timeline'->>'presentation' not in ('vertical','horizontal')
    or ((p_value->'timeline'->>'enabled')::boolean and jsonb_array_length(p_value->'timeline'->'items') = 0) then
    raise notice 'V3 validator rejected timeline section'; return false;
  end if;
  for item in select value from jsonb_array_elements(p_value->'timeline'->'items') loop
    if jsonb_typeof(item) is distinct from 'object'
      or item - array['id','title','description','at','status'] <> '{}'::jsonb
      or coalesce(item->>'id','') !~ '^[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[1-8][0-9a-fA-F]{3}-[89abAB][0-9a-fA-F]{3}-[0-9a-fA-F]{12}$'
      or jsonb_typeof(item->'title') is distinct from 'string' or char_length(btrim(item->>'title')) not between 1 and 80
      or jsonb_typeof(item->'description') is distinct from 'string' or char_length(item->>'description') > 240
      or jsonb_typeof(item->'at') is distinct from 'string'
      or (item->>'at') !~ '^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}(:\d{2}(\.\d{1,6})?)?(Z|[+-]\d{2}:\d{2})$'
      or jsonb_typeof(item->'status') is distinct from 'string'
      or item->>'status' not in ('completed','in_progress','upcoming') then
      raise notice 'V3 validator rejected timeline item'; return false;
    end if;
    begin target_time := (item->>'at')::timestamptz; exception when others then return false; end;
  end loop;
  select count(*), count(distinct value->>'id') into entry_count, unique_count from jsonb_array_elements(p_value->'timeline'->'items');
  if entry_count <> unique_count then return false; end if;

  -- Team & Credits: plain-text names/roles with optional safe profile links.
  if (p_value->'team') - array['enabled','heading','items','presentation'] <> '{}'::jsonb
    or jsonb_typeof(p_value->'team'->'enabled') is distinct from 'boolean'
    or jsonb_typeof(p_value->'team'->'heading') is distinct from 'string'
    or char_length(btrim(p_value->'team'->>'heading')) not between 1 and 80
    or jsonb_typeof(p_value->'team'->'items') is distinct from 'array'
    or jsonb_array_length(p_value->'team'->'items') > 6
    or jsonb_typeof(p_value->'team'->'presentation') is distinct from 'string'
    or p_value->'team'->>'presentation' not in ('grid','list','compact')
    or ((p_value->'team'->>'enabled')::boolean and jsonb_array_length(p_value->'team'->'items') = 0) then
    raise notice 'V3 validator rejected team section'; return false;
  end if;
  for item in select value from jsonb_array_elements(p_value->'team'->'items') loop
    if jsonb_typeof(item) is distinct from 'object'
      or item - array['id','name','role','url'] <> '{}'::jsonb
      or coalesce(item->>'id','') !~ '^[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[1-8][0-9a-fA-F]{3}-[89abAB][0-9a-fA-F]{3}-[0-9a-fA-F]{12}$'
      or jsonb_typeof(item->'name') is distinct from 'string' or char_length(btrim(item->>'name')) not between 1 and 80
      or jsonb_typeof(item->'role') is distinct from 'string' or char_length(btrim(item->>'role')) not between 1 and 80
      or (item ? 'url' and (jsonb_typeof(item->'url') is distinct from 'string' or char_length(item->>'url') > 2048 or item->>'url' !~* '^https?://[^[:space:]]+
    end if;
  end loop;
  select count(*), count(distinct value->>'id') into entry_count, unique_count from jsonb_array_elements(p_value->'team'->'items');
  if entry_count <> unique_count then return false; end if;

  -- Layout is an exact allow-list with one width and alignment per widget.
  if (p_value->'layout') - array['preset','spacing','widths','alignments'] <> '{}'::jsonb
    or jsonb_typeof(p_value->'layout'->'preset') is distinct from 'string'
    or p_value->'layout'->>'preset' not in ('stacked','split','grid','editorial','compact')
    or jsonb_typeof(p_value->'layout'->'spacing') is distinct from 'string'
    or p_value->'layout'->>'spacing' not in ('compact','balanced','spacious')
    or jsonb_typeof(p_value->'layout'->'widths') is distinct from 'object'
    or (select count(*) from jsonb_object_keys(p_value->'layout'->'widths')) <> 12
    or p_value->'layout'->'widths' - array['guestbook','testimonials','poll','faq','tabs','updates','availability','reactions','events','progress','timeline','team'] <> '{}'::jsonb
    or jsonb_typeof(p_value->'layout'->'alignments') is distinct from 'object'
    or (select count(*) from jsonb_object_keys(p_value->'layout'->'alignments')) <> 12
    or p_value->'layout'->'alignments' - array['guestbook','testimonials','poll','faq','tabs','updates','availability','reactions','events','progress','timeline','team'] <> '{}'::jsonb then
    raise notice 'V3 validator rejected layout shape'; return false;
  end if;
  for entry in select key, value from jsonb_each(p_value->'layout'->'widths') loop
    if jsonb_typeof(entry.value) is distinct from 'string' or entry.value not in ('"full"'::jsonb,'"half"'::jsonb,'"third"'::jsonb) then raise notice 'V3 validator rejected width % value %', entry.key, entry.value; return false; end if;
  end loop;
  for entry in select key, value from jsonb_each(p_value->'layout'->'alignments') loop
    if jsonb_typeof(entry.value) is distinct from 'string' or entry.value not in ('"left"'::jsonb,'"center"'::jsonb,'"right"'::jsonb) then raise notice 'V3 validator rejected alignment % value %', entry.key, entry.value; return false; end if;
  end loop;

  return true;
exception when others then
  raise notice 'V3 validator exception: %', SQLERRM;
  return false;
end $$;
)) then
      raise notice 'V3 validator rejected event item'; return false;
    end if;
    begin target_time := (item->>'startsAt')::timestamptz; exception when others then return false; end;
  end loop;
  select count(*), count(distinct value->>'id') into entry_count, unique_count from jsonb_array_elements(p_value->'events'->'items');
  if entry_count <> unique_count then return false; end if;

  -- Project Progress: bounded numeric values and a non-zero target.
  if (p_value->'progress') - array['enabled','heading','items','presentation'] <> '{}'::jsonb
    or jsonb_typeof(p_value->'progress'->'enabled') is distinct from 'boolean'
    or jsonb_typeof(p_value->'progress'->'heading') is distinct from 'string'
    or char_length(btrim(p_value->'progress'->>'heading')) not between 1 and 80
    or jsonb_typeof(p_value->'progress'->'items') is distinct from 'array'
    or jsonb_array_length(p_value->'progress'->'items') > 4
    or jsonb_typeof(p_value->'progress'->'presentation') is distinct from 'string'
    or p_value->'progress'->>'presentation' not in ('bar','ring','number')
    or ((p_value->'progress'->>'enabled')::boolean and jsonb_array_length(p_value->'progress'->'items') = 0) then
    return false;
  end if;
  for item in select value from jsonb_array_elements(p_value->'progress'->'items') loop
    if jsonb_typeof(item) is distinct from 'object'
      or item - array['id','title','description','current','target','unit'] <> '{}'::jsonb
      or coalesce(item->>'id','') !~ '^[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[1-8][0-9a-fA-F]{3}-[89abAB][0-9a-fA-F]{3}-[0-9a-fA-F]{12}$'
      or jsonb_typeof(item->'title') is distinct from 'string' or char_length(btrim(item->>'title')) not between 1 and 80
      or jsonb_typeof(item->'description') is distinct from 'string' or char_length(item->>'description') > 160
      or jsonb_typeof(item->'current') is distinct from 'number' or (item->>'current')::numeric < 0 or (item->>'current')::numeric > 1000000000
      or jsonb_typeof(item->'target') is distinct from 'number' or (item->>'target')::numeric <= 0 or (item->>'target')::numeric > 1000000000
      or jsonb_typeof(item->'unit') is distinct from 'string' or char_length(item->>'unit') > 20 then
      return false;
    end if;
  end loop;
  select count(*), count(distinct value->>'id') into entry_count, unique_count from jsonb_array_elements(p_value->'progress'->'items');
  if entry_count <> unique_count then return false; end if;

  -- Milestone Timeline: at most twelve dated milestones.
  if (p_value->'timeline') - array['enabled','heading','items','presentation'] <> '{}'::jsonb
    or jsonb_typeof(p_value->'timeline'->'enabled') is distinct from 'boolean'
    or jsonb_typeof(p_value->'timeline'->'heading') is distinct from 'string'
    or char_length(btrim(p_value->'timeline'->>'heading')) not between 1 and 80
    or jsonb_typeof(p_value->'timeline'->'items') is distinct from 'array'
    or jsonb_array_length(p_value->'timeline'->'items') > 12
    or jsonb_typeof(p_value->'timeline'->'presentation') is distinct from 'string'
    or p_value->'timeline'->>'presentation' not in ('vertical','horizontal')
    or ((p_value->'timeline'->>'enabled')::boolean and jsonb_array_length(p_value->'timeline'->'items') = 0) then
    return false;
  end if;
  for item in select value from jsonb_array_elements(p_value->'timeline'->'items') loop
    if jsonb_typeof(item) is distinct from 'object'
      or item - array['id','title','description','at','status'] <> '{}'::jsonb
      or coalesce(item->>'id','') !~ '^[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[1-8][0-9a-fA-F]{3}-[89abAB][0-9a-fA-F]{3}-[0-9a-fA-F]{12}$'
      or jsonb_typeof(item->'title') is distinct from 'string' or char_length(btrim(item->>'title')) not between 1 and 80
      or jsonb_typeof(item->'description') is distinct from 'string' or char_length(item->>'description') > 240
      or jsonb_typeof(item->'at') is distinct from 'string'
      or (item->>'at') !~ '^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}(:\d{2}(\.\d{1,6})?)?(Z|[+-]\d{2}:\d{2})$'
      or jsonb_typeof(item->'status') is distinct from 'string'
      or item->>'status' not in ('completed','in_progress','upcoming') then
      return false;
    end if;
    begin target_time := (item->>'at')::timestamptz; exception when others then return false; end;
  end loop;
  select count(*), count(distinct value->>'id') into entry_count, unique_count from jsonb_array_elements(p_value->'timeline'->'items');
  if entry_count <> unique_count then return false; end if;

  -- Team & Credits: plain-text names/roles with optional safe profile links.
  if (p_value->'team') - array['enabled','heading','items','presentation'] <> '{}'::jsonb
    or jsonb_typeof(p_value->'team'->'enabled') is distinct from 'boolean'
    or jsonb_typeof(p_value->'team'->'heading') is distinct from 'string'
    or char_length(btrim(p_value->'team'->>'heading')) not between 1 and 80
    or jsonb_typeof(p_value->'team'->'items') is distinct from 'array'
    or jsonb_array_length(p_value->'team'->'items') > 6
    or jsonb_typeof(p_value->'team'->'presentation') is distinct from 'string'
    or p_value->'team'->>'presentation' not in ('grid','list','compact')
    or ((p_value->'team'->>'enabled')::boolean and jsonb_array_length(p_value->'team'->'items') = 0) then
    return false;
  end if;
  for item in select value from jsonb_array_elements(p_value->'team'->'items') loop
    if jsonb_typeof(item) is distinct from 'object'
      or item - array['id','name','role','url'] <> '{}'::jsonb
      or coalesce(item->>'id','') !~ '^[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[1-8][0-9a-fA-F]{3}-[89abAB][0-9a-fA-F]{3}-[0-9a-fA-F]{12}$'
      or jsonb_typeof(item->'name') is distinct from 'string' or char_length(btrim(item->>'name')) not between 1 and 80
      or jsonb_typeof(item->'role') is distinct from 'string' or char_length(btrim(item->>'role')) not between 1 and 80
      or (item ? 'url' and (jsonb_typeof(item->'url') is distinct from 'string' or char_length(item->>'url') > 2048 or item->>'url' !~* '^https?://[^[:space:]]+$')) then
      return false;
    end if;
  end loop;
  select count(*), count(distinct value->>'id') into entry_count, unique_count from jsonb_array_elements(p_value->'team'->'items');
  if entry_count <> unique_count then return false; end if;

  -- Layout is an exact allow-list with one width and alignment per widget.
  if (p_value->'layout') - array['preset','spacing','widths','alignments'] <> '{}'::jsonb
    or jsonb_typeof(p_value->'layout'->'preset') is distinct from 'string'
    or p_value->'layout'->>'preset' not in ('stacked','split','grid','editorial','compact')
    or jsonb_typeof(p_value->'layout'->'spacing') is distinct from 'string'
    or p_value->'layout'->>'spacing' not in ('compact','balanced','spacious')
    or jsonb_typeof(p_value->'layout'->'widths') is distinct from 'object'
    or (select count(*) from jsonb_object_keys(p_value->'layout'->'widths')) <> 12
    or p_value->'layout'->'widths' - array['guestbook','testimonials','poll','faq','tabs','updates','availability','reactions','events','progress','timeline','team'] <> '{}'::jsonb
    or jsonb_typeof(p_value->'layout'->'alignments') is distinct from 'object'
    or (select count(*) from jsonb_object_keys(p_value->'layout'->'alignments')) <> 12
    or p_value->'layout'->'alignments' - array['guestbook','testimonials','poll','faq','tabs','updates','availability','reactions','events','progress','timeline','team'] <> '{}'::jsonb then
    return false;
  end if;
  for entry in select key, value from jsonb_each(p_value->'layout'->'widths') loop
    if jsonb_typeof(entry.value) is distinct from 'string' or entry.value not in ('"full"'::jsonb,'"half"'::jsonb,'"third"'::jsonb) then return false; end if;
  end loop;
  for entry in select key, value from jsonb_each(p_value->'layout'->'alignments') loop
    if jsonb_typeof(entry.value) is distinct from 'string' or entry.value not in ('"left"'::jsonb,'"center"'::jsonb,'"right"'::jsonb) then return false; end if;
  end loop;

  return true;
exception when others then
  return false;
end $$;
)) then
      raise notice 'V3 validator rejected team item'; return false;
    end if;
  end loop;
  select count(*), count(distinct value->>'id') into entry_count, unique_count from jsonb_array_elements(p_value->'team'->'items');
  if entry_count <> unique_count then return false; end if;

  -- Layout is an exact allow-list with one width and alignment per widget.
  if (p_value->'layout') - array['preset','spacing','widths','alignments'] <> '{}'::jsonb
    or jsonb_typeof(p_value->'layout'->'preset') is distinct from 'string'
    or p_value->'layout'->>'preset' not in ('stacked','split','grid','editorial','compact')
    or jsonb_typeof(p_value->'layout'->'spacing') is distinct from 'string'
    or p_value->'layout'->>'spacing' not in ('compact','balanced','spacious')
    or jsonb_typeof(p_value->'layout'->'widths') is distinct from 'object'
    or (select count(*) from jsonb_object_keys(p_value->'layout'->'widths')) <> 12
    or p_value->'layout'->'widths' - array['guestbook','testimonials','poll','faq','tabs','updates','availability','reactions','events','progress','timeline','team'] <> '{}'::jsonb
    or jsonb_typeof(p_value->'layout'->'alignments') is distinct from 'object'
    or (select count(*) from jsonb_object_keys(p_value->'layout'->'alignments')) <> 12
    or p_value->'layout'->'alignments' - array['guestbook','testimonials','poll','faq','tabs','updates','availability','reactions','events','progress','timeline','team'] <> '{}'::jsonb then
    return false;
  end if;
  for entry in select key, value from jsonb_each(p_value->'layout'->'widths') loop
    if jsonb_typeof(entry.value) is distinct from 'string' or entry.value not in ('"full"'::jsonb,'"half"'::jsonb,'"third"'::jsonb) then return false; end if;
  end loop;
  for entry in select key, value from jsonb_each(p_value->'layout'->'alignments') loop
    if jsonb_typeof(entry.value) is distinct from 'string' or entry.value not in ('"left"'::jsonb,'"center"'::jsonb,'"right"'::jsonb) then return false; end if;
  end loop;

  return true;
exception when others then
  return false;
end $$;
)) then
      raise notice 'V3 validator rejected event item'; return false;
    end if;
    begin target_time := (item->>'startsAt')::timestamptz; exception when others then return false; end;
  end loop;
  select count(*), count(distinct value->>'id') into entry_count, unique_count from jsonb_array_elements(p_value->'events'->'items');
  if entry_count <> unique_count then return false; end if;

  -- Project Progress: bounded numeric values and a non-zero target.
  if (p_value->'progress') - array['enabled','heading','items','presentation'] <> '{}'::jsonb
    or jsonb_typeof(p_value->'progress'->'enabled') is distinct from 'boolean'
    or jsonb_typeof(p_value->'progress'->'heading') is distinct from 'string'
    or char_length(btrim(p_value->'progress'->>'heading')) not between 1 and 80
    or jsonb_typeof(p_value->'progress'->'items') is distinct from 'array'
    or jsonb_array_length(p_value->'progress'->'items') > 4
    or jsonb_typeof(p_value->'progress'->'presentation') is distinct from 'string'
    or p_value->'progress'->>'presentation' not in ('bar','ring','number')
    or ((p_value->'progress'->>'enabled')::boolean and jsonb_array_length(p_value->'progress'->'items') = 0) then
    return false;
  end if;
  for item in select value from jsonb_array_elements(p_value->'progress'->'items') loop
    if jsonb_typeof(item) is distinct from 'object'
      or item - array['id','title','description','current','target','unit'] <> '{}'::jsonb
      or coalesce(item->>'id','') !~ '^[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[1-8][0-9a-fA-F]{3}-[89abAB][0-9a-fA-F]{3}-[0-9a-fA-F]{12}$'
      or jsonb_typeof(item->'title') is distinct from 'string' or char_length(btrim(item->>'title')) not between 1 and 80
      or jsonb_typeof(item->'description') is distinct from 'string' or char_length(item->>'description') > 160
      or jsonb_typeof(item->'current') is distinct from 'number' or (item->>'current')::numeric < 0 or (item->>'current')::numeric > 1000000000
      or jsonb_typeof(item->'target') is distinct from 'number' or (item->>'target')::numeric <= 0 or (item->>'target')::numeric > 1000000000
      or jsonb_typeof(item->'unit') is distinct from 'string' or char_length(item->>'unit') > 20 then
      return false;
    end if;
  end loop;
  select count(*), count(distinct value->>'id') into entry_count, unique_count from jsonb_array_elements(p_value->'progress'->'items');
  if entry_count <> unique_count then return false; end if;

  -- Milestone Timeline: at most twelve dated milestones.
  if (p_value->'timeline') - array['enabled','heading','items','presentation'] <> '{}'::jsonb
    or jsonb_typeof(p_value->'timeline'->'enabled') is distinct from 'boolean'
    or jsonb_typeof(p_value->'timeline'->'heading') is distinct from 'string'
    or char_length(btrim(p_value->'timeline'->>'heading')) not between 1 and 80
    or jsonb_typeof(p_value->'timeline'->'items') is distinct from 'array'
    or jsonb_array_length(p_value->'timeline'->'items') > 12
    or jsonb_typeof(p_value->'timeline'->'presentation') is distinct from 'string'
    or p_value->'timeline'->>'presentation' not in ('vertical','horizontal')
    or ((p_value->'timeline'->>'enabled')::boolean and jsonb_array_length(p_value->'timeline'->'items') = 0) then
    return false;
  end if;
  for item in select value from jsonb_array_elements(p_value->'timeline'->'items') loop
    if jsonb_typeof(item) is distinct from 'object'
      or item - array['id','title','description','at','status'] <> '{}'::jsonb
      or coalesce(item->>'id','') !~ '^[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[1-8][0-9a-fA-F]{3}-[89abAB][0-9a-fA-F]{3}-[0-9a-fA-F]{12}$'
      or jsonb_typeof(item->'title') is distinct from 'string' or char_length(btrim(item->>'title')) not between 1 and 80
      or jsonb_typeof(item->'description') is distinct from 'string' or char_length(item->>'description') > 240
      or jsonb_typeof(item->'at') is distinct from 'string'
      or (item->>'at') !~ '^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}(:\d{2}(\.\d{1,6})?)?(Z|[+-]\d{2}:\d{2})$'
      or jsonb_typeof(item->'status') is distinct from 'string'
      or item->>'status' not in ('completed','in_progress','upcoming') then
      return false;
    end if;
    begin target_time := (item->>'at')::timestamptz; exception when others then return false; end;
  end loop;
  select count(*), count(distinct value->>'id') into entry_count, unique_count from jsonb_array_elements(p_value->'timeline'->'items');
  if entry_count <> unique_count then return false; end if;

  -- Team & Credits: plain-text names/roles with optional safe profile links.
  if (p_value->'team') - array['enabled','heading','items','presentation'] <> '{}'::jsonb
    or jsonb_typeof(p_value->'team'->'enabled') is distinct from 'boolean'
    or jsonb_typeof(p_value->'team'->'heading') is distinct from 'string'
    or char_length(btrim(p_value->'team'->>'heading')) not between 1 and 80
    or jsonb_typeof(p_value->'team'->'items') is distinct from 'array'
    or jsonb_array_length(p_value->'team'->'items') > 6
    or jsonb_typeof(p_value->'team'->'presentation') is distinct from 'string'
    or p_value->'team'->>'presentation' not in ('grid','list','compact')
    or ((p_value->'team'->>'enabled')::boolean and jsonb_array_length(p_value->'team'->'items') = 0) then
    return false;
  end if;
  for item in select value from jsonb_array_elements(p_value->'team'->'items') loop
    if jsonb_typeof(item) is distinct from 'object'
      or item - array['id','name','role','url'] <> '{}'::jsonb
      or coalesce(item->>'id','') !~ '^[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[1-8][0-9a-fA-F]{3}-[89abAB][0-9a-fA-F]{3}-[0-9a-fA-F]{12}$'
      or jsonb_typeof(item->'name') is distinct from 'string' or char_length(btrim(item->>'name')) not between 1 and 80
      or jsonb_typeof(item->'role') is distinct from 'string' or char_length(btrim(item->>'role')) not between 1 and 80
      or (item ? 'url' and (jsonb_typeof(item->'url') is distinct from 'string' or char_length(item->>'url') > 2048 or item->>'url' !~* '^https?://[^[:space:]]+$')) then
      return false;
    end if;
  end loop;
  select count(*), count(distinct value->>'id') into entry_count, unique_count from jsonb_array_elements(p_value->'team'->'items');
  if entry_count <> unique_count then return false; end if;

  -- Layout is an exact allow-list with one width and alignment per widget.
  if (p_value->'layout') - array['preset','spacing','widths','alignments'] <> '{}'::jsonb
    or jsonb_typeof(p_value->'layout'->'preset') is distinct from 'string'
    or p_value->'layout'->>'preset' not in ('stacked','split','grid','editorial','compact')
    or jsonb_typeof(p_value->'layout'->'spacing') is distinct from 'string'
    or p_value->'layout'->>'spacing' not in ('compact','balanced','spacious')
    or jsonb_typeof(p_value->'layout'->'widths') is distinct from 'object'
    or (select count(*) from jsonb_object_keys(p_value->'layout'->'widths')) <> 12
    or p_value->'layout'->'widths' - array['guestbook','testimonials','poll','faq','tabs','updates','availability','reactions','events','progress','timeline','team'] <> '{}'::jsonb
    or jsonb_typeof(p_value->'layout'->'alignments') is distinct from 'object'
    or (select count(*) from jsonb_object_keys(p_value->'layout'->'alignments')) <> 12
    or p_value->'layout'->'alignments' - array['guestbook','testimonials','poll','faq','tabs','updates','availability','reactions','events','progress','timeline','team'] <> '{}'::jsonb then
    return false;
  end if;
  for entry in select key, value from jsonb_each(p_value->'layout'->'widths') loop
    if jsonb_typeof(entry.value) is distinct from 'string' or entry.value not in ('"full"'::jsonb,'"half"'::jsonb,'"third"'::jsonb) then return false; end if;
  end loop;
  for entry in select key, value from jsonb_each(p_value->'layout'->'alignments') loop
    if jsonb_typeof(entry.value) is distinct from 'string' or entry.value not in ('"left"'::jsonb,'"center"'::jsonb,'"right"'::jsonb) then return false; end if;
  end loop;

  return true;
exception when others then
  return false;
end $$;
revoke execute on function snoozer.valid_profile_widgets_v2(jsonb) from public,anon,authenticated,service_role;
-- Keep the immutable JSON validator executable for CHECK constraints, matching the prior validator ACL.


alter table snoozer.profiles alter column widgets set default '{"version":3,"order":["guestbook","testimonials","poll","faq","tabs","updates","availability","reactions","events","progress","timeline","team"],"guestbook":{"enabled":false,"heading":"Guestbook","description":"Leave a message.","maxEntries":10,"submissionsOpen":true},"testimonials":{"enabled":false,"heading":"Testimonials","items":[]},"poll":{"enabled":false,"id":"00000000-0000-4000-8000-000000000001","question":"","options":[],"open":true,"closesAt":null,"showResultsBeforeVote":false},"faq":{"enabled":false,"heading":"Frequently asked questions","items":[]},"tabs":{"enabled":false,"heading":"More about me","items":[]},"updates":{"enabled":false,"heading":"Latest updates","items":[]},"availability":{"enabled":false,"heading":"Availability","status":"available","message":"","nextAvailableAt":null,"layout":"compact"},"reactions":{"enabled":false,"heading":"Leave a reaction","style":"pills"},"events":{"enabled":false,"heading":"Upcoming events","items":[],"presentation":"cards"},"progress":{"enabled":false,"heading":"Projects in progress","items":[],"presentation":"bar"},"timeline":{"enabled":false,"heading":"Milestones","items":[],"presentation":"vertical"},"team":{"enabled":false,"heading":"Team & credits","items":[],"presentation":"grid"},"presentation":{"guestbook":"list","testimonials":"stacked","poll":"list","faq":"accordion"},"layout":{"preset":"stacked","spacing":"balanced","widths":{"guestbook":"third","testimonials":"third","poll":"third","faq":"third","tabs":"third","updates":"third","availability":"third","reactions":"third","events":"third","progress":"third","timeline":"third","team":"third"},"alignments":{"guestbook":"left","testimonials":"left","poll":"left","faq":"left","tabs":"left","updates":"left","availability":"left","reactions":"left","events":"left","progress":"left","timeline":"left","team":"left"}}}'::jsonb;
alter table snoozer.published_profiles alter column widgets set default '{"version":3,"order":["guestbook","testimonials","poll","faq","tabs","updates","availability","reactions","events","progress","timeline","team"],"guestbook":{"enabled":false,"heading":"Guestbook","description":"Leave a message.","maxEntries":10,"submissionsOpen":true},"testimonials":{"enabled":false,"heading":"Testimonials","items":[]},"poll":{"enabled":false,"id":"00000000-0000-4000-8000-000000000001","question":"","options":[],"open":true,"closesAt":null,"showResultsBeforeVote":false},"faq":{"enabled":false,"heading":"Frequently asked questions","items":[]},"tabs":{"enabled":false,"heading":"More about me","items":[]},"updates":{"enabled":false,"heading":"Latest updates","items":[]},"availability":{"enabled":false,"heading":"Availability","status":"available","message":"","nextAvailableAt":null,"layout":"compact"},"reactions":{"enabled":false,"heading":"Leave a reaction","style":"pills"},"events":{"enabled":false,"heading":"Upcoming events","items":[],"presentation":"cards"},"progress":{"enabled":false,"heading":"Projects in progress","items":[],"presentation":"bar"},"timeline":{"enabled":false,"heading":"Milestones","items":[],"presentation":"vertical"},"team":{"enabled":false,"heading":"Team & credits","items":[],"presentation":"grid"},"presentation":{"guestbook":"list","testimonials":"stacked","poll":"list","faq":"accordion"},"layout":{"preset":"stacked","spacing":"balanced","widths":{"guestbook":"third","testimonials":"third","poll":"third","faq":"third","tabs":"third","updates":"third","availability":"third","reactions":"third","events":"third","progress":"third","timeline":"third","team":"third"},"alignments":{"guestbook":"left","testimonials":"left","poll":"left","faq":"left","tabs":"left","updates":"left","availability":"left","reactions":"left","events":"left","progress":"left","timeline":"left","team":"left"}}}'::jsonb;

-- Rebind the existing CHECK constraints to the V1/V2/V3-aware validator.
alter table snoozer.profiles drop constraint if exists profiles_widgets_check;
alter table snoozer.published_profiles drop constraint if exists published_profiles_widgets_check;

-- Historical V1/V2 drafts and publications are intentionally not rewritten.
-- The retained V2 validator accepts old saves, and the shared Zod schema
-- normalises them to V3 on read. New writes use the V3 database default.

-- Rebind the existing CHECK constraints to the V1/V2/V3-aware validator.
alter table snoozer.profiles add constraint profiles_widgets_check check (snoozer.valid_profile_widgets(widgets)) not valid;
alter table snoozer.published_profiles add constraint published_profiles_widgets_check check (snoozer.valid_profile_widgets(widgets)) not valid;
alter table snoozer.profiles validate constraint profiles_widgets_check;
alter table snoozer.published_profiles validate constraint published_profiles_widgets_check;

commit;