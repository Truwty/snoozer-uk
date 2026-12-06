begin;

alter table snoozer.newsletter_provider_events
  add column if not exists campaign_key text;

alter table snoozer.newsletter_audiences
  add constraint newsletter_audience_theme_valid check (
    jsonb_typeof(theme)='object'
    and theme ? 'style' and theme ? 'accent'
    and theme->>'style' in ('minimal','creator','professional','premium')
    and theme->>'accent' ~ '^#[0-9a-fA-F]{6}$'
    and (theme-'style'-'accent')='{}'::jsonb
  );

create table snoozer.newsletter_provider_limits (
  singleton boolean primary key default true check(singleton),
  sending_enabled boolean not null default false,
  monthly_recipient_limit integer not null default 2000
    check(monthly_recipient_limit between 1 and 10000000),
  provider_name text not null default 'zoho_campaigns',
  updated_at timestamptz not null default now()
);
insert into snoozer.newsletter_provider_limits(singleton,sending_enabled,monthly_recipient_limit)
values(true,false,2000) on conflict(singleton) do nothing;

create table snoozer.newsletter_provider_usage (
  period_start date primary key,
  recipients_reserved bigint not null default 0 check(recipients_reserved>=0),
  recipients_submitted bigint not null default 0 check(recipients_submitted>=0),
  updated_at timestamptz not null default now()
);
alter table snoozer.newsletter_provider_limits enable row level security;
alter table snoozer.newsletter_provider_usage enable row level security;
revoke all on snoozer.newsletter_provider_limits,snoozer.newsletter_provider_usage
  from public,anon,authenticated,service_role;

create or replace function public.service_newsletter_get_runtime_status()
returns jsonb language sql stable security definer set search_path=''
as $function$
  select jsonb_build_object(
    'sendingEnabled',l.sending_enabled,
    'monthlyRecipientLimit',l.monthly_recipient_limit,
    'periodStart',date_trunc('month',now())::date,
    'recipientsReserved',coalesce(u.recipients_reserved,0),
    'recipientsSubmitted',coalesce(u.recipients_submitted,0)
  )
  from snoozer.newsletter_provider_limits l
  left join snoozer.newsletter_provider_usage u
    on u.period_start=date_trunc('month',now())::date
  where l.singleton=true
$function$;

create or replace function public.service_newsletter_request_subscription(
  p_username text,p_email text,p_token_hash text,p_source_page text,p_fingerprint text
) returns jsonb language plpgsql security definer set search_path=''
as $function$
declare
  profile_row snoozer.profiles%rowtype;
  audience_row snoozer.newsletter_audiences%rowtype;
  subscriber_row snoozer.newsletter_subscribers%rowtype;
  safe_email text:=lower(btrim(coalesce(p_email,'')));
  safe_source text:=coalesce(p_source_page,'');
  count_now integer;
  consent_copy text;
