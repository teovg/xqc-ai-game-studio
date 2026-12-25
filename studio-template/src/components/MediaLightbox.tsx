import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  X,
  ZoomIn,
  ZoomOut,
  Volume2,
  FileText,
  ChevronLeft,
  ChevronRight,
  Copy,
  Pin,
  Check,
  Layers,
  Palette,
} from 'lucide-react';

export interface MediaLightboxItem {
  src?: string;
  title: string;
  subtitle?: string;
  kind?: 'image' | 'video' | 'audio' | 'file';
}

export interface MediaLightboxPayload {
  src?: string;
  title: string;
  subtitle?: string;
  kind?: 'image' | 'video' | 'audio' | 'file';
  items?: MediaLightboxItem[];
  initialIndex?: number;
}

const LIGHTBOX_EVENT = 'studio:open-lightbox';
const MIN_SCALE = 0.5;
const MAX_SCALE = 4;

export function openMediaLightbox(payload: MediaLightboxPayload): void {
  if (typeof window === 'undefined') return;
  window.dispatchEvent(new CustomEvent<MediaLightboxPayload>(LIGHTBOX_EVENT, { detail: payload }));
}

const clampScale = (n: number): number => Math.min(MAX_SCALE, Math.max(MIN_SCALE, n));

async function blobToPng(blob: Blob): Promise<Blob> {
  if (blob.type === 'image/png') return blob;
  const bitmap = await createImageBitmap(blob);
  const canvas = document.createElement('canvas');
  canvas.width = bitmap.width;
  canvas.height = bitmap.height;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Canvas unavailable');
  ctx.drawImage(bitmap, 0, 0);
  return new Promise<Blob>((resolve, reject) => {
    canvas.toBlob((b) => (b ? resolve(b) : reject(new Error('Encode failed'))), 'image/png');
  });
}

async function samplePalette(src: string): Promise<string[]> {
  return new Promise((resolve) => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => {
      try {
        const size = 48;
        const canvas = document.createElement('canvas');
        canvas.width = size;
        canvas.height = size;
        const ctx = canvas.getContext('2d', { willReadFrequently: true });
        if (!ctx) return resolve([]);
        const w = img.naturalWidth || img.width;
        const h = img.naturalHeight || img.height;
        const side = Math.max(1, Math.min(w, h));
        ctx.drawImage(img, (w - side) / 2, (h - side) / 2, side, side, 0, 0, size, size);
        const px = ctx.getImageData(0, 0, size, size).data;
        const bins = new Map<number, [number, number, number, number]>();
        for (let i = 0; i < px.length; i += 4) {
          if (px[i + 3] < 160) continue;
          const r = px[i];
          const g = px[i + 1];
          const b = px[i + 2];
          const key = ((r >> 4) << 8) | ((g >> 4) << 4) | (b >> 4);
          const bin = bins.get(key);
          if (bin) {
            bin[0] += r;
            bin[1] += g;
            bin[2] += b;
            bin[3] += 1;
          } else {
            bins.set(key, [r, g, b, 1]);
          }
        }
        const ranked = [...bins.values()].sort((a, b) => b[3] - a[3]);
        const picked: [number, number, number][] = [];
        for (let minDist = 46; minDist >= 0 && picked.length < 6; minDist -= 12) {
          for (const [sr, sg, sb, n] of ranked) {
            if (picked.length >= 6) break;
            const r = Math.round(sr / n);
            const g = Math.round(sg / n);
            const b = Math.round(sb / n);
            const luma = 0.299 * r + 0.587 * g + 0.114 * b;
            if (minDist === 46 && (luma > 246 || luma < 9)) continue;
            if (picked.some(([pr, pg, pb]) => Math.hypot(pr - r, pg - g, pb - b) < minDist)) {
              continue;
            }
            picked.push([r, g, b]);
          }
        }
        const toHex = (n: number) => n.toString(16).padStart(2, '0').toUpperCase();
        resolve(picked.map(([r, g, b]) => `#${toHex(r)}${toHex(g)}${toHex(b)}`));
      } catch {
        resolve([]);
      }
    };
    img.onerror = () => resolve([]);
    img.src = src;
  });
}

