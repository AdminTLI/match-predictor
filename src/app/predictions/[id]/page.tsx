import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { FeatureLockedPage } from "@/components/billing/FeatureLockedPage";
import { canUsePageFeature, loadPageEntitlements } from "@/lib/billing/page-access";
import { PredictionResultDisplay } from "@/components/PredictionResult";
import { brandPageTitle } from "@/lib/brand";
import { resolvePredictionTeamNames } from "@/lib/prediction/resolve-team-names";
import { tryCreateServiceClient } from "@/lib/supabase";
import { formatKickoffLocal } from "@/lib/utils/kickoff-display";
import { ArrowLeft, Calendar, Clock, MapPin } from "lucide-react";

export const dynamic = "force-dynamic";

async function fetchPrediction(id: string) {
  const supabase = tryCreateServiceClient();
  if (!supabase) return null;
  const { data, error } = await supabase
    .from("predictions")
    .select(
      "id, match_id, home_team_id, away_team_id, city, match_date, home_win_pct, away_win_pct, draw_pct, home_xg, away_xg, estimated_corners, estimated_fouls, estimated_yellow_cards, estimated_red_cards, explanation, inputs_snapshot, entity_type, home_league_id, away_league_id, comparison_mode, analytics_snapshot, wc_match_id, created_at"
    )
    .eq("id", id)
    .maybeSingle();

  if (error || !data) return null;
  return data;
}

export async function generateMetadata({
  params,
}: {
  params: Promise<{ id: string }>;
}): Promise<Metadata> {
  const { id } = await params;
  const data = await fetchPrediction(id).catch(() => null);
  if (!data) {
    return { title: brandPageTitle("Not found", "Prediction") };
  }

  const supabase = tryCreateServiceClient();
  if (!supabase) {
    return { title: brandPageTitle("Prediction", "Prediction") };
  }
  const { homeTeamName, awayTeamName } = await resolvePredictionTeamNames(supabase, {
    id: data.id,
    home_team_id: data.home_team_id,
    away_team_id: data.away_team_id,
    match_id: data.match_id,
    inputs_snapshot: data.inputs_snapshot,
    home_league_id: data.home_league_id,
    away_league_id: data.away_league_id,
  });

  return {
    title: brandPageTitle(`${homeTeamName} vs ${awayTeamName}`, "Prediction"),
  };
}

export default async function PredictionDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  const entitlements = await loadPageEntitlements();
  if (!canUsePageFeature(entitlements, "allowHistory")) {
    return (
      <FeatureLockedPage
        title="Prediction History"
        featureTitle="Prediction history is on Oracle"
        body="Upgrade to Oracle to review prediction history and match detail cards."
      />
    );
  }
  const data = await fetchPrediction(id).catch(() => null);

  if (!data) {
    notFound();
  }

  const supabase = tryCreateServiceClient();
  if (!supabase) {
    notFound();
  }
  const { homeTeamName, awayTeamName } = await resolvePredictionTeamNames(supabase, {
    id: data.id,
    home_team_id: data.home_team_id,
    away_team_id: data.away_team_id,
    match_id: data.match_id,
    inputs_snapshot: data.inputs_snapshot,
    home_league_id: data.home_league_id,
    away_league_id: data.away_league_id,
  });

  return (
    <div className="mx-auto max-w-6xl px-4 py-6 sm:px-6 sm:py-10">
      <Link
        href="/predictions"
        className="liquid-glass-pill mb-6 inline-flex items-center gap-2 rounded-2xl px-4 py-2 text-sm font-semibold text-slate-600 transition hover:text-slate-900 sm:mb-8 dark:text-slate-400 dark:hover:text-white"
      >
        <ArrowLeft className="h-4 w-4" />
        Back to history
      </Link>

      <div className="liquid-glass-panel mb-8 min-w-0 overflow-hidden rounded-2xl p-4 sm:rounded-[2rem] sm:p-8">
        <p className="page-hero-eyebrow text-[10px] font-bold uppercase tracking-widest text-indigo-600 dark:text-cyan-400">
          Match detail
        </p>
        <h1 className="hero-title-glow mt-2 break-words text-2xl font-extrabold tracking-tighter sm:text-4xl">
          {homeTeamName}{" "}
          <span className="font-medium text-slate-400 dark:text-slate-600">vs</span>{" "}
          {awayTeamName}
        </h1>
        <div className="mt-4 flex flex-wrap items-center gap-4 text-sm text-slate-500 dark:text-slate-400">
          <span className="flex items-center gap-1.5">
            <MapPin className="h-4 w-4" />
            {data.city}
          </span>
          <span className="flex items-center gap-1.5">
            <Calendar className="h-4 w-4" />
            Kickoff {formatKickoffLocal(data.match_date)}
          </span>
          <span className="flex items-center gap-1.5">
            <Clock className="h-4 w-4" />
            Predicted {formatKickoffLocal(data.created_at)}
          </span>
          {data.match_id > 0 ? (
            <span className="text-xs uppercase tracking-wide">Fixture #{data.match_id}</span>
          ) : null}
        </div>
      </div>

      <PredictionResultDisplay
        result={data}
        homeTeamName={homeTeamName}
        awayTeamName={awayTeamName}
      />
    </div>
  );
}
