begin;

-- Every stateful public widget is scoped to a published page. NULL remains the
-- legacy homepage scope, so existing guestbook posts, votes and reactions stay
-- attached to the homepage without data migration or loss.
alter table snoozer.guestbook_entries
  add column page_id uuid references snoozer.profile_pages(id) on delete cascade;
alter table snoozer.poll_votes
  add column page_id uuid references snoozer.profile_pages(id) on delete cascade;
alter table snoozer.profile_widget_reactions
  add column page_id uuid references snoozer.profile_pages(id) on delete cascade;

create index guestbook_page_status_time
  on snoozer.guestbook_entries(profile_id,page_id,status,created_at desc);
create index guestbook_page_visitor_time
  on snoozer.guestbook_entries(profile_id,page_id,visitor_hash,created_at desc);
create index poll_votes_page_time
  on snoozer.poll_votes(profile_id,page_id,poll_id,created_at desc);
create index profile_widget_reactions_page_key
  on snoozer.profile_widget_reactions(profile_id,page_id,reaction_key)
  where reaction_key is not null;

-- Public page lookups include the immutable page id so clients can pass the
-- exact published scope to guestbook, poll and reaction endpoints.
create or replace function public.get_published_profile_page(p_name text,p_slug text)
returns jsonb
language sql stable security definer
set search_path = ''
as $function$
  select jsonb_build_object(
    'id',v.page_id,
    'slug',v.slug,
    'title',v.title,
    'nav_label',v.nav_label,
    'sort_order',v.sort_order,
    'show_in_nav',v.show_in_nav,
    'indexable',v.indexable,
    'seo_title',v.seo_title,
    'seo_description',v.seo_description,
    'revision',v.revision,
    'content',v.content,
    'published_at',v.published_at
  )
  from snoozer.profiles p
  join snoozer.profile_pages page_row on page_row.profile_id=p.id
  join snoozer.published_profile_pages v
    on v.page_id=page_row.id and v.revision=page_row.published_revision
  where p.username=public.resolve_public_address(p_name)
    and p.published_revision is not null
    and not snoozer.public_profile_blocked(p.id,p.owner_id)
    and page_row.slug=p_slug
    and page_row.published_revision is not null
    and v.slug=p_slug
  limit 1
$function$;

create or replace function public.get_published_profile_page_by_id(p_name text,p_page uuid)
returns jsonb
language sql stable security definer
set search_path = ''
as $function$
  select jsonb_build_object(
    'id',v.page_id,
    'slug',v.slug,
    'title',v.title,
    'nav_label',v.nav_label,
    'sort_order',v.sort_order,
    'show_in_nav',v.show_in_nav,
    'indexable',v.indexable,
    'seo_title',v.seo_title,
    'seo_description',v.seo_description,
    'revision',v.revision,
    'content',v.content,
    'published_at',v.published_at
  )
  from snoozer.profiles p
  join snoozer.profile_pages page_row on page_row.profile_id=p.id
  join snoozer.published_profile_pages v
    on v.page_id=page_row.id and v.revision=page_row.published_revision
  where p.username=public.resolve_public_address(p_name)
    and p.published_revision is not null
    and not snoozer.public_profile_blocked(p.id,p.owner_id)
    and page_row.id=p_page
    and page_row.published_revision is not null
  limit 1
$function$;

create or replace function public.get_public_guestbook_page_entries(
  p_username text,p_page uuid,p_limit integer
)
returns jsonb
language sql stable security definer
set search_path = ''
as $function$
  select coalesce(jsonb_agg(jsonb_build_object(
    'id',items.id,'displayName',items.display_name,'message',items.message,'createdAt',items.created_at
  ) order by items.created_at asc),'[]'::jsonb)
  from (
    select e.id,e.display_name,e.message,e.created_at
    from snoozer.profiles p
    join snoozer.profile_pages page_row on page_row.profile_id=p.id
    join snoozer.published_profile_pages v
      on v.page_id=page_row.id and v.revision=page_row.published_revision
    join snoozer.guestbook_entries e on e.profile_id=p.id and e.page_id=p_page and e.status='approved'
    where p.username=public.resolve_public_address(p_username)
      and p.published_revision is not null
      and not snoozer.public_profile_blocked(p.id,p.owner_id)
      and page_row.id=p_page and page_row.published_revision is not null
      and v.content->'widgets'->'guestbook'->>'enabled'='true'
    order by e.created_at desc
    limit greatest(1,least(coalesce(p_limit,10),10))
  ) items
