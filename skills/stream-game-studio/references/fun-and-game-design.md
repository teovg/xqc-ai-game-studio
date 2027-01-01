# Fun Audits, Gameplay Loops & Core Design Craft

Pointers: Playtest Menu (`\`), 4-Bot Matrix & E2E verification → `references/playtest-and-e2e.md`; Story & Rules visual Gameplay Loop Builder → `references/studio-views.md §1`; feel constants (`coyote`, `hitstop`, `screen shake`) → `references/world-craft-and-assets.md §1.3`.

## Contents
- [§1. Finding the First Dull Moment & 5-Level Loop Audit](#1-finding-the-first-dull-moment--5-level-loop-audit)
- [§2. 20 High-Leverage Game Mechanics & Common-Mistake Guards](#2-20-high-leverage-game-mechanics--common-mistake-guards)
- [§3. Progression Motivation Check (White-Hat vs. Black-Hat)](#3-progression-motivation-check-white-hat-vs-black-hat)
- [§4. Play-Scale Readability, Hit Sync & Headless Balance Loops](#4-play-scale-readability-hit-sync--headless-balance-loops)

---

## 1. Finding the First Dull Moment & 5-Level Loop Audit

Use this protocol (inspired by *The Foundation of Fun*, `whatisfun.keegabit.dev` `/chart/` & `/loops/`) whenever a playable build feels flat, repetitive, or "technically working but boring":

1. **Locate the First Dull Moment:** play the opening and repeat the main action 5 times trying two different tactics. Point to the exact first moment where:
   - the best move is always obvious (autopilot),
   - feedback is unclear, or
   - effort stops changing the outcome.
   Name what *still* feels great on repetition #5 — **protect that**.
2. **Trace Only the Loops That Fit** (using the game's own verbs; build 1 playable core cycle first if missing):
   - **Micro loop:** action → immediate sensory/world response → micro-adjustment.
   - **Core loop:** `goal → choice → action → consequence → next choice` (what creates the pull for one more turn?).
   - **Round / Run loop:** how pressure builds and eases; what you can try differently after a win or loss.
   - **Session / Return loop:** where a player can stop satisfied and what pulls them back next stream/session.
   - **Progression / Meta loop:** what carries across runs and meaningfully changes *how* you play.
3. **Trace What Passes Between Loops:**
   - **Economy** (does earning/spending actually alter options?), **Mastery** (what can I execute better with the exact same tools?), **Social** (how does my move shift another player's choices?), **Feedback** (does a lead snowball or can a trailing player recover?).
4. **Audit Nicole Lazzaro's Four Keys to Fun:**
   - **Easy Fun** (curiosity & safe experimentation) · **Hard Fun** (learning from mistakes so mastery feels earned) · **People Fun** (co-op, rivalry, shared stream moments) · **Serious Fun** (lasting meaning, progression, or relaxing rhythm).
   - Cite 1 concrete moment or missed opportunity per key (or explain briefly why a key doesn't fit). Pick the single strongest lever.
5. **Fix the Rules — Never Paper Over Boredom:**
   - Change the **smallest set of rules** that creates a real situational tradeoff (e.g., instead of `shoot → points → refill`, force a choice between buying ammo vs. repairing a gate protecting a helpful ally).
   - **Anti-Slop Rule:** NEVER cover a dull core action with XP bars, daily chores, inflated stats, or extra screen-shake/particles. (Note: deliberate repetition *can* be the point in a cozy/relaxing game — preserve intended pace.)
6. **Verify With Two Strategies + 5-Minute Human Playtest:**
   - Replay the same situation before and after trying **two distinct tactics**. If one tactic still wins regardless of the situation, tune the tradeoff and re-test.
   - Present old vs. new loop side-by-side and give the streamer a **5-minute playtest**: 1 observable behavior to watch, 1 neutral question, and 1 clear reason to revert.

---

## 2. 20 High-Leverage Game Mechanics & Common-Mistake Guards

Ref: `@gognaa` / `luisMDev/game-mechanics-skill` (catalogue of 20 proven engagement mechanics).
**Usage protocol:** inspect the game's code/Bible first → name which mechanics it already has → propose **only 1–3** that solve the active dull moment (never dump all 20) → verify each against its **Common Mistake** and state whether it changes difficulty → build only what the creator picks.

| Group | Mechanic | Core Design Lever | Common Mistake to Avoid |
|---|---|---|---|
| **Risk & Stakes** | 1. Risk & Reward | Put a faster/richer path beside a visible danger; keep a safe route | Making risk pay so much that the safe route is never viable |
| | 2. Press Your Luck | Escalating unbanked pot; manual bank anytime; slip loses the pot | Auto-banking (kills the player's decision) |
| | 8. One Resource, Two Uses | Force spending one pool on two vital needs (offense vs. defense/move) | Free passive refill over time (players hide and wait) |
| | 12. The Closing Space | Shrinking safe zone escalates encounters toward a climax | Closing so fast players die to the zone instead of play |
| **Combat & Skill** | 3. The Combo Meter | Decaying multiplier rewarded for continuous flow | Letting one spammed move maintain the combo forever |
| | 4. Perfect Timing | Big bonus for hitting an exact window (parry, crit, active reload) | Hiding or muddying the visual/audio cue |
| | 9. Telegraphed Danger | Clear wind-up before attacks so hits feel fair and learnable | Reusing the same wind-up for two different attacks too early |
| | 10. The Power Spike | Contrast weak baseline with brief, earned unstoppable bursts | Handing out spikes so often that "strong" feels ordinary |
| **Builds & Choices** | 5. Pick One of Three | Offer 3 distinct upgrades per beat so runs diverge | One strictly dominant pick that removes real choice |
| | 6. Synergy | Let two modest tools combine into an explosive interaction | Over-nerfing until nothing ever feels cleverly broken |
| | 7. Hard Counters | Every dominant tactic has a readable weakness forcing adaptation | Counters so absolute the fight is decided before play starts |
| | 19. Tools That Open the World | Show locked spaces early; grant multi-purpose tools later | A one-door key that is never useful again |
| **Pacing & Retry** | 11. The Comeback | Help trailing players believe recovery is possible | Invisible rubber-banding that punishes the leader unfairly |
| | 13. So Close | Honestly show how close a failed run came to victory | Faking near-misses (players spot it and lose trust) |
| | 14. Instant Retry | Back in playable control in `<1 s` on high-fail games | Unskippable slow death screens/animations |
| | 18. Tension & Release | Alternate intense peaks with brief quiet breathers | Relentless action that flattens into white noise after 5 min |
| **Discovery & Loop** | 15. The Surprise Reward | Mostly modest drops with rare memorable spikes | Monetizing surprise for real money (gambling ≠ fun) |
| | 16. Race Your Ghost | Compete against your own personal-best ghost | Showing only impossible world-record ghosts |
| | 17. The Hidden Shortcut | Reward observation with a secret faster/clever path | Hiding it with zero subtle signposting so nobody finds it |
| | 20. Systems That Collide | Simple physical/elemental rules that interact emergently | Blocking creative player solutions to protect one scripted path |

---

## 3. Progression Motivation Check (White-Hat vs. Black-Hat)

For progression-heavy genres (RPGs, survival, city/sim, live-service loops), optionally sanity-check retention against Yu-kai Chou's **Octalysis 8 Core Drives** (`yukaichou.com/gamification-examples/octalysis-gamification-framework/`):
- **Favor White-Hat Intrinsic Drives:** *Epic Meaning* (purpose), *Development & Accomplishment* (earned mastery), *Empowerment of Creativity & Feedback* (player expression & build-crafting), *Ownership* (customizing base/loadout), and *Social Influence* (co-op/shared discovery).
- **Use Black-Hat Drives Sparingly:** *Scarcity*, *Unpredictability*, and *Loss Avoidance* create punchy short-term urgency (great inside a tense run or boss timer), but over-relying on them across meta-progression produces anxiety, chore fatigue, and FOMO dark patterns.

---

## 4. Play-Scale Readability, Hit Sync & Headless Balance Loops

- **Design at Actual Play Scale (`azakhary/honey-greenhouse`):** judge enemies, attacks, and landmarks from the *real gameplay camera* (not zoomed-in editor close-ups). Keep attack warning indicators and actual damage hitboxes/timestamps driven by the **exact same source of truth**, and let the final/killing hit ring out with distinct impact/audio release.
- **Data-Driven Hit & Root-Motion Sync (`Sstobo/bloodlathe` pattern):** for melee/action animations, store exact hit timestamps (`hits: [0.43, ...]`) and per-move displacement curves (`path: [[t, x, y, z], ...]`) directly alongside the clip (e.g., glTF animation `extras` or `anim-meta.json`) rather than duplicating fragile hardcoded timers in gameplay code — keeps weapon-speed changes synced and eliminates foot-sliding (`≤2 cm`).
- **Headless Micro-Simulations Before Visual Tuning (`@_isaacadams`):** when balancing combat wind-ups, wave pacing, boss aggro, or economies, decouple simulation from rendering so a headless script can run **100–1,000 short encounters in ~1 second** (measuring player hit rate, win rate, stall/stuck rate, and dominant tactic) before asking the streamer to playtest. Pair with Studio's Monte Carlo economy preview (`studio-views.md`) and the 4-Bot Matrix (`playtest-and-e2e.md §4`).
