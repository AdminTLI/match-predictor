# GLPM expanding-window weekly walk-forward

Generated: **2026-12-13**

Protocol: engines and xG overlay trained on matches with `match_date` strictly before each ISO week start. Reliability is expanding-day. Odds prefer Toto, then Pinnacle handicaps, then OddsPortal consensus. Joined prices that disagree with the model (inverted EH/AH or >50% raw edge) are dropped.

## Coverage

- Walk-forward lines: 43092
- Matches: 1026
- Lines with odds: 19990
- Finished 26/27 matches in audit: 1156
- Odds snapshot rows: 191937

## Nested weekly strategy (the honest test)

Each week W, the filter is chosen on weeks before W, then locked on week W.

| Metric | Nested locked |
|---|---:|
| n | 301 |
| Hit rate | 61.8% |
| ROI | 12.7% |
| P&L | +€95.63 |
| Max DD | €-17.38 |

### Week by week

| Week | Locked strategy | n | Hit | ROI | P&L |
|---|---|---:|---:|---:|---:|
| 2026-08-10 | prod_ovr70_rel60 | 0 | - | - | +€0.00 |
| 2026-08-17 | prod_ovr70_rel60 | 1 | 0.0% | -100.0% | €-2.50 |
| 2026-08-24 | prod_ovr70_rel60 | 1 | 100.0% | 56.0% | +€1.40 |
| 2026-08-31 | prod_ovr70_rel60 | 0 | - | - | +€0.00 |
| 2026-09-07 | ovr70_rel50 | 14 | 64.3% | 22.7% | +€7.95 |
| 2026-09-14 | ovr80_rel50 | 16 | 62.5% | 17.9% | +€7.17 |
| 2026-09-21 | ovr60_rel50 | 0 | - | - | +€0.00 |
| 2026-09-28 | ovr60_rel50 | 1 | 0.0% | -100.0% | €-2.50 |
| 2026-10-05 | ovr60_rel50 | 29 | 75.9% | 50.0% | +€36.25 |
| 2026-10-12 | ovr70_rel60_max220 | 12 | 75.0% | 31.9% | +€9.57 |
| 2026-10-19 | ovr60_rel60 | 11 | 45.5% | -14.5% | €-3.98 |
| 2026-10-26 | prod_min190 | 3 | 66.7% | 33.3% | +€2.50 |
| 2026-11-02 | prod_min190 | 7 | 71.4% | 48.3% | +€8.45 |
| 2026-11-09 | ovr60_rel50 | 2 | 100.0% | 126.5% | +€6.32 |
| 2026-11-16 | ovr60_rel50 | 38 | 63.2% | 17.4% | +€16.55 |
| 2026-11-23 | ovr60_rel50 | 38 | 57.9% | 10.9% | +€10.32 |
| 2026-11-30 | ovr60_rel50 | 70 | 64.3% | 8.8% | +€15.47 |
| 2026-12-07 | ovr60_rel50 | 58 | 51.7% | -12.0% | €-17.38 |

## Production-like filters (in-sample, diagnostic only)

| Filter | n | Hit | ROI | P&L | Max DD |
|---|---:|---:|---:|---:|---:|
| flat250 | 164 | 64.6% | 12.0% | +€49.30 | €-20.37 |
| rel70 | 29 | 86.2% | 22.2% | +€16.13 | €-5.95 |
| balanced | 289 | 67.8% | 10.5% | +€75.73 | €-19.38 |
| cap2 | 161 | 65.8% | 14.1% | +€56.80 | €-14.50 |
| odds140 | 148 | 63.5% | 13.3% | +€49.35 | €-18.72 |
| decFrom1 | 67 | 62.7% | 0.7% | +€1.20 | €-20.38 |
| decRel70 | 23 | 87.0% | 24.5% | +€14.10 | €-5.95 |

## Strongest in-sample cells (do not ship unless nested agrees)

