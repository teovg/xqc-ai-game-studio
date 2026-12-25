import React, { useEffect } from 'react';
import { X } from 'lucide-react';
import type { StudioTab } from './TopBar';

interface ShortcutSheetModalProps {
  open: boolean;
  onClose: () => void;
  activeTab: StudioTab;
  darkMode?: boolean;
}

interface ShortcutRow {
  keys: string[];
  label: string;
}

const GLOBAL_SHORTCUTS: ShortcutRow[] = [
  { keys: ['Ctrl', 'K'], label: 'Quick jump' },
  { keys: ['Ctrl', 'Z'], label: 'Undo' },
  { keys: ['Ctrl', 'Shift', 'Z'], label: 'Redo (or Ctrl+Y)' },
  { keys: ['Ctrl', 'V'], label: 'Paste screenshot / media' },
  { keys: ['Ctrl', 'Enter'], label: 'Send note / queue' },
  { keys: ['Alt', '1..8'], label: 'Switch workspace' },
  { keys: ['Q'], label: 'Toggle Review Queue' },
  { keys: ['B'], label: 'Toggle Game Bible drawer' },
  { keys: ['?'], label: 'Open this guide' },
  { keys: ['Esc'], label: 'Close active overlay' },
];

const TAB_TITLES: Record<StudioTab, string> = {
  kanban: 'Board',
  canvas: 'Canvas',
  bible: 'Game Bible',
  gallery: 'Gallery',
  '3d-inspect': '3D Inspector',
  'ui-hud': 'Game UI',
  systems: 'Systems',
  'anim-mocap': 'Animations',
  sounds: 'Sounds',
};

const TAB_SHORTCUTS: Record<StudioTab, ShortcutRow[]> = {
  kanban: [
    { keys: ['I'], label: 'Review Inbox' },
    { keys: ['J'], label: 'Select next task' },
    { keys: ['K'], label: 'Select previous task' },
    { keys: ['X'], label: 'Multi-select task' },
    { keys: ['S'], label: 'Snooze task' },
    { keys: ['A'], label: 'Approve selected card' },
    { keys: ['R'], label: 'Request change' },
    { keys: ['O'], label: 'Open task detail' },
    { keys: ['←', '→'], label: 'Previous / next card' },
    { keys: ['Right-click'], label: 'Card actions' },
  ],
  canvas: [
    { keys: ['V'], label: 'Select tool' },
    { keys: ['H'], label: 'Hand (pan)' },
    { keys: ['P'], label: 'Pen' },
    { keys: ['O'], label: 'Ellipse' },
    { keys: ['R'], label: 'Rectangle' },
    { keys: ['A'], label: 'Arrow' },
    { keys: ['N'], label: 'Note' },
    { keys: ['I'], label: 'Image' },
    { keys: ['L'], label: 'Line' },
    { keys: ['G'], label: 'Grayscale value check' },
    { keys: ['K'], label: 'Laser pointer' },
    { keys: ['Ctrl', 'D'], label: 'Duplicate' },
    { keys: ['Ctrl', 'G'], label: 'Group section' },
    { keys: ['Shift', '1'], label: 'Fit all' },
    { keys: ['Shift', '2'], label: 'Zoom to selection' },
  ],
  bible: [
    { keys: ['A'], label: 'Approve section' },
    { keys: ['R'], label: 'Request change' },
    { keys: ['←', '→'], label: 'Previous / next section' },
  ],
  gallery: [
    { keys: ['A'], label: 'Approve asset' },
    { keys: ['R'], label: 'Request change' },
    { keys: ['←', '→'], label: 'Previous / next asset' },
    { keys: ['Click'], label: 'Open full-size preview' },
  ],
  '3d-inspect': [
    { keys: ['Shift', 'R'], label: 'Reset camera' },
    { keys: ['Home'], label: 'Reset camera (Home key)' },
    { keys: ['R'], label: 'Focus change prompt' },
    { keys: ['1–6'], label: 'Camera presets' },
    { keys: ['T'], label: 'Turntable' },
    { keys: ['A'], label: 'Approve' },
    { keys: ['←', '→'], label: 'Prev / Next asset' },
  ],
  'ui-hud': [
    { keys: ['Alt', 'Hover'], label: 'Show redlines' },
    { keys: ['X'], label: 'Toggle element overlay' },
    { keys: ['M'], label: 'Toggle measurements' },
    { keys: ['A'], label: 'Approve screen' },
    { keys: ['R'], label: 'Request change' },
  ],
  systems: [
    { keys: ['A'], label: 'Approve system' },
    { keys: ['R'], label: 'Request change' },
    { keys: ['←', '→'], label: 'Previous / next system' },
  ],
  'anim-mocap': [
    { keys: ['Space'], label: 'Play / Pause' },
    { keys: ['K'], label: 'Play / Pause (K key)' },
    { keys: ['J'], label: 'Shuttle slower' },
    { keys: ['L'], label: 'Shuttle faster' },
    { keys: [','], label: 'Step back 1 frame' },
    { keys: ['.'], label: 'Step forward 1 frame' },
    { keys: ['←'], label: 'Previous frame' },
    { keys: ['→'], label: 'Next frame' },
    { keys: ['['], label: 'Set loop start (A)' },
    { keys: [']'], label: 'Set loop end (B)' },
    { keys: ['M'], label: 'Bookmark frame' },
    { keys: ['H'], label: 'Flip horizontal' },
    { keys: ['A'], label: 'Approve' },
    { keys: ['R'], label: 'Focus prompt' },
  ],
  sounds: [
    { keys: ['Space'], label: 'Play / Pause' },
    { keys: ['L'], label: 'Loop A–B' },
    { keys: ['S'], label: 'Shortlist' },
    { keys: ['F'], label: 'Rapid Fire 5×' },
    { keys: ['1', '2', '3'], label: 'Switch takes' },
    { keys: ['A'], label: 'Approve' },
    { keys: ['R'], label: 'Request change' },
  ],
};

