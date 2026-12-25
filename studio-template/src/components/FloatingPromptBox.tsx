import React, { useState, useRef, useEffect, useCallback } from 'react';
import {
  Plus,
  RotateCcw,
  X,
  Image as ImageIcon,
  Check,
  PenTool,
  Paperclip,
} from 'lucide-react';
import type { InlinePromptSegment } from '../types/studio';
import { InlineMediaPrompt } from './InlineMediaPrompt';
import { openMediaLightbox } from './MediaLightbox';

const PROMPT_HISTORY_KEY = 'studio:prompt-history';
const MAX_PROMPT_HISTORY = 5;

function loadPromptHistory(): string[] {
  try {
    const raw = window.sessionStorage.getItem(PROMPT_HISTORY_KEY);
    const parsed: unknown = raw ? JSON.parse(raw) : [];
    if (Array.isArray(parsed)) {
      return parsed
        .filter((item): item is string => typeof item === 'string' && item.trim().length > 0)
        .map((item) => item.replace(/\s+/g, ' ').trim())
        .slice(0, MAX_PROMPT_HISTORY);
    }
  } catch {
    // Storage can be unavailable in private or sandboxed windows.
  }
  return [];
}

function savePromptHistory(items: string[]): void {
  try {
    window.sessionStorage.setItem(PROMPT_HISTORY_KEY, JSON.stringify(items));
  } catch {
    // Storage can be unavailable in private or sandboxed windows.
  }
}

export interface AttachedMedia {
  name: string;
  previewUrl?: string;
}

interface FloatingPromptBoxProps {
  selectedLabels: string[];
  noteText: string;
  onChangeNoteText: (val: string) => void;
  attachments: AttachedMedia[];
  onAddAttachment: (media: AttachedMedia) => void;
  onRemoveAttachment: (index: number) => void;
  inlineSegments?: InlinePromptSegment[];
  onChangeInlineSegments?: (next: InlinePromptSegment[]) => void;
  onOpenMarkup?: () => void;
  markupLabel?: string;
  onAddToQueue: () => void;
  canRevert?: boolean;
  revertLabel?: string;
  onRevert?: () => void;
  onClearSelection: () => void;
  variant?: 'docked' | 'floating';
  darkMode?: boolean;
  justQueuedMsg?: string | null;
  onSubmit?: () => void;
  assistantName?: string;
}

