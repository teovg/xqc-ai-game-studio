import type { GameId, ReviewQueueAction } from '../types/studio';
import type { StudioTab } from '../components/TopBar';

export interface StudioMacro {
  id: string;
  label: string;
  description: string;
  tab: StudioTab;
  action: ReviewQueueAction;
  prompt: string;
}

const STORAGE_PREFIX = 'studio:macros:v1:';

export function getDefaultMacros(gameId: GameId): StudioMacro[] {
  const isHoops = gameId === 'space-hoops';
  return [
    {
      id: 'macro-night-lighting',
      label: isHoops ? 'Neon Arena Pass' : 'Night Lighting Pass',
      description: 'Atmosphere, rim light & AgX exposure polish',
      tab: 'gallery',
      action: 'request-change',
      prompt: isHoops
        ? 'Run a Neon Arena lighting pass: crisp rim light on players, clean specular court sheen, preserve 60+ FPS p95.'
        : 'Run a Night Lighting Pass: warm lantern bounce, cool fog separation, preserve 60+ FPS p95 and readable exits.',
    },
    {
      id: 'macro-4bot-audit',
      label: 'Collision + 4-Bot Audit',
      description: 'Headless 4-Bot Matrix, hitboxes & stuck watchdogs',
      tab: 'kanban',
      action: 'request-change',
      prompt:
        'Run a headless 4-Bot Matrix (Autopilot, Clumsy Rookie, Lazy, AFK) + collision & camera-inversion watchdog pass and report p95 FPS.',
    },
    {
      id: 'macro-3-variants',
      label: '3 Playable Level Variants',
      description: 'Spawn 3 parallel worktree layouts (A / B / C)',
      tab: 'canvas',
      action: 'build-step',
      prompt:
        'Generate 3 distinct playable level variants (A: Tight Technical, B: Wide Sightlines, C: Risk-Reward Shortcuts) into the Worlds switcher respecting .studio/level-metrics.json.',
    },
  ];
}

export function loadStudioMacros(gameId: GameId): StudioMacro[] {
  try {
    const raw = window.localStorage.getItem(`${STORAGE_PREFIX}${gameId}`);
    if (!raw) return getDefaultMacros(gameId);
    const parsed = JSON.parse(raw);
    if (Array.isArray(parsed) && parsed.length > 0) return parsed;
  } catch {
    // ignore storage errors
  }
  return getDefaultMacros(gameId);
}

export function saveStudioMacros(gameId: GameId, macros: StudioMacro[]): void {
  try {
    window.localStorage.setItem(`${STORAGE_PREFIX}${gameId}`, JSON.stringify(macros));
  } catch {
    // ignore storage errors
  }
}
