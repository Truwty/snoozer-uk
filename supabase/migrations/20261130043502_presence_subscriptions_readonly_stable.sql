
CREATE OR REPLACE FUNCTION public.discord_presence_subscriptions()
RETURNS jsonb
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path TO ''
AS $presence_subscriptions$
  SELECT COALESCE(
    jsonb_agg(
      jsonb_build_object(
        'discordUserId', ids.discord_user_id,
        'showStatus', ids.show_status,
        'showActivity', ids.show_activity,
        'showCustomStatus', ids.show_custom_status
      )
      ORDER BY ids.discord_user_id
    ),
    '[]'::jsonb
  )
  FROM (
    SELECT
      l.discord_user_id,
      bool_or(s.show_status) AS show_status,
      bool_or(s.show_activity) AS show_activity,
      bool_or(s.show_custom_status) AS show_custom_status
    FROM snoozer.discord_presence_links l
    JOIN auth.identities i
      ON i.user_id = l.owner_id
     AND i.provider = 'discord'
     AND i.provider_id = l.discord_user_id
    JOIN snoozer.discord_presence_settings s
      ON s.owner_id = l.owner_id
     AND s.enabled
     AND (s.show_status OR s.show_activity OR s.show_custom_status)
    JOIN snoozer.profiles p
      ON p.id = s.profile_id
     AND p.owner_id = s.owner_id
     AND p.published_revision IS NOT NULL
    JOIN snoozer.published_profiles pp
      ON pp.profile_id = p.id
     AND pp.owner_id = p.owner_id
     AND pp.revision = p.published_revision
    GROUP BY l.discord_user_id
  ) ids;
$presence_subscriptions$;

