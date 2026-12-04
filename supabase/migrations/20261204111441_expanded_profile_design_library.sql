-- Expand Snoozer's public profile designer catalogue through the existing JSON appearance model.
-- Existing profile records, purchases, entitlements and subscriptions are not modified.
-- The core and version-two validators, plus the plan guards, remain fail-closed.
begin;

create or replace function snoozer.valid_profile_appearance(p_value jsonb) returns boolean
language sql immutable set search_path = '' as $$
 select case when jsonb_typeof(p_value)='object' then coalesce(
   not exists (
     select 1 from jsonb_object_keys(p_value) as allowed_appearance_key(key_name)
     where key_name <> all (array[
       'density','corners','layout','accent','entrance','backgroundImage','backgroundVideo','customCursorImage','effects','colors','font','templateStyle',
       'gradientEnabled','opacity','blur','monochromeIcons','animatedTitle','usernameGlow','socialGlow','badgeGlow',
       'location','showLocation','swapBoxColors'
     ]::text[])
   )
   and p_value->'density' is not null and p_value->'corners' is not null
   and p_value->>'density' in ('compact','balanced','airy')
   and p_value->>'corners' in ('square','soft','round')
   and (p_value->'layout' is null or p_value->>'layout' in ('centred','editorial','portfolio'))
   and (p_value->'accent' is null or p_value->>'accent' in ('theme','mint','rose','ink'))
   and (p_value->'entrance' is null or p_value->>'entrance' in ('none','fade','rise'))
   and (p_value->'templateStyle' is null or (
     jsonb_typeof(p_value->'templateStyle')='string'
     and p_value->>'templateStyle' in (
       'slate','mono','paper','sakura','oni','cel','noir','dusk','grain','terminal','matrix','synthwave','forest',
       'ocean','desert','arcade','esports','pixel','studio','brutalist','gallery','vinyl','waveform','backstage',
       'cloud','bloom','lilac','obsidian','goldline','velvet','monolith','signal-path','contour','prism-cut','solstice','atelier-grid'
     )
   ))
   and (p_value->'backgroundImage' is null or
     (jsonb_typeof(p_value->'backgroundImage')='string' and lower(p_value->>'backgroundImage')
      ~ '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$'))
   and (p_value->'backgroundVideo' is null or
     (jsonb_typeof(p_value->'backgroundVideo')='string' and lower(p_value->>'backgroundVideo')
      ~ '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$'))
   and (p_value->'customCursorImage' is null or
     (jsonb_typeof(p_value->'customCursorImage')='string' and lower(p_value->>'customCursorImage')
      ~ '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$'))
   and not (p_value->'backgroundImage' is not null and p_value->'backgroundVideo' is not null)
   and (p_value->'effects' is null or snoozer.valid_profile_effects(p_value->'effects'))
   and (p_value->'font' is null or p_value->>'font' in ('system','sans','serif','mono'))
   and (p_value->'gradientEnabled' is null or jsonb_typeof(p_value->'gradientEnabled')='boolean')
   and (p_value->'opacity' is null or (jsonb_typeof(p_value->'opacity')='number' and p_value->>'opacity' ~ '^(100|[4-9][0-9])$'))
   and (p_value->'blur' is null or (jsonb_typeof(p_value->'blur')='number' and p_value->>'blur' ~ '^(0|[1-9]|1[0-9]|2[0-4])$'))
   and (p_value->'monochromeIcons' is null or jsonb_typeof(p_value->'monochromeIcons')='boolean')
   and (p_value->'animatedTitle' is null or jsonb_typeof(p_value->'animatedTitle')='boolean')
   and (p_value->'usernameGlow' is null or jsonb_typeof(p_value->'usernameGlow')='boolean')
   and (p_value->'socialGlow' is null or jsonb_typeof(p_value->'socialGlow')='boolean')
   and (p_value->'badgeGlow' is null or jsonb_typeof(p_value->'badgeGlow')='boolean')
   and (p_value->'showLocation' is null or jsonb_typeof(p_value->'showLocation')='boolean')
   and (p_value->'swapBoxColors' is null or jsonb_typeof(p_value->'swapBoxColors')='boolean')
   and (p_value->'location' is null or (
     jsonb_typeof(p_value->'location')='string'
     and char_length(btrim(p_value->>'location')) between 1 and 80
     and p_value->>'location' !~ '[[:cntrl:]]'
   ))
   and (p_value->'colors' is null or (
     jsonb_typeof(p_value->'colors')='object'
     and not exists (
       select 1 from jsonb_object_keys(p_value->'colors') as allowed_colour_key(key_name)
       where key_name <> all (array['background','text','accent','icon','effect','gradientStart','gradientEnd']::text[])
     )
     and (p_value->'colors'->'background' is null or (jsonb_typeof(p_value->'colors'->'background')='string' and p_value->'colors'->>'background' ~ '^#[0-9a-fA-F]{6}$'))
     and (p_value->'colors'->'text' is null or (jsonb_typeof(p_value->'colors'->'text')='string' and p_value->'colors'->>'text' ~ '^#[0-9a-fA-F]{6}$'))
     and (p_value->'colors'->'accent' is null or (jsonb_typeof(p_value->'colors'->'accent')='string' and p_value->'colors'->>'accent' ~ '^#[0-9a-fA-F]{6}$'))
     and (p_value->'colors'->'icon' is null or (jsonb_typeof(p_value->'colors'->'icon')='string' and p_value->'colors'->>'icon' ~ '^#[0-9a-fA-F]{6}$'))
     and (p_value->'colors'->'effect' is null or (jsonb_typeof(p_value->'colors'->'effect')='string' and p_value->'colors'->>'effect' ~ '^#[0-9a-fA-F]{6}$'))
     and (p_value->'colors'->'gradientStart' is null or (jsonb_typeof(p_value->'colors'->'gradientStart')='string' and p_value->'colors'->>'gradientStart' ~ '^#[0-9a-fA-F]{6}$'))
     and (p_value->'colors'->'gradientEnd' is null or (jsonb_typeof(p_value->'colors'->'gradientEnd')='string' and p_value->'colors'->>'gradientEnd' ~ '^#[0-9a-fA-F]{6}$'))
   )), false)
 else false end
