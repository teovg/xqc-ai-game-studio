import React, { useMemo, useState, useEffect } from 'react';
import {
  X,
  History,
  Save,
  RotateCcw,
  Download,
  Upload,
  Check,
  ShieldAlert,
  Trash2,
} from 'lucide-react';
import type { GameId } from '../types/studio';
import type { ProjectRule } from '../utils/projectRules';
import type { DrawerQueueItem } from './ReviewQueueDrawer';

export interface DesignMilestoneSnapshot {
  id: string;
  name: string;
  createdAt: string;
  isAutoBackup?: boolean;
  rules: ProjectRule[];
  queueItems: DrawerQueueItem[];
  notes: string;
}

interface DesignVersionHistoryModalProps {
  open: boolean;
  onClose: () => void;
  activeGame: GameId;
  gameTitle: string;
  currentRules: ProjectRule[];
  currentQueue: DrawerQueueItem[];
  onApplySelectiveRestore: (payload: {
    restoreRules?: ProjectRule[];
    restoreQueue?: DrawerQueueItem[];
    fromName: string;
  }) => void;
  darkMode?: boolean;
}

const STORAGE_PREFIX = 'studio:design-milestones:v1:';

function loadSnapshots(game: GameId): DesignMilestoneSnapshot[] {
  try {
    const raw = window.localStorage.getItem(STORAGE_PREFIX + game);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

function saveSnapshots(game: GameId, list: DesignMilestoneSnapshot[]): void {
  try {
    window.localStorage.setItem(STORAGE_PREFIX + game, JSON.stringify(list.slice(0, 50)));
  } catch {
    // ignore storage quota errors
  }
}

export const DesignVersionHistoryModal: React.FC<DesignVersionHistoryModalProps> = ({
  open,
  onClose,
  activeGame,
  gameTitle,
  currentRules,
  currentQueue,
  onApplySelectiveRestore,
  darkMode = false,
}) => {
  const [snapshots, setSnapshots] = useState<DesignMilestoneSnapshot[]>(() =>
    loadSnapshots(activeGame),
  );
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [milestoneName, setMilestoneName] = useState('');
  const [pickRules, setPickRules] = useState(true);
  const [pickQueue, setPickQueue] = useState(false);
  const [statusMsg, setStatusMsg] = useState<string | null>(null);

  useEffect(() => {
    if (!open) return;
    const loaded = loadSnapshots(activeGame);
    setSnapshots(loaded);
    setSelectedId(loaded[0]?.id ?? null);
    setStatusMsg(null);
  }, [open, activeGame]);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onClose]);

  const selected = useMemo(
    () => snapshots.find((s) => s.id === selectedId) ?? snapshots[0] ?? null,
    [snapshots, selectedId],
  );

  const rulesDiffCount = useMemo(() => {
    if (!selected) return 0;
    const cur = JSON.stringify(currentRules);
    const old = JSON.stringify(selected.rules);
    if (cur === old) return 0;
    return Math.max(1, Math.abs(currentRules.length - selected.rules.length) || 1);
  }, [selected, currentRules]);

  const queueDiffCount = useMemo(() => {
    if (!selected) return 0;
    const cur = JSON.stringify(currentQueue);
    const old = JSON.stringify(selected.queueItems);
    if (cur === old) return 0;
    return Math.max(1, Math.abs(currentQueue.length - selected.queueItems.length) || 1);
  }, [selected, currentQueue]);

  if (!open) return null;

  const handleSaveMilestone = () => {
    const label = milestoneName.trim() || `Milestone ${new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}`;
    const snap: DesignMilestoneSnapshot = {
      id: `ms-${Date.now()}`,
      name: label,
      createdAt: new Date().toISOString(),
      rules: structuredClone(currentRules),
      queueItems: structuredClone(currentQueue),
      notes: `${currentRules.length} locked rules · ${currentQueue.length} queued items`,
    };
    const next = [snap, ...snapshots];
    setSnapshots(next);
    saveSnapshots(activeGame, next);
    setSelectedId(snap.id);
    setMilestoneName('');
    setStatusMsg(`Saved "${label}".`);
  };

  const handleSelectiveRestore = () => {
    if (!selected || (!pickRules && !pickQueue)) return;
    // Automatically preserve current state as "Before restore"
    const autoSnap: DesignMilestoneSnapshot = {
      id: `ms-auto-${Date.now()}`,
      name: `Before restore (${selected.name})`,
      createdAt: new Date().toISOString(),
      isAutoBackup: true,
      rules: structuredClone(currentRules),
      queueItems: structuredClone(currentQueue),
      notes: 'Automatic safety backup created before restoring',
    };
    const next = [autoSnap, ...snapshots];
    setSnapshots(next);
    saveSnapshots(activeGame, next);

    onApplySelectiveRestore({
      restoreRules: pickRules ? structuredClone(selected.rules) : undefined,
      restoreQueue: pickQueue ? structuredClone(selected.queueItems) : undefined,
      fromName: selected.name,
    });
    setStatusMsg(`Restored selected items from "${selected.name}" (auto-saved safety backup).`);
  };

  const handleDelete = (id: string) => {
    const next = snapshots.filter((s) => s.id !== id);
    setSnapshots(next);
    saveSnapshots(activeGame, next);
    if (selectedId === id) setSelectedId(next[0]?.id ?? null);
  };

  const handleExportPortableBackup = () => {
    const payload = {
      format: 'open-studio-backup-1',
      exportedAt: new Date().toISOString(),
      gameId: activeGame,
      gameTitle,
      note: 'Portable design backup (excludes API keys, local paths, and credentials). Review before sharing.',
      current: { rules: currentRules, queueItems: currentQueue },
      milestones: snapshots,
    };
    const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${activeGame}-design-backup.studio.json`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    window.setTimeout(() => URL.revokeObjectURL(url), 1000);
    setStatusMsg('Exported reviewed portable backup (.studio.json).');
  };

  const handleImportPortableBackup = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const parsed = JSON.parse(await file.text());
      if (parsed.format !== 'open-studio-backup-1') {
        setStatusMsg('Invalid backup format. Choose a .studio.json file from Studio.');
        return;
      }
      const imported: DesignMilestoneSnapshot[] = Array.isArray(parsed.milestones)
        ? parsed.milestones
        : [];
      if (parsed.current) {
        imported.unshift({
          id: `ms-imp-${Date.now()}`,
          name: `Imported (${parsed.gameTitle || file.name})`,
          createdAt: parsed.exportedAt || new Date().toISOString(),
          rules: Array.isArray(parsed.current.rules) ? parsed.current.rules : [],
          queueItems: Array.isArray(parsed.current.queueItems) ? parsed.current.queueItems : [],
          notes: 'Imported as selectable milestone (leaves current design untouched until restored)',
        });
      }
      const merged = [...imported, ...snapshots];
      setSnapshots(merged);
      saveSnapshots(activeGame, merged);
      setSelectedId(merged[0]?.id ?? null);
      setStatusMsg(`Imported ${imported.length} milestone(s) safely — review and cherry-pick restore below.`);
    } catch {
      setStatusMsg('Could not read backup JSON.');
    } finally {
      e.target.value = '';
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-black/45 backdrop-blur-[2px] flex items-center justify-center p-4"
      onClick={onClose}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label="Design Version History and Portable Backup"
        className={`w-full max-w-[820px] max-h-[84vh] rounded-2xl border shadow-2xl flex flex-col overflow-hidden ${
          darkMode
            ? 'bg-[#1b1b1b] border-[#2e2e32] text-slate-100'
            : 'bg-white border-[#e5e7eb] text-[#111827]'
        }`}
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div
          className={`px-5 py-3.5 border-b flex items-center justify-between gap-3 ${
            darkMode ? 'border-[#2a2a2e]' : 'border-[#e5e7eb]'
          }`}
        >
          <div className="flex items-center gap-2">
            <History className="w-4 h-4 text-sky-500" />
            <div>
              <h2 className="text-[14px] font-semibold leading-tight">
                Design Version History &amp; Selective Restore
              </h2>
              <p className={`text-[11.5px] ${darkMode ? 'text-slate-400' : 'text-slate-500'}`}>
                {gameTitle} · Save milestones, compare changes, or cherry-pick what to restore
              </p>
            </div>
          </div>
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={handleExportPortableBackup}
              className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border text-[11.5px] font-medium cursor-pointer ${
                darkMode
                  ? 'bg-[#242428] border-[#34343a] text-slate-200 hover:bg-[#2c2c32]'
                  : 'bg-[#f8f9fb] border-[#e5e7eb] text-[#374151] hover:bg-white'
              }`}
            >
              <Download className="w-3.5 h-3.5" />
              <span>Export backup</span>
            </button>
            <label
              className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border text-[11.5px] font-medium cursor-pointer ${
                darkMode
                  ? 'bg-[#242428] border-[#34343a] text-slate-200 hover:bg-[#2c2c32]'
                  : 'bg-[#f8f9fb] border-[#e5e7eb] text-[#374151] hover:bg-white'
              }`}
            >
              <Upload className="w-3.5 h-3.5" />
              <span>Import</span>
              <input type="file" accept=".json" className="hidden" onChange={handleImportPortableBackup} />
            </label>
            <button
              type="button"
              onClick={onClose}
              aria-label="Close version history"
              className={`p-1.5 rounded-lg cursor-pointer ${
                darkMode ? 'hover:bg-[#2c2c32] text-slate-400' : 'hover:bg-slate-100 text-slate-500'
              }`}
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Save new milestone bar */}
        <div
          className={`px-5 py-3 border-b flex items-center gap-2 ${
            darkMode ? 'border-[#2a2a2e] bg-[#161616]' : 'border-[#e5e7eb] bg-[#f8f9fb]'
          }`}
        >
          <input
            type="text"
            value={milestoneName}
            onChange={(e) => setMilestoneName(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter') handleSaveMilestone();
            }}
            placeholder='Name this milestone (e.g., "Before boss HP rebalance")...'
            className={`flex-1 px-3 py-1.5 rounded-lg border text-[12.5px] outline-none ${
              darkMode
                ? 'bg-[#1f1f22] border-[#34343a] text-slate-100 placeholder:text-slate-500 focus:border-sky-500'
                : 'bg-white border-[#d1d5db] text-[#111827] placeholder:text-slate-400 focus:border-sky-500'
            }`}
          />
          <button
            type="button"
            onClick={handleSaveMilestone}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-sky-600 hover:bg-sky-500 text-white text-[12px] font-medium cursor-pointer"
          >
            <Save className="w-3.5 h-3.5" />
            <span>Save version</span>
          </button>
        </div>

        {statusMsg && (
          <div
            className={`px-5 py-2 text-[12px] flex items-center gap-2 border-b ${
              darkMode
                ? 'bg-emerald-500/10 border-emerald-500/20 text-emerald-300'
                : 'bg-emerald-50 border-emerald-200 text-emerald-800'
            }`}
          >
            <Check className="w-3.5 h-3.5 shrink-0" />
            <span>{statusMsg}</span>
          </div>
        )}

        {/* Body split: Saved list | Selective diff & restore */}
        <div className="flex-1 min-h-[280px] grid grid-cols-1 md:grid-cols-[260px_1fr] overflow-hidden">
          <div
            className={`border-r overflow-y-auto p-3 space-y-1.5 ${
              darkMode ? 'border-[#2a2a2e]' : 'border-[#e5e7eb]'
            }`}
          >
            {snapshots.length === 0 ? (
              <p className={`text-[12px] p-3 ${darkMode ? 'text-slate-400' : 'text-slate-500'}`}>
                No milestones saved yet. Save a version above before testing big design or balance changes.
              </p>
            ) : (
              snapshots.map((snap) => {
                const active = selected?.id === snap.id;
                return (
                  <div
                    key={snap.id}
                    onClick={() => setSelectedId(snap.id)}
                    className={`p-2.5 rounded-xl border cursor-pointer transition-colors ${
                      active
                        ? darkMode
                          ? 'bg-sky-500/15 border-sky-500/40'
                          : 'bg-sky-50 border-sky-300'
                        : darkMode
                          ? 'bg-[#202024] border-[#2c2c32] hover:border-[#3e3e46]'
                          : 'bg-white border-[#e5e7eb] hover:bg-[#f8f9fb]'
                    }`}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <div className="text-[12.5px] font-semibold truncate">{snap.name}</div>
                        <div className={`text-[11px] mt-0.5 ${darkMode ? 'text-slate-400' : 'text-slate-500'}`}>
                          {new Date(snap.createdAt).toLocaleString([], {
                            month: 'short',
                            day: 'numeric',
                            hour: '2-digit',
                            minute: '2-digit',
                          })}
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          handleDelete(snap.id);
                        }}
                        aria-label={`Delete ${snap.name}`}
                        className={`p-1 rounded hover:text-rose-500 cursor-pointer ${
                          darkMode ? 'text-slate-500' : 'text-slate-400'
                        }`}
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                );
              })
            )}
          </div>

          <div className="p-4 overflow-y-auto flex flex-col justify-between gap-4">
            {!selected ? (
              <div className={`text-[12.5px] ${darkMode ? 'text-slate-400' : 'text-slate-500'}`}>
                Select a saved milestone on the left to inspect differences and cherry-pick what to restore.
              </div>
            ) : (
              <>
                <div className="space-y-3">
                  <div className="flex items-center justify-between">
                    <h3 className="text-[13px] font-semibold">
                      Compare: Current design ↔ {selected.name}
                    </h3>
                    <span className={`text-[11px] ${darkMode ? 'text-slate-400' : 'text-slate-500'}`}>
                      Auto-saves a safety backup before restoring
                    </span>
                  </div>

                  {/* Cherry-pick rows */}
                  <label
                    className={`flex items-start gap-3 p-3 rounded-xl border cursor-pointer ${
                      darkMode ? 'bg-[#202024] border-[#2e2e36]' : 'bg-[#f8f9fb] border-[#e5e7eb]'
                    }`}
                  >
                    <input
                      type="checkbox"
                      checked={pickRules}
                      onChange={(e) => setPickRules(e.target.checked)}
                      className="mt-0.5 accent-sky-500"
                    />
                    <div className="flex-1 min-w-0">
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-[12.5px] font-semibold">Confirmed Project Rules</span>
                        <span
                          className={`text-[11px] px-2 py-0.5 rounded-full ${
                            rulesDiffCount > 0
                              ? 'bg-amber-500/20 text-amber-400 font-medium'
                              : darkMode
                                ? 'bg-slate-800 text-slate-400'
                                : 'bg-slate-200 text-slate-600'
                          }`}
                        >
                          {rulesDiffCount > 0
                            ? `${currentRules.length} now → ${selected.rules.length} saved`
                            : 'Identical'}
                        </span>
                      </div>
                      <p className={`text-[11.5px] mt-1 ${darkMode ? 'text-slate-400' : 'text-slate-500'}`}>
                        Restores locked art, style, and design rules without touching your newer queue notes.
                      </p>
                    </div>
                  </label>

                  <label
                    className={`flex items-start gap-3 p-3 rounded-xl border cursor-pointer ${
                      darkMode ? 'bg-[#202024] border-[#2e2e36]' : 'bg-[#f8f9fb] border-[#e5e7eb]'
                    }`}
                  >
                    <input
                      type="checkbox"
                      checked={pickQueue}
                      onChange={(e) => setPickQueue(e.target.checked)}
                      className="mt-0.5 accent-sky-500"
                    />
                    <div className="flex-1 min-w-0">
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-[12.5px] font-semibold">Review Queue Snapshot</span>
                        <span
                          className={`text-[11px] px-2 py-0.5 rounded-full ${
                            queueDiffCount > 0
                              ? 'bg-amber-500/20 text-amber-400 font-medium'
                              : darkMode
                                ? 'bg-slate-800 text-slate-400'
                                : 'bg-slate-200 text-slate-600'
                          }`}
                        >
                          {queueDiffCount > 0
                            ? `${currentQueue.length} now → ${selected.queueItems.length} saved`
                            : 'Identical'}
                        </span>
                      </div>
                      <p className={`text-[11.5px] mt-1 ${darkMode ? 'text-slate-400' : 'text-slate-500'}`}>
                        Restores pending AI feedback items from this milestone.
                      </p>
                    </div>
                  </label>

                  <div
                    className={`flex items-start gap-2 p-2.5 rounded-xl border text-[11.5px] ${
                      darkMode
                        ? 'bg-amber-500/10 border-amber-500/20 text-amber-200'
                        : 'bg-amber-50 border-amber-200 text-amber-900'
                    }`}
                  >
                    <ShieldAlert className="w-4 h-4 shrink-0 mt-0.5" />
                    <span>
                      Portable backups exclude API keys, credentials, and local paths. Keep exported files private if your notes contain Human-only ideas.
                    </span>
                  </div>
                </div>

                <div className="flex items-center justify-end gap-2 pt-2 border-t border-inherit">
                  <button
                    type="button"
                    disabled={!pickRules && !pickQueue}
                    onClick={handleSelectiveRestore}
                    className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-[12px] font-semibold transition-colors ${
                      !pickRules && !pickQueue
                        ? 'opacity-45 cursor-not-allowed bg-slate-600 text-slate-200'
                        : 'bg-emerald-600 hover:bg-emerald-500 text-white cursor-pointer'
                    }`}
                  >
                    <RotateCcw className="w-3.5 h-3.5" />
                    <span>Restore selected</span>
                  </button>
                </div>
              </>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
