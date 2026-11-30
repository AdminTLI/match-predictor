import { NextResponse } from "next/server";
import { getMatchValueOdds } from "@/lib/odds-api/get-match-odds";
import { isSupportedOddsLeague } from "@/lib/odds-api/config";
import { getStoredTotoMatchOdds } from "@/lib/propline/snapshots";

export const dynamic = "force-dynamic";

/**
 * GET /api/odds/value-opportunities
 * ?leagueSmId=&home=&away=&kickoff=optional ISO&matchSmId=optional
 *
 * Prefers persisted TOTO (PropLine) snapshots when matchSmId is set.
 * Otherwise returns Pinnacle/Unibet NL prices. HTML upload remains the
 * manual per-match fallback when neither source has prices.
 */
export async function GET(req: Request) {
  try {
    const { searchParams } = new URL(req.url);
    const leagueSmId = Number(searchParams.get("leagueSmId"));
    const home = searchParams.get("home")?.trim() ?? "";
    const away = searchParams.get("away")?.trim() ?? "";
    const kickoff = searchParams.get("kickoff");
    const includeExtras = searchParams.get("extras") !== "0";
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

    if (!Number.isFinite(leagueSmId) || !isSupportedOddsLeague(leagueSmId)) {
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

    const result = await getMatchValueOdds({
      leagueSmId,
      homeTeamName: home,
      awayTeamName: away,
      kickoffIso: kickoff,
      includeExtras,
    });

    return NextResponse.json(result);
  } catch (err) {
    const message = err instanceof Error ? err.message : "Odds fetch failed";
    const status = message.includes("THE_ODDS_API_KEY")
      ? 503
      : message.includes("Daily odds API limit")
        ? 429
        : 500;
    return NextResponse.json({ error: message }, { status });
  }
}
