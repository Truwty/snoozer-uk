
BEGIN;

-- Promote the existing natural unique key to a primary key.
-- Recreate the five dependent foreign keys with their original actions.
ALTER TABLE snoozer.profiles
  DROP CONSTRAINT active_publication_identity;
ALTER TABLE snoozer.publication_schedules
  DROP CONSTRAINT publication_schedules_profile_id_revision_fkey;
ALTER TABLE snoozer.published_gallery
  DROP CONSTRAINT published_gallery_profile_id_revision_fkey;
ALTER TABLE snoozer.published_links
  DROP CONSTRAINT published_links_profile_id_revision_fkey;
ALTER TABLE snoozer.published_sections
  DROP CONSTRAINT published_sections_profile_id_revision_fkey;

ALTER TABLE snoozer.published_profiles
  DROP CONSTRAINT published_profiles_profile_id_revision_key;
ALTER TABLE snoozer.published_profiles
  ADD CONSTRAINT published_profiles_pkey PRIMARY KEY (profile_id, revision);

ALTER TABLE snoozer.profiles
  ADD CONSTRAINT active_publication_identity
  FOREIGN KEY (id, published_revision)
  REFERENCES snoozer.published_profiles(profile_id, revision);
ALTER TABLE snoozer.publication_schedules
  ADD CONSTRAINT publication_schedules_profile_id_revision_fkey
  FOREIGN KEY (profile_id, revision)
  REFERENCES snoozer.published_profiles(profile_id, revision)
  ON DELETE CASCADE;
ALTER TABLE snoozer.published_gallery
  ADD CONSTRAINT published_gallery_profile_id_revision_fkey
  FOREIGN KEY (profile_id, revision)
  REFERENCES snoozer.published_profiles(profile_id, revision)
  ON DELETE CASCADE;
ALTER TABLE snoozer.published_links
  ADD CONSTRAINT published_links_profile_id_revision_fkey
  FOREIGN KEY (profile_id, revision)
  REFERENCES snoozer.published_profiles(profile_id, revision)
  ON DELETE CASCADE;
ALTER TABLE snoozer.published_sections
  ADD CONSTRAINT published_sections_profile_id_revision_fkey
  FOREIGN KEY (profile_id, revision)
  REFERENCES snoozer.published_profiles(profile_id, revision)
  ON DELETE CASCADE;

-- Remove exact duplicate indexes without removing their uniqueness guarantees.
ALTER TABLE snoozer.stripe_sandbox_expired_checkouts
  DROP CONSTRAINT stripe_sandbox_expired_checkouts_attempt_id_key;
DROP INDEX snoozer.discovery_collection_profiles_order;

-- Add indexes for all 84 foreign keys explicitly identified by the Supabase advisor.
DO $fk_indexes$
DECLARE
  r record;
  column_list text;
  new_index_name text;
