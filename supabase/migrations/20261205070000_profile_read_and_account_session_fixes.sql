BEGIN;

-- Build the public page layout from the visible section rows belonging to this
-- exact profile revision. The old query scoped by owner + revision only, which
-- could count another of the owner's profiles and shift section positions.
CREATE OR REPLACE FUNCTION snoozer.profile_snapshot(
  p_profile uuid,
  p_revision integer,
  p_public boolean
)
RETURNS jsonb
LANGUAGE sql
STABLE
SET search_path = ''
AS $function$
  SELECT snoozer.profile_snapshot_without_page_layout(p_profile, p_revision, p_public)
    || jsonb_build_object(
      'pageLayout',
      CASE WHEN p_public THEN jsonb_build_object(
        'version', v.page_layout->'version',
        'items', COALESCE((
          WITH visible_sections AS MATERIALIZED (
            SELECT position,
              row_number() OVER (ORDER BY position)::integer - 1 AS visible_index
            FROM snoozer.published_sections
            WHERE profile_id = p_profile
              AND revision = p_revision
              AND NOT hidden
          ),
          visible_links AS MATERIALIZED (
            SELECT EXISTS (
              SELECT 1
              FROM snoozer.published_links
              WHERE profile_id = p_profile
                AND revision = p_revision
                AND NOT hidden
            ) AS has_visible
          )
          SELECT jsonb_agg(
            CASE
              WHEN layout_item.item->>'type' = 'section' THEN
                jsonb_build_object('type', 'section', 'index', visible_sections.visible_index)
              ELSE layout_item.item
            END
            ORDER BY layout_item.ordinality
          )
          FROM jsonb_array_elements(v.page_layout->'items')
            WITH ORDINALITY AS layout_item(item, ordinality)
          LEFT JOIN visible_sections
            ON layout_item.item->>'type' = 'section'
           AND visible_sections.position = (layout_item.item->>'index')::integer + 1
          CROSS JOIN visible_links
          WHERE (
            layout_item.item->>'type' IS DISTINCT FROM 'section'
            OR visible_sections.position IS NOT NULL
          )
          AND (
            layout_item.item->>'type' IS DISTINCT FROM 'links'
            OR visible_links.has_visible
          )
        ), '[]'::jsonb)
      ) ELSE v.page_layout END
    )
  FROM snoozer.published_profiles v
  WHERE v.profile_id = p_profile
    AND v.revision = p_revision
$function$;

-- Resolve ordinary current usernames directly. The previous SQL expression
-- also evaluated the alias/plan/quota path for exact username hits, even though
-- profile names and aliases share a unique reserved namespace.
CREATE OR REPLACE FUNCTION public.resolve_public_address(p_name text)
RETURNS text
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $function$
DECLARE
  resolved_username text;
  alias_username text;
BEGIN
  SELECT p.username
  INTO resolved_username
  FROM snoozer.profiles p
  WHERE p.username = p_name
    AND p.published_revision IS NOT NULL
    AND NOT snoozer.public_profile_blocked(p.id, p.owner_id)
  LIMIT 1;

  IF FOUND THEN
    RETURN resolved_username;
  END IF;

  alias_username := public.resolve_profile_alias(p_name);
  IF alias_username IS NULL THEN
    RETURN NULL;
  END IF;

  SELECT p.username
  INTO resolved_username
  FROM snoozer.profiles p
  WHERE p.username = alias_username
    AND p.published_revision IS NOT NULL
    AND NOT snoozer.public_profile_blocked(p.id, p.owner_id)
  LIMIT 1;

  RETURN resolved_username;
END
$function$;
REVOKE ALL ON FUNCTION public.resolve_public_address(text)
  FROM public, anon, authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.resolve_public_address(text)
  TO anon, authenticated;

-- Avoid repeated alias, profile and domain lookups for a single public read.
-- Profiles without a live custom-domain binding do not need domain eligibility
-- and plan checks at all.
CREATE OR REPLACE FUNCTION public.get_published_profile(p_name text)
RETURNS jsonb
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $function$
DECLARE
  profile_row snoozer.profiles%ROWTYPE;
  profile_data jsonb;
  candidate_domain text;
  domain_verified_until timestamptz;
BEGIN
  SELECT p.*
  INTO profile_row
  FROM snoozer.profiles p
  WHERE p.username = public.resolve_public_address(p_name)
    AND p.published_revision IS NOT NULL
    AND NOT snoozer.public_profile_blocked(p.id, p.owner_id)
  LIMIT 1;

  IF NOT FOUND THEN
    RETURN NULL;
  END IF;

  profile_data := snoozer.profile_snapshot(
    profile_row.id,
    profile_row.published_revision,
    true
  );

  IF EXISTS (
    SELECT 1
    FROM snoozer.profile_domains d
    WHERE d.profile_id = profile_row.id
      AND d.state = 'active'
  ) THEN
    candidate_domain := snoozer.profile_domain_candidate(profile_row.id);

    IF candidate_domain IS NOT NULL THEN
      SELECT d.verified_until
      INTO domain_verified_until
      FROM snoozer.profile_domains d
      WHERE d.profile_id = profile_row.id
        AND d.hostname = candidate_domain
        AND d.state = 'active'
      LIMIT 1;

      IF domain_verified_until > now() THEN
        RETURN profile_data || jsonb_build_object('custom_domain', candidate_domain);
      END IF;

      RETURN profile_data || jsonb_build_object('domain_renewal', candidate_domain);
    END IF;
  END IF;

  RETURN profile_data;
END
$function$;

REVOKE ALL ON FUNCTION public.get_published_profile(text)
  FROM public, anon, authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.get_published_profile(text)
  TO anon, authenticated;

-- auth.sessions.refreshed_at is timestamp without time zone in Supabase Auth.
-- Convert its UTC value explicitly so this RPC's declared timestamptz contract
-- matches the SELECT output instead of failing the Session Management UI.
CREATE OR REPLACE FUNCTION public.list_my_device_sessions()
RETURNS TABLE(
  session_id uuid,
  created_at timestamp with time zone,
  refreshed_at timestamp with time zone,
  last_active_at timestamp with time zone,
  user_agent text,
  tag text,
  aal text,
  is_current boolean,
  expires_at timestamp with time zone
)
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path TO ''
AS $function$
DECLARE
  actor uuid := snoozer.verified_user();
  current_session text := auth.jwt()->>'session_id';
BEGIN
  RETURN QUERY
  SELECT
    s.id,
    s.created_at,
    s.refreshed_at AT TIME ZONE 'UTC',
    COALESCE(s.refreshed_at AT TIME ZONE 'UTC', s.updated_at, s.created_at),
    left(COALESCE(s.user_agent, ''), 600),
    left(COALESCE(s.tag, ''), 80),
    s.aal::text,
    s.id::text = current_session,
    s.not_after
  FROM auth.sessions s
  WHERE s.user_id = actor
    AND (s.not_after IS NULL OR s.not_after > now())
  ORDER BY
    (s.id::text = current_session) DESC,
    COALESCE(s.refreshed_at AT TIME ZONE 'UTC', s.updated_at, s.created_at) DESC
  LIMIT 50;
END
$function$;
REVOKE ALL ON FUNCTION public.list_my_device_sessions()
  FROM public, anon, authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.list_my_device_sessions() TO authenticated;

NOTIFY pgrst, 'reload schema';
COMMIT;
