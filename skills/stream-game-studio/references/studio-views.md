# Open Studio Views, Visual Gameplay Loop Builder & Existing-Game Hydration

Pointers: `server.mjs`, launchers, security & `.studio/*.json` contracts → `references/studio-architecture.md`; Playtest Menu (`\`) & E2E → `references/playtest-and-e2e.md`; tokens, motion & visual review blockers → `references/ui-and-game-hud-craft.md`; Blender/VFX/audio/voice pipelines → `references/tools-and-pipelines.md §5`.

## Contents
- [§1 Core Studio Views (All 8 Workspaces)](#1-core-studio-views-all-8-workspaces)
- [§2 Existing-Game Hydration, Upgrade Pass & Entity Dossiers](#2-existing-game-hydration-upgrade-pass--entity-dossiers)

---

## 1. Core Studio Views (All 8 Workspaces)

### Chrome, Onboarding & Shared UX

- **TopBar order (8 workspaces; Main Chat is the GPS)**: `Tasks` → `Canvas` → `Game Bible` → `Assets` → `Game UI` → `Story & Rules` → `Animations` → `Sounds`.
- **Header**: Game Switcher (`projects.json`, dot/count like `4 working` / `2 ready`), `Build Status / Play Latest` pill (`Ready to Play · Build #N` / `Building…` / `Waiting on [Other Game] build`, `Play` / `Bring to Front`, dropdown *"Pause background builds while playing"* → `.studio/play-lock-override.json`).
  Include Light/Dark toggle, `Tour` pill, `Ask Codex` popover (1 box + 2–3 starter prompts), local Volume/Mute inside Sounds Lab/players, and optional low-disk cleanup banner.
- **Onboarding**: First-Open Welcome Modal lists the 8 workspaces, shortcuts (`Ctrl+K`, `Shift+Click`, `Ctrl+Z`, `\`, `Shift+\`), and reminds users chat-requested Studio upgrades persist across all games (`Esc` closes). Each module has a dismissible 2–3 step first-visit tour (`Tour` re-opens).
- **Live sync & H+V resizers**: WebSocket/SSE updates live (no browser refresh). Draggable splitters with visible grips (`cursor-col-resize` / `cursor-row-resize`) on sidebars, right chat, docked Queue, dockable Game Bible, **Kanban ↔ Pixel Studio Floor**, and **Animations 3D Viewport ↔ Timeline/Speed Curve**. Category folders expand independently.
- **Plain creator English**: omit `Lab b*`, tri/poly counts, `UVs`, `draw calls`, `GPU ms`, `Retopo`, `TSR`, `"1080p Stream Readability"`, and `"Twitch 720p"` from Studio UI; run checks silently and show outcomes (`"Warmer lantern light"`). Low-text cards: visual + short name + 1–2 pills.
- **Navigation & drops**: `Ctrl+K` Quick-Jump; drop label `"Drop images, videos, GIFs, or files here"`; one collapsible left sidebar (`Search` → `Scenes / Places` → `Categories`) per dense tab (no duplicate top category bar).
- **Selection Prompt Card & Drawing Dock**: click / `Shift+Click` / marquee opens the same top-right card (clear of Minimap/Zoom): inline removable media chips + Lightbox (`Esc`), drag-and-drop media, zero-loss per-asset draft persistence, `"Add to Review Queue"`, `"Revert to previous version"`.
  Bottom-edge Drawing Dock: `Freehand | Circle | Rect | Arrow | Pin`, step-by-step `Undo (Ctrl+Z)`, `Clear all`, 2D fallback without `.glb`. No rigid preset tweak buttons.
- **Inbox, Toast & Docked Queue**: `"N waiting"` opens 1-by-1 Review Inbox Stepper (`←/→`, Approve/Tweak/Next); top-center 5 s `Undo (Ctrl+Z)` toast.
  `Queue` slides a push-aside right panel (no blur): `History`, Active Work mini Kanban + `Open Kanban`, Pending Items (`56px` thumbs, reorder, `Duplicate / Split / Delete`), plain `In-Game Notes` + dynamic category pills, primary **`"Send Queue to Codex"`** + compact `Copy` fallback (no `[STUDIO_QUEUE ...]`, `rev=N`, paths, or `-14 LUFS` in UI), backed automatically by live `.studio/review-queue.json` sync.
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

- **Gallery**: Hover-Scrub 360° spritesheet (8–12 angles), `Space` Quick-Look + `←/→` keeping angle, marquee multi-select → `Compare (2–4)` at `1.7m` scale, Shared Modular Asset Bank (`SM.<Name>` zone/category tags so parallel agents reuse props), moodboard (`.studio/previews/refs/`), `Redesign Look` (6–8 refs + 2–3 repaints), inline Auto-QA contact sheet, 3-column technique cards, `AI Pick` sub-parts, `What's New` strip.
- **3D Inspector**:
  - Optional `Edit in Humanoit ↗` (`http://localhost:5848/editor`, external app default; our own Studio Hub & web games always bind `127.0.0.1`) for MIT [Humanoit](https://github.com/azakhary/humanoit) (exports `.glb` to `assets/characters/`, not bundled in `studio-template/`).
  - Scalable Version Dropdown; Compare bar (Side-by-Side synced orbit + mirror pointer, 3D Split Wipe, Ghost Overlay, `Hold: Old (B)`, `Y=0` floor, `Set as Active`).
  - Anti-Lost-Camera (double-click part re-centers pivot; background or `R` resets); `Studio | Day | Night` + `Alt+Drag` light; Markup Auto-Lock saving `{ cameraPos, target, lighting }` for fly-to.
  - Collapsible searchable `Parts` tree + geometry-conforming 3D silhouette outline (`Select Part`), `Focus Region` box, 6-view capture (`Front/Back/Left/Right/Top/3/4`) inserting inline chips (`selectedParts: { meshName, zoneLabel, bounds3D }`).
- **UI & HUD Previewer**:
  - Screens (`Title`, `In-Game HUD`, `Inventory/Backpack`, `Dialogue/Notepad`, `Shop`, `Pause`, `Victory/Game Over`) over real screenshots; `Target HUD Mockup vs Live Engine HUD` compare (`ready/hit/recovered`); `Night/Day/Dark`, states (`Normal/Low/Boss/Gamepad`), Style Variants + swipe, `A-/A+`, drag-to-reposition ghost.
  - Semantic `data-ui-id` / `data-ui-label` / `data-ui-widget` tree powers Smart Picker: `Component` / `Deep` (`Ctrl`), stepping (`↑/↓`, `[/]`, `Alt+Wheel`, header buttons), multi-select (`Shift+Click` / `+` in `Layers`, numbered orange outlines), `Screens | Layers`, clickable inline chips (silent `selectedUiElements[]`).
  - `Tools` popover (`Box-Model + WCAG` `W×H`/padding/AA-AAA/`<44px`, `X-Ray Borders`, SVG `Vision Simulator`); `Apply to: All matching` (`global_consistent`) vs `This screen`. Freehand `Draw` collapsed fallback.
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
- **Visual Concept Map (`Doc | Map`) & Astra innovation**: provide a **`Map`** view alongside `Doc` where every vault doc renders as a visual thumbnail card connected by live `[[WikiLinks]]` (hover highlights links, click opens the doc)—and proactively invent richer dynamic views (inline 3D previews, character/world relation graphs, timelines, zone filters) saved to `~/.stream-game-studio/app/`.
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
- **Left dock & Quick-Add**: draggable vertical left tool dock (double-click grip snaps left); click empty canvas → Quick-Add (`Pink Note`, `Upload Media`, `Idea Card`).
  Hover any card → `+` connectors (`Pink Note`, `Upload Media` — adding a connected pink note ready for `✦ Ask AI`). `Space+Drag` pans the board and `Undo (Ctrl+Z)` reverts drawn marks step-by-step. Bottom-right Minimap + zoom pill; `canvasZones` bookmarks + `Fit All` + `Jump to Open Marks`.
- **Teaching xQc (first-use coaching)**: the first time you seed/open a board (or when the streamer pitches a character/look in chat), explain the loop in 2 plain sentences in Main Chat (*"I put a few visual options on **Canvas** — click **✓** on what works, **✕** on what's off, drop a **pink note** with what you'd change and hit **✦ Ask AI** [or tell me here] for the next round"*) and mention the **`How Thariq from OpenAI uses Canvas`** clip.
- **`How Thariq from OpenAI uses Canvas` modal**: ONLY the YouTube iframe for `https://youtu.be/XQNxOS3xkVA?t=20245` (`https://www.youtube-nocookie.com/embed/XQNxOS3xkVA?start=20245`).
- **`Sketch a Level`**: 5 flat-color brushes (`Path`, `Water`, `Spawn`, `Build Spot`, `Boss/Goal`) + `Show Gameplay Overlay`.
- **Stay in Studio**: never open Google Slides/Docs/Drive or use Computer Use on Obsidian/Excalidraw for boards when Canvas and Story & Rules update live via `.studio/*.json` + SSE.

### Clean Sounds Lab

Game audio only (normalized `-14 LUFS` / `-6 dB`): `Space`/hover single-stream audition, waveform drag-region loop + attach chip, `Play over game music` A/B mix, `⭐` shortlist, where-used clip, `"Make another version"`, and feedback tags/notes.
AI handles DMCA-safe Foley sourcing and voice-changer/TTS pipelines behind the scenes (`references/tools-and-pipelines.md §5`).

### Story & Rules / Visual Gameplay Loop Builder (Replaces Obsidian / Excalidraw / MS Paint)

- **Existing-game hydration vs. anti-bloat**: on an existing game, **DO auto-hydrate** the real gameplay loop and real story beats right away inside `Story & Rules` so the streamer sees their actual game visually on first open—strictly grounded in what exists in the project (NEVER pad with 15–18 speculative text-only filler beats or ugly thin wireframe doodles). After hydration (or on a blank board), the streamer iterates naturally **by voice in Codex OR via direct inline feedback right inside `Story & Rules`** (node Direction Card or **`Loop Feedback`** button for whole-loop notes/screenshots queued under `tab: "systems"`), or hits Undo-safe **`Clear`** (`Ctrl+Z`) without ever touching game files.
- **Zero-text-wall cards & smart visual sourcing (*NO Nano Banana 3 waste, NO MS Paint*)**: *"if you have to read, you already lost me"* — every node is a uniform-size visual card (bold image/icon + short label, 1–2 word subtitle). Populate node visuals using cheap, game-grounded sources ONLY:
  1. Real **game screenshots** / live playtest captures (including *"screenshot this for step N"* while playing),
  2. Existing **game item icons** or quick **3D-model-to-2D renders** of real project assets,
  3. Clean **Astra-authored inline SVGs** (uniform crisp icons on a clean backdrop), or
  4. Built-in Astra image gen.
  **NEVER waste Nano Banana 3 on tiny storyboard/gameplay-loop node icons** (reserve it for Canvas concepts, Game Bible hero visuals, Target Screenshots, greybox repaints, HUD mockups, turnarounds, and VFX keyframes). **NEVER open MS Paint** to hand-draw icons.
- **Loop geometry, bold attached arrows & `Fit All`**: lay out repeating gameplay loops as actual visual **circles/rings** with the loop title/anchor above the ring, and branching sub-loops (e.g., `Stop → Select Char → Choose Item → Adventure → Interact → Return`) as clean **diamonds/rectangles** with non-crossing return channels. Default to **clean orthogonal/straight routing** (`Clean | Straight | Curved`) and **bold, high-contrast, color-matched arrows with oversized arrowheads that stay attached when nodes move** (`Normal | Bold | Huge`, `markerUnits="userSpaceOnUse"`, default `Bold`), plus **`Zoom` / `Fit All`** so `37%–60%` overview shots stay crisp on Twitch.
- **Rich node content, retractable unfold, manual edits & live Bible sync**: every gameplay-loop / story node holds real structured content inside (`summary`, editable `details[]` bullets covering actions/choices/items/rules, optional attached `media[]` images/videos/files, and a live link to its matching `Game Bible` section `bibleDocSlug`/`bibleSectionId` + excerpt). Node content is **freely expandable and collapsible/retractable in the same view without losing sight of sibling nodes**: (1) an inline non-blocking **`Details ▾` / `Hide ▴`** floating peek anchored next to the card (never shifting or hiding the loop), and (2) the push-aside resizable right-hand Inspector with a collapsible **`Inside this step`** section + the linked **Game Bible** snippet + 1-click **`Open in Bible Drawer ↗`**. Alongside AI voice/chat updates, let the streamer **manually add or remove text notes, bullets, images, or files anytime** directly inside the peek or Inspector (including drag-and-drop). Every iteration syncs **two-way** with `docs/game-bible/*.md` (and Game Bible edits mirror back into the linked node).
- **Voice-Yap → Instant Visual Loop**: convert messy spoken loop dumps in 1 turn straight into `.studio/story-rules.json` (uniform visual nodes w/ populated `summary` + `details[]` + clean ring/diamond positions + bold attached arrows) and auto-sync to the matching `docs/game-bible/*.md` docs. Never use Computer Use to drag cards in Obsidian/Excalidraw or open Google Slides on stream.
- **Interactive Story/Events/NPCs Workbench** (`@xyflow/react`, `github.com/koronto11/ludo-npc-ai`): `Biomes/Items → Events → Branches → Endings`, `▶ Play from here`, collapsible Chapters, amber `⚠` orphan/dead-end dot, right-side `Test Conversation` switches, `▶ Hear Voice` (`references/tools-and-pipelines.md §5`), `Rewrite Selected Cards` (`Keep as-is` lock).
- **`When → Then` Mechanics & `Impact Recipe ▶`**: click opens unified Selection Prompt Card + `Jump in Game (\)`.

### Animation & Mocap Lab (`Body` / `Face (GNM)` / `Video → 3D`)

Refs: `x.com/trq212/status/2105849295580889208`, `github.com/Kelpekk/Juicee`. Include vertical timeline resizer (`↕`).

- **Playback**: `.glb` + `anim-meta.json` + `.mp4` (`New | Today | Both`), cameras (`Game | Side | Front | Top | Orbit`), scale (`100% | 50% | 25%`), `1x–1/8x`, frame step, `60/30/18/12 FPS`.
  Overlays: `Normal Look | 3D Lines | Clay View | Motion Ghost | Swing Trail | Hit Zones | Key Moments`. Phase beats (`HOLD | FAST | MOVE`), speed curves, Multi-Range Frame Selection (`[f04–f10 · Wind-up]`, `[f18–f24 · Apex hold]` chips).
- **`Body` (Zero-Suit Webcam)**: "No suit or stickers needed" card, per-move AI coaching, `Record Mocap Take` (`getUserMedia`, green/red silhouette, `"3, 2, 1, hold still…"` auto-trim 2 s A-pose, `Redo / Use take`, checklist w/ looping ref GIF).
  4 synced views: `1. Video + Skeleton` → `2. 3D Stickman` → `3. Fast Clay Base Mannequin` → `4. Game Character`. Auto-cut Trim In/Out scissors (`Undo`), lost-joint dots, toggles (`In-Place/Moving`, `Mirror L↔R`, `Loop Seam + Smooth Loop`, `Firm Feet`, Hand `Relaxed | Fist | Holding Prop`, `Natural | Snappy | Anime`).
- **`Face (GNM)`**: 5 s webcam → fitted 3D head + 68 OpenXR expressions (eyes/jaw/tongue, Apache-2.0).
- **`Video → 3D`**: 2 orthogonal angles → Kling 4.5 / Seedance 2.6 / Motion Lab Dual-Angle (64% → 90% side match) → fit joints/silhouettes.
- **Impact Recipe**: `Hit Pause · Screen Shake · Flash · Sparks · Sound`, isolated `▶`, `▶ Test Full Hit`, `Add to Queue`.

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

Verify real references — never fabricate links.
