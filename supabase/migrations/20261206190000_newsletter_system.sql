begin;

create or replace function snoozer.newsletter_blocks_valid(p_blocks jsonb)
returns boolean language plpgsql immutable set search_path=''
as $function$
declare item jsonb; block_type text; item_text text; item_url text;
begin
  if p_blocks is null or jsonb_typeof(p_blocks)<>'array' or jsonb_array_length(p_blocks)>40 then return false; end if;
  for item in select value from jsonb_array_elements(p_blocks) loop
    if jsonb_typeof(item)<>'object' then return false; end if;
    block_type:=item->>'type';
    if block_type not in ('heading','paragraph','quote','image','button','divider','spacer') then return false; end if;
    if coalesce(item->>'id','') !~ '^[0-9a-fA-F-]{36}$' then return false; end if;
    item_text:=coalesce(item->>'text','');
    if char_length(item_text)>5000 then return false; end if;
    if block_type='heading' and (char_length(btrim(item_text))<1 or char_length(item_text)>180) then return false; end if;
    if block_type in ('paragraph','quote') and char_length(item_text)>3000 then return false; end if;
    if block_type in ('image','button') then
      item_url:=coalesce(item->>'url','');
      if item_url !~* '^https://[^[:space:]]{1,1500}$' then return false; end if;
      if block_type='image' and char_length(coalesce(item->>'alt',''))>180 then return false; end if;
      if block_type='button' and (char_length(btrim(coalesce(item->>'label','')))<1 or char_length(item->>'label')>80) then return false; end if;
    end if;
  end loop;
  return true;
exception when others then return false;
end $function$;

create table snoozer.newsletter_audiences (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references auth.users(id) on delete cascade,
  profile_id uuid not null references snoozer.profiles(id) on delete cascade,
  name text not null default 'Newsletter',
  description text not null default '',
  signup_enabled boolean not null default false,
  signup_heading text not null default 'Stay in the loop',
  signup_description text not null default 'Get occasional updates straight to your inbox.',
  signup_button text not null default 'Subscribe',
  sender_name text not null default '',
  sender_email text,
  reply_to_email text,
  theme jsonb not null default '{"style":"minimal","accent":"#8b5cf6"}'::jsonb,
  provider_list_key text,
  provider_state text not null default 'not_connected',
  provider_last_error text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique(profile_id), unique(owner_id,profile_id),
  check (char_length(btrim(name)) between 1 and 80),
  check (char_length(description)<=500),
  check (char_length(btrim(signup_heading)) between 1 and 90),
  check (char_length(signup_description)<=240),
  check (char_length(btrim(signup_button)) between 1 and 32),
  check (char_length(sender_name)<=80),
  check (sender_email is null or (char_length(sender_email)<=254 and sender_email ~* '^[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}$')),
  check (reply_to_email is null or (char_length(reply_to_email)<=254 and reply_to_email ~* '^[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}$')),
  check (jsonb_typeof(theme)='object'),
  check (provider_state in ('not_connected','ready','syncing','error','paused'))
);

create table snoozer.newsletter_subscribers (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references auth.users(id) on delete cascade,
  profile_id uuid not null,
  audience_id uuid not null references snoozer.newsletter_audiences(id) on delete cascade,
  email text not null,
  status text not null default 'pending',
  source_page text not null default '',
  consent_version text not null default 'newsletter-consent-v1',
  requested_at timestamptz not null default now(),
  confirmed_at timestamptz,
  unsubscribed_at timestamptz,
  provider_synced_at timestamptz,
  provider_contact_key text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  foreign key(owner_id,profile_id) references snoozer.profiles(owner_id,id) on delete cascade,
  check (char_length(email) between 3 and 254 and email=lower(btrim(email))),
  check (status in ('pending','active','unsubscribed','bounced','complaint')),
  check (char_length(source_page)<=64),
  check (char_length(consent_version) between 1 and 64)
);
create unique index newsletter_subscribers_audience_email_uidx on snoozer.newsletter_subscribers(audience_id,lower(email));
create index newsletter_subscribers_owner_status_idx on snoozer.newsletter_subscribers(owner_id,status,created_at desc);
create index newsletter_subscribers_audience_status_idx on snoozer.newsletter_subscribers(audience_id,status,created_at desc);

create table snoozer.newsletter_consent_events (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references auth.users(id) on delete cascade,
  profile_id uuid not null,
  audience_id uuid not null references snoozer.newsletter_audiences(id) on delete cascade,
  subscriber_id uuid not null references snoozer.newsletter_subscribers(id) on delete cascade,
  event_type text not null,
  consent_version text not null,
  source_page text not null default '',
  occurred_at timestamptz not null default now(),
  metadata jsonb not null default '{}'::jsonb,
  foreign key(owner_id,profile_id) references snoozer.profiles(owner_id,id) on delete cascade,
  check (event_type in ('subscribe_requested','subscribe_confirmed','unsubscribe','bounce','complaint','suppressed')),
  check (char_length(consent_version)<=64 and char_length(source_page)<=64),
  check (jsonb_typeof(metadata)='object')
);
create index newsletter_consent_events_subscriber_idx on snoozer.newsletter_consent_events(subscriber_id,occurred_at desc);

create table snoozer.newsletter_confirmation_tokens (
  id uuid primary key default gen_random_uuid(),
  subscriber_id uuid not null references snoozer.newsletter_subscribers(id) on delete cascade,
  token_hash text not null unique check (token_hash ~ '^[0-9a-f]{64}$'),
  expires_at timestamptz not null,
  consumed_at timestamptz,
  created_at timestamptz not null default now()
);
create index newsletter_confirmation_tokens_expiry_idx on snoozer.newsletter_confirmation_tokens(expires_at) where consumed_at is null;

