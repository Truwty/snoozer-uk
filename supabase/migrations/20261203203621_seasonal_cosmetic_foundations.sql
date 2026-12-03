begin;

-- Add the six approved seasonal collections to the existing achievement/cosmetic
-- catalogue. They are deliberately unpriced and unlisted: no Stripe object or
-- customer entitlement is created by this migration.
alter table snoozer.profile_cosmetic_catalog
  drop constraint if exists profile_cosmetic_catalog_variant_check;

alter table snoozer.profile_cosmetic_catalog
  add constraint profile_cosmetic_catalog_variant_check
  check (variant in ('rich-gold','vampire-crimson','ghost-mist','fairy-sparkle','mysterious-veil','lucky-emerald','frame-obsidian','frame-aurora','frame-royal','frame-ember','frame-nebula','frame-prism','background-midnight','background-aurora','background-ember','background-void','name-neon','name-gold','name-frost','name-cyber','effect-stardust','effect-pulse','effect-ethereal','new-year-midnight-frame','new-year-silver-halo','new-year-countdown-background','new-year-champagne-name','new-year-firework-links','new-year-gold-sparks','valentines-rose-frame','valentines-heart-halo','valentines-velvet-background','valentines-rose-name','valentines-petal-links','valentines-heart-glow','halloween-haunted-frame','halloween-bat-halo','halloween-moon-background','halloween-gothic-name','halloween-mist-links','halloween-soul-glow','thanksgiving-autumn-frame','thanksgiving-harvest-halo','thanksgiving-leaves-background','thanksgiving-copper-name','thanksgiving-ember-links','thanksgiving-amber-glow','anniversary-golden-frame','anniversary-crown-halo','anniversary-violet-background','anniversary-royal-name','anniversary-confetti-links','anniversary-gold-glow','christmas-snow-frame','christmas-star-halo','christmas-winter-background','christmas-festive-name','christmas-lights-links','christmas-snowfall-glow'));

