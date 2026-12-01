begin;

-- Grant every enabled achievement and cosmetic to the verified platform-owner
-- collection. Owner grants are explicit ledger entries; they do not create shop
-- purchase receipts or alter analytics/progress counters.
insert into snoozer.achievement_awards(
  owner_id,profile_id,achievement_slug,award_source,award_reason,is_public
)
select
  o.owner_id,null,c.slug,'owner',
  'Complimentary platform-owner collection grant; this does not certify milestone metrics or represent a purchase.',
  true
from snoozer.platform_owners o
cross join snoozer.achievement_catalog c
where c.enabled and c.subject_scope='account'
on conflict do nothing;

insert into snoozer.achievement_awards(
  owner_id,profile_id,achievement_slug,award_source,award_reason,is_public
)
select
  o.owner_id,p.id,c.slug,'owner',
  'Complimentary platform-owner collection grant; this does not certify milestone metrics or represent a purchase.',
  true
from snoozer.platform_owners o
join snoozer.profiles p on p.owner_id=o.owner_id
cross join snoozer.achievement_catalog c
where c.enabled and c.subject_scope='profile'
on conflict do nothing;

-- Expose the provenance of an award to Studio so an owner grant is not
-- displayed as if it were verified metric progress.
create or replace function public.get_my_achievements(p_profile uuid default null::uuid)
returns jsonb
language plpgsql
security definer
set search_path to ''
as $function$
declare
  actor uuid:=snoozer.verified_user();
  target uuid;
begin
  if p_profile is null then
    select p.id into target from snoozer.profiles p
    where p.owner_id=actor order by p.created_at,p.id limit 1;
  else
    select p.id into target from snoozer.profiles p
    where p.owner_id=actor and p.id=p_profile;
    if target is null then
      raise exception 'Profile not found' using errcode='P0002';
    end if;
  end if;

  if target is not null then perform snoozer.refresh_achievements(actor,target); end if;
  perform snoozer.refresh_achievements(actor,null);

  return jsonb_build_object(
    'profileId',target,
    'account',jsonb_build_object(
      'catalogue',coalesce((
        select jsonb_agg(jsonb_build_object(
          'slug',c.slug,'name',c.name,'description',c.description,'iconKey',c.icon_key,
          'category',c.category,'rarity',c.rarity,'awardMode',c.award_mode,
          'isShopItem',c.is_shop_item,'shopEnabled',c.shop_enabled,
          'target',c.target_value,'progress',coalesce(g.current_value,0),
          'state',coalesce((
            select case when a.revoked_at is null then 'earned' else 'revoked' end
            from snoozer.achievement_awards a
            where a.owner_id=actor and a.profile_id is null and a.achievement_slug=c.slug
          ),g.state,'locked'),
          'earnedAt',coalesce(g.earned_at,(
            select a.awarded_at from snoozer.achievement_awards a
            where a.owner_id=actor and a.profile_id is null and a.achievement_slug=c.slug
          )),
          'awardSource',(
            select a.award_source from snoozer.achievement_awards a
            where a.owner_id=actor and a.profile_id is null and a.achievement_slug=c.slug
            order by a.awarded_at desc limit 1
          )
        ) order by c.sort_order,c.name)
        from snoozer.achievement_catalog c
        left join snoozer.achievement_progress g
          on g.owner_id=actor and g.profile_id is null and g.achievement_slug=c.slug
        where c.enabled and c.subject_scope='account'
      ),'[]'::jsonb),
      'awards',coalesce((
        select jsonb_agg(jsonb_build_object(
          'id',a.id,'slug',a.achievement_slug,'awardedAt',a.awarded_at,
          'source',a.award_source,'reason',a.award_reason,'isPublic',a.is_public
        ) order by a.awarded_at desc)
        from snoozer.achievement_awards a
        where a.owner_id=actor and a.profile_id is null and a.revoked_at is null
      ),'[]'::jsonb)
    ),
    'profile',jsonb_build_object(
      'catalogue',coalesce((
        select jsonb_agg(jsonb_build_object(
          'slug',c.slug,'name',c.name,'description',c.description,'iconKey',c.icon_key,
          'category',c.category,'rarity',c.rarity,'awardMode',c.award_mode,
          'isShopItem',c.is_shop_item,'shopEnabled',c.shop_enabled,
          'target',c.target_value,'progress',coalesce(g.current_value,0),
          'state',coalesce((
            select case when a.revoked_at is null then 'earned' else 'revoked' end
            from snoozer.achievement_awards a
            where a.owner_id=actor and a.profile_id=target and a.achievement_slug=c.slug
          ),g.state,'locked'),
          'earnedAt',coalesce(g.earned_at,(
            select a.awarded_at from snoozer.achievement_awards a
            where a.owner_id=actor and a.profile_id=target and a.achievement_slug=c.slug
          )),
          'awardSource',(
            select a.award_source from snoozer.achievement_awards a
            where a.owner_id=actor and a.profile_id=target and a.achievement_slug=c.slug
            order by a.awarded_at desc limit 1
          )
        ) order by c.sort_order,c.name)
        from snoozer.achievement_catalog c
        left join snoozer.achievement_progress g
          on g.owner_id=actor and g.profile_id=target and g.achievement_slug=c.slug
        where c.enabled and c.subject_scope='profile' and target is not null
      ),'[]'::jsonb),
      'awards',coalesce((
        select jsonb_agg(jsonb_build_object(
          'id',a.id,'slug',a.achievement_slug,'awardedAt',a.awarded_at,
          'source',a.award_source,'reason',a.award_reason,'isPublic',a.is_public
        ) order by a.awarded_at desc)
        from snoozer.achievement_awards a
        where a.owner_id=actor and a.profile_id=target and a.revoked_at is null
      ),'[]'::jsonb)
    )
  );
end
$function$;

comment on function public.get_my_achievements(uuid) is
  'Verified account and profile achievement projection, including award provenance for complimentary platform-owner collection grants.';

commit;
