begin;

-- One ownership-checked read consolidates the Studio dashboard into a bounded
-- database snapshot. All values are derived from existing daily aggregates;
-- this migration does not add tracking dimensions or alter collection.
create function public.get_my_profile_analytics_snapshot(
  p_profile uuid,
  p_start date default null,
  p_end date default null,
  p_previous_start date default null,
  p_previous_end date default null
)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  actor uuid := snoozer.verified_user();
  owner_id uuid;
  retention_days integer;
  activation_day date;
  reporting_minimum_day date;
  today_utc date := (now() at time zone 'UTC')::date;
  minimum_day date;
  current_start date;
  current_end date;
  previous_start date;
  previous_end date;
  comparison_available boolean := false;
  daily_json jsonb;
  totals_json jsonb;
  links_json jsonb;
  traffic_json jsonb;
  campaigns_json jsonb;
  countries_json jsonb;
begin
  if p_profile is null then
    raise exception 'Profile unavailable' using errcode = '22023';
  end if;

  select p.owner_id into owner_id
  from snoozer.profiles p
  where p.id = p_profile and p.owner_id = actor;

  if owner_id is null then
    raise exception 'Profile unavailable' using errcode = '42501';
  end if;

  select (e.plan).analytics_days into retention_days
  from snoozer.effective_plan(owner_id) e;

  if retention_days is null or retention_days <= 0 then
    raise exception 'Analytics are unavailable for this account' using errcode = '42501';
  end if;

  minimum_day := today_utc - retention_days + 1;
  select coalesce((pp.activated_at at time zone 'UTC')::date, today_utc)
    into activation_day
  from snoozer.profiles p
  left join snoozer.published_profiles pp
    on pp.profile_id = p.id and pp.revision = p.published_revision
  where p.id = p_profile;
  reporting_minimum_day := greatest(minimum_day, coalesce(activation_day, today_utc));
  current_end := least(coalesce(p_end, today_utc), today_utc);
  if p_start is null then
    select coalesce(min(d.day), today_utc) into current_start
    from snoozer.profile_view_days d
    where d.profile_id = p_profile and d.day between reporting_minimum_day and current_end;
    current_start := greatest(current_start, reporting_minimum_day);
  else
    current_start := greatest(p_start, reporting_minimum_day);
  end if;

  if current_start > current_end then
    raise exception 'Invalid analytics date range' using errcode = '22023';
  end if;

  if (p_previous_start is null) <> (p_previous_end is null) then
    raise exception 'Both comparison dates must be supplied together' using errcode = '22023';
  end if;

  if p_previous_start is not null then
    if p_previous_end < p_previous_start or p_previous_end >= current_start then
      raise exception 'Invalid comparison date range' using errcode = '22023';
    end if;
    if p_previous_start >= reporting_minimum_day then
      previous_start := p_previous_start;
      previous_end := p_previous_end;
      comparison_available := true;
    end if;
  end if;

  select coalesce(jsonb_agg(
    jsonb_build_object('day', d.day, 'views', d.views, 'clicks', d.clicks)
    order by d.day desc
  ), '[]'::jsonb)
  into daily_json
  from snoozer.profile_view_days d
  where d.profile_id = p_profile
    and d.day between current_start and current_end;

  select jsonb_build_object(
    'current_views', coalesce(sum(d.views) filter (where d.day between current_start and current_end), 0),
    'current_clicks', coalesce(sum(d.clicks) filter (where d.day between current_start and current_end), 0),
    'previous_views', case when comparison_available
      then coalesce(sum(d.views) filter (where d.day between previous_start and previous_end), 0)
      else null end,
    'previous_clicks', case when comparison_available
      then coalesce(sum(d.clicks) filter (where d.day between previous_start and previous_end), 0)
      else null end,
    'period_days', (current_end - current_start) + 1
  )
  into totals_json
  from snoozer.profile_view_days d
  where d.profile_id = p_profile
    and (
      d.day between current_start and current_end
      or (comparison_available and d.day between previous_start and previous_end)
    );

  select coalesce(jsonb_agg(
    jsonb_build_object(
      'label', l.label,
      'url', l.url,
      'clicks', l.current_clicks,
      'previous_clicks', l.previous_clicks
    )
    order by l.current_clicks desc, l.label asc, l.url asc
  ), '[]'::jsonb)
  into links_json
  from (
    select d.label, d.url,
      coalesce(sum(d.clicks) filter (where d.day between current_start and current_end), 0)::bigint as current_clicks,
      case when comparison_available
        then coalesce(sum(d.clicks) filter (where d.day between previous_start and previous_end), 0)::bigint
        else 0::bigint end as previous_clicks
    from snoozer.profile_link_days d
    where d.profile_id = p_profile
      and (
        d.day between current_start and current_end
        or (comparison_available and d.day between previous_start and previous_end)
      )
    group by d.label, d.url
    order by current_clicks desc, d.label asc, d.url asc
    limit 100
  ) l;

  select coalesce(jsonb_agg(
    jsonb_build_object(
      'source', t.source,
      'device', t.device,
      'views', t.current_views,
      'clicks', t.current_clicks,
      'previous_views', t.previous_views,
      'previous_clicks', t.previous_clicks
    )
    order by t.current_views desc, t.current_clicks desc, t.source, t.device
  ), '[]'::jsonb)
  into traffic_json
  from (
    select d.source, d.device,
      coalesce(sum(d.views) filter (where d.day between current_start and current_end), 0)::bigint as current_views,
      coalesce(sum(d.clicks) filter (where d.day between current_start and current_end), 0)::bigint as current_clicks,
      case when comparison_available
        then coalesce(sum(d.views) filter (where d.day between previous_start and previous_end), 0)::bigint
        else 0::bigint end as previous_views,
      case when comparison_available
        then coalesce(sum(d.clicks) filter (where d.day between previous_start and previous_end), 0)::bigint
        else 0::bigint end as previous_clicks
    from snoozer.profile_traffic_days d
    where d.profile_id = p_profile
      and (
        d.day between current_start and current_end
        or (comparison_available and d.day between previous_start and previous_end)
      )
    group by d.source, d.device
  ) t;

  select coalesce(jsonb_agg(
    jsonb_build_object(
      'id', c.campaign_id,
      'label', c.campaign_label,
      'views', c.current_views,
      'clicks', c.current_clicks,
      'previous_views', c.previous_views,
      'previous_clicks', c.previous_clicks
    )
    order by c.current_views desc, c.current_clicks desc, c.campaign_label asc
  ), '[]'::jsonb)
  into campaigns_json
  from (
    select d.campaign_id,
      coalesce(max(a.label), 'No campaign') as campaign_label,
      coalesce(sum(d.views) filter (where d.day between current_start and current_end), 0)::bigint as current_views,
      coalesce(sum(d.clicks) filter (where d.day between current_start and current_end), 0)::bigint as current_clicks,
      case when comparison_available
        then coalesce(sum(d.views) filter (where d.day between previous_start and previous_end), 0)::bigint
        else 0::bigint end as previous_views,
      case when comparison_available
        then coalesce(sum(d.clicks) filter (where d.day between previous_start and previous_end), 0)::bigint
        else 0::bigint end as previous_clicks
    from snoozer.profile_traffic_days d
    left join snoozer.analytics_campaigns a
      on a.id = d.campaign_id and a.profile_id = d.profile_id
    where d.profile_id = p_profile
      and (
        d.day between current_start and current_end
        or (comparison_available and d.day between previous_start and previous_end)
      )
    group by d.campaign_id
  ) c;

  select coalesce(jsonb_agg(
    jsonb_build_object(
      'country_code', c.country_code,
      'views', c.views,
      'clicks', c.clicks
    )
    order by c.views desc, c.country_code asc
  ), '[]'::jsonb)
  into countries_json
  from (
    select d.country_code, sum(d.views)::bigint as views, sum(d.clicks)::bigint as clicks
    from snoozer.profile_country_days d
    where d.profile_id = p_profile
      and d.day between current_start and current_end
    group by d.country_code
    having sum(d.views) >= 3
    order by sum(d.views) desc, d.country_code asc
    limit 300
  ) c;

  return jsonb_build_object(
    'meta', jsonb_build_object(
      'range_start', current_start,
      'range_end', current_end,
      'previous_start', previous_start,
      'previous_end', previous_end,
      'retention_days', retention_days,
      'comparison_available', comparison_available
    ),
    'totals', totals_json,
    'daily', daily_json,
    'links', links_json,
    'traffic', traffic_json,
    'campaigns', campaigns_json,
    'countries', countries_json
  );
end;
$$;

revoke all on function public.get_my_profile_analytics_snapshot(uuid,date,date,date,date)
  from public, anon, authenticated, service_role;
grant execute on function public.get_my_profile_analytics_snapshot(uuid,date,date,date,date)
  to authenticated;

commit;
