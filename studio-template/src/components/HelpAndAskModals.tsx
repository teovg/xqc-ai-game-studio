import React, { useState, useEffect, useRef } from 'react';
import {
  X,
  Compass,
  Layers,
  BookOpen,
  Box,
  LayoutGrid,
  GitBranch,
  Film,
  Kanban,
  Music,
  Check,
  MessageSquarePlus,
  Send,
  Keyboard,
  Wand2,
} from 'lucide-react';
import type { GameProjectMeta } from '../types/studio';
import type { StudioTab } from './TopBar';

interface HelpModalProps {
  open: boolean;
  onClose: () => void;
  onSelectTab?: (tab: StudioTab) => void;
  darkMode?: boolean;
}

const STUDIO_TAB_GUIDE: {
  id: StudioTab;
  label: string;
  phrase: string;
  icon: React.ReactNode;
}[] = [
  {
    id: 'kanban',
    label: 'Tasks',
    phrase: 'Track AI workers, inspect results & review work',
    icon: <Kanban className="w-3.5 h-3.5" />,
  },
  {
    id: 'canvas',
    label: 'Canvas',
    phrase: 'Sketch ideas, organize boards & iterate visually',
    icon: <Layers className="w-3.5 h-3.5" />,
  },
  {
    id: 'bible',
    label: 'Game Bible',
    phrase: 'Read, visually edit, or cite your living game plan',
    icon: <BookOpen className="w-3.5 h-3.5" />,
  },
  {
    id: 'gallery',
    label: 'Assets',
    phrase: 'Browse by scene, open Character Dossiers & compare',
    icon: <Box className="w-3.5 h-3.5" />,
  },
  {
    id: 'ui-hud',
    label: 'Game UI',
    phrase: 'Drag menus and HUD live in-frame & swipe themes',
    icon: <LayoutGrid className="w-3.5 h-3.5" />,
  },
  {
    id: 'systems',
    label: 'Story & Rules',
    phrase: 'Map story beats and test combat hit feel',
    icon: <GitBranch className="w-3.5 h-3.5" />,
  },
  {
    id: 'anim-mocap',
    label: 'Animations',
    phrase: 'Filter character moves, mark frames & record mocap',
    icon: <Film className="w-3.5 h-3.5" />,
  },
  {
    id: 'sounds',
    label: 'Sounds',
    phrase: 'Audition music, SFX, and voice clips by scene',
    icon: <Music className="w-3.5 h-3.5" />,
  },
];

const SHORTCUT_ITEMS = [
  { keyLabel: 'Ctrl+K', label: 'Quick jump' },
  { keyLabel: 'Shift+Click', label: 'Multi-select' },
  { keyLabel: 'Ctrl+Z', label: 'Undo' },
  { keyLabel: '\\', label: 'Playtest menu' },
  { keyLabel: 'Shift+\\', label: 'Inspect in-game' },
];