$$;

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
      ('none','minimal','double','neon','gradient','orbit','chrome','glass','pulse','holographic','royal','cyber','eclipse','laurel','prism-ring','signal','starlight','shard','halo')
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
        where e.value not in ('none','fade','rise','slide-left','slide-right','zoom','blur','flip','bounce','glitch','float','wipe','pop','unfold','snap')
      )
    ))
  ) then false
  else true
 end
$$;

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
      when 'royal' then 3 when 'cyber' then 3 when 'eclipse' then 3
      when 'laurel' then 1 when 'prism-ring' then 1 when 'signal' then 2 when 'starlight' then 2 when 'shard' then 3 when 'halo' then 3 else 99 end) >
    (case p_tier when 'free' then 0 when 'plus' then 1 when 'pro' then 2 else 3 end) then false
  when p_value->'avatarFrame'->>'motion' is not null and
    (case p_value->'avatarFrame'->>'motion' when 'none' then 0 when 'pulse' then 1 when 'rotate' then 2 when 'shimmer' then 3 else 99 end) >
    (case p_tier when 'free' then 0 when 'plus' then 1 when 'pro' then 2 else 3 end) then false
  when jsonb_typeof(p_value->'avatarFrame')='object' and
    (case when p_value->'avatarFrame'->>'glow' is null then 0
      when (p_value->'avatarFrame'->>'glow') ~ '^[0-9]{1,3}$' then (p_value->'avatarFrame'->>'glow')::integer else 999 end)>35
    and p_tier in ('free','plus') then false
  when p_value->'backgroundAdjustments' is not null and
    (((case when p_value->'backgroundAdjustments'->>'brightness' is null then 100 when (p_value->'backgroundAdjustments'->>'brightness') ~ '^[0-9]{1,3}$' then (p_value->'backgroundAdjustments'->>'brightness')::integer else 999 end)<>100)
      or ((case when p_value->'backgroundAdjustments'->>'contrast' is null then 100 when (p_value->'backgroundAdjustments'->>'contrast') ~ '^[0-9]{1,3}$' then (p_value->'backgroundAdjustments'->>'contrast')::integer else 999 end)<>100)
      or ((case when p_value->'backgroundAdjustments'->>'saturation' is null then 100 when (p_value->'backgroundAdjustments'->>'saturation') ~ '^[0-9]{1,3}$' then (p_value->'backgroundAdjustments'->>'saturation')::integer else 999 end)<>100))
    and p_tier='free' then false
  when p_value->'backgroundAdjustments' is not null and
    ((p_value->'backgroundAdjustments'->>'overlayColor' is not null)
      or (case when p_value->'backgroundAdjustments'->>'overlayOpacity' is null then 0 when (p_value->'backgroundAdjustments'->>'overlayOpacity') ~ '^[0-9]{1,3}$' then (p_value->'backgroundAdjustments'->>'overlayOpacity')::integer else 999 end)>0
      or (case when p_value->'backgroundAdjustments'->>'blur' is null then 0 when (p_value->'backgroundAdjustments'->>'blur') ~ '^[0-9]{1,3}$' then (p_value->'backgroundAdjustments'->>'blur')::integer else 999 end)>0)
    and p_tier in ('free','plus') then false
  when jsonb_typeof(p_value->'backgroundAdjustments')='object' and
    (case when p_value->'backgroundAdjustments'->>'zoom' is null then 100 when (p_value->'backgroundAdjustments'->>'zoom') ~ '^[0-9]{1,3}$' then (p_value->'backgroundAdjustments'->>'zoom')::integer else 999 end)>160
    and p_tier<>'studio' then false
  when jsonb_typeof(p_value->'linkDesign')='array' and exists (
    select 1 from jsonb_array_elements(case when jsonb_typeof(p_value->'linkDesign')='array' then p_value->'linkDesign' else '[]'::jsonb end) d
    where (case d->>'style'
      when 'solid' then 0 when 'outline' then 1 when 'minimal' then 1
      when 'glass' then 2 when 'gradient' then 2 when 'neon' then 3 else 99 end) >
      (case p_tier when 'free' then 0 when 'plus' then 1 when 'pro' then 2 else 3 end)
      or (d->>'hover' in ('lift','scale','shine') and p_tier='free')
      or (d->>'hover'='glow' and p_tier in ('free','plus'))
      or ((case when d->>'borderWidth' is null then 0 when (d->>'borderWidth') ~ '^[0-9]{1,2}$' then (d->>'borderWidth')::integer else 999 end)>2 and p_tier in ('free','plus'))
  ) then false
  when (case when p_value->'entranceAnimations'->>'enabled' in ('true','false') then (p_value->'entranceAnimations'->>'enabled')::boolean else false end) and exists (
    select 1 from jsonb_each_text(case when jsonb_typeof(p_value->'entranceAnimations'->'elements')='object'
      then p_value->'entranceAnimations'->'elements' else '{}'::jsonb end) a
    where (case a.value
      when 'none' then 0 when 'fade' then 0
      when 'rise' then 1 when 'slide-left' then 1 when 'slide-right' then 1 when 'zoom' then 1
      when 'blur' then 2 when 'flip' then 2 when 'bounce' then 2 when 'glitch' then 3
      when 'float' then 1 when 'wipe' then 1 when 'pop' then 2 when 'unfold' then 2 when 'snap' then 3 else 99 end) >
      (case p_tier when 'free' then 0 when 'plus' then 1 when 'pro' then 2 else 3 end)
  ) then false
  when (case when p_value->'entranceAnimations'->>'enabled' in ('true','false') then (p_value->'entranceAnimations'->>'enabled')::boolean else false end) and
    (((case when p_value->'entranceAnimations'->>'duration' is null then 700 when (p_value->'entranceAnimations'->>'duration') ~ '^[0-9]{1,4}$' then (p_value->'entranceAnimations'->>'duration')::integer else 9999 end)<>700)
      or (case when p_value->'entranceAnimations'->>'delay' is null then 0 when (p_value->'entranceAnimations'->>'delay') ~ '^[0-9]{1,4}$' then (p_value->'entranceAnimations'->>'delay')::integer else 9999 end)>0
      or coalesce(p_value->'entranceAnimations'->>'easing','ease-out')<>'ease-out')
    and p_tier='free' then false
  when (case when p_value->'entranceAnimations'->>'enabled' in ('true','false') then (p_value->'entranceAnimations'->>'enabled')::boolean else false end)
    and (case when p_value->'entranceAnimations'->>'stagger' is null then 0 when (p_value->'entranceAnimations'->>'stagger') ~ '^[0-9]{1,4}$' then (p_value->'entranceAnimations'->>'stagger')::integer else 9999 end)>0
    and p_tier in ('free','plus') then false
  else true
 end
