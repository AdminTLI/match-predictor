import type { VsStyleLiftRow } from "@/lib/glpm-cx/vs-style";

export type StyleCallout = {
  teamSmId: number;
  vsLabel: string;
  style: string;
  liftPct: number;
  n: number;
  seasonWindow: string;
  smallSample: boolean;
};

export function buildStyleCallouts(input: {
  homeTeamSmId: number;
  awayTeamSmId: number;
  homeName: string;
  awayName: string;
  homeStyles: string[];
  awayStyles: string[];
  homeVs: VsStyleLiftRow[];
  awayVs: VsStyleLiftRow[];
  seasonLabel: string;
}): StyleCallout[] {
  const out: StyleCallout[] = [];
  const push = (
    teamSmId: number,
    vsLabel: string,
    styles: string[],
    vsRows: VsStyleLiftRow[]
  ) => {
    for (const style of styles) {
      const row = vsRows.find((r) => r.style === style);
      if (!row) continue;
      out.push({
        teamSmId,
        vsLabel,
        style,
        liftPct: row.liftPct,
        n: row.n,
        seasonWindow: input.seasonLabel,
        smallSample: row.n < 5,
      });
    }
  };
  push(input.homeTeamSmId, input.awayName, input.awayStyles, input.homeVs);
  push(input.awayTeamSmId, input.homeName, input.homeStyles, input.awayVs);
  return out;
}
