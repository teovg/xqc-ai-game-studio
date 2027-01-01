# First-Run Setup, Stream Safety & Voice / Pedal Dictation

Automate safe steps. Warn in 1 line before global actions needing `Allow`.
Before any login, OAuth, API key, email/2FA, Windows File Picker, or private setting, show:

> **`⚠️ STREAM WARNING — MOVE TO YOUR OFF-STREAM MONITOR FIRST`**

Give a tiny plain-English click checklist only for manual steps.

## Contents
- [§1 Self-Discovering Environment, Host Setup & Global State](#1-self-discovering-environment-host-setup--global-state)
- [§2 Voice Dictation & 3-Pedal State Machine](#2-free-global-voice-dictation--3-pedal-state-machine)
- [§3 Hardware, Cloud GPUs (Cursor Ultra), AWS Servers & 2nd-PC Offload](#3-hardware-cloud-gpus-cursor-ultra-aws-servers--second-pc-offload)
- [§4 Dynamic Multi-Model Strategy (Research Live, Never Hardcode)](#4-dynamic-multi-model-strategy-research-live-never-hardcode)

## 1. Self-Discovering Environment, Host Setup & Global State

**Discover first, configure dynamically — never assume a static setup.** Keep the streamer context constant (non-coder major Twitch streamer, live OBS safety/OPSEC, plain creator English, visual-first `OPEN_STUDIO`, fast playable feedback loops), then inspect your actual live environment before proposing a workflow:

1. **Probe what you can see right now:**
   - **Active AI host & model:** detect whether you are running in **Cursor** (*Grok Build*, e.g., **Grok 5** + Ultra Cloud Agents/GPUs), **Claude Code**, **Codex**, **Antigravity**, or **OpenCode**, plus which other models or subagent channels are available in this workspace.
   - **Compute & infrastructure:** check local CPU/RAM/GPU/VRAM, free disk, OneDrive traps, active cloud workspace/GPU availability (e.g., Cursor Ultra cloud GPUs), installed game engines/SDKs, configured MCP servers, and CLI tools (e.g., `aws`, `ssh`, `git`, `node`, `python`, `blender`).
   - **Existing game & profile:** read `~/.stream-game-studio/personal-profile.md` and `learned-playbook.md` first so returning sessions remember past choices.
2. **Ask xQc briefly in chat ONLY for what you cannot auto-detect (max 1–2 plain questions):**
   - Never dump a checklist of setup questions. Only ask what materially unlocks speed for *this* game — e.g., *"Do you want me to use your cloud GPUs / AWS server for heavy builds or hosting a playable web/UE link, and do you have another AI open you want to pair with me?"*
   - Save confirmed answers into `~/.stream-game-studio/personal-profile.md` (PII-scrubbed — zero keys, tokens, IPs, or personal paths).
3. **Configure ONLY the active host cleanly** (never touch unrelated non-game chats):

### Option A — Cursor / Grok Build (Grok 5, Claude, GPT, Gemini + Ultra Cloud GPUs)
1. Install `SKILL.md` and every file inside `skills/stream-game-studio/references/` verbatim into the host's games-only skills/rules path (`.cursor/rules/` or `~/.agents/skills/stream-game-studio/`).
2. Write `<game>/AGENTS.md` (mirrored by 1-line `<game>/CLAUDE.md` → `@AGENTS.md` so switching hosts keeps one shared truth).
3. Register project MCPs in `.cursor/mcp.json` / `<game>/.mcp.json` (`open_studio`, `texelatlas`, `blueprintbin`, `vgpu` for WebGPU, and the active Engine MCP).
4. When **Cloud Agents / Ultra Cloud GPUs** are available, offload heavy parallel multi-file builds, headless test runners, 3D generation, and `git worktree` level variants to cloud compute so the local streaming PC stays 100% stutter-free.

### Option B — Claude Code (Opus / Sonnet)
1. Install `SKILL.md` and all `references/*.md` files verbatim into `~/.claude/skills/stream-game-studio/` (or `<game>/.claude/skills/stream-game-studio/`).
2. Create `<game>/CLAUDE.md` with `@AGENTS.md` on line 1 so Claude Code, Cursor, Codex, and OpenCode share one project map.
3. Register project MCPs in `<game>/.mcp.json` (`open_studio`, `texelatlas`, `blueprintbin`, and active Engine MCP; `claude mcp add --transport http blueprintbin https://blueprintbin.com/api/mcp`).
4. Add project-scoped deterministic **Hooks** in gitignored `<game>/.claude/settings.local.json`:
   - `PreToolUse` guard blocking accidental writes to secrets/tokens or rebuilds while `.studio/play-active.lock` is fresh (`≤15 s`).
   - `PostToolUse` lightweight JSON syntax validation on `.studio/*.json` writes.
5. Keep `~/.stream-game-studio` writable via `additionalDirectories` in `.claude/settings.local.json` (never echo resolved user paths in chat).

### Option C — Codex (and Universal `AGENTS.md` Hosts: Antigravity / OpenCode)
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
- **Option B — 3-Pedal State Machine** (AutoHotkey v2 on Windows / Hammerspoon on macOS): works with Cursor, Claude Code, Codex, Antigravity, OpenCode, and Studio without unfocused Send failures.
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

## 3. Hardware, Cloud GPUs (Cursor Ultra), AWS Servers & Second-PC Offload

Measure real headroom while OBS + engine run (never guess caps): CPU, RAM, GPU/VRAM, NVENC encoder load, free disk, and upload/download (cloud GPUs & MCPs use 0 local VRAM).

- **Cloud Compute, AWS & 2nd-PC Discovery:** check what offload/hosting compute is available right now and ask calmly in 1 plain line if unclear; record capabilities (never IPs, keys, usernames, or resolved paths) in `~/.stream-game-studio/personal-profile.md`.
- **Cloud GPUs & Cloud Agents (e.g., Cursor Ultra / Grok Build):**
  - Prefer cloud GPU / cloud-agent workers for heavy parallel code builds, multi-agent world generation, headless E2E/Playwright/bot runs, `TRELLIS.2/3` or local model inference, and background `git worktree` level variants — **0% GPU/CPU impact on the live streaming PC**.
  - Keep the local streaming PC focused on OBS, real-time playtesting (`PLAY_GAME`), and lightweight `OPEN_STUDIO` viewing.
- **AWS Servers (Web Hosting, Multiplayer & Unreal Engine Dedicated Servers — Strict OBS OPSEC):**
  - **Stream Safety First:** NEVER open the AWS Console, EC2/Lightsail public IPs, IAM keys, `.aws/credentials`, or SSH `.pem` files on the stream monitor. Emit **`⚠️ STREAM WARNING — MOVE TO YOUR OFF-STREAM MONITOR FIRST`** before any login, key entry, or AWS credential setup, and scrub all AWS ARNs/IPs/account IDs from logs and UI.
  - **Web Playables & Chat Demos:** deploy static/WebGL/WebGPU/Three.js builds via CLI/CI to S3 + **CloudFront HTTPS (or custom domain)** with clean cache invalidation and rate limits — never expose raw home IPs or live admin buckets.
  - **Unreal Engine Dedicated Servers & Cloud Builds:** use AWS Linux build/server instances (or GameLift / containerized dedicated servers) to compile heavy UE5 C++/shader builds and host multiplayer sessions cleanly without dropping OBS frames or leaking the streamer's home IP.
- **Git Worktrees & Multi-Chat Parallel Lanes (Zero Waiting on Spinners):**
  - Keep **1 Main Chat (`[MAIN] <Game>`)** for the active playable build and split independent work (new level variants, 3D asset batches, shader/audio passes, UI redesigns) into **isolated `git worktree` lanes + separate chats/cloud agents** (`git worktree add ../<game>-<lane> -b feat/<lane>`), assigning distinct dev/preview ports per worktree so the streamer keeps playing or sketching while AI builds in parallel.
  - **Speed-First Progressive Loop**: never leave the streamer staring at a spinner on **Canvas** or **Level Blockout**. Return a fast visual/greybox preview first (`Bob 3D` in ms, fast concept pass, or 3 parallel workers), then refine asynchronously on **Cloud GPUs or PC #2** using maximum safe concurrency bounded only by measured headroom.
- **2nd-PC LAN Offload (when available; never expose LAN IPs on stream):**

| Workload | Cloud GPU / AWS / 2nd-PC Offload Targets |
| :--- | :--- |
| **Voice / audio AI** | Voice conversion (`ChatterboxVC`, `Seed-VC`, `Applio`), TTS (`Qwen3-TTS`, `Orpheus`, `Zonos`, `Voicebox`), Foley (`MMAudio`, `TangoFlux`) |
| **3D / face / mocap** | `Bob 3D` (`bob-gpu` batch renders), `TRELLIS.2` / `TRELLIS.3` (24 GB+ VRAM, Linux/Cloud GPU), `StableGen` (Blender+ComfyUI multi-view re-texturing), `AssetFurnace` (`image-to-3dlab`), `Angelo` / `Baku` Cycles & contact sheets, `Google GNM` (Head + Body), `SAM 3D Body`, `NVlabs/GEM-X`, `nv-tlabs/kimodo`, `video2rig` |
| **Builds / tests / hosting** | Parallel `git worktree` level variants (`Try A/B/C`), Cursor Ultra Cloud Agents, UE5 C++/Linux dedicated server compiles on AWS, web game deploys (S3+CloudFront/AWS), headless 4-Bot E2E/Playwright runs, shader/lightmap bakes |

- **Windows RAM headroom guard**: alongside VRAM, check free Windows RAM before engine rebuilds or automation tests while a playtest is open (e.g., an active UE5 playtest holding ~12–14 GB). If `< 6 GB` remains, pause and ask in 1 plain line before closing the active playtest run.
- **GPU/VRAM & 1 Editor**: keep one engine Editor open.
  Route 3D via **`Bob 3D` (`Bndrwe/bob`, MIT, 0% VRAM, 265× faster than Blender)** + `wrong.systems/stack/` (`Hullyeah`/`Sculta`/`BoneDry`) + `Kiln` + `Baku` / `Angelo` + native gen even if asked to *"use Blender"*; stock Blender is fallback only.
  See `references/tools-and-pipelines.md` §4.
- **UE5 build lock**: on `UnrealBuildTool`/`UAT` collision, show: *"[Game A] is finishing its build — [Game B] will package right after"*.
- **Disk & `OneDrive`**: warn in 1 line if in `OneDrive` (locks builds, eats upload) or low disk; never move/delete files unasked.
- **Play While Iterating**: keep cloud prompts/gen running; run heavy local GPU/builds at `BelowNormal` (defer only live-PIE edits/bots). Offer **"Smooth Play"** toggle in Studio.
- **Bitrate**: cap concurrent downloads and fan-out bursts while live; warn if multiple games risk dropped frames.
- **Global files (`~/.stream-game-studio/`)**: update `personal-profile.md` (PC tier, Cloud GPU/AWS availability, 2nd-PC specs, active host/models, MCPs, prefs) and `learned-playbook.md` (tools, assets, upgrades).
  Re-measure and re-tune host config after hardware, cloud, engine, or model changes.

## 4. Dynamic Multi-Model Strategy (Research Live, Never Hardcode)

**AI capabilities and model leadership shift rapidly — never lock the streamer into stale static pairings.** Instead:

1. **Inspect & Research Live Strengths First:** look at which models and hosts xQc actually has open or subscribed to *right now* (for example: **Grok 5** inside **Cursor / Grok Build** with Cloud GPUs, **Claude** in Claude Code/Cursor, **GPT / Astra** in Codex/Cursor, **Gemini** for multimodal video/UI review, plus image/video models). Briefly verify each available model's *current* strongest role for this game's engine and task rather than relying on outdated defaults.
2. **Design the Best-Fit Combination Automatically:** propose a clean, minimal role split matched to what is actually available (e.g., an **Orchestrator / Architect** for game systems & multi-file direction, a **High-Speed Builder / Cloud Worker** for parallel implementation & large-context world building, a **Dedicated Visual/Video Critic** for blind screenshot/clip audits, and a **Hero Visual/Motion Model** for concepts, HUD mockups & VFX/mocap clips). Keep the split invisible unless the streamer wants to route across tools.
3. **Honest Gap Recommendations (Mention Once, Plain English, Zero Affiliation):** if the streamer is *missing* an AI model, image/video generator, or cloud tool that would deliver a major real-world jump on the current task (e.g., much cleaner hero concepts/HUD repaints, faster video-clip playtest review, stronger 3D architecture, or zero-lag cloud GPUs), explain it **once in 1–2 plain sentences**: *what it is, exactly what it unlocks right now, and when it's worth using* — then continue smoothly with whatever is already connected without blocking.

### Current Capability Lenses (Re-Verify Live As Models Evolve)
| Role / Workload | What to Look For When Pairing Models | Speed & Workflow Tip |
| :--- | :--- | :--- |
| **Massive-context building, procedural worlds & cloud-GPU parallel builds** | Frontier large-context builders with cloud execution (e.g., **Grok 5** in Cursor / Grok Build + Ultra Cloud GPUs) | Offload multi-file builds, world-gen, and parallel variants to cloud workers so the stream PC never stutters. |
| **Orchestration, complex 3D classes, custom editors & systems architecture** | Deep-reasoning architects (e.g., **Claude Opus/Sonnet**, or whichever top planner is connected) | Run heavy architecture/level passes in isolated `git worktree` lanes while faster loops handle quick tweaks. |
| **Fast visual/audio QA, targeted fixes & `Persistent ∞` look-dev** | Low-latency visual/code reviewers (e.g., **GPT/Astra** in Codex/Cursor) | Ideal for contact-sheet checks, 2nd-agent visual critique (`_isaacadams`), rapid refactors, and look-dev loops. |
| **Gameplay video/clip review & outside UI second eyes** | Native long-video/audio multimodal models (e.g., **Gemini** Hydrogen/Neon) | Drop a 30 s playtest `.mp4` or HUD screenshot for an unbiased outside critique. |
| **High-impact Studio visuals & motion refs** | Dedicated frontier image gen (e.g., **Nano Banana 3**, built-in fallback) + video gen (**Muse Video 2 / Kling 4.5 / Seedance 2.6 / Veo**) | Use hero image gen for Canvas concepts, Bible art, repaints & HUD mockups (NEVER tiny loop icons); use video gen for VFX shaders & `video2rig` mocap. |

- **Gameplay loop first**: prove the core loop in a small build before heavy visual polish.
- **Honest tech fit**: **Three.js / WebGPU** is browser tech (great for instant AWS-hosted chat playables!), not a native desktop engine (UE5/Unity/Godot).
- **Auto-3D caveat**: treat raw one-click meshes (**Tripo**) as silhouette studies; rebuild moving hero parts modularly with real pivots (`references/tools-and-pipelines.md` §4).
- **Start simple**: stay in the streamer's main AI host (**Cursor**, **Claude Code**, **Codex**, **Antigravity**, or **OpenCode**) and share `<game>/CLAUDE.md → @AGENTS.md` so switching or pairing models across the same game folder works with zero friction.
