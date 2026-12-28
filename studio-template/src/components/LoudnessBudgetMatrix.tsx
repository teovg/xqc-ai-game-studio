import React, { useMemo, useState } from 'react';
import { AlertTriangle, CheckCircle2, ChevronDown, ChevronRight, Gauge, Send, Volume2 } from 'lucide-react';
import type { SoundAssetItem } from '../types/studio';

interface LoudnessBudgetMatrixProps {
  sounds: SoundAssetItem[];
  darkMode?: boolean;
  onQueueNormalize: (summary: string) => void;
}

/**
 * Wwise / FMOD-inspired Voice Budget, Loudness (-14 LUFS / -6 dB SFX),
 * and Round-Robin Audio Fatigue Audit Matrix.
 */
export const LoudnessBudgetMatrix: React.FC<LoudnessBudgetMatrixProps> = ({
  sounds,
  darkMode = false,
  onQueueNormalize,
}) => {
  const [open, setOpen] = useState(false);

  const audit = useMemo(() => {
    const musicLoops = sounds.filter(
      (s) => s.category.toLowerCase().includes('music') || s.category.toLowerCase().includes('ambien')
    );
    const sfxItems = sounds.filter((s) => !musicLoops.includes(s));
    const repetitivePattern = /footstep|step|hit|swing|shot|click|impact|bounce|dunk|jump/i;
    const fatigueRisks = sfxItems.filter(
      (s) => repetitivePattern.test(s.name) && !/round.?robin|var|take|×3|3x/i.test(`${s.purpose} ${s.lufs}`)
    );
    const overVoiceBudget = musicLoops.length > 4;
    const issueCount = fatigueRisks.length + (overVoiceBudget ? 1 : 0);
    return {
      total: sounds.length,
      musicCount: musicLoops.length,
      sfxCount: sfxItems.length,
      fatigueRisks,
      overVoiceBudget,
      issueCount,
      estimatedVoices: Math.min(32, musicLoops.length * 2 + Math.min(10, sfxItems.length)),
    };
  }, [sounds]);

  return (
    <div
      role="region"
      aria-label="Voice Budget and Loudness Matrix"
      className={`border-b shrink-0 ${
        darkMode ? 'bg-[#191919] border-[#303030] text-slate-100' : 'bg-[#fcfcfd] border-[#e5e7eb] text-slate-900'
      }`}
    >
      <div className="px-4 py-1.5 flex items-center justify-between gap-2 text-[11.5px]">
        <button
          type="button"
          onClick={() => setOpen((v) => !v)}
          className="inline-flex items-center gap-1.5 font-semibold cursor-pointer hover:opacity-85"
        >
          {open ? <ChevronDown className="w-3.5 h-3.5" /> : <ChevronRight className="w-3.5 h-3.5" />}
          <Gauge className="w-3.5 h-3.5 text-violet-400" />
          <span>Voice Budget &amp; Loudness Matrix</span>
          <span
            className={`px-1.5 py-0.5 rounded-full text-[10px] font-semibold tabular-nums ${
              audit.issueCount === 0
                ? 'bg-emerald-500/15 text-emerald-400'
                : 'bg-amber-500/15 text-amber-400'
            }`}
          >
            {audit.estimatedVoices}/32 voices · -14 LUFS / -6 dB ·{' '}
            {audit.issueCount === 0 ? 'All Clear' : `${audit.issueCount} fatigue/budget alert${audit.issueCount === 1 ? '' : 's'}`}
          </span>
        </button>

        {audit.issueCount > 0 && (
          <button
            type="button"
            onClick={() =>
              onQueueNormalize(
                `Audio Loudness & Anti-Fatigue pass: master music/ambience to -14 LUFS, cap SFX peaks at -6 dB, and generate 3+ round-robin variations for: ${audit.fatigueRisks
                  .map((s) => s.name)
                  .join(', ') || 'repetitive SFX'}.`
              )
            }
            className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-violet-600 hover:bg-violet-500 text-white text-[10.5px] font-semibold cursor-pointer"
          >
            <Send className="w-2.5 h-2.5" />
            <span>Fix via Pedalboard → Queue</span>
          </button>
        )}
      </div>

      {open && (
        <div className="px-4 pb-3 pt-1 grid grid-cols-1 md:grid-cols-3 gap-2 text-[11.5px]">
          <div className={`rounded-lg border p-2.5 ${darkMode ? 'bg-[#222222] border-[#353535]' : 'bg-white border-slate-200'}`}>
            <div className="flex items-center justify-between font-semibold">
              <span className="inline-flex items-center gap-1">
                <Volume2 className="w-3.5 h-3.5 text-emerald-400" />
                Loudness Ceiling
              </span>
              <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400" />
            </div>
            <p className={`mt-1 text-[11px] ${darkMode ? 'text-slate-300' : 'text-slate-600'}`}>
              Music &amp; Ambience target <strong>-14 LUFS</strong> ({audit.musicCount} tracks) · SFX peaks capped at <strong>-6 dB</strong> ({audit.sfxCount} cues).
            </p>
          </div>

          <div className={`rounded-lg border p-2.5 ${darkMode ? 'bg-[#222222] border-[#353535]' : 'bg-white border-slate-200'}`}>
            <div className="flex items-center justify-between font-semibold">
              <span>Simultaneous Voice Budget</span>
              <span className="font-mono-code text-[11px] tabular-nums text-indigo-400">
                {audit.estimatedVoices} / 32
              </span>
            </div>
            <div className={`mt-1.5 h-1.5 rounded-full overflow-hidden ${darkMode ? 'bg-[#353535]' : 'bg-slate-200'}`}>
              <div
                className="h-full bg-indigo-500"
                style={{ width: `${Math.min(100, (audit.estimatedVoices / 32) * 100)}%` }}
              />
            </div>
            <p className={`mt-1 text-[11px] ${darkMode ? 'text-slate-400' : 'text-slate-500'}`}>
              {audit.overVoiceBudget ? 'Over 4 concurrent music/ambience beds — consolidate stems.' : 'Headroom healthy for combat bursts & master mix.'}
            </p>
          </div>

          <div className={`rounded-lg border p-2.5 ${darkMode ? 'bg-[#222222] border-[#353535]' : 'bg-white border-slate-200'}`}>
            <div className="flex items-center justify-between font-semibold">
              <span>Round-Robin Fatigue Check</span>
              {audit.fatigueRisks.length === 0 ? (
                <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400" />
              ) : (
                <AlertTriangle className="w-3.5 h-3.5 text-amber-400" />
              )}
            </div>
            <p className={`mt-1 text-[11px] ${darkMode ? 'text-slate-300' : 'text-slate-600'}`}>
              {audit.fatigueRisks.length === 0
                ? 'All repetitive SFX have variations to prevent ear fatigue.'
                : `Needs 3+ variations: ${audit.fatigueRisks.slice(0, 3).map((s) => s.name).join(', ')}`}
            </p>
          </div>
        </div>
      )}
    </div>
  );
};
