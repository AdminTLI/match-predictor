import { describe, expect, it } from "vitest";
import {
  mapPropLineEventToPinnacleCoreRows,
  mapPropLineEventToPinnacleHandicapRows,
  mapPropLineEventToTotoVoRows,
  mergePropLineEventBoardRows,
} from "@/lib/propline/map-toto-to-vo";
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
                { name: "Over", price: -435, point: 1.5 },
                { name: "Under", price: 300, point: 1.5 },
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
                { name: "Arsenal/Draw", price: -300, price_decimal: 1.33 },
                {
                  name: "Arsenal/Chelsea",
                  price: -250,
                  price_decimal: 1.4,
                },
                { name: "Chelsea/Draw", price: 110, price_decimal: 2.1 },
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
    expect(byId["ou-over-1.5"]).toBeCloseTo(1.23, 2);
    expect(byId["ou-under-1.5"]).toBe(4);
    expect(byId["ou-over-2.5"]).toBe(1.91);
    expect(byId["ou-under-2.5"]).toBe(1.91);
    expect(byId["ah-home--0.5"]).toBe(1.95);
    expect(byId["dc-1x"]).toBe(1.33);
    expect(byId["dc-12"]).toBe(1.4);
    expect(byId["dc-x2"]).toBe(2.1);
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

  it("keeps plausible Toto Over 0.5 and rejects near-even junk", () => {
    const event: PropLineEvent = {
      id: "evt2b",
      sport_key: "soccer_epl",
      commence_time: "2026-12-02T19:30:00Z",
      home_team: "Liverpool",
      away_team: "Sunderland",
      bookmakers: [
        {
          key: "toto",
          title: "TOTO",
          markets: [
            {
              key: "totals",
              outcomes: [
                { name: "Over", price: -3333, price_decimal: 1.03, point: 0.5 },
                { name: "Under", price: 1100, price_decimal: 12, point: 0.5 },
              ],
            },
          ],
        },
      ],
    };
    const good = Object.fromEntries(
      mapPropLineEventToTotoVoRows(event).map((r) => [r.rowId, r.price])
    );
    expect(good["ou-over-0.5"]).toBe(1.03);
    expect(good["ou-under-0.5"]).toBe(12);

    const junk: PropLineEvent = {
      ...event,
      bookmakers: [
        {
          key: "toto",
          title: "TOTO",
          markets: [
            {
              key: "totals",
              outcomes: [
                { name: "Over", price: -112, point: 0.5 },
                { name: "Under", price: -108, point: 0.5 },
              ],
            },
          ],
        },
      ],
    };
    expect(mapPropLineEventToTotoVoRows(junk)).toEqual([]);
  });

  it("maps team totals from market.team", () => {
    const event: PropLineEvent = {
      id: "evt-tt",
      sport_key: "soccer_epl",
      commence_time: "2026-12-06T15:00:00Z",
      home_team: "Arsenal",
      away_team: "Chelsea",
      bookmakers: [
        {
          key: "pinnacle",
          title: "Pinnacle",
          markets: [
            {
              key: "totals",
              team: "Arsenal",
              outcomes: [
                { name: "Over", price_decimal: 1.45, price: -222, point: 1.5 },
                { name: "Under", price_decimal: 2.7, price: 170, point: 1.5 },
              ],
            },
            {
              key: "totals",
              team: "Chelsea",
              outcomes: [
                { name: "Over", price_decimal: 2.1, price: 110, point: 0.5 },
                { name: "Under", price_decimal: 1.72, price: -139, point: 0.5 },
              ],
            },
            {
              key: "totals",
              outcomes: [
                { name: "Over", price_decimal: 1.91, price: -110, point: 2.5 },
                { name: "Under", price_decimal: 1.91, price: -110, point: 2.5 },
              ],
            },
          ],
        },
      ],
    };
    const byId = Object.fromEntries(
      mapPropLineEventToPinnacleCoreRows(event).map((r) => [r.rowId, r.price])
    );
    expect(byId["tt-home-over-1.5"]).toBe(1.45);
    expect(byId["tt-home-under-1.5"]).toBe(2.7);
    expect(byId["tt-away-over-0.5"]).toBe(2.1);
    expect(byId["ou-over-2.5"]).toBe(1.91);
    expect(byId["ou-over-1.5"]).toBeUndefined();
  });

  it("maps short double-chance labels such as Draw Or Den Bosch", () => {
    const event: PropLineEvent = {
      id: "evt-dc",
      sport_key: "soccer_netherlands_eerste_divisie",
      commence_time: "2026-12-07T19:00:00Z",
      home_team: "FC Den Bosch",
      away_team: "Vitesse Arnhem",
      bookmakers: [
        {
          key: "pinnacle",
          title: "Pinnacle",
          markets: [
            {
              key: "double_chance",
              outcomes: [
                { name: "Draw Or Den Bosch", price_decimal: 1.4, price: -250 },
                {
                  name: "Den Bosch Or Vitesse",
                  price_decimal: 1.28,
                  price: -357,
                },
                { name: "Draw Or Vitesse", price_decimal: 1.55, price: -182 },
              ],
            },
          ],
        },
      ],
    };
    const byId = Object.fromEntries(
      mapPropLineEventToPinnacleCoreRows(event).map((r) => [r.rowId, r.price])
    );
    expect(byId["dc-1x"]).toBe(1.4);
    expect(byId["dc-12"]).toBe(1.28);
    expect(byId["dc-x2"]).toBe(1.55);
  });
});

