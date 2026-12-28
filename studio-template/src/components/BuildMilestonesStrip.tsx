import React, { useState } from 'react';
import { GitCompare, History, RotateCcw, ShieldCheck, Activity, X, ChevronDown, ChevronRight } from 'lucide-react';
import type { GameId } from '../types/studio';

export interface BuildMilestone {
  buildNumber: number;
  label: string;
  date: string;
  fpsP95: number;
  rulesLocked: number;
  summary: string;
  screenshot: string;
  live?: boolean;
}

const MILESTONES_BY_GAME: Record<string, BuildMilestone[]> = {
  'last-lantern': [
    {
      buildNumber: 11,
      label: 'Build #11',
      date: 'Yesterday',
      fpsP95: 58,
      rulesLocked: 2,
      summary: 'First playable Emberfall courtyard + basic oil drain loop',
      screenshot: '/assets/last-lantern/concept/01-keyframe-emberfall.png',
    },
    {
      buildNumber: 12,
      label: 'Build #12',
      date: 'Yesterday',
      fpsP95: 61,
      rulesLocked: 3,
      summary: 'Added lantern parry telegraph (600 ms wind-up) & warm fog rim',
      screenshot: '/assets/last-lantern/concept/02-mood-lantern-alley.png',
    },
    {
      buildNumber: 13,
      label: 'Build #13',
      date: 'Today',
      fpsP95: 60,
      rulesLocked: 3,
      summary: 'Upgraded wet cobblestone roughness + Shrine checkpoint audio',
      screenshot: '/assets/last-lantern/concept/03-shrine-courtyard.png',
    },
    {
      buildNumber: 14,
      label: 'Build #14',
      date: 'Live',
      fpsP95: 63,
      rulesLocked: 3,
      summary: 'Marigold color grade + GPU instanced grass + smooth camera lag',
      screenshot: '/assets/last-lantern/concept/01-keyframe-emberfall.png',
      live: true,
    },
  ],
  'space-hoops': [
    {
      buildNumber: 11,
      label: 'Build #11',
      date: 'Yesterday',
      fpsP95: 60,
      rulesLocked: 2,
      summary: 'Core low-gravity arc shot & backboard physics',
      screenshot: '/assets/space-hoops/mech-views.webp',
    },
    {
      buildNumber: 12,
      label: 'Build #12',
      date: 'Today',
      fpsP95: 62,
      rulesLocked: 3,
      summary: 'Added 140 ms green release window + booster dunk particles',
      screenshot: '/assets/space-hoops/mech-views.webp',
    },
    {
      buildNumber: 14,
      label: 'Build #14',
      date: 'Live',
      fpsP95: 64,
      rulesLocked: 3,
      summary: 'Arena spotlights, rim-flex animation & crowd hype synth',
      screenshot: '/assets/space-hoops/mech-views.webp',
      live: true,
    },
  ],
};

interface BuildMilestonesStripProps {
  activeGame: GameId;
  darkMode?: boolean;
  onRollbackBuild: (milestone: BuildMilestone) => void;
}

