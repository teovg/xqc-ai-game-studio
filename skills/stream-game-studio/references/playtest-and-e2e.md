# Playtest Menu (`\`), Free-Cam (`Shift+\`), Live Tweaks & 2-Tier E2E Gate

Pointers: Studio Hub & `.studio/*.json` contracts → `references/studio-architecture.md`; Studio views & gameplay loop builder → `references/studio-views.md`; HUD/UI tokens & review blockers → `references/ui-and-game-hud-craft.md`.

## Contents
- [§1 Adaptive Playtest Menu (`\`), Free-Cam (`Shift+\`), Live Tweaks & RAM Guard](#1-adaptive-playtest-menu--free-cam-shift-live-tweaks--ram-guard)
- [§2 2-Tier Automated E2E Gate](#2-2-tier-automated-e2e-gate)

---

## 1. Adaptive Playtest Menu (`\`), Free-Cam (`Shift+\`), Live Tweaks & RAM Guard

Auto-strip from release builds. Physical keys avoid collisions (`F1–F5`/`F7–F11` UE5 PIE, `F5–F11` Godot 4.4+, `F6`/`F7` Chrome/Edge, `Insert` on 60%/65% Wooting):
**`\` (`e.code === "Backslash"`)** opens Playtest Menu; **`Shift+\`** opens Quick Note / Free-Cam (suppressed in focused inputs). Show corner pill `\ Menu · Shift+\ Inspect`, clickable buttons, and 1-click remap persisted in **`.studio/playtest-prefs.json`** (handles ANSI 60% & ISO ES/UK/DE keyboards cleanly). **Auto-hide the debug pill** during automated Studio/Story/E2E/promo screenshots so captures stay 100% clean. Mention both keys in chat on playable builds.

- **`Shift+\` Paused Free-Cam & Sub-Part Picker**: pause → capture clean frame *before* overlay (WebGL w/o `preserveDrawingBuffer`: synchronous `renderer.render(scene, camera)` before `canvas.toBlob()`).
  Unlock Free-Cam (`WASD` + Mouse Look + Scroll speed), hover outline + name tag, Parent ↔ Child Breadcrumb (`Tab`/`Scroll`).
  Save `{ targetType: "3d"|"ui", entityId, subPartId, hierarchyPath[], [x,y,z] or rect, sceneId, tick, seed }`, Region Crop Box/Rect/Circle/Arrow (crop + full frame), note (`Enter` send, `Esc` cancel), and 30 s CPU-only rolling JSON buffer → `.studio/flagged/`.
- **Playtest Wave (`/api/voice-note`)**: corner pill `● Mic ON · N notes saved`; auto-captures screenshot + scene/UI state per spoken note.
- **Web middleware**: Vite dev-only (`apply: 'serve'`, `server: { host: '127.0.0.1' }`, `Host` + `Origin`/`Sec-Fetch-Site: same-origin`): `POST /__studio/flag` (`fetch()`, avoids `sendBeacon` 64 KB cap), `POST /__studio/play-lock` (releases on `visibilitychange` `hidden` & `pagehide`).
  Offer `Replay to this exact moment` on deterministic builds; magenta-checker shader-fail fallback.
- **`\` Live World Inspector** (`github.com/saturadev/satura-space`, `saturaspace.com/docs/tuner`): game-tailored controls for real lights, fog/post-process, cameras, characters/enemies, physics/vehicles, audio, HUD.
  `Pick Object` raycast + 60 FPS tuning + Spotlight `Focus Mode` (`Point camera at this`) → `.studio/live-tweaks.json` with `Reset Selected`, `Revert All`, `Apply Permanently (Send to AI)` (`action: "apply-live-tweaks"` → `review-queue.json` + bumps `inbox-state.json`).
  Translucent side panel, ≥13 px, WCAG AA, tabular numerals, search (`references/ui-and-game-hud-craft.md`).
- **Core controls & Genre-Adaptive In-Game AI Debug Panel (SRDebugger · Unreal Gameplay Debugger · Satura · ImGui patterns)**:
  - **Tailor to the actual game (never a generic boilerplate menu):** Design the in-game `\` Debug & Playtest Panel around *this specific game's* core mechanics and friction points — e.g., *combat/roguelike*: hitbox/hurtbox + i-frame flash + spawn any enemy/boss + instant upgrade roll; *driving/survival*: fuel/speed/handling sliders + force next highway event + time-of-day/weather scrub; *tower defense*: wave jump + range/path rings + instant gold; *sports/arcade*: ball-arc/physics trail + instant overtime + AI difficulty flip; *platformer*: jump-arc ghost + coyote indicator + checkpoint warp.
  - **Essentials**: `Master Volume / Mute` (also Title Screen), Camera & Feel sliders (`Distance/Height/Side Offset/FOV/Game Speed`), `Freeze Timers`, `Clean Arena / Hide Clutter`, `Reset Visuals`, **`Save shot to Canvas / Story step…`** (captures clean frame straight to Studio without leaving the game), and `"3-Second Feature Test"` (`Test [New Feature] — Full Meter`).
  - **Pinned Live-Tuning Mini-HUD (SRDebugger / Satura)**: let the streamer pin 2–4 favorite sliders on screen while closing the rest of `\` so feel tweaks happen live during combat without reopening the menu.
  - **Modular Visual Debug Layers (Unreal Gameplay Debugger / Godot Theatre)**: 1-click toggles (and AI-callable via `window.__GAME_DEBUG__` or MCP!) for **`1` Hitboxes & Colliders**, **`2` NavMesh & Agent Paths**, **`3` AI Brain State & Sight/Hearing Cones**, **`4` Audio Emitters**, **`5` Frametime Sparkline (`p95`)** — plus crosshair-lock onto any enemy/NPC to inspect its live state & variables!
  - **Step-Frame, Watchers & 1-Click "Save Bug Repro Bundle" (Deterministic Replay)**: add **`+1 Frame Step`** (while paused), live **Variable Watchers** (3–5 key fields flashing on change: `PlayerState`, `Grounded`, `Velocity`, `EnemyAI`, `Cooldown`), and a 1-click **`Save Bug Repro → AI`** button that dumps `.studio/flagged/repro-<ts>.json` (clean frame + optional hitbox/navmesh frame + 30 s input/state-delta ring buffer + RNG seed + exact tick + console errors) so the AI replays deterministically to the exact failing frame and turns it into a permanent regression fixture!
  - When adding a new character from a phone video (`references/tools-and-pipelines.md §5`), wire a **1-key instant test-spawn** (e.g., `"Press Enter to start directly facing [Name]"`) alongside the unchanged regular opening, plus a short `.mp4` animation preview.
  - Also spawn/teleport/Skip Phase/God Mode/infinite resources/slow-mo (`1x/0.5x/0.25x`)/freeze-frame/guides/Visual Style Switcher.
- **Lock, RAM Headroom Guard & background jobs**:
  - Refresh `.studio/play-active.lock` every 3–5 s (12–15 s TTL) so bots/PIE writes never hijack play (`"Hit Esc when ready to apply updates"`). Cloud prompts/art/builds stay active at `BelowNormal` priority; `"Smooth Play"` writes `.studio/play-lock-override.json`.
  - **Windows RAM Headroom Guard**: before running heavy engine rebuilds or automation tests while a playtest is open (e.g., a UE5 playtest holding ~12–14 GB RAM), check **free Windows RAM** alongside GPU/VRAM. If `< 6 GB` headroom remains, pause and ask in 1 plain line: *"The open playtest is using ~X GB RAM, leaving low memory for the rebuild — close it so I can rebuild and test?"* before closing the active run.

---

## 2. 2-Tier Automated E2E Gate

- **Tier 1 Fast Smoke (~15–30 s)**: hot-reload/PIE + screenshot + error log + FPS.
- **Tier 2 Full E2E**: boot → menu → core loop/interactables → win/lose → Day/Night lighting/exposure/HUD screenshots → loudness → FPS.
- **4-Bot Matrix & Fun Report** (`x.com/addyosmani/status/2132737146096353512`, `github.com/miandbits/playtest-lab`): seeded RNG + steppable headless clock across `Full Autopilot`, `Clumsy Human / Rookie` (200–350 ms, 1 main button — ≥40–60% win / sustained rallies), `Hold One Key / Lazy`, `Touch Nothing / AFK`.
  Fun Report tracks **Skill Gradient**, **Luck vs. Skill**, **Dominant Strategy**, **Tension Curve**. **Hard rule:** fixing agent must **NEVER** edit the test/check judging it. Capture real-engine clips for major visual/physics features.
- **Fresh-Eyes QA, Personas & Fuzzing**: zero-history QA subagents run abuse cases (pause mid-hazard, hold one key, AFK, spam), reporting only repros (**max 3 rounds**; rethink if still failing).
  AI Personas rate 10 s/60 s clarity + 3 confusing moments; fuzz state machines (`fast-check`/`Hypothesis`/scripted). Add a regression check for every live slip and log lessons to `~/.stream-game-studio/learned-playbook.md`.
- **Inspect & Play Harness + AI Visual/Runtime Debug Bridge**: dev-only `window.__GAME_DEBUG__` (or engine MCP / `godot-theatre` / `debugmcp/mcp-debugger` for native C++/Rust breakpoints): expose `getState()`, `toggleHitboxes()`, `toggleNavmesh()`, `toggleAiOverlay()`, `stepFrames(n)`, `saveSnapshot()`, `loadSnapshot()`, `teleport()`, `spawn()`, draw calls, tris, and streaming queue. Let the AI enable visual debug layers, take screenshots to *see* hitbox/navmesh/AI bugs directly, fix, and re-verify! **Anti-"Exit 0 Blindspot":** compiling or exiting `0` never proves a fix—compare the recorded Bug Repro trace against the post-fix run (first-divergence check) and keep it as a permanent regression fixture.
  Separate repeatable test scenes from real-input journey tests; run **90-frame percentile timing** (draw calls, tris, median/`p95`/max); keep permanent **doorway/threshold test** (`10 μm` either side, motion/grain off, both directions); and enforce an **Audio Clipping & Mute Gate** (peak `<= -1 dBFS`, `-14 LUFS` music/ambience, zero residual hum/SFX leakage when Master Mute is ON).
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
