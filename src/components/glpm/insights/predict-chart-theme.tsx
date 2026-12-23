"use client";

import type { ReactNode } from "react";

export const PREDICT_AXIS_TICK = {
  fill: "var(--muted)",
  fontSize: 10,
} as const;

export const PREDICT_CHART_MARGIN = { top: 14, right: 12, left: 4, bottom: 4 } as const;

export const PREDICT_DUAL_AXIS_MARGIN = { top: 14, right: 8, left: 4, bottom: 4 } as const;

export function titleCaseAxisLabel(value: string): string {
  return value.replace(/[^\s()]+|\([^)]*\)/g, (token) => {
    if (token === "xG" || token === "(xG)") return token;
    if (/^\([^)]*\)$/.test(token)) {
      const inner = token.slice(1, -1);
      if (/^[a-z]+$/i.test(inner) && !["mm", "xg"].includes(inner.toLowerCase())) {
        return `(${inner.charAt(0).toUpperCase()}${inner.slice(1).toLowerCase()})`;
      }
      return token;
    }
    if (token === "xG" || token.startsWith("xG")) return token;
    return token.charAt(0).toUpperCase() + token.slice(1);
  });
}

export function PredictChartShell({
  title,
  caption,
  children,
}: {
  title?: string;
  caption?: string;
  children: ReactNode;
}) {
  return (
    <figure className="min-w-0">
      {title ? <p className="text-sm font-semibold">{title}</p> : null}
      {caption ? (
        <figcaption className="type-meta mt-1 mb-2">{caption}</figcaption>
      ) : title ? (
        <div className="mb-2" />
      ) : null}
      {children}
    </figure>
  );
}

export function PredictChartAxes({
  xLabel,
  yLabel,
  yRightLabel,
  children,
}: {
  xLabel: string;
  yLabel: string;
  yRightLabel?: string;
  children: ReactNode;
}) {
  const x = titleCaseAxisLabel(xLabel);
  const y = titleCaseAxisLabel(yLabel);
  const yRight = yRightLabel ? titleCaseAxisLabel(yRightLabel) : undefined;

  return (
    <div className="min-w-0">
      <div className="flex min-w-0 items-stretch">
        <div className="flex w-5 shrink-0 items-center justify-center">
          <span
            className="type-meta whitespace-nowrap"
            style={{ writingMode: "vertical-rl", transform: "rotate(180deg)" }}
          >
            {y}
          </span>
        </div>
        <div className="min-w-0 flex-1">{children}</div>
        {yRight ? (
          <div className="flex w-5 shrink-0 items-center justify-center">
            <span className="type-meta whitespace-nowrap" style={{ writingMode: "vertical-rl" }}>
              {yRight}
            </span>
          </div>
        ) : null}
      </div>
      <p className="type-meta mt-1 text-center">{x}</p>
    </div>
  );
}

export function PredictChartLegend({
  payload,
}: {
  payload?: Array<{ value?: string; color?: string }>;
}) {
  if (!payload?.length) return null;
  return (
    <ul className="mt-2 flex flex-wrap items-center justify-center gap-x-6 gap-y-1.5">
      {payload.map((item) => (
        <li key={item.value} className="type-meta inline-flex items-center gap-1.5">
          <span
            className="h-1.5 w-1.5 shrink-0 rounded-full"
            style={{ backgroundColor: item.color ?? "var(--muted)" }}
          />
          <span>{item.value}</span>
        </li>
      ))}
    </ul>
  );
}

export function evenRankAxis(maxRank: number): {
  domain: [number, number];
  ticks: number[];
} {
  const max = Math.max(2, Math.ceil(maxRank));
  const step = Math.max(1, Math.ceil((max - 1) / 4));
  let niceMax = max;
  while ((niceMax - 1) % step !== 0) niceMax += 1;
  const ticks: number[] = [];
  for (let rank = 1; rank <= niceMax; rank += step) ticks.push(rank);
  return { domain: [1, niceMax], ticks };
}

function niceStep(span: number, targetTicks: number, integer: boolean): number {
  const raw = Math.max(span / Math.max(targetTicks, 1), integer ? 1 : 1e-6);
  const magnitude = 10 ** Math.floor(Math.log10(raw));
  const residual = raw / magnitude;
  const nice =
    residual <= 1 ? 1 : residual <= 2 ? 2 : residual <= 2.5 ? 2.5 : residual <= 5 ? 5 : 10;
  const step = nice * magnitude;
  return integer ? Math.max(1, Math.round(step)) : step;
}

export function niceLinearAxis(
  values: number[],
  opts?: { minFloor?: number; integer?: boolean; targetTicks?: number }
): { domain: [number, number]; ticks: number[] } {
  const finite = values.filter((value) => Number.isFinite(value));
  if (!finite.length) return { domain: [0, 1], ticks: [0, 0.5, 1] };

  const integer = opts?.integer ?? false;
  let min = Math.min(...finite);
  let max = Math.max(...finite);
  if (opts?.minFloor != null) min = Math.max(opts.minFloor, min);
  if (max <= min) max = min + (integer ? 1 : 0.4);

  const step = niceStep(max - min, opts?.targetTicks ?? 4, integer);
  let lo = Math.floor(min / step) * step;
  let hi = Math.ceil(max / step) * step;
  if (opts?.minFloor != null) lo = Math.max(opts.minFloor, lo);
  if (hi <= lo) hi = lo + step;
  if (max >= hi - step * 0.08) hi += step;
  if (min <= lo + step * 0.08 && (opts?.minFloor == null || lo - step >= opts.minFloor)) {
    lo -= step;
  }

  const ticks: number[] = [];
  for (let value = lo; value <= hi + step / 2; value += step) {
    ticks.push(Number(value.toFixed(6)));
  }
  return { domain: [Number(lo.toFixed(6)), Number(hi.toFixed(6))], ticks };
}
