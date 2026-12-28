import React, { useEffect } from 'react';
import { X } from 'lucide-react';

export interface PieMenuAction {
  id: string;
  label: string;
  hint?: string;
  icon?: React.ReactNode;
  onSelect: () => void;
}

interface RadialPieMenuProps {
  open: boolean;
  x: number;
  y: number;
  title: string;
  actions: PieMenuAction[];
  onClose: () => void;
  darkMode?: boolean;
}

/**
 * Blender-inspired radial Pie Menu positioned right under the user's cursor
 * so frequent workspace actions require minimal pointer travel.
 */
export const RadialPieMenu: React.FC<RadialPieMenuProps> = ({
  open,
  x,
  y,
  title,
  actions,
  onClose,
  darkMode = false,
}) => {
  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        onClose();
        return;
      }
      const num = Number(e.key);
      if (num >= 1 && num <= actions.length) {
        e.preventDefault();
        const act = actions[num - 1];
        onClose();
        act.onSelect();
      }
    };
    window.addEventListener('keydown', onKeyDown, true);
    return () => window.removeEventListener('keydown', onKeyDown, true);
  }, [open, actions, onClose]);

  if (!open || actions.length === 0) return null;

  const radius = 112;
  const cx = Math.max(170, Math.min(window.innerWidth - 170, x));
  const cy = Math.max(150, Math.min(window.innerHeight - 150, y));

  return (
    <div
      className="fixed inset-0 z-[88] bg-slate-950/20 backdrop-blur-[1px]"
      onClick={onClose}
      onContextMenu={(e) => {
        e.preventDefault();
        onClose();
      }}
    >
      <div
        role="menu"
        aria-label={`Radial Pie Menu: ${title}`}
        style={{ left: cx, top: cy }}
        className="fixed -translate-x-1/2 -translate-y-1/2"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Center hub */}
        <button
          type="button"
          onClick={onClose}
          title="Close Pie Menu (Esc)"
          className={`w-20 h-20 rounded-full border shadow-xl flex flex-col items-center justify-center gap-0.5 text-center cursor-pointer transition-transform hover:scale-105 ${
            darkMode
              ? 'bg-[#1b1b1b] border-indigo-400/50 text-slate-100'
              : 'bg-white border-slate-300 text-slate-900'
          }`}
        >
          <span className="text-[10px] font-bold uppercase tracking-wider text-indigo-400">
            {title}
          </span>
          <X className="w-3.5 h-3.5 opacity-60" />
        </button>

        {/* Radial action petals */}
        {actions.map((act, idx) => {
          const angle = (-Math.PI / 2) + (idx * 2 * Math.PI) / actions.length;
          const px = Math.round(Math.cos(angle) * radius);
          const py = Math.round(Math.sin(angle) * radius);
          return (
            <button
              key={act.id}
              type="button"
              role="menuitem"
              style={{ transform: `translate(calc(-50% + ${px}px), calc(-50% + ${py}px))` }}
              onClick={() => {
                onClose();
                act.onSelect();
              }}
              className={`absolute top-1/2 left-1/2 min-w-[122px] px-3 py-2 rounded-xl border shadow-lg flex items-center gap-1.5 text-[11.5px] font-semibold whitespace-nowrap cursor-pointer transition-all hover:scale-105 ${
                darkMode
                  ? 'bg-[#222222]/95 border-[#3b3b3b] text-slate-100 hover:bg-indigo-600 hover:border-indigo-400 hover:text-white'
                  : 'bg-white/95 border-slate-200 text-slate-800 hover:bg-[#111827] hover:border-[#111827] hover:text-white'
              }`}
            >
              {act.icon && <span className="shrink-0 opacity-85">{act.icon}</span>}
              <span className="truncate">{act.label}</span>
              <kbd className="ml-auto text-[9.5px] opacity-55 font-mono-code">{idx + 1}</kbd>
            </button>
          );
        })}
      </div>
    </div>
  );
};