$$;

create or replace function snoozer.valid_profile_effects(e jsonb)
returns boolean
language sql
immutable
set search_path to ''
as $function$
  select case when jsonb_typeof(e) = 'object' then coalesce(
    e - array['version','enabled','background','border','particles','links','text','interaction','intensity','speed','preset'] = '{}'::jsonb
    and e ?& array['version','enabled','background','border','particles','links','text','interaction','intensity','speed','preset']
    and jsonb_typeof(e->'version') = 'number' and e->>'version' = '1'
    and jsonb_typeof(e->'enabled') = 'boolean'
    and e->>'background' in (
      'none','gradient','aurora','stars','snow','rain','mesh','nebula','galaxy','sunset','ocean','topographic','film-grain','silk-flow','light-leak',
      'vaporwave','liquid-metal','circuit','matrix','hologram','prism','aurora-borealis','eclipse',
      'retro-grid','supernova','singularity','quantum','sakura-night'
    )
    and e->>'border' in (
      'none','glow','neon','gradient','pulse','iridescent','chrome','glass','aura','scanline',
      'dashed','corner-lights','double','plasma','pixel','hologram','orbit','prism','etched','beacon'
    )
    and e->>'particles' in (
      'none','dust','fireflies','sparkles','embers','bubbles','petals','snowflakes','meteors','confetti',
      'stars','hearts','electric','shards','data-stream','sakura','plasma','smoke','orbs','butterflies',
      'comets','matrix-rain','falling-leaves','ribbons','glow-motes'
    )
    and e->>'links' in (
      'none','lift','shine','glow','magnetic','bounce','underline','sweep','pulse','border-glow','ripple',
      'tilt','scale','gradient','glass','glitch','3d-tilt'
    )
    and e->>'text' in (
      'none','typewriter','shimmer','glitch','rainbow','fuzzy','shuffle','neon','chromatic','wave','pulse',
      'scanline','outline','gradient','flicker','blur-in','letter-spacing','aura','scramble','terminal'
    )
    and e->>'interaction' in (
      'none','tilt','spotlight','trail','magnetic','parallax','cursor-glow','ripple','orbit'
    )
    and e->>'speed' in ('slow','normal','fast')
    and e->>'preset' in (
      'none','lagoon-dream','night-sky','frost','cyber','studio-nebula','sunset-drive','ocean-depths',
      'crystal-glass','neon-overdrive','sakura-bloom','deep-space','terminal-core','solar-flare',
      'field-notes','soft-focus','wildflower','tidal-glass','silver-screen','night-orbit'
    )
    and jsonb_typeof(e->'intensity') = 'number'
    and (e->>'intensity') ~ '^(0|[1-9][0-9]?|100)$',
    false
  ) else false end