$function$;

create or replace function public.submit_profile_guestbook_page_entry(
  p_username text,p_page uuid,p_display_name text,p_message text,p_visitor_hash text
)
returns uuid
language plpgsql security definer
set search_path = ''
as $function$
declare
  v_profile_id uuid;
  owner_id uuid;
  entry_id uuid;
  widget jsonb;
begin
  if p_display_name is null or char_length(btrim(p_display_name)) not between 1 and 80
    or p_message is null or char_length(btrim(p_message)) not between 3 and 500
    or p_visitor_hash is null or p_visitor_hash !~ '^[0-9a-f]{64}$' then
    raise exception 'Invalid guestbook submission' using errcode='22023';
  end if;

  select p.id,p.owner_id,v.content->'widgets'->'guestbook'
    into v_profile_id,owner_id,widget
  from snoozer.profiles p
  join snoozer.profile_pages page_row on page_row.profile_id=p.id
  join snoozer.published_profile_pages v
    on v.page_id=page_row.id and v.revision=page_row.published_revision
  where p.username=public.resolve_public_address(p_username)
    and p.published_revision is not null
    and not snoozer.public_profile_blocked(p.id,p.owner_id)
    and page_row.id=p_page and page_row.published_revision is not null;
  if v_profile_id is null or widget->>'enabled'<>'true'
    or widget->>'submissionsOpen'<>'true' then
    raise exception 'Guestbook is unavailable' using errcode='P2011';
  end if;

  perform pg_advisory_xact_lock(hashtextextended(v_profile_id::text||':'||p_page::text||':'||p_visitor_hash,0));
  if (select count(*) from snoozer.guestbook_entries e
      where e.profile_id=v_profile_id and e.page_id=p_page
        and e.visitor_hash=p_visitor_hash and e.created_at>now()-interval '24 hours') >= 5 then
    raise exception 'Guestbook submission limit reached' using errcode='P2012';
  end if;
  if (select count(*) from snoozer.guestbook_entries e
      where e.profile_id=v_profile_id and e.page_id=p_page
        and e.created_at>now()-interval '24 hours') >= 500 then
    raise exception 'Guestbook is temporarily full' using errcode='P2013';
  end if;

  with old_entries as (
    select id from snoozer.guestbook_entries
    where profile_id=v_profile_id and page_id=p_page
      and status='rejected' and created_at<now()-interval '30 days'
    order by created_at limit 100
  )
  delete from snoozer.guestbook_entries e using old_entries o where e.id=o.id;

  insert into snoozer.guestbook_entries(profile_id,page_id,display_name,message,visitor_hash)
  values(v_profile_id,p_page,btrim(p_display_name),btrim(p_message),p_visitor_hash)
  returning id into entry_id;

  if not exists (
    select 1 from snoozer.account_notifications
    where user_id=owner_id and kind='guestbook_message'
      and created_at>now()-interval '1 hour'
  ) then
    insert into snoozer.account_notifications(user_id,kind,title,body)
    values(owner_id,'guestbook_message','New guestbook message',
      'A visitor left a message on one of your profile pages. Review it in Studio.');
  end if;

  return entry_id;
end
$function$;

