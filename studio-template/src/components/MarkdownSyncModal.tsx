import React, { useState } from 'react';
import { AlertTriangle, CheckCircle2, FileText, FolderSync, RefreshCw, X } from 'lucide-react';

export interface MarkdownConflict {
  id: string;
  title: string;
  fileName: string;
  studioMarkdown: string;
  diskMarkdown: string;
}

interface MarkdownSyncModalProps {
  open: boolean;
  darkMode: boolean;
  syncing: boolean;
  connected: boolean;
  lastSyncAt: string | null;
  lastSummary: string | null;
  conflicts: MarkdownConflict[];
  onClose: () => void;
  onSyncNow: () => void;
  onResolveConflict: (conflict: MarkdownConflict, choice: 'keep-studio' | 'use-markdown') => void;
}

export const MarkdownSyncModal: React.FC<MarkdownSyncModalProps> = ({
  open,
  darkMode,
  syncing,
  connected,
  lastSyncAt,
  lastSummary,
  conflicts,
  onClose,
  onSyncNow,
  onResolveConflict,
}) => {
  const [resolvingId, setResolvingId] = useState<string | null>(null);

  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4"
      role="dialog"
      aria-modal="true"
      aria-label="Markdown files sync"
      onClick={onClose}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className={`w-full max-w-2xl rounded-xl border shadow-2xl overflow-hidden ${
          darkMode
            ? 'bg-slate-900 border-slate-700 text-slate-100'
            : 'bg-white border-slate-200 text-slate-900'
        }`}
      >
        <div
          className={`flex items-center justify-between px-5 py-3.5 border-b ${
            darkMode ? 'border-slate-800' : 'border-slate-100'
          }`}
        >
          <div className="flex items-center gap-2">
            <FolderSync className="w-4 h-4 text-indigo-400" />
            <h2 className="text-[14px] font-semibold">Markdown files sync</h2>
            <span
              className={`text-[11px] px-2 py-0.5 rounded-full font-medium ${
                connected
                  ? darkMode
                    ? 'bg-emerald-500/15 text-emerald-300'
                    : 'bg-emerald-50 text-emerald-700'
                  : darkMode
                  ? 'bg-amber-500/15 text-amber-300'
                  : 'bg-amber-50 text-amber-700'
              }`}
            >
              {connected ? 'Local folder live' : 'Browser preview mode'}
            </span>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close Markdown files sync"
            className={`p-1.5 rounded-lg cursor-pointer ${
              darkMode ? 'hover:bg-slate-800 text-slate-400' : 'hover:bg-slate-100 text-slate-500'
            }`}
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-5 space-y-4 max-h-[75vh] overflow-y-auto">
          <div
            className={`rounded-lg border p-3.5 flex items-center justify-between gap-3 ${
              darkMode ? 'bg-slate-950/60 border-slate-800' : 'bg-slate-50 border-slate-200'
            }`}
          >
            <div className="min-w-0">
              <div className="flex items-center gap-1.5 text-[12px] font-semibold">
                <FileText className="w-3.5 h-3.5 text-indigo-400 shrink-0" />
                <span className="font-mono-code">.gamestudio/game-bible/*.md</span>
              </div>
              <p className={`text-[12px] mt-1 ${darkMode ? 'text-slate-400' : 'text-slate-600'}`}>
                Edit Game Bible pages in Studio or any code editor. Human-only sections stay private and are never written out to AI files.
              </p>
              {lastSyncAt && (
                <p className={`text-[11px] mt-1 ${darkMode ? 'text-slate-400' : 'text-slate-500'}`}>
                  Last sync: {new Date(lastSyncAt).toLocaleTimeString()} {lastSummary ? `· ${lastSummary}` : ''}
                </p>
              )}
            </div>
            <button
              type="button"
              disabled={syncing}
              onClick={onSyncNow}
              className="shrink-0 inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-indigo-600 hover:bg-indigo-500 disabled:opacity-60 text-white text-[12px] font-medium cursor-pointer"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${syncing ? 'animate-spin' : ''}`} />
              <span>{syncing ? 'Syncing…' : 'Sync now'}</span>
            </button>
          </div>

          {conflicts.length === 0 ? (
            <div
              className={`rounded-lg border p-4 flex items-center gap-2.5 text-[12px] ${
                darkMode
                  ? 'bg-emerald-500/10 border-emerald-500/25 text-emerald-200'
                  : 'bg-emerald-50 border-emerald-200 text-emerald-800'
              }`}
            >
              <CheckCircle2 className="w-4 h-4 shrink-0" />
              <span>
                {connected
                  ? 'All visible Game Bible pages are in sync with zero file conflicts.'
                  : 'Start Studio with npm run dev or Studio.cmd to sync real Markdown files directly to disk.'}
              </span>
            </div>
          ) : (
            <div className="space-y-3">
              <div className="flex items-center gap-2 text-[12px] font-semibold text-amber-400">
                <AlertTriangle className="w-4 h-4" />
                <span>{conflicts.length} file conflict{conflicts.length === 1 ? '' : 's'} need your choice</span>
              </div>
              {conflicts.map((conflict) => (
                <div
                  key={conflict.fileName}
                  className={`rounded-lg border p-3.5 space-y-3 ${
                    darkMode ? 'bg-slate-950/70 border-amber-500/35' : 'bg-amber-50/40 border-amber-200'
                  }`}
                >
                  <div className="flex items-center justify-between">
                    <span className="text-[12px] font-semibold font-mono-code">
                      game-bible/{conflict.fileName}
                    </span>
                    <span className="text-[11px] text-rose-400 font-medium">Both versions changed</span>
                  </div>
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                    <div
                      className={`rounded-md border p-2.5 text-[11px] font-mono-code max-h-40 overflow-auto whitespace-pre-wrap ${
                        darkMode ? 'bg-slate-900 border-slate-800 text-slate-200' : 'bg-white border-slate-200 text-slate-800'
                      }`}
                    >
                      <div className="text-[10px] font-sans font-semibold uppercase tracking-wide text-indigo-400 mb-1">
                        Studio version
                      </div>
                      {conflict.studioMarkdown.slice(0, 600)}
                    </div>
                    <div
                      className={`rounded-md border p-2.5 text-[11px] font-mono-code max-h-40 overflow-auto whitespace-pre-wrap ${
                        darkMode ? 'bg-slate-900 border-slate-800 text-slate-200' : 'bg-white border-slate-200 text-slate-800'
                      }`}
                    >
                      <div className="text-[10px] font-sans font-semibold uppercase tracking-wide text-emerald-400 mb-1">
                        Outside Markdown file
                      </div>
                      {conflict.diskMarkdown.slice(0, 600)}
                    </div>
                  </div>
                  <p className={`text-[11px] ${darkMode ? 'text-slate-400' : 'text-slate-500'}`}>
                    Replaced external files are automatically backed up in .gamestudio/markdown-recovery/.
                  </p>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      disabled={resolvingId === conflict.fileName}
                      onClick={() => {
                        setResolvingId(conflict.fileName);
                        onResolveConflict(conflict, 'keep-studio');
                        setResolvingId(null);
                      }}
                      className={`px-3 py-1.5 rounded-lg border text-[12px] font-medium cursor-pointer ${
                        darkMode
                          ? 'bg-slate-800 border-slate-700 hover:bg-slate-700 text-slate-100'
                          : 'bg-slate-100 border-slate-300 hover:bg-slate-200 text-slate-900'
                      }`}
                    >
                      Keep Studio version
                    </button>
                    <button
                      type="button"
                      disabled={resolvingId === conflict.fileName}
                      onClick={() => {
                        setResolvingId(conflict.fileName);
                        onResolveConflict(conflict, 'use-markdown');
                        setResolvingId(null);
                      }}
                      className="px-3 py-1.5 rounded-lg bg-indigo-600 hover:bg-indigo-500 text-white text-[12px] font-medium cursor-pointer"
                    >
                      Use Markdown version
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
