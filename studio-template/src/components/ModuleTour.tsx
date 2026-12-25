import React, { useState, useEffect } from 'react';
import { X, ArrowRight, ArrowLeft, Sparkles, HelpCircle, Check } from 'lucide-react';
import type { StudioTab } from './TopBar';

export interface TourStep {
  title: string;
  description: string;
  tip?: string;
  image?: string;
  imageCaption?: string;
}

const MODULE_TOURS: Partial<Record<StudioTab, { moduleTitle: string; steps: TourStep[] }>> = {
  kanban: {
    moduleTitle: 'Tasks & Pixel Studio Floor',
    steps: [
      {
        title: 'See everything your AI team is building live',
        description:
          'Queued, Working, Ready for Review, and Done tasks stay organized in 4 clean columns. Click any card to inspect what changed and jump straight to the finished asset or audio.',
        tip: 'Click the amber "N waiting" pill to review finished work 1-by-1.',
      },
      {
        title: 'Watch your Pixel Studio team work in real time',
        description:
          'Each robot on the floor represents a real active worker. Click any robot to see their task, rename them, or drop a custom emote on their face.',
      },
      {
        title: 'Everything syncs live — no page reloads',
        description:
          'Whenever your AI finishes an asset or updates a task, it appears here automatically. Drag panel borders anytime to resize your view.',
      },
    ],
  },
  canvas: {
    moduleTitle: 'Ideas Canvas (Thariq @trq212 Method)',
    steps: [
      {
        title: 'Organize ideas into clean Boards & Folders',
        description:
          'Keep big games tidy with separate boards (World & Mood, Hero & Enemies, Highway Scene). Just mention a new character or scene to your AI in chat — it creates a named board here and fills it with visual options for you.',
      },
      {
        title: 'How Thariq (@trq212) iterates visually with AI',
        description:
          'Drop a pink note with any idea (a character, mood, boss, mechanic, or UI) and hit ✦ Ask AI — your AI puts tailored references, visual options, and honest Risk notes on the board, then iterates from your ✓ Picks, ✕ Cross-outs, and next pink note.',
        image: '/assets/thariq/thariq-03-pick-and-crossout.jpg',
        imageCaption: 'Thariq picking winners, crossing out rejects, and commenting directly on options.',
      },
      {
        title: 'Use Canvas for characters, scenes, bosses, cars & UI',
        description:
          'Works for way more than characters: brainstorm level layouts, car interiors, boss attack phases, or menu styles. Click "✦ Ask AI" right inside any pink note (or press Ctrl+Enter) to send your picks, cross-outs, and drawn marks straight to AI for the next row!',
        image: '/assets/thariq/thariq-02-iterate-branches.jpg',
        imageCaption: 'Clean top-to-bottom visual branches — pick what works and let AI generate the next pass.',
      },
    ],
  },
  bible: {
    moduleTitle: 'Living Game Bible',
    steps: [
      {
        title: 'Highlight any text to Cite & ask your AI to change it',
        description:
          'Select any sentence in your Game Bible and click "Cite" to add an optional comment or reference file — it drops cleanly as a chip into the right-side AI Direction chat.',
      },
      {
        title: 'Edit directly with zero Markdown syntax',
        description:
          'Click Edit to tweak headings, bold text, bullets, tables, or images visually like Notion. Every save syncs straight back to your docs/game-bible/*.md vault with [[WikiLinks]] so your AI always stays aligned.',
      },
      {
        title: 'Switch between Doc & Visual Concept Map',
        description:
          'Toggle Doc | Map anytime to browse your game as connected visual cards with thumbnails — or peek at the Bible as a slide-over drawer from Canvas, Assets, or Story.',
      },
    ],
  },
  gallery: {
    moduleTitle: 'Assets & Unified Character Dossier',
    steps: [
      {
        title: 'Filter by Scene/Place or expand multiple Categories',
        description:
          'Use Search at the top of the left sidebar, filter by a specific game Scene (like Highway Car Escape or Level 2), and expand multiple categories at once. Drag the sidebar border to resize or collapse it.',
      },
      {
        title: 'Open any character or prop for its all-in-one Dossier',
        description:
          'Double-click or press Draw / Circle on any asset to inspect its 3D/Flat Clay model, ONLY its own animations, ONLY its own sounds & voice lines, and sibling props in the same scene.',
      },
      {
        title: 'Circle fixes & compare v1 vs v2 side-by-side',
        description:
          'Use the bottom Drawing Dock (Freehand, Circle, Box, Arrow, Pin + Ctrl+Z Undo 1-by-1) and drop images, videos, GIFs, or files directly into your note.',
      },
    ],
  },
  'ui-hud': {
    moduleTitle: 'Game UI & HUD Previewer',
    steps: [
      {
        title: 'Drag HUD elements live — zero engine boot needed',
        description:
          'Grab any HUD panel on screen to reposition it (a dotted Before → Here arrow records the move for your AI) and test Day/Night backdrops, Boss states, or font size (A-/A+).',
      },
      {
        title: 'Swipe styles 50/50 & draw with shapes',
        description:
          'Click Swipe to compare UI themes side-by-side, and use the Drawing Dock directly below the stage to circle tweaks with 1-by-1 Ctrl+Z Undo.',
      },
    ],
  },
  systems: {
    moduleTitle: 'Story & Gameplay Loop',
    steps: [
      {
        title: 'Build visual gameplay loops with bold attached arrows',
        description:
          'Swap any node between a real game screenshot or a clean icon — no MS Paint needed. Switch arrow style (Clean / Straight / Curved) and weight (Normal / Bold / Huge), drag nodes freely while arrows stay locked on, hit Arrange Loop or Fit All, and use Undo-safe Clear anytime.',
      },
      {
        title: 'Unfold card details & stay synced with Game Bible',
        description:
          'Click Details ▾ on any card to peek inside without hiding other nodes, or click a card to edit steps in the right panel — every edit syncs straight into Game Bible (Open in Bible Drawer ↗). Dictate in Codex or hit Loop Feedback anytime, and test When → Then hit-juice feel live.',
      },
    ],
  },
  'anim-mocap': {
    moduleTitle: 'Animations & Webcam Mocap',
    steps: [
      {
        title: 'Find one character’s move in 2 seconds',
        description:
          'Use By Character / By Scene and Search on the right to jump straight to a specific move (like Eating or Power Dunk), then preview across 4 synced views (Video, Stickman, Flat Clay Mannequin, Game Character).',
      },
      {
        title: 'Mark multiple exact frame ranges',
        description:
          'Drag directly on the timeline to highlight 1 or more frame spans (e.g. wind-up + landing) — each range drops as a chip right inside your AI prompt!',
      },
    ],
  },
  sounds: {
    moduleTitle: 'Sounds & Voice Lab',
    steps: [
      {
        title: 'Browse by Scene or Category & audition with Space',
        description:
          'Filter by Scene/Place or Category on the collapsible left sidebar, press Space to audition any clip immediately, and toggle "Play over music" to hear if an SFX cuts through your soundtrack.',
      },
      {
        title: 'Shortlist favorites & generate fresh takes',
        description:
          'Star your favorites into Shortlist, click "+ Another take" for a quick variation, and queue audio direction notes with zero technical audio jargon.',
      },
    ],
  },
};