describe("mergePropLineEventBoardRows", () => {
  it("fills missing team totals and shots from later books", () => {
    const event: PropLineEvent = {
      id: "evt-fill",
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
                { name: "Arsenal", price_decimal: 1.67, price: -150, side: "home" },
                { name: "Draw", price_decimal: 3.6, price: 260, side: "draw" },
                { name: "Chelsea", price_decimal: 5, price: 400, side: "away" },
              ],
            },
          ],
        },
        {
          key: "pinnacle",
          title: "Pinnacle",
          markets: [
            {
              key: "totals",
              team: "Arsenal",
              outcomes: [
                { name: "Over", price_decimal: 1.5, price: -200, point: 1.5 },
                { name: "Under", price_decimal: 2.55, price: 155, point: 1.5 },
              ],
            },
          ],
        },
        {
          key: "hardrock",
          title: "Hard Rock",
          markets: [
            {
              key: "total_shots",
              outcomes: [
                { name: "Over", price_decimal: 1.87, price: -115, point: 22.5 },
                { name: "Under", price_decimal: 1.91, price: -110, point: 22.5 },
              ],
            },
          ],
        },
      ],
    };
    const rows = mergePropLineEventBoardRows(event);
    const byId = Object.fromEntries(rows.map((r) => [r.rowId, r]));
    expect(byId["1x2-home"]?.book).toBe("toto");
    expect(byId["tt-home-over-1.5"]?.book).toBe("pinnacle");
    expect(byId["tt-home-over-1.5"]?.price).toBe(1.5);
    expect(byId["shots-over-22.5"]?.book).toBe("hardrock");
    expect(byId["shots-under-22.5"]?.price).toBe(1.91);
  });
});

