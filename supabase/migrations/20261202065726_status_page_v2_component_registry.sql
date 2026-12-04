begin;

-- The original Status 2.0 seed and the integration-health follow-up created
-- two component IDs for the same Discord gateway/worker health check.
-- Keep the component ID used by the live /health/community endpoint and hide
-- the unused legacy duplicate so the public page has one accurate entry.
update public.status_components
set
  enabled = false,
  public_visible = false,
  updated_at = pg_catalog.now()
where id = 'discord-presence';

update public.status_components
set
  name = 'Discord presence worker',
  description = 'Discord gateway connection and guild readiness heartbeat.',
  icon = 'message-circle',
  sort_order = 90,
  monitor_interval_seconds = 300,
  enabled = true,
  public_visible = true,
  updated_at = pg_catalog.now()
where id = 'community';

commit;

