import type { GameId } from '../types/studio';

export interface ProjectRule {
  id: string;
  title: string;
  /** Aliases or keywords that identify this subject in notes/prompts */
  aliases: string[];
  /** Human-readable confirmed value, e.g. "64 px", "2.4 m", "600 ms" */
  value: string;
  /** Parsed numeric component when applicable (used for automatic conflict detection) */
  numericValue?: number;
  /** Normalized unit when applicable, e.g. "px", "m", "ms", "s", "fps", "%" */
  unit?: string;
  reason?: string;
  sourceDocTitle?: string;
  active: boolean;
  updatedAt: string;
}

export interface RuleConflictMatch {
  rule: ProjectRule;
  matchedText: string;
  requestedValue: string;
  suggestedReplacement: string;
}

const STORAGE_PREFIX = 'studio:project-rules:v1:';

const UNIT_PATTERN = /(-?\d+(?:\.\d+)?)\s*(px|m|cm|mm|ms|s|fps|deg|%|\/s)\b/i;

export function parseRuleMeasurement(raw: string): { numericValue?: number; unit?: string } {
  const m = UNIT_PATTERN.exec(raw.trim());
  if (!m) return {};
  return {
    numericValue: Number(m[1]),
    unit: m[2].toLowerCase(),
  };
}

export function getDefaultProjectRules(gameId: GameId): ProjectRule[] {
  if (gameId === 'space-hoops') {
    return [
      {
        id: 'rule-sh-clock',
        title: 'Shot clock',
        aliases: ['shot clock', 'clock', 'possession'],
        value: '14 s',
        numericValue: 14,
        unit: 's',
        reason: 'Fast arcade pace for live stream matches',
        sourceDocTitle: 'Game Rules & Court',
        active: true,
        updatedAt: 'Confirmed',
      },
      {
        id: 'rule-sh-release',
        title: 'Green release window',
        aliases: ['green release', 'release window', 'perfect shot'],
        value: '140 ms',
        numericValue: 140,
        unit: 'ms',
        reason: 'Readable skill ceiling without feeling unfair',
        sourceDocTitle: 'Shooting Mechanics',
        active: true,
        updatedAt: 'Confirmed',
      },
      {
        id: 'rule-sh-mech-height',
        title: 'Player mech height',
        aliases: ['mech height', 'player height', 'character height', 'hero height'],
        value: '2.4 m',
        numericValue: 2.4,
        unit: 'm',
        reason: 'Locked against hoop rim height & court proportions',
        sourceDocTitle: 'Characters & Mechs',
        active: true,
        updatedAt: 'Confirmed',
      },
    ];
  }
  return [
    {
      id: 'rule-ll-char-height',
      title: 'Character height',
      aliases: ['character height', 'hero height', 'player height', 'traveller', 'hero'],
      value: '64 px',
      numericValue: 64,
      unit: 'px',
      reason: 'Locked sprite/silhouette scale across scenes and doorways',
      sourceDocTitle: 'Art Direction',
      active: true,
      updatedAt: 'Confirmed',
    },
    {
      id: 'rule-ll-parry',
      title: 'Parry window',
      aliases: ['parry window', 'parry', 'guard window'],
      value: '200 ms',
      numericValue: 200,
      unit: 'ms',
      reason: 'Readable telegraph paired with 600 ms enemy swing wind-up',
      sourceDocTitle: 'Combat & Lantern Rules',
      active: true,
      updatedAt: 'Confirmed',
    },
    {
      id: 'rule-ll-oil',
      title: 'Lantern oil drain',
      aliases: ['oil drain', 'lantern oil', 'burn rate'],
      value: '1.4 /s',
      numericValue: 1.4,
      unit: '/s',
      reason: 'Creates tension between shrines without starving exploration',
      sourceDocTitle: 'Survival Loop',
      active: true,
      updatedAt: 'Confirmed',
    },
  ];
}

export function loadProjectRules(gameId: GameId): ProjectRule[] {
  try {
    const raw = window.localStorage.getItem(`${STORAGE_PREFIX}${gameId}`);
    if (!raw) return getDefaultProjectRules(gameId);
    const parsed = JSON.parse(raw);
    if (Array.isArray(parsed)) return parsed;
  } catch {
    // fallback to defaults
  }
  return getDefaultProjectRules(gameId);
}

export function saveProjectRules(gameId: GameId, rules: ProjectRule[]): void {
  try {
    window.localStorage.setItem(`${STORAGE_PREFIX}${gameId}`, JSON.stringify(rules));
  } catch {
    // ignore storage errors
  }
}

/**
 * Checks a note/prompt against active confirmed rules.
 * Matches when the prompt mentions the rule's title/alias AND contains a conflicting numeric measurement with the same unit.
 */
export function detectRuleConflicts(text: string, rules: ProjectRule[]): RuleConflictMatch[] {
  const cleaned = text.trim();
  if (!cleaned) return [];
  const lower = cleaned.toLowerCase();
  const matches: RuleConflictMatch[] = [];

  for (const rule of rules) {
    if (!rule.active || rule.numericValue === undefined || !rule.unit) continue;
    const terms = [rule.title, ...rule.aliases]
      .map((t) => t.trim().toLowerCase())
      .filter((t) => t.length >= 3);
    const mentionsSubject = terms.some((term) => lower.includes(term));
    if (!mentionsSubject) continue;

    const unitEsc = rule.unit.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    const regex = new RegExp(`(-?\\d+(?:\\.\\d+)?)\\s*${unitEsc}(?![a-zA-Z])`, 'gi');
    let m: RegExpExecArray | null;
    while ((m = regex.exec(cleaned)) !== null) {
      const requestedNum = Number(m[1]);
      if (Number.isFinite(requestedNum) && Math.abs(requestedNum - rule.numericValue) > 0.0001) {
        const suggested = cleaned.replace(m[0], rule.value);
        matches.push({
          rule,
          matchedText: m[0],
          requestedValue: m[0],
          suggestedReplacement: suggested,
        });
        break;
      }
    }
  }

  return matches;
}
