# In-Game Agentic Debug, Click-to-Chat Selector (`Shift+\`), Showcase Rooms (`\`) & 2-Tier E2E Gate

Pointers: Studio Hub & `.studio/*.json` contracts → `references/studio-architecture.md`; Studio views & gameplay loop builder → `references/studio-views.md`; Fun Audits, 5-level loop trace & 20 mechanics → `references/fun-and-game-design.md`; HUD/UI tokens & review blockers → `references/ui-and-game-hud-craft.md`.

## Contents
- [§1 Precision Click-to-Chat Selector (`Shift+\`), Ref Paste & Live Object State/Feel Sliders (`\`)](#1-precision-click-to-chat-selector-shift-ref-paste--live-object-statefeel-sliders-)
- [§2 Genre-Adaptive Showcase Rooms & Rough-Draft Level Blockout → AI Naturalize → N-Variants](#2-genre-adaptive-showcase-rooms--rough-draft-level-blockout--ai-naturalize--n-variants)
- [§3 Closed-Loop Agentic Debugging Protocol (Multi-Engine AI Bridge & Watchdogs)](#3-closed-loop-agentic-debugging-protocol-multi-engine-ai-bridge--watchdogs)
- [§4 2-Tier Automated E2E Gate, 4-Bot Matrix & 6-Step Verification](#4-2-tier-automated-e2e-gate-4-bot-matrix--6-step-verification)

---

## 1. Precision Click-to-Chat Selector (`Shift+\`), Ref Paste & Live Object State/Feel Sliders (`\`)

Auto-strip ALL debug UI, bridges, watchdogs, and Showcase Rooms from release builds. Physical keys avoid collisions (`F1–F5`/`F7–F11` UE5 PIE, `F5–F11` Godot 4.4+, `F6`/`F7` Chrome/Edge, `Insert` on 60%/65% Wooting):
**`\` (`e.code === "Backslash"`)** opens the Playtest & Debug Menu; **`Shift+\`** opens Precision Click-to-Chat Inspect & Free-Cam (suppressed in focused text inputs). Show a quiet corner pill `\ Menu · Shift+\ Inspect`, clickable buttons, and 1-click remap persisted in **`.studio/playtest-prefs.json`** (ANSI 60% & ISO ES/UK/DE safe). **Auto-hide the debug pill** during automated Studio/Story/E2E/promo screenshots so captures stay 100% clean. Mention both keys in chat on playable builds.

### Precision Click-to-Chat Selector (`Shift+\` — `React Grab` / `Stagewise` for Games)
When the streamer presses **`Shift+\`** (or clicks `Inspect`), pause simulation cleanly and capture a clean frame *before* drawing any overlay (WebGL w/o `preserveDrawingBuffer`: synchronous `renderer.render(scene, camera)` before `canvas.toBlob()`):
- **Unlock Free-Cam & Multi-Layer Hover Pick:** `WASD` + Mouse Look + Scroll speed. Hover highlights the exact target with a crisp outline + plain-English tag (e.g., `Streetball Guard › Left Sneaker` or `HUD › Health Bar › Low-Oil Fill`).
- **Parent ↔ Child Hierarchy Stepping (`Tab` / Mouse Wheel):** step cleanly up/down the real scene or UI tree (`Room / Zone` ↔ `Character / Prop` ↔ `Sub-Mesh / Material / Light / VFX` or `HUD Panel` ↔ `Widget` ↔ `Label`) so the user always grabs the exact scope they mean. Support **`Shift+Click` Multi-Select** for cross-object requests (*"make this tower's stone match that wall"*).
- **Exact Source-Mapped Selector Payload (zero ambiguity for AI):** every click captures NOT just pixels, but the exact runtime + code handle:
  `{ targetType: "3d"|"2d"|"ui"|"light"|"vfx"|"audio", entityId, subPartId, meshOrNodeName, materialOrShaderId, assetPath, sourceFileHint, hierarchyPath[], worldPos, screenRect, currentState, sceneId, tick, seed }`.
- **Instant In-Game Chat Bubble + Reference Image Paste (`Ctrl+V` / Drag-Drop):**
  - Clicking a target opens a compact floating **Direction Box** right next to the object showing its locked target chip(s) (`[Guard › Visor]`, clickable to adjust Parent/Child).
  - Supports **pasting reference images (`Ctrl+V`) or dragging images/clips** straight into the in-game chat box (*"make the visor glow like this screenshot"*), optional **Circle / Box / Arrow / Region Crop** markup over the frozen frame, and voice dictation (`● Mic ON · N notes saved` via `/api/voice-note`).
  - Pressing **`Enter`** saves `{ selectorPayload, cleanFrame, markedFrame?, regionCrop?, referenceAttachments[], 30sCpuRingBuffer }` into `.studio/flagged/` and enqueues a structured item straight into `.studio/review-queue.json` (bumping `inbox-state.json`). Also include a 1-click **`Copy AI Selector`** clipboard button (like `react-grab`) for instant paste into Claude Code, Codex, Cursor, or any AI chat.

### Live Object State Switcher & Feel Sliders (`\` — Satura Tuner · SRDebugger · Genre-Adaptive)
**Tailor to this specific game (never build a generic boilerplate menu):**
- **Context-Aware Object State Switcher (Inspect Rare/Fast States Live):** clicking any object in `\` (`Pick Object` raycast + Spotlight `Focus Mode`) or `Shift+\` exposes **1-click State Preview pills** tailored to that object so the streamer can visually inspect every state without grinding 10 minutes to trigger it:
  - *Characters / Enemies:* `Idle | Walk | Run | Attack | Hit-React | Low-HP / Damaged | Buffed | Ragdoll / Death` + anim speed (`0.1x–1x`), `Freeze Pose`, `Turnaround Spin`.
  - *Props / Interactables / Towers / Vehicles:* `Pristine | Worn | Damaged | On Fire / Broken | Upgraded Lv1–3 | Active / Powered | Highlighted / Lootable`.
  - *Environment / Lighting / Weather:* `Dawn | Noon | Sunset | Night | Storm`, fog density, key-light angle/warmth, exposure, Visual Style Switcher.
  - *HUD Widgets:* `Normal | Low Health | Cooldown | Boss Phase | Critical Hit Flash | Long Labels Stress`.
- **Genre-Specific Playtest Controls:**
  - *Combat / Roguelike:* hitbox/hurtbox + i-frame flash + spawn any enemy/boss + instant upgrade roll + God Mode.
  - *Driving / Survival:* fuel/speed/handling/grip sliders + force next highway event + time-of-day/weather scrub.
  - *Tower Defense:* wave jump + range/path rings + instant gold + 2×/4× speed.
  - *Sports / Arcade:* ball-arc/physics trail + instant overtime + AI difficulty flip.
  - *Platformer:* jump-arc ghost + coyote/jump-buffer indicator + checkpoint warp.
- **Pinned Live-Tuning Mini-HUD (SRDebugger / Satura):** let the streamer pin 2–4 favorite sliders (`Camera Distance/FOV`, `Move Speed`, `Glow`, `Gravity`, `Light Warmth`, `Game Speed`) onto a slim corner HUD and close the rest of `\` to tune feel live in gameplay. Always provide `Reset Object`, `Revert All`, and **`Apply Permanently (Send to AI)`** (`action: "apply-live-tweaks"` → `.studio/live-tweaks.json` + `review-queue.json`) so the AI writes the *exact* tuned values into code.
- **Essentials & Modular Visual Debug Layers (`1–5`):**
  - Always include `Master Volume / Mute` (also on Title Screen), `Freeze Timers`, `Clean Arena / Hide Clutter`, **`+1 Frame Step`** (while paused), **Variable Watchers** (3–5 key live fields flashing on change), **`Save shot to Canvas / Story step…`**, `"3-Second Feature Test"` (`Test [New Feature] — Full Meter`), and **1-click `Save Bug Repro → AI`** (`.studio/flagged/repro-<ts>.json`).
  - **Modular Visual Debug Layers** (toggleable by user OR AI bridge): **`1` Hitboxes & Colliders**, **`2` NavMesh & Agent Paths**, **`3` AI Brain State & Vision/Hearing Cones**, **`4` Audio Emitters**, **`5` Frametime Sparkline (`p95`)** + crosshair-lock onto any NPC to inspect its live state/variables.
  - When adding a new character from a phone video (`references/tools-and-pipelines.md §5`), wire a **1-key instant test-spawn** (e.g., `"Press Enter to start directly facing [Name]"`) alongside the unchanged regular opening + short `.mp4` preview.
- **Web middleware, Lock & Windows RAM Headroom Guard:**
  - Vite dev-only (`apply: 'serve'`, `server: { host: '127.0.0.1' }`, strict `Host` + `Origin`/`Sec-Fetch-Site: same-origin`): `POST /__studio/flag` (`fetch()`, avoids `sendBeacon` 64 KB cap), `POST /__studio/play-lock` (releases on `visibilitychange` `hidden` & `pagehide`). Magenta-checker shader-fail fallback; offer `Replay to this exact moment` on deterministic builds.
  - Translucent side panel, ≥13 px, WCAG AA, tabular numerals, instant search (`references/ui-and-game-hud-craft.md`).
  - Refresh `.studio/play-active.lock` every 3–5 s (12–15 s TTL) so bots/PIE writes never hijack live play (`"Hit Esc when ready to apply updates"`). Cloud prompts/art/builds stay at `BelowNormal`; `"Smooth Play"` writes `.studio/play-lock-override.json`.
  - **Windows RAM Headroom Guard:** before heavy engine rebuilds/tests while a playtest is open (e.g. UE5 holding ~12–14 GB RAM), check **free Windows RAM** alongside VRAM. If `< 6 GB` remains, pause and ask in 1 plain line (*"The open playtest is using ~X GB RAM, leaving low memory for the rebuild — close it so I can rebuild and test?"*) before closing the active run.

---

## 2. Genre-Adaptive Showcase Rooms & Rough-Draft Level Blockout → AI Naturalize → N-Variants

Bring the AAA studio **Asset Zoo / Test Gym** workflow directly inside the running game via a dev-only **`Showcase Rooms`** switcher inside `\` (auto-stripped on release) — like the Studio Assets tab, but **live under real engine lighting, shaders, physics, and animations**.

**Rule of Restraint (Always Adapt to the Actual Game):** NEVER bloat a small 2D arcade or puzzle game with 5 empty 3D rooms. Build *only* the rooms that serve *this* game's real spaces and mechanics:
- **1. Asset Zoo (Grouped by Real Game Space / Purpose):**
  - Partitioned rooms, aisles, or pedestals grouping assets by where/how they are used in the game (e.g., *Cast & Enemies Bay*, *Weapons & Pickups Rack*, *Level 1 Props & Cluster Vignettes*, *Towers / Vehicles Bay*).
  - Include a **1.7m human scale reference**, a **Lighting / Atmosphere switcher** (`Day | Night | Fog | Neutral Studio`) to spot broken roughness/materials immediately, and **click-any-object State Preview** (`Normal | Damaged | Active | Animated`) + full **`Shift+\` Click-to-Chat + Reference Paste** right inside the Zoo!
- **2. 3C / Mechanics Gym (Movement, Combat, Physics or Handling Games):**
  - Clean metric grid floor (`1m / 2.5m / 5m` markers), jump/mantle/ramp/cover blocks sized to real player metrics, target dummy with live hitboxes + damage numbers, and 1-click enemy/wave spawner pad so controls, camera, and combat feel can be verified in 3 seconds with zero campaign setup.
- **3. Lighting, Material & VFX Room (Visually Rich 3D/Shader Games — Optional):**
  - Side-by-side material/shader calibration pedestals, looping VFX emitters, and weather/post-process scrubber.
- **Genre Mapping Examples:** *3D Action / Survival* → Asset Zoo (Cast + Props Vignettes) + 3C Mechanics Gym; *Racing / Driving* → Garage Showroom (car states/paints/damage) + Handling Test Track; *Tower Defense* → Towers & Enemies Zoo + Range/Path Test Lane; *2D Card / Tactics* → Card, Relic & VFX Showcase Board.

### Rough-Draft Level Blockout → `AI Naturalize` → Parallel `N`-Variant Level Picker
Never force a streamer to wrestle 3D gizmos for hours or steer an AI in 3D space purely by voice (*"move that wall sideways, no, center it"* — slower than doing it by hand!). Whenever the game involves spatial level design, adapt the tool to the genre (in-game **Quick Blockout Mode** for 3D platformers/physics/action games, or **Studio Canvas Spatial Level Board** for 2D/top-down/tactics/narrative games — synced cleanly):
1. **Metric Presets (`.studio/level-metrics.json`) + Universal Surface/Socket Snapping (Kill Placement Pain):**
   - Before generating ANY level geometry, write **`.studio/level-metrics.json`** (inspired by `LDtk`/`TrenchBroom` metrics: `playerHeight`, `playerRadius`, `eyeHeight`, `maxJumpHeight`, `maxJumpDist`, `minDoorWidth`, `doorHeight`, `stepHeight`, `maxSlopeDeg`, `coverHeight`). Every tool (`Bob 3D`, `Godot-CSG-Blockout`, `LDtk`, `TrenchBroom`, and all 3 parallel level worktrees) MUST read `.studio/level-metrics.json` so doorways, stairs, and jumps always match real character physics.
   - Enable surface/edge/socket snapping on **ALL structural props** (walls, floors, stairs, ramps — never just pipes!) with automatic `≥ 2–5 mm` anti-Z-fighting offsets and a 1-click **`Align & Snap`** button (in Godot 4, pair with **`qwqzhanqwq/Godot-CSG-Blockout`** MIT for viewport room/door cutting, player jump/step metrics, and reversible **Freeze ↔ Unfreeze** meshes).
   - **Scoped Delete Guard:** `"Delete everything / Clear level"` MUST ONLY clear `placedProps` (never the player, camera, or spawn anchor!) with instant `Undo`.
   - Include **`Test / Ride From Here`** (spawn at the clicked prop/pin so retrying a jump never repeats the whole climb).
2. **Freehand Drawing + Reference Images with Per-Item AI Context Notes (`1 → 2 → 3`):**
   - Let the streamer toss 5–10 rough props, **draw freely right over the level/Canvas** (path lines, jump arcs, ramps, hazard zones, rough silhouettes), and **attach a plain-English AI context label directly to any drawing, prop cluster, or beat pin** explaining *what that sketch means* (e.g., *"this red curve = slippery spiral climb"*, *"beat 1 = Rat King exile cutscene"*).
   - Support **pasting/dropping reference images or movie/YouTube frames (`Ctrl+V`) directly onto any zone/drawing with an attached AI context caption** explaining *what to borrow from it* (e.g., *"match this Flushed Away sewer mist & huge-scale backdrop at the Manhole Exit — keep our mouse style"*), eliminating 4-minute verbal descriptions and making the creator's exact intent unmistakable to the AI.
3. **1-Click `AI Naturalize / Dress & Snap` (Rough Draft → Natural World):**
   - AI reads the creator's rough layout + beat arrows + pinned refs, flushes crooked seams, grounds floating pieces with logical supports/rubble, extends architecture symmetrically, and wraps compact playable cores in an **atmospheric HDRI / skybox / far-silhouette vista** so small playable spaces *feel* massive without manually tiling 500 walls.
4. **Parallel `N`-Variant Playable Level Picker (`Worlds` Switcher — `Try A / B / C`):**
   - From one rough draft, Canvas level sketch, or voice brief, spawn **3 parallel isolated workers (`git worktree` / parallel world files)** to generate **3 distinct playable variants** (*e.g.* `A: Tight Technical`, `B: Wide Sightlines`, `C: Risk-Reward Shortcuts`) straight into the game's `Worlds` / level switcher (`Try A / B / C`, `Keep Winner`, `Remix A+B`) and surface them in `Dailies` — eliminating both blank-canvas fatigue and slow linear waits.

---

## 3. Closed-Loop Agentic Debugging Protocol (Multi-Engine AI Bridge & Watchdogs)

Static code inspection and `exit 0` compiles never catch runtime physics, hitbox, animation, or state-machine bugs. Wire a **dev-only Agentic Debug Bridge** using one consistent semantic contract across engines:
- **Web (Three.js / Phaser / Pixi / Canvas):** `window.__GAME_DEBUG__` + local dev HTTP/WS endpoint (`127.0.0.1`, Vite dev-only) + **`DmitriyGolub/threejs-devtools-mcp`** (MIT, 69 real-time Three.js scene/material/shader/light/memory & Playwright tools with zero project code edits, WebGL & WebGPU).
- **Godot 4.x:** dev autoload + **`satelliteoflove/godot-mcp`** (MIT — deterministic `run frozen=true`, `step` / `step_until`, real analog/key/mouse inputs, and cheap JSON `runtime_state digest` without burning vision tokens) + **`DeadInternetStudios/unslop-godot`** (MIT — 74 rules catching broken GDScript/scene links and testing fixes in a safe copy), alongside `godot-theatre` / `yurineko73/Godot-MCP-Native` (`gdmcp` CLI) / `hi-godot/godot-ai` + `SubViewport`.
- **Unity:** `unity-mcp` / dev HTTP reflection bridge (`Camera.targetTexture` + PlayMode runner).
- **Unreal Engine:** `Unreal_mcp` + `CheatManager` / console commands (`SceneCaptureComponent2D`, Functional Tests) + `debugmcp/mcp-debugger` when native C++/Rust breakpoints are needed.

### Required Agentic Bridge Capabilities
1. **Semantic World & Causal Event Feed (Not Flat Pixels Alone):**
   - `queryWorld(radius?)` → compact JSON of active player + nearby entities (`id`, `pos`, `vel`, `bounds`, `state`, `animName`, `animFrame`, `hp`, `activeOverlaps[]`, `drawCalls`, `tris`).
   - `getRecentEvents(seconds = 4)` → structured causal timeline (`[{ t, tick, type, actor, target?, data }]`, e.g., `t=12.40s player.attack → t=12.43s hitbox.on → t=12.44s overlap.miss(gap=0.12m)`) so the AI sees *why* something failed instead of guessing from a static PNG.
2. **Deterministic Input, Camera & State Control:**
   - `saveSnapshot()` / `loadSnapshot(id)` · `stepFrames(n)` · `injectInput(script)` (frame-accurate hold/press sequences, e.g., `[{ frame: 0, keys: ['W'], dur: 40 }, { frame: 41, keys: ['Space'], dur: 4 }]`) · `setDebugCamera(pos, target)` (frame the exact doorway/hitbox from side or top-down) · `teleport(id, pos)` · `spawn(type, pos)` · `setObjectState(id, state)` · `toggleLayer('hitboxes'|'navmesh'|'ai'|'audio'|'perf', on)`.
3. **Self-Catching Runtime Watchdogs (Dev-Only Invariants):**
   - Run lightweight per-tick checks adapted to the game: `NaN`/`Infinity` transform guard, fell-through-floor / out-of-bounds detector, stuck-entity detector (moving input >3 s with `<0.05m` displacement), **camera-relative input inversion detector** (3rd-person/rolling games: flag when camera yaw diverges `>90°` from heading without auto-recenter or clear cue), state/animation deadlock detector, frame-hitch spike `>50 ms`, missing mesh/texture alert, and uncaught exception hook.
   - The moment any watchdog trips during human play or bot tests, **auto-dump a Bug Repro Bundle** to `.studio/flagged/repro-<ts>.json` (clean frame + hitbox/debug frame + causal event timeline + 30 s input ring buffer + RNG seed + tick + console errors).

### Mandatory 6-Step Closed-Loop Agentic Fix Cycle
Whenever fixing a runtime, visual, physics, or gameplay bug (never patch blindly from stack traces alone!):
1. **Reproduce:** load the recorded snapshot/seed (`.studio/flagged/repro-*.json`) or spin up an isolated deterministic micro-scenario via `injectInput` / Showcase Gym.
2. **Observe Empirically:** pull `queryWorld()` + `getRecentEvents()` AND toggle the relevant visual debug layer (`hitboxes`/`navmesh`/`ai`) + capture multi-angle screenshots with `setDebugCamera()` so you *see* the bug directly.
3. **Hypothesize & Probe:** state the exact root cause and add a temporary runtime assertion/probe (or invariant check) that confirms the cause on the failing tick.
4. **Fix Root Cause:** patch the real underlying logic/asset/collider — never silence a watchdog or mask the symptom.
5. **Verify Against the Exact Same Repro (Anti-"Exit 0 Blindspot"):** re-run the *same* Bug Repro trace, compare pre-fix vs post-fix first-divergence frame, confirm the invariant passes AND visually inspect the post-fix debug capture. *(If 2 attempts with the same hypothesis fail, stop patching and rethink the design/architecture.)*
6. **Lock Regression & Strip Temp Probes:** convert the repro into a permanent automated regression check, remove temporary debug probes, and log the lesson to `~/.stream-game-studio/learned-playbook.md`.

---

## 4. 2-Tier Automated E2E Gate, 4-Bot Matrix & 6-Step Verification

- **Tier 1 Fast Smoke (~15–30 s):** hot-reload/PIE + screenshot + error log + FPS + zero watchdog trips.
- **Tier 2 Full E2E:** boot → menu → core loop/interactables → win/lose → Day/Night lighting/exposure/HUD screenshots → loudness → FPS.
- **4-Bot Matrix, Headless Balance Loops & Fun Report** (`references/fun-and-game-design.md`, `x.com/addyosmani/status/2132737146096353512`, `github.com/miandbits/playtest-lab`, `@_isaacadams`): seeded RNG + steppable headless clock across `Full Autopilot`, `Clumsy Human / Rookie` (200–350 ms, 1 main button — ≥40–60% win / sustained rallies), `Hold One Key / Lazy`, `Touch Nothing / AFK`. Pair with fast **headless 100–1,000-fight micro-simulations** (no rendering, measuring hit/stuck/win rates in ~1 s) and the **5-Level Loop + 4 Keys Fun Audit** (`references/fun-and-game-design.md §1–§2`) whenever a build feels dull or autopilot. **Never make the streamer sit watching a clumsy bot fail live on screen** — run bots headless/off-screen (or on Cloud GPUs / PC #2) and deliver max height/progress, stall point, and a 5–10 s highlight clip in Studio.
  Fun Report tracks **Skill Gradient**, **Luck vs. Skill**, **Dominant Strategy**, **Tension Curve**. **Hard rule:** fixing agent must **NEVER** edit the test/check judging it, and visual checks use a separate **2nd visual critic** pass (`@_isaacadams`). Capture real-engine clips for major visual/physics features.
- **Fresh-Eyes QA, Personas & Fuzzing:** zero-history QA subagents run abuse cases (pause mid-hazard, hold one key, AFK, spam), reporting only repros (**max 3 rounds**; rethink if still failing).
  AI Personas rate 10 s/60 s clarity + 3 confusing moments; fuzz state machines (`fast-check`/`Hypothesis`/scripted).
- **Performance, Doorway & Audio Gates:** separate repeatable test scenes from real-input journey tests; run **90-frame percentile timing** (draw calls, tris, median/`p95`/max); keep permanent **doorway/threshold test** (`10 μm` either side, motion/grain off, both directions); enforce an **Audio Clipping & Mute Gate** (peak `<= -1 dBFS`, `-14 LUFS` music/ambience, zero residual hum/SFX leakage when Master Mute is ON).
- **A/B Divergence:** from one saved state, run **A** (intended) and **B** (miss/wrong turn + recovery); log first divergent frame; fail on soft-lock, missing miss signal, or unrecoverable state.

| Step | 6-Step Verification Checklist |
|---|---|
| 1. Cold launch | Exact `PLAY_GAME` shortcut, clean dir, no warm caches or hardcoded paths |
| 2. Input stress | Hold, release, rapid reverse, interrupt, focus-loss, spam; non-color state read |
| 3. Outcome | 1 miss + 1 win + reset + win again (debug skip is not a playthrough) |
| 4. Performance | Median + `p95` + max visible hitch (not average FPS alone) |
| 5. Recording | Uncut take, decoded frames, verified audio-video sync |
| 6. Recovery | Survives lost chat / restart via `.studio/last-session.json` |

**No OBS popups / duplicate Editors:**
- Editor open → MCP: `unity-mcp` UTF + `Camera.targetTexture`, `Unreal_mcp` Functional Tests / `SceneCaptureComponent2D`, `Godot-MCP` + `SubViewport`.
- Editor closed → off-screen: `UE5 -RenderOffScreen -unattended -nosound`, `Unity -batchmode` without `-nographics` + `RenderTexture`, `Godot SubViewport` minimized, Playwright `--headless --use-gl=angle --use-angle=d3d11 --ignore-gpu-blocklist`.
- Verify 1–3 starter controls, `ESC` cursor release, and deliver a 3-line **Playtest Card** (controls + *"click inside the game"* + what's new).
