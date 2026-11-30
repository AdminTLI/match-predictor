import { describe, expect, it } from "vitest";
import { mapPropLineEventToTotoVoRows } from "@/lib/propline/map-toto-to-vo";
import type { PropLineEvent } from "@/lib/propline/types";

describe("mapPropLineEventToTotoVoRows", () => {
  it("maps h2h, btts, totals, and spreads from Toto", () => {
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
              key: "both_teams_to_score",
              outcomes: [
                { name: "Yes", price: -120, price_decimal: 1.83 },
                { name: "No", price: 100, price_decimal: 2 },
              ],
            },
            {
              key: "totals",
              outcomes: [
                { name: "Over", price: -110, price_decimal: 1.91, point: 2.5 },
                { name: "Under", price: -110, price_decimal: 1.91, point: 2.5 },
              ],
            },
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
              key: "double_chance",
              outcomes: [
                { name: "1X", price: -300, price_decimal: 1.33 },
                { name: "12", price: -250, price_decimal: 1.4 },
                { name: "X2", price: 110, price_decimal: 2.1 },
              ],
            },
          ],
        },
      ],
    };

    const rows = mapPropLineEventToTotoVoRows(event);
    const byId = Object.fromEntries(rows.map((r) => [r.rowId, r.price]));

    expect(byId["1x2-home"]).toBe(1.67);
    expect(byId["1x2-draw"]).toBe(3.6);
    expect(byId["1x2-away"]).toBe(5);
    expect(byId["btts-yes"]).toBe(1.83);
    expect(byId["ou-over-2.5"]).toBe(1.91);
    expect(byId["ah-home--0.5"]).toBe(1.95);
    expect(byId["dc-1x"]).toBe(1.33);
  });

  it("returns empty when Toto book is absent", () => {
    const event: PropLineEvent = {
      id: "evt2",
      sport_key: "soccer_epl",
      commence_time: "2026-12-06T15:00:00Z",
      home_team: "A",
      away_team: "B",
      bookmakers: [],
    };
    expect(mapPropLineEventToTotoVoRows(event)).toEqual([]);
  });
});
