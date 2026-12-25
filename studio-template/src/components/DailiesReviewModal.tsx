import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  BookOpen,
  Check,
  ChevronLeft,
  ChevronRight,
  Clock,
  ExternalLink,
  Image as ImageIcon,
  ListChecks,
  MessageSquare,
  Music,
  Pause,
  Play,
  Sparkles,
  X,
} from 'lucide-react';
import type { GameId } from '../types/studio';
import type { NormalizedStudioDataset } from '../utils/studioAdapters';
import type { StudioTab } from './TopBar';

export interface DailiesItem {
  id: string;
  kind: 'task' | 'gallery' | 'sound' | 'story' | 'ui';
  title: string;
  subtitle?: string;
  note?: string;
  image?: string;
  audioPath?: string;
  tab: StudioTab;
  targetId: string;
  badge: string;
  steps?: { label: string; done: boolean }[];
}

export interface DailiesReviewModalProps {
  open: boolean;
  onClose: () => void;
  dataset: NormalizedStudioDataset;
  activeGame: GameId;
  darkMode: boolean;
  assistantName?: string;
  onApproveItem: (item: DailiesItem) => void;
  onRequestChangeItem: (item: DailiesItem, note: string) => void;
  onOpenInTab: (tab: StudioTab, targetId: string) => void;
}

const KIND_LABEL: Record<DailiesItem['kind'], string> = {
  task: 'Task',
  gallery: 'Artwork',
  sound: 'Sound',
  story: 'Story',
  ui: 'Screens',
};

export function buildDailiesItems(dataset: NormalizedStudioDataset, activeGame: GameId): DailiesItem[] {
  const items: DailiesItem[] = [];

  const tasks = Array.isArray(dataset.tasks) ? dataset.tasks : [];
  for (const task of tasks) {
    if (task.gameId !== activeGame || task.column !== 'review') continue;
    items.push({
      id: task.id,
      kind: 'task',
      title: task.title,
      subtitle: task.statusBadge,
      note: task.userPromptQuote,
      image: task.thumbnail,
      tab: 'kanban',
      targetId: task.id,
      badge: 'In review',
      steps: task.steps.map((step) => ({ label: step.label, done: step.done })),
    });
  }

  const galleryAssets = Array.isArray(dataset.galleryAssets) ? dataset.galleryAssets : [];
  for (const asset of galleryAssets) {
    if (asset.gameId !== activeGame) continue;
    if (asset.status !== 'needs_look' && asset.freshness !== 'outdated') continue;
    items.push({
      id: asset.id,
      kind: 'gallery',
      title: asset.name,
      subtitle: [asset.category, asset.version].filter(Boolean).join(' · '),
      note: asset.purpose || asset.lastPrompt,
      image: asset.image || asset.beforeImage || asset.afterImage,
      tab: 'gallery',
      targetId: asset.id,
      badge: asset.freshness === 'outdated' ? 'Outdated' : 'Needs a look',
    });
  }

  const sounds = Array.isArray(dataset.sounds) ? dataset.sounds : [];
  for (const sound of sounds) {
    if (sound.gameId !== activeGame) continue;
    if (sound.freshness !== 'outdated' && sound.freshness !== 'updating') continue;
    items.push({
      id: sound.id,
      kind: 'sound',
      title: sound.name,
      subtitle: sound.category,
      note: sound.purpose,
      audioPath: sound.audioPath,
      tab: 'sounds',
      targetId: sound.id,
      badge: sound.freshness === 'outdated' ? 'Outdated' : 'Updating',
    });
  }

  // Story picks from the AI still need a look; streamer picks are settled.
  const storybook = Array.isArray(dataset.storybook) ? dataset.storybook : [];
  for (const section of storybook) {
    if (section.origin !== 'AI Pick') continue;
    items.push({
      id: section.id,
      kind: 'story',
      title: section.title,
      subtitle: section.category,
      note: section.summary,
      image: section.thumbnail,
      audioPath: section.audioPreview,
      tab: 'bible',
      targetId: section.linkedNodeId || section.id,
      badge: 'AI Pick',
    });
  }

  return items;
}