insert into snoozer.achievement_catalog(
  slug,name,description,icon_key,category,rarity,subject_scope,award_mode,
  metric_key,target_value,window_days,is_shop_item,shop_enabled,enabled,sort_order,metadata
) values
  ('new-year-midnight-frame','Midnight Frame','A limited-edition new year cosmetic for Snoozer profiles. Cosmetic appearance only; it grants no plan, role, badge privilege or account permission.','shield','seasonal','epic','account','cosmetic',null,null,0,true,false,true,1400,'{"family":"seasonal","season":"new-year","release_year":2026,"collection":"new-year-2026","limited":true}'::jsonb),
  ('new-year-silver-halo','Silver Halo','A limited-edition new year cosmetic for Snoozer profiles. Cosmetic appearance only; it grants no plan, role, badge privilege or account permission.','sparkles','seasonal','rare','account','cosmetic',null,null,0,true,false,true,1410,'{"family":"seasonal","season":"new-year","release_year":2026,"collection":"new-year-2026","limited":true}'::jsonb),
  ('new-year-countdown-background','Countdown Background','A limited-edition new year cosmetic for Snoozer profiles. Cosmetic appearance only; it grants no plan, role, badge privilege or account permission.','moon','seasonal','rare','account','cosmetic',null,null,0,true,false,true,1420,'{"family":"seasonal","season":"new-year","release_year":2026,"collection":"new-year-2026","limited":true}'::jsonb),
  ('new-year-champagne-name','Champagne Name','A limited-edition new year cosmetic for Snoozer profiles. Cosmetic appearance only; it grants no plan, role, badge privilege or account permission.','crown','seasonal','epic','account','cosmetic',null,null,0,true,false,true,1430,'{"family":"seasonal","season":"new-year","release_year":2026,"collection":"new-year-2026","limited":true}'::jsonb),
  ('new-year-firework-links','Firework Links','A limited-edition new year cosmetic for Snoozer profiles. Cosmetic appearance only; it grants no plan, role, badge privilege or account permission.','sparkles','seasonal','rare','account','cosmetic',null,null,0,true,false,true,1440,'{"family":"seasonal","season":"new-year","release_year":2026,"collection":"new-year-2026","limited":true}'::jsonb),
  ('new-year-gold-sparks','Gold Sparks','A limited-edition new year cosmetic for Snoozer profiles. Cosmetic appearance only; it grants no plan, role, badge privilege or account permission.','sparkle','seasonal','legendary','account','cosmetic',null,null,0,true,false,true,1450,'{"family":"seasonal","season":"new-year","release_year":2026,"collection":"new-year-2026","limited":true}'::jsonb),
  ('valentines-rose-frame','Rose Frame','A limited-edition valentines cosmetic for Snoozer profiles. Cosmetic appearance only; it grants no plan, role, badge privilege or account permission.','heart','seasonal','epic','account','cosmetic',null,null,0,true,false,true,1460,'{"family":"seasonal","season":"valentines","release_year":2026,"collection":"valentines-2026","limited":true}'::jsonb),
  ('valentines-heart-halo','Heart Halo','A limited-edition valentines cosmetic for Snoozer profiles. Cosmetic appearance only; it grants no plan, role, badge privilege or account permission.','heart','seasonal','rare','account','cosmetic',null,null,0,true,false,true,1470,'{"family":"seasonal","season":"valentines","release_year":2026,"collection":"valentines-2026","limited":true}'::jsonb),
  ('valentines-velvet-background','Velvet Background','A limited-edition valentines cosmetic for Snoozer profiles. Cosmetic appearance only; it grants no plan, role, badge privilege or account permission.','heart','seasonal','rare','account','cosmetic',null,null,0,true,false,true,1480,'{"family":"seasonal","season":"valentines","release_year":2026,"collection":"valentines-2026","limited":true}'::jsonb),
  ('valentines-rose-name','Rose Name','A limited-edition valentines cosmetic for Snoozer profiles. Cosmetic appearance only; it grants no plan, role, badge privilege or account permission.','heart','seasonal','epic','account','cosmetic',null,null,0,true,false,true,1490,'{"family":"seasonal","season":"valentines","release_year":2026,"collection":"valentines-2026","limited":true}'::jsonb),
  ('valentines-petal-links','Petal Links','A limited-edition valentines cosmetic for Snoozer profiles. Cosmetic appearance only; it grants no plan, role, badge privilege or account permission.','heart-filled','seasonal','rare','account','cosmetic',null,null,0,true,false,true,1500,'{"family":"seasonal","season":"valentines","release_year":2026,"collection":"valentines-2026","limited":true}'::jsonb),
  ('valentines-heart-glow','Heart Glow','A limited-edition valentines cosmetic for Snoozer profiles. Cosmetic appearance only; it grants no plan, role, badge privilege or account permission.','heart','seasonal','legendary','account','cosmetic',null,null,0,true,false,true,1510,'{"family":"seasonal","season":"valentines","release_year":2026,"collection":"valentines-2026","limited":true}'::jsonb),
  ('halloween-haunted-frame','Haunted Frame','A limited-edition halloween cosmetic for Snoozer profiles. Cosmetic appearance only; it grants no plan, role, badge privilege or account permission.','ghost','seasonal','epic','account','cosmetic',null,null,0,true,false,true,1520,'{"family":"seasonal","season":"halloween","release_year":2026,"collection":"halloween-2026","limited":true}'::jsonb),
  ('halloween-bat-halo','Bat Halo','A limited-edition halloween cosmetic for Snoozer profiles. Cosmetic appearance only; it grants no plan, role, badge privilege or account permission.','moon','seasonal','rare','account','cosmetic',null,null,0,true,false,true,1530,'{"family":"seasonal","season":"halloween","release_year":2026,"collection":"halloween-2026","limited":true}'::jsonb),
  ('halloween-moon-background','Moonlit Background','A limited-edition halloween cosmetic for Snoozer profiles. Cosmetic appearance only; it grants no plan, role, badge privilege or account permission.','moon-star','seasonal','rare','account','cosmetic',null,null,0,true,false,true,1540,'{"family":"seasonal","season":"halloween","release_year":2026,"collection":"halloween-2026","limited":true}'::jsonb),
  ('halloween-gothic-name','Gothic Name','A limited-edition halloween cosmetic for Snoozer profiles. Cosmetic appearance only; it grants no plan, role, badge privilege or account permission.','flame','seasonal','epic','account','cosmetic',null,null,0,true,false,true,1550,'{"family":"seasonal","season":"halloween","release_year":2026,"collection":"halloween-2026","limited":true}'::jsonb),
  ('halloween-mist-links','Mist Links','A limited-edition halloween cosmetic for Snoozer profiles. Cosmetic appearance only; it grants no plan, role, badge privilege or account permission.','moon','seasonal','rare','account','cosmetic',null,null,0,true,false,true,1560,'{"family":"seasonal","season":"halloween","release_year":2026,"collection":"halloween-2026","limited":true}'::jsonb),
  ('halloween-soul-glow','Soul Glow','A limited-edition halloween cosmetic for Snoozer profiles. Cosmetic appearance only; it grants no plan, role, badge privilege or account permission.','sparkles','seasonal','legendary','account','cosmetic',null,null,0,true,false,true,1570,'{"family":"seasonal","season":"halloween","release_year":2026,"collection":"halloween-2026","limited":true}'::jsonb),
  ('thanksgiving-autumn-frame','Autumn Frame','A limited-edition thanksgiving cosmetic for Snoozer profiles. Cosmetic appearance only; it grants no plan, role, badge privilege or account permission.','clover','seasonal','epic','account','cosmetic',null,null,0,true,false,true,1580,'{"family":"seasonal","season":"thanksgiving","release_year":2026,"collection":"thanksgiving-2026","limited":true}'::jsonb),
  ('thanksgiving-harvest-halo','Harvest Halo','A limited-edition thanksgiving cosmetic for Snoozer profiles. Cosmetic appearance only; it grants no plan, role, badge privilege or account permission.','sunrise','seasonal','rare','account','cosmetic',null,null,0,true,false,true,1590,'{"family":"seasonal","season":"thanksgiving","release_year":2026,"collection":"thanksgiving-2026","limited":true}'::jsonb),
  ('thanksgiving-leaves-background','Fallen Leaves Background','A limited-edition thanksgiving cosmetic for Snoozer profiles. Cosmetic appearance only; it grants no plan, role, badge privilege or account permission.','clover','seasonal','rare','account','cosmetic',null,null,0,true,false,true,1600,'{"family":"seasonal","season":"thanksgiving","release_year":2026,"collection":"thanksgiving-2026","limited":true}'::jsonb),
  ('thanksgiving-copper-name','Copper Name','A limited-edition thanksgiving cosmetic for Snoozer profiles. Cosmetic appearance only; it grants no plan, role, badge privilege or account permission.','flame','seasonal','epic','account','cosmetic',null,null,0,true,false,true,1610,'{"family":"seasonal","season":"thanksgiving","release_year":2026,"collection":"thanksgiving-2026","limited":true}'::jsonb),
  ('thanksgiving-ember-links','Ember Links','A limited-edition thanksgiving cosmetic for Snoozer profiles. Cosmetic appearance only; it grants no plan, role, badge privilege or account permission.','flame','seasonal','rare','account','cosmetic',null,null,0,true,false,true,1620,'{"family":"seasonal","season":"thanksgiving","release_year":2026,"collection":"thanksgiving-2026","limited":true}'::jsonb),
  ('thanksgiving-amber-glow','Amber Glow','A limited-edition thanksgiving cosmetic for Snoozer profiles. Cosmetic appearance only; it grants no plan, role, badge privilege or account permission.','sunrise','seasonal','legendary','account','cosmetic',null,null,0,true,false,true,1630,'{"family":"seasonal","season":"thanksgiving","release_year":2026,"collection":"thanksgiving-2026","limited":true}'::jsonb),
  ('anniversary-golden-frame','Golden Anniversary Frame','A limited-edition anniversary cosmetic for Snoozer profiles. Cosmetic appearance only; it grants no plan, role, badge privilege or account permission.','crown','seasonal','legendary','account','cosmetic',null,null,0,true,false,true,1640,'{"family":"seasonal","season":"anniversary","release_year":2026,"collection":"anniversary-2026","limited":true}'::jsonb),
  ('anniversary-crown-halo','Crown Halo','A limited-edition anniversary cosmetic for Snoozer profiles. Cosmetic appearance only; it grants no plan, role, badge privilege or account permission.','crown','seasonal','epic','account','cosmetic',null,null,0,true,false,true,1650,'{"family":"seasonal","season":"anniversary","release_year":2026,"collection":"anniversary-2026","limited":true}'::jsonb),
  ('anniversary-violet-background','Anniversary Violet Background','A limited-edition anniversary cosmetic for Snoozer profiles. Cosmetic appearance only; it grants no plan, role, badge privilege or account permission.','gem','seasonal','epic','account','cosmetic',null,null,0,true,false,true,1660,'{"family":"seasonal","season":"anniversary","release_year":2026,"collection":"anniversary-2026","limited":true}'::jsonb),
  ('anniversary-royal-name','Royal Name','A limited-edition anniversary cosmetic for Snoozer profiles. Cosmetic appearance only; it grants no plan, role, badge privilege or account permission.','crown','seasonal','legendary','account','cosmetic',null,null,0,true,false,true,1670,'{"family":"seasonal","season":"anniversary","release_year":2026,"collection":"anniversary-2026","limited":true}'::jsonb),
  ('anniversary-confetti-links','Celebration Links','A limited-edition anniversary cosmetic for Snoozer profiles. Cosmetic appearance only; it grants no plan, role, badge privilege or account permission.','gift','seasonal','epic','account','cosmetic',null,null,0,true,false,true,1680,'{"family":"seasonal","season":"anniversary","release_year":2026,"collection":"anniversary-2026","limited":true}'::jsonb),
  ('anniversary-gold-glow','Golden Celebration Glow','A limited-edition anniversary cosmetic for Snoozer profiles. Cosmetic appearance only; it grants no plan, role, badge privilege or account permission.','sparkles','seasonal','legendary','account','cosmetic',null,null,0,true,false,true,1690,'{"family":"seasonal","season":"anniversary","release_year":2026,"collection":"anniversary-2026","limited":true}'::jsonb),
  ('christmas-snow-frame','Snowfall Frame','A limited-edition christmas cosmetic for Snoozer profiles. Cosmetic appearance only; it grants no plan, role, badge privilege or account permission.','sparkles','seasonal','epic','account','cosmetic',null,null,0,true,false,true,1700,'{"family":"seasonal","season":"christmas","release_year":2026,"collection":"christmas-2026","limited":true}'::jsonb),
  ('christmas-star-halo','North Star Halo','A limited-edition christmas cosmetic for Snoozer profiles. Cosmetic appearance only; it grants no plan, role, badge privilege or account permission.','sparkle','seasonal','rare','account','cosmetic',null,null,0,true,false,true,1710,'{"family":"seasonal","season":"christmas","release_year":2026,"collection":"christmas-2026","limited":true}'::jsonb),
  ('christmas-winter-background','Winter Night Background','A limited-edition christmas cosmetic for Snoozer profiles. Cosmetic appearance only; it grants no plan, role, badge privilege or account permission.','sparkles','seasonal','rare','account','cosmetic',null,null,0,true,false,true,1720,'{"family":"seasonal","season":"christmas","release_year":2026,"collection":"christmas-2026","limited":true}'::jsonb),
  ('christmas-festive-name','Festive Name','A limited-edition christmas cosmetic for Snoozer profiles. Cosmetic appearance only; it grants no plan, role, badge privilege or account permission.','gift','seasonal','epic','account','cosmetic',null,null,0,true,false,true,1730,'{"family":"seasonal","season":"christmas","release_year":2026,"collection":"christmas-2026","limited":true}'::jsonb),
  ('christmas-lights-links','Festive Lights Links','A limited-edition christmas cosmetic for Snoozer profiles. Cosmetic appearance only; it grants no plan, role, badge privilege or account permission.','sparkles','seasonal','rare','account','cosmetic',null,null,0,true,false,true,1740,'{"family":"seasonal","season":"christmas","release_year":2026,"collection":"christmas-2026","limited":true}'::jsonb),
  ('christmas-snowfall-glow','Snowfall Glow','A limited-edition christmas cosmetic for Snoozer profiles. Cosmetic appearance only; it grants no plan, role, badge privilege or account permission.','sparkles','seasonal','legendary','account','cosmetic',null,null,0,true,false,true,1750,'{"family":"seasonal","season":"christmas","release_year":2026,"collection":"christmas-2026","limited":true}'::jsonb)
