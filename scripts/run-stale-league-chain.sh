#!/usr/bin/env bash
set -uo pipefail
export PATH="/usr/bin:/bin:/usr/sbin:/sbin:/usr/local/bin:/opt/homebrew/bin:$PATH"
cd /Users/danishsamsudin/match-predictor
LOG=/tmp/league-runs/all-stale.log
mkdir -p /tmp/league-runs
{
  echo "CHAIN_START $(date -u +%FT%TZ)"
  for id in 27903 27958 28321 27895; do
    echo "==== START $id $(date -u +%FT%TZ) ===="
    npm run glpm:league-run -- --season-id "$id"
    echo "==== END $id exit=$? $(date -u +%FT%TZ) ===="
  done
  echo "CHAIN_DONE $(date -u +%FT%TZ)"
} >>"$LOG" 2>&1
