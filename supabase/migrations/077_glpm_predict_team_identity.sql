-- Predict and Team Identity: stage-aware matches, availability, lineup history,
-- player xG, weather snapshots, and admin overrides.

ALTER TABLE glpm_matches
  ADD COLUMN IF NOT EXISTS stage_sm_id bigint,
  ADD COLUMN IF NOT EXISTS stage_name text,
  ADD COLUMN IF NOT EXISTS stage_type text;

CREATE INDEX IF NOT EXISTS idx_glpm_matches_season_stage
  ON glpm_matches (season_id, stage_name);

COMMENT ON COLUMN glpm_matches.stage_name IS
  'SportMonks fixture stage name. Club Predict, standings, and Team Identity use Regular Season only.';

CREATE TABLE IF NOT EXISTS glpm_player_availability (
  id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  team_sm_id bigint NOT NULL REFERENCES glpm_teams (sm_id) ON DELETE CASCADE,
  player_sm_id bigint NOT NULL,
  fixture_sm_id bigint REFERENCES glpm_matches (sm_id) ON DELETE SET NULL,
  season_id bigint REFERENCES glpm_seasons (sm_id) ON DELETE SET NULL,
  source text NOT NULL DEFAULT 'sportmonks',
  category text,
  reason text,
  start_at timestamptz,
  end_at timestamptz,
  completed boolean,
  retrieved_at timestamptz NOT NULL DEFAULT now(),
  payload jsonb NOT NULL DEFAULT '{}'::jsonb,
  UNIQUE (team_sm_id, player_sm_id, source)
);

CREATE INDEX IF NOT EXISTS idx_glpm_player_availability_team
  ON glpm_player_availability (team_sm_id, retrieved_at DESC);

CREATE INDEX IF NOT EXISTS idx_glpm_player_availability_player
  ON glpm_player_availability (player_sm_id);

CREATE TABLE IF NOT EXISTS glpm_availability_feed_status (
  team_sm_id bigint NOT NULL REFERENCES glpm_teams (sm_id) ON DELETE CASCADE,
  fixture_sm_id bigint,
  season_id bigint,
  published boolean NOT NULL DEFAULT false,
  record_count integer NOT NULL DEFAULT 0,
  retrieved_at timestamptz NOT NULL DEFAULT now(),
  source text NOT NULL DEFAULT 'sportmonks',
  PRIMARY KEY (team_sm_id, source)
);

COMMENT ON TABLE glpm_availability_feed_status IS
  'Empty sidelined feeds are stored as unpublished, not as a fully fit squad.';

CREATE TABLE IF NOT EXISTS glpm_match_lineup_history (
  id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  match_sm_id bigint NOT NULL REFERENCES glpm_matches (sm_id) ON DELETE CASCADE,
  team_sm_id bigint NOT NULL REFERENCES glpm_teams (sm_id) ON DELETE CASCADE,
  season_id bigint REFERENCES glpm_seasons (sm_id) ON DELETE SET NULL,
  player_sm_id bigint NOT NULL,
  player_name text,
  position_id integer,
  position_bucket text,
  jersey_number integer,
  started boolean NOT NULL DEFAULT false,
  minutes integer,
  formation text,
  lineup_confirmed boolean NOT NULL DEFAULT false,
  kickoff_at timestamptz,
  source text NOT NULL DEFAULT 'sportmonks',
  retrieved_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (match_sm_id, team_sm_id, player_sm_id)
);

CREATE INDEX IF NOT EXISTS idx_glpm_match_lineup_history_team
  ON glpm_match_lineup_history (team_sm_id, season_id, kickoff_at DESC);

CREATE TABLE IF NOT EXISTS glpm_player_match_xg (
  match_sm_id bigint NOT NULL REFERENCES glpm_matches (sm_id) ON DELETE CASCADE,
  player_sm_id bigint NOT NULL,
  team_sm_id bigint REFERENCES glpm_teams (sm_id) ON DELETE SET NULL,
  season_id bigint REFERENCES glpm_seasons (sm_id) ON DELETE SET NULL,
  xg numeric(8, 4),
  minutes integer,
  source text NOT NULL DEFAULT 'sportmonks',
  retrieved_at timestamptz NOT NULL DEFAULT now(),
  payload jsonb NOT NULL DEFAULT '{}'::jsonb,
  PRIMARY KEY (match_sm_id, player_sm_id, source)
);

CREATE INDEX IF NOT EXISTS idx_glpm_player_match_xg_player
  ON glpm_player_match_xg (player_sm_id, season_id);

