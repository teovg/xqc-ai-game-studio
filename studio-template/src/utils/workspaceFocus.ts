/**
 * The browser's `inert` attribute blocks pointer and focus events,
 * but `window.addEventListener('keydown', ...)` still fires while a dialog or modal drawer is open.
 */
export function workspaceCovered(): boolean {
  if (typeof document === 'undefined') return false;
  return (
    document.querySelector(
      '[data-workspace-view][inert], dialog[open], [role="dialog"][aria-modal="true"], [role="menu"]'
    ) !== null
  );
}
