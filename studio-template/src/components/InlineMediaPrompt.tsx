import React, { useState, useRef, useCallback, useEffect } from 'react';
import { X, Image as ImageIcon, Paperclip, Crosshair, Layers } from 'lucide-react';
import type { InlinePromptSegment } from '../types/studio';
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

interface InlineMediaPromptProps {
  segments: InlinePromptSegment[];
  onChangeSegments: (next: InlinePromptSegment[]) => void;
  onRemoveSegment?: (removed: InlinePromptSegment) => void;
  onChipClick?: (segment: InlinePromptSegment) => void;
  placeholder?: string;
  darkMode?: boolean;
  onDropFiles?: (files: FileList) => void;
  minHeightClass?: string;
  maxHeightClass?: string;
  onSubmit?: () => void;
  mentionOptions?: { id: string; label: string; kind?: string }[];
  assistantName?: string;
}

/**
 * T3 Code-style inline media token editor:
 * - Natural inline text flow (`display: block` + `inline` editable text spans + `inline-flex align-middle` media chips)
 *   so punctuation & commas stay attached cleanly without orphan line-breaks.
 * - Drop-at-Caret & Paste-at-Caret: dragging/dropping a file ANYWHERE inside the chat box (or pasting / browsing)
 *   splits the active text segment right at the cursor and inserts the media chip immediately after the caret.
 * - Auto-scrolls smoothly as typing grows onto new lines.
 */
