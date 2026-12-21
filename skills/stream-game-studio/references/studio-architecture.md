# Open Studio Architecture, Live Wiring, Security & Data Contracts

Pointers: Studio tab UX, Canvas, Game Bible, Story & Gameplay Loop Builder, and existing-game hydration → `references/studio-views.md`; Playtest Menu (`\`) & E2E → `references/playtest-and-e2e.md`; tokens, motion & visual review blockers → `references/ui-and-game-hud-craft.md`; Codex CLI, pedals & 2nd-PC → `references/first-run-setup.md`.

## Contents
- [§1 Architecture, Live `server.mjs` Wiring, Launchers & Stream Security](#1-architecture-live-servermjs-wiring-launchers--stream-security)
- [§2 Single-Writer `.studio/*.json` Contracts & Queue Dispatch](#2-single-writer-studiojson-contracts--queue-dispatch)

---

## 1. Architecture, Live `server.mjs` Wiring, Launchers & Stream Security

### Global Install & Immutable Releases

Install once into `~/.stream-game-studio/app/` by copying `studio-template/` from `github.com/teovg/xqc-ai-game-studio`. Keep each game repo lightweight (`.studio/` + `docs/game-bible/*.md`), register it in `~/.stream-game-studio/projects.json`, write `<game>/.codex/config.toml`, and set `trust_level = "trusted"`.

- **Build & swap**: install `studio-template/package.json` once, build to `releases/<buildId>/`, pass headless Playwright QA, atomically swap `~/.stream-game-studio/current-release.json` (`{ current, previous }`, NTFS retry). Keep `vN-1` for `/assets/*`, prune `vN-2+`, serve `index.html` with `Cache-Control: no-store`.
- **Zero-restart UI updates**: only `server.mjs` edits restart Hub; emit `{ releaseId }` over SSE `hello`/updates so open tabs prompt `"Studio updated — Reload"` preserving drafts.
- **Fallback & tabs**: if `studio-template/` is unreachable offline, run a 2-stage build using MIT/Apache libs (`references/ui-and-game-hud-craft.md`) or vendored ESM without Node. In `studio-template/`, tabs are flat `src/tabs/<Name>Tab.tsx` modules styled via `src/index.css` semantic Light/Dark tokens (`.studio-dark`); use `src/tabs/<tab>/index.tsx` + `src/theme.css` only when scaffolding from scratch offline.
- **Preserve shell**: keep TopBar order, Light/Dark WCAG AA tokens, `Model Parts` tree + silhouette outline, UI Smart Picker + `Layers` + `Tools`, inline chips, Version Dropdown, dockable Game Bible, Thariq Canvas (left dock, Quick-Add, `+` connectors), Entity Dossiers, bold-arrow visual Story & Gameplay Loop Builder, and H+V splitters.
  Fix context mismatches proactively; add `.studio/custom-tabs/<tool>/` only when needed.
- **NO external cloud boards or GUI Computer Use for Studio diagrams**: NEVER open logged-in cloud apps (`Google Slides`, `Google Docs`, `Google Drive`, `Sheets`, personal Chrome profiles) for storyboards/notes on stream (instant DOX risk). NEVER fall back to slow, cursor-hijacking desktop **Computer Use** or external whiteboard apps (`Obsidian`, `Excalidraw`, `MS Paint`) to arrange gameplay loops or storyboards when `OPEN_STUDIO` updates `.studio/story-rules.json`, `.studio/canvas.json`, and `docs/game-bible/*.md` directly via local `server.mjs` + SSE + optional `open_studio` MCP.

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
| UI / Story & Loop / Mocap | `.studio/ui-screens.json`, `.studio/story-rules.json`, `.studio/animations.json` + SSE | Real screenshots, HUD tree, visual gameplay-loop cards (`iconKey`/screenshot, `summary`, editable `details[]`, `bibleDocSlug`/`bibleSectionId` + live two-way sync with `docs/game-bible/*.md`, bold attached arrows, routing/zoom, inline node & whole-loop feedback queued under `tab: "systems"`), dialogue/rules, webcam/`GNM`/dual-angle rig takes — 100% data-driven, zero hardcoded TSX demos |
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

## 2. Single-Writer `.studio/*.json` Contracts & Queue Dispatch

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
| `.studio/story-rules.json` | Studio+Codex | `{ nodes: [{ id, kind, scene, tone, title, subtitle, summary, details[], media?: [{ id, name, src, kind }], bibleDocSlug?, bibleSectionId?, bibleSectionTitle?, bibleExcerpt?, image?, iconKey?, x, y }], edges[], arrowWeight?: "normal"\|"bold"\|"huge", edgeRouting?: "orthogonal"\|"straight"\|"curved", zoom?, rules[], loopFeedback? }` — merge by `nodeId` (preserving user drags/visuals/details/media/edges) with live **two-way sync** to matching `docs/game-bible/*.md` sections via `server.mjs` + SSE |
| `.studio/animations.json` | Codex+Studio | Character clips (`.glb` + `anim-meta.json` + `.mp4`) & `Body` / `Face (GNM)` / `Video → 3D` takes |
| `.studio/live-tweaks.json` | `\` tuner | `{ updatedAt, projectId, scene, tweaks: [{ id, scene, objectPath, actorName?, category, property, label, oldValue, newValue }] }` |
| `.studio/last-session.json` | Codex | `{ lastVerifiedAction, knownDefect, nextSingleChange }` |
| `.studio/play-active.lock` | `play-wrapper`/Web | `{ mode: "standalone"\|"editor_pie"\|"web", pid?, startedAt, heartbeatAt }`; 3–5 s refresh, 12–15 s TTL |
| `.studio/play-lock-override.json` | Studio | `"Smooth Play"` pause flag for heavy local GPU jobs |
| `.studio/last-crash.log` | `play-wrapper` | PII-scrubbed crash summary |
| `.studio/project-id` | Setup/Codex | Anti-mixup ID matched against pasted queue `projectId` |
| `.studio/codex-heartbeat.json` | Lead agent | Active chat freshness per game (don't mutate `projects.json` per turn) |
| `.studio/art-standard.md` | Codex | Upgrade-pass visual coherence standard (`references/studio-views.md §2`) |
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