create table snoozer.newsletter_campaigns (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references auth.users(id) on delete cascade,
  profile_id uuid not null,
  audience_id uuid not null references snoozer.newsletter_audiences(id) on delete cascade,
  title text not null,
  subject text not null,
  preheader text not null default '',
  blocks jsonb not null default '[]'::jsonb,
  revision integer not null default 1,
  status text not null default 'draft',
  scheduled_at timestamptz,
  queued_at timestamptz,
  submitted_at timestamptz,
  sent_at timestamptz,
  recipient_count integer not null default 0,
  delivered_count integer not null default 0,
  bounce_count integer not null default 0,
  unsubscribe_count integer not null default 0,
  complaint_count integer not null default 0,
  provider_campaign_key text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  foreign key(owner_id,profile_id) references snoozer.profiles(owner_id,id) on delete cascade,
  check (char_length(btrim(title)) between 1 and 100),
  check (char_length(btrim(subject)) between 1 and 120),
  check (char_length(preheader)<=180),
  check (revision>=1),
  check (status in ('draft','scheduled','queued','processing','submitted','sent','failed','cancelled','review')),
  check (recipient_count>=0 and delivered_count>=0 and bounce_count>=0 and unsubscribe_count>=0 and complaint_count>=0),
  check (snoozer.newsletter_blocks_valid(blocks))
);
create index newsletter_campaigns_owner_profile_idx on snoozer.newsletter_campaigns(owner_id,profile_id,created_at desc);

create table snoozer.newsletter_campaign_jobs (
  id uuid primary key default gen_random_uuid(),
  campaign_id uuid not null unique references snoozer.newsletter_campaigns(id) on delete cascade,
  owner_id uuid not null references auth.users(id) on delete cascade,
  profile_id uuid not null,
  state text not null default 'queued',
  scheduled_at timestamptz not null,
  attempts integer not null default 0,
  next_attempt_at timestamptz not null default now(),
  lease_until timestamptz,
  provider_campaign_key text,
  last_error_code text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  foreign key(owner_id,profile_id) references snoozer.profiles(owner_id,id) on delete cascade,
  check (state in ('queued','leased','submitted','complete','failed','review','cancelled')),
  check (attempts between 0 and 5)
);
create index newsletter_campaign_jobs_due_idx on snoozer.newsletter_campaign_jobs(state,next_attempt_at,scheduled_at);

create table snoozer.newsletter_usage (
  owner_id uuid not null references auth.users(id) on delete cascade,
  period_start date not null,
  recipients_reserved integer not null default 0,
  recipients_submitted integer not null default 0,
  updated_at timestamptz not null default now(),
  primary key(owner_id,period_start),
  check (recipients_reserved>=0 and recipients_submitted>=0)
);

create table snoozer.newsletter_rate_limits (
  fingerprint text primary key check (fingerprint ~ '^[0-9a-f]{64}$'),
  window_started_at timestamptz not null,
  request_count integer not null default 0,
  updated_at timestamptz not null default now(),
  check (request_count between 0 and 1000)
);

create table snoozer.newsletter_provider_events (
  id uuid primary key default gen_random_uuid(),
  provider_event_key text not null unique,
  list_key text not null,
  event_type text not null,
  email_hash text not null check (email_hash ~ '^[0-9a-f]{64}$'),
  processed_at timestamptz not null default now(),
  check (event_type in ('delivered','bounce','complaint','unsubscribe','campaign_sent'))
);

create table snoozer.newsletter_campaign_content_tokens (
  id uuid primary key default gen_random_uuid(),
  campaign_id uuid not null references snoozer.newsletter_campaigns(id) on delete cascade,
  token_hash text not null unique check (token_hash ~ '^[0-9a-f]{64}$'),
  expires_at timestamptz not null,
  created_at timestamptz not null default now()
);
create index newsletter_campaign_content_tokens_expiry_idx on snoozer.newsletter_campaign_content_tokens(expires_at);

alter table snoozer.newsletter_audiences enable row level security;
alter table snoozer.newsletter_subscribers enable row level security;
alter table snoozer.newsletter_consent_events enable row level security;
alter table snoozer.newsletter_confirmation_tokens enable row level security;
alter table snoozer.newsletter_campaigns enable row level security;
alter table snoozer.newsletter_campaign_jobs enable row level security;
alter table snoozer.newsletter_usage enable row level security;
alter table snoozer.newsletter_rate_limits enable row level security;
alter table snoozer.newsletter_provider_events enable row level security;
alter table snoozer.newsletter_campaign_content_tokens enable row level security;
revoke all on snoozer.newsletter_audiences,snoozer.newsletter_subscribers,snoozer.newsletter_consent_events,
  snoozer.newsletter_confirmation_tokens,snoozer.newsletter_campaigns,snoozer.newsletter_campaign_jobs,
  snoozer.newsletter_usage,snoozer.newsletter_rate_limits,snoozer.newsletter_provider_events,
  snoozer.newsletter_campaign_content_tokens from public,anon,authenticated,service_role;
revoke all on function snoozer.newsletter_blocks_valid(jsonb) from public,anon,authenticated,service_role;

