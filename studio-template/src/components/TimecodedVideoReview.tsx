import React, { useRef, useState } from 'react';
import { Film, MapPin, Play, Pause, Send, Trash2, Upload, X } from 'lucide-react';

export interface TimecodedPin {
  id: string;
  timeSec: number;
  note: string;
  xPct: number;
  yPct: number;
}

function formatTimecode(sec: number): string {
  const mins = Math.floor(sec / 60);
  const rem = sec % 60;
  return `${mins}:${rem < 10 ? '0' : ''}${rem.toFixed(1)}`;
}

interface TimecodedVideoReviewProps {
  open: boolean;
  onClose: () => void;
  clipTitle: string;
  darkMode?: boolean;
  onSendPinToQueue: (pin: TimecodedPin, clipTitle: string) => void;
}

export const TimecodedVideoReview: React.FC<TimecodedVideoReviewProps> = ({
  open,
  onClose,
  clipTitle,
  darkMode = false,
  onSendPinToQueue,
}) => {
  const [videoUrl, setVideoUrl] = useState<string | null>(null);
  const [videoName, setVideoName] = useState<string>(clipTitle);
  const [duration, setDuration] = useState<number>(12.0);
  const [currentTime, setCurrentTime] = useState<number>(4.2);
  const [playing, setPlaying] = useState<boolean>(false);
  const [pins, setPins] = useState<TimecodedPin[]>([
    { id: 'pin-1', timeSec: 2.4, note: 'Jump takeoff feels 2 frames floaty — tighten initial impulse', xPct: 44, yPct: 38 },
    { id: 'pin-2', timeSec: 6.8, note: 'Lantern cape clips shoulder on sharp turn', xPct: 62, yPct: 52 },
  ]);
  const [draftNote, setDraftNote] = useState<string>('');
  const [draftCoord, setDraftCoord] = useState<{ xPct: number; yPct: number } | null>(null);
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const fileRef = useRef<HTMLInputElement | null>(null);

  if (!open) return null;

  const handleUploadClip = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (videoUrl) URL.revokeObjectURL(videoUrl);
    const url = URL.createObjectURL(file);
    setVideoUrl(url);
    setVideoName(file.name);
    setCurrentTime(0);
    setPlaying(false);
    e.target.value = '';
  };

  const togglePlay = () => {
    const v = videoRef.current;
    if (v && videoUrl) {
      if (v.paused) {
        void v.play();
        setPlaying(true);
      } else {
        v.pause();
        setPlaying(false);
      }
    } else {
      setPlaying((p) => !p);
    }
  };

  const seekTo = (sec: number) => {
    const clamped = Math.max(0, Math.min(duration, sec));
    setCurrentTime(clamped);
    if (videoRef.current && videoUrl) {
      videoRef.current.currentTime = clamped;
    }
  };

  const handleAddPin = (e: React.FormEvent) => {
    e.preventDefault();
    const clean = draftNote.trim();
    if (!clean) return;
    const pin: TimecodedPin = {
      id: `pin-${Date.now().toString(36)}`,
      timeSec: Number(currentTime.toFixed(1)),
      note: clean,
      xPct: draftCoord?.xPct ?? 50,
      yPct: draftCoord?.yPct ?? 45,
    };
    setPins((prev) => [...prev, pin].sort((a, b) => a.timeSec - b.timeSec));
    setDraftNote('');
    setDraftCoord(null);
  };

  return (
    <div
      className="fixed inset-0 z-[80] bg-slate-950/60 backdrop-blur-[2px] flex items-center justify-center p-4"
      onClick={onClose}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label="Timecoded Video Review Pins"
        onClick={(e) => e.stopPropagation()}
        className={`w-full max-w-3xl rounded-2xl border shadow-2xl overflow-hidden flex flex-col max-h-[88vh] ${
          darkMode ? 'bg-[#1b1b1b] border-[#353535] text-slate-100' : 'bg-white border-slate-200 text-slate-900'
        }`}
      >
        <div className={`px-5 py-3.5 border-b flex items-center justify-between gap-2 ${darkMode ? 'border-[#303030]' : 'border-slate-200'}`}>
          <div className="flex items-center gap-2 min-w-0">
            <Film className="w-4 h-4 text-fuchsia-400 shrink-0" />
            <h2 className="text-[14px] font-semibold truncate">Timecoded Video Review · {videoName}</h2>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => fileRef.current?.click()}
              className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg border text-[11.5px] font-medium cursor-pointer ${
                darkMode
                  ? 'bg-[#222222] border-[#353535] text-slate-200 hover:bg-[#303030]'
                  : 'bg-slate-50 border-slate-200 text-slate-700 hover:bg-slate-100'
              }`}
            >
              <Upload className="w-3 h-3" />
              <span>Load .mp4 / .webm</span>
            </button>
            <input ref={fileRef} type="file" accept="video/mp4,video/webm" className="hidden" onChange={handleUploadClip} />
            <button
              type="button"
              onClick={onClose}
              aria-label="Close Video Review"
              className="p-1.5 rounded-lg hover:bg-white/10 cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        <div className="p-5 space-y-4 overflow-y-auto">
          {/* Frame Stage (click anywhere on frame to place spatial callout pin) */}
          <div
            onClick={(e) => {
              const rect = e.currentTarget.getBoundingClientRect();
              const xPct = Math.round(((e.clientX - rect.left) / rect.width) * 100);
              const yPct = Math.round(((e.clientY - rect.top) / rect.height) * 100);
              setDraftCoord({ xPct, yPct });
            }}
            className="relative aspect-video rounded-xl overflow-hidden bg-slate-950 border border-slate-700 cursor-crosshair select-none"
          >
            {videoUrl ? (
              <video
                ref={videoRef}
                src={videoUrl}
                onLoadedMetadata={(e) => setDuration(e.currentTarget.duration || 12)}
                onTimeUpdate={(e) => setCurrentTime(e.currentTarget.currentTime)}
                onEnded={() => setPlaying(false)}
                className="w-full h-full object-contain"
              />
            ) : (
              <div className="w-full h-full flex flex-col items-center justify-center text-slate-300 bg-gradient-to-br from-slate-900 via-[#1b1b1b] to-indigo-950/60">
                <div className="text-[12px] uppercase tracking-widest text-indigo-300 font-semibold">
                  Playtest / Anim Clip Stage
                </div>
                <div className="mt-1 text-[28px] font-mono-code font-bold tabular-nums text-white">
                  {formatTimecode(currentTime)}
                </div>
                <div className="mt-1 text-[11.5px] text-slate-400">
                  Click anywhere on frame to drop a pin · Or load any .mp4 / .webm clip
                </div>
              </div>
            )}

            {/* Active pins within ±0.4s of playhead */}
            {pins
              .filter((p) => Math.abs(p.timeSec - currentTime) <= 0.6)
              .map((p, i) => (
                <div
                  key={p.id}
                  style={{ left: `${p.xPct}%`, top: `${p.yPct}%` }}
                  className="absolute -translate-x-1/2 -translate-y-1/2 pointer-events-none"
                >
                  <div className="w-6 h-6 rounded-full bg-fuchsia-500 text-white text-[11px] font-bold flex items-center justify-center ring-2 ring-white shadow-lg">
                    {i + 1}
                  </div>
                </div>
              ))}

            {draftCoord && (
              <div
                style={{ left: `${draftCoord.xPct}%`, top: `${draftCoord.yPct}%` }}
                className="absolute -translate-x-1/2 -translate-y-1/2 pointer-events-none"
              >
                <div className="w-6 h-6 rounded-full bg-amber-400 text-slate-950 flex items-center justify-center ring-2 ring-white animate-pulse">
                  <MapPin className="w-3.5 h-3.5" />
                </div>
              </div>
            )}
          </div>

          {/* Scrubber + Pin Markers */}
          <div className="space-y-1.5">
            <div className="flex items-center gap-3">
              <button
                type="button"
                onClick={togglePlay}
                className="px-2.5 py-1 rounded-lg bg-indigo-500 hover:bg-indigo-400 text-white text-[12px] font-semibold inline-flex items-center gap-1 cursor-pointer"
              >
                {playing ? <Pause className="w-3.5 h-3.5" /> : <Play className="w-3.5 h-3.5" />}
                <span>{playing ? 'Pause' : 'Play'}</span>
              </button>
              <div className="relative flex-1 flex items-center">
                <input
                  type="range"
                  min={0}
                  max={duration}
                  step={0.1}
                  value={currentTime}
                  onChange={(e) => seekTo(Number(e.target.value))}
                  aria-label="Video timeline scrubber"
                  className="w-full accent-indigo-500 cursor-pointer"
                />
                {pins.map((p) => (
                  <button
                    key={p.id}
                    type="button"
                    onClick={() => seekTo(p.timeSec)}
                    title={`${formatTimecode(p.timeSec)} — ${p.note}`}
                    style={{ left: `${Math.min(98, Math.max(2, (p.timeSec / Math.max(0.1, duration)) * 100))}%` }}
                    className="absolute -top-2.5 -translate-x-1/2 w-2.5 h-2.5 rounded-full bg-fuchsia-500 ring-2 ring-white cursor-pointer"
                  />
                ))}
              </div>
              <span className="text-[12px] font-mono-code tabular-nums shrink-0">
                {formatTimecode(currentTime)} / {formatTimecode(duration)}
              </span>
            </div>

            <form onSubmit={handleAddPin} className="flex items-center gap-2 pt-1">
              <input
                type="text"
                value={draftNote}
                onChange={(e) => setDraftNote(e.target.value)}
                placeholder={`Pin note at ${formatTimecode(currentTime)} (click frame to set target dot)...`}
                className={`flex-1 h-9 px-3 rounded-xl border text-[12.5px] outline-none ${
                  darkMode
                    ? 'bg-[#161616] border-[#3b3b3b] text-white placeholder:text-slate-500 focus:border-fuchsia-400'
                    : 'bg-white border-slate-200 text-slate-900 placeholder:text-slate-400 focus:border-fuchsia-500'
                }`}
              />
              <button
                type="submit"
                disabled={!draftNote.trim()}
                className="h-9 px-3.5 rounded-xl bg-fuchsia-600 hover:bg-fuchsia-500 text-white text-[12px] font-semibold inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-40"
              >
                <MapPin className="w-3.5 h-3.5" />
                <span>Pin @ {formatTimecode(currentTime)}</span>
              </button>
            </form>
          </div>

          {/* Pins List */}
          <div className="space-y-1.5">
            {pins.map((pin) => (
              <div
                key={pin.id}
                className={`rounded-xl border px-3 py-2 flex items-center justify-between gap-2 text-[12px] ${
                  darkMode ? 'bg-[#222222] border-[#353535]' : 'bg-slate-50 border-slate-200'
                }`}
              >
                <button
                  type="button"
                  onClick={() => seekTo(pin.timeSec)}
                  className="px-2 py-0.5 rounded-md bg-fuchsia-500/20 text-fuchsia-400 font-mono-code font-semibold tabular-nums cursor-pointer shrink-0"
                >
                  {formatTimecode(pin.timeSec)}
                </button>
                <span className="flex-1 min-w-0 truncate">{pin.note}</span>
                <button
                  type="button"
                  onClick={() => onSendPinToQueue(pin, videoName)}
                  className="inline-flex items-center gap-1 px-2 py-1 rounded-md bg-indigo-500 hover:bg-indigo-400 text-white text-[11px] font-semibold cursor-pointer shrink-0"
                >
                  <Send className="w-3 h-3" />
                  <span>Queue</span>
                </button>
                <button
                  type="button"
                  aria-label="Delete pin"
                  onClick={() => setPins((prev) => prev.filter((p) => p.id !== pin.id))}
                  className="p-1 text-slate-400 hover:text-red-400 cursor-pointer shrink-0"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                </button>
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
};
