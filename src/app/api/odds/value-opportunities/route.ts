import { NextResponse } from "next/server";
import { getMatchProplineOdds } from "@/lib/propline/get-match-odds";
import { proplineSportForLeagueSmId } from "@/lib/propline/config";
import { getStoredTotoMatchOdds } from "@/lib/propline/snapshots";

export const dynamic = "force-dynamic";

/**
 * GET /api/odds/value-opportunities
 * ?leagueSmId=&home=&away=&kickoff=optional ISO&matchSmId=optional
 *
 * Same PropLine board as /value: Toto primary, Pinnacle AH/EH fill.
 * Prefers glpm_odds_snapshots (0 credits). On miss, loads the league slate
 * via PropLine (api_cache + soft daily limit), archives into the DB, then
 * returns the matched fixture. HTML upload remains the manual fallback.
 */
export async function GET(req: Request) {
  try {
    const { searchParams } = new URL(req.url);
    const leagueSmIdRaw = searchParams.get("leagueSmId");
    const leagueSmId =
      leagueSmIdRaw != null && leagueSmIdRaw !== ""
        ? Number(leagueSmIdRaw)
        : null;
    const home = searchParams.get("home")?.trim() ?? "";
    const away = searchParams.get("away")?.trim() ?? "";
    const kickoff = searchParams.get("kickoff");
    const matchSmIdRaw = searchParams.get("matchSmId");
    const matchSmId =
      matchSmIdRaw != null && matchSmIdRaw !== ""
        ? Number(matchSmIdRaw)
        : null;

    if (
      matchSmId != null &&
      Number.isFinite(matchSmId) &&
      matchSmId > 0
    ) {
      const toto = await getStoredTotoMatchOdds(matchSmId);
      if (toto) {
        return NextResponse.json(toto);
      }
    }

    const leagueOk =
      leagueSmId != null &&
      Number.isFinite(leagueSmId) &&
      proplineSportForLeagueSmId(leagueSmId) != null;

    if (
      !leagueOk &&
      !(matchSmId != null && Number.isFinite(matchSmId) && matchSmId > 0)
    ) {
      return NextResponse.json(
        {
          error:
            "leagueSmId must be one of our five leagues (Premier League, Eredivisie, Bundesliga, Serie A, Championship).",
        },
        { status: 400 }
      );
    }
    if (!home || !away) {
      return NextResponse.json(
        { error: "home and away team names are required" },
        { status: 400 }
      );
    }

    const result = await getMatchProplineOdds({
      leagueSmId: leagueOk ? leagueSmId : null,
      homeTeamName: home,
      awayTeamName: away,
      kickoffIso: kickoff,
      matchSmId,
    });

    // After a live/cached PropLine fetch, prefer the DB-shaped payload when
    // the fixture id is known (same merge path as /value).
    if (
      matchSmId != null &&
      Number.isFinite(matchSmId) &&
      matchSmId > 0 &&
      result.matched
    ) {
      const stored = await getStoredTotoMatchOdds(matchSmId);
      if (stored) {
        return NextResponse.json({
          ...stored,
          creditsUsedThisCall: result.creditsUsedThisCall,
          requestsRemaining: result.requestsRemaining,
          requestsUsed: result.requestsUsed,
          fromCache: result.fromCache && stored.fromCache,
        });
      }
    }

    return NextResponse.json(result);
  } catch (err) {
    const message = err instanceof Error ? err.message : "Odds fetch failed";
    const status = message.includes("PROPLINE_API_KEY")
      ? 503
      : message.includes("Daily propline API limit")
        ? 429
        : 500;
    return NextResponse.json({ error: message }, { status });
  }
}