create or replace function public.get_public_poll_page_results(
  p_username text,p_page uuid,p_poll uuid,p_visitor_hash text
)
returns jsonb
language sql stable security definer
set search_path = ''
as $function$
  select case when v.content->'widgets'->'poll'->>'enabled'='true'
    and v.content->'widgets'->'poll'->>'id'=p_poll::text
    and (
      v.content->'widgets'->'poll'->>'showResultsBeforeVote'='true'
      or v.content->'widgets'->'poll'->>'open'='false'
      or (v.content->'widgets'->'poll'->>'closesAt' is not null
        and (v.content->'widgets'->'poll'->>'closesAt')::timestamptz<=now())
      or exists(select 1 from snoozer.poll_votes mine
        where mine.profile_id=p.id and mine.page_id=p_page
          and mine.poll_id=p_poll and mine.visitor_hash=p_visitor_hash)
    )
    then jsonb_build_object('pollId',p_poll,'total',coalesce(t.total,0),'counts',coalesce(t.counts,'{}'::jsonb))
    else null end
  from snoozer.profiles p
  join snoozer.profile_pages page_row on page_row.profile_id=p.id
  join snoozer.published_profile_pages v
    on v.page_id=page_row.id and v.revision=page_row.published_revision
  left join lateral (
    select count(*)::integer as total,
      coalesce(jsonb_object_agg(counts.option_id::text,counts.votes),'{}'::jsonb) as counts
    from (
      select option_id,count(*)::integer as votes
      from snoozer.poll_votes
      where profile_id=p.id and page_id=p_page and poll_id=p_poll
      group by option_id
    ) counts
  ) t on true
  where p.username=public.resolve_public_address(p_username)
    and p.published_revision is not null
    and not snoozer.public_profile_blocked(p.id,p.owner_id)
    and page_row.id=p_page and page_row.published_revision is not null
    and v.content->'widgets'->'poll'->>'id'=p_poll::text
  limit 1
$function$;

create or replace function public.submit_public_poll_page_vote(
  p_username text,p_page uuid,p_poll uuid,p_option uuid,p_visitor_hash text
)
returns jsonb
language plpgsql security definer
set search_path = ''
as $function$
declare
  v_profile uuid;
  poll_config jsonb;
  inserted_count integer;
  total integer;
  counts jsonb;
begin
  if p_visitor_hash is null or p_visitor_hash !~ '^[0-9a-f]{64}$' then
    raise exception 'Invalid voting token' using errcode='22023';
  end if;

  select p.id,v.content->'widgets'->'poll' into v_profile,poll_config
  from snoozer.profiles p
  join snoozer.profile_pages page_row on page_row.profile_id=p.id
  join snoozer.published_profile_pages v
    on v.page_id=page_row.id and v.revision=page_row.published_revision
  where p.username=public.resolve_public_address(p_username)
    and p.published_revision is not null
    and not snoozer.public_profile_blocked(p.id,p.owner_id)
    and page_row.id=p_page and page_row.published_revision is not null;
  if v_profile is null or poll_config is null or poll_config->>'enabled'<>'true'
    or poll_config->>'id'<>p_poll::text then
    raise exception 'Poll unavailable' using errcode='P2020';
  end if;
  if poll_config->>'open'<>'true'
    or (poll_config->>'closesAt' is not null and (poll_config->>'closesAt')::timestamptz<=now()) then
    raise exception 'Poll is closed' using errcode='P2021';
  end if;
  if not exists(select 1 from jsonb_array_elements(poll_config->'options') o where o->>'id'=p_option::text) then
    raise exception 'Invalid poll option' using errcode='22023';
  end if;

  perform pg_advisory_xact_lock(hashtextextended(p_page::text||':'||p_poll::text||':'||p_visitor_hash,0));
  insert into snoozer.poll_votes(profile_id,page_id,poll_id,option_id,visitor_hash)
  values(v_profile,p_page,p_poll,p_option,p_visitor_hash)
  on conflict do nothing;
  get diagnostics inserted_count=row_count;

  select coalesce(sum(votes),0)::integer,
    coalesce(jsonb_object_agg(option_id::text,votes),'{}'::jsonb)
  into total,counts
  from (
    select option_id,count(*)::integer as votes
    from snoozer.poll_votes
    where profile_id=v_profile and page_id=p_page and poll_id=p_poll
    group by option_id
  ) grouped;

  return jsonb_build_object('accepted',inserted_count=1,'pollId',p_poll,'total',coalesce(total,0),'counts',coalesce(counts,'{}'::jsonb));
