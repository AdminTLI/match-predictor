# Weather outcome study

Club predictions do not use weather. This study scores the retired CX weather multipliers offline, and "current" below refers to those retired values.

## Sample

- Regular-season matches with stored predictions: 76
- Chronological train / test: 53 / 23
- Matches with precip/wind features: 76
- Observed-proxy weather rows: 76
- Rain at or above 0.5 mm: 8
- Mean current CX weather multiplier on the sample: 0.9982

Historical Open-Meteo hours, when used as a proxy, are observed weather rather than forecasts issued before kickoff. Stored forecast snapshots are preferred going forward.

## Held-out metrics

| Model | n | xG MAE | xG RMSE | 1X2 log loss | 1X2 Brier |
| --- | --- | --- | --- | --- | --- |
| Current model, weather off | 23 | 0.6021 | 0.7455 | 0.8459 | 0.4831 |
| Current weather features | 23 | 0.6022 | 0.7469 | 0.8459 | 0.4831 |
| Richer kickoff fields | 23 | 0.6022 | 0.7469 | 0.8459 | 0.4831 |

CX mean-preserve largely cancels equal home/away weather multipliers, so this study scores actual outcome metrics rather than waterfall cosmetics.

## League breakdown (current weather features)

- League 384: n=5, log loss 1.1094, Brier 0.6695, xG MAE 0.4078
- League 564: n=6, log loss 0.6947, Brier 0.3767, xG MAE 0.7392
- League 72: n=4, log loss 0.9177, Brier 0.5371, xG MAE 0.6054
- League 8: n=5, log loss 0.8348, Brier 0.4725, xG MAE 0.5933
- League 82: n=3, log loss 0.6320, Brier 0.3308, xG MAE 0.6628

## Recommendation

Weather impact on held-out outcomes is small. Keep current multipliers and do not overweight this variable.