create or replace function public.newsletter_get_my_dashboard(p_profile uuid)
returns jsonb language plpgsql stable security definer set search_path=''
as $function$
declare actor uuid:=snoozer.verified_user(); result jsonb;
begin
  if not exists(select 1 from snoozer.profiles p where p.id=p_profile and p.owner_id=actor) then
    raise exception 'Profile not found' using errcode='42501';
  end if;
  select jsonb_build_object(
    'audience',case when a.id is null then null else jsonb_build_object(
      'id',a.id,'name',a.name,'description',a.description,'signupEnabled',a.signup_enabled,
      'signupHeading',a.signup_heading,'signupDescription',a.signup_description,'signupButton',a.signup_button,
      'senderName',a.sender_name,'senderEmail',a.sender_email,'replyToEmail',a.reply_to_email,
      'theme',a.theme,'providerState',a.provider_state,'providerReady',a.provider_list_key is not null
    ) end,
    'subscribers',jsonb_build_object(
      'active',count(s.id) filter(where s.status='active'),
      'pending',count(s.id) filter(where s.status='pending'),
      'unsubscribed',count(s.id) filter(where s.status='unsubscribed'),
      'bounced',count(s.id) filter(where s.status='bounced'),
      'complaints',count(s.id) filter(where s.status='complaint')
    ),
    'campaigns',jsonb_build_object(
      'drafts',(select count(*) from snoozer.newsletter_campaigns c where c.profile_id=p_profile and c.owner_id=actor and c.status='draft'),
      'scheduled',(select count(*) from snoozer.newsletter_campaigns c where c.profile_id=p_profile and c.owner_id=actor and c.status='scheduled'),
      'submitted',(select count(*) from snoozer.newsletter_campaigns c where c.profile_id=p_profile and c.owner_id=actor and c.status in ('submitted','sent'))
    )
  ) into result
  from snoozer.profiles p
  left join snoozer.newsletter_audiences a on a.profile_id=p.id and a.owner_id=p.owner_id
  left join snoozer.newsletter_subscribers s on s.audience_id=a.id
  where p.id=p_profile and p.owner_id=actor
  group by a.id,a.name,a.description,a.signup_enabled,a.signup_heading,a.signup_description,
    a.signup_button,a.sender_name,a.sender_email,a.reply_to_email,a.theme,a.provider_state,a.provider_list_key;
  return coalesce(result,jsonb_build_object('audience',null,'subscribers',jsonb_build_object(
    'active',0,'pending',0,'unsubscribed',0,'bounced',0,'complaints',0
  ),'campaigns',jsonb_build_object('drafts',0,'scheduled',0,'submitted',0)));
end
$function$;

create or replace function public.newsletter_upsert_audience(
  p_profile uuid,p_name text,p_description text,p_signup_enabled boolean,
  p_signup_heading text,p_signup_description text,p_signup_button text,
  p_sender_name text,p_sender_email text,p_reply_to_email text,p_theme jsonb
) returns uuid language plpgsql security definer set search_path=''
as $function$
declare actor uuid:=snoozer.verified_user(); result_id uuid;
begin
  if not exists(select 1 from snoozer.profiles p where p.id=p_profile and p.owner_id=actor) then
    raise exception 'Profile not found' using errcode='42501';
  end if;
  insert into snoozer.newsletter_audiences(owner_id,profile_id,name,description,signup_enabled,
    signup_heading,signup_description,signup_button,sender_name,sender_email,reply_to_email,theme)
  values(actor,p_profile,btrim(p_name),coalesce(p_description,''),coalesce(p_signup_enabled,false),
    btrim(p_signup_heading),coalesce(p_signup_description,''),btrim(p_signup_button),
    coalesce(nullif(btrim(p_sender_name),''),(select display_name from snoozer.profiles where id=p_profile)),
    nullif(lower(btrim(p_sender_email)),''),nullif(lower(btrim(p_reply_to_email)),''),coalesce(p_theme,'{"style":"minimal","accent":"#8b5cf6"}'::jsonb))
  on conflict(profile_id) do update set
    name=excluded.name,description=excluded.description,signup_enabled=excluded.signup_enabled,
    signup_heading=excluded.signup_heading,signup_description=excluded.signup_description,signup_button=excluded.signup_button,
    sender_name=excluded.sender_name,sender_email=excluded.sender_email,reply_to_email=excluded.reply_to_email,
    theme=excluded.theme,updated_at=now()
  where snoozer.newsletter_audiences.owner_id=actor
  returning id into result_id;
  if result_id is null then raise exception 'Audience could not be saved' using errcode='42501'; end if;
  return result_id;
end
$function$;

create or replace function public.newsletter_list_my_subscribers(
  p_profile uuid,p_search text default '',p_status text default 'all',p_limit integer default 50,p_offset integer default 0
) returns jsonb language plpgsql stable security definer set search_path=''
as $function$
declare actor uuid:=snoozer.verified_user(); audience uuid; total_count bigint; rows_json jsonb;
begin
  if p_status not in ('all','active','pending','unsubscribed','bounced','complaint') then
    raise exception 'Invalid subscriber status' using errcode='22023';
  end if;
  select a.id into audience from snoozer.newsletter_audiences a where a.profile_id=p_profile and a.owner_id=actor;
  if audience is null then return jsonb_build_object('rows','[]'::jsonb,'total',0); end if;
  select count(*) into total_count from snoozer.newsletter_subscribers s
  where s.audience_id=audience and (p_status='all' or s.status=p_status)
    and (coalesce(btrim(p_search),'')='' or s.email ilike '%'||left(btrim(p_search),100)||'%');
  select coalesce(jsonb_agg(jsonb_build_object(
    'id',q.id,'email',q.email,'status',q.status,'sourcePage',q.source_page,
    'joinedAt',q.created_at,'confirmedAt',q.confirmed_at,'unsubscribedAt',q.unsubscribed_at
  ) order by q.created_at desc),'[]'::jsonb) into rows_json
  from (
    select s.* from snoozer.newsletter_subscribers s
    where s.audience_id=audience and (p_status='all' or s.status=p_status)
      and (coalesce(btrim(p_search),'')='' or s.email ilike '%'||left(btrim(p_search),100)||'%')
    order by s.created_at desc limit least(greatest(coalesce(p_limit,50),1),100)
    offset least(greatest(coalesce(p_offset,0),0),10000)
  ) q;
  return jsonb_build_object('rows',rows_json,'total',total_count);
end
$function$;

