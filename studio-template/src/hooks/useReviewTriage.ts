import { useEffect, useRef } from 'react';

export interface UseReviewTriageOptions {
  enabled: boolean;
  onApprove?: () => void;
  onRequestChange?: () => void;
  onNext?: () => void;
  onPrev?: () => void;
  onQuickLook?: () => void;
  ignoreSpaceOnButtons?: boolean;
}

function isEditableTarget(target: EventTarget | null): boolean {
  if (!(target instanceof Element)) return false;
  const tag = target.tagName.toLowerCase();
  if (tag === 'input' || tag === 'textarea' || tag === 'select') return true;
  if (target instanceof HTMLElement && target.isContentEditable) return true;
  return target.closest('[contenteditable="true"], [contenteditable=""]') !== null;
}

function isButtonLikeTarget(target: EventTarget | null): boolean {
  if (!(target instanceof Element)) return false;
  return target.closest('button, a, [role="button"]') !== null;
}

function hasBlockingOverlay(): boolean {
  return document.querySelector('[role="dialog"][aria-modal="true"], [role="menu"]') !== null;
}

export function useReviewTriage(opts: UseReviewTriageOptions): void {
  const optsRef = useRef(opts);
  optsRef.current = opts;
  const { enabled } = opts;

  useEffect(() => {
    if (!enabled) return undefined;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.defaultPrevented) return;
      if (e.ctrlKey || e.metaKey || e.altKey) return;
      if (isEditableTarget(e.target) || isEditableTarget(document.activeElement)) return;
      if (hasBlockingOverlay()) return;

      const current = optsRef.current;
      const key = e.key.length === 1 ? e.key.toLowerCase() : e.key;

      switch (key) {
        case 'a':
          if (current.onApprove) {
            e.preventDefault();
            current.onApprove();
          }
          return;
        case 'r':
          if (current.onRequestChange) {
            e.preventDefault();
            current.onRequestChange();
          }
          return;
        case 'ArrowRight':
          if (current.onNext) {
            e.preventDefault();
            current.onNext();
          }
          return;
        case 'ArrowLeft':
          if (current.onPrev) {
            e.preventDefault();
            current.onPrev();
          }
          return;
        case ' ':
        case 'Spacebar':
        case 'Space': {
          if (!current.onQuickLook) return;
          const ignoreOnButtons = current.ignoreSpaceOnButtons !== false;
          if (ignoreOnButtons && isButtonLikeTarget(e.target)) return;
          e.preventDefault();
          current.onQuickLook();
          return;
        }
        default:
          return;
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [enabled]);
}
