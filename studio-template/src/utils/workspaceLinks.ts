import type React from 'react';
import { useCallback, useEffect, useState } from 'react';
import type { GameId } from '../types/studio';
import type { StudioTab } from '../components/TopBar';

export const STUDIO_LINK_MIME = 'application/x-studio-workspace-link';
const STORAGE_PREFIX = 'studio:workspace-links:v1:';
const LINKS_EVENT = 'studio:workspace-links-changed';

export interface StudioLinkEndpoint {
  tab: StudioTab;
  id: string;
  label: string;
  previewUrl?: string;
}

export interface WorkspaceReferenceLink {
  id: string;
  gameId: GameId;
  from: StudioLinkEndpoint;
  to: StudioLinkEndpoint;
  createdAt: string;
}

export function startStudioLinkDrag(
  e: React.DragEvent,
  endpoint: StudioLinkEndpoint
): void {
  try {
    e.dataTransfer.setData(STUDIO_LINK_MIME, JSON.stringify(endpoint));
    e.dataTransfer.setData('text/plain', `${endpoint.label} (${endpoint.tab})`);
    e.dataTransfer.effectAllowed = 'link';
  } catch {
    // ignore browser drag security edge cases
  }
}

export function hasStudioLinkDrag(e: React.DragEvent): boolean {
  return Array.from(e.dataTransfer.types ?? []).includes(STUDIO_LINK_MIME);
}

export function readStudioLinkDrag(e: React.DragEvent): StudioLinkEndpoint | null {
  try {
    const raw = e.dataTransfer.getData(STUDIO_LINK_MIME);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as StudioLinkEndpoint;
    if (parsed && typeof parsed.id === 'string' && typeof parsed.tab === 'string') {
      return parsed;
    }
  } catch {
    // ignore malformed payloads
  }
  return null;
}

export function loadWorkspaceLinks(gameId: GameId): WorkspaceReferenceLink[] {
  try {
    const raw = window.localStorage.getItem(`${STORAGE_PREFIX}${gameId}`);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export function saveWorkspaceLinks(gameId: GameId, links: WorkspaceReferenceLink[]): void {
  try {
    window.localStorage.setItem(`${STORAGE_PREFIX}${gameId}`, JSON.stringify(links));
    window.dispatchEvent(new CustomEvent(LINKS_EVENT, { detail: { gameId } }));
  } catch {
    // ignore storage errors
  }
}

export function addWorkspaceLink(
  gameId: GameId,
  from: StudioLinkEndpoint,
  to: StudioLinkEndpoint
): WorkspaceReferenceLink {
  const existing = loadWorkspaceLinks(gameId);
  const dup = existing.find(
    (l) =>
      (l.from.tab === from.tab && l.from.id === from.id && l.to.tab === to.tab && l.to.id === to.id) ||
      (l.from.tab === to.tab && l.from.id === to.id && l.to.tab === from.tab && l.to.id === from.id)
  );
  if (dup) return dup;
  const created: WorkspaceReferenceLink = {
    id: `wlink-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`,
    gameId,
    from,
    to,
    createdAt: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
  };
  saveWorkspaceLinks(gameId, [created, ...existing]);
  return created;
}

export function removeWorkspaceLink(gameId: GameId, linkId: string): void {
  const existing = loadWorkspaceLinks(gameId);
  saveWorkspaceLinks(
    gameId,
    existing.filter((l) => l.id !== linkId)
  );
}

export function useWorkspaceLinks(gameId: GameId) {
  const [links, setLinks] = useState<WorkspaceReferenceLink[]>(() => loadWorkspaceLinks(gameId));

  useEffect(() => {
    setLinks(loadWorkspaceLinks(gameId));
    const onChange = (ev: Event) => {
      const detail = (ev as CustomEvent<{ gameId?: string }>).detail;
      if (!detail?.gameId || detail.gameId === gameId) {
        setLinks(loadWorkspaceLinks(gameId));
      }
    };
    window.addEventListener(LINKS_EVENT, onChange);
    return () => window.removeEventListener(LINKS_EVENT, onChange);
  }, [gameId]);

  const linkEndpoints = useCallback(
    (from: StudioLinkEndpoint, to: StudioLinkEndpoint) => addWorkspaceLink(gameId, from, to),
    [gameId]
  );

  const unlink = useCallback((linkId: string) => removeWorkspaceLink(gameId, linkId), [gameId]);

  return { links, linkEndpoints, unlink };
}
