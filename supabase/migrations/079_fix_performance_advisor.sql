-- Fix Performance Advisor findings that are safe to remediate:
--   1) auth_rls_initplan on vibe_check_* service-role policies
--   2) unindexed_foreign_keys on newer tables
--
-- unused_index is intentionally not mass-dropped. idx_scan = 0 is common for
-- unique constraints, FK covering indexes, and query paths that have not run
-- since stats were collected. Dropping those would recreate lint 0001 and
-- slow lookups as tables grow.
--
-- Idempotent. Safe to re-run.

-- 1) Wrap auth.role() so Postgres evaluates it once per statement.
DO $$
BEGIN
  IF to_regclass('public.vibe_check_responses') IS NOT NULL THEN
    EXECUTE 'DROP POLICY IF EXISTS "Service role full access vibe_check_responses" ON public.vibe_check_responses';
    EXECUTE $pol$
      CREATE POLICY "Service role full access vibe_check_responses"
        ON public.vibe_check_responses
        FOR ALL
        USING ((SELECT auth.role()) = 'service_role')
        WITH CHECK ((SELECT auth.role()) = 'service_role')
    $pol$;
  END IF;

  IF to_regclass('public.vibe_check_events') IS NOT NULL THEN
    EXECUTE 'DROP POLICY IF EXISTS "Service role full access vibe_check_events" ON public.vibe_check_events';
    EXECUTE $pol$
      CREATE POLICY "Service role full access vibe_check_events"
        ON public.vibe_check_events
        FOR ALL
        USING ((SELECT auth.role()) = 'service_role')
        WITH CHECK ((SELECT auth.role()) = 'service_role')
    $pol$;
  END IF;
END $$;

-- 2) Covering indexes for foreign keys flagged by lint 0001.
CREATE INDEX IF NOT EXISTS idx_auth_sessions_user_id
  ON public.auth_sessions (user_id);

CREATE INDEX IF NOT EXISTS idx_billing_intro_attempts_user_id
  ON public.billing_intro_attempts (user_id);

CREATE INDEX IF NOT EXISTS idx_billing_intro_redemptions_user_id
  ON public.billing_intro_redemptions (user_id);

CREATE INDEX IF NOT EXISTS idx_glpm_availability_overrides_match_sm_id
  ON public.glpm_availability_overrides (match_sm_id);

CREATE INDEX IF NOT EXISTS idx_glpm_match_lineup_history_season_id
  ON public.glpm_match_lineup_history (season_id);

CREATE INDEX IF NOT EXISTS idx_glpm_player_availability_fixture_sm_id
  ON public.glpm_player_availability (fixture_sm_id);

CREATE INDEX IF NOT EXISTS idx_glpm_player_availability_season_id
  ON public.glpm_player_availability (season_id);

CREATE INDEX IF NOT EXISTS idx_glpm_player_match_xg_season_id
  ON public.glpm_player_match_xg (season_id);

CREATE INDEX IF NOT EXISTS idx_glpm_player_match_xg_team_sm_id
  ON public.glpm_player_match_xg (team_sm_id);

CREATE INDEX IF NOT EXISTS idx_nations_league_groups_team_id
  ON public.nations_league_groups (team_id);