export const BuildMilestonesStrip: React.FC<BuildMilestonesStripProps> = ({
  activeGame,
  darkMode = false,
  onRollbackBuild,
}) => {
  const milestones = MILESTONES_BY_GAME[activeGame] ?? MILESTONES_BY_GAME['last-lantern'];
  const [expanded, setExpanded] = useState(false);
  const [comparePair, setComparePair] = useState<[BuildMilestone, BuildMilestone] | null>(null);

  const latest = milestones[milestones.length - 1];
  const prev = milestones[Math.max(0, milestones.length - 2)];

  return (
    <div
      className={`border-b shrink-0 ${
        darkMode ? 'bg-[#1b1b1b] border-[#303030] text-slate-100' : 'bg-[#f8f9fb] border-[#e5e7eb] text-slate-900'
      }`}
    >
      <div className="px-4 py-1.5 flex items-center justify-between gap-2">
        <button
          type="button"
          onClick={() => setExpanded((v) => !v)}
          className="inline-flex items-center gap-1.5 text-[11.5px] font-semibold cursor-pointer hover:opacity-85"
        >
          {expanded ? <ChevronDown className="w-3.5 h-3.5" /> : <ChevronRight className="w-3.5 h-3.5" />}
          <History className="w-3.5 h-3.5 text-indigo-400" />
          <span>Playable Build Milestones</span>
          <span
            className={`px-1.5 py-0.5 rounded-full text-[10px] font-semibold tabular-nums ${
              darkMode ? 'bg-emerald-950/70 text-emerald-300' : 'bg-emerald-50 text-emerald-700'
            }`}
          >
            {latest.label} · {latest.fpsP95} FPS p95
          </span>
        </button>

        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={() => setComparePair([prev, latest])}
            className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-md border text-[11px] font-medium cursor-pointer ${
              darkMode
                ? 'bg-[#222222] border-[#353535] text-slate-200 hover:bg-[#303030]'
                : 'bg-white border-slate-200 text-slate-700 hover:bg-slate-50'
            }`}
          >
            <GitCompare className="w-3 h-3 text-indigo-400" />
            <span>
              Compare {prev.label} vs {latest.label}
            </span>
          </button>
        </div>
      </div>

      {expanded && (
        <div className="px-4 pb-3 pt-1 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2">
          {milestones.map((m) => (
            <div
              key={m.buildNumber}
              className={`rounded-xl border p-2.5 flex flex-col justify-between gap-2 ${
                m.live
                  ? darkMode
                    ? 'bg-emerald-950/25 border-emerald-600/40'
                    : 'bg-emerald-50/40 border-emerald-300'
                  : darkMode
                    ? 'bg-[#222222] border-[#353535]'
                    : 'bg-white border-slate-200'
              }`}
            >
              <div className="space-y-1">
                <div className="flex items-center justify-between gap-1.5">
                  <span className="text-[12px] font-semibold">{m.label}</span>
                  <span className={`text-[10.5px] tabular-nums ${darkMode ? 'text-slate-400' : 'text-slate-500'}`}>
                    {m.date}
                  </span>
                </div>
                <p className={`text-[11px] leading-snug line-clamp-2 ${darkMode ? 'text-slate-300' : 'text-slate-600'}`}>
                  {m.summary}
                </p>
                <div className={`flex items-center gap-2 text-[10.5px] tabular-nums ${darkMode ? 'text-slate-400' : 'text-slate-500'}`}>
                  <span className="inline-flex items-center gap-0.5">
                    <Activity className="w-3 h-3 text-emerald-400" />
                    {m.fpsP95} FPS p95
                  </span>
                  <span className="inline-flex items-center gap-0.5">
                    <ShieldCheck className="w-3 h-3 text-indigo-400" />
                    {m.rulesLocked} rules
                  </span>
                </div>
              </div>
              <div className="flex items-center gap-1 pt-0.5">
                {!m.live && (
                  <>
                    <button
                      type="button"
                      onClick={() => setComparePair([m, latest])}
                      className={`flex-1 px-2 py-1 rounded-md border text-[10.5px] font-medium cursor-pointer ${
                        darkMode
                          ? 'border-[#3b3b3b] text-slate-200 hover:bg-white/5'
                          : 'border-slate-200 text-slate-700 hover:bg-slate-50'
                      }`}
                    >
                      Compare
                    </button>
                    <button
                      type="button"
                      onClick={() => onRollbackBuild(m)}
                      className={`inline-flex items-center gap-1 px-2 py-1 rounded-md text-[10.5px] font-semibold cursor-pointer ${
                        darkMode
                          ? 'bg-amber-500/20 text-amber-200 hover:bg-amber-500/35'
                          : 'bg-amber-50 text-amber-800 hover:bg-amber-100'
                      }`}
                    >
                      <RotateCcw className="w-2.5 h-2.5" />
                      <span>Rollback</span>
                    </button>
                  </>
                )}
                {m.live && (
                  <span className="text-[10.5px] font-semibold text-emerald-500">Current playable build</span>
                )}
              </div>
            </div>
          ))}
        </div>
      )}

      {comparePair && (
        <div
          className="fixed inset-0 z-[80] bg-slate-950/60 backdrop-blur-[2px] flex items-center justify-center p-4"
          onClick={() => setComparePair(null)}
        >
          <div
            role="dialog"
            aria-modal="true"
            aria-label="Compare Playable Builds"
            onClick={(e) => e.stopPropagation()}
            className={`w-full max-w-3xl rounded-2xl border shadow-2xl overflow-hidden ${
              darkMode ? 'bg-[#1b1b1b] border-[#353535] text-slate-100' : 'bg-white border-slate-200 text-slate-900'
            }`}
          >
            <div className={`px-5 py-3.5 border-b flex items-center justify-between ${darkMode ? 'border-[#303030]' : 'border-slate-200'}`}>
              <div className="flex items-center gap-2">
                <GitCompare className="w-4 h-4 text-indigo-400" />
                <h3 className="text-[14px] font-semibold">
                  {comparePair[0].label} vs {comparePair[1].label}
                </h3>
                <span className="text-[11.5px] font-semibold text-emerald-500 tabular-nums">
                  {comparePair[1].fpsP95 - comparePair[0].fpsP95 >= 0 ? '+' : ''}
                  {comparePair[1].fpsP95 - comparePair[0].fpsP95} FPS p95
                </span>
              </div>
              <button
                type="button"
                onClick={() => setComparePair(null)}
                aria-label="Close build compare"
                className="p-1 rounded-md hover:bg-white/10 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="p-5 grid grid-cols-1 sm:grid-cols-2 gap-4">
              {comparePair.map((b, idx) => (
                <div
                  key={b.buildNumber}
                  className={`rounded-xl border overflow-hidden ${
                    darkMode ? 'bg-[#222222] border-[#353535]' : 'bg-slate-50 border-slate-200'
                  }`}
                >
                  <div className="aspect-video bg-black/30 relative">
                    <img src={b.screenshot} alt={b.label} className="w-full h-full object-cover" />
                    <span className="absolute top-2 left-2 px-2 py-0.5 rounded bg-black/75 text-white text-[11px] font-semibold">
                      {b.label} · {b.fpsP95} FPS p95
                    </span>
                  </div>
                  <div className="p-3 space-y-1.5">
                    <p className={`text-[12px] ${darkMode ? 'text-slate-200' : 'text-slate-700'}`}>{b.summary}</p>
                    {idx === 0 && (
                      <button
                        type="button"
                        onClick={() => {
                          onRollbackBuild(b);
                          setComparePair(null);
                        }}
                        className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-amber-500/20 text-amber-300 hover:bg-amber-500/35 text-[11.5px] font-semibold cursor-pointer"
                      >
                        <RotateCcw className="w-3 h-3" />
                        <span>Queue rollback to {b.label}</span>
                      </button>
                    )}
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