create or replace function public.newsletter_list_my_campaigns(p_profile uuid)
returns jsonb language plpgsql stable security definer set search_path=''
as $function$
declare actor uuid:=snoozer.verified_user(); result jsonb;
begin
  if not exists(select 1 from snoozer.profiles p where p.id=p_profile and p.owner_id=actor) then
    raise exception 'Profile not found' using errcode='42501';
  end if;
  select coalesce(jsonb_agg(jsonb_build_object(
    'id',c.id,'title',c.title,'subject',c.subject,'preheader',c.preheader,'revision',c.revision,
    'status',c.status,'scheduledAt',c.scheduled_at,'submittedAt',c.submitted_at,'sentAt',c.sent_at,
    'recipientCount',c.recipient_count,'deliveredCount',c.delivered_count,'bounceCount',c.bounce_count,
    'unsubscribeCount',c.unsubscribe_count,'complaintCount',c.complaint_count,'blocks',c.blocks,
    'createdAt',c.created_at,'updatedAt',c.updated_at
  ) order by c.updated_at desc),'[]'::jsonb) into result
  from snoozer.newsletter_campaigns c where c.profile_id=p_profile and c.owner_id=actor;
  return result;
end
$function$;

create or replace function public.newsletter_save_campaign(
  p_profile uuid,p_campaign uuid,p_expected_revision integer,
  p_title text,p_subject text,p_preheader text,p_blocks jsonb
) returns jsonb language plpgsql security definer set search_path=''
as $function$
declare actor uuid:=snoozer.verified_user(); audience uuid; saved uuid; revision_now integer;
begin
  select a.id into audience from snoozer.newsletter_audiences a
  where a.profile_id=p_profile and a.owner_id=actor;
  if audience is null then raise exception 'Create a newsletter audience first' using errcode='P0002'; end if;
  if not snoozer.newsletter_blocks_valid(p_blocks) then raise exception 'Invalid newsletter content' using errcode='22023'; end if;
  if p_campaign is null then
    insert into snoozer.newsletter_campaigns(owner_id,profile_id,audience_id,title,subject,preheader,blocks)
    values(actor,p_profile,audience,btrim(p_title),btrim(p_subject),coalesce(p_preheader,''),p_blocks)
    returning id,revision into saved,revision_now;
  else
    update snoozer.newsletter_campaigns c set title=btrim(p_title),subject=btrim(p_subject),
      preheader=coalesce(p_preheader,''),blocks=p_blocks,revision=c.revision+1,updated_at=now()
    where c.id=p_campaign and c.profile_id=p_profile and c.owner_id=actor
      and c.revision=p_expected_revision and c.status='draft'
    returning c.id,c.revision into saved,revision_now;
  end if;
  if saved is null then raise exception 'Campaign changed or cannot be edited' using errcode='40001'; end if;
  return jsonb_build_object('id',saved,'revision',revision_now);
end
$function$;

create or replace function public.newsletter_queue_campaign(
  p_profile uuid,p_campaign uuid,p_expected_revision integer,p_scheduled_at timestamptz default null
) returns jsonb language plpgsql security definer set search_path=''
as $function$
declare actor uuid:=snoozer.verified_user(); campaign_row snoozer.newsletter_campaigns%rowtype;
  plan_name text; max_active integer; max_monthly integer; recipients integer; usage_row snoozer.newsletter_usage%rowtype;
  due_at timestamptz:=coalesce(p_scheduled_at,now()); month_start date:=date_trunc('month',now())::date;
begin
  select c.* into campaign_row from snoozer.newsletter_campaigns c
  where c.id=p_campaign and c.profile_id=p_profile and c.owner_id=actor for update;
  if not found or campaign_row.status<>'draft' or campaign_row.revision<>p_expected_revision then
    raise exception 'Campaign changed or cannot be queued' using errcode='40001';
  end if;
  if due_at<now()-interval '30 seconds' or due_at>now()+interval '365 days' then
    raise exception 'Choose a send time within the next 365 days' using errcode='22023';
  end if;
  select p.plan into plan_name from snoozer.effective_plan(actor) e cross join lateral (select (e.plan).*) p;
  max_active:=case plan_name when 'plus' then 500 when 'pro' then 2000 when 'studio' then 5000 else 100 end;
  max_monthly:=case plan_name when 'plus' then 1000 when 'pro' then 5000 when 'studio' then 15000 else 250 end;
  select count(*)::integer into recipients from snoozer.newsletter_subscribers s
  where s.audience_id=campaign_row.audience_id and s.status='active';
  if recipients<1 then raise exception 'There are no confirmed subscribers yet' using errcode='P0002'; end if;
  if (select count(*) from snoozer.newsletter_subscribers s where s.owner_id=actor and s.status='active')>max_active then
    raise exception 'The subscriber allowance for your plan has been reached' using errcode='P0001';
  end if;
  insert into snoozer.newsletter_usage(owner_id,period_start,recipients_reserved,recipients_submitted)
  values(actor,month_start,recipients,0)
  on conflict(owner_id,period_start) do update
    set recipients_reserved=snoozer.newsletter_usage.recipients_reserved+excluded.recipients_reserved,updated_at=now()
  returning * into usage_row;
  if usage_row.recipients_reserved+usage_row.recipients_submitted>max_monthly then
    update snoozer.newsletter_usage set recipients_reserved=greatest(0,recipients_reserved-recipients),updated_at=now()
    where owner_id=actor and period_start=month_start;
    raise exception 'The monthly recipient allowance for your plan has been reached' using errcode='P0001';
  end if;
  update snoozer.newsletter_campaigns set status=case when due_at<=now() then 'queued' else 'scheduled' end,
    scheduled_at=due_at,queued_at=now(),recipient_count=recipients,updated_at=now()
  where id=p_campaign and owner_id=actor;
  insert into snoozer.newsletter_campaign_jobs(campaign_id,owner_id,profile_id,state,scheduled_at,next_attempt_at)
  values(p_campaign,actor,p_profile,'queued',due_at,due_at)
  on conflict(campaign_id) do update set state='queued',scheduled_at=excluded.scheduled_at,
    next_attempt_at=excluded.next_attempt_at,attempts=0,lease_until=null,updated_at=now()
  where snoozer.newsletter_campaign_jobs.state in ('failed','cancelled');
  return jsonb_build_object('queued',true,'recipientCount',recipients,'scheduledAt',due_at);