interface ModuleTourProps {
  tab: StudioTab;
  darkMode?: boolean;
  /** Incrementing nonce forces tour open manually (e.g., clicking ? Tour button) */
  manualOpenNonce?: number;
  /** Disable auto-pop during headless initial captures unless explicitly requested */
  autoShowOnFirstVisit?: boolean;
  /** When true, omits the bottom-left floating reopen pill (TopBar hosts the Tour button instead) */
  hideFloatingReopen?: boolean;
}

export const ModuleTour: React.FC<ModuleTourProps> = ({
  tab,
  darkMode = false,
  manualOpenNonce = 0,
  autoShowOnFirstVisit = false,
  hideFloatingReopen = false,
}) => {
  const tour = MODULE_TOURS[tab];
  const [open, setOpen] = useState(false);
  const [stepIdx, setStepIdx] = useState(0);

  useEffect(() => {
    if (!tour) {
      setOpen(false);
      return;
    }
    setStepIdx(0);
    if (!autoShowOnFirstVisit) {
      setOpen(false);
      return;
    }
    try {
      const key = `studio:tour-seen:${tab}`;
      if (!window.localStorage.getItem(key)) {
        setOpen(true);
      } else {
        setOpen(false);
      }
    } catch {
      setOpen(false);
    }
  }, [tab, tour, autoShowOnFirstVisit]);

  useEffect(() => {
    if (manualOpenNonce > 0 && tour) {
      setStepIdx(0);
      setOpen(true);
    }
  }, [manualOpenNonce, tour]);

  const handleDismiss = () => {
    setOpen(false);
    try {
      window.localStorage.setItem(`studio:tour-seen:${tab}`, '1');
    } catch {
      // ignore
    }
  };

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') handleDismiss();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, tab]);

  if (!tour) return null;

  if (!open) {
    if (hideFloatingReopen) return null;
    return (
      <button
        type="button"
        onClick={() => {
          setStepIdx(0);
          setOpen(true);
        }}
        title={`Open quick walkthrough for ${tour.moduleTitle}`}
        className={`fixed bottom-4 left-4 z-30 inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-full border text-[11px] font-semibold shadow-md transition-colors cursor-pointer ${
          darkMode
            ? 'bg-slate-900/95 border-slate-700 text-slate-200 hover:bg-slate-800 hover:border-indigo-400'
            : 'bg-white/95 border-slate-200 text-slate-700 hover:bg-slate-50 hover:border-slate-400'
        }`}
      >
        <HelpCircle className="w-3.5 h-3.5 text-indigo-500" />
        <span>{tab === 'canvas' ? 'Thariq Canvas Tour' : 'Tour'}</span>
      </button>
    );
  }

  const step = tour.steps[stepIdx] ?? tour.steps[0];
  const isLast = stepIdx === tour.steps.length - 1;

  return (
    <div
      role="dialog"
      aria-modal="false"
      aria-label={`${tour.moduleTitle} walkthrough`}
      className={`fixed bottom-5 left-5 z-40 w-[400px] max-w-[calc(100vw-32px)] rounded-2xl border shadow-2xl overflow-hidden ${
        darkMode
          ? 'bg-slate-900 border-slate-700 text-slate-100'
          : 'bg-white border-slate-200 text-slate-900'
      }`}
    >
      <div
        className={`px-4 py-2.5 border-b flex items-center justify-between gap-2 ${
          darkMode ? 'bg-slate-950/70 border-slate-800' : 'bg-indigo-50/70 border-indigo-100'
        }`}
      >
        <div className="flex items-center gap-2 min-w-0">
          <Sparkles className="w-3.5 h-3.5 text-indigo-500 shrink-0" />
          <span className="text-[11.5px] font-bold truncate">{tour.moduleTitle}</span>
          <span
            className={`text-[10px] font-semibold px-1.5 py-0.5 rounded-full tabular-nums ${
              darkMode ? 'bg-slate-800 text-slate-300' : 'bg-white text-indigo-700 border border-indigo-200'
            }`}
          >
            {stepIdx + 1} / {tour.steps.length}
          </span>
        </div>
        <button
          type="button"
          onClick={handleDismiss}
          aria-label="Close walkthrough"
          className={`p-1 rounded-md cursor-pointer ${
            darkMode ? 'text-slate-400 hover:text-white hover:bg-slate-800' : 'text-slate-500 hover:text-slate-900 hover:bg-white'
          }`}
        >
          <X className="w-3.5 h-3.5" />
        </button>
      </div>

      <div className="p-4 space-y-3">
        <h3 className="text-[14px] font-bold leading-snug">{step.title}</h3>
        <p className={`text-[12.5px] leading-relaxed ${darkMode ? 'text-slate-300' : 'text-slate-600'}`}>
          {step.description}
        </p>

        {step.image && (
          <figure className="space-y-1">
            <div className="rounded-xl overflow-hidden border border-slate-200 dark:border-slate-700 bg-slate-950">
              <img
                src={step.image}
                alt={step.title}
                className="w-full h-[168px] object-cover object-center block"
              />
            </div>
            {step.imageCaption && (
              <figcaption className={`text-[10.5px] leading-snug ${darkMode ? 'text-slate-400' : 'text-slate-500'}`}>
                {step.imageCaption}
              </figcaption>
            )}
          </figure>
        )}

        {step.tip && (
          <div
            className={`rounded-lg px-3 py-2 text-[11.5px] border ${
              darkMode
                ? 'bg-indigo-950/40 border-indigo-800/70 text-indigo-200'
                : 'bg-slate-50 border-slate-200 text-slate-700'
            }`}
          >
            <strong className="font-semibold">Tip:</strong> {step.tip}
          </div>
        )}

        <div className="flex items-center justify-between pt-1">
          <button
            type="button"
            onClick={handleDismiss}
            className={`text-[11.5px] font-medium cursor-pointer ${
              darkMode ? 'text-slate-400 hover:text-slate-200' : 'text-slate-500 hover:text-slate-800'
            }`}
          >
            Skip tour
          </button>

          <div className="flex items-center gap-1.5">
            {stepIdx > 0 && (
              <button
                type="button"
                onClick={() => setStepIdx((i) => Math.max(0, i - 1))}
                className={`inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border text-[11.5px] font-semibold cursor-pointer ${
                  darkMode
                    ? 'bg-slate-800 border-slate-700 text-slate-200 hover:bg-slate-700'
                    : 'bg-white border-slate-200 text-slate-700 hover:bg-slate-50'
                }`}
              >
                <ArrowLeft className="w-3 h-3" />
                <span>Back</span>
              </button>
            )}
            <button
              type="button"
              onClick={() => {
                if (isLast) handleDismiss();
                else setStepIdx((i) => Math.min(tour.steps.length - 1, i + 1));
              }}
              className={`inline-flex items-center gap-1 px-3 py-1.5 rounded-lg text-[11.5px] font-semibold cursor-pointer ${
                darkMode
                  ? 'bg-white text-slate-900 hover:bg-slate-200'
                  : 'bg-[#111827] text-white hover:bg-[#1f2937]'
              }`}
            >
              {isLast ? (
                <>
                  <Check className="w-3 h-3" />
                  <span>Got it</span>
                </>
              ) : (
                <>
                  <span>Next</span>
                  <ArrowRight className="w-3 h-3" />
                </>
              )}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