on conflict (slug) do nothing;

insert into snoozer.profile_cosmetic_catalog(slug,slot,variant) values
  ('new-year-midnight-frame','border','new-year-midnight-frame'),
  ('new-year-silver-halo','avatar','new-year-silver-halo'),
  ('new-year-countdown-background','background','new-year-countdown-background'),
  ('new-year-champagne-name','name','new-year-champagne-name'),
  ('new-year-firework-links','links','new-year-firework-links'),
  ('new-year-gold-sparks','glow','new-year-gold-sparks'),
  ('valentines-rose-frame','border','valentines-rose-frame'),
  ('valentines-heart-halo','avatar','valentines-heart-halo'),
  ('valentines-velvet-background','background','valentines-velvet-background'),
  ('valentines-rose-name','name','valentines-rose-name'),
  ('valentines-petal-links','links','valentines-petal-links'),
  ('valentines-heart-glow','glow','valentines-heart-glow'),
  ('halloween-haunted-frame','border','halloween-haunted-frame'),
  ('halloween-bat-halo','avatar','halloween-bat-halo'),
  ('halloween-moon-background','background','halloween-moon-background'),
  ('halloween-gothic-name','name','halloween-gothic-name'),
  ('halloween-mist-links','links','halloween-mist-links'),
  ('halloween-soul-glow','glow','halloween-soul-glow'),
  ('thanksgiving-autumn-frame','border','thanksgiving-autumn-frame'),
  ('thanksgiving-harvest-halo','avatar','thanksgiving-harvest-halo'),
  ('thanksgiving-leaves-background','background','thanksgiving-leaves-background'),
  ('thanksgiving-copper-name','name','thanksgiving-copper-name'),
  ('thanksgiving-ember-links','links','thanksgiving-ember-links'),
  ('thanksgiving-amber-glow','glow','thanksgiving-amber-glow'),
  ('anniversary-golden-frame','border','anniversary-golden-frame'),
  ('anniversary-crown-halo','avatar','anniversary-crown-halo'),
  ('anniversary-violet-background','background','anniversary-violet-background'),
  ('anniversary-royal-name','name','anniversary-royal-name'),
  ('anniversary-confetti-links','links','anniversary-confetti-links'),
  ('anniversary-gold-glow','glow','anniversary-gold-glow'),
  ('christmas-snow-frame','border','christmas-snow-frame'),
  ('christmas-star-halo','avatar','christmas-star-halo'),
  ('christmas-winter-background','background','christmas-winter-background'),
  ('christmas-festive-name','name','christmas-festive-name'),
  ('christmas-lights-links','links','christmas-lights-links'),
  ('christmas-snowfall-glow','glow','christmas-snowfall-glow')
