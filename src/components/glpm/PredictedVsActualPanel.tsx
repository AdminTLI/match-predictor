"use client";

import {
  favoriteFromPrediction,
  settleScoreMarkets,
} from "@/lib/glpm/live-scores/settle-markets";
import type { LiveScoreMatch } from "@/lib/glpm/live-scores/types";

function pctLabel(p: number): string {
  if (!Number.isFinite(p)) return "-";
  return `${(p * 100).toFixed(0)}%`;
}

function fmtNum(value: number | null | undefined, digits = 0): string {
  if (value == null || !Number.isFinite(value)) return "-";
  return digits > 0 ? value.toFixed(digits) : String(Math.round(value));
}

function sidePair(
  home: number | null | undefined,
  away: number | null | undefined,
  digits = 0
): string {
  if (
    (home == null || !Number.isFinite(home)) &&
    (away == null || !Number.isFinite(away))
  ) {
    return "-";
  }
  return `${fmtNum(home, digits)} - ${fmtNum(away, digits)}`;
}

function resultLabel(result: "H" | "D" | "A"): string {
  if (result === "H") return "Home";
  if (result === "A") return "Away";
  return "Draw";
}

function hitClass(hit?: boolean | null): string {
  if (hit === true) return "text-emerald-700 dark:text-emerald-300";
  if (hit === false) return "text-rose-700 dark:text-rose-300";
  return "text-foreground";
}

function StripRow({
  label,
  left,
  right,
  rightClassName,
}: {
  label: string;
  left: string;
  right: string;
  rightClassName?: string;
}) {
  return (
    <div className="grid grid-cols-[1fr_auto_1fr] items-center gap-3 text-xs">
      <span className="text-right font-semibold tabular-nums text-foreground">{left}</span>
      <span className="min-w-[5.75rem] text-center text-[11px] text-muted">{label}</span>
      <span
        className={`text-left font-semibold tabular-nums ${rightClassName ?? "text-foreground"}`}
      >
        {right}
      </span>
    </div>
  );
}

function SectionHeading({ title }: { title: string }) {
  return (
    <p className="mb-2 text-center text-[11px] font-semibold uppercase tracking-wide text-muted">
      {title}
    </p>
  );
}

function ColumnHints() {
  return (
    <div className="mb-1.5 grid grid-cols-[1fr_auto_1fr] items-center gap-3 text-[10px] font-semibold uppercase tracking-wide text-muted-subtle">
      <span className="text-right">Predicted</span>
      <span className="min-w-[5.75rem]" aria-hidden />
      <span className="text-left">Actual</span>
    </div>
  );
}

export function PredictedVsActualPanel({
  match,
  marketsOnly = false,
  score90,
}: {
  match: LiveScoreMatch;
  /** National team games have no predicted corners, cards or shots to compare. */
  marketsOnly?: boolean;
  /** Score after normal time, for games that went to extra time. */
  score90?: { home: number; away: number } | null;
}) {
  const score = score90 ?? { home: match.homeScore, away: match.awayScore };
  const settled = settleScoreMarkets(score.home, score.away);
  const prediction = match.prediction ?? null;
  const home = match.actualHomeStats ?? null;
  const away = match.actualAwayStats ?? null;
  const predHome = match.predictedHomeStats ?? null;
  const predAway = match.predictedAwayStats ?? null;

  const favorite = prediction
    ? favoriteFromPrediction({
        homeWin: prediction.homeWin,
        draw: prediction.draw,
        awayWin: prediction.awayWin,
      })
    : null;
  const overHit = prediction ? prediction.over25 >= 0.5 === settled.over25 : null;
  const bttsHit = prediction && Number.isFinite(prediction.bttsYes) ? prediction.bttsYes >= 0.5 === settled.btts : null;
  const resultHit = favorite != null ? favorite === settled.result : null;

  const hasPredictedStats = !marketsOnly && Boolean(predHome || predAway || home || away);

  return (
    <div className="space-y-6">
      <section>
        <SectionHeading title="Predicted vs actual" />

        {!prediction ? (
          <p className="py-1 text-center text-xs text-muted">
            No pre-match prediction locked for this fixture.
          </p>
        ) : (
          <>
            {match.predictionSource === "live" ? (
              <p className="mb-2 text-center text-[11px] text-muted">
                Locked snapshot was collapsed. Showing reconstructed model markets.
              </p>
            ) : null}
            {score90 ? (
              <p className="mb-2 text-center text-[11px] text-muted">
                Our predictions cover 90 minutes, so results are judged on the {score.home}-
                {score.away} score at that point.
              </p>
            ) : null}
            <ColumnHints />
            <div className="space-y-1.5">
              <StripRow
                label="1X2"
                left={`${pctLabel(prediction.homeWin)} / ${pctLabel(prediction.draw)} / ${pctLabel(prediction.awayWin)}`}
                right={`${resultLabel(settled.result)} · ${score.home}-${score.away}`}
                rightClassName={hitClass(resultHit)}
              />
              <StripRow
                label="xG"
                left={`${prediction.homeXg.toFixed(2)} - ${prediction.awayXg.toFixed(2)}`}
                right={sidePair(home?.xg, away?.xg, 2)}
              />
              <StripRow
                label="Over 2.5"
                left={pctLabel(prediction.over25)}
                right={settled.over25 ? "Over" : "Under"}
                rightClassName={hitClass(overHit)}
              />
              <StripRow
                label="BTTS"
                left={pctLabel(prediction.bttsYes)}
                right={settled.btts ? "Yes" : "No"}
                rightClassName={hitClass(bttsHit)}
              />
            </div>
          </>
        )}
      </section>

      {hasPredictedStats ? (
        <section>
          <SectionHeading title="Predicted stats" />
          <ColumnHints />
          <div className="space-y-1.5">
            <StripRow
              label="Corners"
              left={sidePair(predHome?.corners, predAway?.corners, 1)}
              right={sidePair(home?.corners, away?.corners)}
            />
            <StripRow
              label="Yellow cards"
              left={sidePair(predHome?.yellowCards, predAway?.yellowCards, 1)}
              right={sidePair(home?.yellowCards, away?.yellowCards)}
            />
            <StripRow
              label="Red cards"
              left={sidePair(predHome?.redCards, predAway?.redCards, 1)}
              right={sidePair(home?.redCards, away?.redCards)}
            />
            <StripRow
              label="Shots"
              left={sidePair(predHome?.shots, predAway?.shots, 1)}
              right={sidePair(home?.shots, away?.shots)}
            />
            <StripRow
              label="Shots on target"
              left={sidePair(predHome?.shotsOnTarget, predAway?.shotsOnTarget, 1)}
              right={sidePair(home?.shotsOnTarget, away?.shotsOnTarget)}
            />
            <StripRow
              label="Possession %"
              left={sidePair(predHome?.possession, predAway?.possession, 0)}
              right={sidePair(home?.possession, away?.possession)}
            />
          </div>
        </section>
      ) : null}
    </div>
  );
}
