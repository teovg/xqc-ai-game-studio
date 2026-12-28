import React, { useEffect, useRef, useState } from 'react';
import { Activity, Flame, HeartPulse, Pause, Play, Radio, Shield, Volume2 } from 'lucide-react';

export type GameAudioState = 'exploration' | 'combat' | 'low_hp' | 'pause';

interface GameStateAudioMixerProps {
  darkMode?: boolean;
  masterMuted?: boolean;
}

const STATE_CONFIG: Record<
  GameAudioState,
  { label: string; freq: number; pulseHz: number; filterHz: number; badge: string }
> = {
  exploration: { label: 'Exploration', freq: 146.83, pulseHz: 0.6, filterHz: 14000, badge: 'Warm Pad · Open' },
  combat: { label: 'Combat', freq: 196.0, pulseHz: 3.2, filterHz: 18000, badge: 'High Energy · 130 BPM' },
  low_hp: { label: 'Low HP', freq: 110.0, pulseHz: 1.6, filterHz: 880, badge: 'Heartbeat + 880 Hz LPF' },
  pause: { label: 'Pause / Menu', freq: 146.83, pulseHz: 0.25, filterHz: 420, badge: '420 Hz Low-Pass Muffle' },
};

export const GameStateAudioMixer: React.FC<GameStateAudioMixerProps> = ({
  darkMode = false,
  masterMuted = false,
}) => {
  const [running, setRunning] = useState(false);
  const [gameState, setGameState] = useState<GameAudioState>('exploration');
  const [duckDb, setDuckDb] = useState<number>(0);

  const ctxRef = useRef<AudioContext | null>(null);
  const oscRef = useRef<OscillatorNode | null>(null);
  const subRef = useRef<OscillatorNode | null>(null);
  const filterRef = useRef<BiquadFilterNode | null>(null);
  const musicGainRef = useRef<GainNode | null>(null);
  const duckTimerRef = useRef<number | null>(null);

  const stopAudio = () => {
    if (duckTimerRef.current) window.clearTimeout(duckTimerRef.current);
    try {
      oscRef.current?.stop();
      subRef.current?.stop();
      void ctxRef.current?.close();
    } catch {
      // ignore already-stopped nodes
    }
    oscRef.current = null;
    subRef.current = null;
    filterRef.current = null;
    musicGainRef.current = null;
    ctxRef.current = null;
    setRunning(false);
    setDuckDb(0);
  };

  useEffect(() => () => stopAudio(), []);

  useEffect(() => {
    if (!running || !ctxRef.current || !filterRef.current || !oscRef.current || !musicGainRef.current) return;
    const now = ctxRef.current.currentTime;
    const cfg = STATE_CONFIG[gameState];
    oscRef.current.frequency.setTargetAtTime(cfg.freq, now, 0.14);
    subRef.current?.frequency.setTargetAtTime(cfg.freq * 0.5, now, 0.14);
    filterRef.current.frequency.setTargetAtTime(cfg.filterHz, now, 0.18);
    musicGainRef.current.gain.setTargetAtTime(masterMuted ? 0.0001 : 0.14, now, 0.08);
  }, [gameState, running, masterMuted]);

  const startAudio = () => {
    const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return;
    const ctx = new AudioCtx();
    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = STATE_CONFIG[gameState].filterHz;

    const musicGain = ctx.createGain();
    musicGain.gain.value = masterMuted ? 0.0001 : 0.14;

    const osc = ctx.createOscillator();
    osc.type = 'triangle';
    osc.frequency.value = STATE_CONFIG[gameState].freq;

    const sub = ctx.createOscillator();
    sub.type = 'sine';
    sub.frequency.value = STATE_CONFIG[gameState].freq * 0.5;

    osc.connect(filter);
    sub.connect(filter);
    filter.connect(musicGain);
    musicGain.connect(ctx.destination);

    osc.start();
    sub.start();

    ctxRef.current = ctx;
    oscRef.current = osc;
    subRef.current = sub;
    filterRef.current = filter;
    musicGainRef.current = musicGain;
    setRunning(true);
  };

  const fireSfxBurstWithDucking = () => {
    if (!running) startAudio();
    const ctx = ctxRef.current;
    const musicGain = musicGainRef.current;
    if (!ctx || !musicGain) return;
    const now = ctx.currentTime;

    // Auto-duck music bed by -6 dB during 5x rapid SFX burst, then smoothly recover
    if (!masterMuted) {
      musicGain.gain.cancelScheduledValues(now);
      musicGain.gain.setTargetAtTime(0.065, now, 0.03);
      musicGain.gain.setTargetAtTime(0.14, now + 0.95, 0.18);
    }
    setDuckDb(-6.0);
    if (duckTimerRef.current) window.clearTimeout(duckTimerRef.current);
    duckTimerRef.current = window.setTimeout(() => setDuckDb(0), 1050);

    for (let i = 0; i < 5; i++) {
      const t = now + i * 0.14;
      const hitOsc = ctx.createOscillator();
      const hitGain = ctx.createGain();
      hitOsc.type = 'sawtooth';
      hitOsc.frequency.setValueAtTime(280 + i * 35, t);
      hitOsc.frequency.exponentialRampToValueAtTime(72, t + 0.09);
      hitGain.gain.setValueAtTime(masterMuted ? 0.0001 : 0.12, t);
      hitGain.gain.exponentialRampToValueAtTime(0.0001, t + 0.1);
      hitOsc.connect(hitGain);
      hitGain.connect(ctx.destination);
      hitOsc.start(t);
      hitOsc.stop(t + 0.11);
    }
  };

  const stateIcons: Record<GameAudioState, React.ReactNode> = {
    exploration: <Radio className="w-3 h-3" />,
    combat: <Flame className="w-3 h-3" />,
    low_hp: <HeartPulse className="w-3 h-3" />,
    pause: <Shield className="w-3 h-3" />,
  };

  return (
    <div
      role="region"
      aria-label="Interactive Game-State Audio Mixer Preview"
      className={`px-4 py-2 border-b flex flex-wrap items-center justify-between gap-2 text-[11.5px] shrink-0 ${
        darkMode ? 'bg-[#1b1b1b] border-[#303030] text-slate-100' : 'bg-[#f8f9fb] border-[#e5e7eb] text-slate-900'
      }`}
    >
      <div className="flex flex-wrap items-center gap-2">
        <button
          type="button"
          onClick={() => (running ? stopAudio() : startAudio())}
          className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-[11.5px] font-semibold cursor-pointer transition-colors ${
            running
              ? 'bg-emerald-600 text-white hover:bg-emerald-500'
              : darkMode
                ? 'bg-indigo-500 text-white hover:bg-indigo-400'
                : 'bg-[#111827] text-white hover:bg-[#1f2937]'
          }`}
        >
          {running ? <Pause className="w-3 h-3" /> : <Play className="w-3 h-3" />}
          <span>{running ? 'Stop State Mix' : 'Test Game-State Mix'}</span>
        </button>

        <div className="inline-flex items-center gap-0.5 p-0.5 rounded-lg border border-black/10 dark:border-white/10">
          {(Object.keys(STATE_CONFIG) as GameAudioState[]).map((st) => {
            const active = gameState === st;
            return (
              <button
                key={st}
                type="button"
                aria-pressed={active}
                onClick={() => setGameState(st)}
                className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-md font-medium transition-colors cursor-pointer ${
                  active
                    ? darkMode
                      ? 'bg-indigo-500/25 text-indigo-100 ring-1 ring-indigo-400/50'
                      : 'bg-white text-slate-900 shadow-2xs ring-1 ring-slate-200'
                    : darkMode
                      ? 'text-slate-400 hover:text-slate-100'
                      : 'text-slate-500 hover:text-slate-900'
                }`}
              >
                {stateIcons[st]}
                <span>{STATE_CONFIG[st].label}</span>
              </button>
            );
          })}
        </div>

        <span className={`text-[11px] ${darkMode ? 'text-slate-400' : 'text-slate-500'}`}>
          {STATE_CONFIG[gameState].badge}
        </span>
      </div>

      <div className="flex items-center gap-2">
        <button
          type="button"
          onClick={fireSfxBurstWithDucking}
          className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border text-[11px] font-semibold cursor-pointer ${
            darkMode
              ? 'bg-[#222222] border-[#3b3b3b] text-amber-300 hover:bg-[#303030]'
              : 'bg-white border-slate-200 text-amber-700 hover:bg-amber-50'
          }`}
        >
          <Volume2 className="w-3 h-3" />
          <span>5× SFX Burst (Auto-Duck)</span>
        </button>
        <span
          className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-md font-mono-code text-[10.5px] tabular-nums ${
            duckDb < 0
              ? 'bg-amber-500/20 text-amber-400 font-semibold'
              : darkMode
                ? 'bg-[#222222] text-slate-400'
                : 'bg-slate-100 text-slate-500'
          }`}
        >
          <Activity className="w-3 h-3" />
          {duckDb < 0 ? `${duckDb.toFixed(1)} dB ducking` : '0.0 dB'}
        </span>
      </div>
    </div>
  );
};