end
$function$;

create or replace function public.newsletter_cancel_campaign(p_profile uuid,p_campaign uuid)
returns boolean language plpgsql security definer set search_path=''
as $function$
declare actor uuid:=snoozer.verified_user(); affected integer;
begin
  update snoozer.newsletter_campaign_jobs set state='cancelled',lease_until=null,updated_at=now()
  where campaign_id=p_campaign and profile_id=p_profile and owner_id=actor and state='queued';
  update snoozer.newsletter_campaigns set status='cancelled',updated_at=now()
  where id=p_campaign and profile_id=p_profile and owner_id=actor and status in ('scheduled','queued');
  get diagnostics affected=row_count;
  if affected>0 then
    update snoozer.newsletter_usage u set recipients_reserved=greatest(0,u.recipients_reserved-c.recipient_count),updated_at=now()
    from snoozer.newsletter_campaigns c
    where c.id=p_campaign and u.owner_id=actor and u.period_start=date_trunc('month',now())::date;
  end if;
  return affected>0;
end
$function$;

create or replace function public.get_public_newsletter_audience(p_username text)
returns jsonb language sql stable security definer set search_path=''
as $function$
  select jsonb_build_object('enabled',true,'profileUsername',p.username,'title',a.signup_heading,
    'description',a.signup_description,'button',a.signup_button,'theme',a.theme)
  from snoozer.newsletter_audiences a join snoozer.profiles p on p.id=a.profile_id and p.owner_id=a.owner_id
  where p.username=public.resolve_public_address(p_username) and p.published_revision is not null
    and not snoozer.public_profile_blocked(p.id,p.owner_id) and a.signup_enabled=true
  limit 1
$function$;

create or replace function public.service_newsletter_request_subscription(
  p_username text,p_email text,p_token_hash text,p_source_page text,p_fingerprint text
) returns jsonb language plpgsql security definer set search_path=''
as $function$
declare profile_row snoozer.profiles%rowtype; audience_row snoozer.newsletter_audiences%rowtype;
  subscriber_row snoozer.newsletter_subscribers%rowtype; safe_email text:=lower(btrim(coalesce(p_email,'')));
  safe_source text:=coalesce(p_source_page,''); count_now integer;
begin
  if safe_email !~* '^[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}$' or char_length(safe_email)>254
    or coalesce(p_token_hash,'') !~ '^[0-9a-f]{64}$' or coalesce(p_fingerprint,'') !~ '^[0-9a-f]{64}$' then
    raise exception 'Invalid signup request' using errcode='22023';
  end if;
  if safe_source<>'' and safe_source !~ '^/[a-z0-9/-]{0,64}$' then safe_source:=''; end if;
  select * into profile_row from snoozer.profiles p
  where p.username=public.resolve_public_address(p_username) and p.published_revision is not null
    and not snoozer.public_profile_blocked(p.id,p.owner_id) limit 1;
  if not found then return jsonb_build_object('status','unavailable'); end if;
  select * into audience_row from snoozer.newsletter_audiences a
  where a.profile_id=profile_row.id and a.owner_id=profile_row.owner_id and a.signup_enabled=true;
  if not found then return jsonb_build_object('status','unavailable'); end if;
  insert into snoozer.newsletter_rate_limits(fingerprint,window_started_at,request_count)
  values(p_fingerprint,now(),1)
  on conflict(fingerprint) do update set
    request_count=case when snoozer.newsletter_rate_limits.window_started_at<now()-interval '15 minutes'
      then 1 else snoozer.newsletter_rate_limits.request_count+1 end,
    window_started_at=case when snoozer.newsletter_rate_limits.window_started_at<now()-interval '15 minutes'
      then now() else snoozer.newsletter_rate_limits.window_started_at end,
    updated_at=now()
  returning request_count into count_now;
  if count_now>8 then return jsonb_build_object('status','rate_limited'); end if;
  select * into subscriber_row from snoozer.newsletter_subscribers s
  where s.audience_id=audience_row.id and lower(s.email)=safe_email for update;
  if found and subscriber_row.status='active' then return jsonb_build_object('status','already_active'); end if;
  if found and subscriber_row.status in ('bounced','complaint') then return jsonb_build_object('status','unavailable'); end if;
  if found then
    update snoozer.newsletter_subscribers set status='pending',source_page=safe_source,
      requested_at=now(),unsubscribed_at=null,updated_at=now() where id=subscriber_row.id returning * into subscriber_row;
  else
    insert into snoozer.newsletter_subscribers(owner_id,profile_id,audience_id,email,source_page,status)
    values(profile_row.owner_id,profile_row.id,audience_row.id,safe_email,safe_source,'pending') returning * into subscriber_row;
  end if;
  insert into snoozer.newsletter_confirmation_tokens(subscriber_id,token_hash,expires_at)
  values(subscriber_row.id,p_token_hash,now()+interval '2 hours');
  insert into snoozer.newsletter_consent_events(owner_id,profile_id,audience_id,subscriber_id,event_type,consent_version,source_page)
  values(profile_row.owner_id,profile_row.id,audience_row.id,subscriber_row.id,'subscribe_requested','newsletter-consent-v1',safe_source);
  return jsonb_build_object('status','confirmation_requested');
end
$function$;