BEGIN
  FOR r IN
    SELECT c.oid AS constraint_oid, c.conrelid, c.conname, c.conkey,
           n.nspname AS schema_name, cl.relname AS table_name
    FROM (VALUES
      ('snoozer','account_restrictions','account_restrictions_created_by_fkey'),
('snoozer','account_restrictions','account_restrictions_revoked_by_fkey'),
('snoozer','admin_audit_events','admin_audit_events_actor_id_fkey'),
('snoozer','admin_grant_records','admin_grant_records_actor_id_fkey'),
('snoozer','admin_notes','admin_notes_actor_id_fkey'),
('snoozer','admin_notes','admin_notes_user_id_fkey'),
('snoozer','badge_catalog','badge_catalog_unique_profile_id_fkey'),
('snoozer','billing_diagnostics_access','billing_diagnostics_access_actor_id_fkey'),
('snoozer','community_template_reports','community_template_reports_reporter_id_fkey'),
('snoozer','community_templates','community_templates_owner_id_fkey'),
('snoozer','creator_affiliate_disclosures','creator_affiliate_disclosures_owner_id_fkey'),
('snoozer','creator_collections','creator_collections_owner_id_fkey'),
('snoozer','creator_kofi_hooks','creator_kofi_hooks_owner_id_fkey'),
('snoozer','creator_membership_offers','creator_membership_offers_owner_id_fkey'),
('snoozer','creator_membership_subscriptions','creator_membership_subscriptions_profile_id_fkey'),
('snoozer','creator_product_moderation_access','creator_product_moderation_access_actor_id_fkey'),
('snoozer','creator_product_moderation_access','creator_product_moderation_access_report_id_fkey'),
('snoozer','creator_product_quarantine','creator_product_quarantine_moderator_id_fkey'),
('snoozer','creator_product_quarantine','creator_product_quarantine_report_id_fkey'),
('snoozer','creator_product_reports','creator_product_reports_reviewed_by_fkey'),
('snoozer','creator_product_reports','creator_product_reports_version_id_fkey'),
('snoozer','creator_sandbox_offers','creator_sandbox_offers_owner_id_fkey'),
('snoozer','creator_sandbox_orders','creator_sandbox_orders_discount_id_fkey'),
('snoozer','creator_sandbox_stock','creator_sandbox_stock_owner_id_fkey'),
('snoozer','creator_support_access_log','creator_support_access_log_actor_id_fkey'),
('snoozer','creator_support_access_log','creator_support_access_log_case_id_fkey'),
('snoozer','creator_support_cases','creator_support_cases_answered_by_fkey'),
('snoozer','discovery_collection_profiles','discovery_collection_profiles_profile_id_fkey'),
('snoozer','discovery_collections','discovery_collections_created_by_fkey'),
('snoozer','discovery_collections','discovery_collections_updated_by_fkey'),
('snoozer','domain_requests','domain_requests_profile_id_fkey'),
('snoozer','entitlement_grants','entitlement_grants_plan_plan_version_fkey'),
('snoozer','external_appeal_challenges','external_appeal_challenges_case_id_fkey'),
('snoozer','gallery_items','gallery_items_owner_id_profile_id_fkey'),
('snoozer','gift_codes','gift_codes_plan_plan_version_fkey'),
('snoozer','image_host_purchases','image_host_purchases_price_id_fkey'),
('snoozer','links','links_owner_id_profile_id_fkey'),
('snoozer','media_folders','media_folders_owner_id_profile_id_fkey'),
('snoozer','moderated_profiles','moderated_profiles_blocked_by_fkey'),
('snoozer','moderated_profiles','moderated_profiles_case_id_fkey'),
('snoozer','moderated_profiles','moderated_profiles_unblocked_by_fkey'),
('snoozer','moderation_appeals','moderation_appeals_case_id_fkey'),
('snoozer','moderation_appeals','moderation_appeals_reviewed_by_fkey'),
('snoozer','moderation_appeals','moderation_appeals_user_id_fkey'),
('snoozer','moderation_cases','moderation_cases_opened_by_fkey'),
('snoozer','moderation_cases','moderation_cases_profile_id_fkey'),
('snoozer','moderation_cases','moderation_cases_target_id_fkey'),
('snoozer','moderation_reports','moderation_reports_profile_id_fkey'),
('snoozer','owner_gift_links','owner_gift_links_claimed_by_fkey'),
('snoozer','owner_gift_links','owner_gift_links_entitlement_id_fkey'),
('snoozer','owner_gift_links','owner_gift_links_plan_plan_version_fkey'),
('snoozer','platform_settings','platform_settings_updated_by_fkey'),
('snoozer','premium_live_checkouts','premium_live_checkouts_price_id_fkey'),
('snoozer','premium_live_invoice_holds','premium_live_invoice_holds_event_id_fkey'),
('snoozer','premium_live_prices','premium_live_prices_plan_plan_version_fkey'),
('snoozer','privacy_erasure_jobs','privacy_erasure_jobs_actor_id_fkey'),
('snoozer','privacy_fulfilment_evidence','privacy_fulfilment_evidence_checked_by_fkey'),
('snoozer','privacy_requests','privacy_requests_reviewed_by_fkey'),
('snoozer','product_files','product_files_media_scope_fkey'),
('snoozer','product_versions','product_versions_file_id_fkey'),
('snoozer','profile_aliases','profile_aliases_profile_id_fkey'),
('snoozer','profile_badges','profile_badges_awarded_by_fkey'),
('snoozer','profile_badges','profile_badges_slug_fkey'),
('snoozer','profiles','active_publication_identity'),
('snoozer','provider_ban_operations','provider_ban_operations_actor_id_fkey'),
('snoozer','provider_ban_operations','provider_ban_operations_case_id_fkey'),
('snoozer','publication_schedules','publication_schedules_profile_id_revision_fkey'),
('snoozer','published_gallery','published_gallery_owner_id_profile_id_fkey'),
('snoozer','published_links','published_links_owner_id_profile_id_fkey'),
('snoozer','published_profiles','published_profiles_owner_id_profile_id_fkey'),
('snoozer','published_sections','published_sections_owner_id_profile_id_fkey'),
('snoozer','sections','sections_owner_id_profile_id_fkey'),
('snoozer','stripe_sandbox_checkout_attempts','stripe_sandbox_checkout_attempts_price_id_fkey'),
('snoozer','stripe_sandbox_ended_subscriptions','stripe_sandbox_ended_subscriptions_owner_id_fkey'),
('snoozer','stripe_sandbox_ended_subscriptions','stripe_sandbox_ended_subscriptions_price_id_fkey'),
('snoozer','stripe_sandbox_expired_checkouts','stripe_sandbox_expired_checkouts_owner_id_fkey'),
('snoozer','stripe_sandbox_expired_checkouts','stripe_sandbox_expired_checkouts_price_id_fkey'),
('snoozer','stripe_sandbox_gift_offers','stripe_sandbox_gift_offers_plan_plan_version_fkey'),
('snoozer','stripe_sandbox_gift_orders','stripe_sandbox_gift_orders_offer_id_fkey'),
('snoozer','stripe_sandbox_gift_payment_holds','stripe_sandbox_gift_payment_holds_event_id_fkey'),
('snoozer','stripe_sandbox_invoice_holds','stripe_sandbox_invoice_holds_event_id_fkey'),
('snoozer','stripe_sandbox_prices','stripe_sandbox_prices_plan_plan_version_fkey'),
('snoozer','stripe_sandbox_won_disputes','stripe_sandbox_won_disputes_event_id_fkey'),
('snoozer','yapper_bot_appeals','yapper_bot_appeals_case_id_fkey')
    ) AS flagged(schema_name, table_name, constraint_name)
    JOIN pg_namespace n ON n.nspname = flagged.schema_name
    JOIN pg_class cl ON cl.relnamespace = n.oid AND cl.relname = flagged.table_name
    JOIN pg_constraint c ON c.conrelid = cl.oid
                        AND c.conname = flagged.constraint_name
                        AND c.contype = 'f'
  LOOP
    IF NOT EXISTS (
      SELECT 1
      FROM pg_index ix
      WHERE ix.indrelid = r.conrelid
        AND ix.indisvalid AND ix.indisready
        AND ix.indpred IS NULL
        AND ix.indnkeyatts >= cardinality(r.conkey)
        AND (
          SELECT array_agg(k.attnum::smallint ORDER BY k.ord)
          FROM unnest(ix.indkey) WITH ORDINALITY AS k(attnum, ord)
          WHERE k.ord <= cardinality(r.conkey)
        ) = r.conkey
    ) THEN
      SELECT string_agg(format('%I', a.attname), ', ' ORDER BY key_col.ord)
      INTO column_list
      FROM unnest(r.conkey) WITH ORDINALITY AS key_col(attnum, ord)
      JOIN pg_attribute a
        ON a.attrelid = r.conrelid AND a.attnum = key_col.attnum;

      new_index_name :=
        'fki_' || left(r.table_name, 34) || '_' ||
        substr(md5(r.conname || r.constraint_oid::text), 1, 12);

      EXECUTE format(
        'CREATE INDEX IF NOT EXISTS %I ON %I.%I (%s)',
        new_index_name, r.schema_name, r.table_name, column_list
      );
    END IF;
  END LOOP;