export const FloatingPromptBox: React.FC<FloatingPromptBoxProps> = ({
  selectedLabels,
  noteText,
  onChangeNoteText,
  attachments,
  onAddAttachment,
  onRemoveAttachment,
  inlineSegments,
  onChangeInlineSegments,
  onOpenMarkup,
  markupLabel = 'Draw / Circle on asset',
  onAddToQueue,
  canRevert = true,
  revertLabel = 'Revert v2 → v1',
  onRevert,
  onClearSelection,
  variant = 'docked',
  darkMode = false,
  justQueuedMsg,
  onSubmit,
  assistantName,
}) => {
  const aiLabel = assistantName?.trim() || 'AI';
  const [dragOver, setDragOver] = useState(false);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const textareaRef = useRef<HTMLTextAreaElement | null>(null);
  const historyRef = useRef<string[]>([]);
  const [historyCount, setHistoryCount] = useState<number>(() => {
    const stored = loadPromptHistory();
    historyRef.current = stored;
    return stored.length;
  });
  const historyCursorRef = useRef(-1);
  const skipAutoRecordRef = useRef(false);
  const prevNoteRef = useRef('');

  const recordNote = useCallback((text: string) => {
    const cleaned = text.replace(/\s+/g, ' ').trim();
    if (!cleaned) return;
    const stored = loadPromptHistory();
    const base = stored.length > 0 ? stored : historyRef.current;
    if (base[0] === cleaned) {
      historyRef.current = base;
      setHistoryCount(base.length);
      return;
    }
    const next = [cleaned, ...base.filter((item) => item !== cleaned)].slice(0, MAX_PROMPT_HISTORY);
    historyRef.current = next;
    savePromptHistory(next);
    setHistoryCount(next.length);
  }, []);

  const recallHistory = useCallback(
    (step: -1 | 1): boolean => {
      const stored = loadPromptHistory();
      const history = stored.length > 0 ? stored : historyRef.current;
      historyRef.current = history;
      if (history.length === 0) return false;
      setHistoryCount(history.length);
      const nextCursor =
        step === -1 ? historyCursorRef.current + 1 : historyCursorRef.current - 1;
      skipAutoRecordRef.current = true;
      if (nextCursor < 0) {
        historyCursorRef.current = -1;
        onChangeNoteText('');
        return true;
      }
      const clamped = Math.min(history.length - 1, nextCursor);
      historyCursorRef.current = clamped;
      const draft = history[clamped];
      onChangeNoteText(draft);
      requestAnimationFrame(() => {
        const el = textareaRef.current;
        if (el) {
          el.focus();
          const end = el.value.length;
          try {
            el.setSelectionRange(end, end);
          } catch {
            // Some input types do not support selection ranges.
          }
        }
      });
      return true;
    },
    [onChangeNoteText]
  );

  useEffect(() => {
    const current = noteText.replace(/\s+/g, ' ').trim();
    const prev = prevNoteRef.current;
    if (prev && !current && !skipAutoRecordRef.current) {
      recordNote(prev);
    }
    if (!current) historyCursorRef.current = -1;
    skipAutoRecordRef.current = false;
    prevNoteRef.current = current;
  }, [noteText, recordNote]);

  const handleClearNote = () => {
    skipAutoRecordRef.current = true;
    historyCursorRef.current = -1;
    onChangeNoteText('');
    textareaRef.current?.focus();
  };

  useEffect(() => {
    if (selectedLabels.length === 0) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        onClearSelection();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [selectedLabels.length, onClearSelection]);

  if (selectedLabels.length === 0) return null;

  const headerTitle =
    selectedLabels.length === 1
      ? selectedLabels[0]
      : `${selectedLabels.length} selected · ${selectedLabels.slice(0, 2).join(', ')}${
          selectedLabels.length > 2 ? ` +${selectedLabels.length - 2}` : ''
        }`;

  const usingInlineMode = Boolean(inlineSegments && onChangeInlineSegments);

  const handleDropIntoInline = (files: FileList) => {
    if (!onChangeInlineSegments || !inlineSegments) return;
    Array.from(files).forEach((file) => {
      const sizeKb = `${Math.max(1, Math.round(file.size / 1024))} KB`;
      if (file.type.startsWith('image/')) {
        const reader = new FileReader();
        reader.onload = () => {
          const previewUrl = typeof reader.result === 'string' ? reader.result : undefined;
          onChangeInlineSegments([
            ...inlineSegments,
            { type: 'media', mediaName: file.name, mediaSize: sizeKb, mediaUrl: previewUrl },
            { type: 'text', text: ' ' },
          ]);
        };
        reader.readAsDataURL(file);
      } else {
        onChangeInlineSegments([
          ...inlineSegments,
          { type: 'media', mediaName: file.name, mediaSize: sizeKb },
          { type: 'text', text: ' ' },
        ]);
      }
    });
  };

  const handleFallbackFiles = (files: FileList | null) => {
    if (!files || files.length === 0) return;
    Array.from(files).forEach((file) => {
      if (file.type.startsWith('image/')) {
        const reader = new FileReader();
        reader.onload = () => {
          onAddAttachment({
            name: file.name,
            previewUrl: typeof reader.result === 'string' ? reader.result : undefined,
          });
        };
        reader.readAsDataURL(file);
      } else {
        onAddAttachment({ name: file.name });
      }
    });
  };

  const hasContent = usingInlineMode
    ? Boolean(
        inlineSegments?.some(
          (s) => (s.type === 'text' && (s.text || '').trim().length > 0) || s.type === 'media'
        )
      )
    : noteText.trim().length > 0;

  const containerCls =
    variant === 'floating'
      ? 'absolute top-14 right-4 z-30 w-[384px] max-w-[calc(100%-32px)] max-h-[calc(100%-148px)] overflow-y-auto shadow-xl'
      : 'w-[372px] shrink-0 self-start shadow-xs';

  const cardSurface = darkMode
    ? 'bg-slate-900 border border-slate-700 text-slate-100'
    : 'bg-white border border-[#e2e8f0] text-[#111827]';

  return (
    <aside
      className={`${containerCls} ${cardSurface} rounded-xl overflow-hidden`}
      aria-label="Direction note"
    >
      {/* Clean Sentence-Case Header */}
      <div
        className={`px-3.5 py-2.5 flex items-center justify-between gap-2 border-b ${
          darkMode ? 'border-slate-800' : 'border-[#e5e7eb]'
        }`}
      >
        <div className="flex items-center gap-2 min-w-0">
          <span
            className={`w-2 h-2 rounded-full shrink-0 ${
              darkMode ? 'bg-slate-200' : 'bg-[#111827]'
            }`}
          />
          <span
            className="text-[12.5px] font-semibold tracking-[-0.01em] truncate"
            title={headerTitle}
          >
            {headerTitle}
          </span>
        </div>
        <button
          type="button"
          onClick={onClearSelection}
          title="Clear selection"
          aria-label="Clear selection"
          className={`p-1 rounded-md transition-colors cursor-pointer shrink-0 ${
            darkMode
              ? 'text-slate-400 hover:text-slate-100 hover:bg-slate-800'
              : 'text-[#6b7280] hover:text-[#111827] hover:bg-[#f3f4f6]'
          }`}
        >
          <X className="w-3.5 h-3.5" />
        </button>
      </div>

      <div className="p-3.5 space-y-3">
        {/* Direction Field */}
        <div className="space-y-1.5">
          <div className="flex items-baseline justify-between gap-2">
            <span
              className={`text-[12px] font-medium ${
                darkMode ? 'text-slate-200' : 'text-[#374151]'
              }`}
            >
              Your direction
            </span>
            <span className={`text-[11px] ${darkMode ? 'text-slate-400' : 'text-[#6b7280]'}`}>
              Shift+Click to multi-select
            </span>
          </div>

          {usingInlineMode && inlineSegments && onChangeInlineSegments ? (
            <InlineMediaPrompt
              segments={inlineSegments}
              onChangeSegments={onChangeInlineSegments}
              darkMode={darkMode}
              onDropFiles={handleDropIntoInline}
              minHeightClass="min-h-[116px]"
              onSubmit={onSubmit}
              assistantName={aiLabel}
            />
          ) : (
            <div
              onDragOver={(e) => {
                e.preventDefault();
                setDragOver(true);
              }}
              onDragLeave={() => setDragOver(false)}
              onDrop={(e) => {
                e.preventDefault();
                setDragOver(false);
                handleFallbackFiles(e.dataTransfer.files);
              }}
              className={`rounded-lg border px-3 py-2 transition-colors ${
                dragOver
                  ? darkMode
                    ? 'border-sky-400 bg-slate-900'
                    : 'border-[#111827] bg-white'
                  : darkMode
                  ? 'bg-slate-950/70 border-slate-700 focus-within:border-slate-500'
                  : 'bg-[#f8f9fb] border-[#e5e7eb] focus-within:bg-white focus-within:border-[#9ca3af]'
              }`}
            >
              <textarea
                ref={textareaRef}
                value={noteText}
                onChange={(e) => {
                  historyCursorRef.current = -1;
                  skipAutoRecordRef.current = true;
                  onChangeNoteText(e.target.value);
                  const el = e.currentTarget;
                  if (el.scrollHeight > el.clientHeight) {
                    el.scrollTop = el.scrollHeight;
                  }
                }}
                rows={4}
                onKeyDown={(e) => {
                  if ((e.ctrlKey || e.metaKey) && e.key === 'Enter') {
                    e.preventDefault();
                    if (hasContent) {
                      if (noteText.trim().length > 0) {
                        recordNote(noteText);
                        skipAutoRecordRef.current = true;
                      }
                      if (onSubmit) onSubmit();
                      else onAddToQueue();
                    }
                    return;
                  }
                  if (e.shiftKey || e.ctrlKey || e.metaKey || e.altKey) return;
                  if (e.key === 'ArrowUp') {
                    if (!noteText.trim() || historyCursorRef.current >= 0) {
                      if (recallHistory(-1)) e.preventDefault();
                    }
                  } else if (e.key === 'ArrowDown' && historyCursorRef.current >= 0) {
                    if (recallHistory(1)) e.preventDefault();
                  }
                }}
                onPaste={(e) => {
                  const cd = e.clipboardData;
                  if (!cd) return;
                  let files: File[] = Array.from(cd.files ?? []);
                  if (files.length === 0) {
                    files = Array.from(cd.items ?? [])
                      .filter((it) => it.kind === 'file')
                      .map((it) => it.getAsFile())
                      .filter((f): f is File => f !== null);
                  }
                  if (files.length === 0) return;
                  e.preventDefault();
                  const dt = new DataTransfer();
                  files.forEach((f) => dt.items.add(f));
                  handleFallbackFiles(dt.files);
                }}
                placeholder="Describe what to change in plain English — drop images, videos, GIFs, or files directly here..."
                className={`w-full max-h-[200px] overflow-y-auto bg-transparent text-[13px] leading-[1.6] outline-none resize-y ${
                  darkMode
                    ? 'text-slate-100 placeholder:text-slate-400'
                    : 'text-[#111827] placeholder:text-[#9ca3af]'
                }`}
              />

              {attachments.length > 0 && (
                <div
                  className={`flex flex-wrap gap-1.5 mt-1.5 pt-2 border-t ${
                    darkMode ? 'border-slate-700' : 'border-[#e5e7eb]/80'
                  }`}
                >
                  {attachments.map((att, idx) => (
                    <span
                      key={`${att.name}-${idx}`}
                      className={`inline-flex items-center gap-1.5 px-1.5 py-0.5 rounded-md border text-[11.5px] font-medium ${
                        darkMode
                          ? 'bg-slate-800 border-slate-600 text-sky-300'
                          : 'bg-white border-[#e5e7eb] text-[#1d4ed8]'
                      }`}
                    >
                      <button
                        type="button"
                        onClick={() =>
                          openMediaLightbox({
                            src: att.previewUrl,
                            title: att.name,
                            subtitle: 'Attached reference',
                          })
                        }
                        title={`Preview ${att.name}`}
                        className="inline-flex items-center gap-1.5 min-w-0 cursor-pointer hover:underline"
                      >
                        {att.previewUrl ? (
                          <img
                            src={att.previewUrl}
                            alt={att.name}
                            className="w-4 h-4 rounded-[3px] object-cover border border-black/15 shrink-0"
                          />
                        ) : (
                          <ImageIcon className="w-3.5 h-3.5 shrink-0 opacity-80" />
                        )}
                        <span className="max-w-[140px] truncate">{att.name}</span>
                      </button>
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          onRemoveAttachment(idx);
                        }}
                        aria-label={`Remove ${att.name}`}
                        className={`p-0.5 rounded cursor-pointer ${
                          darkMode
                            ? 'text-slate-300 hover:bg-slate-700 hover:text-white'
                            : 'text-[#6b7280] hover:bg-slate-100 hover:text-[#111827]'
                        }`}
                      >
                        <X className="w-2.5 h-2.5" />
                      </button>
                    </span>
                  ))}
                </div>
              )}

              <div
                className={`mt-2 pt-1.5 border-t flex items-center justify-between text-[11px] ${
                  darkMode
                    ? 'border-slate-700 text-slate-300'
                    : 'border-[#e5e7eb]/70 text-[#6b7280]'
                }`}
              >
                <span className="inline-flex items-center gap-1">
                  <Paperclip className="w-3 h-3" />
                  <span>Drop files here</span>
                  <span aria-hidden="true">·</span>
                  <span>Ctrl+Enter to add</span>
                  {historyCount > 0 && !noteText.trim() && (
                    <>
                      <span aria-hidden="true">·</span>
                      <span
                        title={`Press Up arrow in an empty note to recall a recent direction for ${aiLabel}`}
                        className="inline-flex items-center gap-0.5"
                      >
                        <span aria-hidden="true">↑</span>
                        <span>History</span>
                      </span>
                    </>
                  )}
                </span>
                <span className="inline-flex items-center gap-2">
                  {noteText.trim().length > 0 && (
                    <button
                      type="button"
                      onClick={handleClearNote}
                      title={`Clear this draft for ${aiLabel}`}
                      className={`px-1.5 py-0.5 rounded-md border font-medium cursor-pointer transition-colors ${
                        darkMode
                          ? 'border-slate-700 bg-slate-800/80 text-slate-300 hover:text-white hover:border-slate-500'
                          : 'border-[#e5e7eb] bg-white text-[#4b5563] hover:text-[#111827] hover:border-[#9ca3af]'
                      }`}
                    >
                      Clear
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => fileInputRef.current?.click()}
                    className={`font-medium cursor-pointer ${
                      darkMode
                        ? 'text-slate-200 hover:text-white'
                        : 'text-[#4b5563] hover:text-[#111827]'
                    }`}
                  >
                    Browse
                  </button>
                </span>
              </div>
              <input
                ref={fileInputRef}
                type="file"
                accept="image/*,video/*,audio/*,.gif,.glb,.gltf,.pdf,.txt,.md"
                multiple
                className="hidden"
                onChange={(e) => handleFallbackFiles(e.target.files)}
              />
            </div>
          )}
        </div>

        {/* Optional Markup Trigger: Draw / Circle on asset */}
        {onOpenMarkup && (
          <button
            type="button"
            onClick={onOpenMarkup}
            className={`w-full flex items-center justify-center gap-1.5 px-3 py-1.5 rounded-lg border text-[12px] font-medium transition-colors cursor-pointer ${
              darkMode
                ? 'border-slate-700 bg-slate-800/80 hover:bg-slate-800 text-slate-200'
                : 'border-[#e5e7eb] bg-[#f8f9fb] hover:bg-[#f3f4f6] text-[#111827]'
            }`}
          >
            <PenTool className={`w-3.5 h-3.5 ${darkMode ? 'text-slate-300' : 'text-[#4b5563]'}`} />
            <span>{markupLabel}</span>
          </button>
        )}

        {/* Primary CTA + Secondary Revert */}
        <div className="flex items-center gap-2 pt-0.5">
          <button
            type="button"
            onClick={() => {
              if (!usingInlineMode && noteText.trim().length > 0) {
                recordNote(noteText);
                skipAutoRecordRef.current = true;
              }
              onAddToQueue();
            }}
            disabled={!hasContent}
            className={`flex-1 flex items-center justify-center gap-1.5 px-3 py-2 rounded-lg disabled:opacity-45 text-[12px] font-medium shadow-2xs transition-colors cursor-pointer whitespace-nowrap ${
              darkMode
                ? 'bg-white hover:bg-slate-200 text-slate-900'
                : 'bg-[#111827] hover:bg-[#1f2937] text-white'
            }`}
          >
            {justQueuedMsg ? (
              <>
                <Check className="w-3.5 h-3.5 shrink-0" />
                <span>{justQueuedMsg}</span>
              </>
            ) : (
              <>
                <Plus className="w-3.5 h-3.5 shrink-0" />
                <span>Add to Review Queue</span>
              </>
            )}
          </button>

          {canRevert && onRevert && (
            <button
              type="button"
              onClick={onRevert}
              title="Queue a 1-click revert back to the previous saved version"
              className={`flex items-center gap-1.5 px-2.5 py-2 rounded-lg border text-[12px] font-medium transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                darkMode
                  ? 'border-slate-700 bg-slate-800 hover:bg-slate-700 text-slate-100'
                  : 'border-[#e5e7eb] bg-white hover:bg-[#f8f9fb] text-[#374151]'
              }`}
            >
              <RotateCcw
                className={`w-3.5 h-3.5 shrink-0 ${darkMode ? 'text-slate-300' : 'text-[#6b7280]'}`}
              />
              <span>{revertLabel}</span>
            </button>
          )}
        </div>
      </div>
    </aside>
  );
};