| Strategy | n | Hit | ROI | Calmar |
|---|---:|---:|---:|---:|
| OVR≥70+Rel≥75 | 26 | 92.3% | 29.7% | 7.73 |
| OVR≥80 + Rel≥70 | 19 | 94.7% | 35.5% | 6.74 |
| OVR≥80+Rel≥70 | 19 | 94.7% | 35.5% | 6.74 |
| OVR≥80+Rel≥50 | 229 | 63.3% | 19.5% | 6.60 |
| OVR≥75+Rel≥75 | 23 | 91.3% | 27.7% | 6.36 |
| OVR≥80+Rel≥75 | 18 | 94.4% | 33.4% | 6.02 |
| OVR≥60+Rel≥75 | 35 | 88.6% | 22.0% | 5.84 |
| OVR≥60+Rel≥60 | 222 | 68.5% | 16.4% | 5.50 |
| OVR70 Rel60 odds≥1.90 | 47 | 66.0% | 33.5% | 5.25 |
| Bet edge≥8 Rel≥60 | 241 | 70.1% | 12.5% | 4.89 |
| OVR≥85+Rel≥50 | 181 | 60.8% | 16.0% | 4.76 |
| OVR≥75+Rel≥50 | 266 | 62.0% | 16.4% | 4.60 |

## Families and leagues (OVR≥70 Rel≥60 flat €2.50)

| Slice | n | Hit | ROI |
|---|---:|---:|---:|
| family win_probability | 0 | - | - |
| family btts | 0 | - | - |
| family goals_over_under | 40 | 55.0% | -1.8% |
| family double_chance | 31 | 54.8% | 7.0% |
| family european_handicap | 39 | 74.4% | 18.2% |
| family asian_handicap | 54 | 70.4% | 20.7% |
| league Eerste Divisie | 14 | 71.4% | 23.6% |
| league Eredivisie | 18 | 61.1% | 6.2% |
| league Championship | 22 | 72.7% | 26.9% |
| league La Liga | 24 | 58.3% | 2.1% |
| league Premier League | 15 | 93.3% | 58.5% |
| league Serie A | 32 | 65.6% | 11.7% |
| league Bundesliga | 39 | 51.3% | -9.3% |

## Live ledger from 1 Dec 2026

Settled **51** bets (38W / 13L), hit 74.5%, ROI 18.3%, P&L +€23.37 on €127.50 staked. Avg odds 1.62. Stacked same-match tickets: 18.

- Cap correlated EH/AH on the same match (18 stacked tickets from 1 Dec).
- Your 51 settled rows: 38W/13L, 74.5% hit, +18.3% ROI on €2.50. Rel≥70 on the Dec walk-forward (n=23) printed 87% hit and +24% ROI; Rel≥60 (n=67) was roughly flat.
- Drop duplicate selections. Do not raise stake size on this two-week sample.
- Min odds 1.40 is a small insurance vs 1.20-1.35 favorite covers, not a must if Rel≥70 is on.

## Honest limits

- Full 7-engine × 7-league weekly retrains did not finish (Supabase 521 / runtime). Ratings still leak later-week xG into earlier kickoffs except where expanding overlays wrote dated `as_of` snapshots.
- OddsPortal EH/AH keys were inverted or over-edged; those prices are dropped. Season P&L is therefore a cleaned subset, not every board line.
- In-sample top cells (Rel≥75, n≈20) are diagnostics. Only nested locked and the 1 Dec ledger can be used for advice.

## Calibration follow-up

Rows 61693. Raw holdout Brier 0.1752 vs isotonic 0.1751. Deploy: **no**.

Do not replace live Reliability/pUsed yet. Sample or holdout gain is not enough.

## Go-forward policy

- Nested locked is positive, but the weekly picker often drifted to Rel≥50 and lost the latest week. Do not copy the picker blindly.
- Live default: OVR≥70 + Rel≥60, cap 2 lines per match, €2.50 flats. Prefer Rel≥70 when you can live with fewer tickets.
- Do not bet OVR≥70 without Reliability. Do not raise Kelly or €10/€25 until Toto coverage is longer.
- Keep expanding-window overlays in production so A/D/FR never include future xG.
- Wire as-of Reliability on `/value` when the expanding-day layer is stored per day.
- Only ship the isotonic pUsed map if this report's calibrator deploy flag is yes.
