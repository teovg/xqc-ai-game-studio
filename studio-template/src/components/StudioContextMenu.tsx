import React, { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';

export interface ContextMenuItem {
  id: string;
  label: string;
  icon?: React.ReactNode;
  shortcut?: string;
  danger?: boolean;
  disabled?: boolean;
  dividerBefore?: boolean;
  sectionLabel?: string;
  onSelect: () => void;
}

export interface ContextMenuState<T = unknown> {
  open: boolean;
  x: number;
  y: number;
  target: T | null;
}

export function useContextMenu<T = unknown>() {
  const [state, setState] = useState<ContextMenuState<T>>({
    open: false,
    x: 0,
    y: 0,
    target: null,
  });

  const openMenu = useCallback((e: React.MouseEvent, target: T) => {
    e.preventDefault();
    e.stopPropagation();
    setState({ open: true, x: e.clientX, y: e.clientY, target });
  }, []);

  const closeMenu = useCallback(() => {
    setState((prev) => (prev.open ? { ...prev, open: false, target: null } : prev));
  }, []);

  return { state, openMenu, closeMenu };
}

interface StudioContextMenuProps {
  open: boolean;
  x: number;
  y: number;
  items: ContextMenuItem[];
  onClose: () => void;
  darkMode?: boolean;
  title?: string;
}

const VIEWPORT_MARGIN = 8;

export const StudioContextMenu: React.FC<StudioContextMenuProps> = ({
  open,
  x,
  y,
  items,
  onClose,
  darkMode = false,
  title,
}) => {
  const menuRef = useRef<HTMLDivElement | null>(null);
  const [pos, setPos] = useState<{ left: number; top: number }>({ left: x, top: y });
  const [activeIdx, setActiveIdx] = useState<number>(-1);
  const activeIdxRef = useRef(-1);
  activeIdxRef.current = activeIdx;

  const firstEnabled = useCallback((): number => items.findIndex((it) => !it.disabled), [items]);

  // Clamp inside viewport after measuring.
  useLayoutEffect(() => {
    if (!open) return;
    const el = menuRef.current;
    const w = el?.offsetWidth ?? 0;
    const h = el?.offsetHeight ?? 0;
    const maxLeft = Math.max(VIEWPORT_MARGIN, window.innerWidth - VIEWPORT_MARGIN - w);
    const maxTop = Math.max(VIEWPORT_MARGIN, window.innerHeight - VIEWPORT_MARGIN - h);
    setPos({
      left: Math.min(Math.max(VIEWPORT_MARGIN, x), maxLeft),
      top: Math.min(Math.max(VIEWPORT_MARGIN, y), maxTop),
    });
  }, [open, x, y, items]);

  useEffect(() => {
    if (open) {
      setActiveIdx(firstEnabled());
      menuRef.current?.focus({ preventScroll: true });
    }
  }, [open, firstEnabled]);

  const step = useCallback(
    (dir: 1 | -1) => {
      if (items.length === 0 || items.every((it) => it.disabled)) return;
      setActiveIdx((cur) => {
        let next = cur;
        for (let i = 0; i < items.length; i++) {
          next = (next + dir + items.length) % items.length;
          if (!items[next].disabled) return next;
        }
        return cur;
      });
    },
    [items]
  );

  const activate = useCallback(
    (idx: number) => {
      const item = items[idx];
      if (!item || item.disabled) return;
      onClose();
      item.onSelect();
    },
    [items, onClose]
  );

  useEffect(() => {
    if (!open) return;

    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        e.stopPropagation();
        onClose();
        return;
      }
      if (e.key === 'ArrowDown') {
        e.preventDefault();
        e.stopPropagation();
        step(1);
      } else if (e.key === 'ArrowUp') {
        e.preventDefault();
        e.stopPropagation();
        step(-1);
      } else if (e.key === 'Home') {
        e.preventDefault();
        e.stopPropagation();
        const first = items.findIndex((it) => !it.disabled);
        if (first >= 0) setActiveIdx(first);
      } else if (e.key === 'End') {
        e.preventDefault();
        e.stopPropagation();
        for (let i = items.length - 1; i >= 0; i--) {
          if (!items[i].disabled) {
            setActiveIdx(i);
            break;
          }
        }
      } else if (e.key === 'Enter' || e.key === ' ') {
        e.preventDefault();
        e.stopPropagation();
        if (activeIdxRef.current >= 0) activate(activeIdxRef.current);
      }
    };
    const onMouseDown = (e: MouseEvent) => {
      if (menuRef.current && !menuRef.current.contains(e.target as Node)) onClose();
    };
    const onContextMenu = (e: MouseEvent) => {
      if (menuRef.current && !menuRef.current.contains(e.target as Node)) onClose();
    };
    const dismiss = () => onClose();

    window.addEventListener('keydown', onKeyDown, true);
    window.addEventListener('mousedown', onMouseDown, true);
    window.addEventListener('contextmenu', onContextMenu, true);
    window.addEventListener('scroll', dismiss, true);
    window.addEventListener('resize', dismiss);
    window.addEventListener('blur', dismiss);
    return () => {
      window.removeEventListener('keydown', onKeyDown, true);
      window.removeEventListener('mousedown', onMouseDown, true);
      window.removeEventListener('contextmenu', onContextMenu, true);
      window.removeEventListener('scroll', dismiss, true);
      window.removeEventListener('resize', dismiss);
      window.removeEventListener('blur', dismiss);
    };
  }, [open, onClose, step, activate]);

  if (!open) return null;

  const surface = darkMode
    ? 'bg-slate-900 border-slate-600 text-slate-100 shadow-2xl shadow-black/50'
    : 'bg-white border-slate-300 text-slate-900 shadow-xl shadow-slate-900/15';

  return (
    <div
      ref={menuRef}
      role="menu"
      tabIndex={-1}
      aria-label={title || 'Context menu'}
      onContextMenu={(e) => e.preventDefault()}
      style={{ left: pos.left, top: pos.top }}
      className={`fixed z-[90] min-w-[220px] max-w-[320px] py-1.5 rounded-xl border outline-none ${surface}`}
    >
      {title && (
        <div
          className={`px-3 pt-1 pb-1.5 text-[12px] font-semibold truncate ${
            darkMode ? 'text-slate-300' : 'text-slate-600'
          }`}
        >
          {title}
        </div>
      )}
      {items.map((item, idx) => {
        const isActive = idx === activeIdx && !item.disabled;
        const tone = item.disabled
          ? darkMode
            ? 'text-slate-500 cursor-not-allowed'
            : 'text-slate-400 cursor-not-allowed'
          : item.danger
            ? isActive
              ? darkMode
                ? 'bg-red-950/70 text-red-300 cursor-pointer'
                : 'bg-red-50 text-red-700 cursor-pointer'
              : darkMode
                ? 'text-red-400 hover:bg-red-950/70 cursor-pointer'
                : 'text-red-600 hover:bg-red-50 cursor-pointer'
            : isActive
              ? darkMode
                ? 'bg-slate-800 text-white cursor-pointer'
                : 'bg-slate-100 text-slate-900 cursor-pointer'
              : darkMode
                ? 'hover:bg-slate-800 cursor-pointer'
                : 'hover:bg-slate-100 cursor-pointer';
        return (
          <React.Fragment key={item.id}>
            {item.dividerBefore && (
              <div
                role="separator"
                className={`my-1.5 h-px ${darkMode ? 'bg-slate-700' : 'bg-slate-200'}`}
              />
            )}
            {item.sectionLabel && (
              <div
                className={`px-3 pt-1.5 pb-1 text-[12px] font-semibold ${
                  darkMode ? 'text-slate-400' : 'text-slate-500'
                }`}
              >
                {item.sectionLabel}
              </div>
            )}
            <button
              type="button"
              role="menuitem"
              aria-disabled={item.disabled || undefined}
              disabled={item.disabled}
              onMouseEnter={() => !item.disabled && setActiveIdx(idx)}
              onClick={() => activate(idx)}
              className={`w-full flex items-center gap-2.5 px-3 py-1.5 text-left text-[13px] font-medium transition-colors ${tone}`}
            >
              {item.icon && <span className="shrink-0 w-4 h-4 flex items-center justify-center">{item.icon}</span>}
              <span className="flex-1 truncate">{item.label}</span>
              {item.shortcut && (
                <span
                  className={`ml-4 shrink-0 text-[12px] font-normal tabular-nums ${
                    darkMode ? 'text-slate-400' : 'text-slate-500'
                  }`}
                >
                  {item.shortcut}
                </span>
              )}
            </button>
          </React.Fragment>
        );
      })}
    </div>
  );
};
