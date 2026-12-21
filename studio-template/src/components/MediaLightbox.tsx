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

export const MediaLightbox: React.FC = () => {
  const [payload, setPayload] = useState<MediaLightboxPayload | null>(null);
  const [index, setIndex] = useState(0);
  const [scale, setScale] = useState(1);
  const [pan, setPan] = useState({ x: 0, y: 0 });
  const [flash, setFlash] = useState<string | null>(null);
  const dragRef = useRef<{ sx: number; sy: number; px: number; py: number } | null>(null);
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
    e.currentTarget.setPointerCapture(e.pointerId);
    dragRef.current = { sx: e.clientX, sy: e.clientY, px: pan.x, py: pan.y };
  };
  const onPointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    const d = dragRef.current;
    if (!d) return;
    setPan({ x: d.px + (e.clientX - d.sx), y: d.py + (e.clientY - d.sy) });
  };
  const onPointerUp = (e: React.PointerEvent<HTMLDivElement>) => {
    if (dragRef.current) {
      dragRef.current = null;
      if (e.currentTarget.hasPointerCapture(e.pointerId)) {
        e.currentTarget.releasePointerCapture(e.pointerId);
      }
    }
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
        <div className="flex items-center justify-between gap-4 px-4 py-3 border-b border-slate-800 bg-slate-900/95">
          <div className="min-w-0">
            <div className="text-[13px] font-bold truncate">{active.title}</div>
            {active.subtitle && (
              <div className="text-[12px] text-slate-400 truncate">{active.subtitle}</div>
            )}
          </div>
          <div className="flex items-center gap-1.5 shrink-0">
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
                  onClick={() => (scale === 1 ? setScale(2) : resetView())}
                  className={btnCls}
                >
                  {scale === 1 ? <ZoomIn className="w-3.5 h-3.5" /> : <ZoomOut className="w-3.5 h-3.5" />}
                  <span>{scale === 1 ? 'Zoom' : 'Fit'}</span>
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

        <div
          className="relative flex-1 overflow-hidden flex items-center justify-center p-4 bg-slate-950/70 min-w-[360px] min-h-[220px]"
          onWheel={onWheel}
          onPointerDown={onPointerDown}
          onPointerMove={onPointerMove}
          onPointerUp={onPointerUp}
          onPointerCancel={onPointerUp}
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