$function$;

create or replace function snoozer.effect_required_tier(p_group text, p_value text)
returns integer
language sql
immutable
set search_path to ''
as $function$
  select case p_group
    when 'background' then case p_value
      when 'none' then 0 when 'gradient' then 0
      when 'aurora' then 1 when 'stars' then 1 when 'snow' then 1 when 'rain' then 1
      when 'mesh' then 1 when 'sunset' then 1 when 'ocean' then 1
      when 'topographic' then 1 when 'film-grain' then 1 when 'silk-flow' then 2 when 'light-leak' then 3
      when 'nebula' then 2 when 'galaxy' then 2 when 'vaporwave' then 2 when 'liquid-metal' then 2
      when 'circuit' then 2 when 'matrix' then 2 when 'hologram' then 2 when 'prism' then 2
      when 'aurora-borealis' then 2 when 'eclipse' then 2 when 'retro-grid' then 2 when 'sakura-night' then 2
      when 'supernova' then 3 when 'singularity' then 3 when 'quantum' then 3
      else 99 end
    when 'border' then case p_value
      when 'none' then 0
      when 'glow' then 1 when 'neon' then 1 when 'gradient' then 1 when 'pulse' then 1
      when 'iridescent' then 1 when 'glass' then 1 when 'aura' then 1
      when 'chrome' then 2 when 'scanline' then 2 when 'dashed' then 2 when 'corner-lights' then 2
      when 'double' then 2 when 'pixel' then 2 when 'prism' then 2
      when 'plasma' then 3 when 'hologram' then 3 when 'orbit' then 3
      when 'etched' then 2 when 'beacon' then 3
      else 99 end
    when 'particles' then case p_value
      when 'none' then 0
      when 'dust' then 1 when 'fireflies' then 1 when 'sparkles' then 1 when 'embers' then 1
      when 'bubbles' then 1 when 'petals' then 1 when 'snowflakes' then 1 when 'stars' then 1
      when 'meteors' then 2 when 'confetti' then 2 when 'hearts' then 2 when 'electric' then 2
      when 'shards' then 2 when 'sakura' then 2 when 'smoke' then 2 when 'orbs' then 2
      when 'butterflies' then 2 when 'comets' then 2
      when 'falling-leaves' then 1 when 'ribbons' then 2 when 'glow-motes' then 2
      when 'data-stream' then 3 when 'plasma' then 3 when 'matrix-rain' then 3
      else 99 end
    when 'links' then case p_value
      when 'none' then 0
      when 'lift' then 1 when 'shine' then 1 when 'glow' then 1 when 'bounce' then 1
      when 'underline' then 1 when 'sweep' then 1 when 'pulse' then 1
      when 'border-glow' then 2 when 'ripple' then 2 when 'tilt' then 2 when 'scale' then 2
      when 'gradient' then 2 when 'glass' then 2
      when 'magnetic' then 3 when 'glitch' then 3 when '3d-tilt' then 3
      else 99 end
    when 'text' then case p_value
      when 'none' then 0
      when 'typewriter' then 1 when 'shimmer' then 1 when 'rainbow' then 1 when 'fuzzy' then 1
      when 'shuffle' then 1 when 'neon' then 1 when 'wave' then 1 when 'pulse' then 1
      when 'outline' then 1 when 'gradient' then 1 when 'blur-in' then 1
      when 'glitch' then 2 when 'chromatic' then 2 when 'scanline' then 2 when 'flicker' then 2
      when 'letter-spacing' then 2 when 'aura' then 2
      when 'scramble' then 3 when 'terminal' then 3
      else 99 end
    when 'interaction' then case p_value
      when 'none' then 0
      when 'tilt' then 2 when 'spotlight' then 2 when 'trail' then 2 when 'ripple' then 2
      when 'magnetic' then 3 when 'parallax' then 3 when 'cursor-glow' then 3 when 'orbit' then 3
      else 99 end
    when 'preset' then case p_value
      when 'none' then 0
      when 'lagoon-dream' then 1 when 'night-sky' then 1 when 'frost' then 1
      when 'sunset-drive' then 1 when 'ocean-depths' then 1
      when 'cyber' then 2 when 'crystal-glass' then 2 when 'neon-overdrive' then 2 when 'sakura-bloom' then 2
      when 'studio-nebula' then 3 when 'deep-space' then 3 when 'terminal-core' then 3 when 'solar-flare' then 3
      when 'field-notes' then 1 when 'soft-focus' then 1 when 'wildflower' then 2 when 'tidal-glass' then 2
      when 'silver-screen' then 2 when 'night-orbit' then 3
      else 99 end
    else 99
  end
$function$;

notify pgrst, 'reload schema';
commit;