create or replace function public.service_newsletter_confirm_subscription(p_token_hash text)
returns jsonb language plpgsql security definer set search_path=''
as $function$
declare token_row snoozer.newsletter_confirmation_tokens%rowtype; subscriber_row snoozer.newsletter_subscribers%rowtype;
  audience_row snoozer.newsletter_audiences%rowtype; profile_row snoozer.profiles%rowtype;
begin
  if coalesce(p_token_hash,'') !~ '^[0-9a-f]{64}$' then return jsonb_build_object('confirmed',false); end if;
  select * into token_row from snoozer.newsletter_confirmation_tokens t
  where t.token_hash=p_token_hash and t.consumed_at is null and t.expires_at>now() for update;
  if not found then return jsonb_build_object('confirmed',false); end if;
  select * into subscriber_row from snoozer.newsletter_subscribers s where s.id=token_row.subscriber_id for update;
  if not found or subscriber_row.status<>'pending' then
    update snoozer.newsletter_confirmation_tokens set consumed_at=now() where id=token_row.id;
    return jsonb_build_object('confirmed',false);
  end if;
  select * into audience_row from snoozer.newsletter_audiences a where a.id=subscriber_row.audience_id;
  select * into profile_row from snoozer.profiles p where p.id=subscriber_row.profile_id;
  if audience_row.id is null or profile_row.id is null then return jsonb_build_object('confirmed',false); end if;
  update snoozer.newsletter_subscribers set status='active',confirmed_at=now(),unsubscribed_at=null,updated_at=now()
  where id=subscriber_row.id;
  update snoozer.newsletter_confirmation_tokens set consumed_at=now() where id=token_row.id;
  insert into snoozer.newsletter_consent_events(owner_id,profile_id,audience_id,subscriber_id,event_type,consent_version,source_page)
  values(subscriber_row.owner_id,subscriber_row.profile_id,subscriber_row.audience_id,subscriber_row.id,
    'subscribe_confirmed',subscriber_row.consent_version,subscriber_row.source_page);
  return jsonb_build_object('confirmed',true,'profileId',subscriber_row.profile_id,'username',profile_row.username,
    'audienceId',audience_row.id,'audienceName',audience_row.name,'ownerId',subscriber_row.owner_id,
    'email',subscriber_row.email,'providerListKey',audience_row.provider_list_key);
end
$function$;

create or replace function public.service_newsletter_get_audience_sync(p_profile uuid)
returns jsonb language sql stable security definer set search_path=''
as $function$
  select jsonb_build_object('profileId',a.profile_id,'audienceId',a.id,'ownerId',a.owner_id,
    'username',p.username,'name',a.name,'description',a.description,'listKey',a.provider_list_key,
    'emails',coalesce((select jsonb_agg(s.email order by s.created_at)
      from snoozer.newsletter_subscribers s where s.audience_id=a.id and s.status='active'),'[]'::jsonb))
  from snoozer.newsletter_audiences a join snoozer.profiles p on p.id=a.profile_id and p.owner_id=a.owner_id
  where a.profile_id=p_profile limit 1
$function$;

create or replace function public.service_newsletter_set_provider_list_key(p_profile uuid,p_list_key text)
returns boolean language plpgsql security definer set search_path=''
as $function$
begin
  if p_list_key is null or p_list_key !~ '^[A-Za-z0-9_-]{12,100}$' then raise exception 'Invalid provider list key' using errcode='22023'; end if;
  update snoozer.newsletter_audiences set provider_list_key=p_list_key,provider_state='ready',
    provider_last_error=null,updated_at=now() where profile_id=p_profile;
  return found;
end
$function$;

create or replace function public.service_newsletter_claim_campaign_jobs(p_limit integer default 5)
returns jsonb language plpgsql security definer set search_path=''
as $function$
declare result jsonb;
begin
  with candidates as (
    select j.id from snoozer.newsletter_campaign_jobs j
    where j.state='queued' and j.scheduled_at<=now() and j.next_attempt_at<=now()
      and (j.lease_until is null or j.lease_until<now())
    order by j.scheduled_at,j.created_at for update skip locked
    limit least(greatest(coalesce(p_limit,5),1),10)
  ), claimed as (
    update snoozer.newsletter_campaign_jobs j set state='leased',attempts=j.attempts+1,
      lease_until=now()+interval '4 minutes',updated_at=now()
    from candidates c where c.id=j.id returning j.*
  )
  select coalesce(jsonb_agg(jsonb_build_object(
    'jobId',j.id,'campaignId',c.id,'profileId',c.profile_id,'ownerId',c.owner_id,
    'title',c.title,'subject',c.subject,'preheader',c.preheader,'blocks',c.blocks,
    'revision',c.revision,'recipientCount',c.recipient_count,'listKey',a.provider_list_key,
    'senderName',a.sender_name,'senderEmail',a.sender_email,'replyToEmail',a.reply_to_email,'audienceName',a.name
  )),'[]'::jsonb) into result
  from claimed j join snoozer.newsletter_campaigns c on c.id=j.campaign_id
  join snoozer.newsletter_audiences a on a.id=c.audience_id;
  return result;
end
$function$;

create or replace function public.service_newsletter_register_content_token(p_campaign uuid,p_token_hash text)
returns boolean language plpgsql security definer set search_path=''
as $function$
begin
  if coalesce(p_token_hash,'') !~ '^[0-9a-f]{64}$' then raise exception 'Invalid token' using errcode='22023'; end if;
  insert into snoozer.newsletter_campaign_content_tokens(campaign_id,token_hash,expires_at)
  select c.id,p_token_hash,now()+interval '30 minutes' from snoozer.newsletter_campaigns c
  where c.id=p_campaign and c.status in ('queued','processing');
  return found;
end
$function$;