END
$fk_indexes$;

-- Keep the worker subscription endpoint read-only. Consent and unlink triggers
-- perform immediate pruning; the scheduled retention job handles expiry.
CREATE OR REPLACE FUNCTION public.discord_presence_subscriptions()
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO ''
AS $presence_subscriptions$
DECLARE
  active_subscriptions jsonb;
BEGIN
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
  INTO active_subscriptions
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

  RETURN active_subscriptions;
END;
$presence_subscriptions$;

-- Remove repeated cleanup queries from high-frequency jobs.
SELECT cron.alter_job(
  job_id := 1,
  command := 'SELECT public.purge_profile_analytics();'
);
SELECT cron.alter_job(
  job_id := 2,
  command := 'SELECT public.run_due_publications(10);'
);
SELECT cron.alter_job(
  job_id := 4,
  command := 'SELECT public.purge_creator_sandbox_history(100);'
);

-- Centralise presence, domain-request and cron-history retention to hourly.
SELECT cron.schedule(
  'snoozer-runtime-retention-v1',
  '13 * * * *',
  $retention$
    DELETE FROM snoozer.discord_presence_cache
    WHERE expires_at <= now();

    DELETE FROM snoozer.discord_presence_events
    WHERE created_at < now() - interval '24 hours';

    SELECT public.cleanup_domain_requests(500);

    DELETE FROM cron.job_run_details
    WHERE end_time < now() - interval '7 days';
  $retention$
);

COMMIT;

