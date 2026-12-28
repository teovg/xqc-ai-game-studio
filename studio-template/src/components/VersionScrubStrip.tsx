import React from 'react';
import { History, Layers, RotateCcw } from 'lucide-react';

export interface VersionOption {
  id: string;
  label: string;
  summary: string;
  timestamp: string;
}

interface VersionScrubStripProps {
  versions: VersionOption[];
  activeVersionId: string;
  onSelectVersion: (id: string) => void;
  ghostDiff: boolean;
  onToggleGhostDiff: () => void;
  onRevertToVersion?: (version: VersionOption) => void;
  darkMode?: boolean;
}

export const VersionScrubStrip: React.FC<VersionScrubStripProps> = ({
  versions,
  activeVersionId,
  onSelectVersion,
  ghostDiff,
  onToggleGhostDiff,
  onRevertToVersion,
  darkMode = false,
}) => {
  const activeVersion = versions.find((v) => v.id === activeVersionId) ?? versions[versions.length - 1];
  const isLatest = activeVersion?.id === versions[versions.length - 1]?.id;

  return (
    <div
      role="region"
      aria-label="Visual version scrub and ghost diff"
      className={`inline-flex items-center gap-1.5 px-2 py-1 rounded-lg border text-[11px] shrink-0 ${
        darkMode
          ? 'bg-[#222222] border-[#353535] text-slate-200'
          : 'bg-[#f8f9fb] border-[#e5e7eb] text-slate-700'
      }`}
    >
      <History className="w-3 h-3 opacity-70 shrink-0" />
      <div className="inline-flex items-center gap-0.5">
        {versions.map((v) => {
          const active = v.id === activeVersion?.id;
          return (
            <button
              key={v.id}
              type="button"
              title={`${v.label} (${v.timestamp}) — ${v.summary}`}
              aria-pressed={active}
              onClick={() => onSelectVersion(v.id)}
              className={`px-1.5 py-0.5 rounded font-semibold tabular-nums transition-colors cursor-pointer ${
                active
                  ? darkMode
                    ? 'bg-indigo-500 text-white'
                    : 'bg-[#111827] text-white'
                  : darkMode
                    ? 'text-slate-400 hover:bg-white/10 hover:text-slate-100'
                    : 'text-slate-500 hover:bg-slate-200 hover:text-slate-900'
              }`}
            >
              {v.label}
            </button>
          );
        })}
      </div>

      <button
        type="button"
        aria-pressed={ghostDiff}
        onClick={onToggleGhostDiff}
        title="Overlay 50% Ghost Onion Diff against the previous version to spot layout/silhouette drift"
        className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-md border font-medium transition-colors cursor-pointer ${
          ghostDiff
            ? darkMode
              ? 'bg-fuchsia-500/25 border-fuchsia-400/50 text-fuchsia-200'
              : 'bg-fuchsia-50 border-fuchsia-300 text-fuchsia-800'
            : darkMode
              ? 'border-transparent text-slate-300 hover:bg-white/10'
              : 'border-transparent text-slate-600 hover:bg-slate-200/70'
        }`}
      >
        <Layers className="w-3 h-3" />
        <span>Ghost 50%</span>
      </button>

      {!isLatest && activeVersion && onRevertToVersion && (
        <button
          type="button"
          onClick={() => onRevertToVersion(activeVersion)}
          title={`Queue 1-click revert back to ${activeVersion.label}`}
          className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-md font-semibold cursor-pointer ${
            darkMode
              ? 'bg-amber-500/20 text-amber-200 hover:bg-amber-500/35'
              : 'bg-amber-50 text-amber-800 hover:bg-amber-100'
          }`}
        >
          <RotateCcw className="w-3 h-3" />
          <span>Revert to {activeVersion.label}</span>
        </button>
      )}
    </div>
  );
};