begin
  if safe_email !~* '^[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}$'
    or char_length(safe_email)>254
    or coalesce(p_token_hash,'') !~ '^[0-9a-f]{64}$'
    or coalesce(p_fingerprint,'') !~ '^[0-9a-f]{64}$' then
    raise exception 'Invalid signup request' using errcode='22023';
  end if;
  if safe_source<>'' and safe_source !~ '^/[a-z0-9/-]{0,64}$' then safe_source:=''; end if;

  delete from snoozer.newsletter_rate_limits where updated_at<now()-interval '24 hours';

  select * into profile_row
  from snoozer.profiles p
  where p.username=public.resolve_public_address(p_username)
    and p.published_revision is not null
    and not snoozer.public_profile_blocked(p.id,p.owner_id)
  limit 1;
  if not found then return jsonb_build_object('status','unavailable'); end if;

  select * into audience_row from snoozer.newsletter_audiences a
  where a.profile_id=profile_row.id
    and a.owner_id=profile_row.owner_id
    and a.signup_enabled=true;
  if not found then return jsonb_build_object('status','unavailable'); end if;

  insert into snoozer.newsletter_rate_limits(fingerprint,window_started_at,request_count)
  values(p_fingerprint,now(),1)
  on conflict(fingerprint) do update set
    request_count=case
      when snoozer.newsletter_rate_limits.window_started_at<now()-interval '15 minutes'
        then 1
      else snoozer.newsletter_rate_limits.request_count+1
    end,
    window_started_at=case
      when snoozer.newsletter_rate_limits.window_started_at<now()-interval '15 minutes'
        then now()
      else snoozer.newsletter_rate_limits.window_started_at
    end,
    updated_at=now()
  returning request_count into count_now;
  if count_now>8 then return jsonb_build_object('status','rate_limited'); end if;

  perform pg_advisory_xact_lock(hashtextextended(audience_row.id::text||':'||safe_email,0));
  select * into subscriber_row from snoozer.newsletter_subscribers s
  where s.audience_id=audience_row.id and lower(s.email)=safe_email
  for update;

  if found and subscriber_row.status='active' then
    return jsonb_build_object('status','already_active');
  end if;
  if found and subscriber_row.status in ('bounced','complaint') then
    return jsonb_build_object('status','unavailable');
  end if;

  if found then
    update snoozer.newsletter_subscribers set
      status='pending',source_page=safe_source,requested_at=now(),
      unsubscribed_at=null,provider_synced_at=null,updated_at=now()
    where id=subscriber_row.id returning * into subscriber_row;
  else
    insert into snoozer.newsletter_subscribers(
      owner_id,profile_id,audience_id,email,source_page,status
    ) values(
      profile_row.owner_id,profile_row.id,audience_row.id,safe_email,safe_source,'pending'
    ) returning * into subscriber_row;
  end if;

  update snoozer.newsletter_confirmation_tokens
    set consumed_at=now()
  where subscriber_id=subscriber_row.id and consumed_at is null;

  insert into snoozer.newsletter_confirmation_tokens(subscriber_id,token_hash,expires_at)
  values(subscriber_row.id,p_token_hash,now()+interval '2 hours');

  consent_copy:='I agree to receive newsletter emails from '
    ||profile_row.display_name||'. I can unsubscribe at any time.';

  insert into snoozer.newsletter_consent_events(
    owner_id,profile_id,audience_id,subscriber_id,event_type,
    consent_version,source_page,metadata
  ) values(
    profile_row.owner_id,profile_row.id,audience_row.id,subscriber_row.id,
    'subscribe_requested','newsletter-consent-v1',safe_source,
    jsonb_build_object(
      'consentText',consent_copy,
      'source','public_profile_signup',
      'doubleOptIn',true
    )
  );

  return jsonb_build_object('status','confirmation_requested');
end
$function$;

create or replace function public.service_newsletter_confirm_subscription(p_token_hash text)
returns jsonb language plpgsql security definer set search_path=''
as $function$
declare
  token_row snoozer.newsletter_confirmation_tokens%rowtype;
  subscriber_row snoozer.newsletter_subscribers%rowtype;
  audience_row snoozer.newsletter_audiences%rowtype;
  profile_row snoozer.profiles%rowtype;
begin
  if coalesce(p_token_hash,'') !~ '^[0-9a-f]{64}$' then
    return jsonb_build_object('confirmed',false);
  end if;

  select * into token_row
  from snoozer.newsletter_confirmation_tokens t
  where t.token_hash=p_token_hash
    and t.consumed_at is null
    and t.expires_at>now()
  for update;
  if not found then return jsonb_build_object('confirmed',false); end if;

  select * into subscriber_row
  from snoozer.newsletter_subscribers s
  where s.id=token_row.subscriber_id
  for update;
  if not found or subscriber_row.status<>'pending' then
    update snoozer.newsletter_confirmation_tokens
      set consumed_at=now() where id=token_row.id;
    return jsonb_build_object('confirmed',false);
  end if;

  select * into audience_row from snoozer.newsletter_audiences a
  where a.id=subscriber_row.audience_id;
  select * into profile_row from snoozer.profiles p
  where p.id=subscriber_row.profile_id;
  if audience_row.id is null or profile_row.id is null then
    return jsonb_build_object('confirmed',false);
  end if;

  update snoozer.newsletter_subscribers set
    status='active',confirmed_at=now(),unsubscribed_at=null,updated_at=now()
  where id=subscriber_row.id;
  update snoozer.newsletter_confirmation_tokens
    set consumed_at=now() where id=token_row.id;

  insert into snoozer.newsletter_consent_events(
    owner_id,profile_id,audience_id,subscriber_id,event_type,
    consent_version,source_page,metadata
  ) values(
    subscriber_row.owner_id,subscriber_row.profile_id,subscriber_row.audience_id,
    subscriber_row.id,'subscribe_confirmed',subscriber_row.consent_version,
    subscriber_row.source_page,jsonb_build_object('doubleOptIn',true)
  );

  return jsonb_build_object(
    'confirmed',true,'subscriberId',subscriber_row.id,
    'profileId',subscriber_row.profile_id,'username',profile_row.username,
    'audienceId',audience_row.id,'audienceName',audience_row.name,
    'ownerId',subscriber_row.owner_id,'email',subscriber_row.email,
    'providerListKey',audience_row.provider_list_key
  );