describe("mapPropLineEventToPinnacleHandicapRows", () => {
  it("maps AH and EH from Pinnacle with team names and sides", () => {
    const event: PropLineEvent = {
      id: "evt3",
      sport_key: "soccer_epl",
      commence_time: "2026-12-06T15:00:00Z",
      home_team: "Liverpool",
      away_team: "Sunderland",
      bookmakers: [
        {
          key: "pinnacle",
          title: "Pinnacle",
          markets: [
            {
              key: "spreads",
              outcomes: [
                {
                  name: "Liverpool",
                  price: -110,
                  point: -0.5,
                  side: "home",
                },
                {
                  name: "Sunderland",
                  price: 100,
                  point: 0.5,
                  side: "away",
                },
              ],
            },
            {
              key: "european_handicap",
              outcomes: [
                {
                  name: "Liverpool",
                  price: -114,
                  point: -1,
                  side: "home",
                },
                {
                  name: "Draw",
                  price: 311,
                  point: -1,
                  side: "draw",
                },
                {
                  name: "Sunderland",
                  price: 279,
                  point: -1,
                  side: "away",
                },
              ],
            },
            {
              key: "european_handicap",
              outcomes: [
                {
                  name: "Liverpool",
                  price: 150,
                  point: 1,
                  side: "home",
                },
                {
                  name: "Draw",
                  price: 320,
                  point: 1,
                  side: "draw",
                },
                {
                  name: "Sunderland",
                  price: -130,
                  point: 1,
                  side: "away",
                },
              ],
            },
            {
              key: "totals",
              outcomes: [
                // Corrupt PropLine 0.5 totals (near even) must never gap-fill.
                { name: "Over", price: -110, point: 0.5 },
                { name: "Under", price: 100, point: 0.5 },
                { name: "Over", price: 170, point: 3.5 },
                { name: "Under", price: -195, point: 3.5 },
              ],
            },
            {
              key: "double_chance",
              outcomes: [
                { name: "Draw Or Liverpool", price: -400 },
                { name: "Liverpool Or Sunderland", price: -350 },
                { name: "Draw Or Sunderland", price: 120 },
              ],
            },
          ],
        },
      ],
    };

    const rows = mapPropLineEventToPinnacleHandicapRows(event);
    const byId = Object.fromEntries(rows.map((r) => [r.rowId, r.price]));

    expect(byId["ah-home--0.5"]).toBeCloseTo(1.91, 2);
    expect(byId["ah-away--0.5"]).toBe(2);
    expect(byId["eh--1-h"]).toBeCloseTo(1.88, 2);
    expect(byId["eh--1-d"]).toBeCloseTo(4.11, 2);
    expect(byId["eh--1-a"]).toBeCloseTo(3.79, 2);
    expect(byId["eh-1-h"]).toBe(2.5);
    expect(byId["eh-1-d"]).toBeCloseTo(4.2, 2);
    expect(byId["eh-1-a"]).toBeCloseTo(1.77, 2);
    expect(byId["ou-over-0.5"]).toBeUndefined();
    expect(byId["ou-under-3.5"]).toBeUndefined();
    expect(byId["dc-1x"]).toBeCloseTo(1.25, 2);
    expect(byId["dc-x2"]).toBeCloseTo(2.2, 2);
  });

  it("ignores Toto-only events", () => {
    const event: PropLineEvent = {
      id: "evt4",
      sport_key: "soccer_epl",
      commence_time: "2026-12-06T15:00:00Z",
      home_team: "A",
      away_team: "B",
      bookmakers: [
        {
          key: "toto",
          title: "TOTO",
          markets: [
            {
              key: "h2h",
              outcomes: [{ name: "A", price: -150, price_decimal: 1.67 }],
            },
          ],
        },
      ],
    };
    expect(mapPropLineEventToPinnacleHandicapRows(event)).toEqual([]);
  });
});

