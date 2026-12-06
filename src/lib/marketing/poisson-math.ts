/** Independent Poisson helpers for the public research calculator. */

function factorial(n: number): number {
  let result = 1;
  for (let i = 2; i <= n; i += 1) result *= i;
  return result;
}

export function poissonPmf(k: number, lambda: number): number {
  if (lambda < 0 || k < 0) return 0;
  if (lambda === 0) return k === 0 ? 1 : 0;
  return (Math.exp(-lambda) * lambda ** k) / factorial(k);
}

export type PoissonMatchResult = {
  homeWin: number;
  draw: number;
  awayWin: number;
  bttsYes: number;
  over25: number;
  fairHome: number;
  fairDraw: number;
  fairAway: number;
};

export function independentPoissonMatch(
  homeXg: number,
  awayXg: number,
  maxGoals = 10
): PoissonMatchResult {
  let homeWin = 0;
  let draw = 0;
  let awayWin = 0;
  let bttsYes = 0;
  let over25 = 0;

  for (let h = 0; h <= maxGoals; h += 1) {
    const pH = poissonPmf(h, homeXg);
    for (let a = 0; a <= maxGoals; a += 1) {
      const p = pH * poissonPmf(a, awayXg);
      if (h > a) homeWin += p;
      else if (h === a) draw += p;
      else awayWin += p;
      if (h > 0 && a > 0) bttsYes += p;
      if (h + a > 2.5) over25 += p;
    }
  }

  const total = homeWin + draw + awayWin || 1;
  homeWin /= total;
  draw /= total;
  awayWin /= total;

  return {
    homeWin,
    draw,
    awayWin,
    bttsYes,
    over25,
    fairHome: homeWin > 0 ? 1 / homeWin : Number.POSITIVE_INFINITY,
    fairDraw: draw > 0 ? 1 / draw : Number.POSITIVE_INFINITY,
    fairAway: awayWin > 0 ? 1 / awayWin : Number.POSITIVE_INFINITY,
  };
}

export function formatPct(value: number): string {
  return `${(value * 100).toFixed(1)}%`;
}

export function formatOdds(value: number): string {
  if (!Number.isFinite(value) || value > 1000) return "-";
  return value.toFixed(2);
}
