# Open Studio (`OPEN_STUDIO`), `PLAY_GAME` & Playtest Menu

Pointers: tokens, typography, motion & visual review blockers → `references/ui-and-game-hud-craft.md`; Blender/VFX/audio/voice pipelines → `references/skills-and-craft.md §5`; Codex CLI, pedals & 2nd-PC → `references/first-run-setup.md`.

## Contents

- [§1 Architecture, Live `server.mjs` Wiring, Launchers & Security](#1-architecture-live-servermjs-wiring-launchers--stream-security)
- [§2 Single-Writer `.studio/*.json` Contracts](#2-single-writer-studiojson-contracts)
- [§3 Core Studio Views](#3-core-studio-views)
- [§4 Existing-Game Hydration, Upgrade Pass & Entity Dossiers](#4-existing-game-hydration-upgrade-pass--entity-dossiers)
- [§5 Adaptive Playtest Menu (`\`), Free-Cam (`Shift+\`) & Live Tweaks](#5-adaptive-playtest-menu--free-cam-shift--live-tweaks)
- [§6 2-Tier Automated E2E Gate](#6-2-tier-automated-e2e-gate)

---

## 1. Architecture, Live `server.mjs` Wiring, Launchers & Stream Security

### Global Install & Immutable Releases

Install once into `~/.stream-game-studio/app/` by copying `studio-template/` from `github.com/teovg/xqc-ai-game-studio`. Keep each game repo lightweight (`.studio/` + `docs/game-bible/*.md`), register it in `~/.stream-game-studio/projects.json`, write `<game>/.codex/config.toml`, and set `trust_level = "trusted"`.

- **Build & swap**: install `studio-template/package.json` once, build to `releases/<buildId>/`, pass headless Playwright QA, atomically swap `~/.stream-game-studio/current-release.json` (`{ current, previous }`, NTFS retry). Keep `vN-1` for `/assets/*`, prune `vN-2+`, serve `index.html` with `Cache-Control: no-store`.
- **Zero-restart UI updates**: only `server.mjs` edits restart Hub; emit `{ releaseId }` over SSE `hello`/updates so open tabs prompt `"Studio updated — Reload"` preserving drafts.
- **Fallback & tabs**: if `studio-template/` is unreachable offline, run a 2-stage build using MIT/Apache libs (`references/ui-and-game-hud-craft.md`) or vendored ESM without Node. In `studio-template/`, tabs are flat `src/tabs/<Name>Tab.tsx` modules styled via `src/index.css` semantic Light/Dark tokens (`.studio-dark`); use `src/tabs/<tab>/index.tsx` + `src/theme.css` only when scaffolding from scratch offline.
- **Preserve shell**: keep TopBar order, Light/Dark WCAG AA tokens, `Model Parts` tree + silhouette outline, UI Smart Picker + `Layers` + `Tools`, inline chips, Version Dropdown, dockable Game Bible, Thariq Canvas (left dock, Quick-Add, `+` branches), Entity Dossiers, and H+V splitters.
  Fix context mismatches proactively; add `.studio/custom-tabs/<tool>/` only when needed.

### Template-to-Live `server.mjs` Wiring Checklist

`studio-template/` ships with sample data (*The Last Lantern*, *Space Hoops*) and mock handlers. Wire every view to real endpoints and disk files, removing demo games:

| View | Live Source | Wiring |
|---|---|---|
| Canvas | `.studio/canvas.json` + SSE | Persist boards, nodes, pink notes, picks, cross-outs, arrows, strokes, uploads; wire pink-note `✦ Ask AI` (`Ctrl+Enter`) to `POST /api/queue/send` and merge AI-generated nodes/media (`.studio/previews/canvas/`) by `boardId`/`nodeId` via SSE (never clobbering live user edits) |
| Game Bible | `docs/game-bible/*.md` | Read/write Markdown, `[[WikiLinks]]`, backlinks, WYSIWYG edits + citations |
| Assets / 3D | `.studio/manifest.json`, `.studio/previews/` | Serve `.glb`, images, animations, `.mp4` (`206 Range`); drop mock items |
| Tasks / Floor | `.studio/tasks.json` + SSE | Live subagent tasks, timers, Before/After proof, worker states |
| Queue / Playtest | `review-queue.json`, `live-tweaks.json`, `last-session.json`, `last-crash.log` | Atomic writes (NTFS retry) + `projectId` guard |
| Sounds Lab | `.studio/previews/audio/*` | Music, SFX, ambience, voice audition, mix, A/B, feedback tags |
| UI / Story / Mocap | `.studio/ui-screens.json`, `.studio/story-rules.json`, `.studio/animations.json` + SSE | Real screenshots, HUD tree, dialogue/rules, webcam/`GNM`/dual-angle rig takes — 100% data-driven, zero hardcoded TSX demos |
| `PLAY_GAME` | `play-wrapper.mjs` + `.studio/last-crash.log` | Borderless launch, scrubbed crash log, Build Status pill |

### No-Flash Launchers & Crash Shield

Root contains only gitignored `.lnk` shortcuts (`WindowStyle=7`, no VBS, no duplicate icons, no `cmd.exe` flash on OBS):

- **`OPEN_STUDIO.lnk` → `.studio/open-studio.cmd`** (`OPEN_STUDIO.command` on macOS/Linux): `@echo off`, `title Opening Studio...`, quotes `"%USERPROFILE%\.stream-game-studio\app\..."`, probes `node` → `py -3` → `python` (`--version`, exit `0`).
  `launch` clears stale PIDs, detaches Hub (`stdio` → `~/.stream-game-studio/hub.log`), polls `GET /api/health` ≤5 s, opens browser. If a sandbox Job Object kills Hub, re-check `/api/health` and tell the user to double-click `OPEN_STUDIO`.
- **`PLAY_GAME.lnk` → `.studio/play-game.cmd`**: `@echo off`, `title Launching Game...`, dynamic `set "STUDIO_DIR=%~dp0"` (never hardcode profile paths), calls `~/.stream-game-studio/app/play-wrapper.mjs` (or `.py`). Updates playtest folder in-place (no `.zip`), focuses window, shows 3 s dev toast (`Build v14 · New: Spin & Aim`, stripped on ship).
- **Engine flags** (Borderless Windowed, offline/loopback single-player to avoid Firewall popups; skip locked DLLs while an Editor is open):
  - **UE5**: `Config/DefaultGame.ini` (`[/Script/UnrealEd.ProjectPackagingSettings]` → `IncludeCrashReporter=False`), `-NoCrashDialog`, `-NoSteam` (single-player), `WindowedFullscreen` (`FullscreenMode=1`), `DisableAllScreenMessages`, disable/intercept `F1–F4` viewmodes.
  - **Unity**: `-screen-fullscreen 1 -window-mode borderless` · **Godot 4**: `--fullscreen` · **Web**: `http://127.0.0.1:<port>` (`server.host: '127.0.0.1'`, not `localhost`).
- **Crash Shield**: `play-wrapper` refreshes `.studio/play-active.lock`, removes it on exit (`startedAt` match), scrubs crash logs PII-free to `.studio/last-crash.log`, and surfaces `"Game crashed — queue fix"` / `"Restore last working build"` (queues rollback; `server.mjs` NEVER runs `git` or shell commands).

### Stream Security, Cookie Auth & Sandboxed Custom Tabs

- **Loopback bind**: `127.0.0.1` only, port stored in `~/.stream-game-studio/server.json`.
- **Invisible URL auth**: user-ACL `~/.stream-game-studio/auth.secret`.
  - `launch` / Playwright QA (never echo secret in CLI args) calls `POST http://127.0.0.1:<port>/api/auth/ticket` (`Host === "127.0.0.1:<port>"`, constant-time `X-Studio-Secret`, rejects browser `Origin`/`Sec-Fetch-*`) → 20–30 s one-time ticket.
  - Open `/auth/redeem?ticket=<nonce>&project=<id>`, redeemed only on `Sec-Fetch-Mode: navigate` (`Cache-Control: no-store`, `Referrer-Policy: no-referrer`, `Set-Cookie: HttpOnly; SameSite=Strict` stateless HMAC-SHA256, `302` → `http://127.0.0.1:<port>/?project=<id>`).
- **Auth matrix**:
  - `GET /api/health`: `Host` only (`{ ok: true }`).
  - `/vendor/*`: filename-allowlisted read-only (`Host` + `ACAO: *`).
  - `POST /api/voice-note` & `/mcp` (local `open_studio` MCP bridge): native only (`Host` + `X-Studio-Secret`, rejects `Origin`/`Sec-Fetch-*`).
  - `POST /api/queue/send`: `Host` + valid cookie + `Origin` + `Sec-Fetch-Site: same-origin` + whitelisted `projectId`; never expose arbitrary shell endpoints (if dispatching via `codex exec`, spawn the fixed binary with `shell: false` reading `.studio/review-queue.json`).
  - All other `/api/*` & `/previews/*`: `Host` + valid cookie (+ `Origin` & `Sec-Fetch-Site: same-origin` on writes/WS), whitelist `projectId` against `projects.json`, store uploads in `.studio/previews/uploads/` (block active SVG/HTML), NEVER expose shell endpoints.
- **Python fallback / media / SSE**: `ThreadingHTTPServer`, MIME overrides (`.js`/`.mjs`, `.glb`, `.wasm`), `Accept-Ranges: bytes` + `206 Partial Content` + `416` (`-movflags +faststart` on `.mp4`).
  Use Node WS or one shared `EventSource` via `BroadcastChannel`/`SharedWorker` (closed on `pagehide`), and Vite ESM bundles (`external: ['three']`) for `three`/`OrbitControls`/`GLTFLoader` in `public/vendor/` (no CDN; uncompressed preview `.glb`).
- **Sandboxed custom tabs (`.studio/custom-tabs/`)**: ignore unverified tabs until audited/allowlisted. Mount in `iframe.srcdoc` (`sandbox="allow-scripts allow-forms"`, no `allow-same-origin`) with parent-injected `<script type="importmap">` (`"http://127.0.0.1:<port>/vendor/three.module.js"` + addons) and CSP:
  `default-src 'none'; script-src 'unsafe-inline' http://127.0.0.1:<port>/vendor/; style-src 'unsafe-inline'; img-src data: blob:; media-src blob:; connect-src blob: data:; font-src data:; form-action 'none'; base-uri 'none';`
  Pass transferable `ArrayBuffer` (≤50 MB) via `postMessage` (`GLTFLoader.parse(arrayBuffer, '', onLoad)`). Keep `.mp4` `206 Range` in first-party views; unmount on game switch.
- **OPSEC**: scrub local user paths, tokens, and PII from `.cmd` scripts, logs, commits, UI, and `docs/` captures.

---

## 2. Single-Writer `.studio/*.json` Contracts

Retry Windows NTFS atomic renames 3–5× (25–50 ms backoff) on `EPERM`/`EACCES`/`EBUSY`.

| Path | Writer | Role / Key Fields |
|---|---|---|
| `.studio/manifest.json` | Codex | Scenes, assets, entity dossiers, animations, sounds, `canvasZones` |
| `.studio/review-queue.json` | Studio | `{ revision, projectId, items[] }` — flushed before `inbox-state.json` |
| `.studio/inbox-state.json` | Studio | `{ revision }` bump signaling unread queue changes |
| `.studio/queue-acks.json` | Codex | `lastSeenRevision`, `lastSeenCrashMtime`, `lastSeenFlaggedMtime`, per-`itemId` `in_progress \| done \| skipped` |
| `.studio/tasks.json` | Codex/bridge | Live Kanban tasks, subagent steps, timers, Before/After proof |
| `.studio/canvas.json` | Studio+Codex | `{ boards: [{ id, name, nodes[], edges[], strokes[], camera? }] }`; merge by `boardId`/`nodeId` (`POST /api/canvas/patch` or atomic read-merge-write) preserving user `human_prompt`, `selectedByBoss`, `crossedOut`, `strokes`, and `camera` while Astra adds `.studio/previews/canvas/` media, `ai_note`, `Risk:`, `animatedSprite`, `Done:` cards & `edges` |
| `.studio/ui-screens.json` | Codex | Real HUD/menu captures, style variants & semantic `data-ui-id`/`label`/`widget` tree for Game UI |
| `.studio/story-rules.json` | Studio+Codex | Story beats, chapters, branches, dialogue audio links, `When → Then` rules & Impact Recipes (merge by `nodeId`) |
| `.studio/animations.json` | Codex+Studio | Character clips (`.glb` + `anim-meta.json` + `.mp4`) & `Body` / `Face (GNM)` / `Video → 3D` takes |
| `.studio/live-tweaks.json` | `\` tuner | `{ updatedAt, projectId, scene, tweaks: [{ id, scene, objectPath, actorName?, category, property, label, oldValue, newValue }] }` |
| `.studio/last-session.json` | Codex | `{ lastVerifiedAction, knownDefect, nextSingleChange }` |
| `.studio/play-active.lock` | `play-wrapper`/Web | `{ mode: "standalone"\|"editor_pie"\|"web", pid?, startedAt, heartbeatAt }`; 3–5 s refresh, 12–15 s TTL |
| `.studio/play-lock-override.json` | Studio | `"Smooth Play"` pause flag for heavy local GPU jobs |
| `.studio/last-crash.log` | `play-wrapper` | PII-scrubbed crash summary |
| `.studio/project-id` | Setup/Codex | Anti-mixup ID matched against pasted queue `projectId` |
| `.studio/codex-heartbeat.json` | Lead agent | Active chat freshness per game (don't mutate `projects.json` per turn) |
| `.studio/art-standard.md` | Codex | Upgrade-pass visual coherence standard (§4) |
| `.studio/setup-log.md` | Codex | PII-scrubbed technical install/tool log (gitignored) |
| `.studio/previews/` | Codex/pipeline | `vN`/`vN-1` `.glb`, `anim-meta.json`, `.mp4`/`.webm`, sheets, `.wav`/`.ogg`, `refs/`, `uploads/` |
| `.studio/uploads/` | Studio | Gitignored custom robot face emotes / CEO image |
| `.studio/flagged/` | `Shift+\`/Web | Full frame + region crop + 30 s CPU-only rolling JSON input/event buffer |
| `.studio/custom-tabs/<tool>/` | Audited | Allowlisted sandboxed custom tools |
| `.studio/open-studio.cmd`, `.studio/play-game.cmd` | Setup | No-flash Windows launchers |

Global hub files under `~/.stream-game-studio/`: `projects.json`, `server.json`, `auth.secret`, `hub.log`, `current-release.json`, `learned-playbook.md`, `app/play-wrapper.mjs`.

**`review-queue.json` item schema**:
- `{ itemId, targetId?, tab, note, attachments[], action: "note"|"revert"|"rollback"|"apply-live-tweaks", createdAt }`
- Optional payload fields: `selectedParts?: [{ meshName, zoneLabel, bounds3D }]`, `selectedUiElements?: [{ id, label, path, parentId?, boundsPx?, wcagGrade?, contrastRatio? }]`, `propagation?: "global_consistent"|"this_screen_only"`, `liveTweaks?: [{ scene, objectPath, actorName?, property, oldValue, newValue }]`.

**Queue dispatch — Zero-Copy-Paste `Send Queue to Codex` (Astra chooses & verifies the best live transport on the user's PC, upgrading freely when newer Codex native push/channel features exist)**:
1. **Studio MCP Watch (`http://127.0.0.1:<port>/mcp`, Agentation pattern + `mcp_optional_startup_grace_ms = 5000`):** `studio_wait_for_queue` / `studio_get_queue` / `studio_ack_queue` — zero shell, zero token burn while waiting; delivers directly into the **same active Codex chat** during review / Persistent `∞` sessions.
2. **Native Codex Desktop IPC (`\\.\pipe\codex-ipc` on Windows / `/tmp/codex-ipc/*.sock` on macOS/Linux → `codex app-server` JSON-RPC `turn/start` & `turn/steer`):** probe on setup; if handshake succeeds for the active thread, inject directly even when idle.
3. **Typed Direct `codex exec resume <threadId>` (or `@openai/codex-sdk`):** enabled automatically when `codex --version` succeeds (`shell: false`, strictly reads `.studio/review-queue.json`), streaming progress live to `.studio/tasks.json` + Pixel Floor even when chat is idle *(Desktop sidebar `session_index.jsonl` may lag visually until reopened; Studio Kanban & game stay live)*.
4. **`codex://` deep link + secondary `Copy` fallback:** `codex://threads/<id>?prompt=Process%20my%20Studio%20queue` (1 Enter, zero clipboard) plus compact `Copy` button putting invisible `[STUDIO_QUEUE projectId=<id> name="<name>" rev=<N>]` on clipboard for manual pasting into another chat/model.
- **Cross-game guard:** fresher `codex-heartbeat.json` elsewhere shows `"Heads up: switch your Codex chat to [Game B] before sending"`; mismatch against `.studio/project-id` warns and keeps items pending.

### Canonical `manifest.json` Example

```json
{
  "projectId": "the-last-drive",
  "updatedAt": "2026-12-19T20:00:00Z",
  "categories": [{ "id": "characters", "label": "Characters", "tab": "assets", "subcategories": ["survivors"] }],
  "zones": [
    { "id": "zone-house-60s", "label": "House · 60s Prep" },
    { "id": "zone-highway-car", "label": "Highway Car Escape", "isCurrentScene": true }
  ],
  "canvasZones": [{ "id": "cz-highway", "label": "Highway Escape", "bounds": { "x": 0, "y": 0, "w": 1600, "h": 900 } }],
  "items": [
    {
      "id": "char-dad",
      "type": "model3d",
      "entityKind": "character",
      "category": "characters",
      "zoneIds": ["zone-house-60s", "zone-highway-car"],
      "name": "Dad (Driver)",
      "purpose": "Main survivor; drives & rations food/water",
      "version": "v2",
      "status": "approved",
      "originTier": "Playable Build",
      "previewPath": ".studio/previews/char-dad.glb",
      "prevPreviewPath": ".studio/previews/char-dad-v1.glb",
      "linkedAnimations": [
        { "id": "anim-dad-eat", "label": "Eating Food", "clipName": "AM_Dad_Eat", "sourcePath": "Content/Chars/Dad/Anims/AM_Dad_Eat.uasset" },
        { "id": "anim-dad-drive", "label": "Car Seat Idle", "clipName": "AS_Dad_Drive", "sourcePath": "Content/Chars/Dad/Anims/AS_Dad_Drive.uasset" }
      ],
      "linkedSounds": [
        { "id": "sfx-dad-chew", "label": "Eating Crunch SFX", "kind": "sfx", "audioPath": ".studio/previews/audio/dad-chew.wav", "whereUsed": "Highway Car Escape" },
        { "id": "vo-dad-ration", "label": "Ration Narration Line", "kind": "narration", "audioPath": ".studio/previews/audio/vo-ration-01.wav", "whereUsed": "Highway Car Escape" }
      ],
      "source": "existing",
      "tags": ["driver"]
    },
    { "id": "veh-family-car", "entityKind": "vehicle", "category": "vehicles-props", "zoneIds": ["zone-highway-car"], "name": "Family Station Wagon", "purpose": "Escape vehicle interior & exterior" },
    { "id": "env-highway-road", "entityKind": "environment", "category": "environments", "zoneIds": ["zone-highway-car"], "name": "Highway Asphalt & Pine Backdrop", "purpose": "Scrolling road, guardrails & trees" },
    { "id": "ui-ration-hud", "entityKind": "ui", "category": "game-ui", "zoneIds": ["zone-highway-car"], "name": "Food & Water Ration Screen", "purpose": "Per-member ration UI" }
  ]
}
```

- **Enums**: `entityKind`: `character | vehicle | prop | environment | ui | audio`; `source`: `existing | streamer | ai`.
- **Preview bridge**: `.glb` + `anim-meta.json` (velocities, arcs, phase beats, hitboxes), `.mp4`/`.webm` (`-movflags +faststart`), 2D sheets, `.wav`/`.ogg` (`vN`/`vN-1`).
- **Card labels**: WHAT it is, WHAT it's for, version, 6-tier `originTier` (`Playable Build | Live Gameplay | Scripted Capture | Offline Render | Motion Ref | Concept Art`), build pill (`In Playable Build` / `Preview Only — Not Merged`), and freshness (`Up to date` / `Updating…` / `Outdated` + `"Refresh with latest"`).

---

## 3. Core Studio Views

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
- **Auto-sync from Canvas & Studio**: whenever ideas/assets are generated or locked on **Canvas** (`✦ Done:`)—or characters, props, audio, or rules land in other tabs—automatically update the matching vault doc (`story-and-cast.md`, `look-and-sound.md`, `world-and-scenes.md`, `systems/<name>.md`, or a new `[[WikiLink]]` doc) so the Bible always mirrors the live game.
- **Visual-first & dynamic (never text walls)**: embed real **images, 3D model turntables/previews, object/character thumbnails, short clips, color swatches, inline audio players, and interactive cards** from `.studio/previews/` directly inside each doc (prefer `Nano Banana 3` for unrendered embeds; built-in fallback).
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

### Clean Sounds Lab

Game audio only (normalized `-14 LUFS` / `-6 dB`): `Space`/hover single-stream audition, waveform drag-region loop + attach chip, `Play over game music` A/B mix, `⭐` shortlist, where-used clip, `"Make another version"`, and feedback tags/notes.
AI handles DMCA-safe Foley sourcing and voice-changer/TTS pipelines behind the scenes (`See references/skills-and-craft.md §5`).

### Story & Rules / NPCs Workbench

- **Story/Events/Cinematics Graph** (`@xyflow/react`, `github.com/koronto11/ludo-npc-ai`): `Biomes/Items → Events → Branches → Endings`, `▶ Play from here`, collapsible Chapters, amber `⚠` orphan/dead-end dot, right-side `Test Conversation` switches, `▶ Hear Voice` (`references/skills-and-craft.md §5`), `Rewrite Selected Cards` (`Keep as-is` lock).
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

## 4. Existing-Game Hydration, Upgrade Pass & Entity Dossiers

Before the first `OPEN_STUDIO` handoff, hydrate **every** Studio tab (Canvas boards + screenshots + `✦` cards, dynamic Game Bible + `[[WikiLinks]]`, Assets, Animations, Game UI, Story & Rules, Sounds, Tasks) — skip flat dumps of raw names (`SM_Prop_43`, `Anim_19`, `SFX_08`).

- **`.studio/art-standard.md` Upgrade Pass**: explain in chat why unified art direction, lookup-first graphics (`TexelAtlas`/`Blueprint Bin`; `references/skills-and-craft.md §6–§7`), modular models/pivots, clean animations (`GNM`/handcraft), sharp UI, and real SFX + voice elevate the game.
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

---

## 5. Adaptive Playtest Menu (`\`), Free-Cam (`Shift+\`) & Live Tweaks

Auto-strip from release builds. Physical keys avoid collisions (`F1–F5`/`F7–F11` UE5 PIE, `F5–F11` Godot 4.4+, `F6`/`F7` Chrome/Edge, `Insert` on 60%/65% Wooting):
**`\` (`e.code === "Backslash"`)** opens Playtest Menu; **`Shift+\`** opens Quick Note / Free-Cam (suppressed in focused inputs). Show corner pill `\ Menu · Shift+\ Inspect`, clickable buttons, 1-click remap, and mention both in chat on playable builds.

- **`Shift+\` Paused Free-Cam & Sub-Part Picker**: pause → capture clean frame *before* overlay (WebGL w/o `preserveDrawingBuffer`: synchronous `renderer.render(scene, camera)` before `canvas.toBlob()`).
  Unlock Free-Cam (`WASD` + Mouse Look + Scroll speed), hover outline + name tag, Parent ↔ Child Breadcrumb (`Tab`/`Scroll`).
  Save `{ targetType: "3d"|"ui", entityId, subPartId, hierarchyPath[], [x,y,z] or rect, sceneId, tick, seed }`, Region Crop Box/Rect/Circle/Arrow (crop + full frame), note (`Enter` send, `Esc` cancel), and 30 s CPU-only rolling JSON buffer → `.studio/flagged/`.
- **Playtest Wave (`/api/voice-note`)**: corner pill `● Mic ON · N notes saved`; auto-captures screenshot + scene/UI state per spoken note.
- **Web middleware**: Vite dev-only (`apply: 'serve'`, `server: { host: '127.0.0.1' }`, `Host` + `Origin`/`Sec-Fetch-Site: same-origin`): `POST /__studio/flag` (`fetch()`, avoids `sendBeacon` 64 KB cap), `POST /__studio/play-lock` (releases on `visibilitychange` `hidden` & `pagehide`).
  Offer `Replay to this exact moment` on deterministic builds; magenta-checker shader-fail fallback.
- **`\` Live World Inspector** (`github.com/saturadev/satura-space`, `saturaspace.com/docs/tuner`): game-tailored controls for real lights, fog/post-process, cameras, characters/enemies, physics/vehicles, audio, HUD.
  `Pick Object` raycast + 60 FPS tuning + Spotlight `Focus Mode` (`Point camera at this`) → `.studio/live-tweaks.json` with `Reset Selected`, `Revert All`, `Apply Permanently (Send to AI)` (`action: "apply-live-tweaks"` → `review-queue.json` + bumps `inbox-state.json`).
  Translucent side panel, ≥13 px, WCAG AA, tabular numerals, search (`references/ui-and-game-hud-craft.md`).
- **Core controls**: `Master Volume / Mute` (also Title Screen), Camera & Feel sliders (`Distance/Height/Side Offset/FOV/Game Speed`), `Freeze Timers`, `Clean Arena / Hide Clutter`, `Reset Visuals`, `"3-Second Feature Test"` (`Test [New Feature] — Full Meter`).
  Also spawn/teleport/Skip Phase/God Mode/infinite resources/slow-mo (`1x/0.5x/0.25x`)/freeze-frame/guides/Visual Style Switcher.
- **Lock & background jobs**: refresh `.studio/play-active.lock` every 3–5 s (12–15 s TTL) so bots/PIE writes never hijack play (`"Hit Esc when ready to apply updates"`). Cloud prompts/art/builds stay active at `BelowNormal` priority; `"Smooth Play"` writes `.studio/play-lock-override.json`.

---

## 6. 2-Tier Automated E2E Gate

- **Tier 1 Fast Smoke (~15–30 s)**: hot-reload/PIE + screenshot + error log + FPS.
- **Tier 2 Full E2E**: boot → menu → core loop/interactables → win/lose → Day/Night lighting/exposure/HUD screenshots → loudness → FPS.
- **4-Bot Matrix & Fun Report** (`x.com/addyosmani/status/2132737146096353512`, `github.com/miandbits/playtest-lab`): seeded RNG + steppable headless clock across `Full Autopilot`, `Clumsy Human / Rookie` (200–350 ms, 1 main button — ≥40–60% win / sustained rallies), `Hold One Key / Lazy`, `Touch Nothing / AFK`.
  Fun Report tracks **Skill Gradient**, **Luck vs. Skill**, **Dominant Strategy**, **Tension Curve**. **Hard rule:** fixing agent must **NEVER** edit the test/check judging it. Capture real-engine clips for major visual/physics features.
- **Fresh-Eyes QA, Personas & Fuzzing**: zero-history QA subagents run abuse cases (pause mid-hazard, hold one key, AFK, spam), reporting only repros (**max 3 rounds**; rethink if still failing).
  AI Personas rate 10 s/60 s clarity + 3 confusing moments; fuzz state machines (`fast-check`/`Hypothesis`/scripted). Add a regression check for every live slip and log lessons to `~/.stream-game-studio/learned-playbook.md`.
- **Inspect & Play Harness**: dev-only `window.__GAME_DEBUG__` (or IPC: scene, pose, mode, readiness, draw calls, tris, streaming queue).
  Separate repeatable test scenes from real-input journey tests; run **90-frame percentile timing** (draw calls, tris, median/`p95`/max); keep permanent **doorway/threshold test** (`10 μm` either side, motion/grain off, both directions).
- **A/B Divergence**: from one saved state, run **A** (intended) and **B** (miss/wrong turn + recovery); log first divergent frame; fail on soft-lock, missing miss signal, or unrecoverable state.

| Step | 6-Step Verification Checklist |
|---|---|
| 1. Cold launch | Exact `PLAY_GAME` shortcut, clean dir, no warm caches or hardcoded paths |
| 2. Input stress | Hold, release, rapid reverse, interrupt, focus-loss, spam; non-color state read |
| 3. Outcome | 1 miss + 1 win + reset + win again (debug skip is not a playthrough) |
| 4. Performance | Median + `p95` + max visible hitch (not average FPS alone) |
| 5. Recording | Uncut take, decoded frames, verified audio-video sync |
| 6. Recovery | Survives lost chat / restart via `.studio/last-session.json` |

**No OBS popups / duplicate Editors**:
- Editor open → MCP: `unity-mcp` UTF + `Camera.targetTexture`, `Unreal_mcp` Functional Tests / `SceneCaptureComponent2D`, `Godot-MCP` + `SubViewport`.
- Editor closed → off-screen: `UE5 -RenderOffScreen -unattended -nosound`, `Unity -batchmode` without `-nographics` + `RenderTexture`, `Godot SubViewport` minimized, Playwright `--headless --use-gl=angle --use-angle=d3d11 --ignore-gpu-blocklist`.
- Verify 1–3 starter controls, `ESC` cursor release, and deliver a 3-line **Playtest Card** (controls + *"click inside the game"* + what's new).