end
$function$;

create or replace function public.service_newsletter_get_subscriber_provider_data(p_subscriber uuid)
returns jsonb language sql stable security definer set search_path=''
as $function$
  select jsonb_build_object(
    'subscriberId',s.id,'profileId',s.profile_id,'email',s.email,
    'name',p.display_name,'description',a.description,
    'listKey',a.provider_list_key
  )
  from snoozer.newsletter_subscribers s
  join snoozer.newsletter_audiences a
    on a.id=s.audience_id and a.owner_id=s.owner_id
  join snoozer.profiles p
    on p.id=s.profile_id and p.owner_id=s.owner_id
  where s.id=p_subscriber and s.status='active' and a.signup_enabled
  limit 1
$function$;

create or replace function public.service_newsletter_mark_provider_synced(p_subscriber uuid)
returns boolean language plpgsql security definer set search_path=''
as $function$
begin
  update snoozer.newsletter_subscribers set
    provider_synced_at=now(),updated_at=now()
  where id=p_subscriber and status='active';
  return found;
end
$function$;

create or replace function public.service_newsletter_get_audience_sync(p_profile uuid)
returns jsonb language sql stable security definer set search_path=''
as $function$
  select jsonb_build_object(
    'profileId',a.profile_id,'audienceId',a.id,'ownerId',a.owner_id,
    'username',p.username,'name',a.name,'description',a.description,
    'listKey',a.provider_list_key,
    'contacts',coalesce((
      select jsonb_agg(jsonb_build_object(
        'id',s.id,'email',s.email,'providerSyncedAt',s.provider_synced_at
      ) order by s.created_at)
      from snoozer.newsletter_subscribers s
      where s.audience_id=a.id and s.status='active'
    ),'[]'::jsonb)
  )
  from snoozer.newsletter_audiences a
  join snoozer.profiles p on p.id=a.profile_id and p.owner_id=a.owner_id
  where a.profile_id=p_profile
  limit 1
$function$;

create or replace function public.newsletter_queue_campaign(
  p_profile uuid,p_campaign uuid,p_expected_revision integer,
  p_scheduled_at timestamptz default null
) returns jsonb language plpgsql security definer set search_path=''
as $function$
declare
  actor uuid:=snoozer.verified_user();
  campaign_row snoozer.newsletter_campaigns%rowtype;
  plan_name text;
  max_active integer;
  max_monthly integer;
  recipients integer;
  local_usage snoozer.newsletter_usage%rowtype;
  provider_limit snoozer.newsletter_provider_limits%rowtype;
  provider_usage snoozer.newsletter_provider_usage%rowtype;
  due_at timestamptz:=coalesce(p_scheduled_at,now());
  period_start date:=date_trunc('month',coalesce(p_scheduled_at,now()))::date;