export const InlineMediaPrompt: React.FC<InlineMediaPromptProps> = ({
  segments,
  onChangeSegments,
  onRemoveSegment,
  onChipClick,
  placeholder = 'Describe what to change in plain English — drop images, videos, GIFs, or files right where you mention them...',
  darkMode = false,
  onDropFiles,
  minHeightClass = 'min-h-[120px]',
  maxHeightClass = 'max-h-[210px]',
  onSubmit,
  assistantName,
}) => {
  const aiLabel = assistantName?.trim() || 'AI';
  const [dragOver, setDragOver] = useState(false);
  const [tailText, setTailText] = useState('');
  const [liveHasText, setLiveHasText] = useState(false);
  const scrollRef = useRef<HTMLDivElement | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const lastCaretRef = useRef<{ segIdx: number; offset: number } | null>(null);
  const historyRef = useRef<string[]>([]);
  const [historyCount, setHistoryCount] = useState<number>(() => {
    const stored = loadPromptHistory();
    historyRef.current = stored;
    return stored.length;
  });
  const historyCursorRef = useRef(-1);
  const skipAutoRecordRef = useRef(false);
  const prevSnapshotRef = useRef<{ hasContent: boolean; text: string }>({
    hasContent: false,
    text: '',
  });

  const ensureCaretVisible = useCallback(() => {
    const container = scrollRef.current;
    if (!container) return;
    const sel = window.getSelection();
    if (sel && sel.rangeCount > 0) {
      const range = sel.getRangeAt(0);
      const caretRect = range.getBoundingClientRect();
      const boxRect = container.getBoundingClientRect();
      if (caretRect.height > 0 && caretRect.bottom > boxRect.bottom - 10) {
        container.scrollTop += caretRect.bottom - (boxRect.bottom - 14);
        return;
      }
      if (caretRect.height > 0 && caretRect.top < boxRect.top + 8) {
        container.scrollTop -= boxRect.top + 12 - caretRect.top;
        return;
      }
    }
    if (container.scrollHeight > container.clientHeight) {
      const distFromBottom = container.scrollHeight - container.scrollTop - container.clientHeight;
      if (distFromBottom < 48) {
        container.scrollTop = container.scrollHeight;
      }
    }
  }, []);

  const captureCaretForSegment = useCallback((segIdx: number, el: HTMLElement | null) => {
    if (!el) return;
    const sel = window.getSelection();
    if (!sel || sel.rangeCount === 0) return;
    const range = sel.getRangeAt(0);
    if (!el.contains(range.startContainer)) return;
    try {
      const pre = range.cloneRange();
      pre.selectNodeContents(el);
      pre.setEnd(range.startContainer, range.startOffset);
      const offset = pre.toString().length;
      lastCaretRef.current = { segIdx, offset };
    } catch {
      // ignore selection edge cases
    }
  }, []);

  const segmentsText = segments
    .filter((s) => s.type === 'text')
    .map((s) => (s.text ?? '').trim())
    .filter(Boolean)
    .join(' ')
    .replace(/\s+/g, ' ')
    .trim();
  const draftText = segments.length > 0 ? segmentsText : tailText.replace(/\s+/g, ' ').trim();
  const mediaCount = segments.filter((s) => s.type === 'media').length;
  const hasContent = mediaCount > 0 || draftText.length > 0;

  const recordDraft = useCallback((text: string) => {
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
      const currentCursor = historyCursorRef.current;
      const nextCursor = step === -1 ? currentCursor + 1 : currentCursor - 1;

      skipAutoRecordRef.current = true;

      if (nextCursor < 0) {
        historyCursorRef.current = -1;
        lastCaretRef.current = null;
        setTailText('');
        onChangeSegments([]);
        return true;
      }

      const clamped = Math.min(history.length - 1, nextCursor);
      historyCursorRef.current = clamped;
      const draft = history[clamped];
      setTailText(draft);
      onChangeSegments([{ type: 'text', text: draft }]);
      lastCaretRef.current = { segIdx: 0, offset: draft.length };
      requestAnimationFrame(() => {
        const el = scrollRef.current?.querySelector<HTMLElement>('[data-seg-idx="0"]');
        if (el) {
          el.focus();
          const range = document.createRange();
          range.selectNodeContents(el);
          range.collapse(false);
          const sel = window.getSelection();
          sel?.removeAllRanges();
          sel?.addRange(range);
        }
        ensureCaretVisible();
      });
      return true;
    },
    [ensureCaretVisible, onChangeSegments]
  );

  useEffect(() => {
    const hasMedia = segments.some((s) => s.type === 'media');
    const segText = segments
      .filter((s) => s.type === 'text')
      .map((s) => (s.text ?? '').trim())
      .filter(Boolean)
      .join(' ')
      .replace(/\s+/g, ' ')
      .trim();
    // A parent can clear segments to [] while the local textarea still holds its last value.
    const staleTextarea = segments.length === 0 && tailText.length > 0;
    if (staleTextarea) setTailText('');
    const currentHasContent = staleTextarea
      ? false
      : hasMedia || (segments.length > 0 ? segText.length > 0 : tailText.trim().length > 0);
    const currentText = staleTextarea
      ? ''
      : segments.length > 0
        ? segText
        : tailText.replace(/\s+/g, ' ').trim();
    const prev = prevSnapshotRef.current;
    if (prev.hasContent && !currentHasContent && prev.text && !skipAutoRecordRef.current) {
      recordDraft(prev.text);
    }
    if (!currentHasContent) historyCursorRef.current = -1;
    skipAutoRecordRef.current = false;
    prevSnapshotRef.current = { hasContent: currentHasContent, text: currentText };
    setLiveHasText(currentHasContent);
  }, [segments, tailText, recordDraft]);

  const handleClear = useCallback(() => {
    const removedMedia = segments.filter((s) => s.type === 'media');
    skipAutoRecordRef.current = true;
    historyCursorRef.current = -1;
    lastCaretRef.current = null;
    setLiveHasText(false);
    setTailText('');
    onChangeSegments([]);
    removedMedia.forEach((seg) => onRemoveSegment?.(seg));
  }, [segments, onChangeSegments, onRemoveSegment]);

  const readLiveDraft = (): string => {
    if (segments.length === 0) return tailText.replace(/\s+/g, ' ').trim();
    return segments
      .map((seg, idx) => {
        if (seg.type !== 'text') return '';
        const domEl = scrollRef.current?.querySelector<HTMLElement>(`[data-seg-idx="${idx}"]`);
        return domEl ? domEl.textContent ?? '' : seg.text ?? '';
      })
      .filter((part) => part.trim().length > 0)
      .join(' ')
      .replace(/\s+/g, ' ')
      .trim();
  };

  const readLiveHasContent = (): boolean => {
    if (segments.some((s) => s.type === 'media')) return true;
    return readLiveDraft().length > 0;
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLDivElement>) => {
    if ((e.ctrlKey || e.metaKey) && e.key === 'Enter') {
      e.preventDefault();
      if (onSubmit) {
        const liveDraft = readLiveDraft();
        if (liveDraft.length > 0) {
          recordDraft(liveDraft);
          skipAutoRecordRef.current = true;
        }
        onSubmit();
      }
      return;
    }
    if (e.shiftKey || e.ctrlKey || e.metaKey || e.altKey) return;
    if (e.key === 'ArrowUp') {
      if (!readLiveHasContent() || historyCursorRef.current >= 0) {
        if (recallHistory(-1)) e.preventDefault();
      }
    } else if (e.key === 'ArrowDown' && historyCursorRef.current >= 0) {
      if (recallHistory(1)) e.preventDefault();
    }
  };

  const handleRemoveMedia = (idx: number) => {
    const removed = segments[idx];
    historyCursorRef.current = -1;
    skipAutoRecordRef.current = true;
    onChangeSegments(segments.filter((_, i) => i !== idx));
    if (removed) onRemoveSegment?.(removed);
  };

  const handleTextEdit = (idx: number, value: string) => {
    historyCursorRef.current = -1;
    skipAutoRecordRef.current = true;
    const next = segments.map((seg, i) => (i === idx ? { ...seg, text: value } : seg));
    onChangeSegments(next);
  };

  const spliceMediaAtCaret = useCallback(
    (added: InlinePromptSegment[]) => {
      if (added.length === 0) return;
      historyCursorRef.current = -1;
      skipAutoRecordRef.current = true;

      // Read any live unsaved DOM text inside contentEditable spans before splicing
      const currentSegments = segments.map((seg, idx) => {
        if (seg.type !== 'text') return seg;
        const domEl = scrollRef.current?.querySelector<HTMLElement>(`[data-seg-idx="${idx}"]`);
        return domEl ? { ...seg, text: domEl.textContent ?? seg.text ?? '' } : seg;
      });

      const caret = lastCaretRef.current;
      if (
        caret &&
        caret.segIdx >= 0 &&
        caret.segIdx < currentSegments.length &&
        currentSegments[caret.segIdx].type === 'text'
      ) {
        const text = currentSegments[caret.segIdx].text ?? '';
        const clampedOffset = Math.max(0, Math.min(text.length, caret.offset));
        const beforeText = text.slice(0, clampedOffset);
        const afterText = text.slice(clampedOffset);

        const replacement: InlinePromptSegment[] = [];
        if (beforeText.length > 0) replacement.push({ type: 'text', text: beforeText });
        replacement.push(...added);
        replacement.push({ type: 'text', text: afterText.length > 0 ? afterText : ' ' });

        const next = [
          ...currentSegments.slice(0, caret.segIdx),
          ...replacement,
          ...currentSegments.slice(caret.segIdx + 1),
        ];
        onChangeSegments(next);
        lastCaretRef.current = {
          segIdx: caret.segIdx + (beforeText.length > 0 ? 1 : 0) + added.length,
          offset: 0,
        };
      } else if (currentSegments.length === 0) {
        onChangeSegments([...added, { type: 'text', text: ' ' }]);
      } else {
        onChangeSegments([...currentSegments, ...added, { type: 'text', text: ' ' }]);
      }

      requestAnimationFrame(() => {
        if (scrollRef.current) {
          scrollRef.current.scrollTop = scrollRef.current.scrollHeight;
        }
      });
    },
    [segments, onChangeSegments]
  );

  const readAndInsertFiles = useCallback(
    (fileList: FileList | File[]) => {
      const files = Array.from(fileList);
      if (files.length === 0) return;

      // If caller passed a custom onDropFiles handler AND there is no tracked mid-text caret,
      // still prefer caret-aware insertion right inside InlineMediaPrompt so Drop-at-Caret works everywhere!
      const readPromises = files.map(
        (file) =>
          new Promise<InlinePromptSegment>((resolve) => {
            const mediaSize = `${Math.max(1, Math.round(file.size / 1024))} KB`;
            if (file.type.startsWith('image/')) {
              const reader = new FileReader();
              reader.onload = () => {
                resolve({
                  type: 'media',
                  mediaName: file.name,
                  mediaSize,
                  mediaUrl: typeof reader.result === 'string' ? reader.result : undefined,
                });
              };
              reader.onerror = () => {
                resolve({ type: 'media', mediaName: file.name, mediaSize });
              };
              reader.readAsDataURL(file);
            } else {
              resolve({ type: 'media', mediaName: file.name, mediaSize });
            }
          })
      );

      Promise.all(readPromises).then((added) => {
        spliceMediaAtCaret(added);
      });
    },
    [spliceMediaAtCaret]
  );

  const handleDrop = (e: React.DragEvent) => {
    e.preventDefault();
    e.stopPropagation();
    setDragOver(false);
    if (e.dataTransfer.files && e.dataTransfer.files.length > 0) {
      // Only invoke external onDropFiles when no segments exist AND caller needs custom side-effects;
      // otherwise perform native T3-Code Drop-at-Caret directly.
      if (onDropFiles && !lastCaretRef.current && segments.length === 0) {
        onDropFiles(e.dataTransfer.files);
      } else {
        readAndInsertFiles(e.dataTransfer.files);
      }
    }
  };

  const handlePaste = (e: React.ClipboardEvent) => {
    const cd = e.clipboardData;
    if (!cd) return;
    let files: File[] = Array.from(cd.files ?? []);
    if (files.length === 0) {
      files = Array.from(cd.items ?? [])
        .filter((it) => it.kind === 'file')
        .map((it) => it.getAsFile())
        .filter((f): f is File => f !== null);
    }
    if (files.length > 0) {
      e.preventDefault();
      readAndInsertFiles(files);
    }
  };

  const handleContainerClick = (e: React.MouseEvent<HTMLDivElement>) => {
    if (e.target !== scrollRef.current) return;
    const editables = scrollRef.current?.querySelectorAll<HTMLElement>('[contenteditable="true"]');
    const last = editables && editables.length > 0 ? editables[editables.length - 1] : null;
    if (last) {
      last.focus();
      const range = document.createRange();
      range.selectNodeContents(last);
      range.collapse(false);
      const sel = window.getSelection();
      sel?.removeAllRanges();
      sel?.addRange(range);
      const segIdx = Number(last.getAttribute('data-seg-idx'));
      if (!Number.isNaN(segIdx)) {
        lastCaretRef.current = { segIdx, offset: (last.textContent || '').length };
      }
      ensureCaretVisible();
    }
  };

  const wellCls = darkMode
    ? 'bg-slate-950/70 border-slate-700 text-slate-100 focus-within:border-indigo-400'
    : 'bg-[#f8f9fb] border-slate-200 text-slate-800 focus-within:bg-white focus-within:border-slate-400';
  const showClear = hasContent || liveHasText;

  return (
    <div
      onDragOver={(e) => {
        e.preventDefault();
        setDragOver(true);
      }}
      onDragLeave={() => setDragOver(false)}
      onDrop={handleDrop}
      onPaste={handlePaste}
      onKeyDown={handleKeyDown}
      className={`rounded-lg border px-3 py-2.5 text-[13px] transition-colors flex flex-col relative ${wellCls} ${
        dragOver ? 'ring-2 ring-indigo-500/40 border-indigo-500' : ''
      }`}
    >
      {dragOver && (
        <div
          className={`pointer-events-none absolute inset-1.5 z-10 rounded-md border border-dashed flex items-center justify-center text-[11.5px] font-semibold backdrop-blur-[1px] ${
            darkMode
              ? 'bg-indigo-950/75 border-indigo-400 text-indigo-200'
              : 'bg-indigo-50/85 border-indigo-400 text-indigo-800'
          }`}
        >
          Drop to insert at cursor
        </div>
      )}

      <div
        ref={scrollRef}
        onClick={handleContainerClick}
        className={`block leading-[1.75] ${minHeightClass} ${maxHeightClass} overflow-y-auto scroll-smooth pr-1 break-words cursor-text`}
      >
        {segments.length === 0 ? (
          <textarea
            rows={4}
            value={tailText}
            onChange={(e) => {
              historyCursorRef.current = -1;
              skipAutoRecordRef.current = true;
              setTailText(e.target.value);
              onChangeSegments([{ type: 'text', text: e.target.value }]);
              lastCaretRef.current = { segIdx: 0, offset: e.target.selectionStart ?? e.target.value.length };
              requestAnimationFrame(ensureCaretVisible);
            }}
            onSelect={(e) => {
              lastCaretRef.current = { segIdx: 0, offset: e.currentTarget.selectionStart ?? 0 };
            }}
            placeholder={placeholder}
            className="w-full min-h-[104px] bg-transparent outline-none text-[13px] leading-[1.65] resize-none placeholder:text-slate-400"
          />
        ) : (
          segments.map((seg, idx) => {
            if (seg.type === 'media') {
              const isPart = Boolean(seg.partId);
              const isUiElement = Boolean(seg.elementId);
              const chipLabel =
                seg.elementLabel || seg.partLabel || seg.mediaName || 'Attached reference';
              return (
                <span
                  key={`m-${idx}-${seg.elementId || seg.partId || seg.mediaName}`}
                  contentEditable={false}
                  onClick={(e) => {
                    e.stopPropagation();
                    if (isUiElement) {
                      onChipClick?.(seg);
                      return;
                    }
                    if (onChipClick && !seg.mediaUrl) {
                      onChipClick(seg);
                      return;
                    }
                    openMediaLightbox({
                      src: seg.mediaUrl,
                      title: isPart ? `${chipLabel} — 6-View Close-Up` : chipLabel,
                      subtitle: seg.mediaSize
                        ? `${seg.mediaSize} · Click outside or press Esc to close`
                        : 'Click outside or press Esc to close',
                    });
                  }}
                  title={
                    isUiElement
                      ? `${seg.elementPath || chipLabel} — click to highlight on HUD`
                      : isPart
                        ? `3D Part: ${chipLabel} — click to inspect all 6 close-up views`
                        : `Click to preview ${chipLabel} (${seg.mediaSize || 'ref'}) full size`
                  }
                  className={`inline-flex items-center gap-1.5 mx-1 my-0.5 px-1.5 py-0.5 rounded-md border align-middle select-none text-[11.5px] leading-none font-medium transition-colors ${
                    isUiElement
                      ? darkMode
                        ? 'cursor-pointer bg-amber-950/75 border-amber-500/65 text-amber-200 hover:border-amber-400'
                        : 'cursor-pointer bg-amber-50 border-amber-300 text-amber-950 shadow-2xs hover:border-amber-500'
                      : isPart
                        ? darkMode
                          ? 'cursor-zoom-in bg-orange-950/75 border-orange-500/65 text-orange-200 hover:border-orange-400'
                          : 'cursor-zoom-in bg-orange-50 border-orange-300 text-orange-900 shadow-2xs hover:border-orange-500'
                        : darkMode
                          ? 'cursor-zoom-in bg-slate-800 border-slate-600 text-sky-300 hover:border-sky-400'
                          : 'cursor-zoom-in bg-white border-slate-200/95 text-[#1d4ed8] shadow-2xs hover:border-blue-400'
                  }`}
                >
                  {seg.mediaUrl ? (
                    <img
                      src={seg.mediaUrl}
                      alt={chipLabel}
                      className="w-4 h-4 rounded-[3px] object-cover border border-black/10 shrink-0"
                    />
                  ) : isUiElement ? (
                    <Layers className="w-3.5 h-3.5 shrink-0 opacity-85" />
                  ) : isPart ? (
                    <Crosshair className="w-3.5 h-3.5 shrink-0 opacity-85" />
                  ) : (
                    <ImageIcon className="w-3.5 h-3.5 shrink-0 opacity-75" />
                  )}
                  <span className="max-w-[165px] truncate">{chipLabel}</span>
                  {seg.mediaSize && (
                    <span
                      className={`text-[10px] font-normal tabular-nums ${
                        isUiElement
                          ? darkMode
                            ? 'text-amber-300/80'
                            : 'text-amber-800/80'
                          : isPart
                            ? darkMode
                              ? 'text-orange-300/80'
                              : 'text-orange-700/80'
                            : 'text-slate-400'
                      }`}
                    >
                      {seg.mediaSize}
                    </span>
                  )}
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      handleRemoveMedia(idx);
                    }}
                    aria-label={`Remove ${chipLabel}`}
                    className={`ml-0.5 p-0.5 rounded cursor-pointer ${
                      isUiElement
                        ? darkMode
                          ? 'hover:bg-amber-900/70 text-amber-300 hover:text-white'
                          : 'hover:bg-amber-200/70 text-amber-800 hover:text-amber-950'
                        : isPart
                          ? darkMode
                            ? 'hover:bg-orange-900/70 text-orange-300 hover:text-white'
                            : 'hover:bg-orange-200/70 text-orange-700 hover:text-orange-950'
                          : darkMode
                            ? 'hover:bg-slate-700 text-slate-400 hover:text-white'
                            : 'hover:bg-slate-100 text-slate-400 hover:text-slate-700'
                    }`}
                  >
                    <X className="w-2.5 h-2.5" />
                  </button>
                </span>
              );
            }

            return (
              <span
                key={`t-${idx}`}
                data-seg-idx={idx}
                contentEditable
                suppressContentEditableWarning
                onFocus={(e) => captureCaretForSegment(idx, e.currentTarget)}
                onClick={(e) => captureCaretForSegment(idx, e.currentTarget)}
                onMouseUp={(e) => captureCaretForSegment(idx, e.currentTarget)}
                onInput={(e) => {
                  historyCursorRef.current = -1;
                  skipAutoRecordRef.current = true;
                  setLiveHasText((e.currentTarget.textContent || '').trim().length > 0);
                  captureCaretForSegment(idx, e.currentTarget);
                  ensureCaretVisible();
                }}
                onKeyUp={(e) => {
                  captureCaretForSegment(idx, e.currentTarget);
                  ensureCaretVisible();
                }}
                onBlur={(e) => {
                  captureCaretForSegment(idx, e.currentTarget);
                  handleTextEdit(idx, e.currentTarget.textContent || '');
                }}
                className="inline outline-none whitespace-pre-wrap"
              >
                {seg.text}
              </span>
            );
          })
        )}
      </div>

      <div
        className={`mt-2 pt-1.5 border-t flex items-center justify-between text-[11px] shrink-0 ${
          darkMode
            ? 'border-slate-800 text-slate-300'
            : 'border-slate-200/70 text-slate-500'
        }`}
      >
        <input
          ref={fileInputRef}
          type="file"
          multiple
          accept="image/*,video/*,audio/*,.gif,.glb,.gltf,.pdf,.txt,.md"
          className="hidden"
          onChange={(e) => {
            if (e.target.files && e.target.files.length > 0) {
              readAndInsertFiles(e.target.files);
              e.target.value = '';
            }
          }}
        />
        <button
          type="button"
          onClick={() => fileInputRef.current?.click()}
          className={`inline-flex items-center gap-1 hover:underline cursor-pointer ${
            darkMode ? 'text-slate-300 hover:text-white' : 'text-slate-500 hover:text-slate-800'
          }`}
        >
          <Paperclip className="w-3 h-3" />
          <span>Drop images, videos, GIFs, or files here</span>
        </button>
        <span className="flex items-center gap-2 tabular-nums">
          {historyCount > 0 && !showClear && (
            <span
              title={`Press Up arrow in an empty prompt to recall a recent direction for ${aiLabel}`}
              className={`inline-flex items-center gap-0.5 ${darkMode ? 'text-slate-400' : 'text-slate-400'}`}
            >
              <span aria-hidden="true">↑</span>
              <span>History</span>
            </span>
          )}
          {showClear && (
            <button
              type="button"
              onClick={handleClear}
              title={`Clear this draft for ${aiLabel}`}
              className={`px-1.5 py-0.5 rounded-md border font-medium cursor-pointer transition-colors ${
                darkMode
                  ? 'border-slate-700 bg-slate-800/80 text-slate-300 hover:text-white hover:border-slate-500'
                  : 'border-slate-200 bg-white text-slate-600 hover:text-slate-900 hover:border-slate-400'
              }`}
            >
              Clear
            </button>
          )}
          <span>
            {mediaCount} {mediaCount === 1 ? 'ref' : 'refs'}
          </span>
        </span>
      </div>
    </div>
  );
};
