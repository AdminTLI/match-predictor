-- Allow FootyStats folder imports on xg_source (payload already stored the
-- provider; the column was blocked by the 071 check).

ALTER TABLE glpm_match_team_stats
  DROP CONSTRAINT IF EXISTS glpm_match_team_stats_xg_source_check;

ALTER TABLE glpm_match_team_stats
  ADD CONSTRAINT glpm_match_team_stats_xg_source_check
  CHECK (
    xg_source IS NULL
    OR xg_source IN (
      'sportmonks',
      'wyscout',
      'understat',
      'xgscore',
      'footystats'
    )
  );

COMMENT ON COLUMN glpm_match_team_stats.xg_source IS
  'Provenance for team xG: sportmonks, wyscout, understat, xgscore, or footystats.';
