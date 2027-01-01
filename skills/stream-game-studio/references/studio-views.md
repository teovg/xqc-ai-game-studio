# Open Studio Views, Visual Gameplay Loop Builder & Existing-Game Hydration

Pointers: `server.mjs`, launchers, security & `.studio/*.json` contracts → `references/studio-architecture.md`; Playtest Menu (`\`) & E2E → `references/playtest-and-e2e.md`; Fun Audits & 20 mechanics → `references/fun-and-game-design.md`; tokens, motion & visual review blockers → `references/ui-and-game-hud-craft.md`; Blender/VFX/audio/voice pipelines → `references/tools-and-pipelines.md §5`.

## Contents
- [§1 Core Studio Views (All 8 Workspaces)](#1-core-studio-views-all-8-workspaces)
- [§2 Existing-Game Hydration, Upgrade Pass & Entity Dossiers](#2-existing-game-hydration-upgrade-pass--entity-dossiers)

---

## 1. Core Studio Views (All 8 Workspaces)

### Chrome, Onboarding & Shared UX

- **TopBar order (8 workspaces; Main Chat is the GPS)**: `Tasks` → `Canvas` → `Game Bible` → `Assets` → `Game UI` → `Story & Rules` → `Animations` → `Sounds`.
- **Header**: Game Switcher (`projects.json`, dot/count like `4 working` / `2 ready`), `Build Status / Play Latest` pill (`Ready to Play · Build #N` / `Building…` / `Waiting on [Other Game] build`, `Play` / `Bring to Front`, dropdown *"Pause background builds while playing"* → `.studio/play-lock-override.json`), **`Dailies (N)`** cross-tab review reel, Light/Dark toggle, `Tour` pill, `Ask AI` popover (1 box + 2–3 starter prompts), Master Mute indicator, `?` Shortcuts modal, and optional low-disk cleanup banner.
- **Shared Pro Primitives (built-in)**: universal right-click **`<StudioContextMenu>`** across all workspaces (never browser Inspect), unified multi-step **Undo/Redo** (`Ctrl+Z` / `Ctrl+Shift+Z`), global **`Ctrl+V`** screenshot routing, unified keyboard review triage (**`A`** approve · **`R`** request change · **`←/→`** next · **`Space`** Quick-Look), **Custom Rebindable Keyboard Shortcuts** (`?` modal w/ search, collision guard & reset), **Design Version History & Selective Cherry-Pick Restore** (`Ctrl+K` → save milestones, diff rules/queue, restore selected items w/ automatic `"Before restore"` backup & portable backup JSON), **Persistent Global Mini-Audio Bar** (music keeps playing across tab switches), **PureRef Floating Reference Pin** (opacity + grayscale + flip + color palette extractor), **`<ScrubNumberInput>`** drag-to-value numbers, URL sync (`?game&tab&item`) + `sessionStorage` draft persistence, and double-click `ResizeHandle` reset.
- **Plain creator English**: omit `Lab b*`, tri/poly counts, `UVs`, `draw calls`, `GPU ms`, `Retopo`, `TSR`, `"WCAG"`, `"Box-Model"`, `"LUFS"`, `"1080p stream"`, and `"Twitch 720p"` from visible Studio UI; run checks silently and show outcomes (`"Easy to read"`, `"Balanced volume"`). Low-text cards: visual + short name + 1–2 pills.
- **Navigation & drops**: `Ctrl+K` Quick-Jump (all 8 tabs + Raycast-style `>` actions); drop label `"Drop images, videos, GIFs, or files here"`; drag cards straight onto the TopBar `Queue` pill; one collapsible left sidebar (`Search` → `Scenes / Places` → `Categories`) per dense tab.
- **Selection Prompt Card & Drawing Dock**: click / `Shift+Click` / marquee opens the same top-right card (clear of Minimap/Zoom): inline removable media chips + Lightbox (`Esc`, video, zoom/pan, Pin floating ref, Extract Colors), drag-and-drop media, `↑` prompt history, `@` mentions, zero-loss per-asset draft persistence, `Ctrl+Enter` send, `"Add to Review Queue"`, `"Revert to previous version"`.
  Bottom-edge Drawing Dock: `Freehand | Circle | Rect | Arrow | Pin`, step-by-step `Undo (Ctrl+Z)` / `Redo (Ctrl+Shift+Z)`, `Clear all`, 2D fallback without `.glb`. No rigid preset tweak buttons.
- **Inbox, Toast & Docked Queue**: `"N waiting"` or `I` opens 1-by-1 Review Inbox Stepper (`←/→`, `A` Approve, `R` Tweak, `S` Snooze, `O` Open); top-center 5 s `Undo (Ctrl+Z)` toast.
  `Queue` slides a push-aside right panel (no blur): `History`, Active Work mini Kanban + `Open Kanban`, Pending Items (`56px` thumbs, drag reorder, right-click menu, `Ctrl+V` paste, `Duplicate / Split / Delete`, `Open in Tab ↗`, Export `.md`), plain `In-Game Notes` + dynamic category pills, primary **`"Send Queue to AI"`** + compact `Copy` fallback (no `[STUDIO_QUEUE ...]`, `rev=N`, paths, or `-14 LUFS` in UI), backed automatically by live `.studio/review-queue.json` sync.
- **Last Session Recap**: collapsible card backed by `.studio/last-session.json` (`lastVerifiedAction`, `knownDefect`, `nextSingleChange`, 2–3 `"Pick up here"` buttons).

### Kanban + Pixel Studio Floor

- **Kanban & Detail Drawer**: `Queued` → `In Progress` → `Ready for Review` → `Done`; cards show title, status pill, worker count.
  Right-to-left Detail Drawer: agents/avatars, plain steps, elapsed heads-up (~15–20+ min) + `"Copy 'Wrap up & checkpoint'"`, First-Frame Hype WIP, inline preview + `Open in [Tab] →`, `Target vs Engine (Pass N)` diffs (`Persistent ∞`), and Proof Cards (`github.com/saturadev/satura-space`, `saturaspace.com/docs/handles-and-reports`, `▶ Watch Before` / `▶ Watch After`).
  Dockable; no PC telemetry widget; notify only when outside Kanban.
- **Pixel Studio Floor** (resizable bottom split + pop-out/collapse; Canvas 2D + A*, paused when hidden, silent default + chime toggle, ~0% GPU):
  - Engines: `github.com/pixel-agents-hq/pixel-agents` (MIT), `github.com/GreenSheep01201/claw-empire` (Apache-2.0), `github.com/paulrobello/claude-office` (MIT), `github.com/W17ant/Claude-Office` (MIT), `github.com/pixtuoid/pixtuoid` (MIT), `github.com/teknium1/hermes-pixel-office`, `github.com/YehudaLevi/pixelagents` (MIT), `marketplace.visualstudio.com/items?itemName=bulletproof-sh.ctrl`.
  - **6 rooms**: (1) **Boss Office / CEO Stream Room** (ref `youtube.com/watch?v=1VHei8FPlmQ` — white walls, black-marble white-veined wall, unmade gray/white bed + pale-green crocodile plushie, white diamond rug, 2 collage posters, white double closet door, white curtains, L-shaped black desk + monitors/boom-arm mic/cups/chair, Trophy Wall);
    (2) Engineering Bay, (3) 3D & Art Workshop, (4) Animation & Audio Booth, (5) QA & Conference Room, (6) Coffee / Break Lounge.
  - **Real tool-driven states**: lobby walk-in, typing (edits), blueprints (audit/search), green monitor flicker (builds/E2E), web icon (refs), confetti (done), coffee/`Zzz` (5 min idle), Boss door `!` bubble + `"N waiting!"`. Hover highlights workers; click opens drawer; optional seasonal decor off/subtle.
  - **Screen-face bots**: white/teal chassis (`01`, `02`…) with provider/role logo face (`x.com/coco_not_01/status/2131891963024846960`); 1-click rename + drag-and-drop emote saved in `.studio/uploads/` (warn before File Picker on camera).
  - **CEO avatar**: corporate suit (`reddit.com/r/xqcow/comments/r15vuj/i_made_2_xqcs_in_my_pixel_art_style/` + `x.com/coco_not_01/status/2131891963024846960`: dark eyes, rosy cheeks/nose, stubble, parted blonde/dark-roots hair, black/red headset; customizable face).

### Assets, 3D Inspector & UI/HUD Previewer

- **Gallery**: Hover-Scrub 360° spritesheet (8–12 angles), `Space` Quick-Look + `←/→` keeping angle, marquee multi-select → `Compare (2–4)` at `1.7m` scale, **`2D → 3D`** local converter (0 VRAM palette-snapped pixel PNG & merged-run textured 3D Relief `.glb`), visual **`Where Used`** reference viewer (scenes, Story steps, Bible docs, anims, sounds), Shared Modular Asset Bank (`SM.<Name>`), color/star filters, `What's New` strip, `Redesign Look`, inline Auto-QA contact sheet, 3-column technique cards, `AI Pick` sub-parts.
- **3D Inspector**:
  - Optional `Edit in Humanoit ↗` (`http://localhost:5848/editor`) shown **ONLY on `entityKind === 'character'`** (not bundled in `studio-template/`).
  - Scalable Version Dropdown; Compare bar (Side-by-Side synced orbit, 3D Split Wipe, Ghost Overlay, `Hold: Old (B)`, `Y=0` floor, `Set as Active`).
  - Anti-Lost-Camera (`OrbitControls.enablePan = true`, double-click part focuses pivot, empty double-click or **`Shift+R` / `Home`** resets camera so **`R`** stays dedicated to Request Change; presets `1–6`, turntable `T` + speed); **FOV scrub slider** (`20°–75°`); **numbered 3D world-space annotations (`1, 2, 3`)** with fly-to; plain-English `Surface` & diagnostic toggles (`Base Color | Surface Detail | Shine | Metal | UV Checker | MatCap | Wire+Shaded | Bounding Box`); BG tone switcher; Markup Auto-Lock fly-to + `Retry` error card.
  - Collapsible searchable `Parts` tree w/ right-click menu + 3D silhouette outline (`Select Part`), `Focus Region`, 6-view capture inserting inline chips.
- **UI & HUD Previewer**:
  - Screens (`Title`, `HUD`, `Inventory`, `Dialogue`, `Shop`, `Pause`, `Victory/Game Over`) over real captures; `Target vs Live` curtain compare; **2×2 State Matrix** (`Normal | Low HP | Boss | Gamepad`); **9-Point Anchor Snap Grid** + **Visual Shared Style Cards**; live triggers (`Take Hit`, `Heal`, `Spend Gold`, `Cooldown`, `Alert`, honoring `prefers-reduced-motion`); **`Safe Area & Responsive`** (`Full HD`, `Ultrawide`, `Steam Deck`, `Tablet`, `Portrait`, `Phone` + `5% Action / 10% Title / Phone` safe frames + `Long Labels`); `A-/A+`; magnetic snapping + `Alt+Hover` redlines + Undo/Redo.
  - Semantic `data-ui-id`/`label`/`widget` tree powers Smart Picker (`Component`/`Deep`, stepping, multi-select, right-click menu, chips); plain-English `Size & Readability` (`Easy to read`, numeric contrast in hover tooltip only), `X-Ray Borders`, SVG `Vision Simulator`, `All matching` vs `This screen`.
- **Silent forensics**: `Highlight Changes` toggle (`github.com/theisegoria/game-development-studio`, `github.com/WrayMark/GATalk`); shader/silhouette checks run silently.

### Dynamic Obsidian Game Bible Vault (`docs/game-bible/*.md`)

Scale doc count dynamically to the actual game (2–3 arcade; 8–12+ RPG/survival)—never fix a count. Clickable `[[WikiLinks]]` (decode `&amp;`), `← Back`, automatic `Referenced in (N)` backlinks, `+ New Doc`, and `+ Link Doc` picker.

| Page | When Included | Scope |
|---|---|---|
| `overview.md` | Always | Pitch, audience, 3 Design Pillars, `30s/5m/session` loop, first-60s, top 3 risks + cheapest tests, dated decisions, built/missing/broken |
| `look-and-sound.md` | Visuals start | Plain style + target image, Color Law, lighting arc, silhouettes, neutral flat-light turnarounds, audio/silence, provenance |
| `ux-and-controls.md` | UI/input matters | Control feel, HUD hierarchy, onboarding, fail recovery, accessibility (BMad `EXPERIENCE.md`) |
| `world-and-scenes.md` | Multi-area | Orienting landmark + how each area changes play |
| `story-and-cast.md` | Narrative/cast | Told vs true story, beat spine, per-character want/wound/voice/role |
| `systems/<name>.md` | Per core system | Numbers, "what it must feel like", "what it must NEVER do" |

Sources: `ndragun92/gamedev-craft`, `bmad-code-org/bmad-module-game-dev-studio`, `Donchitos/Claude-Code-Game-Studios`, `AlterLab_GameForge`.

- **Existing games**: Reverse-Document existing vs planned vs contradictions (ask user on conflicts) + Fresh-Agent Clarity Check from `overview.md` alone.
- **Two-way sync with Story & Rules, Canvas & Studio**: treat **Game Bible** (`docs/game-bible/*.md`) and **Story & Rules** (`.studio/story-rules.json`) as **two synchronized views of the same living game**. Whenever ideas/assets lock on **Canvas** (`✦ Done:`)—or gameplay-loop steps, node details, or rules are added/edited in **Story & Rules**—automatically update or append the matching vault doc (`overview.md`, `story-and-cast.md`, `look-and-sound.md`, `world-and-scenes.md`, `systems/<name>.md`, or a new `[[WikiLink]]` doc). Equally, edits made in **Game Bible** flow back into the linked loop node's `summary`/`details[]`/`bibleExcerpt` so neither view ever drifts out of sync.
- **Visual-first & dynamic (never text walls)**: embed real **images, 3D model turntables/previews, object/character thumbnails, short clips, color swatches, inline audio players, and interactive cards** from `.studio/previews/` directly inside each doc (prefer `Nano Banana 3` for high-impact unrendered hero embeds; built-in fallback).
- **Visual Concept Map (`Doc | Map | Index`), Tree, Splits, Sync & Value Links**: provide hierarchical **Doc Tree** (`+ Sub-page`, `#Tag` filter), **`Map`** (pan/zoom `[[WikiLinks]]` graph), **`Index`** (filterable status table), **Split Right / Split Down** panes (w/ `Preview` / `</> MD` toggle), **`Human-only`** privacy flag (excluded from AI context & exports), **`.gamestudio/game-bible/*.md` Sync** with conflict resolver, **Linked Design Values & Formulas (`A - B`) + Engine Drift Check (`studio-values-1`)**, `![[doc]]` transclusion, `"What changed"` diff, `Ctrl+V` paste, and Export `.md`.
- **Docked drawer & chat**: resizable right-to-left drawer with Vault Docs strip + doc pills + toggleable `Index` (Docs + outline). Hide `View on Canvas ↗` when `currentTab === 'canvas'`. AI Direction Chat is minimizable in Full Page and **collapsed by default in Docked mode** (`✦ AI Direction · Open Chat ▴`), auto-opening on **`” Cite`**.
- **WYSIWYG & Cite**: edit headings, formatting, lists, tables, `[[WikiLinks]]`, media directly (saves `docs/game-bible/<slug>.md`). Highlight → `” Cite` → `[Doc Title · Section]` chip; edge tick-rail jumps sections.
- **Bookmarks & Decision Cards**: `Jump to Moment` cards fast-boot bosses/zones (`x.com/addyosmani/status/2132737146096353512`).
  - `Pick & Tune` cards: max 5 open, Ceiling vs Floor, 2–4 previews or cumulative layer toggles, 2–4 sliders, `"Add Choice to Queue"` + `"Copy as Prompt"`.
  - On-demand `Safe AAA Upgrades` (5–8 toggles w/ PC-cost) and `Try Feel Tricks` (3–4 3D micro-demos; `kevintngo.github.io/game-dev-guide/`).

### Thariq Canvas (Exact 1:1 Anatomy)

Infinite per-game multi-board whiteboard (`x.com/trq212/status/2122438328079524159`; `Sketch a Level` from `kevintngo.github.io/game-dev-guide/guides/the-last-lantern/`):

- **Purpose & discipline**: Canvas is the **pre-build visual ideation board** (characters, creatures, bosses, worlds, lighting moods, vehicles, HUD styles, `Sketch a Level`) used *before* spending engine/3D time—not a final asset dump (`Assets`) or long GDD (`Game Bible`). Create 1 tidy board per topic/character/scene proactively and promote locked winners (`✦ Done:`) to `Game Bible` and `Assets`.
- **Layout**: collapsible left Boards/Folders sidebar (`+ New Board`, chat creates boards proactively); warm dot-grid paper (`#f5f4ef` Light); frameless tiles w/ `✦ caption` (incl. looping `✦ PLAYING` sprites); pink handwritten human notes (`#e11d74` border); soft-lavender `✦` AI cards; `1.5px` solid indigo curved top-to-bottom arrows.
- **Direct live sync & inline `Ask AI`**: auto-saves to `.studio/canvas.json` (`● Live`). ALL AI iteration flows naturally from the streamer's **pink note** (`✦ Ask AI` / `Ctrl+Enter` in its bottom-right corner) or a Main Chat prompt—never extra artificial "Branch" buttons—reading that note + Picks (`✓`), Cross-outs (`✕`), drawn marks, and connected cards. When wired live, `✦ Ask AI` dispatches immediately via `POST /api/queue/send` (`mode: "canvas-iterate"`, replacing the template's mock `isIterationPreview` card with a live generating state); Astra saves generated images/sprites to `.studio/previews/canvas/` and patches `.studio/canvas.json` so the lavender readback, option row, `Risk:` cards, sprites, and arrows appear live via SSE without reload.
- **5-part Thariq loop (prompt-driven, `jinnfighter` flow)**: adapt every round to what the pink note actually asks for (prefer `Nano Banana 3` for concepts, greybox repaints & HUD mockups; built-in fallback)—(1) pull or build whatever grounding fits that prompt (*e.g.* real-world/historical refs for folklore or real places, real-game screenshots for mood, or straight to rough silhouettes/layouts/sketches for original ideas), placing refs in `.studio/previews/refs/` when used alongside `✦ the game's look` anchor + roster strip; (2) a frameless horizontal row of contrasting visual options (1 change each, `· locked` / `(rough)`);
  (3) optional per-option lavender **`Risk:`** / trade-off cards; (4) honest `My read:` + numbered `Questions:` admitting glitches; (5) after the streamer's `✓`/`✕` + next pink note, refined rows, live `✦ PLAYING · <move>` loops, `Try A / Try B`, and closing lavender **`Done:`** card.
