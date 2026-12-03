begin;

-- Expand the design catalogue without making any new product purchasable.
-- Every new item is deliberately unlisted and has no Stripe Price mapping.
alter table snoozer.profile_cosmetic_catalog
  drop constraint if exists profile_cosmetic_catalog_variant_check;

alter table snoozer.profile_cosmetic_catalog
  add constraint profile_cosmetic_catalog_variant_check
  check (variant in (
    'rich-gold','vampire-crimson','ghost-mist','fairy-sparkle','mysterious-veil','lucky-emerald',
    'frame-obsidian','frame-aurora','frame-royal','frame-ember','frame-nebula','frame-prism',
    'background-midnight','background-aurora','background-ember','background-void',
    'name-neon','name-gold','name-frost','name-cyber',
    'effect-stardust','effect-pulse','effect-ethereal'
  ));

insert into snoozer.achievement_catalog(
  slug,name,description,icon_key,category,rarity,subject_scope,award_mode,
  metric_key,target_value,window_days,is_shop_item,shop_enabled,enabled,sort_order,metadata
) values
  ('frame-obsidian','Obsidian Frame','A clean graphite frame with a restrained steel edge.','shield','collectible','rare','account','cosmetic',null,null,0,true,false,true,1200,'{"family":"static_frame"}'::jsonb),
  ('frame-aurora','Aurora Frame','A cool teal-and-violet frame inspired by northern lights.','sparkles','collectible','rare','account','cosmetic',null,null,0,true,false,true,1210,'{"family":"static_frame"}'::jsonb),
  ('frame-royal','Royal Frame','A deep violet frame with a muted gold edge.','crown','collectible','epic','account','cosmetic',null,null,0,true,false,true,1220,'{"family":"static_frame"}'::jsonb),
  ('frame-ember','Ember Frame','A warm copper frame with a low-key ember glow.','flame','collectible','rare','account','cosmetic',null,null,0,true,false,true,1230,'{"family":"static_frame"}'::jsonb),
  ('frame-nebula','Nebula Frame','A softly animated cosmic frame with reduced-motion support.','moon-star','collectible','epic','account','cosmetic',null,null,0,true,false,true,1240,'{"family":"animated_frame"}'::jsonb),
  ('frame-prism','Prism Frame','A subtle animated spectral frame with reduced-motion support.','gem','collectible','legendary','account','cosmetic',null,null,0,true,false,true,1250,'{"family":"animated_frame"}'::jsonb),
  ('background-midnight','Midnight Background','A deep midnight-blue treatment for the profile surface.','moon','collectible','uncommon','account','cosmetic',null,null,0,true,false,true,1260,'{"family":"background"}'::jsonb),
  ('background-aurora','Aurora Background','A subdued teal and violet atmospheric profile treatment.','sunrise','collectible','rare','account','cosmetic',null,null,0,true,false,true,1270,'{"family":"background"}'::jsonb),
  ('background-ember','Ember Background','A warm, low-contrast copper and charcoal profile treatment.','flame','collectible','rare','account','cosmetic',null,null,0,true,false,true,1280,'{"family":"background"}'::jsonb),
  ('background-void','Void Background','A deep charcoal profile treatment with a restrained violet depth.','moon-star','collectible','epic','account','cosmetic',null,null,0,true,false,true,1290,'{"family":"background"}'::jsonb),
  ('name-neon','Neon Name','A restrained electric-teal glow around the profile name.','zap','collectible','uncommon','account','cosmetic',null,null,0,true,false,true,1300,'{"family":"name_effect"}'::jsonb),
  ('name-gold','Gold Name','A warm gold highlight for the profile name.','crown','collectible','rare','account','cosmetic',null,null,0,true,false,true,1310,'{"family":"name_effect"}'::jsonb),
  ('name-frost','Frost Name','A crisp icy-blue highlight for the profile name.','sparkle','collectible','rare','account','cosmetic',null,null,0,true,false,true,1320,'{"family":"name_effect"}'::jsonb),
  ('name-cyber','Cyber Name','A cool blue-violet digital name treatment.','code','collectible','epic','account','cosmetic',null,null,0,true,false,true,1330,'{"family":"name_effect"}'::jsonb),
  ('effect-stardust','Stardust Effect','A soft star-like profile glow.','sparkles','collectible','rare','account','cosmetic',null,null,0,true,false,true,1340,'{"family":"profile_effect"}'::jsonb),
  ('effect-pulse','Pulse Effect','A subtle animated profile pulse with reduced-motion support.','heart','collectible','epic','account','cosmetic',null,null,0,true,false,true,1350,'{"family":"profile_effect"}'::jsonb),
  ('effect-ethereal','Ethereal Effect','A soft violet atmospheric profile glow.','sunrise','collectible','legendary','account','cosmetic',null,null,0,true,false,true,1360,'{"family":"profile_effect"}'::jsonb)
on conflict (slug) do nothing;

insert into snoozer.profile_cosmetic_catalog(slug,slot,variant) values
  ('frame-obsidian','border','frame-obsidian'),
  ('frame-aurora','border','frame-aurora'),
  ('frame-royal','border','frame-royal'),
  ('frame-ember','border','frame-ember'),
  ('frame-nebula','border','frame-nebula'),
  ('frame-prism','border','frame-prism'),
  ('background-midnight','background','background-midnight'),
  ('background-aurora','background','background-aurora'),
  ('background-ember','background','background-ember'),
  ('background-void','background','background-void'),
  ('name-neon','name','name-neon'),
  ('name-gold','name','name-gold'),
  ('name-frost','name','name-frost'),
  ('name-cyber','name','name-cyber'),
  ('effect-stardust','glow','effect-stardust'),
  ('effect-pulse','glow','effect-pulse'),
  ('effect-ethereal','glow','effect-ethereal')
on conflict (slug) do nothing;

commit;