export const DailiesReviewModal: React.FC<DailiesReviewModalProps> = ({
  open,
  onClose,
  dataset,
  activeGame,
  darkMode,
  assistantName,
  onApproveItem,
  onRequestChangeItem,
  onOpenInTab,
}) => {
  const builtItems = useMemo(() => buildDailiesItems(dataset, activeGame), [dataset, activeGame]);
  const [removedIds, setRemovedIds] = useState<string[]>([]);
  const [orderIds, setOrderIds] = useState<string[] | null>(null);
  const [index, setIndex] = useState(0);
  const [noteDraft, setNoteDraft] = useState('');
  const [audioPlaying, setAudioPlaying] = useState(false);
  const noteRef = useRef<HTMLTextAreaElement | null>(null);
  const audioRef = useRef<HTMLAudioElement | null>(null);

  const reel = useMemo(() => {
    const visible = builtItems.filter((item) => !removedIds.includes(item.id));
    if (!orderIds || orderIds.length === 0) return visible;
    const rank = new Map(orderIds.map((id, position) => [id, position]));
    return [...visible].sort(
      (a, b) => (rank.get(a.id) ?? Number.MAX_SAFE_INTEGER) - (rank.get(b.id) ?? Number.MAX_SAFE_INTEGER)
    );
  }, [builtItems, removedIds, orderIds]);

  const safeIndex = reel.length > 0 ? Math.min(Math.max(0, index), reel.length - 1) : 0;
  const current: DailiesItem | null = reel[safeIndex] ?? null;
  const currentId = current?.id;

  useEffect(() => {
    if (open) {
      setRemovedIds([]);
      setOrderIds(null);
      setIndex(0);
      setNoteDraft('');
      setAudioPlaying(false);
    }
  }, [open, activeGame]);

  useEffect(() => {
    setNoteDraft('');
    setAudioPlaying(false);
  }, [currentId]);

  const markCurrentHandled = () => {
    if (!current) return;
    setRemovedIds((prev) => (prev.includes(current.id) ? prev : [...prev, current.id]));
    setIndex((prev) => Math.min(prev, Math.max(0, reel.length - 2)));
  };

  const approveCurrent = () => {
    if (!current) return;
    onApproveItem(current);
    markCurrentHandled();
  };

  const submitChangeRequest = () => {
    const note = noteDraft.trim();
    if (!current || !note) return;
    onRequestChangeItem(current, note);
    setNoteDraft('');
    markCurrentHandled();
  };

  const snoozeCurrent = () => {
    if (!current || reel.length < 2) return;
    const ids = reel.map((item) => item.id);
    ids.splice(safeIndex, 1);
    ids.push(current.id);
    setOrderIds(ids);
    if (safeIndex >= ids.length - 1) setIndex(0);
  };

  const openCurrentInTab = () => {
    if (!current) return;
    onOpenInTab(current.tab, current.targetId);
    onClose();
  };

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      const editable = Boolean(
        target &&
          (target.tagName === 'INPUT' ||
            target.tagName === 'TEXTAREA' ||
            target.tagName === 'SELECT' ||
            target.isContentEditable)
      );

      if (e.key === 'Escape') {
        e.preventDefault();
        onClose();
        return;
      }
      if (editable) {
        if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) {
          e.preventDefault();
          submitChangeRequest();
        }
        return;
      }
      if (e.ctrlKey || e.metaKey || e.altKey) return;

      switch (e.key) {
        case 'ArrowLeft':
          e.preventDefault();
          setIndex((prev) => Math.max(0, prev - 1));
          break;
        case 'ArrowRight':
          e.preventDefault();
          setIndex((prev) => Math.min(Math.max(0, reel.length - 1), prev + 1));
          break;
        case 'a':
        case 'A':
          e.preventDefault();
          approveCurrent();
          break;
        case 'r':
        case 'R':
          e.preventDefault();
          noteRef.current?.focus();
          break;
        case 's':
        case 'S':
          e.preventDefault();
          snoozeCurrent();
          break;
        case 'o':
        case 'O':
          e.preventDefault();
          openCurrentInTab();
          break;
        default:
          break;
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  });

  if (!open) return null;

  const toggleAudioPreview = () => {
    const element = audioRef.current;
    if (!element) return;
    if (audioPlaying) {
      try {
        element.pause();
      } catch {
        setAudioPlaying(false);
      }
      return;
    }
    try {
      const result = element.play() as unknown;
      if (result && typeof (result as Promise<void>).catch === 'function') {
        void (result as Promise<void>).catch(() => setAudioPlaying(false));
      }
    } catch {
      setAudioPlaying(false);
    }
  };

  const panelCls = darkMode ? 'border-slate-700 bg-slate-900 text-slate-100' : 'border-slate-300 bg-white text-slate-800';
  const subtleTextCls = darkMode ? 'text-slate-400' : 'text-slate-500';
  const softBoxCls = darkMode ? 'border-slate-800 bg-slate-950/60' : 'border-slate-200 bg-slate-50';
  const buttonCls = darkMode
    ? 'bg-slate-800 text-slate-200 hover:bg-slate-700'
    : 'bg-slate-100 text-slate-700 hover:bg-slate-200';
  const noteInputCls = darkMode
    ? 'border-slate-600 bg-slate-950 text-slate-100 placeholder:text-slate-500'
    : 'border-slate-300 bg-white text-slate-800 placeholder:text-slate-400';

  const kindIcon = current ? (
    current.kind === 'sound' ? (
      <Music className="h-5 w-5" aria-hidden="true" />
    ) : current.kind === 'gallery' ? (
      <ImageIcon className="h-5 w-5" aria-hidden="true" />
    ) : current.kind === 'story' || current.kind === 'ui' ? (
      <BookOpen className="h-5 w-5" aria-hidden="true" />
    ) : (
      <ListChecks className="h-5 w-5" aria-hidden="true" />
    )
  ) : null;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Dailies review"
      onClick={onClose}
      className="fixed inset-0 z-[80] flex items-center justify-center bg-slate-950/75 p-4 backdrop-blur-sm"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className={`flex max-h-[92vh] w-full max-w-3xl flex-col overflow-hidden rounded-2xl border shadow-2xl transition-colors ${panelCls}`}
      >
        <div className={`flex items-start justify-between gap-4 border-b px-5 py-4 ${darkMode ? 'border-slate-800' : 'border-slate-200'}`}>
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <h2 className="text-[16px] font-bold">Dailies review</h2>
              {current ? (
                <span
                  className={`rounded-full px-2 py-0.5 text-[11px] font-semibold tabular-nums ${
                    darkMode ? 'bg-slate-800 text-slate-300' : 'bg-slate-100 text-slate-600'
                  }`}
                >
                  {safeIndex + 1} of {reel.length}
                </span>
              ) : null}
            </div>
            <p className={`mt-0.5 text-[12px] ${subtleTextCls}`}>
              {assistantName ? `${assistantName} queued everything that needs a look.` : 'Everything that needs a look, in one place.'}
            </p>
          </div>
          <div className="flex shrink-0 items-center gap-1.5">
            {reel.length > 1 ? (
              <>
                <button
                  type="button"
                  onClick={() => setIndex((prev) => Math.max(0, prev - 1))}
                  disabled={safeIndex === 0}
                  aria-label="Previous item"
                  className={`cursor-pointer rounded-lg p-2 transition-colors disabled:cursor-not-allowed disabled:opacity-40 ${buttonCls}`}
                >
                  <ChevronLeft className="h-4 w-4" aria-hidden="true" />
                </button>
                <button
                  type="button"
                  onClick={() => setIndex((prev) => Math.min(reel.length - 1, prev + 1))}
                  disabled={safeIndex >= reel.length - 1}
                  aria-label="Next item"
                  className={`cursor-pointer rounded-lg p-2 transition-colors disabled:cursor-not-allowed disabled:opacity-40 ${buttonCls}`}
                >
                  <ChevronRight className="h-4 w-4" aria-hidden="true" />
                </button>
              </>
            ) : null}
            <button
              type="button"
              onClick={onClose}
              aria-label="Close dailies review"
              className={`cursor-pointer rounded-lg p-2 transition-colors ${buttonCls}`}
            >
              <X className="h-4 w-4" aria-hidden="true" />
            </button>
          </div>
        </div>

        {current ? (
          <div className="min-h-0 flex-1 overflow-y-auto px-5 py-4">
            <div className="flex flex-wrap items-center gap-2">
              <span className="inline-flex items-center gap-1 rounded-full bg-emerald-600 px-2.5 py-1 text-[11px] font-bold text-white">
                {kindIcon}
                {KIND_LABEL[current.kind]}
              </span>
              <span className={`rounded-full px-2.5 py-1 text-[11px] font-semibold ${darkMode ? 'bg-slate-800 text-amber-300' : 'bg-amber-100 text-amber-800'}`}>
                {current.badge}
              </span>
              {current.subtitle ? <span className={`text-[12px] ${subtleTextCls}`}>{current.subtitle}</span> : null}
            </div>

            <h3 className="mt-3 text-[18px] leading-snug font-bold">{current.title}</h3>

            <div className={`mt-4 flex min-h-[220px] items-center justify-center rounded-xl border p-4 ${softBoxCls}`}>
              {current.kind === 'sound' && current.audioPath ? (
                <div className="flex w-full max-w-md flex-col items-center gap-4">
                  <button
                    type="button"
                    onClick={toggleAudioPreview}
                    aria-label={audioPlaying ? `Pause ${current.title}` : `Play ${current.title}`}
                    className="flex h-16 w-16 cursor-pointer items-center justify-center rounded-full bg-emerald-600 text-white transition-colors hover:bg-emerald-500"
                  >
                    {audioPlaying ? (
                      <Pause className="h-6 w-6" aria-hidden="true" />
                    ) : (
                      <Play className="ml-1 h-6 w-6" aria-hidden="true" />
                    )}
                  </button>
                  <audio
                    key={current.audioPath}
                    ref={audioRef}
                    src={current.audioPath}
                    controls
                    preload="metadata"
                    aria-label={`Audio preview for ${current.title}`}
                    onPlay={() => setAudioPlaying(true)}
                    onPause={() => setAudioPlaying(false)}
                    onEnded={() => setAudioPlaying(false)}
                    className="w-full"
                  />
                  {current.note ? <p className={`text-center text-[13px] ${subtleTextCls}`}>{current.note}</p> : null}
                </div>
              ) : current.image ? (
                <img
                  src={current.image}
                  alt={current.title}
                  draggable={false}
                  className="max-h-[340px] w-auto max-w-full rounded-lg object-contain shadow-lg"
                />
              ) : current.kind === 'task' && current.steps && current.steps.length > 0 ? (
                <div className="w-full max-w-md">
                  <p className={`text-[12px] font-bold tracking-wide uppercase ${subtleTextCls}`}>Steps</p>
                  <ul className="mt-2 space-y-2">
                    {current.steps.map((step, stepIndex) => (
                      <li key={`${current.id}-step-${stepIndex}`} className="flex items-start gap-2 text-[13px]">
                        <span
                          className={`mt-0.5 flex h-4 w-4 shrink-0 items-center justify-center rounded-full ${
                            step.done ? 'bg-emerald-600 text-white' : darkMode ? 'bg-slate-700 text-slate-400' : 'bg-slate-200 text-slate-500'
                          }`}
                        >
                          {step.done ? <Check className="h-3 w-3" aria-hidden="true" /> : null}
                        </span>
                        <span className={step.done ? subtleTextCls : ''}>{step.label}</span>
                      </li>
                    ))}
                  </ul>
                  {current.note ? (
                    <p className={`mt-4 border-l-2 border-emerald-500 pl-3 text-[13px] italic ${subtleTextCls}`}>
                      “{current.note}”
                    </p>
                  ) : null}
                </div>
              ) : (
                <div className="flex max-w-md flex-col items-center gap-3 text-center">
                  <span className={`flex h-14 w-14 items-center justify-center rounded-2xl ${darkMode ? 'bg-slate-800 text-slate-300' : 'bg-white text-slate-500'}`}>
                    {kindIcon}
                  </span>
                  <p className="text-[14px] font-semibold">{current.title}</p>
                  {current.note ? <p className={`text-[13px] leading-relaxed ${subtleTextCls}`}>{current.note}</p> : null}
                </div>
              )}
            </div>

            {current.kind !== 'sound' && current.note && current.image ? (
              <p className={`mt-3 text-[13px] leading-relaxed ${subtleTextCls}`}>{current.note}</p>
            ) : null}

            <div className="mt-4">
              <label htmlFor="dailies-change-note" className={`text-[12px] font-semibold ${subtleTextCls}`}>
                Quick change note
              </label>
              <textarea
                id="dailies-change-note"
                ref={noteRef}
                value={noteDraft}
                rows={2}
                placeholder="Say what to change… Ctrl+Enter sends"
                onChange={(e) => setNoteDraft(e.target.value)}
                className={`mt-1.5 w-full resize-y rounded-xl border px-3 py-2 text-[13px] transition-colors outline-none focus:border-emerald-500 ${noteInputCls}`}
              />
            </div>
          </div>
        ) : (
          <div className="flex flex-1 flex-col items-center justify-center px-6 py-14 text-center">
            <span className="flex h-16 w-16 items-center justify-center rounded-full bg-emerald-600 text-white">
              <Check className="h-8 w-8" aria-hidden="true" />
            </span>
            <h3 className="mt-5 text-[20px] font-bold">All caught up!</h3>
            <p className={`mt-2 max-w-sm text-[13px] leading-relaxed ${subtleTextCls}`}>
              Nothing needs a look right now across tasks, artwork, sounds, and story picks.
            </p>
            <button
              type="button"
              onClick={onClose}
              className="mt-6 cursor-pointer rounded-lg bg-emerald-600 px-4 py-2 text-[13px] font-semibold text-white transition-colors hover:bg-emerald-500"
            >
              Close
            </button>
          </div>
        )}

        {current ? (
          <div className={`border-t px-5 py-4 ${darkMode ? 'border-slate-800' : 'border-slate-200'}`}>
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={approveCurrent}
                className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg bg-emerald-600 px-3.5 py-2 text-[13px] font-semibold text-white transition-colors hover:bg-emerald-500"
              >
                <Check className="h-4 w-4" aria-hidden="true" />
                Approve
              </button>
              <button
                type="button"
                onClick={submitChangeRequest}
                disabled={!noteDraft.trim()}
                className={`inline-flex cursor-pointer items-center gap-1.5 rounded-lg px-3.5 py-2 text-[13px] font-semibold transition-colors disabled:cursor-not-allowed disabled:opacity-45 ${buttonCls}`}
              >
                <MessageSquare className="h-4 w-4" aria-hidden="true" />
                Request Change
              </button>
              <button
                type="button"
                onClick={snoozeCurrent}
                className={`inline-flex cursor-pointer items-center gap-1.5 rounded-lg px-3.5 py-2 text-[13px] font-semibold transition-colors ${buttonCls}`}
              >
                <Clock className="h-4 w-4" aria-hidden="true" />
                Snooze
              </button>
              <button
                type="button"
                onClick={openCurrentInTab}
                className={`inline-flex cursor-pointer items-center gap-1.5 rounded-lg px-3.5 py-2 text-[13px] font-semibold transition-colors ${buttonCls}`}
              >
                <ExternalLink className="h-4 w-4" aria-hidden="true" />
                Open in Tab
              </button>
            </div>
            <p className={`mt-3 flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] ${subtleTextCls}`}>
              <span className="inline-flex items-center gap-1">
                <Sparkles className="h-3 w-3" aria-hidden="true" /> Shortcuts
              </span>
              <span>← → move</span>
              <span>A approve</span>
              <span>R note</span>
              <span>S snooze</span>
              <span>O open</span>
              <span>Esc close</span>
            </p>
          </div>
        ) : null}
      </div>
    </div>
  );
};

export default DailiesReviewModal;
