/**
 * Holdout-gated isotonic calibrator for model probabilities.
 * Writes a report; only recommends deploy if recent holdout Brier improves.
 *
 *   npx tsx scripts/glpm-calibrate-isotonic.ts
 */
import fs from "node:fs";
import path from "node:path";
import { fetchAllRows } from "../src/lib/nations-league/fetch-all-rows";
import { tryCreateServiceClient } from "../src/lib/supabase";

function loadEnvLocal() {
  const envPath = path.join(process.cwd(), ".env.local");
  if (!fs.existsSync(envPath)) return;
  for (const line of fs.readFileSync(envPath, "utf8").split("\n")) {
    const t = line.trim();
    if (!t || t.startsWith("#") || !t.includes("=")) continue;
    const [key, ...rest] = t.split("=");
    const val = rest.join("=").trim().replace(/^["']|["']$/g, "");
    if (key && !(key in process.env)) process.env[key] = val;
  }
}

type Point = { p: number; y: number; date: string };

function brier(rows: Array<{ p: number; y: number }>): number {
  if (!rows.length) return 1;
  return rows.reduce((s, r) => s + (r.p - r.y) ** 2, 0) / rows.length;
}

/** Pool Adjacent Violators isotonic regression (non-decreasing). */
function isotonic(preds: number[], labels: number[]): { x: number[]; y: number[] } {
  const n = preds.length;
  const order = preds.map((_, i) => i).sort((a, b) => preds[a]! - preds[b]!);
  const w = Array(n).fill(1);
  const y = order.map((i) => labels[i]!);
  const x = order.map((i) => preds[i]!);
  const blocks: { w: number; y: number; x0: number; x1: number }[] = [];
  for (let i = 0; i < n; i++) {
    blocks.push({ w: w[i]!, y: y[i]!, x0: x[i]!, x1: x[i]! });
    while (
      blocks.length >= 2 &&
      blocks[blocks.length - 2]!.y > blocks[blocks.length - 1]!.y
    ) {
      const b = blocks.pop()!;
      const a = blocks.pop()!;
      const ww = a.w + b.w;
      blocks.push({
        w: ww,
        y: (a.y * a.w + b.y * b.w) / ww,
        x0: a.x0,
        x1: b.x1,
      });
    }
  }
  const xs: number[] = [];
  const ys: number[] = [];
  for (const b of blocks) {
    xs.push(b.x0);
    ys.push(Math.min(0.99, Math.max(0.01, b.y)));
    if (b.x1 !== b.x0) {
      xs.push(b.x1);
      ys.push(Math.min(0.99, Math.max(0.01, b.y)));
    }
  }
  return { x: xs, y: ys };
}

function applyIso(p: number, iso: { x: number[]; y: number[] }): number {
  if (!iso.x.length) return p;
  if (p <= iso.x[0]!) return iso.y[0]!;
  if (p >= iso.x[iso.x.length - 1]!) return iso.y[iso.y.length - 1]!;
  for (let i = 1; i < iso.x.length; i++) {
    if (p <= iso.x[i]!) {
      const x0 = iso.x[i - 1]!;
      const x1 = iso.x[i]!;
      const y0 = iso.y[i - 1]!;
      const y1 = iso.y[i]!;
      const t = x1 === x0 ? 0 : (p - x0) / (x1 - x0);
      return y0 + t * (y1 - y0);
    }
  }
  return p;
}

function predictedProb(predicted: Record<string, unknown> | null): number | null {
  if (!predicted) return null;
  const keys = ["p", "prob", "yes", "over", "home", "modelProb"];
  for (const k of keys) {
    const v = predicted[k];
    if (typeof v === "number" && v > 0 && v < 1) return v;
  }
  const values = Object.values(predicted).filter(
    (v): v is number => typeof v === "number" && v > 0 && v < 1
  );
  return values[0] ?? null;
}

function actualHit(actual: Record<string, unknown> | null): number | null {
  if (!actual) return null;
  if (typeof actual.hit === "boolean") return actual.hit ? 1 : 0;
  if (typeof actual.won === "boolean") return actual.won ? 1 : 0;
  if (actual.result === true || actual.result === 1) return 1;
  if (actual.result === false || actual.result === 0) return 0;
  return null;
}

async function main() {
  loadEnvLocal();
  const supabase = tryCreateServiceClient();
  const points: Point[] = [];
  if (supabase) {
    const rows = await fetchAllRows<{
      predicted: Record<string, unknown> | null;
      actual: Record<string, unknown> | null;
      match_date: string | null;
    }>({
      supabase,
      table: "glpm_market_evaluations",
      select: "predicted,actual,match_date",
    });
    for (const r of rows) {
      const p = predictedProb(r.predicted);
      const y = actualHit(r.actual);
      if (p == null || y == null) continue;
      points.push({ p, y, date: String(r.match_date ?? "").slice(0, 10) });
    }
  }
  const linesPath = path.join(
    process.cwd(),
    "data/glpm/backtests/cx-walkforward/all-lines.jsonl"
  );
  if (fs.existsSync(linesPath)) {
    for (const line of fs.readFileSync(linesPath, "utf8").split("\n")) {
      if (!line.trim()) continue;
      const o = JSON.parse(line) as {
        modelProb: number;
        hit: boolean;
        matchDate: string;
        bookOdds: number | null;
      };
      if (o.bookOdds == null) continue;
      points.push({ p: o.modelProb, y: o.hit ? 1 : 0, date: o.matchDate });
    }
  }

  points.sort((a, b) => a.date.localeCompare(b.date));
  const cut = Math.floor(points.length * 0.7);
  const train = points.slice(0, cut);
  const hold = points.slice(cut);
  const iso =
    train.length >= 40
      ? isotonic(
          train.map((r) => r.p),
          train.map((r) => r.y)
        )
      : { x: [], y: [] };
  const rawHold = hold.map((r) => ({ p: r.p, y: r.y }));
  const calHold = hold.map((r) => ({ p: applyIso(r.p, iso), y: r.y }));
  const rawBrier = brier(rawHold);
  const calBrier = brier(calHold);
  const deploy = hold.length >= 40 && calBrier + 0.002 < rawBrier;

  const out = {
    generatedAt: new Date().toISOString(),
    n: points.length,
    train: train.length,
    hold: hold.length,
    rawHoldoutBrier: rawBrier,
    calibratedHoldoutBrier: calBrier,
    deployRecommended: deploy,
    note: deploy
      ? "Holdout Brier improved. Wire pUsed through this map behind the existing Brier gate before replacing bin Reliability."
      : "Do not replace live Reliability/pUsed yet. Sample or holdout gain is not enough.",
    knots: iso.x.length,
  };
  const dir = path.join(process.cwd(), "data/glpm/backtests/weekly-expanding");
  fs.mkdirSync(dir, { recursive: true });
  const file = path.join(dir, "isotonic-calibrator.json");
  fs.writeFileSync(file, JSON.stringify(out, null, 2));
  console.log(JSON.stringify(out, null, 2));
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
