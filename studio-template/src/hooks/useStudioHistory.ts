import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type React from 'react';

// ---------------------------------------------------------------------------
// Module-level registry of local undo scopes. App-level shortcuts can check
// `hasActiveLocalUndo()` so a tab's own Ctrl+Z wins over a global handler.
// ---------------------------------------------------------------------------

const localUndoScopes = new Map<string, boolean>();

export function registerLocalUndoScope(scopeId: string, hasUndo: boolean): void {
  localUndoScopes.set(scopeId, hasUndo);
}

export function unregisterLocalUndoScope(scopeId: string): void {
  localUndoScopes.delete(scopeId);
}

export function hasActiveLocalUndo(): boolean {
  for (const hasUndo of localUndoScopes.values()) {
    if (hasUndo) return true;
  }
  return false;
}

/** True when `next` would not change anything and no snapshot should be pushed. */
export function isSameHistoryValue<T>(prev: T, next: T): boolean {
  return Object.is(prev, next);
}

/** True when keyboard focus is inside a text-editing surface. */
export function isEditableTarget(target: EventTarget | null): boolean {
  if (!(target instanceof Element)) return false;
  const tag = target.tagName.toLowerCase();
  if (tag === 'input' || tag === 'textarea' || tag === 'select') return true;
  if (target instanceof HTMLElement && target.isContentEditable) return true;
  return target.closest('[contenteditable="true"], [contenteditable=""]') !== null;
}

export interface StudioHistoryOptions {
  maxSteps?: number;
  scopeId: string;
  enabled?: boolean;
  onUndoToast?: (label: string) => void;
  onRedoToast?: (label: string) => void;
}

export interface StudioHistoryResult<T> {
  state: T;
  setState: React.Dispatch<React.SetStateAction<T>>;
  commit: (next: T | ((prev: T) => T), label?: string) => void;
  undo: () => boolean;
  redo: () => boolean;
  canUndo: boolean;
  canRedo: boolean;
  reset: (next: T) => void;
  historyLength: number;
  futureLength: number;
}

interface HistoryEntry<T> {
  value: T;
  label: string;
}

const DEFAULT_MAX_STEPS = 40;
const DEFAULT_LABEL = 'change';

function resolveNext<T>(next: T | ((prev: T) => T), prev: T): T {
  return typeof next === 'function' ? (next as (prev: T) => T)(prev) : next;
}

export function useStudioHistory<T>(
  initialValue: T,
  options: StudioHistoryOptions,
): StudioHistoryResult<T> {
  const { scopeId, enabled = true } = options;
  const maxSteps = Math.max(1, options.maxSteps ?? DEFAULT_MAX_STEPS);

  const [present, setPresent] = useState<T>(initialValue);
  const [past, setPast] = useState<HistoryEntry<T>[]>([]);
  const [future, setFuture] = useState<HistoryEntry<T>[]>([]);

  // Refs mirror state so sequential calls in the same tick never read stale values.
  const presentRef = useRef<T>(initialValue);
  const pastRef = useRef<HistoryEntry<T>[]>([]);
  const futureRef = useRef<HistoryEntry<T>[]>([]);
  const maxStepsRef = useRef(maxSteps);
  maxStepsRef.current = maxSteps;

  const toastRef = useRef({ onUndoToast: options.onUndoToast, onRedoToast: options.onRedoToast });
  toastRef.current = { onUndoToast: options.onUndoToast, onRedoToast: options.onRedoToast };

  const writePresent = useCallback((value: T) => {
    presentRef.current = value;
    setPresent(value);
  }, []);

  const writePast = useCallback((entries: HistoryEntry<T>[]) => {
    pastRef.current = entries;
    setPast(entries);
  }, []);

  const writeFuture = useCallback((entries: HistoryEntry<T>[]) => {
    futureRef.current = entries;
    setFuture(entries);
  }, []);

  const setState = useCallback<React.Dispatch<React.SetStateAction<T>>>(
    (action) => {
      const next = resolveNext(action, presentRef.current);
      if (isSameHistoryValue(presentRef.current, next)) return;
      writePresent(next);
    },
    [writePresent],
  );

  const commit = useCallback(
    (next: T | ((prev: T) => T), label: string = DEFAULT_LABEL) => {
      const prev = presentRef.current;
      const resolved = resolveNext(next, prev);
      if (isSameHistoryValue(prev, resolved)) return;
      const nextPast = [...pastRef.current, { value: prev, label }];
      const overflow = nextPast.length - maxStepsRef.current;
      writePast(overflow > 0 ? nextPast.slice(overflow) : nextPast);
      writeFuture([]);
      writePresent(resolved);
    },
    [writeFuture, writePast, writePresent],
  );

  const undo = useCallback((): boolean => {
    const currentPast = pastRef.current;
    const entry = currentPast[currentPast.length - 1];
    if (!entry) return false;
    writePast(currentPast.slice(0, -1));
    writeFuture([{ value: presentRef.current, label: entry.label }, ...futureRef.current]);
    writePresent(entry.value);
    toastRef.current.onUndoToast?.(entry.label);
    return true;
  }, [writeFuture, writePast, writePresent]);

  const redo = useCallback((): boolean => {
    const currentFuture = futureRef.current;
    const entry = currentFuture[0];
    if (!entry) return false;
    writeFuture(currentFuture.slice(1));
    const nextPast = [...pastRef.current, { value: presentRef.current, label: entry.label }];
    const overflow = nextPast.length - maxStepsRef.current;
    writePast(overflow > 0 ? nextPast.slice(overflow) : nextPast);
    writePresent(entry.value);
    toastRef.current.onRedoToast?.(entry.label);
    return true;
  }, [writeFuture, writePast, writePresent]);

  const reset = useCallback(
    (next: T) => {
      writePast([]);
      writeFuture([]);
      writePresent(next);
    },
    [writeFuture, writePast, writePresent],
  );

  const canUndo = past.length > 0;
  const canRedo = future.length > 0;

  // Keep the module-level registry in sync with this scope.
  useEffect(() => {
    if (!enabled) {
      unregisterLocalUndoScope(scopeId);
      return undefined;
    }
    registerLocalUndoScope(scopeId, canUndo);
    return () => unregisterLocalUndoScope(scopeId);
  }, [scopeId, enabled, canUndo]);

  useEffect(() => {
    if (!enabled) return undefined;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (!(e.ctrlKey || e.metaKey)) return;
      if (isEditableTarget(e.target) || isEditableTarget(document.activeElement)) return;
      const key = e.key.toLowerCase();
      const isUndo = !e.shiftKey && key === 'z';
      const isRedo = (e.shiftKey && key === 'z') || (!e.shiftKey && key === 'y');
      if (isUndo) {
        if (pastRef.current.length === 0) return;
        e.preventDefault();
        e.stopImmediatePropagation();
        undo();
      } else if (isRedo) {
        if (futureRef.current.length === 0) return;
        e.preventDefault();
        e.stopImmediatePropagation();
        redo();
      }
    };
    window.addEventListener('keydown', handleKeyDown, true);
    return () => window.removeEventListener('keydown', handleKeyDown, true);
  }, [enabled, undo, redo]);

  return useMemo<StudioHistoryResult<T>>(
    () => ({
      state: present,
      setState,
      commit,
      undo,
      redo,
      canUndo,
      canRedo,
      reset,
      historyLength: past.length,
      futureLength: future.length,
    }),
    [present, setState, commit, undo, redo, canUndo, canRedo, reset, past.length, future.length],
  );
}
