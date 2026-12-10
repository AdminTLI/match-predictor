# SportMonks xG audit (all GLPM product leagues)

## Unified rating overlay (2026-12-09)

All eight product leagues share the same A/D/FR path after ML assemble:

1. **SportMonks provider xG** percentiles (`sm_xg_season_v1`) when finished-match provider fill ≥ **70%**
2. **Standings GF/GA** percentiles (`standings_goals_season_v1`) as automatic fallback

Understat is **not** used for `glpm_team_rating_vectors` A/D/FR. La Liga, Eerste Divisie, and Ekstraklasa are included in the same machinery as EPL / Serie A / Bundesliga / Championship / Eredivisie.

## Rate limit (~2000 entities / hour)

SportMonks Standard/Starter-class plans budget roughly **2000 entities per hour**. Full 8-league expected-xG recovery is multi-hour.

Rules:

- Prefer **preserve-on-reingest** of provider `xg` when schedules/backfill skip `/expected/fixtures`
- Backfill **one season at a time** with `--limit` / `--proxy-only` / `--chunk-size`
- Set `SPORTMONKS_BULK_MODE=1` (default in the backfill script) so 429 waits honor Retry-After up to 1h
- Nightly sync must only enrich **newly finished** or proxy-only rows, not full historical rescans

```bash
# Audit fill (no SportMonks API) — includes xG / PSxG / set-piece provider rates
npm run glpm:audit-sm-xg
npm run glpm:audit-sm-xg -- --season=28083

# Paced Expected recovery (API): team xG + xGoT/PSxG + set/open-play when present
npm run glpm:backfill-sm-expected-xg -- --season=27895 --leagues=384 --proxy-only --limit=40 --chunk-size=20
npm run glpm:backfill-sm-expected-xg -- --season=28083 --refresh-expected --chunk-size=20 --pause-ms=20000

# Overlays (DB only once fill is known)
npm run glpm:import-sm-xg-season-ratings -- --season-id 28083
npm run glpm:import-standings-season-ratings -- --all
```

## Resolution history

### 2026-10-23 (Championship + Eredivisie)

**xG Basic is active.** Earlier FAIL was an ingest-path bug (`include=xGFixture` empty), not a missing add-on.

| Path | Result |
| --- | --- |
| Fixture `include=xGFixture` | Usually **empty** even with xG Basic |
| `GET /football/expected/fixtures` | Returns type **5304** after FT |
| `filters=fixtureIds:…` | **Unreliable** - ingest scans the global feed |

**Ingest:** merges `/expected/fixtures` into `xGFixture` (daily sync + batch).

### 2026-12-09 (unify)

- Router: SM-xG → standings for all `SM_SEASON_2026_27` product seasons
- Re-ingest preserves provider xG when incoming is proxy-only
- EPL cleared 70% fill and applied `sm_xg_season_v1`; other leagues use standings until paced backfill raises fill

Same-day FT may lack xG until SportMonks finishes processing.

### 2026-12-09 (forward collection forever)

Going forward, **all eight product leagues** collect SportMonks team xG (Expected type **5304**) on finished matches and **preserve** it on re-ingest:

- Daily cron (`glpm-sportmonks-daily.yml`): morning, results, and night-refresh phases call `enrichRecentExpectedXg` for recent **proxy-only** finished rows
- Results ingest attaches `/expected/fixtures` with a larger scan page budget
- Schedules cron still skips expected for rate budget; preserve-on-reingest keeps provider xG

**Championship / Eerste Divisie / Ekstraklasa:** historical finished matches may remain shot-proxy until SM publishes 5304 for those fixtures. New finishes from this point are collected and saved forever once SM returns Expected Goals.
