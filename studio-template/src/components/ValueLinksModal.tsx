import React, { useMemo, useRef, useState } from 'react';
import {
  CheckCircle2,
  Download,
  EyeOff,
  FileSearch,
  FunctionSquare,
  Network,
  Plus,
  Sliders,
  Trash2,
  X,
} from 'lucide-react';
import {
  buildStudioValuesExport,
  checkValueDrift,
  resolveDesignValues,
  type DesignValueRecord,
  type DesignValueType,
  type TargetEngineId,
  type ValueDriftReport,
} from '../utils/valueLinks';

interface ValueLinksModalProps {
  open: boolean;
  darkMode: boolean;
  projectId: string;
  projectName: string;
  records: DesignValueRecord[];
  onChangeRecords: (next: DesignValueRecord[]) => void;
  onClose: () => void;
}

const ENGINE_OPTIONS: { id: TargetEngineId; label: string }[] = [
  { id: 'three', label: 'Three.js / Web' },
  { id: 'godot', label: 'Godot 4' },
  { id: 'unity', label: 'Unity' },
  { id: 'unreal', label: 'Unreal Engine' },
  { id: 'custom', label: 'Custom Engine' },
];

export const ValueLinksModal: React.FC<ValueLinksModalProps> = ({
  open,
  darkMode,
  projectId,
  projectName,
  records,
  onChangeRecords,
  onClose,
}) => {
  const [engine, setEngine] = useState<TargetEngineId>('three');
  const [driftReport, setDriftReport] = useState<ValueDriftReport | null>(null);
  const [pasteMode, setPasteMode] = useState(false);
  const [pasteInput, setPasteInput] = useState('');
  const [adding, setAdding] = useState(false);
  const [newLabel, setNewLabel] = useState('');
  const [newKey, setNewKey] = useState('');
  const [newType, setNewType] = useState<DesignValueType>('ms');
  const [newVal, setNewVal] = useState('200 ms');
  const [impactRecordId, setImpactRecordId] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const getImpactLocations = (rec: DesignValueRecord): string[] => {
    const consumers = records
      .filter((other) => other.id !== rec.id && other.formulaInputs && Object.values(other.formulaInputs).includes(rec.id))
      .map((other) => `Formula: ${other.label} (${other.key})`);
    const ext = engine === 'godot' ? '.gd' : engine === 'unity' ? '.cs' : engine === 'unreal' ? '.h' : '.ts';
    return [
      ...consumers,
      `Engine config: ${rec.owner.replace(/\s+/g, '')}Tuning${ext} (${rec.key})`,
      `Game Bible · ${rec.owner}`,
      `studio-values-1 export (${engine})`,
    ];
  };

  const resolved = useMemo(() => resolveDesignValues(records), [records]);

  if (!open) return null;

  const handleDownloadJson = () => {
    const payload = buildStudioValuesExport(projectId, engine, 'core-tuning', records);
    const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${projectId}-${engine}-values.json`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleCheckFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const text = await file.text();
    setDriftReport(checkValueDrift(records, text, file.name));
    e.target.value = '';
  };

  const handleRunPasteCheck = () => {
    if (!pasteInput.trim()) return;
    setDriftReport(checkValueDrift(records, pasteInput, 'Pasted game values'));
    setPasteMode(false);
  };

  const handleAddRecord = () => {
    const cleanLabel = newLabel.trim();
    const cleanKey = (newKey.trim() || cleanLabel.toLowerCase().replace(/[^a-z0-9]+/g, '_')).replace(/^_+|_+$/g, '');
    if (!cleanLabel || !cleanKey) return;
    const next: DesignValueRecord = {
      id: `val-${Date.now()}`,
      key: cleanKey,
      label: cleanLabel,
      owner: projectName,
      type: newType,
      rawValue: newVal.trim() || (newType === 'colour' ? '#FFC56B' : '100'),
    };
    onChangeRecords([...records, next]);
    setNewLabel('');
    setNewKey('');
    setNewVal('200 ms');
    setAdding(false);
  };

  const updateRecord = (id: string, patch: Partial<DesignValueRecord>) => {
    onChangeRecords(records.map((r) => (r.id === id ? { ...r, ...patch } : r)));
  };

  const removeRecord = (id: string) => {
    onChangeRecords(records.filter((r) => r.id !== id));
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/55 p-4"
      role="dialog"
      aria-modal="true"
      aria-label="Linked values and engine drift check"
      onClick={onClose}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className={`w-full max-w-3xl rounded-xl border shadow-2xl overflow-hidden ${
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
            <Sliders className="w-4 h-4 text-indigo-400" />
            <h2 className="text-[14px] font-semibold">Linked Design Values & Engine Drift Check</h2>
            <span
              className={`text-[11px] px-2 py-0.5 rounded-full font-mono-code ${
                darkMode ? 'bg-slate-800 text-slate-300' : 'bg-slate-100 text-slate-600'
              }`}
            >
              studio-values-1
            </span>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close linked values modal"
            className={`p-1.5 rounded-lg cursor-pointer ${
              darkMode ? 'hover:bg-slate-800 text-slate-400' : 'hover:bg-slate-100 text-slate-500'
            }`}
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-5 space-y-4 max-h-[78vh] overflow-y-auto">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <label className={`text-[12px] font-medium ${darkMode ? 'text-slate-300' : 'text-slate-600'}`}>
                Target engine
              </label>
              <select
                value={engine}
                onChange={(e) => setEngine(e.target.value as TargetEngineId)}
                className={`text-[12px] rounded-lg border px-2.5 py-1.5 ${
                  darkMode
                    ? 'bg-slate-800 border-slate-700 text-slate-100'
                    : 'bg-white border-slate-300 text-slate-900'
                }`}
              >
                {ENGINE_OPTIONS.map((opt) => (
                  <option key={opt.id} value={opt.id}>
                    {opt.label}
                  </option>
                ))}
              </select>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => setAdding((v) => !v)}
                className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border text-[12px] font-medium cursor-pointer ${
                  darkMode
                    ? 'bg-slate-800 border-slate-700 hover:bg-slate-700 text-slate-100'
                    : 'bg-slate-50 border-slate-300 hover:bg-slate-100 text-slate-800'
                }`}
              >
                <Plus className="w-3.5 h-3.5" />
                <span>Add value</span>
              </button>
              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border text-[12px] font-medium cursor-pointer ${
                  darkMode
                    ? 'bg-slate-800 border-slate-700 hover:bg-slate-700 text-slate-100'
                    : 'bg-slate-50 border-slate-300 hover:bg-slate-100 text-slate-800'
                }`}
              >
                <FileSearch className="w-3.5 h-3.5" />
                <span>Check game file</span>
              </button>
              <button
                type="button"
                onClick={() => setPasteMode((v) => !v)}
                className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border text-[12px] font-medium cursor-pointer ${
                  darkMode
                    ? 'bg-slate-800 border-slate-700 hover:bg-slate-700 text-slate-100'
                    : 'bg-slate-50 border-slate-300 hover:bg-slate-100 text-slate-800'
                }`}
              >
                <span>Paste check</span>
              </button>
              <button
                type="button"
                onClick={handleDownloadJson}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-indigo-600 hover:bg-indigo-500 text-white text-[12px] font-medium cursor-pointer"
              >
                <Download className="w-3.5 h-3.5" />
                <span>Download values JSON</span>
              </button>
              <input
                ref={fileInputRef}
                type="file"
                accept=".json,.gd,.ts,.js,.mjs,.cs,.cpp,.h"
                className="hidden"
                onChange={handleCheckFile}
              />
            </div>
          </div>

          {adding && (
            <div
              className={`rounded-lg border p-3 grid grid-cols-1 sm:grid-cols-5 gap-2 items-end ${
                darkMode ? 'bg-slate-950/70 border-slate-800' : 'bg-slate-50 border-slate-200'
              }`}
            >
              <div className="sm:col-span-2">
                <label className="text-[11px] font-medium block mb-1">Label</label>
                <input
                  value={newLabel}
                  onChange={(e) => setNewLabel(e.target.value)}
                  placeholder="Guard window"
                  className={`w-full rounded-md border px-2.5 py-1.5 text-[12px] ${
                    darkMode ? 'bg-slate-900 border-slate-700 text-slate-100' : 'bg-white border-slate-300'
                  }`}
                />
              </div>
              <div>
                <label className="text-[11px] font-medium block mb-1">Game key</label>
                <input
                  value={newKey}
                  onChange={(e) => setNewKey(e.target.value)}
                  placeholder="window_ms"
                  className={`w-full rounded-md border px-2.5 py-1.5 text-[12px] font-mono-code ${
                    darkMode ? 'bg-slate-900 border-slate-700 text-slate-100' : 'bg-white border-slate-300'
                  }`}
                />
              </div>
              <div>
                <label className="text-[11px] font-medium block mb-1">Value</label>
                <input
                  value={newVal}
                  onChange={(e) => setNewVal(e.target.value)}
                  placeholder="200 ms"
                  className={`w-full rounded-md border px-2.5 py-1.5 text-[12px] ${
                    darkMode ? 'bg-slate-900 border-slate-700 text-slate-100' : 'bg-white border-slate-300'
                  }`}
                />
              </div>
              <div className="flex items-center gap-1.5">
                <select
                  value={newType}
                  onChange={(e) => setNewType(e.target.value as DesignValueType)}
                  className={`rounded-md border px-2 py-1.5 text-[12px] ${
                    darkMode ? 'bg-slate-900 border-slate-700 text-slate-100' : 'bg-white border-slate-300'
                  }`}
                >
                  <option value="ms">ms</option>
                  <option value="number">num</option>
                  <option value="colour">hex</option>
                  <option value="text">text</option>
                </select>
                <button
                  type="button"
                  onClick={handleAddRecord}
                  className="px-2.5 py-1.5 rounded-md bg-indigo-600 hover:bg-indigo-500 text-white text-[12px] font-medium cursor-pointer"
                >
                  Add
                </button>
              </div>
            </div>
          )}

          {pasteMode && (
            <div
              className={`rounded-lg border p-3 space-y-2 ${
                darkMode ? 'bg-slate-950/70 border-slate-800' : 'bg-slate-50 border-slate-200'
              }`}
            >
              <label className="text-[12px] font-medium block">
                Paste runtime report JSON (`studio-runtime-1`) or source constants (`const WINDOW_MS = 160;`)
              </label>
              <textarea
                rows={4}
                value={pasteInput}
                onChange={(e) => setPasteInput(e.target.value)}
                placeholder='{"format":"studio-runtime-1","values":{"windup_ms":600,"window_ms":160,"opens_ms":440}}'
                className={`w-full rounded-md border p-2 text-[12px] font-mono-code ${
                  darkMode ? 'bg-slate-900 border-slate-700 text-slate-100' : 'bg-white border-slate-300'
                }`}
              />
              <div className="flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setPasteMode(false)}
                  className="px-2.5 py-1 rounded-md text-[12px] text-slate-400 hover:text-slate-200 cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  onClick={handleRunPasteCheck}
                  className="px-3 py-1 rounded-md bg-indigo-600 hover:bg-indigo-500 text-white text-[12px] font-medium cursor-pointer"
                >
                  Compare now
                </button>
              </div>
            </div>
          )}

          <div
            className={`rounded-lg border overflow-hidden ${
              darkMode ? 'border-slate-800' : 'border-slate-200'
            }`}
          >
            <table className="w-full text-left border-collapse text-[12px]">
              <thead>
                <tr className={darkMode ? 'bg-slate-950/80 text-slate-400' : 'bg-slate-50 text-slate-500'}>
                  <th className="py-2 px-3 font-medium">Game field</th>
                  <th className="py-2 px-3 font-medium">Design value / Formula</th>
                  <th className="py-2 px-3 font-medium text-right">Resolved</th>
                  {driftReport && <th className="py-2 px-3 font-medium text-right">Checked</th>}
                  <th className="py-2 px-2 font-medium text-right w-16"></th>
                </tr>
              </thead>
              <tbody className={darkMode ? 'divide-y divide-slate-800' : 'divide-y divide-slate-100'}>
                {records.map((rec) => {
                  const resVal = resolved[rec.id];
                  const driftRow = driftReport?.rows.find((row) => row.key === rec.key);
                  return (
                    <tr key={rec.id} className={rec.humanOnly ? 'opacity-60' : ''}>
                      <td className="py-2.5 px-3 align-middle">
                        <div className="font-medium flex items-center gap-1.5">
                          <span>{rec.label}</span>
                          {rec.formula && (
                            <span
                              title={`Formula: ${rec.formula}`}
                              className={`inline-flex items-center gap-0.5 text-[10px] px-1.5 py-0.5 rounded font-mono-code ${
                                darkMode ? 'bg-indigo-950 text-indigo-300' : 'bg-indigo-50 text-indigo-700'
                              }`}
                            >
                              <FunctionSquare className="w-2.5 h-2.5" />
                              {rec.formula}
                            </span>
                          )}
                        </div>
                        <div className="text-[11px] font-mono-code text-slate-400">{rec.key}</div>
                      </td>
                      <td className="py-2.5 px-3 align-middle">
                        {rec.formula ? (
                          <input
                            value={rec.formula}
                            onChange={(e) => updateRecord(rec.id, { formula: e.target.value })}
                            aria-label={`Formula for ${rec.label}`}
                            className={`w-full max-w-[190px] rounded-md border px-2 py-1 text-[12px] font-mono-code ${
                              darkMode
                                ? 'bg-slate-950 border-slate-700 text-indigo-300'
                                : 'bg-indigo-50/40 border-indigo-200 text-indigo-900'
                            }`}
                          />
                        ) : (
                          <div className="flex items-center gap-1.5">
                            {rec.type === 'colour' && /^#[0-9a-f]{6}$/i.test(rec.rawValue.trim()) && (
                              <span
                                className="w-4 h-4 rounded border border-white/20 shrink-0"
                                style={{ backgroundColor: rec.rawValue.trim() }}
                              />
                            )}
                            <input
                              value={rec.rawValue}
                              onChange={(e) => updateRecord(rec.id, { rawValue: e.target.value })}
                              aria-label={`Value for ${rec.label}`}
                              className={`w-full max-w-[160px] rounded-md border px-2 py-1 text-[12px] ${
                                darkMode
                                  ? 'bg-slate-950 border-slate-700 text-slate-100'
                                  : 'bg-white border-slate-300 text-slate-900'
                              }`}
                            />
                          </div>
                        )}
                      </td>
                      <td className="py-2.5 px-3 text-right font-mono-code tabular-nums font-medium">
                        {String(resVal)}
                      </td>
                      {driftReport && (
                        <td className="py-2.5 px-3 text-right font-mono-code tabular-nums font-semibold">
                          {driftRow?.status === 'match' && (
                            <span className="text-emerald-400">{String(driftRow.checkedValue)}</span>
                          )}
                          {driftRow?.status === 'drift' && (
                            <span className="text-rose-400">{String(driftRow.checkedValue)}</span>
                          )}
                          {(!driftRow || driftRow.status === 'missing') && (
                            <span className="text-slate-500">—</span>
                          )}
                        </td>
                      )}
                      <td className="py-2.5 px-2 text-right">
                        <div className="inline-flex items-center gap-1">
                          <button
                            type="button"
                            onClick={() =>
                              setImpactRecordId((cur) => (cur === rec.id ? null : rec.id))
                            }
                            title="What breaks if I change this? View live dependency impact"
                            className={`inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded text-[10.5px] font-medium cursor-pointer ${
                              impactRecordId === rec.id
                                ? 'bg-indigo-500 text-white'
                                : darkMode
                                  ? 'text-indigo-300 bg-indigo-950/60 hover:bg-indigo-900/70'
                                  : 'text-indigo-700 bg-indigo-50 hover:bg-indigo-100'
                            }`}
                          >
                            <Network className="w-3 h-3" />
                            <span>{getImpactLocations(rec).length}</span>
                          </button>
                          <button
                            type="button"
                            onClick={() => updateRecord(rec.id, { humanOnly: !rec.humanOnly })}
                            title={rec.humanOnly ? 'Human-only (excluded from exports)' : 'Mark Human-only'}
                            className={`p-1 rounded cursor-pointer ${
                              rec.humanOnly
                                ? 'text-amber-400 bg-amber-500/15'
                                : darkMode
                                ? 'text-slate-500 hover:text-slate-200'
                                : 'text-slate-400 hover:text-slate-700'
                            }`}
                          >
                            <EyeOff className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => removeRecord(rec.id)}
                            title="Delete value"
                            className={`p-1 rounded cursor-pointer ${
                              darkMode
                                ? 'text-slate-500 hover:text-rose-400'
                                : 'text-slate-400 hover:text-rose-600'
                            }`}
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>

          {impactRecordId && (() => {
            const target = records.find((r) => r.id === impactRecordId);
            if (!target) return null;
            const places = getImpactLocations(target);
            return (
              <div
                role="region"
                aria-label="Dependency impact preview"
                className={`rounded-xl border px-3.5 py-2.5 space-y-1.5 text-[12px] ${
                  darkMode
                    ? 'bg-indigo-950/35 border-indigo-500/40 text-indigo-100'
                    : 'bg-indigo-50/80 border-indigo-200 text-indigo-950'
                }`}
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="font-semibold inline-flex items-center gap-1.5">
                    <Network className="w-3.5 h-3.5 text-indigo-400" />
                    <span>
                      Impact of changing “{target.label}” — used in {places.length} places
                    </span>
                  </span>
                  <button
                    type="button"
                    onClick={() => setImpactRecordId(null)}
                    className="text-[11px] opacity-75 hover:opacity-100 cursor-pointer"
                  >
                    Dismiss
                  </button>
                </div>
                <div className="flex flex-wrap gap-1.5">
                  {places.map((p) => (
                    <span
                      key={p}
                      className={`px-2 py-0.5 rounded-md border text-[11px] font-mono-code ${
                        darkMode
                          ? 'bg-slate-900/80 border-indigo-400/30 text-indigo-200'
                          : 'bg-white border-indigo-200 text-indigo-800'
                      }`}
                    >
                      {p}
                    </span>
                  ))}
                </div>
              </div>
            );
          })()}

          {driftReport && (
            <div
              className={`rounded-lg border px-3.5 py-2.5 flex items-center justify-between text-[12px] ${
                driftReport.matches === driftReport.total
                  ? darkMode
                    ? 'bg-emerald-500/10 border-emerald-500/30 text-emerald-200'
                    : 'bg-emerald-50 border-emerald-200 text-emerald-800'
                  : darkMode
                  ? 'bg-amber-500/10 border-amber-500/30 text-amber-200'
                  : 'bg-amber-50 border-amber-200 text-amber-800'
              }`}
            >
              <div className="flex items-center gap-2">
                <CheckCircle2 className="w-4 h-4 shrink-0" />
                <span>
                  Checked <strong>{driftReport.sourceName}</strong> ({driftReport.checkedAt}) —{' '}
                  <strong>
                    {driftReport.matches} / {driftReport.total} matches
                  </strong>
                </span>
              </div>
              <button
                type="button"
                onClick={() => setDriftReport(null)}
                className="text-[11px] underline cursor-pointer opacity-80 hover:opacity-100"
              >
                Clear check
              </button>
            </div>
          )}

          <p className={`text-[11px] ${darkMode ? 'text-slate-400' : 'text-slate-500'}`}>
            Edit any base value and linked formulas (like <code className="font-mono-code">A - B</code>) recalculate instantly.
            Check against a game&apos;s <code className="font-mono-code">studio-runtime-1</code> JSON report or local constant file (<code className="font-mono-code">.gd/.ts/.cs/.cpp</code>) without evaluating code.
          </p>
        </div>
      </div>
    </div>
  );
};
