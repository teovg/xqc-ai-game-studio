import { useEffect, useRef } from 'react';

export interface UseGlobalPasteOptions {
  enabled?: boolean;
  allowWhenEditable?: boolean;
}

function isEditableTarget(target: EventTarget | null): boolean {
  if (!(target instanceof Element)) return false;
  const tag = target.tagName.toLowerCase();
  if (tag === 'input' || tag === 'textarea' || tag === 'select') return true;
  if (target instanceof HTMLElement && target.isContentEditable) return true;
  return target.closest('[contenteditable="true"], [contenteditable=""]') !== null;
}

function fileKey(file: File): string {
  return `${file.name}|${file.size}|${file.type}|${file.lastModified}`;
}

function extractFiles(data: DataTransfer | null): File[] {
  if (!data) return [];
  const seen = new Set<string>();
  const files: File[] = [];
  const push = (file: File | null) => {
    if (!file) return;
    const key = fileKey(file);
    if (seen.has(key)) return;
    seen.add(key);
    files.push(file);
  };

  for (const item of Array.from(data.items ?? [])) {
    if (item.kind === 'file') push(item.getAsFile());
  }
  // Some screenshot tools only populate `files`, not `items`.
  if (files.length === 0) {
    for (const file of Array.from(data.files ?? [])) push(file);
  }
  return files;
}

export function useGlobalPaste(
  onFiles: (files: File[]) => void,
  options?: UseGlobalPasteOptions,
): void {
  const enabled = options?.enabled !== false;
  const allowWhenEditable = options?.allowWhenEditable === true;
  const onFilesRef = useRef(onFiles);
  onFilesRef.current = onFiles;

  useEffect(() => {
    if (!enabled) return undefined;
    const handlePaste = (e: ClipboardEvent) => {
      if (e.defaultPrevented) return;
      if (!allowWhenEditable && isEditableTarget(e.target)) return;
      const files = extractFiles(e.clipboardData);
      if (files.length === 0) return;
      e.preventDefault();
      e.stopPropagation();
      onFilesRef.current(files);
    };
    window.addEventListener('paste', handlePaste);
    return () => window.removeEventListener('paste', handlePaste);
  }, [enabled, allowWhenEditable]);
}