export const MediaLightbox: React.FC = () => {
  const [payload, setPayload] = useState<MediaLightboxPayload | null>(null);
  const [index, setIndex] = useState(0);
  const [scale, setScale] = useState(1);
  const [pan, setPan] = useState({ x: 0, y: 0 });
  const [flash, setFlash] = useState<string | null>(null);
  const [palette, setPalette] = useState<string[] | null>(null);
  const [samplingColors, setSamplingColors] = useState(false);
  const dragRef = useRef<{
    sx: number;
    sy: number;
    px: number;
    py: number;
    button: number;
  } | null>(null);
  const flashTimer = useRef<number | null>(null);

  const items: MediaLightboxItem[] = payload
    ? payload.items && payload.items.length > 0
      ? payload.items
      : [{ src: payload.src, title: payload.title, subtitle: payload.subtitle, kind: payload.kind }]
    : [];
  const hasGallery = items.length > 1;
  const safeIndex = items.length > 0 ? Math.min(Math.max(0, index), items.length - 1) : 0;
  const active: MediaLightboxItem | null = items[safeIndex] ?? null;

  const resetView = useCallback(() => {
    setScale(1);
    setPan({ x: 0, y: 0 });
  }, []);

  const showFlash = useCallback((msg: string) => {
    setFlash(msg);
    if (flashTimer.current !== null) window.clearTimeout(flashTimer.current);
    flashTimer.current = window.setTimeout(() => setFlash(null), 1400);
  }, []);

  useEffect(
    () => () => {
      if (flashTimer.current !== null) window.clearTimeout(flashTimer.current);
    },
    []
  );

  useEffect(() => {
    const onOpen = (e: Event) => {
      const ce = e as CustomEvent<MediaLightboxPayload>;
      if (ce.detail) {
        setPayload(ce.detail);
        setIndex(ce.detail.initialIndex ?? 0);
        setScale(1);
        setPan({ x: 0, y: 0 });
        setFlash(null);
        setPalette(null);
      }
    };
    window.addEventListener(LIGHTBOX_EVENT, onOpen);
    return () => window.removeEventListener(LIGHTBOX_EVENT, onOpen);
  }, []);

  const goTo = useCallback(
    (delta: number) => {
      if (items.length < 2) return;
      setIndex((i) => (i + delta + items.length) % items.length);
      setScale(1);
      setPan({ x: 0, y: 0 });
      setPalette(null);
    },
    [items.length]
  );

  useEffect(() => {
    if (!payload) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        e.stopPropagation();
        setPayload(null);
        return;
      }
      if (e.key === 'ArrowLeft' && items.length > 1) {
        e.preventDefault();
        e.stopPropagation();
        goTo(-1);
      } else if (e.key === 'ArrowRight' && items.length > 1) {
        e.preventDefault();
        e.stopPropagation();
        goTo(1);
      } else if (e.key === '0') {
        e.preventDefault();
        resetView();
      }
    };
    window.addEventListener('keydown', onKeyDown, true);
    return () => window.removeEventListener('keydown', onKeyDown, true);
  }, [payload, items.length, goTo, resetView]);

  if (!payload || !active) return null;

  const src = active.src;
  const isAudio =
    active.kind === 'audio' || Boolean(src && /\.(mp3|wav|ogg|m4a)(\?|$)/i.test(src));
  const isVideo =
    !isAudio && (active.kind === 'video' || Boolean(src && /\.(mp4|webm|mov)(\?|$)/i.test(src)));
  const isImage = !isAudio && !isVideo && Boolean(src);

  const handleCopyImage = async () => {
    if (!src) return;
    try {
      const res = await fetch(src);
      const blob = await res.blob();
      if (typeof ClipboardItem !== 'undefined' && navigator.clipboard?.write) {
        const png = await blobToPng(blob);
        await navigator.clipboard.write([new ClipboardItem({ [png.type]: png })]);
      } else {
        await navigator.clipboard.writeText(src.startsWith('data:') ? active.title : src);
      }
      showFlash('Copied');
    } catch {
      try {
        await navigator.clipboard.writeText(src.startsWith('data:') ? active.title : src);
        showFlash('Copied');
      } catch {
        showFlash('Copy unavailable');
      }
    }
  };

  const handlePin = () => {
    window.dispatchEvent(new CustomEvent<MediaLightboxItem>('studio:pin-to-canvas', { detail: active }));
    showFlash('Pinned');
  };

  const handlePinFloatingRef = () => {
    if (!src) return;
    window.dispatchEvent(
      new CustomEvent<{ src: string; title: string }>('studio:pin-floating-ref', {
        detail: { src, title: active.title },
      })
    );
    showFlash('Pinned');
  };

  const handleExtractColors = async () => {
    if (!src || samplingColors) return;
    setSamplingColors(true);
    try {
      const colors = await samplePalette(src);
      setPalette(colors);
      if (colors.length === 0) showFlash('Colors unavailable');
    } finally {
      setSamplingColors(false);
    }
  };

  const handleCopyHex = async (hex: string) => {
    try {
      await navigator.clipboard.writeText(hex);
      showFlash(`Copied ${hex}`);
    } catch {
      showFlash('Copy unavailable');
    }
  };

  const onWheel = (e: React.WheelEvent<HTMLDivElement>) => {
    if (!isImage) return;
    const factor = Math.exp(-e.deltaY * 0.0015);
    setScale((s) => {
      const next = clampScale(s * factor);
      if (next <= 1) setPan({ x: 0, y: 0 });
      return next;
    });
  };

  const onPointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!isImage || scale <= 1) return;
    const isPrimary = e.button === 0;
    const isMiddle = e.button === 1;
    if (!isPrimary && !isMiddle) return;
    if (isMiddle) e.preventDefault();
    try {
      e.currentTarget.setPointerCapture(e.pointerId);
    } catch {
      // Pointer capture can fail if the pointer was already released.
    }
    dragRef.current = { sx: e.clientX, sy: e.clientY, px: pan.x, py: pan.y, button: e.button };
  };
  const onPointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    const d = dragRef.current;
    if (!d) return;
    setPan({ x: d.px + (e.clientX - d.sx), y: d.py + (e.clientY - d.sy) });
  };
  const releaseDrag = (e: React.PointerEvent<HTMLDivElement>) => {
    dragRef.current = null;
    if (e.currentTarget.hasPointerCapture(e.pointerId)) {
      e.currentTarget.releasePointerCapture(e.pointerId);
    }
  };
  const onPointerUp = (e: React.PointerEvent<HTMLDivElement>) => {
    const d = dragRef.current;
    if (!d) return;
    if (e.button >= 0 && e.button !== d.button) return;
    releaseDrag(e);
  };
  const onPointerCancel = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!dragRef.current) return;
    releaseDrag(e);
  };

  const btnCls =
    'inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-slate-800 hover:bg-slate-700 text-[12px] font-medium text-slate-200 cursor-pointer transition-colors';
  const navCls =
    'absolute top-1/2 -translate-y-1/2 p-2 rounded-full bg-slate-900/85 hover:bg-slate-700 border border-slate-600 text-slate-100 cursor-pointer transition-colors z-10';

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={`Preview ${active.title}`}
      className="fixed inset-0 z-[80] bg-slate-950/80 backdrop-blur-sm flex items-center justify-center p-6"
      onClick={() => setPayload(null)}
    >
      <div
        className="relative max-w-[92vw] max-h-[90vh] flex flex-col rounded-2xl bg-slate-900 border border-slate-700 shadow-2xl overflow-hidden text-white"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2 px-4 py-3 border-b border-slate-800 bg-slate-900/95">
          <div className="min-w-0">
            <div className="text-[13px] font-bold truncate">{active.title}</div>
            {active.subtitle && (
              <div className="text-[12px] text-slate-400 truncate">{active.subtitle}</div>
            )}
          </div>
          <div className="flex flex-wrap items-center justify-end gap-1.5 shrink-0">
            {flash && (
              <span
                role="status"
                className="inline-flex items-center gap-1 px-2 py-1 rounded-lg bg-emerald-900/60 text-emerald-200 text-[12px] font-medium"
              >
                <Check className="w-3.5 h-3.5" />
                {flash}
              </span>
            )}
            {hasGallery && (
              <span className="px-2 text-[12px] font-medium text-slate-300 tabular-nums">
                {safeIndex + 1} / {items.length}
              </span>
            )}
            {isImage && (
              <>
                <button type="button" onClick={handleCopyImage} className={btnCls}>
                  <Copy className="w-3.5 h-3.5" />
                  <span>Copy image</span>
                </button>
                <button
                  type="button"
                  onClick={handleExtractColors}
                  disabled={samplingColors}
                  title="Pull the main colors out of this image"
                  className={`${btnCls} disabled:opacity-50 disabled:cursor-wait`}
                >
                  <Palette className="w-3.5 h-3.5" />
                  <span>{samplingColors ? 'Sampling…' : 'Extract Colors'}</span>
                </button>
                <button
                  type="button"
                  onClick={() => (scale === 1 ? setScale(2) : resetView())}
                  className={btnCls}
                >
                  {scale === 1 ? <ZoomIn className="w-3.5 h-3.5" /> : <ZoomOut className="w-3.5 h-3.5" />}
                  <span>{scale === 1 ? 'Zoom' : 'Fit'}</span>
                </button>
                <button
                  type="button"
                  onClick={handlePinFloatingRef}
                  title="Pin as a floating reference you can drag over the studio"
                  className={btnCls}
                >
                  <Layers className="w-3.5 h-3.5" />
                  <span>Pin floating ref</span>
                </button>
              </>
            )}
            <button type="button" onClick={handlePin} className={btnCls}>
              <Pin className="w-3.5 h-3.5" />
              <span>Pin to Canvas</span>
            </button>
            <button
              type="button"
              onClick={() => setPayload(null)}
              aria-label="Close preview"
              className="p-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-300 hover:text-white cursor-pointer transition-colors"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {isImage && palette && palette.length > 0 && (
          <div className="flex flex-wrap items-center gap-2 px-4 py-2 border-b border-slate-800 bg-slate-900/80 text-[11px] text-slate-300">
            <span className="font-semibold text-slate-400">Colors</span>
            <div className="flex flex-wrap items-center gap-1.5">
              {palette.map((hex) => (
                <button
                  key={hex}
                  type="button"
                  onClick={() => handleCopyHex(hex)}
                  title={`Click to copy ${hex}`}
                  aria-label={`Copy color ${hex}`}
                  className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded-md border border-slate-700 bg-slate-800/80 hover:border-slate-500 cursor-pointer transition-colors"
                >
                  <span
                    className="w-3.5 h-3.5 rounded-sm border border-white/15 shrink-0"
                    style={{ backgroundColor: hex }}
                  />
                  <span className="font-mono text-[11px] tabular-nums">{hex}</span>
                </button>
              ))}
            </div>
          </div>
        )}

        <div
          className="relative flex-1 overflow-hidden flex items-center justify-center p-4 bg-slate-950/70 min-w-[360px] min-h-[220px]"
          onWheel={onWheel}
          onPointerDown={onPointerDown}
          onPointerMove={onPointerMove}
          onPointerUp={onPointerUp}
          onPointerCancel={onPointerCancel}
          onMouseDown={(e) => {
            if (e.button === 1) e.preventDefault();
          }}
          onAuxClick={(e) => {
            if (e.button === 1) e.preventDefault();
          }}
        >
          {hasGallery && (
            <>
              <button
                type="button"
                aria-label="Previous"
                onClick={() => goTo(-1)}
                className={`${navCls} left-3`}
              >
                <ChevronLeft className="w-5 h-5" />
              </button>
              <button
                type="button"
                aria-label="Next"
                onClick={() => goTo(1)}
                className={`${navCls} right-3`}
              >
                <ChevronRight className="w-5 h-5" />
              </button>
            </>
          )}
          {isImage && src ? (
            <img
              src={src}
              alt={active.title}
              draggable={false}
              onDoubleClick={resetView}
              style={{ transform: `translate(${pan.x}px, ${pan.y}px) scale(${scale})` }}
              className={`rounded-xl shadow-lg object-contain max-w-[86vw] max-h-[76vh] ${
                scale > 1 ? 'cursor-grab active:cursor-grabbing' : 'cursor-zoom-in'
              }`}
            />
          ) : isVideo && src ? (
            <video
              key={src}
              src={src}
              controls
              autoPlay
              loop
              playsInline
              className="max-w-[86vw] max-h-[76vh] rounded-xl shadow-lg"
            />
          ) : isAudio && src ? (
            <div className="flex flex-col items-center gap-4 p-6">
              <div className="w-14 h-14 rounded-2xl bg-slate-800 flex items-center justify-center text-rose-400">
                <Volume2 className="w-7 h-7" />
              </div>
              <audio key={src} src={src} controls autoPlay className="w-[340px]" />
            </div>
          ) : (
            <div className="flex flex-col items-center gap-3 p-6 text-center max-w-md">
              <div className="w-12 h-12 rounded-xl bg-slate-800 flex items-center justify-center text-slate-300">
                <FileText className="w-6 h-6" />
              </div>
              <p className="text-[13px] font-semibold">{active.title}</p>
              <p className="text-[12px] text-slate-400">
                {active.subtitle || 'Attached reference file ready to send with your Review Queue.'}
              </p>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
