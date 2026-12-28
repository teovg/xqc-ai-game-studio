import React, { useState } from 'react';
import { ShieldCheck, ShieldAlert, Plus, Trash2, X, Check, Network } from 'lucide-react';
import {
  parseRuleMeasurement,
  type ProjectRule,
  type RuleConflictMatch,
} from '../utils/projectRules';

interface ProjectRulesModalProps {
  open: boolean;
  onClose: () => void;
  gameName: string;
  rules: ProjectRule[];
  onChangeRules: (next: ProjectRule[]) => void;
  darkMode?: boolean;
}

export const ProjectRulesModal: React.FC<ProjectRulesModalProps> = ({
  open,
  onClose,
  gameName,
  rules,
  onChangeRules,
  darkMode = false,
}) => {
  const [title, setTitle] = useState('');
  const [value, setValue] = useState('');
  const [aliases, setAliases] = useState('');
  const [reason, setReason] = useState('');
  const [impactRuleId, setImpactRuleId] = useState<string | null>(null);

  if (!open) return null;

  const handleAddRule = (e: React.FormEvent) => {
    e.preventDefault();
    const cleanTitle = title.trim();
    const cleanValue = value.trim();
    if (!cleanTitle || !cleanValue) return;
    const parsed = parseRuleMeasurement(cleanValue);
    const aliasList = aliases
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean);
    const nextRule: ProjectRule = {
      id: `rule-${Date.now().toString(36)}`,
      title: cleanTitle,
      aliases: aliasList,
      value: cleanValue,
      numericValue: parsed.numericValue,
      unit: parsed.unit,
      reason: reason.trim() || undefined,
      sourceDocTitle: 'Game Bible',
      active: true,
      updatedAt: 'Just now',
    };
    onChangeRules([nextRule, ...rules]);
    setTitle('');
    setValue('');
    setAliases('');
    setReason('');
  };

  return (
    <div
      className="fixed inset-0 z-[75] bg-slate-950/45 backdrop-blur-[2px] flex items-center justify-center p-4"
      onClick={onClose}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label="Confirmed Project Rules"
        onClick={(e) => e.stopPropagation()}
        className={`w-full max-w-xl rounded-2xl border shadow-2xl overflow-hidden flex flex-col max-h-[85vh] ${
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
          <div className="flex items-center gap-2.5 min-w-0">
            <ShieldCheck className="w-4 h-4 text-emerald-500 shrink-0" />
            <div className="min-w-0">
              <h2 className="text-[14px] font-semibold truncate">
                Confirmed Project Rules · {gameName}
              </h2>
              <p className={`text-[11.5px] ${darkMode ? 'text-slate-400' : 'text-slate-500'}`}>
                Locked decisions checked automatically before requests enter your AI queue.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close project rules"
            className={`p-1.5 rounded-lg cursor-pointer ${
              darkMode
                ? 'text-slate-400 hover:bg-white/10 hover:text-white'
                : 'text-slate-500 hover:bg-slate-100 hover:text-slate-900'
            }`}
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <form
          onSubmit={handleAddRule}
          className={`px-5 py-3.5 border-b space-y-2.5 ${
            darkMode ? 'bg-[#222222]/60 border-[#303030]' : 'bg-slate-50/80 border-slate-200'
          }`}
        >
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
            <input
              type="text"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="Rule name (e.g. Character height)"
              className={`h-8.5 px-2.5 rounded-lg border text-[12.5px] outline-none ${
                darkMode
                  ? 'bg-[#161616] border-[#3b3b3b] text-slate-100 placeholder:text-slate-500 focus:border-indigo-400'
                  : 'bg-white border-slate-200 text-slate-900 placeholder:text-slate-400 focus:border-indigo-500'
              }`}
            />
            <input
              type="text"
              value={value}
              onChange={(e) => setValue(e.target.value)}
              placeholder="Confirmed value (e.g. 64 px or 2.4 m)"
              className={`h-8.5 px-2.5 rounded-lg border text-[12.5px] outline-none ${
                darkMode
                  ? 'bg-[#161616] border-[#3b3b3b] text-slate-100 placeholder:text-slate-500 focus:border-indigo-400'
                  : 'bg-white border-slate-200 text-slate-900 placeholder:text-slate-400 focus:border-indigo-500'
              }`}
            />
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-[1fr_1fr_auto] gap-2">
            <input
              type="text"
              value={aliases}
              onChange={(e) => setAliases(e.target.value)}
              placeholder="Aliases (hero, player, sprite)"
              className={`h-8 px-2.5 rounded-lg border text-[12px] outline-none ${
                darkMode
                  ? 'bg-[#161616] border-[#3b3b3b] text-slate-100 placeholder:text-slate-500'
                  : 'bg-white border-slate-200 text-slate-900 placeholder:text-slate-400'
              }`}
            />
            <input
              type="text"
              value={reason}
              onChange={(e) => setReason(e.target.value)}
              placeholder="Why locked? (optional)"
              className={`h-8 px-2.5 rounded-lg border text-[12px] outline-none ${
                darkMode
                  ? 'bg-[#161616] border-[#3b3b3b] text-slate-100 placeholder:text-slate-500'
                  : 'bg-white border-slate-200 text-slate-900 placeholder:text-slate-400'
              }`}
            />
            <button
              type="submit"
              disabled={!title.trim() || !value.trim()}
              className={`h-8 px-3 rounded-lg text-[12px] font-semibold inline-flex items-center justify-center gap-1 cursor-pointer disabled:opacity-45 ${
                darkMode
                  ? 'bg-indigo-500 text-white hover:bg-indigo-400'
                  : 'bg-[#111827] text-white hover:bg-[#1f2937]'
              }`}
            >
              <Plus className="w-3.5 h-3.5" />
              <span>Confirm Rule</span>
            </button>
          </div>
        </form>

        <div className="flex-1 overflow-y-auto px-5 py-3.5 space-y-2">
          {rules.length === 0 ? (
            <div className={`py-8 text-center text-[12.5px] ${darkMode ? 'text-slate-400' : 'text-slate-500'}`}>
              No confirmed rules yet. Lock a measurement or art constraint above.
            </div>
          ) : (
            rules.map((rule) => (
              <div
                key={rule.id}
                className={`rounded-xl border px-3.5 py-2.5 flex items-start justify-between gap-3 ${
                  darkMode
                    ? 'bg-[#222222] border-[#353535]'
                    : 'bg-white border-slate-200'
                } ${rule.active ? '' : 'opacity-60'}`}
              >
                <div className="min-w-0 space-y-1">
                  <div className="flex items-center gap-2 flex-wrap">
                    <span className="text-[13px] font-semibold">{rule.title}</span>
                    <span
                      className={`px-2 py-0.5 rounded-md text-[11.5px] font-semibold tabular-nums ${
                        darkMode
                          ? 'bg-emerald-950/80 text-emerald-300 border border-emerald-700/50'
                          : 'bg-emerald-50 text-emerald-800 border border-emerald-200'
                      }`}
                    >
                      {rule.value}
                    </span>
                    {rule.sourceDocTitle && (
                      <span className={`text-[11px] ${darkMode ? 'text-slate-400' : 'text-slate-500'}`}>
                        · {rule.sourceDocTitle}
                      </span>
                    )}
                  </div>
                  {rule.reason && (
                    <p className={`text-[12px] ${darkMode ? 'text-slate-300' : 'text-slate-600'}`}>
                      {rule.reason}
                    </p>
                  )}
                  {rule.aliases.length > 0 && (
                    <div className={`text-[11px] ${darkMode ? 'text-slate-400' : 'text-slate-500'}`}>
                      Watches: {rule.aliases.join(', ')}
                    </div>
                  )}
                  {impactRuleId === rule.id && (
                    <div
                      className={`mt-2 rounded-lg border px-2.5 py-2 text-[11px] space-y-1 ${
                        darkMode
                          ? 'bg-indigo-950/35 border-indigo-500/40 text-indigo-200'
                          : 'bg-indigo-50 border-indigo-200 text-indigo-900'
                      }`}
                    >
                      <div className="font-semibold">What breaks or changes if edited:</div>
                      <div className="flex flex-wrap gap-1">
                        <span className="px-1.5 py-0.5 rounded bg-black/15">
                          Game Bible · {rule.sourceDocTitle || 'Art Direction'}
                        </span>
                        <span className="px-1.5 py-0.5 rounded bg-black/15">
                          AI Queue Conflict Guard ({rule.value})
                        </span>
                        {rule.aliases.slice(0, 3).map((a) => (
                          <span key={a} className="px-1.5 py-0.5 rounded bg-black/15">
                            Prompt keyword: “{a}”
                          </span>
                        ))}
                      </div>
                    </div>
                  )}
                </div>
                <div className="flex items-center gap-1 shrink-0">
                  <button
                    type="button"
                    title="View where this rule is enforced before changing or removing it"
                    onClick={() => setImpactRuleId((cur) => (cur === rule.id ? null : rule.id))}
                    className={`inline-flex items-center gap-1 px-2 py-1 rounded-md border text-[11px] font-medium cursor-pointer ${
                      impactRuleId === rule.id
                        ? 'bg-indigo-500 border-indigo-500 text-white'
                        : darkMode
                          ? 'bg-[#1b1b1b] border-[#3b3b3b] text-indigo-300 hover:bg-white/5'
                          : 'bg-indigo-50 border-indigo-200 text-indigo-700 hover:bg-indigo-100'
                    }`}
                  >
                    <Network className="w-3 h-3" />
                    <span>{2 + Math.min(3, rule.aliases.length)} places</span>
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      onChangeRules(
                        rules.map((r) => (r.id === rule.id ? { ...r, active: !r.active } : r))
                      )
                    }
                    className={`px-2 py-1 rounded-md border text-[11px] font-medium cursor-pointer ${
                      rule.active
                        ? darkMode
                          ? 'bg-emerald-950/60 border-emerald-700/50 text-emerald-300'
                          : 'bg-emerald-50 border-emerald-200 text-emerald-700'
                        : darkMode
                          ? 'bg-[#1b1b1b] border-[#3b3b3b] text-slate-400'
                          : 'bg-slate-50 border-slate-200 text-slate-500'
                    }`}
                  >
                    {rule.active ? 'Active' : 'Paused'}
                  </button>
                  <button
                    type="button"
                    aria-label={`Remove rule ${rule.title}`}
                    onClick={() => onChangeRules(rules.filter((r) => r.id !== rule.id))}
                    className={`p-1.5 rounded-md cursor-pointer ${
                      darkMode
                        ? 'text-slate-400 hover:bg-red-950/60 hover:text-red-300'
                        : 'text-slate-400 hover:bg-red-50 hover:text-red-600'
                    }`}
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
            ))
          )}
        </div>
      </div>
    </div>
  );
};

interface RuleConflictDialogProps {
  conflict: RuleConflictMatch | null;
  darkMode?: boolean;
  onFollowRule: (correctedText: string) => void;
  onAllowOnce: () => void;
  onCancel: () => void;
}

export const RuleConflictDialog: React.FC<RuleConflictDialogProps> = ({
  conflict,
  darkMode = false,
  onFollowRule,
  onAllowOnce,
  onCancel,
}) => {
  if (!conflict) return null;

  return (
    <div
      className="fixed inset-0 z-[85] bg-slate-950/50 backdrop-blur-[2px] flex items-center justify-center p-4"
      onClick={onCancel}
    >
      <div
        role="alertdialog"
        aria-modal="true"
        aria-label="Check project rule conflict"
        onClick={(e) => e.stopPropagation()}
        className={`w-full max-w-md rounded-2xl border shadow-2xl overflow-hidden ${
          darkMode
            ? 'bg-[#1b1b1b] border-[#3b3b3b] text-slate-100'
            : 'bg-white border-slate-200 text-slate-900'
        }`}
      >
        <div
          className={`px-5 py-3.5 border-b flex items-center justify-between ${
            darkMode ? 'border-[#303030]' : 'border-slate-200'
          }`}
        >
          <div className="flex items-center gap-2">
            <ShieldAlert className="w-4 h-4 text-amber-500 shrink-0" />
            <h3 className="text-[14px] font-semibold">Check project rule</h3>
          </div>
          <button
            type="button"
            onClick={onCancel}
            aria-label="Cancel"
            className={`p-1 rounded-md cursor-pointer ${
              darkMode
                ? 'text-slate-400 hover:bg-white/10 hover:text-white'
                : 'text-slate-400 hover:bg-slate-100 hover:text-slate-800'
            }`}
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="px-5 py-4 space-y-3">
          <div>
            <div className="text-[13.5px] font-semibold">{conflict.rule.title}</div>
            <div className={`mt-1 flex items-center gap-4 text-[12.5px] ${darkMode ? 'text-slate-300' : 'text-slate-600'}`}>
              <span>
                Confirmed value:{' '}
                <strong className={darkMode ? 'text-emerald-300' : 'text-emerald-700'}>
                  {conflict.rule.value}
                </strong>
              </span>
              <span>
                Requested:{' '}
                <strong className={darkMode ? 'text-amber-300' : 'text-amber-700'}>
                  {conflict.requestedValue}
                </strong>
              </span>
            </div>
            <p className={`mt-1.5 text-[11.5px] ${darkMode ? 'text-slate-400' : 'text-slate-500'}`}>
              Allowing an exception applies to this item only. Your confirmed rule stays unchanged.
            </p>
          </div>

          <div
            className={`rounded-xl border px-3 py-2.5 text-[12.5px] leading-relaxed ${
              darkMode
                ? 'bg-[#222222] border-[#353535] text-slate-200'
                : 'bg-slate-50 border-slate-200 text-slate-800'
            }`}
          >
            <div className={`text-[10.5px] font-semibold uppercase tracking-wider mb-1 ${darkMode ? 'text-slate-400' : 'text-slate-500'}`}>
              Preview if following rule
            </div>
            {conflict.suggestedReplacement}
          </div>

          <div className="flex items-center justify-end gap-2 pt-1">
            <button
              type="button"
              onClick={onCancel}
              className={`px-3 py-1.5 rounded-lg border text-[12px] font-medium cursor-pointer ${
                darkMode
                  ? 'border-[#3b3b3b] text-slate-300 hover:bg-white/5'
                  : 'border-slate-200 text-slate-600 hover:bg-slate-50'
              }`}
            >
              Cancel
            </button>
            <button
              type="button"
              onClick={onAllowOnce}
              className={`px-3 py-1.5 rounded-lg border text-[12px] font-medium cursor-pointer ${
                darkMode
                  ? 'border-amber-500/40 bg-amber-950/50 text-amber-200 hover:bg-amber-950/80'
                  : 'border-amber-300 bg-amber-50 text-amber-800 hover:bg-amber-100'
              }`}
            >
              Allow once
            </button>
            <button
              type="button"
              onClick={() => onFollowRule(conflict.suggestedReplacement)}
              className={`px-3.5 py-1.5 rounded-lg text-[12px] font-semibold inline-flex items-center gap-1.5 cursor-pointer ${
                darkMode
                  ? 'bg-indigo-500 text-white hover:bg-indigo-400'
                  : 'bg-[#111827] text-white hover:bg-[#1f2937]'
              }`}
            >
              <Check className="w-3.5 h-3.5" />
              <span>Follow rule &amp; queue</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
