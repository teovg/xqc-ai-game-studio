import React, { useEffect, useRef, useState } from 'react';

/** Measure an individual workspace pane width (reacts to docked drawers/sidebars, not just window.resize). */
export function usePanelWidth() {
  const ref = useRef<HTMLDivElement>(null);
  const [width, setWidth] = useState(() => (typeof window !== 'undefined' ? window.innerWidth : 1280));
  useEffect(() => {
    const el = ref.current;
    if (!el || typeof ResizeObserver === 'undefined') return;
    const observer = new ResizeObserver(([entry]) => {
      if (entry) setWidth(Math.round(entry.contentRect.width));
    });
    observer.observe(el);
    return () => observer.disconnect();
  }, []);
  return [ref, width] as const;
}

/**
 * Remembers a side-panel's preferred width per project in localStorage.
 * Automatically clamps to available window width while preserving the user's preferred width when the window widens again.
 */
export function usePersistedPanelWidth(
  storageKey: string,
  defaultWidth: number,
  minWidth: number,
  maxWidth: number
) {
  const readStored = (key: string): number => {
    try {
      const raw = window.localStorage.getItem(key);
      const parsed = raw ? Number(raw) : NaN;
      if (Number.isFinite(parsed) && parsed >= minWidth && parsed <= maxWidth) {
        return Math.round(parsed);
      }
    } catch {
      // ignore storage errors
    }
    return defaultWidth;
  };

  const [preferredWidth, setPreferredWidth] = useState<number>(() => readStored(storageKey));

  useEffect(() => {
    setPreferredWidth(readStored(storageKey));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [storageKey]);

  const setWidth = (next: number | ((prev: number) => number)) => {
    setPreferredWidth((prev) => {
      const rawNext = typeof next === 'function' ? next(prev) : next;
      const clamped = Math.max(minWidth, Math.min(maxWidth, Math.round(rawNext)));
      try {
        window.localStorage.setItem(storageKey, String(clamped));
      } catch {
        // ignore storage errors
      }
      return clamped;
    });
  };

  return [preferredWidth, setWidth] as const;
}

interface HorizontalResizeHandleProps {
  orientation?: 'horizontal';
  /** 'right' means dragging right increases width (for left sidebars); 'left' means dragging left increases width (for right panels/drawers). */
  side: 'left' | 'right';
  width: number;
  minWidth: number;
  maxWidth: number;
  onResize: (nextWidth: number) => void;
  /** Optional default width restored on double-click. */
  defaultSize?: number;
  darkMode?: boolean;
  ariaLabel?: string;
}

interface VerticalResizeHandleProps {
  orientation: 'vertical';
  /** 'bottom' means dragging down increases top panel size; 'top' means dragging up increases bottom panel size. */
  edge: 'top' | 'bottom';
  height: number;
  minHeight: number;
  maxHeight: number;
  /** Optional multiplier converting screen px delta into value units (e.g. `() => 100 / containerHeight` for percentages). */
  scalePxToValue?: () => number;
  onResize: (nextHeight: number) => void;
  /** Optional default height restored on double-click. */
  defaultSize?: number;
  darkMode?: boolean;
  ariaLabel?: string;
}

export type ResizeHandleProps = HorizontalResizeHandleProps | VerticalResizeHandleProps;

export const ResizeHandle: React.FC<ResizeHandleProps> = (props) => {
  const { darkMode = false, ariaLabel = 'Resize panel' } = props;
  const startCoordRef = useRef(0);
  const startValueRef = useRef(0);
  const activeCleanupRef = useRef<(() => void) | null>(null);
  const [dragging, setDragging] = useState(false);

  useEffect(() => {
    return () => {
      activeCleanupRef.current?.();
    };
  }, []);

  if (props.orientation === 'vertical') {
    const { edge, height, minHeight, maxHeight, scalePxToValue, onResize, defaultSize } = props;

    const handleMouseDown = (e: React.MouseEvent) => {
      e.preventDefault();
      e.stopPropagation();
      activeCleanupRef.current?.();
      startCoordRef.current = e.clientY;
      startValueRef.current = height;
      const factor = scalePxToValue ? scalePxToValue() : 1;
      setDragging(true);
      document.body.style.cursor = 'row-resize';
      document.body.style.userSelect = 'none';

      const onMove = (ev: MouseEvent) => {
        const dy = ev.clientY - startCoordRef.current;
        const delta = (edge === 'bottom' ? dy : -dy) * factor;
        const next = Math.max(minHeight, Math.min(maxHeight, startValueRef.current + delta));
        onResize(scalePxToValue ? Number(next.toFixed(1)) : Math.round(next));
      };

      const onUp = () => {
        setDragging(false);
        document.body.style.cursor = '';
        document.body.style.userSelect = '';
        window.removeEventListener('mousemove', onMove);
        window.removeEventListener('mouseup', onUp);
        activeCleanupRef.current = null;
      };

      activeCleanupRef.current = onUp;
      window.addEventListener('mousemove', onMove);
      window.addEventListener('mouseup', onUp);
    };

    const handleKeyDown = (e: React.KeyboardEvent) => {
      if (e.key === 'Home') {
        e.preventDefault();
        onResize(minHeight);
        return;
      }
      if (e.key === 'End') {
        e.preventDefault();
        onResize(maxHeight);
        return;
      }
      const step = e.shiftKey ? (scalePxToValue ? 0.5 : 1) : scalePxToValue ? 3 : 16;
      if (e.key === 'ArrowUp' || e.key === 'ArrowDown') {
        e.preventDefault();
        const dir = e.key === 'ArrowDown' ? 1 : -1;
        const delta = (edge === 'bottom' ? dir : -dir) * step;
        const next = Math.max(minHeight, Math.min(maxHeight, height + delta));
        onResize(scalePxToValue ? Number(next.toFixed(1)) : Math.round(next));
      }
    };

    return (
      <div
        role="separator"
        tabIndex={0}
        aria-orientation="horizontal"
        aria-label={ariaLabel}
        aria-valuenow={Math.round(height)}
        aria-valuemin={minHeight}
        aria-valuemax={maxHeight}
        onMouseDown={handleMouseDown}
        onDoubleClick={() => {
          if (defaultSize !== undefined) onResize(defaultSize);
        }}
        onKeyDown={handleKeyDown}
        title={
          defaultSize !== undefined
            ? 'Drag up or down to resize panels · Double-click to reset'
            : 'Drag up or down to resize panels'
        }
        className={`h-[8px] w-full shrink-0 cursor-row-resize relative group flex items-center justify-center transition-colors select-none z-20 ${
          dragging
            ? darkMode
              ? 'bg-indigo-500/35'
              : 'bg-indigo-400/25'
            : darkMode
              ? 'hover:bg-indigo-500/25'
              : 'hover:bg-indigo-400/20'
        }`}
      >
        <div
          className={`absolute inset-x-0 top-1/2 -translate-y-1/2 h-px transition-colors ${
            dragging
              ? darkMode
                ? 'bg-indigo-400'
                : 'bg-indigo-500'
              : darkMode
                ? 'bg-slate-800 group-hover:bg-indigo-400/80'
                : 'bg-[#e5e7eb] group-hover:bg-indigo-400/80'
          }`}
        />
        <div
          className={`relative h-[3px] w-12 rounded-full transition-colors ${
            dragging
              ? darkMode
                ? 'bg-indigo-300 w-16 opacity-100'
                : 'bg-indigo-500 w-16 opacity-100'
              : darkMode
                ? 'bg-slate-500/75 opacity-70 group-hover:opacity-100 group-hover:bg-indigo-300 group-hover:w-14'
                : 'bg-slate-400/75 opacity-65 group-hover:opacity-100 group-hover:bg-indigo-500 group-hover:w-14'
          }`}
        />
      </div>
    );
  }

  const { side, width, minWidth, maxWidth, onResize, defaultSize } = props;

  const handleMouseDown = (e: React.MouseEvent) => {
    e.preventDefault();
    e.stopPropagation();
    activeCleanupRef.current?.();
    startCoordRef.current = e.clientX;
    startValueRef.current = width;
    setDragging(true);
    document.body.style.cursor = 'col-resize';
    document.body.style.userSelect = 'none';

    const onMove = (ev: MouseEvent) => {
      const dx = ev.clientX - startCoordRef.current;
      const delta = side === 'right' ? dx : -dx;
      const next = Math.max(minWidth, Math.min(maxWidth, Math.round(startValueRef.current + delta)));
      onResize(next);
    };

    const onUp = () => {
      setDragging(false);
      document.body.style.cursor = '';
      document.body.style.userSelect = '';
      window.removeEventListener('mousemove', onMove);
      window.removeEventListener('mouseup', onUp);
      activeCleanupRef.current = null;
    };

    activeCleanupRef.current = onUp;
    window.addEventListener('mousemove', onMove);
    window.addEventListener('mouseup', onUp);
  };

  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === 'Home') {
      e.preventDefault();
      onResize(minWidth);
      return;
    }
    if (e.key === 'End') {
      e.preventDefault();
      onResize(maxWidth);
      return;
    }
    if (e.key === 'ArrowLeft' || e.key === 'ArrowRight') {
      e.preventDefault();
      const dir = e.key === 'ArrowRight' ? 1 : -1;
      const step = e.shiftKey ? 1 : 16;
      const delta = (side === 'right' ? dir : -dir) * step;
      const next = Math.max(minWidth, Math.min(maxWidth, Math.round(width + delta)));
      onResize(next);
    }
  };

  return (
    <div
      role="separator"
      tabIndex={0}
      aria-orientation="vertical"
      aria-label={ariaLabel}
      aria-valuenow={Math.round(width)}
      aria-valuemin={minWidth}
      aria-valuemax={maxWidth}
      onMouseDown={handleMouseDown}
      onDoubleClick={() => {
        if (defaultSize !== undefined) onResize(defaultSize);
      }}
      onKeyDown={handleKeyDown}
      title={
        defaultSize !== undefined
          ? 'Drag left or right to resize panel · Double-click to reset'
          : 'Drag left or right to resize panel'
      }
      className={`w-[7px] shrink-0 cursor-col-resize relative group flex items-center justify-center transition-colors select-none z-20 ${
        dragging
          ? darkMode
            ? 'bg-indigo-500/35'
            : 'bg-indigo-400/25'
          : darkMode
            ? 'hover:bg-indigo-500/25'
            : 'hover:bg-indigo-400/20'
      }`}
    >
      <div
        className={`absolute inset-y-0 left-1/2 -translate-x-1/2 w-px transition-colors ${
          dragging
            ? darkMode
              ? 'bg-indigo-400'
              : 'bg-indigo-500'
            : darkMode
              ? 'bg-slate-800 group-hover:bg-indigo-400/80'
              : 'bg-[#e5e7eb] group-hover:bg-indigo-400/80'
        }`}
      />
      <div
        className={`relative w-[3px] h-10 rounded-full transition-colors ${
          dragging
            ? darkMode
              ? 'bg-indigo-300 h-14 opacity-100'
              : 'bg-indigo-500 h-14 opacity-100'
            : darkMode
              ? 'bg-slate-500/75 opacity-65 group-hover:opacity-100 group-hover:bg-indigo-300 group-hover:h-12'
              : 'bg-slate-400/75 opacity-60 group-hover:opacity-100 group-hover:bg-indigo-500 group-hover:h-12'
        }`}
      />
    </div>
  );
};