- **Left dock, PureRef tools & Quick-Add**: draggable vertical left tool dock (double-click grip snaps left); zoom-to-cursor (`Ctrl+Wheel`), click-to-pan minimap, Smart Guides + Align/Distribute/`Match Height`/`Pack Tight`, **Grayscale check (`G`)**, **Laser Pointer (`K`, fades in 1.5 s)**, **Auto Color Palette swatches**, **Quick Stamps**, grouped draggable Sections (`Ctrl+G`), `Ctrl+D` duplicate, Lock (`Shift+L`), Export PNG/JSON, and click empty canvas → Quick-Add (`Pink Note`, `Upload Media`, `Idea Card`). Hover any card → `+` connectors. `Space+Drag` or middle-click pans, multi-step `Undo`/`Redo` reverts all edits. Bottom-right Minimap + zoom pill; `canvasZones` bookmarks + `Fit All` (`Shift+1`) + `Jump to Open Marks`.
- **Teaching xQc (first-use coaching)**: the first time you seed/open a board (or when the streamer pitches a character/look in chat), explain the loop in 2 plain sentences in Main Chat (*"I put a few visual options on **Canvas** — click **✓** on what works, **✕** on what's off, drop a **pink note** with what you'd change and hit **✦ Ask AI** [or tell me here] for the next round"*) and mention the **`How Thariq from OpenAI uses Canvas`** clip.
- **`How Thariq from OpenAI uses Canvas` modal**: ONLY the YouTube iframe for `https://youtu.be/XQNxOS3xkVA?t=20245` (`https://www.youtube-nocookie.com/embed/XQNxOS3xkVA?start=20245`).
- **`Sketch a Level` & Spatial Prop-Drop**: nested sub-boards (`+ Sub-board`), 5 flat-color brushes (`Path`, `Water`, `Spawn`, `Build Spot`, `Boss/Goal`) + `Show Gameplay Overlay`, **drop props + freehand sketches + pasted ref images (`Ctrl+V`) where every drawing, beat (`1 → 2 → 3`), or image carries a plain-English AI context note explaining what it means** → 1-click **`AI Naturalize`** or **`Generate 3 Playable Variants`** (`playtest-and-e2e.md §2`).
- **Stay in Studio**: never open Google Slides/Docs/Drive or use Computer Use on Obsidian/Excalidraw for boards when Canvas and Story & Rules update live via `.studio/*.json` + SSE.

