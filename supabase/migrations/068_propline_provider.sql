-- Allow PropLine as a tracked API provider (daily usage + response cache).

ALTER TABLE api_cache DROP CONSTRAINT IF EXISTS api_cache_provider_check;
ALTER TABLE api_cache
  ADD CONSTRAINT api_cache_provider_check
  CHECK (provider IN ('football', 'weather', 'odds', 'propline'));

ALTER TABLE api_usage_daily DROP CONSTRAINT IF EXISTS api_usage_daily_provider_check;
ALTER TABLE api_usage_daily
  ADD CONSTRAINT api_usage_daily_provider_check
  CHECK (provider IN ('football', 'weather', 'odds', 'propline'));

COMMENT ON TABLE glpm_odds_snapshots IS
  'Archived book prices for GLPM (Odds API Pinnacle/Unibet and PropLine Toto).';
