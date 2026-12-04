import { describe, expect, it } from "vitest";
import { matchOddsResultFromProplineEvent } from "@/lib/propline/get-match-odds";
import type { PropLineEvent } from "@/lib/propline/types";

describe("matchOddsResultFromProplineEvent", () => {
  it("prefers Toto and fills missing AH from Pinnacle", () => {
    const event: PropLineEvent = {
      id: "evt1",
      sport_key: "soccer_epl",
      commence_time: "2026-12-06T15:00:00Z",
      home_team: "Arsenal",
      away_team: "Chelsea",
      bookmakers: [
        {
          key: "toto",
          title: "TOTO",
          markets: [
            {
              key: "h2h",
              outcomes: [
                { name: "Arsenal", price: -150, price_decimal: 1.67, side: "home" },
                { name: "Draw", price: 260, price_decimal: 3.6, side: "draw" },
                { name: "Chelsea", price: 400, price_decimal: 5, side: "away" },
              ],
            },
            {
              key: "totals",
              outcomes: [
                { name: "Over", price: -110, price_decimal: 1.91, point: 2.5 },
                { name: "Under", price: -110, price_decimal: 1.91, point: 2.5 },
              ],
            },
          ],
        },
        {
          key: "pinnacle",
          title: "Pinnacle",
          markets: [
            {
              key: "spreads",
              outcomes: [
                {
                  name: "Arsenal",
                  price: -105,
                  price_decimal: 1.95,
                  point: -0.5,
                  side: "home",
                },
                {
                  name: "Chelsea",
                  price: -115,
                  price_decimal: 1.87,
                  point: 0.5,
                  side: "away",
                },
              ],
            },
            {
              key: "totals",
              outcomes: [
                // Corrupt-looking Pinnacle totals must not overwrite / fill O/U.
                { name: "Over", price: -110, price_decimal: 2.0, point: 0.5 },
                { name: "Under", price: -110, price_decimal: 2.0, point: 0.5 },
              ],
            },
          ],
        },
      ],
    };

    const result = matchOddsResultFromProplineEvent({
      event,
      sportKey: "soccer_epl",
      fromCache: true,
      creditsUsedThisCall: 0,
      requestsRemaining: 900,
      requestsUsed: 10,
      fetchedAt: "2026-12-02T12:00:00Z",
    });

    expect(result.matched).toBe(true);
    expect(result.sourceByRowId["1x2-home"]).toBe("toto");
    expect(result.bookByRowId["1x2-home"]).toBe("1.67");
    expect(result.sourceByRowId["ou-over-2.5"]).toBe("toto");
    expect(result.bookByRowId["ou-over-2.5"]).toBe("1.91");
    expect(result.sourceByRowId["ah-home--0.5"]).toBe("pinnacle");
    expect(result.bookByRowId["ah-home--0.5"]).toBe("1.95");
    expect(result.bookByRowId["ou-over-0.5"]).toBeUndefined();
  });
});