begin
  select c.* into campaign_row from snoozer.newsletter_campaigns c
  where c.id=p_campaign and c.profile_id=p_profile and c.owner_id=actor
  for update;
  if not found or campaign_row.status<>'draft'
    or campaign_row.revision<>p_expected_revision then
    raise exception 'Campaign changed or cannot be queued' using errcode='40001';
  end if;

  if due_at<now()-interval '30 seconds' or due_at>now()+interval '365 days' then
    raise exception 'Choose a send time within the next 365 days' using errcode='22023';
  end if;

  select * into provider_limit
  from snoozer.newsletter_provider_limits
  where singleton=true
  for update;
  if not found or not provider_limit.sending_enabled then
    raise exception 'Newsletter delivery has not been activated' using errcode='P0001';
  end if;

  select p.plan into plan_name
  from snoozer.effective_plan(actor) e
  cross join lateral (select (e.plan).*) p;

  max_active:=case plan_name
    when 'plus' then 500
    when 'pro' then 2000
    when 'studio' then 5000
    else 100
  end;
  max_monthly:=case plan_name
    when 'plus' then 1000
    when 'pro' then 5000
    when 'studio' then 15000
    else 250
  end;

  select count(*)::integer into recipients
  from snoozer.newsletter_subscribers s
  where s.audience_id=campaign_row.audience_id and s.status='active';
  if recipients<1 then
    raise exception 'There are no confirmed subscribers yet' using errcode='P0002';
  end if;

  if (select count(*) from snoozer.newsletter_subscribers s
      where s.owner_id=actor and s.status='active')>max_active then
    raise exception 'The subscriber allowance for your plan has been reached' using errcode='P0001';
  end if;

  insert into snoozer.newsletter_usage(
    owner_id,period_start,recipients_reserved,recipients_submitted
  ) values(actor,period_start,recipients,0)
  on conflict(owner_id,period_start) do update
    set recipients_reserved=snoozer.newsletter_usage.recipients_reserved+excluded.recipients_reserved,
        updated_at=now()
  returning * into local_usage;
  if local_usage.recipients_reserved+local_usage.recipients_submitted>max_monthly then
    raise exception 'The monthly recipient allowance for your plan has been reached' using errcode='P0001';
  end if;

  insert into snoozer.newsletter_provider_usage(
    period_start,recipients_reserved,recipients_submitted
  ) values(period_start,recipients,0)
  on conflict(period_start) do update
    set recipients_reserved=snoozer.newsletter_provider_usage.recipients_reserved+excluded.recipients_reserved,
        updated_at=now()
  returning * into provider_usage;
  if provider_usage.recipients_reserved+provider_usage.recipients_submitted
    >provider_limit.monthly_recipient_limit then
    raise exception 'The platform-wide provider allowance has been reached' using errcode='P0001';
  end if;

  update snoozer.newsletter_campaigns set
    status=case when due_at<=now() then 'queued' else 'scheduled' end,
    scheduled_at=due_at,queued_at=now(),recipient_count=recipients,updated_at=now()
  where id=p_campaign and owner_id=actor;

  insert into snoozer.newsletter_campaign_jobs(
    campaign_id,owner_id,profile_id,state,scheduled_at,next_attempt_at
  ) values(p_campaign,actor,p_profile,'queued',due_at,due_at)
  on conflict(campaign_id) do update set
    state='queued',scheduled_at=excluded.scheduled_at,
    next_attempt_at=excluded.next_attempt_at,attempts=0,
    lease_until=null,updated_at=now()
  where snoozer.newsletter_campaign_jobs.state in ('failed','cancelled');

  return jsonb_build_object('queued',true,'recipientCount',recipients,'scheduledAt',due_at);
end
$function$;

create or replace function public.service_newsletter_claim_campaign_jobs(p_limit integer default 5)
returns jsonb language plpgsql security definer set search_path=''
as $function$
declare result jsonb;
begin
  with expired as (
    update snoozer.newsletter_campaign_jobs j set
      state='review',lease_until=null,last_error_code='worker_lease_expired',updated_at=now()
    where j.state='leased' and j.lease_until<now()
    returning j.campaign_id
  ), expired_campaigns as (
    update snoozer.newsletter_campaigns c set status='review',updated_at=now()
    from expired e where c.id=e.campaign_id returning c.id
  ), candidates as (
    select j.id from snoozer.newsletter_campaign_jobs j
    where j.state='queued'
      and j.scheduled_at<=now()
      and j.next_attempt_at<=now()
    order by j.scheduled_at,j.created_at
    for update skip locked
    limit least(greatest(coalesce(p_limit,5),1),10)
  ), claimed as (
    update snoozer.newsletter_campaign_jobs j set
      state='leased',attempts=j.attempts+1,
      lease_until=now()+interval '4 minutes',updated_at=now()
    from candidates c where c.id=j.id returning j.*
  ), queued_campaigns as (
    update snoozer.newsletter_campaigns c set status='queued',updated_at=now()
    from claimed j where c.id=j.campaign_id and c.status in ('scheduled','queued')
    returning c.id
  )
  select coalesce(jsonb_agg(jsonb_build_object(
    'jobId',j.id,'campaignId',c.id,'profileId',c.profile_id,'ownerId',c.owner_id,
    'title',c.title,'subject',c.subject,'preheader',c.preheader,'blocks',c.blocks,
    'revision',c.revision,'recipientCount',c.recipient_count,'listKey',a.provider_list_key,
    'senderName',a.sender_name,'senderEmail',a.sender_email,
    'replyToEmail',a.reply_to_email,'audienceName',a.name
  ) order by j.scheduled_at),'[]'::jsonb) into result
  from claimed j
  join snoozer.newsletter_campaigns c on c.id=j.campaign_id
  join snoozer.newsletter_audiences a on a.id=c.audience_id;
  return result;
