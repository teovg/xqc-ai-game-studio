# First-Run Setup, Stream Safety & Voice / Pedal Dictation

Automate safe steps. Warn in 1 line before global actions needing `Allow`.
Before any login, OAuth, API key, email/2FA, Windows File Picker, or private setting, show:

> **`⚠️ STREAM WARNING — MOVE TO YOUR OFF-STREAM MONITOR FIRST`**

Give a tiny plain-English click checklist only for manual steps.

## Contents
- [§1 AI Host Setup (Claude Code, Codex, Cursor, OpenCode) & Global State](#1-ai-host-setup-claude-code-codex-cursor-opencode--global-state)
- [§2 Voice Dictation & 3-Pedal State Machine](#2-free-global-voice-dictation--3-pedal-state-machine)
- [§3 Hardware, VRAM, Bitrate & 2nd-PC Offload](#3-hardware-vram-stream-bitrate--second-pc-offload)
- [§4 Multi-Model Strategy & Optional Bridges](#4-honest-multi-model-strategy--optional-bridges)

## 1. AI Host Setup (Claude Code, Codex, Cursor, OpenCode) & Global State

Detect which coding AI host the streamer is running and configure ONLY that host cleanly (never touch unrelated non-game chats):

### Option A — Claude Code (Opus 5.6 / Sonnet 5.6)
1. Install the 8 skill files verbatim into `~/.claude/skills/stream-game-studio/` (or `<game>/.claude/skills/stream-game-studio/`).
2. Create `<game>/CLAUDE.md` with `@AGENTS.md` on line 1 so Claude Code, Codex, Cursor, and OpenCode share one project map.
3. Register project MCPs in `<game>/.mcp.json` (`open_studio`, `texelatlas`, `blueprintbin`, and active Engine MCP; `claude mcp add --transport http blueprintbin https://blueprintbin.com/api/mcp`).
4. Add project-scoped deterministic **Hooks** in gitignored `<game>/.claude/settings.local.json`:
   - `PreToolUse` guard blocking accidental writes to secrets/tokens or rebuilds while `.studio/play-active.lock` is fresh (`≤15 s`).
   - `PostToolUse` lightweight JSON syntax validation on `.studio/*.json` writes.
5. Keep `~/.stream-game-studio` writable via `additionalDirectories` in `.claude/settings.local.json` (never echo resolved user paths in chat).

### Option B — Codex (and Universal `AGENTS.md` Hosts: Cursor / Antigravity / OpenCode)
1. Check `codex --help`, live docs, and `~/.codex/config.toml` first; keep `[permissions]` separate from legacy `[sandbox_workspace_write]`.
2. Back up `~/.codex/config.toml` to `~/.codex/config.toml.bak`; validate TOML syntax after edits and auto-rollback on error.
3. Scope game overrides to gitignored `<game>/.codex/config.toml` (keeps non-game chats clean).
4. Add `trust_level = "trusted"` per game in `~/.codex/config.toml` matching existing `[projects.*]` syntax (`'C:\Games\...'`, plus `'\\?\C:\...'` if used).
   Avoids Codex `#19281` silent untrusted fallback; verify no untrusted warning on startup.
5. Add the resolved absolute `~/.stream-game-studio` path (forward slashes `/`, not `~` on Windows) to `writable_roots`.
   Never echo that path in chat.
6. If restart is needed, stop and say: `"Restart your AI app once and say 'Continue Studio setup'"`.

```toml
# <game>/.codex/config.toml (probe exact schema first)
service_tier = "priority"          # or "fast" + /fast
web_search = "live"
model_reasoning_effort = "high"    # lead; pass "medium"/"low" to batch subagents
approval_policy = "on-request"     # never set approval_policy = "never"
approvals_reviewer = "auto_review" # or "guardian_subagent"
network_access = true
mcp_optional_startup_grace_ms = 5000 # keeps local open_studio MCP watcher visible on turn 1
writable_roots = ["<resolved-home>/.stream-game-studio"]

[features]
fast_mode = true
# Match installed multi-agent v2 schema: [features.multi_agent_v2] or [collab]
max_threads = 4
max_concurrent_threads_per_session = 4 # tune to PC + network headroom

# ~/.codex/config.toml
[projects.'C:\Games\...']
trust_level = "trusted"
```

- **Effort**: keep `high` on lead; reserve `xhigh` for 1 hard bug/architecture pass.
  Never leave `xhigh` global; pass `"medium"`/`"low"` explicitly to simple batch subagents.
- **Global state (`~/.stream-game-studio/`)**: `writable_roots` covers `personal-profile.md`, `learned-playbook.md`, and Studio Hub updates (`SKILL.md` §2). If you choose Studio MCP Watch for zero-copy queue dispatch, register `open_studio` per `references/studio-architecture.md` §2.
- **UE 5.9+ Experimental Unreal MCP**: enable `Unreal MCP` + `All Toolsets` (*Edit → Plugins*) and enable *Auto Start Server* (`port 8000`, `/mcp`). On Claude Code, install Epic's official MIT plugin (`/plugin install unreal-engine-skills-for-claude-code@claude-plugins-official` from `EpicGames/unreal-engine-skills-for-claude-code-plugin`; note its `SessionStart` bash hook uses Git Bash or WSL on Windows). Experimental, loopback-only, game-thread serialized.
- **Persistent Mode (`∞`)**: toggle **ON** with a clock budget (e.g., *"2 hours"* / *"3 hours"*) for AFK/multi-system sprints and **Target-Screenshot Look-Dev** (converging a locked-camera scene against a target image in incremental visual-diff passes); **OFF** for live Q&A/tweaks.
  Check in at ~15–20 min (blockout/framing before shaders, saving `Target vs Engine (Pass N)` checkpoints to Studio/Kanban) and before export.
  Ask side questions in a side thread; effort edits skip active turns—say *"wrap up & save checkpoint"*.

## 2. Free Global Voice Dictation & 3-Pedal State Machine

Ask in 1 neutral line before mentioning apps or installing voice dictation.

- **Spokenly** (`https://spokenly.app`, `spokenly.app/docs`): `$0` free forever (Win/Mac/Linux), local offline **Whisper / Parakeet**, zero cloud lag.
  Share `https://spokenly.app` and state plainly: zero affiliation with Spokenly.
- **Option A — Keyboard hotkey**: bind global push-to-talk in Spokenly for your AI chat + Studio; save it in **Help & Shortcuts**.
- **Option B — 3-Pedal State Machine** (AutoHotkey v2 on Windows / Hammerspoon on macOS): works with Claude Code, Codex, Cursor, T3 Code, and Studio without unfocused Send failures.
  - Set Spokenly to `Output mode = Copy to Clipboard` with `Quick Send` OFF (blocks stray `Ctrl+V`/`Enter` in games).
  - Bind pedals to `F13 / F14 / F15` (AHK-only) and Spokenly to `F16`, held by AHK after `≥200 ms`.
    Verify `SendInput` `VK_F16` works during the 60 s test.
  - Skip Win32 `ControlFocus` and pixel clicks. Verify your AI host's focus shortcut (e.g., Codex `Alt+L` / `Shift+Esc`, terminal focus for Claude Code) during setup.
  - Guard clipboard writes with `isInternalWrite` / `DllCall("GetClipboardSequenceNumber")` delta so `OnClipboardChange` preserves `Ctrl+C` and `"Copy Queue"`.
  - State flags: `isPedal1Down` (blocks 33 ms HID repeat), `awaitingTranscript`, `pendingSend`, `clipRestorePending`, `voiceDraft`.

```ahk
; AutoHotkey v2 guards — plus hold-timeout watchdog
OnExit (*) => SendInput("{F16 up}")
FocusAIChat(aiHwnd, key) {
    WinActivate(aiHwnd)
    if !WinWaitActive(aiHwnd, , 1)
        return false ; failed focus never types into game
    if (key != "")
        Send(key)
    return true
}
```

| Event | Window | Action |
| :--- | :--- | :--- |
| **P1 Hold `F13`** | Any | Ignore `<200 ms`. If `!clipRestorePending`, `savedClip := ClipboardAll()`. Hold `F16`. On `F13 up`, release `F16`, `awaitingTranscript = true` (`10–15 s` timeout). |
| `OnClipboardChange(1)` | Studio / AI Chat | Disarm. Focus AI Chat or Studio, `Ctrl+V`, wait `~200 ms`, restore `savedClip` via cancellable `SetTimer`. If `pendingSend == true`, run P2 send. |
| `OnClipboardChange(1)` | Game / Editor / Blender | Disarm. Keep focus; append to `voiceDraft`, restore `savedClip`. If `pendingSend == true`, run P2 send. |
| **P2 Tap `F14`** | `awaitingTranscript == true` | Set `pendingSend = true`; on timeout clear without `Enter`. |
| **P2 Tap `F14`** | Studio (`voiceDraft == ""`) | Send `Ctrl+Enter`. |
| **P2 Tap `F14`** | Game Play (`voiceDraft != ""`) | Send `POST http://127.0.0.1:<port>/api/voice-note` (see note below). Clear `voiceDraft` only on `2xx` + soft `.wav` chime (skip `SoundBeep`). |
| **P2 Tap `F14`** | AI Chat / non-Play Editor+Blender (`voiceDraft != ""`) | `FocusAIChat` → paste `voiceDraft`, clear → `~200 ms` → `Enter` → restore `savedClip`. No blind `Enter` if empty. |
| **P3 Tap `F15`** | Recording / awaiting | `Escape`, release `F16`, clear flags. |
| **P3 Tap `F15`** | `voiceDraft != ""` | Clear `voiceDraft` (keep game focus). |
| **P3 Tap `F15`** | Otherwise | `FocusAIChat` → `Ctrl+A` / `Cmd+A` → `Backspace`. |

- **Voice-note POST**: include `Host` + `X-Studio-Secret`, resolving `projectId` from the single fresh `.studio/play-active.lock` (`≤15 s` TTL); respect mute on the `.wav` chime.
- **60% & ISO keyboards**: persist playtest key remaps in `.studio/playtest-prefs.json` so ANSI 60% (Wooting) and ISO (ES/UK/DE) layouts never clash.

- **UIPI & test**: match Admin/UIAccess elevation for elevated games. Give a 3-line cheat sheet; test all 3 pedals inside the game in 60 seconds.

## 3. Hardware, VRAM, Stream Bitrate & Second-PC Offload

Measure real headroom while OBS + engine run (never guess caps): CPU, RAM, GPU/VRAM, NVENC encoder load, free disk, and upload/download (cloud MCPs like ElevenLabs use 0 VRAM).

- **2nd-PC check & Max-Speed Parallel Compute**: ask calmly in 1 line if a second PC is on the LAN; record specs/GPU in `~/.stream-game-studio/personal-profile.md`. Never show IPs, keys, usernames, or resolved paths.
- **Git Worktrees & Multi-Chat Parallel Lanes (Zero Waiting on Spinners)**:
  - Keep **1 Main Chat (`[MAIN] <Game>`)** for the active playable build and split independent work (new level variants, 3D asset batches, shader/audio passes, UI redesigns) into **isolated `git worktree` lanes + separate chats/workers** (`git worktree add ../<game>-<lane> -b feat/<lane>`), assigning distinct dev/preview ports per worktree so the streamer keeps playing or sketching while AI builds in parallel.
  - **Speed-First Progressive Loop**: never leave the streamer staring at a spinner on **Canvas** or **Level Blockout**. Return a fast visual/greybox preview first (`Bob 3D` in ms, fast concept pass, or 3 parallel workers), then refine asynchronously on **PC #2** using maximum safe concurrency bounded only by measured RAM/VRAM/OBS headroom.
- **Offload over private LAN/SSH** (never expose LAN IPs on stream):

| Workload | 2nd-PC Offload Targets |
| :--- | :--- |
| **Voice / audio AI** | Voice conversion (`ChatterboxVC`, `Seed-VC`, `Applio`), TTS (`Qwen3-TTS`, `Orpheus`, `Zonos`, `Voicebox`), Foley (`MMAudio`, `TangoFlux`) |
| **3D / face / mocap** | `Bob 3D` (`bob-gpu` batch renders), `TRELLIS.2` (24 GB VRAM, Linux-WSL2), `StableGen` (Blender+ComfyUI multi-view re-texturing), `AssetFurnace` (`image-to-3dlab`), `Angelo` / `Baku` Cycles & contact sheets, `Google GNM` (Head + Body), `SAM 3D Body`, `video2rig` (DINOv2 rig fitting) |
| **Builds / tests / variants** | Parallel `git worktree` level variants (`Try A/B/C`), subagent compiles, headless 4-Bot E2E/Playwright runs, shader/lightmap bakes |

- **Windows RAM headroom guard**: alongside VRAM, check free Windows RAM before engine rebuilds or automation tests while a playtest is open (e.g., an active UE5 playtest holding ~12–14 GB). If `< 6 GB` remains, pause and ask in 1 plain line before closing the active playtest run.
- **GPU/VRAM & 1 Editor**: keep one engine Editor open.
  Route 3D via **`Bob 3D` (`Bndrwe/bob`, MIT, 0% VRAM, 265× faster than Blender)** + `wrong.systems/stack/` (`Hullyeah`/`Sculta`) + `Kiln` + `Baku` / `Angelo` + native gen even if asked to *"use Blender"*; stock Blender is fallback only.
  See `references/tools-and-pipelines.md` §4.
- **UE5 build lock**: on `UnrealBuildTool`/`UAT` collision, show: *"[Game A] is finishing its build — [Game B] will package right after"*.
- **Disk & `OneDrive`**: warn in 1 line if in `OneDrive` (locks builds, eats upload) or low disk; never move/delete files unasked.
- **Play While Iterating**: keep cloud prompts/gen running; run heavy local GPU/builds at `BelowNormal` (defer only live-PIE edits/bots). Offer **"Smooth Play"** toggle in Studio.
- **Bitrate**: cap concurrent downloads and fan-out bursts while live; warn if multiple games risk dropped frames.
- **Global files (`~/.stream-game-studio/`)**: update `personal-profile.md` (PC tier, 2nd-PC specs, MCPs, pairings, prefs) and `learned-playbook.md` (tools, assets, upgrades).
  Re-measure and re-tune `config.toml` after hardware, VM, engine, or model changes.

## 4. Honest Multi-Model Strategy, Speed Routing & Optional Bridges

Capabilities shift every few months. Share calmly when asked *why* pairing models helps—zero hype, zero ad tone, zero affiliation with any vendor or tool. Prioritize **iteration speed + parallel lanes** so slow heavy passes run in side worktrees/chats while fast models keep visual QA and Canvas moving:

| Game Job | Current Fit (Late 2026) | Role & Speed Tradeoff |
| :--- | :--- | :--- |
| **3D assets/classes, gameplay systems, levels & architecture** | **Claude Opus 5.6** *(+ Fable 5.2 for early brainstorming)* | Best creative/spatial jump on 3D classes, custom editors, level building & complex systems; slower per turn → run heavy builds/variants in parallel `git worktree` chats so live iteration never stalls. |
| **Fast visual QA, image/audio audits, targeted fixes & `Persistent ∞` look-dev** | **GPT-6.3 Astra** (Codex) | Faster turnaround for inspecting contact sheets/screenshots, auditing audio/mixes, rapid refactors, parallel batch workers, and long `Persistent ∞` Target-Screenshot convergence loops. |
| **Video/clip review & outside second eyes** | **Gemini 4 Hydrogen** *(video/audio playtest clips)* & **Gemini 4 Neon** *(UI/visual critic)* | Fast multimodal review of gameplay recordings/VOD clips (Hydrogen) and plain-English UI/visual second opinions (Neon). |
| **High-impact Studio visuals** | **Nano Banana 3** *(built-in image gen fallback)* | Cleaner Canvas concepts, Game Bible hero art, Target Gameplay/HUD mockups, greybox repaints, and 4-view turnarounds than default chat image gen. Never waste it on tiny loop/storyboard node icons. |
| **Motion & VFX video refs** | **Muse Video 2** *(faster)* / **Kling 4.5** / **Seedance 2.6** / **Veo** | Fast clips for VFX shaders and first/last-frame 3D animation pose extraction (`video2rig`). |

- **Gameplay loop first**: prove the core loop in a small build before heavy visual polish.
- **Honest tech fit**: **Three.js** is browser tech, not a native desktop engine (UE5/Unity/Godot).
- **Auto-3D caveat**: treat raw one-click meshes (**Tripo**) as silhouette studies; rebuild moving hero parts modularly with real pivots (`references/tools-and-pipelines.md` §4).
- **Image gen upgrade (optional, zero affiliation)**: if the streamer has a Google/Gemini key or sub, calmly suggest wiring **Nano Banana 3** (off-stream via `⚠️ STREAM WARNING`) for high-impact Studio visuals (Canvas, Game Bible hero embeds, repaints, HUD mockups — NOT tiny loop icons); otherwise use your AI's built-in image gen without blocking.
- **Start simple**: stay in your main AI (Claude Code / Codex / Cursor); drop a screenshot into another model tab for a quick critique when stuck.
- **Optional bridges** (skip in onboarding; zero affiliation): if tab-juggling or 2nd-PC wiring gets annoying, try **Orca** (`github.com/stablyai/orca`, remote SSH workers + git worktrees)
  or **T3 Code** (Linked Environments).