create or replace function public.service_newsletter_get_campaign_content(p_campaign uuid,p_token_hash text)
returns jsonb language sql stable security definer set search_path=''
as $function$
  select jsonb_build_object('title',c.title,'subject',c.subject,'preheader',c.preheader,
    'blocks',c.blocks,'senderName',a.sender_name,'username',p.username)
  from snoozer.newsletter_campaign_content_tokens t
  join snoozer.newsletter_campaigns c on c.id=t.campaign_id
  join snoozer.newsletter_audiences a on a.id=c.audience_id
  join snoozer.profiles p on p.id=c.profile_id
  where t.campaign_id=p_campaign and t.token_hash=p_token_hash and t.expires_at>now()
  limit 1
$function$;

create or replace function public.service_newsletter_store_provider_campaign(p_job uuid,p_provider_key text)
returns boolean language plpgsql security definer set search_path=''
as $function$
begin
  if p_provider_key is null or p_provider_key !~ '^[A-Za-z0-9_-]{1,100}$' then raise exception 'Invalid provider campaign key' using errcode='22023'; end if;
  update snoozer.newsletter_campaign_jobs set provider_campaign_key=p_provider_key,updated_at=now()
  where id=p_job and state='leased';
  update snoozer.newsletter_campaigns c set provider_campaign_key=p_provider_key,status='processing',updated_at=now()
  from snoozer.newsletter_campaign_jobs j where j.id=p_job and j.campaign_id=c.id;
  return found;
end
$function$;

create or replace function public.service_newsletter_finish_campaign_job(p_job uuid,p_result text,p_error_code text default null)
returns boolean language plpgsql security definer set search_path=''
as $function$
declare job_row snoozer.newsletter_campaign_jobs%rowtype; campaign_row snoozer.newsletter_campaigns%rowtype;
begin
  select * into job_row from snoozer.newsletter_campaign_jobs j where j.id=p_job for update;
  if not found or job_row.state not in ('leased','review') then return false; end if;
  select * into campaign_row from snoozer.newsletter_campaigns c where c.id=job_row.campaign_id;
  if p_result='submitted' then
    update snoozer.newsletter_campaign_jobs set state='submitted',lease_until=null,updated_at=now() where id=p_job;
    update snoozer.newsletter_campaigns set status='submitted',submitted_at=now(),updated_at=now() where id=campaign_row.id;
    update snoozer.newsletter_usage set recipients_reserved=greatest(0,recipients_reserved-campaign_row.recipient_count),
      recipients_submitted=recipients_submitted+campaign_row.recipient_count,updated_at=now()
    where owner_id=job_row.owner_id and period_start=date_trunc('month',job_row.scheduled_at)::date;
    return true;
  elsif p_result='review' then
    update snoozer.newsletter_campaign_jobs set state='review',lease_until=null,
      last_error_code=left(coalesce(p_error_code,'provider_outcome_unknown'),80),updated_at=now() where id=p_job;
    update snoozer.newsletter_campaigns set status='review',updated_at=now() where id=campaign_row.id;
    return true;
  elsif p_result='failed' then
    update snoozer.newsletter_campaign_jobs set state='failed',lease_until=null,
      last_error_code=left(coalesce(p_error_code,'provider_rejected'),80),updated_at=now() where id=p_job;
    update snoozer.newsletter_campaigns set status='failed',updated_at=now() where id=campaign_row.id;
    update snoozer.newsletter_usage set recipients_reserved=greatest(0,recipients_reserved-campaign_row.recipient_count),updated_at=now()
    where owner_id=job_row.owner_id and period_start=date_trunc('month',job_row.scheduled_at)::date;
    return true;
  end if;
  return false;
end
$function$;

create or replace function public.service_newsletter_apply_provider_event(
  p_event_key text,p_list_key text,p_event_type text,p_email text,p_email_hash text
) returns boolean language plpgsql security definer set search_path=''
as $function$
declare audience_row snoozer.newsletter_audiences%rowtype; subscriber_row snoozer.newsletter_subscribers%rowtype;
  safe_email text:=lower(btrim(coalesce(p_email,'')));
begin
  if p_event_key is null or char_length(p_event_key)>200
    or p_event_type not in ('delivered','bounce','complaint','unsubscribe')
    or safe_email !~* '^[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}$'
    or coalesce(p_email_hash,'') !~ '^[0-9a-f]{64}$' then raise exception 'Invalid provider event' using errcode='22023'; end if;
  select * into audience_row from snoozer.newsletter_audiences a where a.provider_list_key=p_list_key;
  if not found then return false; end if;
  insert into snoozer.newsletter_provider_events(provider_event_key,list_key,event_type,email_hash)
  values(p_event_key,p_list_key,p_event_type,p_email_hash) on conflict(provider_event_key) do nothing;
  if not found then return true; end if;
  select * into subscriber_row from snoozer.newsletter_subscribers s
  where s.audience_id=audience_row.id and lower(s.email)=safe_email for update;
  if not found then return false; end if;
  if p_event_type='delivered' then
    update snoozer.newsletter_campaigns set delivered_count=delivered_count+1 where audience_id=audience_row.id and status in ('submitted','sent');
  elsif p_event_type='bounce' then
    update snoozer.newsletter_subscribers set status='bounced',updated_at=now() where id=subscriber_row.id;
    insert into snoozer.newsletter_consent_events(owner_id,profile_id,audience_id,subscriber_id,event_type,consent_version,source_page)
    values(subscriber_row.owner_id,subscriber_row.profile_id,subscriber_row.audience_id,subscriber_row.id,'bounce',subscriber_row.consent_version,subscriber_row.source_page);
    update snoozer.newsletter_campaigns set bounce_count=bounce_count+1 where audience_id=audience_row.id and status in ('submitted','sent');
  elsif p_event_type='complaint' then
    update snoozer.newsletter_subscribers set status='complaint',updated_at=now() where id=subscriber_row.id;
    insert into snoozer.newsletter_consent_events(owner_id,profile_id,audience_id,subscriber_id,event_type,consent_version,source_page)
    values(subscriber_row.owner_id,subscriber_row.profile_id,subscriber_row.audience_id,subscriber_row.id,'complaint',subscriber_row.consent_version,subscriber_row.source_page);
    update snoozer.newsletter_campaigns set complaint_count=complaint_count+1 where audience_id=audience_row.id and status in ('submitted','sent');
  elsif p_event_type='unsubscribe' then
    update snoozer.newsletter_subscribers set status='unsubscribed',unsubscribed_at=now(),updated_at=now() where id=subscriber_row.id;
    insert into snoozer.newsletter_consent_events(owner_id,profile_id,audience_id,subscriber_id,event_type,consent_version,source_page)
    values(subscriber_row.owner_id,subscriber_row.profile_id,subscriber_row.audience_id,subscriber_row.id,'unsubscribe',subscriber_row.consent_version,subscriber_row.source_page);
    update snoozer.newsletter_campaigns set unsubscribe_count=unsubscribe_count+1 where audience_id=audience_row.id and status in ('submitted','sent');
  end if;
  return true;