const Kbd: React.FC<{ children: React.ReactNode; darkMode: boolean }> = ({ children, darkMode }) => (
  <kbd
    className={`inline-flex items-center justify-center min-w-[24px] px-1.5 py-0.5 rounded-md border border-b-2 text-[12px] font-semibold font-mono-code leading-none ${
      darkMode
        ? 'bg-slate-800 border-slate-600 text-slate-100'
        : 'bg-slate-50 border-slate-300 text-slate-800'
    }`}
  >
    {children}
  </kbd>
);

const Section: React.FC<{ title: string; rows: ShortcutRow[]; darkMode: boolean }> = ({
  title,
  rows,
  darkMode,
}) => (
  <section className="min-w-0">
    <h3
      className={`text-[12px] font-semibold uppercase tracking-wide mb-2 ${
        darkMode ? 'text-slate-400' : 'text-slate-500'
      }`}
    >
      {title}
    </h3>
    <ul className="space-y-1.5">
      {rows.map((row) => (
        <li key={row.label} className="flex items-center justify-between gap-3">
          <span className={`text-[13px] ${darkMode ? 'text-slate-200' : 'text-slate-700'}`}>
            {row.label}
          </span>
          <span className="flex items-center gap-1 shrink-0">
            {row.keys.map((k, i) => (
              <Kbd key={`${k}-${i}`} darkMode={darkMode}>
                {k}
              </Kbd>
            ))}
          </span>
        </li>
      ))}
    </ul>
  </section>
);

export const ShortcutSheetModal: React.FC<ShortcutSheetModalProps> = ({
  open,
  onClose,
  activeTab,
  darkMode = false,
}) => {
  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        e.stopPropagation();
        onClose();
      }
    };
    window.addEventListener('keydown', onKeyDown, true);
    return () => window.removeEventListener('keydown', onKeyDown, true);
  }, [open, onClose]);

  if (!open) return null;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Keyboard Shortcuts"
      className="fixed inset-0 z-[95] bg-slate-950/70 backdrop-blur-sm flex items-center justify-center p-6"
      onClick={onClose}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className={`w-full max-w-[760px] max-h-[86vh] overflow-y-auto rounded-2xl border shadow-2xl ${
          darkMode
            ? 'bg-slate-900 border-slate-700 text-slate-100'
            : 'bg-white border-slate-200 text-slate-900'
        }`}
      >
        <div
          className={`flex items-center justify-between px-5 py-3.5 border-b ${
            darkMode ? 'border-slate-800' : 'border-slate-200'
          }`}
        >
          <h2 className="text-[15px] font-bold">Keyboard Shortcuts</h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close shortcuts"
            className={`p-1.5 rounded-lg transition-colors cursor-pointer ${
              darkMode
                ? 'text-slate-300 hover:bg-slate-800 hover:text-white'
                : 'text-slate-500 hover:bg-slate-100 hover:text-slate-900'
            }`}
          >
            <X className="w-4 h-4" />
          </button>
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-x-10 gap-y-6 p-5">
          <Section title="Global Studio Shortcuts" rows={GLOBAL_SHORTCUTS} darkMode={darkMode} />
          <Section
            title={`Active Workspace · ${TAB_TITLES[activeTab]}`}
            rows={TAB_SHORTCUTS[activeTab]}
            darkMode={darkMode}
          />
        </div>
      </div>
    </div>
  );
};