export const HelpModal: React.FC<HelpModalProps> = ({
  open,
  onClose,
  onSelectTab,
  darkMode = false,
}) => {
  useEffect(() => {
    if (!open) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [open, onClose]);

  if (!open) return null;

  return (
    <div
      className="fixed inset-x-0 top-12 bottom-0 z-40 bg-slate-900/35 backdrop-blur-[2px] flex items-center justify-center p-4"
      onClick={onClose}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label="Welcome to Open Studio"
        className={`w-full max-w-[920px] rounded-2xl border shadow-2xl overflow-hidden flex flex-col ${
          darkMode
            ? 'bg-slate-900 border-slate-700 text-slate-100'
            : 'bg-white border-[#e5e7eb] text-[#111827]'
        }`}
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div
          className={`px-5 py-3.5 border-b flex items-center justify-between gap-3 shrink-0 ${
            darkMode ? 'border-slate-800' : 'border-[#e5e7eb]'
          }`}
        >
          <div className="flex items-center gap-2.5 min-w-0">
            <div
              className={`w-8 h-8 rounded-lg flex items-center justify-center shrink-0 ${
                darkMode ? 'bg-slate-100 text-slate-900' : 'bg-[#111827] text-white'
              }`}
            >
              <Compass className="w-4.5 h-4.5" />
            </div>
            <div className="min-w-0">
              <h2 className="text-[15px] font-semibold tracking-[-0.015em] leading-tight">
                Welcome to Open Studio
              </h2>
              <p className={`text-[11.5px] leading-tight mt-0.5 ${darkMode ? 'text-slate-400' : 'text-[#6b7280]'}`}>
                Direct your AI game team visually — zero code, zero messy chats
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Close Welcome modal"
            className={`p-1.5 rounded-lg transition-colors cursor-pointer shrink-0 ${
              darkMode
                ? 'text-slate-400 hover:text-white hover:bg-slate-800'
                : 'text-[#6b7280] hover:text-[#111827] hover:bg-[#f3f4f6]'
            }`}
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Body (Zero-scroll balanced layout for 1440x900) */}
        <div className="p-5 space-y-3.5">
          {/* PART 1 (FIRST!): Studio Overview & Shortcuts */}
          <section className="space-y-2.5">
            <div className="flex items-baseline justify-between gap-2">
              <h3 className="text-[12.5px] font-semibold tracking-[-0.01em]">
                Studio Overview · 8 Visual Workspaces
              </h3>
              <span className={`text-[11px] ${darkMode ? 'text-slate-400' : 'text-[#6b7280]'}`}>
                Click any workspace to jump straight in
              </span>
            </div>

            {/* Clean 2-Row 8-Tab Clickable Map */}
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
              {STUDIO_TAB_GUIDE.map((tab) => (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => {
                    onSelectTab?.(tab.id);
                    onClose();
                  }}
                  className={`text-left rounded-xl border px-3 py-2.5 transition-colors cursor-pointer space-y-0.5 ${
                    darkMode
                      ? 'bg-slate-950/60 border-slate-800 hover:border-slate-600 hover:bg-slate-800/70'
                      : 'bg-white border-[#e5e7eb] hover:border-[#111827]/35 hover:bg-[#f8f9fb]'
                  }`}
                >
                  <div className="flex items-center gap-1.5 text-[12px] font-semibold">
                    <span className={`shrink-0 ${darkMode ? 'text-slate-300' : 'text-[#4b5563]'}`}>
                      {tab.icon}
                    </span>
                    <span>{tab.label}</span>
                  </div>
                  <p className={`text-[11px] leading-snug ${darkMode ? 'text-slate-400' : 'text-[#6b7280]'}`}>
                    {tab.phrase}
                  </p>
                </button>
              ))}
            </div>

            {/* Clean Single-Row Shortcut Bar */}
            <div
              className={`rounded-xl border px-3.5 py-2 flex flex-wrap items-center justify-between gap-x-4 gap-y-1.5 ${
                darkMode
                  ? 'bg-slate-950/60 border-slate-800'
                  : 'bg-[#f8f9fb] border-[#e5e7eb]'
              }`}
            >
              <span className={`inline-flex items-center gap-1.5 text-[11px] font-semibold ${darkMode ? 'text-slate-300' : 'text-[#374151]'}`}>
                <Keyboard className="w-3.5 h-3.5 opacity-75" />
                <span>Shortcuts</span>
              </span>

              <div className="flex flex-wrap items-center gap-x-3.5 gap-y-1">
                {SHORTCUT_ITEMS.map((sc) => (
                  <span key={sc.keyLabel} className="inline-flex items-center gap-1.5 text-[11px]">
                    <kbd
                      className={`px-1.5 py-0.5 rounded border text-[10px] font-medium tabular-nums ${
                        darkMode
                          ? 'bg-slate-800 border-slate-700 text-slate-200'
                          : 'bg-white border-[#e5e7eb] text-[#111827]'
                      }`}
                    >
                      {sc.keyLabel}
                    </kbd>
                    <span className={darkMode ? 'text-slate-400' : 'text-[#4b5563]'}>
                      {sc.label}
                    </span>
                  </span>
                ))}
              </div>
            </div>
          </section>

          {/* PART 2: Make Open Studio Yours (Never limited to built-in features!) */}
          <section
            className={`rounded-xl border px-4 py-3 flex items-start gap-3 ${
              darkMode
                ? 'bg-indigo-950/40 border-indigo-800/70 text-indigo-100'
                : 'bg-indigo-50/70 border-indigo-200 text-indigo-950'
            }`}
          >
            <div
              className={`w-7 h-7 rounded-lg flex items-center justify-center shrink-0 mt-0.5 ${
                darkMode ? 'bg-indigo-900 text-indigo-200' : 'bg-indigo-600 text-white'
              }`}
            >
              <Wand2 className="w-3.5 h-3.5" />
            </div>
            <div className="min-w-0 text-[12px] leading-snug">
              <div className="font-semibold">
                Want to change something, add a new feature, or customize Open Studio?
              </div>
              <p className={`mt-0.5 ${darkMode ? 'text-indigo-200/90' : 'text-indigo-900/85'}`}>
                Just tell your AI in chat — Open Studio lives in one shared app, so any upgrade you ask for is <strong>automatically saved for this game and every future game you make</strong>.
              </p>
              <p className={`mt-1 ${darkMode ? 'text-indigo-200/90' : 'text-indigo-900/85'}`}>
                Works with Claude Code, Codex, Cursor, or any coding AI — pick whichever you already use.
              </p>
            </div>
          </section>

          <div className="flex items-center justify-end pt-1">
            <button
              type="button"
              onClick={onClose}
              className={`inline-flex items-center gap-1.5 px-4 py-2 rounded-lg text-[12px] font-medium shadow-2xs transition-colors cursor-pointer ${
                darkMode
                  ? 'bg-white text-slate-900 hover:bg-slate-200'
                  : 'bg-[#111827] text-white hover:bg-[#1f2937]'
              }`}
            >
              <span>Got it — Let&apos;s Build</span>
            </button>
          </div>
        </div>

        {/* Slim Footer */}
        <div
          className={`px-5 py-2.5 border-t flex items-center justify-between gap-3 shrink-0 text-[11px] ${
            darkMode
              ? 'bg-slate-950/60 border-slate-800 text-slate-400'
              : 'bg-[#f8f9fb] border-[#e5e7eb] text-[#6b7280]'
          }`}
        >
          <span>
            Your AI guides each step in main chat based on what you start with.
          </span>
          <span className="inline-flex items-center gap-1">
            Press{' '}
            <kbd
              className={`px-1.5 py-0.5 rounded border text-[10px] font-medium ${
                darkMode
                  ? 'bg-slate-800 border-slate-700 text-slate-200'
                  : 'bg-white border-[#e5e7eb] text-[#374151]'
              }`}
            >
              Esc
            </kbd>{' '}
            to dismiss
          </span>
        </div>
      </div>
    </div>
  );
};

