-- Allow manual / third-party team xG imports (xGscore HTML folders) alongside
-- SportMonks and Wyscout. Understat is included for consistency with app code.

ALTER TABLE glpm_match_team_stats
  DROP CONSTRAINT IF EXISTS glpm_match_team_stats_xg_source_check;

ALTER TABLE glpm_match_team_stats
  ADD CONSTRAINT glpm_match_team_stats_xg_source_check
  CHECK (
    xg_source IS NULL
    OR xg_source IN ('sportmonks', 'wyscout', 'understat', 'xgscore')
  );

COMMENT ON COLUMN glpm_match_team_stats.xg_source IS
  'Provenance for team xG: sportmonks Expected Goals, wyscout, understat, or xgscore folder import.';