### Clean Sounds Lab

Game audio only (normalized `-14 LUFS` / `-6 dB`, shown in plain English as `"Balanced volume"`): real decoded Web Audio waveforms with click-to-scrub & A–B drag-region loop (`L`, `Insert [0.4s–1.1s]`), `Space`/hover audition, **Live FX filters** (`Dry | Cave | Radio | Underwater | Far`), **Peak LED + `Wave | Spectrum`**, **Trim/Fade-In/Out handles**, `Reverse`, Pitch/Speed preview + **`Test Rapid Fire (5×)` (`F`)** & **FMOD Round-Robin `Randomize Takes`**, `Play over game music` w/ balance slider, `Flip v1↔v2`, `⭐` shortlist (`S`), drag-drop `.mp3/.wav/.ogg`, persistent **Global Mini-Audio Bar** across tabs, and right-click triage (`A`/`R`).
AI handles DMCA-safe Foley sourcing and voice-changer/TTS pipelines behind the scenes (`references/tools-and-pipelines.md §5`).

### Story & Rules / Visual Gameplay Loop Builder (Replaces Obsidian / Excalidraw / MS Paint)

- **Visual budget & existing-game hydration**: keep the root board to **6–10 crisp cards** and push deeper step flows into **nested sub-boards with Breadcrumbs** (`Core Loop › Highway Stop › Ambush`, `← Up one level`) so overview shots stay crystal-clear on Twitch. On existing games, **DO auto-hydrate** the real gameplay loop grounded only in what exists (no speculative filler). Iterate by chat/voice or inline feedback + `Build this step → Queue` (`action: "build-step"`, `Idea / Building / In Game` status badges), with multi-step Undo/Redo.
- **6 Core Visual Flow Features**: (1) **editable labels directly on SVG arrows**, (2) **`Ctrl+V` screenshot paste + draggable Group Zones (`Ctrl+G`)**, (3) **nested sub-boards with breadcrumbs**, (4) **clickable real `@entity` chips** (`@Hero`, `▶ audio` w/ inline playback & `@` autocomplete), (5) **production status badges + `Build this step → Queue`**, (6) **keyboard triage (`A`/`R`/`←/→`)**, amber `⚠` orphan/dead-end flags, and `Keep as-is` lock.
- **Zero-text-wall cards & smart visual sourcing (*NO Nano Banana 3 waste, NO MS Paint*)**: uniform visual cards sourced from (1) real game screenshots, (2) existing item icons / 3D→2D renders, (3) clean inline SVGs, or (4) built-in AI image gen. Never spend Nano Banana 3 on tiny node icons; never open MS Paint.
- **Loop geometry, retractable unfold, live Bible sync, Fun Audit & Resource Sim**: ring/diamond layouts (`Clean | Straight | Curved`, `Bold` attached arrows), `Space+Drag`/middle-click pan, zoom-to-cursor, marquee, inline `Details ▾` peek + right Inspector w/ manual edits synced **two-way** with `docs/game-bible/*.md`. When a loop feels flat or autopilot, run the **5-Level Loop + 4 Keys Fun Audit & 20 Mechanics check** (`references/fun-and-game-design.md §1–§2`). In **`▶ Play from here`**, track optional **live resource/economy counters** (`Oil`, `Gold`, `Key`) + path coverage highlight + Export PNG/JSON.
- **`When → Then` Mechanics & `Impact Recipe ▶`**: hit-pause/shake/flash controls + `Jump in Game (\)`.

