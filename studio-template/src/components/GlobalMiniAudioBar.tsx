import React, { useEffect, useState } from 'react';
import { Pause, Play, Volume2, VolumeX, X } from 'lucide-react';
import type { StudioTab } from './TopBar';
import {
  getGlobalAudioState,
  pauseGlobalAudio,
  seekGlobalAudio,
  setGlobalAudioMuted,
  setGlobalAudioVolume,
  stopGlobalAudio,
  subscribeGlobalAudio,
  toggleGlobalAudio,
  type GlobalAudioState,
} from '../utils/globalAudioBus';

export interface GlobalMiniAudioBarProps {
  activeTab: StudioTab;
  darkMode?: boolean;
  onJumpToSound: (trackId: string) => void;
}

function formatTime(totalSeconds: number): string {
  const safe = Number.isFinite(totalSeconds) && totalSeconds > 0 ? Math.floor(totalSeconds) : 0;
  const minutes = Math.floor(safe / 60);
  const seconds = safe % 60;
  return `${String(minutes).padStart(2, '0')}:${String(seconds).padStart(2, '0')}`;
}

export const GlobalMiniAudioBar: React.FC<GlobalMiniAudioBarProps> = ({
  activeTab,
  darkMode = false,
  onJumpToSound,
}) => {
  const [audioState, setAudioState] = useState<GlobalAudioState>(() => getGlobalAudioState());

  useEffect(() => subscribeGlobalAudio(setAudioState), []);

  const { track } = audioState;
  if (!track || activeTab === 'sounds') return null;

  const progressPct = audioState.duration > 0 ? Math.min(100, Math.max(0, (audioState.currentTime / audioState.duration) * 100)) : 0;
  const volumePct = Math.round(Math.min(1, Math.max(0, audioState.volume)) * 100);

  const handleProgressClick = (e: React.MouseEvent<HTMLDivElement>) => {
    if (audioState.duration <= 0) return;
    const rect = e.currentTarget.getBoundingClientRect();
    if (rect.width <= 0) return;
    const ratio = Math.min(1, Math.max(0, (e.clientX - rect.left) / rect.width));
    seekGlobalAudio(ratio * audioState.duration);
  };

  const iconButtonCls = darkMode
    ? 'bg-slate-800 text-slate-200 hover:bg-slate-700'
    : 'bg-slate-100 text-slate-700 hover:bg-slate-200';

  return (
    <div
      role="region"
      aria-label={`Now playing ${track.name}`}
      className={`fixed bottom-3 left-1/2 z-[65] flex w-[640px] max-w-[calc(100vw-24px)] -translate-x-1/2 items-center gap-3 rounded-2xl border px-3 py-2.5 shadow-2xl transition-colors ${
        darkMode ? 'border-slate-600 bg-slate-900 text-slate-100' : 'border-slate-300 bg-white text-slate-800'
      }`}
    >
      <button
        type="button"
        onClick={() => (audioState.playing ? pauseGlobalAudio() : toggleGlobalAudio())}
        aria-label={audioState.playing ? `Pause ${track.name}` : `Play ${track.name}`}
        className="flex h-9 w-9 shrink-0 cursor-pointer items-center justify-center rounded-full bg-emerald-600 text-white transition-colors hover:bg-emerald-500"
      >
        {audioState.playing ? (
          <Pause className="h-4 w-4" aria-hidden="true" />
        ) : (
          <Play className="ml-0.5 h-4 w-4" aria-hidden="true" />
        )}
      </button>

      <div className="min-w-0 flex-1">
        <div className="flex min-w-0 items-center gap-2">
          <span className="truncate text-[13px] font-bold">{track.name}</span>
          {track.category ? (
            <span
              className={`shrink-0 rounded-full px-2 py-0.5 text-[11px] font-semibold ${
                darkMode ? 'bg-slate-800 text-slate-300' : 'bg-slate-100 text-slate-600'
              }`}
            >
              {track.category}
            </span>
          ) : null}
        </div>
        <div className="mt-1 flex items-center gap-2">
          <span className="shrink-0 text-[11px] tabular-nums opacity-70">{formatTime(audioState.currentTime)}</span>
          <div
            role="slider"
            aria-label="Seek"
            aria-valuemin={0}
            aria-valuemax={Math.round(audioState.duration)}
            aria-valuenow={Math.round(audioState.currentTime)}
            tabIndex={0}
            onClick={handleProgressClick}
            onKeyDown={(e) => {
              if (e.key === 'ArrowLeft') {
                e.preventDefault();
                seekGlobalAudio(Math.max(0, audioState.currentTime - 5));
              } else if (e.key === 'ArrowRight') {
                e.preventDefault();
                seekGlobalAudio(audioState.currentTime + 5);
              }
            }}
            className={`h-2 min-w-0 flex-1 cursor-pointer rounded-full transition-colors ${
              darkMode ? 'bg-slate-700' : 'bg-slate-200'
            }`}
          >
            <div className="h-full rounded-full bg-emerald-500 transition-colors" style={{ width: `${progressPct}%` }} />
          </div>
          <span className="shrink-0 text-[11px] tabular-nums opacity-70">{formatTime(audioState.duration)}</span>
        </div>
      </div>

      <div className="flex shrink-0 items-center gap-1.5">
        <button
          type="button"
          onClick={() => setGlobalAudioMuted(!audioState.muted)}
          aria-pressed={audioState.muted}
          aria-label={audioState.muted ? 'Unmute' : 'Mute'}
          className={`cursor-pointer rounded-lg p-2 transition-colors ${iconButtonCls}`}
        >
          {audioState.muted || audioState.volume === 0 ? (
            <VolumeX className="h-4 w-4" aria-hidden="true" />
          ) : (
            <Volume2 className="h-4 w-4" aria-hidden="true" />
          )}
        </button>
        <input
          type="range"
          min={0}
          max={100}
          step={1}
          value={volumePct}
          aria-label="Volume"
          onChange={(e) => setGlobalAudioVolume(Number(e.target.value) / 100)}
          className="w-20 cursor-pointer accent-emerald-600"
        />
        <button
          type="button"
          onClick={() => onJumpToSound(track.id)}
          className={`hidden cursor-pointer rounded-lg px-2.5 py-2 text-[12px] font-semibold whitespace-nowrap transition-colors sm:block ${iconButtonCls}`}
        >
          Open in Sounds ↗
        </button>
        <button
          type="button"
          onClick={() => stopGlobalAudio()}
          aria-label="Close mini player"
          className={`cursor-pointer rounded-lg p-2 transition-colors ${iconButtonCls}`}
        >
          <X className="h-4 w-4" aria-hidden="true" />
        </button>
      </div>
    </div>
  );
};

export default GlobalMiniAudioBar;
