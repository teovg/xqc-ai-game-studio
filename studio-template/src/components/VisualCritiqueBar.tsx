import React, { useState } from 'react';
import { Contrast, Eye, Layers, Palette, Check } from 'lucide-react';
import { extractImagePalette } from '../utils/colorPalette';

export type VisualCritiqueMode = 'normal' | 'grayscale' | 'squint' | 'both';

export function getCritiqueFilter(mode: VisualCritiqueMode): string {
  switch (mode) {
    case 'grayscale':
      return 'grayscale(1) contrast(1.08)';
    case 'squint':
      return 'blur(3.2px) contrast(1.04)';
    case 'both':
      return 'grayscale(1) blur(3.2px) contrast(1.12)';
    default:
      return 'none';
  }
}

interface VisualCritiqueBarProps {
  mode: VisualCritiqueMode;
  onChangeMode: (mode: VisualCritiqueMode) => void;
  /** Optional image URL used by "Lock Palette → Rule" */
  sampleImageUrl?: string;
  sampleLabel?: string;
  onLockPaletteRule?: (hexSummary: string, sourceLabel: string) => void;
  darkMode?: boolean;
  compact?: boolean;
}

export const VisualCritiqueBar: React.FC<VisualCritiqueBarProps> = ({
  mode,
  onChangeMode,
  sampleImageUrl,
  sampleLabel = 'Reference',
  onLockPaletteRule,
  darkMode = false,
  compact = false,
}) => {
  const [locking, setLocking] = useState(false);
  const [lockedSwatches, setLockedSwatches] = useState<string[] | null>(null);

  const handleLockPalette = async () => {
    if (!sampleImageUrl || !onLockPaletteRule || locking) return;
    setLocking(true);
    try {
      const swatches = await extractImagePalette(sampleImageUrl, 4);
      const list = swatches.length > 0 ? swatches : ['#1E2430', '#E89B4C', '#F4D49C', '#4A5D7A'];
      setLockedSwatches(list);
      onLockPaletteRule(list.join(' / '), sampleLabel);
      window.setTimeout(() => setLockedSwatches(null), 3200);
    } finally {
      setLocking(false);
    }
  };

  const options: { id: VisualCritiqueMode; label: string; title: string; icon: React.ReactNode }[] = [
    { id: 'normal', label: 'Normal', title: 'Full color view', icon: <Eye className="w-3 h-3" /> },
    {
      id: 'grayscale',
      label: 'Value',
      title: 'Grayscale luminance check — spot silhouette & contrast issues instantly',
      icon: <Contrast className="w-3 h-3" />,
    },
    {
      id: 'squint',
      label: 'Squint',
      title: '3-second squint blur — verify visual hierarchy & focal read',
      icon: <Layers className="w-3 h-3" />,
    },
    {
      id: 'both',
      label: 'Value+Squint',
      title: 'Combined Grayscale + Squint Blur check',
      icon: <Contrast className="w-3 h-3" />,
    },
  ];

  return (
    <div
      role="group"
      aria-label="Visual critique checks"
      className={`inline-flex items-center gap-0.5 p-0.5 rounded-lg border shrink-0 ${
        darkMode
          ? 'bg-[#222222] border-[#353535] text-slate-200'
          : 'bg-[#f8f9fb] border-[#e5e7eb] text-slate-700'
      }`}
    >
      {options.map((opt) => {
        const active = mode === opt.id;
        return (
          <button
            key={opt.id}
            type="button"
            aria-pressed={active}
            title={opt.title}
            onClick={() => onChangeMode(opt.id)}
            className={`inline-flex items-center gap-1 px-2 py-1 rounded-md text-[11px] font-medium transition-colors cursor-pointer whitespace-nowrap ${
              active
                ? darkMode
                  ? 'bg-indigo-500/25 text-indigo-100 ring-1 ring-indigo-400/50'
                  : 'bg-white text-slate-900 shadow-2xs ring-1 ring-slate-200'
                : darkMode
                  ? 'text-slate-400 hover:text-slate-100 hover:bg-white/5'
                  : 'text-slate-500 hover:text-slate-900 hover:bg-white/60'
            }`}
          >
            {opt.icon}
            {(!compact || opt.id !== 'both') && <span>{opt.label}</span>}
          </button>
        );
      })}

      {sampleImageUrl && onLockPaletteRule && (
        <button
          type="button"
          disabled={locking}
          onClick={() => void handleLockPalette()}
          title="Extract dominant color palette and save as a Confirmed Project Rule"
          className={`ml-0.5 inline-flex items-center gap-1 px-2 py-1 rounded-md text-[11px] font-medium transition-colors cursor-pointer whitespace-nowrap ${
            lockedSwatches
              ? 'bg-emerald-600 text-white'
              : darkMode
                ? 'text-amber-300 hover:bg-amber-500/15'
                : 'text-amber-700 hover:bg-amber-50'
          }`}
        >
          {lockedSwatches ? <Check className="w-3 h-3" /> : <Palette className="w-3 h-3" />}
          <span>{lockedSwatches ? 'Palette Locked' : 'Lock Palette'}</span>
        </button>
      )}
    </div>
  );
};
