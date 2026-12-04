-- The production scheduler migrations below rely on Supabase Cron.
-- Install it for fresh local/test projects as well; on production this is
-- deliberately idempotent because pg_cron is already enabled.
create extension if not exists pg_cron with schema pg_catalog;

grant usage on schema cron to postgres;
grant all privileges on all tables in schema cron to postgres;