end
$function$;

create or replace function public.service_newsletter_finish_campaign_job(
  p_job uuid,p_result text,p_error_code text default null
) returns boolean language plpgsql security definer set search_path=''
as $function$
declare
  job_row snoozer.newsletter_campaign_jobs%rowtype;
  campaign_row snoozer.newsletter_campaigns%rowtype;
begin
  select * into job_row from snoozer.newsletter_campaign_jobs j
  where j.id=p_job for update;
  if not found or job_row.state not in ('leased','review') then return false; end if;

  select * into campaign_row from snoozer.newsletter_campaigns c
  where c.id=job_row.campaign_id for update;
  if not found then return false; end if;

  if p_result='submitted' then
    update snoozer.newsletter_campaign_jobs set
      state='submitted',lease_until=null,updated_at=now()
    where id=p_job;
    update snoozer.newsletter_campaigns set
      status='submitted',submitted_at=coalesce(submitted_at,now()),updated_at=now()
    where id=campaign_row.id and status<>'sent';
    update snoozer.newsletter_usage set
      recipients_reserved=greatest(0,recipients_reserved-campaign_row.recipient_count),
      recipients_submitted=recipients_submitted+campaign_row.recipient_count,updated_at=now()
    where owner_id=job_row.owner_id
      and period_start=date_trunc('month',job_row.scheduled_at)::date;
    update snoozer.newsletter_provider_usage set
      recipients_reserved=greatest(0,recipients_reserved-campaign_row.recipient_count),
      recipients_submitted=recipients_submitted+campaign_row.recipient_count,updated_at=now()
    where period_start=date_trunc('month',job_row.scheduled_at)::date;
    return true;

  elsif p_result='review' then
    update snoozer.newsletter_campaign_jobs set
      state='review',lease_until=null,
      last_error_code=left(coalesce(p_error_code,'provider_outcome_unknown'),80),updated_at=now()
    where id=p_job;
    update snoozer.newsletter_campaigns set status='review',updated_at=now()
    where id=campaign_row.id and status<>'sent';
    return true;

  elsif p_result='failed' then
    update snoozer.newsletter_campaign_jobs set
      state='failed',lease_until=null,
      last_error_code=left(coalesce(p_error_code,'provider_rejected'),80),updated_at=now()
    where id=p_job;
    update snoozer.newsletter_campaigns set status='failed',updated_at=now()
    where id=campaign_row.id and status<>'sent';
    update snoozer.newsletter_usage set
      recipients_reserved=greatest(0,recipients_reserved-campaign_row.recipient_count),updated_at=now()
    where owner_id=job_row.owner_id
      and period_start=date_trunc('month',job_row.scheduled_at)::date;
    update snoozer.newsletter_provider_usage set
      recipients_reserved=greatest(0,recipients_reserved-campaign_row.recipient_count),updated_at=now()
    where period_start=date_trunc('month',job_row.scheduled_at)::date;
    return true;
  end if;

  return false;
end
$function$;

