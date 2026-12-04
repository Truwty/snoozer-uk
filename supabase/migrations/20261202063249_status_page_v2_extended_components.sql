begin;

insert into public.status_components(
  id, group_key, name, description, icon, sort_order,
  monitor_interval_seconds, enabled, public_visible
) values
  (
    'billing', 'core', 'Payments integration',
    'Snoozer live Stripe account and billing API connectivity.',
    'credit-card', 80, 300, true, true
  ),
  (
    'community', 'core', 'Discord community services',
    'Snoozer Discord community worker connection and recent gateway heartbeat.',
    'messages-square', 90, 300, true, true
  )
on conflict (id) do update set
  group_key = excluded.group_key,
  name = excluded.name,
  description = excluded.description,
  icon = excluded.icon,
  sort_order = excluded.sort_order,
  monitor_interval_seconds = excluded.monitor_interval_seconds,
  enabled = true,
  public_visible = true,
  updated_at = now();

commit;

