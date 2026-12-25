import type { ClipboardEvent } from 'react';

/**
 * Paste clean plain text into contentEditable editors while preserving native Undo history.
 */
export function pastePlainText(event: ClipboardEvent<HTMLElement>): void {
  event.preventDefault();
  const text = event.clipboardData?.getData('text/plain');
  if (!text) return;

  const editor = event.currentTarget;
  const doc = editor.ownerDocument;
  const selection = doc.getSelection();
  if (!selection?.rangeCount) return;
  const range = selection.getRangeAt(0);
  if (!editor.contains(range.commonAncestorContainer)) return;

  if (doc.execCommand?.('insertText', false, text)) return;

  const node = doc.createTextNode(text);
  range.deleteContents();
  range.insertNode(node);
  selection.collapse(node, node.length);
  editor.dispatchEvent(new Event('input', { bubbles: true }));
}