create or replace function public.service_newsletter_apply_provider_event(
  p_event_key text,p_list_key text,p_campaign_key text,
  p_event_type text,p_email text,p_email_hash text
) returns boolean language plpgsql security definer set search_path=''
as $function$
declare
  audience_row snoozer.newsletter_audiences%rowtype;
  subscriber_row snoozer.newsletter_subscribers%rowtype;
  campaign_row snoozer.newsletter_campaigns%rowtype;
  job_row snoozer.newsletter_campaign_jobs%rowtype;
  inserted integer;
  safe_email text:=lower(btrim(coalesce(p_email,'')));
begin
  if p_event_key is null or char_length(p_event_key)>200
    or p_event_type not in ('campaign_sent','delivered','bounce','complaint','unsubscribe')
    or coalesce(p_email_hash,'') !~ '^[0-9a-f]{64}$' then
    raise exception 'Invalid provider event' using errcode='22023';
  end if;

  if p_event_type='campaign_sent' then
    if coalesce(p_campaign_key,'') !~ '^[A-Za-z0-9_-]{1,100}$' then return false; end if;
    select * into campaign_row from snoozer.newsletter_campaigns c
    where c.provider_campaign_key=p_campaign_key for update;
    if not found then return false; end if;
    select * into audience_row from snoozer.newsletter_audiences a
    where a.id=campaign_row.audience_id;
  else
    if coalesce(p_list_key,'') !~ '^[A-Za-z0-9_-]{12,100}$'
      or safe_email !~* '^[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}$'
      or (coalesce(p_campaign_key,'')<>'' and p_campaign_key !~ '^[A-Za-z0-9_-]{1,100}$') then
      raise exception 'Invalid provider recipient event' using errcode='22023';
    end if;
    select * into audience_row from snoozer.newsletter_audiences a
    where a.provider_list_key=p_list_key;
  end if;
  if not found then return false; end if;

  insert into snoozer.newsletter_provider_events(
    provider_event_key,list_key,campaign_key,event_type,email_hash
  ) values(
    p_event_key,coalesce(nullif(p_list_key,''),'campaign-event'),
    nullif(p_campaign_key,''),p_event_type,p_email_hash
  ) on conflict(provider_event_key) do nothing;
  get diagnostics inserted=row_count;
  if inserted=0 then return true; end if;

  if p_event_type='campaign_sent' then
    update snoozer.newsletter_campaigns set
      status='sent',sent_at=coalesce(sent_at,now()),updated_at=now()
    where id=campaign_row.id and status<>'sent';

    select * into job_row from snoozer.newsletter_campaign_jobs j
    where j.campaign_id=campaign_row.id for update;
    if found and job_row.state in ('leased','review') then
      update snoozer.newsletter_campaign_jobs set
        state='complete',lease_until=null,updated_at=now()
      where id=job_row.id;
      update snoozer.newsletter_usage set
        recipients_reserved=greatest(0,recipients_reserved-campaign_row.recipient_count),
        recipients_submitted=recipients_submitted+campaign_row.recipient_count,updated_at=now()
      where owner_id=job_row.owner_id
        and period_start=date_trunc('month',job_row.scheduled_at)::date;
      update snoozer.newsletter_provider_usage set
        recipients_reserved=greatest(0,recipients_reserved-campaign_row.recipient_count),
        recipients_submitted=recipients_submitted+campaign_row.recipient_count,updated_at=now()
      where period_start=date_trunc('month',job_row.scheduled_at)::date;
    elsif found and job_row.state='submitted' then
      update snoozer.newsletter_campaign_jobs set state='complete',updated_at=now()
      where id=job_row.id;
    end if;
    return true;
  end if;

  select * into subscriber_row from snoozer.newsletter_subscribers s
  where s.audience_id=audience_row.id and lower(s.email)=safe_email for update;
  if not found then return false; end if;

  if p_event_type='delivered' then
    if coalesce(p_campaign_key,'')<>'' then
      update snoozer.newsletter_campaigns set delivered_count=delivered_count+1
      where provider_campaign_key=p_campaign_key and audience_id=audience_row.id
        and status in ('submitted','sent');
    end if;

  elsif p_event_type='bounce' then
    update snoozer.newsletter_subscribers set status='bounced',updated_at=now()
    where id=subscriber_row.id;
    insert into snoozer.newsletter_consent_events(
      owner_id,profile_id,audience_id,subscriber_id,event_type,consent_version,source_page
    ) values(subscriber_row.owner_id,subscriber_row.profile_id,subscriber_row.audience_id,
      subscriber_row.id,'bounce',subscriber_row.consent_version,subscriber_row.source_page);
    if coalesce(p_campaign_key,'')<>'' then
      update snoozer.newsletter_campaigns set bounce_count=bounce_count+1
      where provider_campaign_key=p_campaign_key and audience_id=audience_row.id
        and status in ('submitted','sent');
    end if;

  elsif p_event_type='complaint' then
    update snoozer.newsletter_subscribers set status='complaint',updated_at=now()
    where id=subscriber_row.id;
    insert into snoozer.newsletter_consent_events(
      owner_id,profile_id,audience_id,subscriber_id,event_type,consent_version,source_page
    ) values(subscriber_row.owner_id,subscriber_row.profile_id,subscriber_row.audience_id,
      subscriber_row.id,'complaint',subscriber_row.consent_version,subscriber_row.source_page);
    if coalesce(p_campaign_key,'')<>'' then
      update snoozer.newsletter_campaigns set complaint_count=complaint_count+1
      where provider_campaign_key=p_campaign_key and audience_id=audience_row.id
        and status in ('submitted','sent');
    end if;

  elsif p_event_type='unsubscribe' then
    update snoozer.newsletter_subscribers set status='unsubscribed',
      unsubscribed_at=now(),updated_at=now(),provider_synced_at=null
    where id=subscriber_row.id;
    insert into snoozer.newsletter_consent_events(
      owner_id,profile_id,audience_id,subscriber_id,event_type,consent_version,source_page
    ) values(subscriber_row.owner_id,subscriber_row.profile_id,subscriber_row.audience_id,
      subscriber_row.id,'unsubscribe',subscriber_row.consent_version,subscriber_row.source_page);
    if coalesce(p_campaign_key,'')<>'' then
      update snoozer.newsletter_campaigns set unsubscribe_count=unsubscribe_count+1
      where provider_campaign_key=p_campaign_key and audience_id=audience_row.id
        and status in ('submitted','sent');
    end if;
  end if;
  return true;
