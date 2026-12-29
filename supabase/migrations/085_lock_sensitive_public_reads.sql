-- Close PostgREST reads of paid picks, model internals, odds, and raw provider payloads.
-- Service role bypasses RLS. App routes already authenticate and read with the service client.

DO $$
DECLARE
  tbl text;
  pol record;
  tables text[] := ARRAY[
    'predictions',
    'prediction_snapshots',
    'prediction_snapshot_runs',
    'glpm_prediction_history',
    'glpm_cx_prediction_history',
    'glpm_cx_season_sim_runs',
    'glpm_home_hub_snapshot',
    'glpm_calibration_config',
    'glpm_market_evaluations',
    'glpm_odds_snapshots',
    'glpm_provider_entity_map',
    'glpm_provider_payloads',
    'glpm_reliability_baseline_snapshots',
    'glpm_team_rating_vectors',
    'glpm_team_component_ratings',
    'glpm_team_domain_ratings',
    'glpm_team_primary_ratings',
    'glpm_player_component_ratings',
    'glpm_player_domain_ratings',
    'glpm_player_primary_ratings',
    'glpm_player_rating_history',
    'glpm_rating_history',
    'glpm_validation_logs',
    'glpm_match_team_features',
    'ml_training_examples',
    'ml_market_evaluations',
    'nations_league_predictions',
    'nations_league_prediction_evaluations',
    'nations_league_calibration_config',
    'nations_league_hub_snapshot',
    'nations_league_market_evaluations',
    'nations_league_ml_training_examples',
    'nations_league_player_prop_evaluations',
    'world_cup_predictions',
    'world_cup_prediction_evaluations',
    'world_cup_calibration_config',
    'world_cup_hub_snapshot',
    'world_cup_model_squad_predictions',
    'world_cup_player_prop_evaluations',
    'world_cup_tournament_projection',
    'national_team_ratings',
    'scoutlyst_player_snapshots',
    'scoutlyst_player_links',
    'scoutlyst_import_batches',
    'synced_events',
    'synced_player_ratings'
  ];
BEGIN
  FOREACH tbl IN ARRAY tables
  LOOP
    IF to_regclass('public.' || tbl) IS NULL THEN
      CONTINUE;
    END IF;

    EXECUTE format('ALTER TABLE public.%I ENABLE ROW LEVEL SECURITY', tbl);

    FOR pol IN
      SELECT policyname
      FROM pg_policies
      WHERE schemaname = 'public'
        AND tablename = tbl
    LOOP
      EXECUTE format('DROP POLICY IF EXISTS %I ON public.%I', pol.policyname, tbl);
    END LOOP;

    EXECUTE format(
      'CREATE POLICY %I ON public.%I FOR ALL TO anon, authenticated USING (false) WITH CHECK (false)',
      tbl || '_no_public_access',
      tbl
    );

    EXECUTE format('REVOKE ALL ON TABLE public.%I FROM anon, authenticated', tbl);
  END LOOP;
END $$;