end
$function$;

create or replace function public.newsletter_get_export(p_profile uuid)
returns jsonb language plpgsql stable security definer set search_path=''
as $function$
declare actor uuid:=snoozer.verified_user(); audience uuid; result jsonb;
begin
  select a.id into audience from snoozer.newsletter_audiences a where a.profile_id=p_profile and a.owner_id=actor;
  if audience is null then return '[]'::jsonb; end if;
  select coalesce(jsonb_agg(jsonb_build_object('email',s.email,'status',s.status,'source',s.source_page,
    'subscribedAt',s.confirmed_at,'updatedAt',s.updated_at) order by s.created_at),'[]'::jsonb)
  into result from snoozer.newsletter_subscribers s where s.audience_id=audience;
  return result;
end
$function$;

revoke all on function public.newsletter_get_my_dashboard(uuid) from public,anon,authenticated,service_role;
grant execute on function public.newsletter_get_my_dashboard(uuid) to authenticated;
revoke all on function public.newsletter_upsert_audience(uuid,text,text,boolean,text,text,text,text,text,text,jsonb) from public,anon,authenticated,service_role;
grant execute on function public.newsletter_upsert_audience(uuid,text,text,boolean,text,text,text,text,text,text,jsonb) to authenticated;
revoke all on function public.newsletter_list_my_subscribers(uuid,text,text,integer,integer) from public,anon,authenticated,service_role;
grant execute on function public.newsletter_list_my_subscribers(uuid,text,text,integer,integer) to authenticated;
revoke all on function public.newsletter_list_my_campaigns(uuid) from public,anon,authenticated,service_role;
grant execute on function public.newsletter_list_my_campaigns(uuid) to authenticated;
revoke all on function public.newsletter_save_campaign(uuid,uuid,integer,text,text,text,jsonb) from public,anon,authenticated,service_role;
grant execute on function public.newsletter_save_campaign(uuid,uuid,integer,text,text,text,jsonb) to authenticated;
revoke all on function public.newsletter_queue_campaign(uuid,uuid,integer,timestamptz) from public,anon,authenticated,service_role;
grant execute on function public.newsletter_queue_campaign(uuid,uuid,integer,timestamptz) to authenticated;
revoke all on function public.newsletter_cancel_campaign(uuid,uuid) from public,anon,authenticated,service_role;
grant execute on function public.newsletter_cancel_campaign(uuid,uuid) to authenticated;
revoke all on function public.get_public_newsletter_audience(text) from public,anon,authenticated,service_role;
grant execute on function public.get_public_newsletter_audience(text) to anon,authenticated;
revoke all on function public.service_newsletter_request_subscription(text,text,text,text,text) from public,anon,authenticated,service_role;
grant execute on function public.service_newsletter_request_subscription(text,text,text,text,text) to service_role;
revoke all on function public.service_newsletter_confirm_subscription(text) from public,anon,authenticated,service_role;
grant execute on function public.service_newsletter_confirm_subscription(text) to service_role;
revoke all on function public.service_newsletter_get_audience_sync(uuid) from public,anon,authenticated,service_role;
grant execute on function public.service_newsletter_get_audience_sync(uuid) to service_role;
revoke all on function public.service_newsletter_set_provider_list_key(uuid,text) from public,anon,authenticated,service_role;
grant execute on function public.service_newsletter_set_provider_list_key(uuid,text) to service_role;
revoke all on function public.service_newsletter_claim_campaign_jobs(integer) from public,anon,authenticated,service_role;
grant execute on function public.service_newsletter_claim_campaign_jobs(integer) to service_role;
revoke all on function public.service_newsletter_register_content_token(uuid,text) from public,anon,authenticated,service_role;
grant execute on function public.service_newsletter_register_content_token(uuid,text) to service_role;
revoke all on function public.service_newsletter_get_campaign_content(uuid,text) from public,anon,authenticated,service_role;
grant execute on function public.service_newsletter_get_campaign_content(uuid,text) to service_role;
revoke all on function public.service_newsletter_store_provider_campaign(uuid,text) from public,anon,authenticated,service_role;
grant execute on function public.service_newsletter_store_provider_campaign(uuid,text) to service_role;
revoke all on function public.service_newsletter_finish_campaign_job(uuid,text,text) from public,anon,authenticated,service_role;
grant execute on function public.service_newsletter_finish_campaign_job(uuid,text,text) to service_role;
revoke all on function public.service_newsletter_apply_provider_event(text,text,text,text,text) from public,anon,authenticated,service_role;
grant execute on function public.service_newsletter_apply_provider_event(text,text,text,text,text) to service_role;
revoke all on function public.newsletter_get_export(uuid) from public,anon,authenticated,service_role;
grant execute on function public.newsletter_get_export(uuid) to authenticated;

commit;