end
$function$;

create or replace function public.get_public_profile_page_reactions(
  p_username text,p_page uuid,p_visitor_hash text
)
returns jsonb
language plpgsql stable security definer
set search_path = ''
as $function$
declare
  v_profile uuid;
  v_counts jsonb;
  v_total integer;
  v_selected text;
begin
  if p_username is null or p_visitor_hash is null or p_visitor_hash !~ '^[0-9a-f]{64}$' then
    raise exception 'Invalid reaction lookup' using errcode='22023';
  end if;
  select p.id into v_profile
  from snoozer.profiles p
  join snoozer.profile_pages page_row on page_row.profile_id=p.id
  join snoozer.published_profile_pages v
    on v.page_id=page_row.id and v.revision=page_row.published_revision
  where p.username=public.resolve_public_address(p_username)
    and p.published_revision is not null
    and not snoozer.public_profile_blocked(p.id,p.owner_id)
    and page_row.id=p_page and page_row.published_revision is not null
    and v.content->'widgets'->'reactions'->>'enabled'='true';
  if v_profile is null then raise exception 'Reactions unavailable' using errcode='P2020'; end if;

  select jsonb_build_object(
    'heart',count(*) filter(where reaction_key='heart')::integer,
    'fire',count(*) filter(where reaction_key='fire')::integer,
    'clap',count(*) filter(where reaction_key='clap')::integer,
    'sparkles',count(*) filter(where reaction_key='sparkles')::integer,
    'eyes',count(*) filter(where reaction_key='eyes')::integer
  ),count(*)::integer
  into v_counts,v_total
  from snoozer.profile_widget_reactions
  where profile_id=v_profile and page_id=p_page and reaction_key is not null;

  select reaction_key into v_selected from snoozer.profile_widget_reactions
  where profile_id=v_profile and page_id=p_page and visitor_hash=p_visitor_hash;

  return jsonb_build_object('counts',coalesce(v_counts,'{}'::jsonb),'total',coalesce(v_total,0),'selected',v_selected);
end
$function$;

create or replace function public.set_public_profile_page_reaction(
  p_username text,p_page uuid,p_visitor_hash text,p_reaction text
)
returns jsonb
language plpgsql security definer
set search_path = ''
as $function$
declare
  v_profile uuid;
  last_change timestamptz;
begin
  if p_username is null or p_visitor_hash is null or p_visitor_hash !~ '^[0-9a-f]{64}$'
    or (p_reaction is not null and p_reaction not in ('heart','fire','clap','sparkles','eyes')) then
    raise exception 'Invalid reaction' using errcode='22023';
  end if;
  select p.id into v_profile
  from snoozer.profiles p
  join snoozer.profile_pages page_row on page_row.profile_id=p.id
  join snoozer.published_profile_pages v
    on v.page_id=page_row.id and v.revision=page_row.published_revision
  where p.username=public.resolve_public_address(p_username)
    and p.published_revision is not null
    and not snoozer.public_profile_blocked(p.id,p.owner_id)
    and page_row.id=p_page and page_row.published_revision is not null
    and v.content->'widgets'->'reactions'->>'enabled'='true';
  if v_profile is null then raise exception 'Reactions unavailable' using errcode='P2020'; end if;

  perform pg_advisory_xact_lock(hashtextextended(v_profile::text||':'||p_page::text||':'||p_visitor_hash,0));
  select updated_at into last_change from snoozer.profile_widget_reactions
    where profile_id=v_profile and page_id=p_page and visitor_hash=p_visitor_hash;
  if found and last_change>now()-interval '10 seconds' then
    raise exception 'Reaction changes are rate limited' using errcode='P2601';
  end if;

  insert into snoozer.profile_widget_reactions(profile_id,page_id,visitor_hash,reaction_key)
  values(v_profile,p_page,p_visitor_hash,p_reaction)
  on conflict(profile_id,visitor_hash) do update
    set page_id=excluded.page_id,reaction_key=excluded.reaction_key,updated_at=now();

  return public.get_public_profile_page_reactions(p_username,p_page,p_visitor_hash);