describe("mapPropLineEventToPinnacleCoreRows", () => {
  it("maps h2h and skips corrupt even-money 0.5 totals", () => {
    const event: PropLineEvent = {
      id: "evt5",
      sport_key: "soccer_netherlands_eerste_divisie",
      commence_time: "2026-12-07T19:00:00Z",
      home_team: "Jong Ajax",
      away_team: "MVV Maastricht",
      bookmakers: [
        {
          key: "pinnacle",
          title: "Pinnacle",
          markets: [
            {
              key: "h2h",
              outcomes: [
                { name: "Jong Ajax", price: -120, price_decimal: 1.83 },
                { name: "Draw", price: 240, price_decimal: 3.4 },
                { name: "MVV Maastricht", price: 220, price_decimal: 3.2 },
              ],
            },
            {
              key: "totals",
              outcomes: [
                { name: "Over", price: -110, point: 0.5 },
                { name: "Under", price: 100, point: 0.5 },
              ],
            },
            {
              key: "totals",
              outcomes: [
                { name: "Over", price: -130, point: 2.5, price_decimal: 1.77 },
                { name: "Under", price: 110, point: 2.5, price_decimal: 2.1 },
              ],
            },
            {
              key: "both_teams_to_score",
              outcomes: [
                { name: "Yes", price: -115, price_decimal: 1.87 },
                { name: "No", price: -105, price_decimal: 1.95 },
              ],
            },
          ],
        },
      ],
    };

    const rows = mapPropLineEventToPinnacleCoreRows(event);
    const byId = Object.fromEntries(rows.map((r) => [r.rowId, r.price]));
    expect(byId["1x2-home"]).toBeCloseTo(1.83, 2);
    expect(byId["1x2-draw"]).toBeCloseTo(3.4, 2);
    expect(byId["1x2-away"]).toBeCloseTo(3.2, 2);
    expect(byId["btts-yes"]).toBeCloseTo(1.87, 2);
    expect(byId["ou-over-0.5"]).toBeUndefined();
    expect(byId["ou-over-2.5"]).toBeCloseTo(1.77, 2);
  });

  it("picks full-game Over 1.5 among PropLine duplicate totals", () => {
    // Shape mirrored from PropLine Pinnacle for FC Dordrecht v Vitesse:
    // inverted/junk 1.5 markets arrive first; real match Over ~1.27 last.
    const event: PropLineEvent = {
      id: "evt6",
      sport_key: "soccer_netherlands_eerste_divisie",
      commence_time: "2026-12-07T19:00:00Z",
      home_team: "FC Dordrecht",
      away_team: "Vitesse Arnhem",
      bookmakers: [
        {
          key: "pinnacle",
          title: "Pinnacle",
          markets: [
            {
              key: "totals",
              outcomes: [
                { name: "Over", price: -110, point: 2.5 },
                { name: "Under", price: -108, point: 2.5 },
              ],
            },
            {
              key: "totals",
              outcomes: [
                { name: "Over", price: 149, point: 1.5 },
                { name: "Under", price: -187, point: 1.5 },
              ],
            },
            {
              key: "totals",
              outcomes: [
                { name: "Over", price: 133, point: 1.5 },
                { name: "Under", price: -166, point: 1.5 },
              ],
            },
            {
              key: "totals",
              outcomes: [
                { name: "Over", price: -364, point: 1.5 },
                { name: "Under", price: 270, point: 1.5 },
              ],
            },
            {
              key: "totals",
              outcomes: [
                { name: "Over", price: -350, point: 0.5 },
                { name: "Under", price: 248, point: 0.5 },
              ],
            },
            {
              key: "totals",
              outcomes: [
                { name: "Over", price: -394, point: 0.5 },
                { name: "Under", price: 275, point: 0.5 },
              ],
            },
            {
              key: "totals",
              outcomes: [
                { name: "Over", price: 219, point: 3.5 },
                { name: "Under", price: -287, point: 3.5 },
              ],
            },
          ],
        },
      ],
    };

    const rows = mapPropLineEventToPinnacleCoreRows(event);
    const byId = Object.fromEntries(rows.map((r) => [r.rowId, r.price]));

    expect(byId["ou-over-1.5"]).toBeCloseTo(1.27, 2);
    expect(byId["ou-under-1.5"]).toBeCloseTo(3.7, 2);
    expect(byId["ou-over-0.5"]).toBeCloseTo(1.25, 2);
    expect(byId["ou-over-2.5"]).toBeCloseTo(1.91, 2);
    expect(byId["ou-over-3.5"]).toBeCloseTo(3.19, 2);
    // Must stay monotone: Over 1.5 shorter than Over 2.5.
    expect(byId["ou-over-1.5"]).toBeLessThan(byId["ou-over-2.5"]);
  });

  it("drops Over 1.5 when no monotone candidate exists vs Over 2.5", () => {
    const event: PropLineEvent = {
      id: "evt7",
      sport_key: "soccer_netherlands_eerste_divisie",
      commence_time: "2026-12-12T19:00:00Z",
      home_team: "Jong PSV Eindhoven",
      away_team: "De Graafschap",
      bookmakers: [
        {
          key: "pinnacle",
          title: "Pinnacle",
          markets: [
            {
              key: "totals",
              outcomes: [
                { name: "Over", price_decimal: 1.51, price: -196, point: 1.5 },
                { name: "Under", price_decimal: 2.57, price: 157, point: 1.5 },
              ],
            },
            {
              key: "totals",
              outcomes: [
                { name: "Over", price_decimal: 2.02, price: 102, point: 1.5 },
                { name: "Under", price_decimal: 1.79, price: -127, point: 1.5 },
              ],
            },
            {
              key: "totals",
              outcomes: [
                { name: "Over", price_decimal: 1.34, price: -294, point: 2.5 },
                { name: "Under", price_decimal: 3.26, price: 226, point: 2.5 },
              ],
            },
          ],
        },
      ],
    };

    const byId = Object.fromEntries(
      mapPropLineEventToPinnacleCoreRows(event).map((r) => [r.rowId, r.price])
    );
    expect(byId["ou-over-2.5"]).toBeCloseTo(1.34, 2);
    expect(byId["ou-over-1.5"]).toBeUndefined();
    expect(byId["ou-under-1.5"]).toBeUndefined();
  });
});