end
$function$;

create or replace function public.newsletter_unsubscribe_my_subscriber(
  p_profile uuid,p_subscriber uuid
) returns boolean language plpgsql security definer set search_path=''
as $function$
declare
  actor uuid:=snoozer.verified_user();
  subscriber_row snoozer.newsletter_subscribers%rowtype;
begin
  select s.* into subscriber_row from snoozer.newsletter_subscribers s
  where s.id=p_subscriber and s.profile_id=p_profile and s.owner_id=actor
  for update;
  if not found then raise exception 'Subscriber not found' using errcode='42501'; end if;
  if subscriber_row.status='unsubscribed' then return true; end if;

  update snoozer.newsletter_subscribers set
    status='unsubscribed',unsubscribed_at=now(),provider_synced_at=null,updated_at=now()
  where id=subscriber_row.id;

  insert into snoozer.newsletter_consent_events(
    owner_id,profile_id,audience_id,subscriber_id,event_type,
    consent_version,source_page,metadata
  ) values(
    subscriber_row.owner_id,subscriber_row.profile_id,subscriber_row.audience_id,
    subscriber_row.id,'unsubscribe',subscriber_row.consent_version,subscriber_row.source_page,
    jsonb_build_object('source','creator_studio_manual_opt_out')
  );
  return true;
end
$function$;

