# UI & UX Craft — Studio & In-Game Interfaces

**Part A:** visual web tools (`OPEN_STUDIO`: Studio, Kanban, Animation Lab, Canvas, Storyboard, Gallery, Sounds, Visual Game Bible) — Linear/Figma/Apple desktop feel on stream.
**Part B:** in-game HUD, menus, Playtest Menu (`\`).
**Pacing:** ship a populated Studio Shell V1 fast; polish visuals with parallel subagents + lead QA via `src/index.css` (`src/theme.css` on scratch builds).

## Contents
- [Part A — Studio Playbook](#part-a--studio-ui--ux-craft-playbook):
  [§0 Floor](#0-core-floor) · [§1 Libs](#1-libraries--catalog) · [§2 Color](#2-direction--color) · [§3 Type](#3-hierarchy--type)
  · [§4 CSS](#4-css--layout) · [§5 Motion](#5-polish--motion) · [§6 UX/AI](#6-ux--ai-patterns) · [§7 Gate](#7-review-gate)
- [Part B — In-Game UI, HUDs & Playtest Menu (`\`)](#part-b--in-game-ui-huds-menus--playtest-menu-)

---

## Part A — Studio UI & UX Craft Playbook

For Studio tab layouts and controls (Kanban, Canvas, Bible, Sounds, Story & Loop, Previewer), see `references/studio-views.md §1`.

### §0 Core Floor
- **Reuse first:** compose from `src/index.css` tokens (`src/theme.css` on scratch builds), real primitives, and spacing scales.
- **Remove first:** trim decorative borders, eyebrows, repeated titles, extra wrappers.
- **One primary CTA/surface;** keep destructive actions secondary and distinct.
- **Plain creator English:** active verbs matching trigger→confirm; keep dev jargon silent (`Lab b*`, `tris`, `GPU ms`, `Retopo`, `"Twitch 720p"` buttons).
- **Visual-first:** edit/prompt panels open on click; 1–2 badges/card; missing values → `—` (not `0`).
- **Light/dark & a11y:** verify both themes (`>= 4.5:1`), `:focus-visible`, hover via `@media (hover: hover) and (pointer: fine)`, `prefers-reduced-motion`, text/icon paired with color/motion.
- **Evidence:** separate *read*, *applied*, *visually verified*; compiling ≠ visual verification.

### §1 Libraries & Catalog
**Extend `studio-template/`'s lightweight 4-dep primitives first** (`react`, `react-dom`, `three`, `lucide-react` + built-in `<StudioContextMenu>`, `useStudioHistory`, `useGlobalPaste`, `useReviewTriage`, `<ScrubNumberInput>`, `<FloatingRefPin>`, `<TabErrorBoundary>`, `audioWaveform.ts`, `colorPalette.ts`, `studioClient.ts`). Only add heavier MIT/Apache/BSD libraries below when a custom game tool genuinely needs them!
Run `extract-taste` on best-in-class products: pull **4–12 role-named `:root` tokens + 3–6 numeric rules**
(weights, tracking, timing, ratios like `sidebar ≈ 280px`)—no vague adjectives. Bundle `MIT/Apache/BSD` libs locally (no runtime CDN; search for newer picks).

| Area | UX References | Local Libs (MIT/Apache/BSD) |
|---|---|---|
| Core Primitives | Linear (`Ctrl+K`), Figma, Twenty UI, Meta Astryx (`@astryxdesign/core`) | `@base-ui/react` (`shadcn/ui`; Radix UI / React Aria / Ark UI), `Tailwind CSS`, `cmdk`, `Sonner`, `clsx`/`cva` |
| State, Lists & Type | — | `zustand`, `react-resizable-panels`, `@tanstack/react-virtual`, `@fontsource/*`, Origin UI, Motion Primitives, Lucide/Phosphor |
| Canvas & Storyboard | tldraw *(UX only—skip license/watermark)*, FigJam, PureRef, Milanote | `react-konva` (`Konva`, MIT; freehand + marquee), `@excalidraw/excalidraw` (MIT), `@xyflow/react` (React Flow, MIT) |
| Animation Review | SyncSketch, Frame.io (`v1/v2`), OpenRV (ASWF Apache-2.0) | `Three.js`, `@react-three/fiber`, `@react-three/drei`, `Tweakpane` (MIT), `react-compare-slider`, `NumberFlow`, `motion/react` |
| 3D & Gallery | Marmoset Viewer, Sketchfab / Fab 3D, Eagle.cool | R3F + `drei` + `@react-three/postprocessing`, `n8ao` (CC0 AO), `@google/model-viewer` |
| Kanban | Linear, Kitsu | `@dnd-kit/core`, `@dnd-kit/sortable`, `@atlaskit/pragmatic-drag-and-drop`, `react-resizable-panels` |
| Sounds Lab | Soundly, DAW waveform cards | `wavesurfer.js` (BSD-3; `Regions`, `Spectrogram`) |

- **Extra picks:** `recharts`/`Liveline` (motion/telemetry graphs; no hand SVGs); `Virtuoso` or `@tanstack/react-virtual` (60 FPS, 100+ items); `Utopia` (`utopia.fyi`, fluid `clamp()`).
  - *React audits:* `npx modern-web-guidance@latest legacy-scan .`; `millionco/improve-react` (*React Doctor*).
- **Avoid mismatches:** `<div>` dialogs → `Base UI`; `motion/react` hover/fade → CSS; deep `useState` → `zustand`; hotlinked fonts → `@fontsource/*`; nested ternaries → `clsx`/`cva`.
- **`DESIGN.md` & flow catalogs** *(filter index first, read ≤2–3 entries, skip branding copies/bulk summaries)*:
  `github.com/VoltAgent/awesome-design-md`, `ui-skills.com/design-md` (Linear/Vercel/Clerk/Oxide), `uxuiopen.com/es/resources#design-md`, `uizze.com/design`.
- **Bundle once:** 2-stage Vite/React build in `~/.stream-game-studio/app/` → `releases/<buildId>/` (offline, zero-CDN); vendored ESM fallback if Node is missing.

### §2 Direction & Color
- **Material vs. plan (`hallmark`):** `src/index.css` (`src/theme.css` on scratch builds) owns materials (surfaces, ink, borders, radii, type), not tab layout. Design each tab around its one streamer question.
- **Anti-Algorithm:** name *"the default AI layout here is X"* (e.g., sidebar + KPI strip + 3 equal cards), then deviate with a 1-sentence game-workflow reason; avoid predictable opposites.
- **5-second workspace:** open straight into Studio (no hero, fake KPIs, empty skeletons); max **5–6** top-bar controls; seed Shell V1 from real files (`Existing (Keep)`, initial Audit cards, Game Bible summary).
- **Avoid AI clichés:**
  - Dark-slate + neon-purple/acid-green glow; beige + terracotta serif; uniform shadowed card grids; nested card cages (use whitespace, `1px` dividers, neutral tint).
  - `border-l-4` pastel callouts; `✨` sparkles; `.eyebrow`/`.kicker` labels; decorative non-interactive pills above headings/images; fake `"LIVE"` dots.
- **Shared `src/index.css` (`src/theme.css` on scratch builds; 2-layer tokens):**
  - *Primitives* (`--neutral-950`, `--accent-500`): internal only; keep primitives and ad-hoc hex out of components.
  - *Semantics* (`--bg-ground`, `--bg-surface`, `--bg-well`, `--border-subtle`, `--ink-primary`, `--ink-secondary`, `--ink-muted`, `--accent-solid`): 1 token/role; toggle via `.dark` on `<html>`.
- **OKLCH & contrast:**
  - Ramps in `oklch()`: 1 cool-tinted neutral (8–10 shades), 1 accent (e.g. `#38bdf8`), status hues `>= 15°` OKLCH away.
  - Hovers/tints via `color-mix(in oklch, ...)`; gradients `in oklab`; rotate darkened warm/yellow hues `<= 20–30°`.
  - **Rebuild dark mode:** lower accent chroma, widen surfaces (`#0c0f16` → `#141926` → `#1a2132`), tune **lightness** to `>= 4.5:1`.
  - Set `color-scheme: dark` on `<html>` + explicit `background-color`/`color` on `<select>`/`<option>` (Windows dark popups).
  - *Colored surfaces:* use same-hue tints (no grey/washed alpha text). Flip badge contrast: light `700–800` on `50–100`; dark soft light on `15%` fill.
- **Non-linear spacing:** steps differ `>= 25%` (`4/8/12/16/24/32px`).

### §3 Hierarchy & Type
1. **De-emphasize chrome:** 1 primary CTA (or none) > secondary (raised neutral) > utility (icon/toggle) > tertiary (ghost/link).
   Mute inactive nav/sidebars before boosting glow/bold. Bold red only inside confirm.
2. **Minimal data:** fold units into values (`"3 takes ready"`, `"Scale 1.8m"`).
3. **Widths & chrome:** skip blind 12-col grids; fixed sidebars/Kanban, flexible 3D/Canvas/Bible. Right-align section actions; keep queues/pagination outside cards.
4. **Component fit:** rows (lists/nav), cards (1 unit), tables (compare records). Inline controls first; modals for focused tasks/confirms; `Sonner` for unseen feedback.
5. **Overhead light:** raised surfaces get a `1px` inset top highlight + two-part shadow (soft directional + tight ambient fading with elevation).
   - Light: white + `1px` ring + `1px` drop. Dark: +1–2 neutral steps + `0.5–1px` outline + tight drop (no glow). Inputs = recessed wells.
6. **3-size body type (Twitch 720p/1080p legible):**
   - Max 2 font families (1 sans; `font-variant-numeric: tabular-nums`, no 3rd monospace).
   - Max 3 body sizes in `rem`/`px` (no `em`; `>= 13px`, weight `>= 400` above fold).
   - `line-height`: `1.1` display, `1.5–1.65` body; headline tracking `-0.02em`; baseline-align mixed sizes; prose `45ch–75ch`; sentence case (no tracked `ALL CAPS` micro-labels).
   - Favor size + ink steps (`primary/secondary/muted`) over heavy bolding.
7. **Proximity (`4px` grid):** bigger gaps *around* groups than *within* (`4–8px` control, `12–16px` items, `24–32px` sections). Siblings match height, padding, radius, size, ink.
8. **Worst-case data:** neutrals structure, hue informs; truncate with tooltip/expand; missing → `—`.

### §4 CSS & Layout
- **Clip & sticky:** `overflow: clip` (keeps `position: sticky`, unlike `hidden`); `scroll-padding-block-start` on scroll containers.
- **Intrinsic grids:** `grid-template-columns: repeat(auto-fit, minmax(min(100%, 15rem), 1fr))`, `container-type: inline-size`, `subgrid`.
  Parent owns `gap`; `align-self: start` on buttons inside flex columns.
- **H+V splitters:** pair `react-resizable-panels` with `min-inline-size: 0` / `min-block-size: 0` on panes + `overflow: clip` or pane scroll (`overscroll-behavior: contain`) to stop collapse and horizontal leaks.
- **Text & media:**
  - `text-wrap: balance` (headings), `text-wrap: pretty` (captions), `overflow-wrap: break-word` on `:root`; `min-inline-size: 0` (`min-width: 0`) on truncation ancestors; wrap `-webkit-line-clamp` (no direct padding).
  - Explicit `aspect-ratio`, `object-fit: cover`, and placeholder (no CLS); prefer `<video autoplay muted loop playsinline>` over GIFs.
- **Platform-first:**
  - Native `<dialog>`, `popover`, `<details>`, `:has()`, `@starting-style` before portals (`Base UI` for complex widgets).
  - Visible `:focus-visible` `outline`; hover gated by `@media (hover: hover) and (pointer: fine)`; `overscroll-behavior: contain` on scrollable overlays.

### §5 Polish & Motion
- **Concentric radii:** `outerRadius = innerRadius + padding (+ border)`.
- **Optical & icons:** `2px` tighter padding on leading-icon side; nudge asymmetric glyphs (play triangles); soften solid icon ink; 1 icon set (`1.5–2px` stroke, `currentColor`).
  - Thumbnails: `1px` alpha inset (`black/10` light, `white/10` dark) + scrim behind overlaid text. Keep `16–24px` icons and screenshots at legible scale.
- **Hit targets:** desktop controls `>= 24px`; unified `:focus-within` checkboxes/radios; static chrome looks non-clickable.
- **Frequency gate:**
  - `100+/day` (`Ctrl+K`, shortcuts): **`0 ms`**.
  - `Tens/day` (hovers, tabs): instant or `<= 150 ms` (`opacity`/`background-color`).
  - `Occasional`: popovers/tooltips `125–200 ms`, dropdowns `150–250 ms`, modals/drawers `200–350 ms` (`< 300 ms` outside drawers/toasts).
  - `Rare/first-time`: subtle delight allowed.
- **Curves & entrances** *(no `ease-in`, no `transition: all`)*:
  - `--ease-out: cubic-bezier(0.23, 1, 0.32, 1)` (enter/exit/press)
  - `--ease-in-out: cubic-bezier(0.77, 0, 0.175, 1)` (morphs)
  - `--ease-drawer: cubic-bezier(0.32, 0.72, 0, 1)` (sheets/drawers)
  - Enter from `scale(0.95)` + `opacity: 0` (not `scale(0)`); `transform-origin: var(--transform-origin)` on popovers/dropdowns.
  - Adjacent tooltips instant: `[data-instant] { transition-duration: 0ms }`.
  - Press `scale(0.96)` gated `:not(:disabled)`; `initial={false}` on mount; pause transitions during Light/Dark switch.
- **60 FPS compositor:** animate `transform`/`opacity` only with explicit `transition-property`.
  - Drags mutate `element.style.transform` directly (no parent inherited CSS vars). `motion/react` for springs/gestures, CSS/WAAPI otherwise; honor `prefers-reduced-motion`.

| Common Polish Bug | Exact Fix |
|---|---|
| Identical parent/child `border-radius` | `outer = inner + padding` |
| `transition: all` / `will-change: all` | List properties (`transform, opacity`) |
| `scale(0)` or `ease-in` on enter | `scale(0.95); opacity: 0` + `var(--ease-out)` |
| Popover scaling from `center` | `transform-origin: var(--transform-origin)` |
| Animated `Ctrl+K` / shortcut | Remove animation (`0 ms`) |
| `active:scale-*` unguarded | Gate with `:not(:disabled)` |
| Scrollable drawer leaks page scroll | `overscroll-behavior: contain` |
| Hardcoded `fill="#..."`/`stroke="#..."` | Replace with `currentColor` |

### §6 UX & AI Patterns
- **Specific copy:** rewrite generic labels using game facts; cut AI filler (*"seamless"*, *"elevate"*, *"reimagined"*), trios, hype questions; active CTAs (*"Save changes"*, not *"Submit"*).
- **Forms:**
  - Visible labels above inputs; blur/submit hints; keep typed input on error; `Cmd/Ctrl+Enter` submits notes; double-submit guard keeping width.
  - Mark `(optional)`; segmented/radios for 2–5 choices; switches only for instant toggles.
- **States & waits:** first-time empty, filter-empty (`"Clear filter"`), loading, error (plain + Retry + safe-data note), offline/disconnected, overflow.
  - `< 1s`: no spinner · `1–10s`: layout skeleton (no CLS) · `> 10s`: step + counts (`3 of 8 models ready`) + **Stop / Cancel**.
- **Modality & nav:**
  - Active tab by weight/shape too; nav = places; sync tab/filters to URL. `Esc`/`X` closes modal/drawer returning focus to trigger; single modal layer.
  - Optimistic UI + Undo toast for reversible deletes; confirm irreversible actions naming item + consequence (*"Delete take v2?"* → `"Delete take"` / `"Keep take"`).
- **AI UX:** structured controls (inline transforms, A/B/C cards, pickers, drag-drop refs) over blank chat boxes.
  - Keep buttons stationary and preserve drafts/scroll on SSE/WS updates. Granular accept/edit/revert per asset; preserve prompt + **Retry** on failure; notify only when off Kanban.
- **UX laws:** *Jakob* (familiar), *Hick* (likeliest pick), *Fitts* (close frequent, isolate destructive),
  *Recognition over Recall* (side-by-side), *Von Restorff* (1 focus), *Peak-End* (errors/done), *Tesler* (absorb complexity in code).

### §7 Review Gate
Inspect rendered screenshots (`@playwright/mcp` for Studio/Web; engine captures for native games) in order:
`Accessibility → Layout → Plain Copy → Typography → Color/Contrast → Surfaces/Polish → Motion`

- **Plan & `P-H-E-S-R-V` (1–5):** lock 4–6 tokens, 3-size scale, layout, 1 focal point up front.
  Score **P**hilosophy, **H**ierarchy (squint), **E**xecution, **S**pecificity (*fits if renamed?*), **R**estraint, **V**ariety; revise `< 3`.
- **Coverage:** Light + Dark, desktop + 200% zoom, keyboard nav, console errors.
- **9 Automatic `HIGH` Blockers (fix before shipping):**
  1. Interactive control with no accessible name or keyboard-unreachable control.
  2. Keyboard-reachable control with no visible `:focus-visible` ring.
  3. Motion ignoring `prefers-reduced-motion`.
  4. Clipped, overlapped, or horizontally overflowing controls/text.
  5. Body or control text failing `>= 4.5:1` rendered contrast (Light or Dark).
  6. State or meaning carried by color alone or motion alone.
  7. Destructive action with no distinct treatment, undo, or exact-item confirmation.
  8. Truncated content with no tooltip/expand path to read the full value.
  9. Error state with no plain recovery/retry action, or semantic color used against its meaning.
- **Cheaper fix first:** `1. Delete clutter → 2. Native control → 3. Existing token/primitive → 4. Tune value → 5. New wrapper/token last`.

---

## Part B — In-Game UI, HUDs, Menus & Playtest Menu (`\`)

Keep game UI distinct from Studio dashboard chrome:
1. **Research-First & Target-Screenshot HUD Reverse-Engineering (Anti-AI-UI-Slop):**
   - Never let a coding model invent an in-game HUD from text alone (produces instantly recognizable AI UI slop).
   - Study genre + locked Art Style games on **`interfaceingame.com`** (`/screenshots/` — 16,662 captures filterable by 21 UI elements like *In game, Inventory, Skill tree, Map, Dialogue, Settings, Game over*; `/games/` — 407 full game flows; `/articles/` — 17 UI Lead interviews & case studies from Ninja Theory, Behaviour, Psyonix, Warhorse) and **`gameuidatabase.com`** *(industry-standard functional screen-type benchmark; blocks raw automated fetch with `403`, so inspect interactively in browser when benchmarking a specific screen)*.
   - Capture a real gameplay frame → paint **3–4 contrasting HUD concepts directly over that screenshot** (prefer **Nano Banana 3**, built-in image gen fallback) → let the streamer pick on **Canvas** or **Game UI** → **reverse-engineer the winner 1:1 into real, dynamic engine UI** (never a static image overlay) → verify **3 live states** (e.g., `ready` / `hit` / `recovered`, plus rotatable 3D item inspection in inventories where fitting).
   - Input glyphs: **PromptFont (SIL OFL)** / **Xelu (CC0)**; UE5 UMG layout/Blueprint round-trip via **`winyunq/UnrealMotionGraphicsMCP`** (`UE5-UMG-MCP`, MIT); tactile zero-file Web HUD/menu sound cues via **`rexa-developer/tiks`** or **`eakbulut/foley`** (MIT).
   - Optional animation: **`GSAP`** (Web game HUDs only—not Part A Studio builders) or **`Rive`** *(Free adds watermark unless paid)*.
   - Larger games (*`bmad-module-game-dev-studio`*): split **`DESIGN.md`** (identity, palette, type, icons) and **`EXPERIENCE.md`** (HUD behavior, inputs, remapping, onboarding, player journeys).
2. **Starter HUD, 3D icons & a11y (`gameaccessibilityguidelines.com`):**
   - Cap first slice to **2–3 essential indicators** (HP, objective/timer, short inventory)—skip text panels and modal tutorial walls.
   - Render 3D item/weapon icons from real models onto a contact sheet with a **`128 px` actual-size strip** along the bottom.
   - Pair color with silhouette + icon + sound; subtitle contrast scrims; input remapping; steady cues when shake/motion is reduced.
3. **Multi-aspect readability & UI Previewer export** *(no OBS overlays)*:
   - Verify crisp readability across `16:9` (Desktop), `21:9` (Ultrawide), `16:10` (Steam Deck / Laptop), `Tablet`, `Portrait`, and `Phone` presets + **Safe Area overlays** (`5% Action`, `10% Title`, `Phone`) + **`Long Labels` stress test**, `tabular-nums` for HP/ammo/scores/timers, 3D interactable rim/outline + near-cursor tooltip, controller + mouse nav, restrained motion, no engine-default gray widgets.
   - Export every screen (`Title`, `HUD`, `Inventory`, `Dialogue/Notepad`, `Shop`, `Pause`, `Victory/Defeat`) + gameplay backdrops
     with **`data-ui-id` / `data-ui-label` / `data-ui-widget`** hierarchy to the **Game UI & HUD Previewer**
     (`Layers`, `↑ Parent / ↓ Child`, inline chat chips, plain-English `Size & Readability`, `2×2 State Matrix`, `X-Ray`, `All matching`). See `references/studio-views.md §1`.
4. **Review gate:** run `§7` on every HUD, menu, and Playtest Menu screenshot before showing the streamer.