on conflict (slug) do nothing;

-- Include seasonal items in the existing shop read model. They remain unavailable
-- until the established Owner Price mapping, item listing, legal/tax and live
-- checkout release gates are independently satisfied.
create or replace function public.get_my_achievement_shop_catalogue()
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $function$
declare
  actor uuid := snoozer.verified_user();
  policy_ready boolean := false;
begin
  select p.checkout_enabled and p.tax_reviewed and p.legal_reviewed
    into policy_ready
  from snoozer.achievement_shop_policy p where p.singleton;

  return coalesce((
    select jsonb_agg(jsonb_build_object(
      'slug',c.slug,
      'name',c.name,
      'description',c.description,
      'iconKey',c.icon_key,
      'category',c.category,
      'family',case
        when c.metadata->>'family' in ('static_frame','animated_frame','background','name_effect','profile_effect','seasonal')
          then c.metadata->>'family'
        else 'collectible'
      end,
      'rarity',c.rarity,
      'shopEnabled',c.shop_enabled,
      'available',(
        coalesce(policy_ready,false) and c.shop_enabled and sp.price_id is not null
      ),
      'price',case when coalesce(policy_ready,false) and c.shop_enabled and sp.price_id is not null
        then jsonb_build_object(
          'currency',sp.currency,'amount',sp.unit_amount,'taxBehavior',sp.tax_behavior
        ) else null end,
      'owned',exists(
        select 1 from snoozer.achievement_awards a
        where a.owner_id=actor and a.profile_id is null
          and a.achievement_slug=c.slug and a.revoked_at is null
      ),
      'ownedAt',(
        select a.awarded_at from snoozer.achievement_awards a
        where a.owner_id=actor and a.profile_id is null
          and a.achievement_slug=c.slug and a.revoked_at is null
        order by a.awarded_at desc limit 1
      )
    ) order by c.sort_order,c.name)
    from snoozer.achievement_catalog c
    left join snoozer.achievement_shop_prices sp
      on sp.achievement_slug=c.slug and sp.retired_at is null
    where c.enabled and c.is_shop_item and c.award_mode='cosmetic'
  ),'[]'::jsonb);
end
$function$;

revoke all on function public.get_my_achievement_shop_catalogue()
  from public,anon,authenticated,service_role;
grant execute on function public.get_my_achievement_shop_catalogue() to authenticated;

commit;