### Animation & Mocap Lab (`Body` / `Face & Body (GNM)` / `Video → 3D`)

Refs: `x.com/trq212/status/2105849295580889208`, `github.com/Kelpekk/Juicee`, `canitcode/video2rig`, `google/GNM`. Include vertical timeline resizer (`↕`).

- **Playback & SyncSketch Review**: unified keyboard handler (`Space`/`K` play, `J`/`L` shuttle, `,`/`.` & `←/→` ±1f, `Shift` ±5f, `[`/`]` Loop A–B, `↑/↓` prev/next move, `M` bookmark, `H` flip horizontal, `A` approve, `R` focus direction); real **`60/30/18/12 FPS`**, **`2×2 All Views`**, **Onion Skin (`±1/±2/±3`)**, **`Check Loop Seam`**, **Frame-Anchored Grease Pencil** (w/ ghosted `Hold ±2f` + Undo/Redo), **Animation Event / Notify Track** (`🔊 SFX`, `✨ VFX`, `⚔️ Hitbox`, `📳 Shake`, `🦶 Footstep`), and **Motion Arc / Trajectory + Center of Mass** overlay.
- **`Body` (Zero-Suit Webcam)**: real `getUserMedia` (tracks always stopped on stop/unmount; honest message + MP4/WebM dropzone if OBS holds webcam). 4 synced views (`Video + Skeleton`, `3D Stickman`, `Clay Mannequin`, `Game Character`), toggles (`In-Place` w/ root-motion floor scroll when OFF, `Mirror L↔R`, `Firm Feet`, Hand `Relaxed | Fist | Holding Prop`, `Natural | Snappy | Anime`).
- **`Face & Body (GNM)`**: **Google GNM** (`Head` 68 OpenXR expressions + `Body` 88-joint Apache-2.0) or **Meta `SAM 3D Body`** (commercial-safe).
- **`Video → 3D` (`video2rig`)**: 2 angles or start-frame render → **Seedance / Kling 4.5 / Muse Video 2 / Veo** → `canitcode/video2rig` (DINOv2 Blender Action `.glb`/`.fbx`).

