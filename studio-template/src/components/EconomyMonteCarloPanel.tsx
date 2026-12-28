import React, { useMemo, useState } from 'react';
import { Activity, AlertTriangle, CheckCircle2, Play, Send, TrendingUp } from 'lucide-react';
import type { GameId } from '../types/studio';

interface EconomyMonteCarloPanelProps {
  activeGame: GameId;
  darkMode?: boolean;
  onQueueBalanceNote: (note: string) => void;
}

interface SimSummary {
  ticks: number;
  p10: number[];
  p50: number[];
  p90: number[];
  maxVal: number;
  starvationRate: number;
  inflationRate: number;
  verdict: 'balanced' | 'starvation' | 'inflation';
}

function runMonteCarlo(
  runs: number,
  ticks: number,
  startVal: number,
  sourceRate: number,
  drainRate: number,
  variance: number,
  seed: number
): SimSummary {
  // Deterministic Mulberry32 PRNG so changing sliders produces reproducible curves
  let a = seed >>> 0;
  const rand = () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };

  const matrix: number[][] = Array.from({ length: ticks }, () => []);
  let starvedRuns = 0;
  let inflatedRuns = 0;
  let maxVal = Math.max(10, startVal * 1.5);

  for (let r = 0; r < runs; r++) {
    let val = startVal;
    let starved = false;
    for (let t = 0; t < ticks; t++) {
      const jitter = (rand() * 2 - 1) * variance;
      const gain = Math.max(0, sourceRate * (1 + jitter));
      const loss = Math.max(0, drainRate * (1 - jitter * 0.5));
      val = Math.max(0, val + gain - loss);
      if (val <= 0.5) starved = true;
      if (val > maxVal) maxVal = val;
      matrix[t].push(val);
    }
    if (starved) starvedRuns++;
    if (val > startVal * 2.6) inflatedRuns++;
  }

  const p10: number[] = [];
  const p50: number[] = [];
  const p90: number[] = [];
  for (let t = 0; t < ticks; t++) {
    const sorted = matrix[t].slice().sort((x, y) => x - y);
    p10.push(sorted[Math.floor(sorted.length * 0.1)] ?? 0);
    p50.push(sorted[Math.floor(sorted.length * 0.5)] ?? 0);
    p90.push(sorted[Math.floor(sorted.length * 0.9)] ?? 0);
  }

  const starvationRate = Math.round((starvedRuns / runs) * 100);
  const inflationRate = Math.round((inflatedRuns / runs) * 100);
  const verdict =
    starvationRate >= 30 ? 'starvation' : inflationRate >= 45 ? 'inflation' : 'balanced';

  return { ticks, p10, p50, p90, maxVal, starvationRate, inflationRate, verdict };
}

/**
 * Machinations.io-inspired 100-run Monte Carlo Economy / Resource Simulator.
 * Detects soft-locks, starvation, and inflation before writing game balance code.
 */
