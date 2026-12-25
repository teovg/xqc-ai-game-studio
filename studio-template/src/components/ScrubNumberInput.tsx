import React, { useCallback, useEffect, useRef, useState } from 'react';

export interface ScrubNumberInputProps {
  label: string;
  value: number;
  min: number;
  max: number;
  step?: number;
  defaultValue?: number;
  unit?: string;
  darkMode?: boolean;
  onChange: (next: number) => void;
  ariaLabel?: string;
  compact?: boolean;
}

function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value));
}

function decimalsForStep(step: number): number {
  if (!Number.isFinite(step) || step <= 0) return 0;
  const text = String(step);
  if (text.includes('e-')) {
    const exp = Number(text.split('e-')[1]);
    return Number.isFinite(exp) ? exp : 0;
  }
  const dot = text.indexOf('.');
  return dot >= 0 ? text.length - dot - 1 : 0;
}

export const ScrubNumberInput: React.FC<ScrubNumberInputProps> = ({
  label,
  value,
  min,
  max,
  step = 1,
  defaultValue,
  unit,
  darkMode = false,
  onChange,
  ariaLabel,
  compact = false,
}) => {
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState('');
  const dragRef = useRef<{ startX: number; startValue: number } | null>(null);
  const editingRef = useRef(false);
  const inputRef = useRef<HTMLInputElement | null>(null);
  const onChangeRef = useRef(onChange);
  onChangeRef.current = onChange;

  const safeStep = Number.isFinite(step) && step > 0 ? step : 1;
  const decimals = decimalsForStep(safeStep);
  const display = Number(value.toFixed(decimals)).toString();

  const commitDraft = useCallback(() => {
    if (!editingRef.current) return;
    editingRef.current = false;
    const parsed = Number.parseFloat(draft);
    if (Number.isFinite(parsed)) {
      onChangeRef.current(Number(clamp(parsed, min, max).toFixed(decimals)));
    }
    setEditing(false);
  }, [draft, min, max, decimals]);

  useEffect(() => {
    if (editing) inputRef.current?.select();
  }, [editing]);

  const startEditing = useCallback(() => {
    dragRef.current = null;
    setDraft(String(value));
    editingRef.current = true;
    setEditing(true);
  }, [value]);

  const handlePointerDown = (e: React.PointerEvent<HTMLSpanElement>) => {
    if (editing) return;
    if (e.altKey && defaultValue !== undefined) {
      e.preventDefault();
      onChangeRef.current(Number(clamp(defaultValue, min, max).toFixed(decimals)));
      return;
    }
    if (e.detail >= 2) return;
    e.preventDefault();
    const startX = e.clientX;
    const startValue = value;
    dragRef.current = { startX, startValue };

    const onMove = (ev: PointerEvent) => {
      const drag = dragRef.current;
      if (!drag) return;
      const factor = ev.shiftKey ? 0.1 : 1;
      const delta = (ev.clientX - drag.startX) * safeStep * factor;
      onChangeRef.current(Number(clamp(drag.startValue + delta, min, max).toFixed(decimals)));
    };
    const onUp = () => {
      dragRef.current = null;
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onUp);
      window.removeEventListener('pointercancel', onUp);
    };
    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', onUp);
    window.addEventListener('pointercancel', onUp);
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLDivElement>) => {
    if (editing) return;
    if (e.key === 'ArrowUp' || e.key === 'ArrowDown') {
      e.preventDefault();
      const factor = e.shiftKey ? 0.1 : 1;
      const delta = (e.key === 'ArrowUp' ? 1 : -1) * safeStep * factor;
      onChangeRef.current(Number(clamp(value + delta, min, max).toFixed(decimals)));
    }
  };

  const shellCls = darkMode
    ? 'border-slate-600 bg-slate-800 text-slate-100'
    : 'border-slate-300 bg-white text-slate-800';
  const labelCls = darkMode ? 'text-slate-400 hover:text-slate-200' : 'text-slate-500 hover:text-slate-700';
  const inputCls = darkMode
    ? 'bg-slate-900 text-slate-100 outline-none'
    : 'bg-slate-50 text-slate-800 outline-none';

  return (
    <div
      role="spinbutton"
      tabIndex={editing ? -1 : 0}
      aria-label={ariaLabel ?? label}
      aria-valuemin={min}
      aria-valuemax={max}
      aria-valuenow={value}
      aria-valuetext={`${display}${unit ? ` ${unit}` : ''}`}
      title="Drag to change · Double-click to type · Alt+click to reset"
      onKeyDown={handleKeyDown}
      className={`inline-flex items-center gap-2 rounded-lg border transition-colors ${shellCls} ${
        compact ? 'px-2 py-1' : 'px-2.5 py-1.5'
      }`}
    >
      <span
        onPointerDown={handlePointerDown}
        onDoubleClick={(e) => {
          e.preventDefault();
          startEditing();
        }}
        className={`cursor-ew-resize touch-none select-none text-[12px] font-medium transition-colors ${labelCls} ${
          compact ? 'leading-none' : ''
        }`}
      >
        {label}
      </span>
      {editing ? (
        <input
          ref={inputRef}
          type="text"
          inputMode="decimal"
          aria-label={`${ariaLabel ?? label} value`}
          value={draft}
          onChange={(e) => setDraft(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Enter') {
              e.preventDefault();
              commitDraft();
            } else if (e.key === 'Escape') {
              e.preventDefault();
              e.stopPropagation();
              editingRef.current = false;
              setDraft('');
              setEditing(false);
            }
          }}
          onBlur={commitDraft}
          className={`w-16 rounded px-1 py-0.5 text-right text-[13px] tabular-nums ${inputCls} ${
            compact ? 'leading-tight' : ''
          }`}
        />
      ) : (
        <span
          onDoubleClick={(e) => {
            e.preventDefault();
            startEditing();
          }}
          className={`cursor-ew-resize text-right text-[13px] font-semibold tabular-nums select-none ${
            compact ? 'min-w-[3ch] leading-tight' : 'min-w-[4ch]'
          }`}
        >
          {display}
          {unit ? <span className={`ml-0.5 text-[11px] font-normal ${darkMode ? 'text-slate-500' : 'text-slate-400'}`}>{unit}</span> : null}
        </span>
      )}
    </div>
  );
};

export default ScrubNumberInput;