### Proactively Invented Custom Tools

On recurring friction, offer a 1-line micro-tool in `.studio/custom-tabs/<tool>/` or inside `\` (stripped on ship). Examples: (A) Balance & Combat-Sim (`x.com/trq212/status/2017024445244924382`, `2052809885763747935`, `github.com/ThariqS/html-effectiveness`); (B) Death & Rage-Quit Heatmap (`github.com/glitchless-gg/glitchless`).

---

## 2. Existing-Game Hydration, Upgrade Pass & Entity Dossiers

Before the first `OPEN_STUDIO` handoff, hydrate **every** Studio tab (Canvas boards + screenshots + `✦` cards, dynamic Game Bible + `[[WikiLinks]]`, Assets, Animations, Game UI, Story & Rules visual gameplay loop grounded in the real game, Sounds, Tasks) — skip flat dumps of raw names (`SM_Prop_43`, `Anim_19`, `SFX_08`).

- **`.studio/art-standard.md` Upgrade Pass**: explain in chat why unified art direction, lookup-first graphics (`TexelAtlas`/`Blueprint Bin`; `references/world-craft-and-assets.md §1–§2`), modular models/pivots, clean animations (`GNM`/handcraft), sharp UI, and real SFX + voice elevate the game.
  Back up first; start with **1 pilot scene/character (`v1` vs `v2`, 1-click revertible)** and give the user one thing to browse/play while waiting.
- **Axis 1 (`zones[]`)**: discover real scenes (e.g., `House 60s Prep`, `Highway Car Escape`, `Gas Station Stop`; `Main Office Hallway`, `Flooded Room`, `Basement`; `Cargo Bay Court`, `Locker Room`).
  Tag characters, vehicles, roads, foliage/backdrop, props, lighting, ambience/SFX, and scene UI with `zoneIds[]`; shared items use `zone-shared`.
- **Axis 2 (Entity Dossiers)**: `entityKind` + `linkedAnimations[]` + `linkedSounds[]` wire 4 sub-tabs:
  `1. Model / Look` (`Textured` vs `Flat Clay`, Version Dropdown, `Model Parts`, outline, 6-view chips) · `2. Animations` (entity-only + `Textured`/`Flat Clay`) · `3. Sounds & Voice / Narration` (`Space` audition) · `4. Same Scene` (sibling vehicle, road, backdrop, UI).

| Engine | Scenes (`zones[]`) | Entity Links (`linkedAnimations[]` / `linkedSounds[]`) |
|---|---|---|
| UE5 | `.umap` levels, sublevels, World Partition | `SkeletalMesh`/BP → `AnimBlueprint`/`AnimMontage`/`AnimSequence`, `SoundCue`/`MetaSound`/`DialogueWave`; tag `StaticMeshActors`, `WidgetBlueprints` |
| Unity | `.unity` scenes | Prefab → `AnimatorController`/`AnimationClip`, `AudioSource`/`AudioClip`; tag props/canvas |
| Godot 4 | `.tscn` scenes | `AnimationPlayer`/`AnimationTree`, `AudioStreamPlayer*`; tag `MeshInstance3D`/`StaticBody3D`/UI |
| Web/Three.js | Level/scene modules | GLB clips, state machines, audio registry, props/backdrops/HUD |

Optional zero-dependency **Engine Companion Kits** live in `studio-template/engines/` (Godot 4 `studio_values` Undo/Redo importer + `StudioCue.gd`, Unity 6 `StudioCapture.cs` + SHA-256 `StudioImport.cs`, UE5 `studio_capture.py` + `import_studio.py`, Web `studioCuePlayer.mjs`) — copy only what the active engine uses.

Verify real references — never fabricate links.