end
$function$;


create or replace function public.submit_guestbook_entry_report(
  p_name text,p_entry uuid,p_category text,p_reason text
)
returns uuid
language plpgsql security definer
set search_path = ''
as $function$
declare
  actor uuid := snoozer.verified_user();
  target uuid;
  report_id uuid;
begin
  if p_category not in ('spam','phishing','impersonation','harassment','malware','copyright','other')
    or length(coalesce(p_reason,'')) not between 15 and 1000 then
    raise exception 'Invalid report' using errcode='22023';
  end if;

  select p.id into target
  from snoozer.profiles p
  join snoozer.published_profiles root_page
    on root_page.profile_id=p.id and root_page.revision=p.published_revision
  join snoozer.guestbook_entries e
    on e.profile_id=p.id and e.id=p_entry and e.status='approved'
  where p.username=p_name and p.published_revision is not null
    and (
      (e.page_id is null and root_page.widgets->'guestbook'->>'enabled'='true')
      or exists (
        select 1
        from snoozer.profile_pages page_row
        join snoozer.published_profile_pages v
          on v.page_id=page_row.id and v.revision=page_row.published_revision
        where page_row.id=e.page_id
          and page_row.profile_id=p.id
          and page_row.published_revision is not null
          and v.content->'widgets'->'guestbook'->>'enabled'='true'
      )
    );
  if target is null then raise exception 'Guestbook entry not found' using errcode='22023'; end if;
  if exists(select 1 from snoozer.profiles where id=target and owner_id=actor) then
    raise exception 'Cannot report own Guestbook entry' using errcode='42501';
  end if;

  perform pg_advisory_xact_lock(hashtextextended(actor::text,527));
  if (select count(*) from snoozer.moderation_reports
      where reporter_id=actor and created_at>now()-interval '24 hours')>=3
    or exists(select 1 from snoozer.moderation_reports
      where reporter_id=actor and guestbook_entry_id=p_entry
        and created_at>now()-interval '24 hours') then
    raise exception 'Reporting limit reached' using errcode='42901';
  end if;

  insert into snoozer.moderation_reports(
    reporter_id,profile_id,category,reason,guestbook_entry_id
  ) values(actor,target,p_category,p_reason,p_entry)
  returning id into report_id;
  return report_id;
end
$function$;

revoke all on function public.get_published_profile_page_by_id(text,uuid),
  public.get_public_guestbook_page_entries(text,uuid,integer),
  public.submit_profile_guestbook_page_entry(text,uuid,text,text,text),
  public.get_public_poll_page_results(text,uuid,uuid,text),
  public.submit_public_poll_page_vote(text,uuid,uuid,uuid,text),
  public.get_public_profile_page_reactions(text,uuid,text),
  public.set_public_profile_page_reaction(text,uuid,text,text)
  from public,anon,authenticated,service_role;
grant execute on function public.get_published_profile_page_by_id(text,uuid)
  to anon,authenticated;
grant execute on function public.get_public_guestbook_page_entries(text,uuid,integer),
  public.submit_profile_guestbook_page_entry(text,uuid,text,text,text),
  public.get_public_poll_page_results(text,uuid,uuid,text),
  public.submit_public_poll_page_vote(text,uuid,uuid,uuid,text),
  public.get_public_profile_page_reactions(text,uuid,text),
  public.set_public_profile_page_reaction(text,uuid,text,text)
  to service_role;

notify pgrst,'reload schema';
commit;