export const EconomyMonteCarloPanel: React.FC<EconomyMonteCarloPanelProps> = ({
  activeGame,
  darkMode = false,
  onQueueBalanceNote,
}) => {
  const isHoops = activeGame === 'space-hoops';
  const resourceName = isHoops ? 'Boost Energy' : 'Lantern Oil';
  const [sourceRate, setSourceRate] = useState<number>(isHoops ? 12 : 8.5);
  const [drainRate, setDrainRate] = useState<number>(isHoops ? 11.2 : 8.8);
  const [variance, setVariance] = useState<number>(0.35);
  const [seed, setSeed] = useState<number>(42);

  const sim = useMemo(
    () => runMonteCarlo(100, 30, 50, sourceRate, drainRate, variance, seed),
    [sourceRate, drainRate, variance, seed]
  );

  const w = 360;
  const h = 112;
  const toPath = (arr: number[]) =>
    arr
      .map((v, i) => {
        const x = (i / Math.max(1, arr.length - 1)) * w;
        const y = h - (v / Math.max(1, sim.maxVal)) * (h - 14) - 7;
        return `${i === 0 ? 'M' : 'L'}${x.toFixed(1)},${y.toFixed(1)}`;
      })
      .join(' ');

  const bandPolygon = useMemo(() => {
    const topPts = sim.p90
      .map((v, i) => {
        const x = (i / Math.max(1, sim.p90.length - 1)) * w;
        const y = h - (v / Math.max(1, sim.maxVal)) * (h - 14) - 7;
        return `${x.toFixed(1)},${y.toFixed(1)}`;
      })
      .join(' ');
    const botPts = sim.p10
      .slice()
      .reverse()
      .map((v, idx) => {
        const i = sim.p10.length - 1 - idx;
        const x = (i / Math.max(1, sim.p10.length - 1)) * w;
        const y = h - (v / Math.max(1, sim.maxVal)) * (h - 14) - 7;
        return `${x.toFixed(1)},${y.toFixed(1)}`;
      })
      .join(' ');
    return `${topPts} ${botPts}`;
  }, [sim]);

  return (
    <div
      role="region"
      aria-label="Monte Carlo Economy Simulator"
      className={`rounded-xl border p-3.5 space-y-3 ${
        darkMode ? 'bg-[#1b1b1b] border-[#353535] text-slate-100' : 'bg-white border-slate-200 text-slate-900'
      }`}
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <TrendingUp className="w-4 h-4 text-indigo-400" />
          <span className="text-[12.5px] font-semibold">
            Monte Carlo Balance Sim (100 runs · {resourceName})
          </span>
        </div>
        <div className="flex items-center gap-1.5">
          <span
            className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-semibold ${
              sim.verdict === 'balanced'
                ? 'bg-emerald-500/15 text-emerald-400'
                : sim.verdict === 'starvation'
                  ? 'bg-rose-500/15 text-rose-400'
                  : 'bg-amber-500/15 text-amber-400'
            }`}
          >
            {sim.verdict === 'balanced' ? (
              <CheckCircle2 className="w-3 h-3" />
            ) : (
              <AlertTriangle className="w-3 h-3" />
            )}
            {sim.verdict === 'balanced'
              ? 'Balanced Tension'
              : sim.verdict === 'starvation'
                ? `Soft-Lock Risk (${sim.starvationRate}% starved)`
                : `Inflation Risk (${sim.inflationRate}% overflow)`}
          </span>
          <button
            type="button"
            onClick={() => setSeed((s) => s + 7)}
            className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-md border text-[11px] font-medium cursor-pointer ${
              darkMode
                ? 'bg-[#222222] border-[#3b3b3b] text-slate-200 hover:bg-[#303030]'
                : 'bg-slate-50 border-slate-200 text-slate-700 hover:bg-slate-100'
            }`}
          >
            <Play className="w-2.5 h-2.5" />
            <span>Re-seed</span>
          </button>
        </div>
      </div>

      {/* p10 / Median / p90 SVG Chart */}
      <div
        className={`rounded-lg border p-2 ${
          darkMode ? 'bg-[#141414] border-[#303030]' : 'bg-slate-50 border-slate-200'
        }`}
      >
        <svg viewBox={`0 0 ${w} ${h}`} className="w-full h-[112px] overflow-visible">
          <polygon points={bandPolygon} fill="rgba(99, 102, 241, 0.16)" />
          <path d={toPath(sim.p90)} fill="none" stroke="rgba(129,140,248,0.45)" strokeWidth="1" strokeDasharray="3 3" />
          <path d={toPath(sim.p10)} fill="none" stroke="rgba(244,63,94,0.45)" strokeWidth="1" strokeDasharray="3 3" />
          <path d={toPath(sim.p50)} fill="none" stroke="#6366f1" strokeWidth="2.2" />
        </svg>
        <div className={`mt-1 flex items-center justify-between text-[10.5px] tabular-nums ${darkMode ? 'text-slate-400' : 'text-slate-500'}`}>
          <span>Tick 0 (Start: 50)</span>
          <span className="inline-flex items-center gap-1">
            <Activity className="w-3 h-3 text-indigo-400" />
            Median end: {sim.p50[sim.p50.length - 1]?.toFixed(1)} · Starved: {sim.starvationRate}% · Inflated: {sim.inflationRate}%
          </span>
          <span>Tick 30</span>
        </div>
      </div>

      {/* Live Source / Drain / Variance sliders */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5 text-[11.5px]">
        <label className="space-y-1">
          <div className="flex justify-between">
            <span>Source / tick</span>
            <strong className="tabular-nums">{sourceRate.toFixed(1)}</strong>
          </div>
          <input
            type="range"
            min={2}
            max={20}
            step={0.5}
            value={sourceRate}
            onChange={(e) => setSourceRate(Number(e.target.value))}
            className="w-full accent-indigo-500 cursor-pointer"
          />
        </label>
        <label className="space-y-1">
          <div className="flex justify-between">
            <span>Drain / tick</span>
            <strong className="tabular-nums">{drainRate.toFixed(1)}</strong>
          </div>
          <input
            type="range"
            min={2}
            max={20}
            step={0.5}
            value={drainRate}
            onChange={(e) => setDrainRate(Number(e.target.value))}
            className="w-full accent-rose-500 cursor-pointer"
          />
        </label>
        <label className="space-y-1">
          <div className="flex justify-between">
            <span>RNG Variance</span>
            <strong className="tabular-nums">{Math.round(variance * 100)}%</strong>
          </div>
          <input
            type="range"
            min={0.05}
            max={0.8}
            step={0.05}
            value={variance}
            onChange={(e) => setVariance(Number(e.target.value))}
            className="w-full accent-amber-500 cursor-pointer"
          />
        </label>
      </div>

      <div className="flex justify-end">
        <button
          type="button"
          onClick={() =>
            onQueueBalanceNote(
              `Apply Monte Carlo balanced ${resourceName} tuning: source=${sourceRate.toFixed(1)}/tick, drain=${drainRate.toFixed(1)}/tick, variance=${Math.round(variance * 100)}% (${sim.verdict}, median end ${sim.p50[sim.p50.length - 1]?.toFixed(1)}).`
            )
          }
          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-indigo-500 hover:bg-indigo-400 text-white text-[11.5px] font-semibold cursor-pointer"
        >
          <Send className="w-3 h-3" />
          <span>Queue Tuned Balance</span>
        </button>
      </div>
    </div>
  );
};