create or replace function public.newsletter_get_my_account_archive()
returns jsonb language plpgsql stable security definer set search_path=''
as $function$
declare actor uuid:=snoozer.verified_user(); result jsonb;
begin
  select jsonb_build_object(
    'audiences',coalesce((
      select jsonb_agg(jsonb_build_object(
        'profile_id',a.profile_id,'name',a.name,'description',a.description,
        'signup_enabled',a.signup_enabled,'signup_heading',a.signup_heading,
        'signup_description',a.signup_description,'signup_button',a.signup_button,
        'sender_name',a.sender_name,'sender_email',a.sender_email,
        'reply_to_email',a.reply_to_email,'created_at',a.created_at,'updated_at',a.updated_at
      ) order by a.created_at) from snoozer.newsletter_audiences a where a.owner_id=actor
    ),'[]'::jsonb),
    'subscribers',coalesce((
      select jsonb_agg(jsonb_build_object(
        'profile_id',s.profile_id,'email',s.email,'status',s.status,
        'source_page',s.source_page,'consent_version',s.consent_version,
        'requested_at',s.requested_at,'confirmed_at',s.confirmed_at,
        'unsubscribed_at',s.unsubscribed_at,'created_at',s.created_at,'updated_at',s.updated_at
      ) order by s.created_at) from snoozer.newsletter_subscribers s where s.owner_id=actor
    ),'[]'::jsonb),
    'consent_events',coalesce((
      select jsonb_agg(jsonb_build_object(
        'profile_id',e.profile_id,'event_type',e.event_type,
        'consent_version',e.consent_version,'source_page',e.source_page,
        'occurred_at',e.occurred_at,'metadata',e.metadata
      ) order by e.occurred_at) from snoozer.newsletter_consent_events e where e.owner_id=actor
    ),'[]'::jsonb),
    'campaigns',coalesce((
      select jsonb_agg(jsonb_build_object(
        'profile_id',c.profile_id,'title',c.title,'subject',c.subject,'preheader',c.preheader,
        'blocks',c.blocks,'revision',c.revision,'status',c.status,'scheduled_at',c.scheduled_at,
        'queued_at',c.queued_at,'submitted_at',c.submitted_at,'sent_at',c.sent_at,
        'recipient_count',c.recipient_count,'delivered_count',c.delivered_count,
        'bounce_count',c.bounce_count,'unsubscribe_count',c.unsubscribe_count,
        'complaint_count',c.complaint_count,'created_at',c.created_at,'updated_at',c.updated_at
      ) order by c.created_at) from snoozer.newsletter_campaigns c where c.owner_id=actor
    ),'[]'::jsonb),
    'usage',coalesce((
      select jsonb_agg(jsonb_build_object(
        'period_start',u.period_start,'recipients_reserved',u.recipients_reserved,
        'recipients_submitted',u.recipients_submitted
      ) order by u.period_start) from snoozer.newsletter_usage u where u.owner_id=actor
    ),'[]'::jsonb)
  ) into result;
  return result;
end
$function$;

revoke all on function public.service_newsletter_get_runtime_status() from public,anon,authenticated,service_role;
grant execute on function public.service_newsletter_get_runtime_status() to service_role;
revoke all on function public.service_newsletter_get_subscriber_provider_data(uuid) from public,anon,authenticated,service_role;
grant execute on function public.service_newsletter_get_subscriber_provider_data(uuid) to service_role;
revoke all on function public.service_newsletter_mark_provider_synced(uuid) from public,anon,authenticated,service_role;
grant execute on function public.service_newsletter_mark_provider_synced(uuid) to service_role;
revoke all on function public.service_newsletter_get_audience_sync(uuid) from public,anon,authenticated,service_role;
grant execute on function public.service_newsletter_get_audience_sync(uuid) to service_role;
revoke all on function public.newsletter_queue_campaign(uuid,uuid,integer,timestamptz) from public,anon,authenticated,service_role;
grant execute on function public.newsletter_queue_campaign(uuid,uuid,integer,timestamptz) to authenticated;
revoke all on function public.service_newsletter_claim_campaign_jobs(integer) from public,anon,authenticated,service_role;
grant execute on function public.service_newsletter_claim_campaign_jobs(integer) to service_role;
revoke all on function public.service_newsletter_finish_campaign_job(uuid,text,text) from public,anon,authenticated,service_role;
grant execute on function public.service_newsletter_finish_campaign_job(uuid,text,text) to service_role;
revoke all on function public.service_newsletter_apply_provider_event(text,text,text,text,text,text) from public,anon,authenticated,service_role;
grant execute on function public.service_newsletter_apply_provider_event(text,text,text,text,text,text) to service_role;
revoke all on function public.newsletter_unsubscribe_my_subscriber(uuid,uuid) from public,anon,authenticated,service_role;
grant execute on function public.newsletter_unsubscribe_my_subscriber(uuid,uuid) to authenticated;
revoke all on function public.newsletter_get_my_account_archive() from public,anon,authenticated,service_role;
grant execute on function public.newsletter_get_my_account_archive() to authenticated;

commit;