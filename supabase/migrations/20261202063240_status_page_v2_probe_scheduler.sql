begin;

-- The URL and bearer token are stored as separate Vault secrets. The cron
-- entry does not interpolate either value into cron.job.command or logs.
create or replace function public.invoke_status_probe()
returns bigint
language plpgsql
security definer
set search_path = ''
as $function$
declare
  v_url text;
  v_secret text;
  v_request_id bigint;
begin
  select decrypted_secret into v_url
  from vault.decrypted_secrets
  where name = 'snoozer_status_probe_url'
  limit 1;

  select decrypted_secret into v_secret
  from vault.decrypted_secrets
  where name = 'snoozer_status_probe_secret'
  limit 1;

  if coalesce(v_url, '') !~ '^https://status\.snoozer\.uk/api/internal/probe$'
    or char_length(coalesce(v_secret, '')) < 40 then
    return null;
  end if;

  select net.http_post(
    url := v_url,
    body := '{}'::jsonb,
    headers := pg_catalog.jsonb_build_object(
      'Content-Type', 'application/json',
      'Authorization', 'Bearer ' || v_secret
    ),
    timeout_milliseconds := 20000
  ) into v_request_id;

  return v_request_id;
end
$function$;

revoke all on function public.invoke_status_probe() from public, anon, authenticated, service_role;

-- PGlite-based local migration tests do not bundle Supabase's optional
-- pg_cron, pg_net and Vault extensions. On Supabase Cloud all three exist,
-- so the real five-minute cron entry is installed; portable test engines
-- still validate the schema and function definitions without those services.
do $status_cron$
begin
  if pg_catalog.to_regnamespace('cron') is not null
    and pg_catalog.to_regnamespace('net') is not null
    and pg_catalog.to_regnamespace('vault') is not null then

    perform cron.unschedule(jobid)
    from cron.job
    where jobname = 'snoozer-status-v2-five-minute-probe';

    perform cron.schedule(
      'snoozer-status-v2-five-minute-probe',
      '*/5 * * * *',
      'select public.invoke_status_probe();'
    );
  end if;
end
$status_cron$;

commit;