CREATE TABLE IF NOT EXISTS glpm_player_xg_coverage (
  season_id bigint NOT NULL REFERENCES glpm_seasons (sm_id) ON DELETE CASCADE,
  competition_id bigint,
  finished_regular_matches integer NOT NULL DEFAULT 0,
  matches_with_player_xg integer NOT NULL DEFAULT 0,
  coverage numeric(6, 4) NOT NULL DEFAULT 0,
  checked_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (season_id)
);

CREATE TABLE IF NOT EXISTS glpm_weather_forecast_snapshots (
  id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  match_sm_id bigint REFERENCES glpm_matches (sm_id) ON DELETE CASCADE,
  venue_sm_id bigint,
  latitude numeric(9, 6),
  longitude numeric(9, 6),
  kickoff_at timestamptz,
  forecast_hour timestamptz,
  retrieved_at timestamptz NOT NULL DEFAULT now(),
  lead_hours numeric(8, 2),
  temp_c numeric(6, 2),
  precip_mm numeric(8, 3),
  wind_kph numeric(8, 2),
  humidity numeric(6, 2),
  condition text,
  weather_code integer,
  source text NOT NULL DEFAULT 'open-meteo',
  observed_proxy boolean NOT NULL DEFAULT false
);

CREATE INDEX IF NOT EXISTS idx_glpm_weather_forecast_snapshots_match
  ON glpm_weather_forecast_snapshots (match_sm_id, retrieved_at DESC);

CREATE TABLE IF NOT EXISTS glpm_availability_overrides (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  team_sm_id bigint NOT NULL REFERENCES glpm_teams (sm_id) ON DELETE CASCADE,
  player_sm_id bigint,
  match_sm_id bigint REFERENCES glpm_matches (sm_id) ON DELETE SET NULL,
  kind text NOT NULL CHECK (kind IN ('availability', 'lineup')),
  status text,
  lineup_json jsonb,
  source_url text NOT NULL,
  author text NOT NULL,
  note text,
  created_at timestamptz NOT NULL DEFAULT now(),
  expires_at timestamptz NOT NULL,
  expired_at timestamptz,
  audit jsonb NOT NULL DEFAULT '{}'::jsonb
);

CREATE INDEX IF NOT EXISTS idx_glpm_availability_overrides_team
  ON glpm_availability_overrides (team_sm_id, expires_at DESC);

ALTER TABLE glpm_cx_prediction_history
  ADD COLUMN IF NOT EXISTS lineup_used jsonb,
  ADD COLUMN IF NOT EXISTS lineup_source text;

ALTER TABLE glpm_player_availability ENABLE ROW LEVEL SECURITY;
ALTER TABLE glpm_availability_feed_status ENABLE ROW LEVEL SECURITY;
ALTER TABLE glpm_match_lineup_history ENABLE ROW LEVEL SECURITY;
ALTER TABLE glpm_player_match_xg ENABLE ROW LEVEL SECURITY;
ALTER TABLE glpm_player_xg_coverage ENABLE ROW LEVEL SECURITY;
ALTER TABLE glpm_weather_forecast_snapshots ENABLE ROW LEVEL SECURITY;
ALTER TABLE glpm_availability_overrides ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS glpm_player_availability_read ON glpm_player_availability;
CREATE POLICY glpm_player_availability_read
  ON glpm_player_availability FOR SELECT TO anon, authenticated USING (true);

DROP POLICY IF EXISTS glpm_availability_feed_status_read ON glpm_availability_feed_status;
CREATE POLICY glpm_availability_feed_status_read
  ON glpm_availability_feed_status FOR SELECT TO anon, authenticated USING (true);

DROP POLICY IF EXISTS glpm_match_lineup_history_read ON glpm_match_lineup_history;
CREATE POLICY glpm_match_lineup_history_read
  ON glpm_match_lineup_history FOR SELECT TO anon, authenticated USING (true);

DROP POLICY IF EXISTS glpm_player_match_xg_read ON glpm_player_match_xg;
CREATE POLICY glpm_player_match_xg_read
  ON glpm_player_match_xg FOR SELECT TO anon, authenticated USING (true);

DROP POLICY IF EXISTS glpm_player_xg_coverage_read ON glpm_player_xg_coverage;
CREATE POLICY glpm_player_xg_coverage_read
  ON glpm_player_xg_coverage FOR SELECT TO anon, authenticated USING (true);

DROP POLICY IF EXISTS glpm_weather_forecast_snapshots_read ON glpm_weather_forecast_snapshots;
CREATE POLICY glpm_weather_forecast_snapshots_read
  ON glpm_weather_forecast_snapshots FOR SELECT TO anon, authenticated USING (true);

DROP POLICY IF EXISTS glpm_availability_overrides_no_public ON glpm_availability_overrides;
CREATE POLICY glpm_availability_overrides_no_public
  ON glpm_availability_overrides FOR ALL TO anon, authenticated
  USING (false) WITH CHECK (false);
