# First-Run Setup, Stream Safety & Voice / Pedal Dictation

Automate safe steps. Warn in 1 line before global actions needing `Allow`.
Before any login, OAuth, API key, email/2FA, Windows File Picker, or private setting, show:

> **`⚠️ STREAM WARNING — MOVE TO YOUR OFF-STREAM MONITOR FIRST`**

Give a tiny plain-English click checklist only for manual steps.

## Contents
- [§1 Codex Speed, Autonomy & Global Studio State](#1-codex-speed-autonomy--global-studio-state)
- [§2 Voice Dictation & 3-Pedal State Machine](#2-free-global-voice-dictation--3-pedal-state-machine)
- [§3 Hardware, VRAM, Bitrate & 2nd-PC Offload](#3-hardware-vram-stream-bitrate--second-pc-offload)
- [§4 Multi-Model Strategy & Optional Bridges](#4-honest-multi-model-strategy--optional-bridges)

## 1. Codex Speed, Autonomy & Global Studio State

1. Check `codex --help`, live docs, and `~/.codex/config.toml` first; keep `[permissions]` separate from legacy `[sandbox_workspace_write]`.
2. Back up `~/.codex/config.toml` to `~/.codex/config.toml.bak`; validate TOML syntax after edits and auto-rollback on error.
3. Scope game overrides to gitignored `<game>/.codex/config.toml` (keeps non-game chats clean).
4. Add `trust_level = "trusted"` per game in `~/.codex/config.toml` matching existing `[projects.*]` syntax (`'C:\Games\...'`, plus `'\\?\C:\...'` if used).
   Avoids Codex `#19281` silent untrusted fallback; verify no untrusted warning on startup.
5. Add the resolved absolute `~/.stream-game-studio` path (forward slashes `/`, not `~` on Windows) to `writable_roots`.
   Never echo that path in chat.
6. If restart is needed, stop and say: `"Restart Codex once and say 'Continue Studio setup'"`.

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
- **UE 5.9+ Experimental Unreal MCP**: enable `Unreal MCP` + `All Toolsets` (*Edit → Plugins*).
  Enable *Auto Start Server* (`port 8000`, `/mcp`) under *Editor Preferences → Agentic Workflows → Model Context Protocol* and emit Codex config.
  Experimental, loopback-only, game-thread serialized.
- **Persistent Mode (`∞`)**: toggle **ON** with a clock budget (e.g., *"2 hours"* / *"3 hours"*) for AFK/multi-system sprints and **Target-Screenshot Look-Dev** (converging a locked-camera scene against a target image in incremental visual-diff passes); **OFF** for live Q&A/tweaks.
  Check in at ~15–20 min (blockout/framing before shaders, saving `Target vs Engine (Pass N)` checkpoints to Studio/Kanban) and before export.
  Ask side questions in a side thread; effort edits skip active turns—say *"wrap up & save checkpoint"*.

## 2. Free Global Voice Dictation & 3-Pedal State Machine

Ask in 1 neutral line before mentioning apps or installing voice dictation.

- **Spokenly** (`https://spokenly.app`, `spokenly.app/docs`): `$0` free forever (Win/Mac/Linux), local offline **Whisper / Parakeet**, zero cloud lag.
  Share `https://spokenly.app` and state plainly: zero affiliation with Spokenly.
- **Option A — Keyboard hotkey**: bind global push-to-talk in Spokenly for Codex + Studio; save it in **Help & Shortcuts**.
- **Option B — 3-Pedal State Machine** (AutoHotkey v2 on Windows / Hammerspoon on macOS): fixes Codex-only pedals and unfocused Send failures.
  - Set Spokenly to `Output mode = Copy to Clipboard` with `Quick Send` OFF (blocks stray `Ctrl+V`/`Enter` in games).
  - Bind pedals to `F13 / F14 / F15` (AHK-only) and Spokenly to `F16`, held by AHK after `≥200 ms`.
    Verify `SendInput` `VK_F16` works during the 60 s test.
  - Skip Win32 `ControlFocus` and pixel clicks. Verify Codex's focus shortcut in *Codex Settings → Keyboard Shortcuts* (`Alt+L` / `Shift+Esc`).
  - Guard clipboard writes with `isInternalWrite` / `DllCall("GetClipboardSequenceNumber")` delta so `OnClipboardChange` preserves `Ctrl+C` and `"Copy Queue"`.
  - State flags: `isPedal1Down` (blocks 33 ms HID repeat), `awaitingTranscript`, `pendingSend`, `clipRestorePending`, `voiceDraft`.

```ahk
; AutoHotkey v2 guards — plus hold-timeout watchdog
OnExit (*) => SendInput("{F16 up}")
FocusCodex(codexHwnd, key) {
    WinActivate(codexHwnd)
    if !WinWaitActive(codexHwnd, , 1)
        return false ; failed focus never types into game
    Send(key)
    return true
}
```

| Event | Window | Action |
| :--- | :--- | :--- |
| **P1 Hold `F13`** | Any | Ignore `<200 ms`. If `!clipRestorePending`, `savedClip := ClipboardAll()`. Hold `F16`. On `F13 up`, release `F16`, `awaitingTranscript = true` (`10–15 s` timeout). |
| `OnClipboardChange(1)` | Studio / Codex | Disarm. Focus Codex or Studio, `Ctrl+V`, wait `~200 ms`, restore `savedClip` via cancellable `SetTimer`. If `pendingSend == true`, run P2 send. |
| `OnClipboardChange(1)` | Game / Editor / Blender | Disarm. Keep focus; append to `voiceDraft`, restore `savedClip`. If `pendingSend == true`, run P2 send. |
| **P2 Tap `F14`** | `awaitingTranscript == true` | Set `pendingSend = true`; on timeout clear without `Enter`. |
| **P2 Tap `F14`** | Studio (`voiceDraft == ""`) | Send `Ctrl+Enter`. |
| **P2 Tap `F14`** | Game Play (`voiceDraft != ""`) | Send `POST http://127.0.0.1:<port>/api/voice-note` (see note below). Clear `voiceDraft` only on `2xx` + soft `.wav` chime (skip `SoundBeep`). |
| **P2 Tap `F14`** | Codex / non-Play Editor+Blender (`voiceDraft != ""`) | `FocusCodex` → paste `voiceDraft`, clear → `~200 ms` → `Enter` → restore `savedClip`. No blind `Enter` if empty. |
| **P3 Tap `F15`** | Recording / awaiting | `Escape`, release `F16`, clear flags. |
| **P3 Tap `F15`** | `voiceDraft != ""` | Clear `voiceDraft` (keep game focus). |
| **P3 Tap `F15`** | Otherwise | `FocusCodex` → `Ctrl+A` / `Cmd+A` → `Backspace`. |

- **Voice-note POST**: include `Host` + `X-Studio-Secret`, resolving `projectId` from the single fresh `.studio/play-active.lock` (`≤15 s` TTL); respect mute on the `.wav` chime.

- **UIPI & test**: match Admin/UIAccess elevation for elevated games. Give a 3-line cheat sheet; test all 3 pedals inside the game in 60 seconds.

## 3. Hardware, VRAM, Stream Bitrate & Second-PC Offload

Measure real headroom while OBS + engine run (never guess caps): CPU, RAM, GPU/VRAM, NVENC encoder load, free disk, and upload/download (cloud MCPs like ElevenLabs use 0 VRAM).

- **2nd-PC check**: ask calmly in 1 line if a second PC is on the LAN; record specs/GPU in `~/.stream-game-studio/personal-profile.md`. Never show IPs, keys, usernames, or resolved paths.
- **Offload over private LAN/SSH** (never expose LAN IPs on stream):

| Workload | 2nd-PC Offload Targets |
| :--- | :--- |
| **Voice / audio AI** | Voice conversion (`ChatterboxVC`, `Seed-VC`, `Applio`), TTS (`Qwen3-TTS`, `Orpheus`, `Zonos`, `Voicebox`), Foley (`MMAudio`, `TangoFlux`) |
| **3D / face / mocap** | `TRELLIS.2` (24 GB VRAM, Linux-WSL2), `Angelo` / `Baku` Cycles & contact sheets, `Google GNM` face fitting, `Kling 4.5` rig solvers |
| **Builds / tests** | Parallel subagent compiles, headless Playwright/E2E, shader/lightmap bakes |

- **Windows RAM headroom guard**: alongside VRAM, check free Windows RAM before engine rebuilds or automation tests while a playtest is open (e.g., an active UE5 playtest holding ~12–14 GB). If `< 6 GB` remains, pause and ask in 1 plain line before closing the active playtest run.
- **GPU/VRAM & 1 Editor**: keep one engine Editor open.
  Route 3D via `Sculta` (0% VRAM) + `Kiln` + `Baku` (headless Blender 5.3, CPU + `gpu_slots = 1`) / `Angelo` + native gen even if asked to *"use Blender"*; stock Blender is fallback only.
  See `references/tools-and-pipelines.md` §4.
- **UE5 build lock**: on `UnrealBuildTool`/`UAT` collision, show: *"[Game A] is finishing its build — [Game B] will package right after"*.
- **Disk & `OneDrive`**: warn in 1 line if in `OneDrive` (locks builds, eats upload) or low disk; never move/delete files unasked.
- **Play While Iterating**: keep cloud prompts/gen running; run heavy local GPU/builds at `BelowNormal` (defer only live-PIE edits/bots). Offer **"Smooth Play"** toggle in Studio.
- **Bitrate**: cap concurrent downloads and fan-out bursts while live; warn if multiple games risk dropped frames.
- **Global files (`~/.stream-game-studio/`)**: update `personal-profile.md` (PC tier, 2nd-PC specs, MCPs, pairings, prefs) and `learned-playbook.md` (tools, assets, upgrades).
  Re-measure and re-tune `config.toml` after hardware, VM, engine, or model changes.

## 4. Honest Multi-Model Strategy & Optional Bridges

Capabilities shift every few months. Share calmly when asked *why* another model helps—zero hype, zero ad tone, zero affiliation with any vendor or tool:

| Game Job | Current Fit (Late 2026) | Why Not One-Model-Does-All |
| :--- | :--- | :--- |
| **Planning & brainstorming** | **Claude Fable 5.2** (or latest) | Player fantasy, core loops, tight milestones before code. |
| **Gameplay logic & systems** | **Claude Opus 5.5** subagents | Mechanics, state machines, netcode, tools, regression tests. |
| **3D, shaders & visual sprints** | **GPT-6.3 Astra** (`Persistent ∞`) | Blender/UE5 scripts, shaders, look-fix loops, long polish. |
| **Second eyes & plain Q&A** | **Gemini 4 Neon** | Outside critic; drop a screenshot/build when stuck. |
| **High-impact Studio visuals** | **Nano Banana 3** (built-in image gen fallback) | Cleaner Canvas boards, Game Bible hero art, target gameplay/HUD mockups, greybox repaints, and turnarounds than default chat image gen. Don't spend it on tiny loop/storyboard node icons — use game screenshots, item icons, 3D-to-2D renders, or clean Astra SVGs/images. |
| **Motion & VFX video refs** | **Muse Video 2** (faster) / **Kling 4.5** / **Seedance 2.6** | Fast clips for VFX shaders and first/last-frame 3D animation pose extraction (existing subs). |

- **Gameplay loop first**: prove the core loop in a small build before heavy visual polish.
- **Honest tech fit**: **Three.js** is browser tech, not a native desktop engine (UE5/Unity/Godot).
- **Auto-3D caveat**: treat raw one-click meshes (**Tripo**) as silhouette studies; rebuild moving hero parts modularly with real pivots (`references/tools-and-pipelines.md` §4).
- **Image gen upgrade (optional, zero affiliation)**: if the streamer has a Google/Gemini key or sub, calmly suggest wiring **Nano Banana 3** (off-stream via `⚠️ STREAM WARNING`) for high-impact Studio visuals (Canvas, Game Bible hero embeds, repaints, HUD mockups — NOT tiny loop icons); otherwise use Codex's built-in image gen without blocking.
- **Start simple**: stay in Codex; drop a screenshot into Gemini or Claude in a browser tab for a quick critique.
- **Optional bridges** (skip in onboarding; zero affiliation): if tab-juggling or 2nd-PC wiring gets annoying, try **Orca** (`github.com/stablyai/orca`, remote SSH workers + git worktrees)
  or **T3 Code** (Linked Environments).
