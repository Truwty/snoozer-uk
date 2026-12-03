begin;

-- Public collection metadata only. Customer ownership and purchase history
-- are deliberately never exposed by this read model.
create or replace function public.get_seasonal_cosmetic_archive(
  p_from_year integer,
  p_to_year integer
)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $function$
begin
  if p_from_year is null or p_to_year is null
    or p_from_year < 2026 or p_to_year > 2100
    or p_to_year < p_from_year or p_to_year - p_from_year > 4 then
    raise exception 'Invalid seasonal archive range' using errcode='22023';
  end if;

  return coalesce((
    select jsonb_agg(jsonb_build_object(
      'slug',c.slug,
      'name',c.name,
      'description',c.description,
      'iconKey',c.icon_key,
      'rarity',c.rarity,
      'eventId',c.metadata->>'season',
      'releaseYear',(c.metadata->>'release_year')::integer,
      'collection',c.metadata->>'collection',
      'shopEnabled',c.shop_enabled
    ) order by (c.metadata->>'release_year')::integer,c.sort_order,c.name)
    from snoozer.achievement_catalog c
    where c.enabled
      and c.award_mode='cosmetic'
      and c.category='seasonal'
      and c.metadata->>'family'='seasonal'
      and c.metadata->>'season' in ('new-year','valentines','halloween','thanksgiving','anniversary','christmas')
      and (c.metadata->>'release_year') ~ '^[0-9]{4}$'
      and (c.metadata->>'release_year')::integer between p_from_year and p_to_year
  ),'[]'::jsonb);
end
$function$;

revoke all on function public.get_seasonal_cosmetic_archive(integer,integer)
  from public,anon,authenticated,service_role;
grant execute on function public.get_seasonal_cosmetic_archive(integer,integer)
  to anon,authenticated;

commit;