interface AskCodexPopoverProps {
  open: boolean;
  onClose: () => void;
  activeProject: GameProjectMeta;
  onQueueQuestion: (question: string) => void;
  darkMode?: boolean;
  assistantName?: string;
}

export const AskCodexPopover: React.FC<AskCodexPopoverProps> = ({
  open,
  onClose,
  activeProject,
  onQueueQuestion,
  darkMode = false,
  assistantName = 'AI',
}) => {
  const aiName = assistantName?.trim() ? assistantName.trim() : 'AI';
  const [question, setQuestion] = useState('');
  const [queued, setQueued] = useState(false);
  const closeTimerRef = useRef<number | null>(null);

  useEffect(() => {
    return () => {
      if (closeTimerRef.current) window.clearTimeout(closeTimerRef.current);
    };
  }, []);

  if (!open) return null;

  const starters =
    activeProject.id === 'last-lantern'
      ? [
          'What would make wave 1 combat feel punchier on stream?',
          'Compare two lighting moods for Frostspire Summit before painting.',
          'Which asset currently needs my eyes first?',
        ]
      : [
          'Show 3 dunk camera angle options side-by-side.',
          'How do Mech #21 and Guard #07 read from broadcast camera distance?',
          'Show 3 options for making rim-bounce hits feel punchier.',
        ];

  const handleSubmit = (text: string) => {
    const trimmed = text.trim();
    if (!trimmed) return;
    onQueueQuestion(trimmed);
    setQueued(true);
    setQuestion('');
    if (closeTimerRef.current) window.clearTimeout(closeTimerRef.current);
    closeTimerRef.current = window.setTimeout(() => {
      setQueued(false);
      closeTimerRef.current = null;
      onClose();
    }, 1100);
  };

  return (
    <div
      className={`fixed top-[56px] right-4 z-40 w-[350px] rounded-2xl border shadow-2xl overflow-hidden ${
        darkMode
          ? 'bg-slate-900 border-slate-700 text-slate-100'
          : 'bg-white border-[#e5e7eb] text-[#111827]'
      }`}
    >
      <div
        className={`px-3.5 py-2.5 border-b flex items-center justify-between ${
          darkMode ? 'bg-slate-800/80 border-slate-700' : 'bg-[#f8f9fb] border-[#e5e7eb]'
        }`}
      >
        <span className="text-[12px] font-semibold flex items-center gap-1.5">
          <MessageSquarePlus className="w-3.5 h-3.5 text-[#4b5563] dark:text-slate-300" />
          <span>Ask {aiName} · {activeProject.name}</span>
        </span>
        <button
          type="button"
          onClick={onClose}
          aria-label={`Close Ask ${aiName}`}
          className="p-0.5 rounded text-[#6b7280] hover:text-[#111827] cursor-pointer"
        >
          <X className="w-3.5 h-3.5" />
        </button>
      </div>

      <div className="p-3.5 space-y-3">
        <div className="flex gap-1.5">
          <input
            autoFocus
            value={question}
            onChange={(e) => setQuestion(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter') handleSubmit(question);
            }}
            placeholder="Ask in plain English..."
            className={`flex-1 rounded-lg border px-3 py-1.5 text-[12px] outline-none ${
              darkMode
                ? 'bg-slate-800 border-slate-700 text-slate-100'
                : 'bg-[#f8f9fb] border-[#e5e7eb] text-[#111827] focus:bg-white focus:border-[#111827]'
            }`}
          />
          <button
            type="button"
            onClick={() => handleSubmit(question)}
            disabled={!question.trim()}
            className={`px-2.5 py-1.5 rounded-lg disabled:opacity-40 text-[11.5px] font-medium flex items-center gap-1 cursor-pointer ${
              darkMode
                ? 'bg-white text-slate-900 hover:bg-slate-200'
                : 'bg-[#111827] hover:bg-[#1f2937] text-white'
            }`}
          >
            {queued ? <Check className="w-3.5 h-3.5" /> : <Send className="w-3.5 h-3.5" />}
          </button>
        </div>

        <div className="space-y-1.5">
          <div className="text-[11px] font-medium text-[#6b7280]">
            Quick starters (adds straight to Queue)
          </div>
          {starters.map((s) => (
            <button
              key={s}
              type="button"
              onClick={() => handleSubmit(s)}
              className={`w-full text-left px-2.5 py-2 rounded-lg border text-[11.5px] transition-colors flex items-center justify-between gap-2 cursor-pointer ${
                darkMode
                  ? 'border-slate-700 bg-slate-800/70 hover:border-slate-500 text-slate-200'
                  : 'border-[#e5e7eb] bg-[#f8f9fb] hover:bg-white hover:border-[#111827]/40 text-[#374151]'
              }`}
            >
              <span>{s}</span>
              <Send className="w-3 h-3 text-[#9ca3af] shrink-0" />
            </button>
          ))}
        </div>
      </div>
    </div>
  );
};

export const AskAiPopover = AskCodexPopover;
