#!/usr/bin/env bash
set -uo pipefail
export PATH="/usr/bin:/bin:/usr/sbin:/sbin:/usr/local/bin:/opt/homebrew/bin:$PATH"
cd /Users/danishsamsudin/match-predictor
LOG=/tmp/league-runs/backtest-calibrate.log
mkdir -p /tmp/league-runs
{
  echo "CAL_START $(date -u +%FT%TZ)"
  npm run glpm:evaluate-markets
  npm run glpm:calibrate-market-models
  npm run glpm:calibrate-confidence
  npm run glpm:calibrate-sharp-shrink
  npm run glpm:reliability-baseline
  npm run glpm:calibrate-score-grids-all
  for id in 28083 27903 27958 28321 27895 27965 28037 27919; do
    echo "==== VALIDATE $id ===="
    npm run glpm:validate -- --season-id "$id" || echo "validate $id failed=$?"
  done
  echo "CAL_DONE $(date -u +%FT%TZ)"
} >>"$LOG" 2>&1
