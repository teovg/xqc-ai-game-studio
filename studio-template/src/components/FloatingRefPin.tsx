import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Check, Palette, X } from 'lucide-react';
import { extractImagePalette } from '../utils/colorPalette';

export interface FloatingRefPinProps {
  darkMode?: boolean;
}

export interface FloatingRefPinDetail {
  src: string;
  title?: string;
}

const PIN_EVENT = 'studio:pin-floating-ref';

export function pinFloatingReference(src: string, title?: string): void {
  if (typeof window === 'undefined') return;
  window.dispatchEvent(new CustomEvent<FloatingRefPinDetail>(PIN_EVENT, { detail: { src, title } }));
}

export const FloatingRefPin: React.FC<FloatingRefPinProps> = ({ darkMode = false }) => {
  const [open, setOpen] = useState(false);
  const [src, setSrc] = useState('');
  const [title, setTitle] = useState('Reference');
  const [opacity, setOpacity] = useState(90);
  const [grayscale, setGrayscale] = useState(false);
  const [flipped, setFlipped] = useState(false);
  const [colors, setColors] = useState<string[]>([]);
  const [extracting, setExtracting] = useState(false);
  const [copied, setCopied] = useState<string | null>(null);
  const [position, setPosition] = useState({ x: 24, y: 96 });
  const [width, setWidth] = useState(300);

  const dragRef = useRef<{ startX: number; startY: number; startPosX: number; startPosY: number } | null>(null);
  const resizeRef = useRef<{ startX: number; startWidth: number } | null>(null);
  const copiedTimer = useRef<number | null>(null);

  useEffect(() => {
    const onPin = (e: Event) => {
      const detail = (e as CustomEvent<FloatingRefPinDetail>).detail;
      if (!detail?.src) return;
      setSrc(detail.src);
      setTitle(detail.title?.trim() ? detail.title : 'Reference');
      setColors([]);
      setCopied(null);
      setGrayscale(false);
      setFlipped(false);
      setExtracting(false);
      setOpacity(90);
      setWidth(300);
      if (typeof window !== 'undefined') {
        setPosition({
          x: Math.max(16, window.innerWidth - 340),
          y: 80,
        });
      }
      setOpen(true);
    };
    window.addEventListener(PIN_EVENT, onPin);
    return () => {
      window.removeEventListener(PIN_EVENT, onPin);
      if (copiedTimer.current !== null) window.clearTimeout(copiedTimer.current);
    };
  }, []);

  const closePin = useCallback(() => {
    setOpen(false);
    setColors([]);
    setCopied(null);
  }, []);

  const handleExtractColors = useCallback(async () => {
    if (!src || extracting) return;
    setExtracting(true);
    try {
      setColors(await extractImagePalette(src, 6));
    } catch {
      setColors([]);
    } finally {
      setExtracting(false);
    }
  }, [src, extracting]);

  const copyColor = useCallback(async (hex: string) => {
    try {
      await navigator.clipboard.writeText(hex);
      setCopied(hex);
    } catch {
      setCopied(null);
    }
    if (copiedTimer.current !== null) window.clearTimeout(copiedTimer.current);
    copiedTimer.current = window.setTimeout(() => setCopied(null), 1400);
  }, []);

  const onHeaderPointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if ((e.target as HTMLElement).closest('button, input, a, textarea, select')) return;
    e.preventDefault();
    dragRef.current = { startX: e.clientX, startY: e.clientY, startPosX: position.x, startPosY: position.y };
    e.currentTarget.setPointerCapture(e.pointerId);
  };
  const onHeaderPointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    const drag = dragRef.current;
    if (!drag) return;
    setPosition({
      x: Math.max(0, drag.startPosX + (e.clientX - drag.startX)),
      y: Math.max(0, drag.startPosY + (e.clientY - drag.startY)),
    });
  };
  const endHeaderDrag = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!dragRef.current) return;
    dragRef.current = null;
    if (e.currentTarget.hasPointerCapture(e.pointerId)) e.currentTarget.releasePointerCapture(e.pointerId);
  };

  const onResizePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    e.preventDefault();
    e.stopPropagation();
    resizeRef.current = { startX: e.clientX, startWidth: width };
    e.currentTarget.setPointerCapture(e.pointerId);
  };
  const onResizePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    const resize = resizeRef.current;
    if (!resize) return;
    const maxWidth = typeof window !== 'undefined' ? Math.max(180, window.innerWidth - position.x - 16) : 640;
    setWidth(Math.max(180, Math.min(640, Math.min(resize.startWidth + (e.clientX - resize.startX), maxWidth))));
  };
  const endResize = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!resizeRef.current) return;
    resizeRef.current = null;
    if (e.currentTarget.hasPointerCapture(e.pointerId)) e.currentTarget.releasePointerCapture(e.pointerId);
  };

  if (!open || !src) return null;

  const buttonCls = darkMode
    ? 'bg-slate-800 text-slate-200 hover:bg-slate-700'
    : 'bg-slate-100 text-slate-700 hover:bg-slate-200';
  const activeButtonCls = 'bg-emerald-600 text-white hover:bg-emerald-500';

  return (
    <div
      role="dialog"
      aria-label={`Floating reference: ${title}`}
      className={`fixed z-[75] overflow-hidden rounded-xl border shadow-2xl transition-colors ${
        darkMode ? 'border-slate-600 bg-slate-900 text-slate-100' : 'border-slate-300 bg-white text-slate-800'
      }`}
      style={{ left: position.x, top: position.y, width }}
    >
      <div
        onPointerDown={onHeaderPointerDown}
        onPointerMove={onHeaderPointerMove}
        onPointerUp={endHeaderDrag}
        onPointerCancel={endHeaderDrag}
        className={`flex cursor-grab touch-none items-center justify-between gap-3 px-3 py-2 select-none active:cursor-grabbing ${
          darkMode ? 'bg-slate-800' : 'bg-slate-100'
        }`}
      >
        <span className="min-w-0 truncate text-[12px] font-bold">{title}</span>
        <button
          type="button"
          onClick={closePin}
          aria-label="Close floating reference"
          className={`shrink-0 cursor-pointer rounded-md p-1 transition-colors ${buttonCls}`}
        >
          <X className="h-4 w-4" aria-hidden="true" />
        </button>
      </div>

      <div className="relative" style={{ opacity: opacity / 100 }}>
        <img
          src={src}
          alt={title}
          draggable={false}
          className={`block max-h-[300px] w-full object-contain ${grayscale ? 'grayscale' : ''} ${
            flipped ? 'scale-x-[-1]' : ''
          }`}
        />
      </div>

      <div className={`space-y-2 px-3 py-3 ${darkMode ? 'text-slate-300' : 'text-slate-600'}`}>
        <label className="flex items-center gap-2 text-[12px] font-medium">
          <span className="shrink-0">Opacity</span>
          <input
            type="range"
            min={30}
            max={100}
            step={1}
            value={opacity}
            aria-label="Reference opacity"
            onChange={(e) => setOpacity(Number(e.target.value))}
            className="min-w-0 flex-1 cursor-pointer accent-emerald-600"
          />
          <span className="w-10 shrink-0 text-right tabular-nums">{opacity}%</span>
        </label>

        <div className="flex flex-wrap items-center gap-1.5">
          <button
            type="button"
            onClick={() => setGrayscale((v) => !v)}
            aria-pressed={grayscale}
            title="Grayscale value check"
            className={`cursor-pointer rounded-md px-2 py-1 text-[12px] font-bold transition-colors ${
              grayscale ? activeButtonCls : buttonCls
            }`}
          >
            G
          </button>
          <button
            type="button"
            onClick={() => setFlipped((v) => !v)}
            aria-pressed={flipped}
            title="Flip horizontal"
            className={`cursor-pointer rounded-md px-2 py-1 text-[12px] font-semibold transition-colors ${
              flipped ? activeButtonCls : buttonCls
            }`}
          >
            Flip
          </button>
          <button
            type="button"
            onClick={() => void handleExtractColors()}
            disabled={extracting}
            className={`inline-flex cursor-pointer items-center gap-1.5 rounded-md px-2 py-1 text-[12px] font-semibold transition-colors disabled:cursor-wait disabled:opacity-60 ${buttonCls}`}
          >
            <Palette className="h-3.5 w-3.5" aria-hidden="true" />
            {extracting ? 'Picking colors…' : 'Extract Colors'}
          </button>
          {copied ? (
            <span className="inline-flex items-center gap-1 text-[12px] font-medium text-emerald-500">
              <Check className="h-3.5 w-3.5" aria-hidden="true" />
              Copied {copied}
            </span>
          ) : null}
        </div>

        {colors.length > 0 ? (
          <div className="flex flex-wrap gap-1.5" aria-label="Extracted colors">
            {colors.map((hex) => (
              <button
                key={hex}
                type="button"
                onClick={() => void copyColor(hex)}
                title={`Copy ${hex}`}
                aria-label={`Copy ${hex}`}
                className="cursor-pointer rounded-md border border-slate-500/40 px-1.5 py-1 text-[11px] font-semibold tabular-nums transition-colors"
                style={{ backgroundColor: hex }}
              >
                <span className="rounded-sm bg-slate-950/55 px-1 text-white">{hex}</span>
              </button>
            ))}
          </div>
        ) : null}
      </div>

      <div
        role="separator"
        aria-label="Resize reference"
        onPointerDown={onResizePointerDown}
        onPointerMove={onResizePointerMove}
        onPointerUp={endResize}
        onPointerCancel={endResize}
        className={`absolute right-0 bottom-0 h-5 w-5 cursor-nwse-resize touch-none ${
          darkMode ? 'text-slate-500' : 'text-slate-400'
        }`}
      >
        <span className="absolute right-1 bottom-1 block h-2.5 w-2.5 border-r-2 border-b-2 border-current" />
      </div>
    </div>
  );
};

export default FloatingRefPin;
