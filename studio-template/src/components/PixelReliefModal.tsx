import React, { useEffect, useState } from 'react';
import { X, Box, Sparkles, Download, Upload, Layers } from 'lucide-react';
import {
  buildPixelGrid,
  buildReliefGlb,
  triggerBlobDownload,
  type PixelGridResult,
} from '../utils/pixelReliefExporter';

interface PixelReliefModalProps {
  open: boolean;
  onClose: () => void;
  initialImageUrl?: string;
  initialName?: string;
  paletteHex?: string[];
  darkMode?: boolean;
}

const DEFAULT_PALETTE = ['#17120E', '#D99B4E', '#F8F1E5', '#C83923', '#3E6B5C', '#425578'];

export const PixelReliefModal: React.FC<PixelReliefModalProps> = ({
  open,
  onClose,
  initialImageUrl,
  initialName = 'prop',
  paletteHex,
  darkMode = false,
}) => {
  const [sourceFile, setSourceFile] = useState<File | null>(null);
  const [sourceLabel, setSourceLabel] = useState(initialName);
  const [longestEdge, setLongestEdge] = useState(64);
  const [depthPct, setDepthPct] = useState(14);
  const [snapPalette, setSnapPalette] = useState(false);
  const [grid, setGrid] = useState<PixelGridResult | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const activePalette = paletteHex && paletteHex.length > 0 ? paletteHex : DEFAULT_PALETTE;
  const activeSource: string | File | null = sourceFile ?? initialImageUrl ?? null;

  useEffect(() => {
    if (!open) return;
    setSourceFile(null);
    setSourceLabel(initialName);
  }, [open, initialName, initialImageUrl]);

  useEffect(() => {
    if (!open || !activeSource) {
      setGrid(null);
      return;
    }
    let cancelled = false;
    setBusy(true);
    setError(null);
    buildPixelGrid(activeSource, longestEdge, snapPalette ? activePalette : [])
      .then((res) => {
        if (!cancelled) setGrid(res);
      })
      .catch((err) => {
        if (!cancelled) setError(err instanceof Error ? err.message : 'Conversion failed.');
      })
      .finally(() => {
        if (!cancelled) setBusy(false);
      });
    return () => {
      cancelled = true;
    };
  }, [open, activeSource, longestEdge, snapPalette, activePalette]);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onClose]);

  if (!open) return null;

  const slug = sourceLabel.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'prop';

  const handleDownloadPng = () => {
    if (!grid) return;
    triggerBlobDownload(grid.pngBlob, `${slug}-${grid.width}x${grid.height}.png`);
  };

  const handleDownloadGlb = async () => {
    if (!grid) return;
    try {
      setBusy(true);
      const glb = await buildReliefGlb(grid, depthPct);
      triggerBlobDownload(glb, `${slug}-relief.glb`);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'GLB export failed.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-black/45 backdrop-blur-[2px] flex items-center justify-center p-4"
      onClick={onClose}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label="2D to Pixel Art and 3D Relief Converter"
        className={`w-full max-w-[660px] rounded-2xl border shadow-2xl overflow-hidden ${
          darkMode
            ? 'bg-[#1b1b1b] border-[#2e2e32] text-slate-100'
            : 'bg-white border-[#e5e7eb] text-[#111827]'
        }`}
        onClick={(e) => e.stopPropagation()}
      >
        <div
          className={`px-5 py-3.5 border-b flex items-center justify-between ${
            darkMode ? 'border-[#2a2a2e]' : 'border-[#e5e7eb]'
          }`}
        >
          <div className="flex items-center gap-2">
            <Box className="w-4 h-4 text-sky-500" />
            <div>
              <h2 className="text-[14px] font-semibold leading-tight">
                Local 2D → Pixel Art &amp; 3D Relief (.glb)
              </h2>
              <p className={`text-[11.5px] ${darkMode ? 'text-slate-400' : 'text-slate-500'}`}>
                Instant zero-VRAM conversion for signs, coins, badges, icons &amp; cutout props
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close converter"
            className={`p-1.5 rounded-lg cursor-pointer ${
              darkMode ? 'hover:bg-[#2c2c32] text-slate-400' : 'hover:bg-slate-100 text-slate-500'
            }`}
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-5 grid grid-cols-1 sm:grid-cols-[240px_1fr] gap-5">
          {/* Preview Box */}
          <div
            className={`rounded-xl border aspect-square flex flex-col items-center justify-center p-3 relative overflow-hidden ${
              darkMode
                ? 'bg-[#121214] border-[#2c2c32]'
                : 'bg-[#f3f4f6] border-[#e5e7eb]'
            }`}
          >
            {grid ? (
              <img
                src={grid.dataUrl}
                alt={sourceLabel}
                className="w-full h-full object-contain"
                style={{ imageRendering: 'pixelated' }}
              />
            ) : (
              <span className={`text-[12px] text-center ${darkMode ? 'text-slate-400' : 'text-slate-500'}`}>
                {busy ? 'Converting...' : 'Pick or drop a PNG image'}
              </span>
            )}
            {grid && (
              <span className="absolute bottom-2 right-2 px-2 py-0.5 rounded bg-black/75 text-white text-[10.5px] font-mono">
                {grid.width}×{grid.height} px
              </span>
            )}
          </div>

          {/* Controls */}
          <div className="flex flex-col justify-between gap-4">
            <div className="space-y-3.5">
              <div className="flex items-center justify-between gap-2">
                <span className="text-[12px] font-semibold truncate">{sourceLabel}</span>
                <label
                  className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg border text-[11.5px] font-medium cursor-pointer shrink-0 ${
                    darkMode
                      ? 'bg-[#242428] border-[#34343a] text-slate-200 hover:bg-[#2c2c32]'
                      : 'bg-[#f8f9fb] border-[#e5e7eb] text-[#374151] hover:bg-white'
                  }`}
                >
                  <Upload className="w-3.5 h-3.5" />
                  <span>Choose PNG</span>
                  <input
                    type="file"
                    accept="image/png,image/webp,image/jpeg"
                    className="hidden"
                    onChange={(e) => {
                      const f = e.target.files?.[0];
                      if (f) {
                        setSourceFile(f);
                        setSourceLabel(f.name.replace(/\.[^.]+$/, ''));
                      }
                      e.target.value = '';
                    }}
                  />
                </label>
              </div>

              <div>
                <div className="flex justify-between text-[11.5px] mb-1">
                  <span>Longest edge</span>
                  <span className="font-mono font-semibold">{longestEdge} px</span>
                </div>
                <div className="flex gap-1.5">
                  {[32, 64, 96, 128].map((sz) => (
                    <button
                      key={sz}
                      type="button"
                      onClick={() => setLongestEdge(sz)}
                      className={`flex-1 py-1 rounded-lg border text-[11.5px] font-medium cursor-pointer ${
                        longestEdge === sz
                          ? 'bg-sky-600 border-sky-500 text-white'
                          : darkMode
                            ? 'bg-[#222226] border-[#32323a] text-slate-300'
                            : 'bg-[#f8f9fb] border-[#e5e7eb] text-[#374151]'
                      }`}
                    >
                      {sz}px
                    </button>
                  ))}
                </div>
              </div>

              <div>
                <div className="flex justify-between text-[11.5px] mb-1">
                  <span>3D Relief Depth</span>
                  <span className="font-mono font-semibold">{depthPct}%</span>
                </div>
                <input
                  type="range"
                  min={4}
                  max={30}
                  value={depthPct}
                  onChange={(e) => setDepthPct(Number(e.target.value))}
                  className="w-full accent-sky-500"
                />
              </div>

              <label className="flex items-center justify-between gap-2 text-[12px] cursor-pointer">
                <span className="flex items-center gap-1.5">
                  <Sparkles className="w-3.5 h-3.5 text-amber-400" />
                  <span>Snap to Game Bible palette</span>
                </span>
                <input
                  type="checkbox"
                  checked={snapPalette}
                  onChange={(e) => setSnapPalette(e.target.checked)}
                  className="accent-sky-500"
                />
              </label>

              {error && (
                <div className="text-[11.5px] text-rose-400">{error}</div>
              )}
            </div>

            <div className="flex flex-wrap gap-2 pt-2 border-t border-inherit">
              <button
                type="button"
                disabled={!grid || busy}
                onClick={handleDownloadPng}
                className={`flex-1 inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-xl border text-[12px] font-semibold cursor-pointer ${
                  darkMode
                    ? 'bg-[#242428] border-[#383842] text-slate-100 hover:bg-[#2d2d34]'
                    : 'bg-[#f8f9fb] border-[#d1d5db] text-[#111827] hover:bg-white'
                } disabled:opacity-45`}
              >
                <Download className="w-3.5 h-3.5" />
                <span>Pixel PNG</span>
              </button>
              <button
                type="button"
                disabled={!grid || busy}
                onClick={handleDownloadGlb}
                className="flex-1 inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-xl bg-sky-600 hover:bg-sky-500 text-white text-[12px] font-semibold cursor-pointer disabled:opacity-45"
              >
                <Layers className="w-3.5 h-3.5" />
                <span>3D Relief .glb</span>
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
