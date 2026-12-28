import React, { useEffect, useMemo, useState } from 'react';
import { Check, CheckCircle2, ChevronLeft, ChevronRight, Inbox, MessageSquarePlus, Trash2, X, Zap } from 'lucide-react';
import type { KanbanTask } from '../types/studio';

interface SpeedTriageModalProps {
  open: boolean;
  onClose: () => void;
  tasks: KanbanTask[];
  onApproveTask: (task: KanbanTask) => void;
  onReviseTask: (task: KanbanTask, note: string) => void;
  onDropTask: (task: KanbanTask) => void;
  darkMode?: boolean;
}

export const SpeedTriageModal: React.FC<SpeedTriageModalProps> = ({
  open,
  onClose,
  tasks,
  onApproveTask,
  onReviseTask,
  onDropTask,
  darkMode = false,
}) => {
  const queue = useMemo(
    () => tasks.filter((t) => t.column === 'review' || t.column === 'in_progress' || t.column === 'queued'),
    [tasks]
  );
  const [index, setIndex] = useState(0);
  const [triagedIds, setTriagedIds] = useState<string[]>([]);
  const [revising, setRevising] = useState(false);
  const [reviseNote, setReviseNote] = useState('');

  const remaining = useMemo(() => queue.filter((t) => !triagedIds.includes(t.id)), [queue, triagedIds]);
  const current = remaining[Math.min(index, Math.max(0, remaining.length - 1))] ?? null;

  useEffect(() => {
    if (!open) {
      setIndex(0);
      setTriagedIds([]);
      setRevising(false);
      setReviseNote('');
    }
  }, [open]);

  const markTriaged = (id: string) => {
    setTriagedIds((prev) => (prev.includes(id) ? prev : [...prev, id]));
    setRevising(false);
    setReviseNote('');
    setIndex((prev) => Math.max(0, Math.min(prev, remaining.length - 2)));
  };

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        if (revising) {
          setRevising(false);
          return;
        }
        onClose();
        return;
      }
      if (revising || !current) return;
      const lower = e.key.toLowerCase();
      if (lower === 'j' || e.key === 'ArrowRight') {
        e.preventDefault();
        setIndex((i) => (i + 1) % remaining.length);
      } else if (lower === 'k' || e.key === 'ArrowLeft') {
        e.preventDefault();
        setIndex((i) => (i - 1 + remaining.length) % remaining.length);
      } else if (lower === 'a') {
        e.preventDefault();
        onApproveTask(current);
        markTriaged(current.id);
      } else if (lower === 'r') {
        e.preventDefault();
        setRevising(true);
      } else if (lower === 'd') {
        e.preventDefault();
        onDropTask(current);
        markTriaged(current.id);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, revising, current, remaining.length]);

  if (!open) return null;

  const total = Math.max(1, queue.length);
  const done = triagedIds.length;
  const pct = Math.min(100, Math.round((done / total) * 100));

  return (
    <div
      className="fixed inset-0 z-[80] bg-slate-950/55 backdrop-blur-[2px] flex items-center justify-center p-4"
      onClick={onClose}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label="Speed Triage Mode"
        onClick={(e) => e.stopPropagation()}
        className={`w-full max-w-2xl rounded-2xl border shadow-2xl overflow-hidden flex flex-col ${
          darkMode
            ? 'bg-[#1b1b1b] border-[#353535] text-slate-100'
            : 'bg-white border-slate-200 text-slate-900'
        }`}
      >
        <div
          className={`px-5 py-3.5 border-b flex items-center justify-between gap-3 ${
            darkMode ? 'border-[#303030]' : 'border-slate-200'
          }`}
        >
          <div className="flex items-center gap-2">
            <Zap className="w-4 h-4 text-amber-400" />
            <h2 className="text-[14px] font-semibold">Speed Triage · Inbox Zero</h2>
            <span
              className={`px-2 py-0.5 rounded-full text-[11px] font-semibold tabular-nums ${
                darkMode ? 'bg-[#282828] text-slate-300' : 'bg-slate-100 text-slate-600'
              }`}
            >
              {done} / {queue.length} triaged
            </span>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close Speed Triage"
            className={`p-1.5 rounded-lg cursor-pointer ${
              darkMode
                ? 'text-slate-400 hover:bg-white/10 hover:text-white'
                : 'text-slate-500 hover:bg-slate-100 hover:text-slate-900'
            }`}
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Progress Bar */}
        <div className={`h-1 w-full ${darkMode ? 'bg-[#282828]' : 'bg-slate-100'}`}>
          <div className="h-full bg-emerald-500 transition-all duration-300" style={{ width: `${pct}%` }} />
        </div>

        {!current ? (
          <div className="p-10 text-center space-y-3">
            <div className="w-12 h-12 mx-auto rounded-2xl bg-emerald-500/15 text-emerald-400 flex items-center justify-center">
              <Inbox className="w-6 h-6" />
            </div>
            <div className="text-[16px] font-semibold">Inbox Zero — All deliverables triaged</div>
            <p className={`text-[12.5px] ${darkMode ? 'text-slate-400' : 'text-slate-500'}`}>
              Approved items moved to Done and revision notes are queued for your AI team.
            </p>
            <button
              type="button"
              onClick={onClose}
              className="mt-2 px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-[12.5px] font-semibold cursor-pointer"
            >
              Back to Studio
            </button>
          </div>
        ) : (
          <div className="p-5 space-y-4">
            <div className="flex items-start justify-between gap-3">
              <div className="min-w-0">
                <div className="flex items-center gap-2 text-[11px] font-medium uppercase tracking-wider text-amber-500">
                  <span>{current.statusBadge}</span>
                  <span>·</span>
                  <span>
                    Item {Math.min(index + 1, remaining.length)} of {remaining.length}
                  </span>
                </div>
                <h3 className="mt-1 text-[17px] font-semibold leading-snug">{current.title}</h3>
                <p className={`mt-1 text-[12.5px] leading-relaxed ${darkMode ? 'text-slate-300' : 'text-slate-600'}`}>
                  {current.userPromptQuote}
                </p>
              </div>
              <div className="flex items-center gap-1 shrink-0">
                <button
                  type="button"
                  onClick={() => setIndex((i) => (i - 1 + remaining.length) % remaining.length)}
                  title="Previous (K)"
                  className={`p-1.5 rounded-lg border cursor-pointer ${
                    darkMode ? 'border-[#353535] hover:bg-white/5' : 'border-slate-200 hover:bg-slate-50'
                  }`}
                >
                  <ChevronLeft className="w-4 h-4" />
                </button>
                <button
                  type="button"
                  onClick={() => setIndex((i) => (i + 1) % remaining.length)}
                  title="Next (J)"
                  className={`p-1.5 rounded-lg border cursor-pointer ${
                    darkMode ? 'border-[#353535] hover:bg-white/5' : 'border-slate-200 hover:bg-slate-50'
                  }`}
                >
                  <ChevronRight className="w-4 h-4" />
                </button>
              </div>
            </div>

            {(current.proof?.afterImage || current.thumbnail) && (
              <div
                className={`rounded-xl border overflow-hidden grid ${
                  current.proof?.beforeImage && current.proof?.afterImage ? 'grid-cols-2' : 'grid-cols-1'
                } gap-px ${darkMode ? 'bg-[#353535] border-[#353535]' : 'bg-slate-200 border-slate-200'}`}
              >
                {current.proof?.beforeImage && (
                  <div className="relative aspect-video bg-black/20">
                    <img
                      src={current.proof.beforeImage}
                      alt="Before"
                      className="w-full h-full object-cover"
                    />
                    <span className="absolute top-2 left-2 px-2 py-0.5 rounded bg-black/70 text-white text-[10.5px] font-semibold">
                      Before (v1)
                    </span>
                  </div>
                )}
                <div className="relative aspect-video bg-black/20">
                  <img
                    src={current.proof?.afterImage || current.thumbnail}
                    alt="After"
                    className="w-full h-full object-cover"
                  />
                  <span className="absolute top-2 left-2 px-2 py-0.5 rounded bg-emerald-600/90 text-white text-[10.5px] font-semibold">
                    After (v2)
                  </span>
                </div>
              </div>
            )}

            {revising ? (
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  if (!reviseNote.trim()) return;
                  onReviseTask(current, reviseNote.trim());
                  markTriaged(current.id);
                }}
                className="flex items-center gap-2"
              >
                <input
                  autoFocus
                  type="text"
                  value={reviseNote}
                  onChange={(e) => setReviseNote(e.target.value)}
                  placeholder="1-line tweak for AI (Enter to queue, Esc to cancel)..."
                  className={`flex-1 h-9 px-3 rounded-xl border text-[13px] outline-none ${
                    darkMode
                      ? 'bg-[#161616] border-indigo-400 text-white placeholder:text-slate-500'
                      : 'bg-white border-indigo-500 text-slate-900 placeholder:text-slate-400'
                  }`}
                />
                <button
                  type="submit"
                  disabled={!reviseNote.trim()}
                  className="h-9 px-3.5 rounded-xl bg-indigo-500 hover:bg-indigo-400 text-white text-[12.5px] font-semibold cursor-pointer disabled:opacity-40"
                >
                  Queue Tweak
                </button>
              </form>
            ) : (
              <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      onApproveTask(current);
                      markTriaged(current.id);
                    }}
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-[12.5px] font-semibold cursor-pointer"
                  >
                    <CheckCircle2 className="w-4 h-4" />
                    <span>Approve</span>
                    <kbd className="ml-1 px-1.5 py-0.5 rounded bg-black/20 text-[10px]">A</kbd>
                  </button>
                  <button
                    type="button"
                    onClick={() => setRevising(true)}
                    className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border text-[12.5px] font-semibold cursor-pointer ${
                      darkMode
                        ? 'bg-[#222222] border-[#3b3b3b] text-slate-100 hover:bg-[#303030]'
                        : 'bg-slate-50 border-slate-200 text-slate-800 hover:bg-slate-100'
                    }`}
                  >
                    <MessageSquarePlus className="w-4 h-4 text-indigo-400" />
                    <span>Revise</span>
                    <kbd className="ml-1 px-1.5 py-0.5 rounded bg-black/10 text-[10px]">R</kbd>
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      onDropTask(current);
                      markTriaged(current.id);
                    }}
                    className={`inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border text-[12.5px] font-medium cursor-pointer ${
                      darkMode
                        ? 'border-red-500/30 text-red-300 hover:bg-red-950/50'
                        : 'border-red-200 text-red-700 hover:bg-red-50'
                    }`}
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                    <span>Drop</span>
                    <kbd className="ml-1 px-1.5 py-0.5 rounded bg-black/10 text-[10px]">D</kbd>
                  </button>
                </div>
                <span className={`text-[11.5px] ${darkMode ? 'text-slate-400' : 'text-slate-500'}`}>
                  J / K navigate · A approve · R revise · D drop
                </span>
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
};
