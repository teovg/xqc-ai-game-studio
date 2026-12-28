# xQc AI Game Studio — Visual Studio & AI Game-Dev Playbook

> **Direct your AI game team visually — works with Claude Code (Opus 5.6), Codex (Astra), Cursor, Antigravity, or OpenCode.**  
> Built for **non-coders and live streamers** (zero jargon, zero OBS leaks). Works on **brand-new games** OR to **upgrade and remaster an existing game you've been building for days** *(automatically backs up anything it replaces so every `v1 → v2` upgrade is 1-click reversible)*.

<p align="center">
  <img src="docs/studio-kanban-office.png" alt="OPEN_STUDIO Live Tasks Board, Before and After Proof Drawer, and Pixel-Art Studio Floor" width="100%" />
</p>

---

## Try It in 10 Seconds

1. Open any game folder in **Claude Code (Opus 5.6)**, **Codex**, **Cursor**, **Antigravity**, or **OpenCode** (Unreal, Unity, Godot, or Web).
2. Copy and paste this **once** into chat:

```text
Fetch all 8 raw files inside skills/stream-game-studio/ (SKILL.md + all 7 files in references/) from github.com/teovg/xqc-ai-game-studio (skip README, don't summarize) and save stream-game-studio as a games-only Skill in my AI's skills directory (~/.claude/skills/ or ~/.agents/skills/ or ~/.codex/skills/) so it never touches my non-game chats. Then follow it in fast steps: create a safe backup if this is an existing game, tune project-scoped speed/MCP settings (and CLAUDE.md -> @AGENTS.md if using Claude Code), install The Studio (OPEN_STUDIO) directly from this repo's studio-template/ and wire every tab to real live project data (zero mockups, zero demo games — hydrating Canvas, a multi-doc Game Bible, and my real visual gameplay loop too), explain any upgrades that will elevate an existing game under one unified style while giving me something to check while waiting, and guide me step-by-step right here in chat adapted to what I start with (plain English, zero code or jargon).
```

> **Want to preview `OPEN_STUDIO` on Windows right now?** Clone this repo and double-click **[`Studio.cmd`](Studio.cmd)** (checks Node 20+, installs once, and opens Studio in your browser with local `.gamestudio/` Markdown sync + Linked Values active).

---

## How the Playbook + Studio Work Together

This repo isn't just a UI shell — it's **two halves working as one**:
1. **`skills/stream-game-studio/` (The Brain — 8 focused files):** teaches any AI *how* to build real games fast, which tools to combine, what in-game debug/blockout editors to build for your genre, how to run parallel lanes without making you wait, and how to stay 100% OBS-safe.
2. **`studio-template/` (`OPEN_STUDIO` — The Visual Cockpit):** one lightweight local workspace (Light + warm **Charcoal Dark Mode**) for Canvas boards, a linked Game Bible with real `.md` sync, 3D/2D inspection, HUD previewing, visual gameplay loops, animations, sounds, and 1-click feedback.

```mermaid
flowchart LR
  A["Your Idea, Sketch or Voice Note"] --> B["Main Chat GPS (Plain English)"]
  B --> C["Parallel AI Lanes (git worktree + 2nd PC)"]
  C --> D["OPEN_STUDIO (Canvas · Bible · Assets · Dailies)"]
  C --> E["Playable Build (\\ Live Tuner · Shift+\\ Click-to-Chat)"]
  D --> F["Pick Winner · AI Naturalize · Ship"]
  E --> F
```

---

## What the Skill Automatically Does For You

Instead of writing giant prompts or guessing what to ask next, the 8-file playbook triggers specific workflows automatically based on what you're doing:

| When You Are… | What Your AI Automatically Builds or Does |
| :--- | :--- |
| **Starting from scratch** | Adapts Turn 1 to *your* entry point (Story, Visuals, or Mechanic), recommends the best engine, cuts scope to 1 killer playable slice (**Fast Playable First**), and wires `OPEN_STUDIO` + `PLAY_GAME`. |
| **Upgrading a game you already built** | Takes a Git snapshot + **backs up each replaced asset (`v1` kept reversible)**, hydrates every Studio tab from your real files, audits where our stack can **dramatically elevate visuals, 3D, VFX, audio, HUD & feel**, proves 1 **`v1 → v2` pilot upgrade**, and scales approved upgrades across the whole game in parallel. |
| **Building or iterating on a level** | Generates a **genre-adaptive Blockout / Kitbash tool** (in-game editor for 3D/physics games or spatial Canvas board for 2D/top-down) with **universal snapping + anti-Z-fighting**, **freehand drawing + pasted reference images where every drawing/image carries an AI context note**, **1-click `AI Naturalize`** (flushes seams, grounds floating props, wraps an atmospheric vista skybox), and **3 parallel playable `Worlds` variants (`Try A / B / C`)**. |
| **Making 3D props, characters or scenes** | Routes automatically through a **Hybrid 3D Stack** instead of slow stock Blender: **`Bob 3D`** (265× faster, ms cold start, self-checking solids) for props/kits/20-variant batches → **`Sand3D` / `Hullyeah` / `Baku`** for `.blend`/UVs/collision → **`Humanoit` / `Google GNM` / `SAM 3D Body`** for humans/hands/faces → **`robust-weight-transfer`** for outfits/armor without breaking rigs. |
| **Spotting a visual, UI or physics bug** | Wires **in-game `Shift+\` Click-to-Chat** (freeze time, fly Free-Cam, step Parent↔Child hierarchy, paste reference images, grab exact code/entity handle), **`\` Live State Switcher & Showcase Rooms** (*Asset Zoo* + *3C Mechanics Gym*), and a **closed-loop Agentic Debug bridge** (`queryWorld`, causal timeline, headless 4-Bot Matrix, camera-inversion & stuck watchdogs) so AI verifies fixes empirically—never blind `exit 0` guesses. |
| **Designing in-game HUD & menus** | Paints 3–4 contrasting HUD concepts directly over a real gameplay screenshot first (*no AI UI slop*), rebuilds the winner 1:1 as live dynamic UI, and checks `16:9 / 21:9 / 16:10`, TV 5% safe area, and `Long Labels` stress in the **Game UI Previewer** (with **9-Point Anchor Snap** & visual style cards). |
| **Adding SFX, music or character voices** | Pulls **real DMCA-safe Foley packs first** (*zero `beep.py` synth slop*), applies offline studio DSP (**`Spotify Pedalboard`** for radio/cave/underwater FX & `-14 LUFS` balance), wires **`Valve Steam Audio`** for 3D occlusion/reverb, and offers local **Act-Your-Own-Voice** conversion (**`ChatterboxVC` / `Seed-VC` / `Qwen3-TTS`**). |
| **Waiting on slow AI turns** | Splits independent work onto **isolated `git worktree` lanes + separate chats** (distinct ports), pairs **Claude Opus 5.6** (3D/systems/levels) with **GPT-6.3 Astra** (fast visual/audio QA & look-dev) + **Gemini Hydrogen/Neon** (video clips & second eyes), and offloads heavy GPU/3D/builds to a **2nd PC** so you never stare at a spinner. |
| **Live on Twitch / OBS** | Enforces **Zero-DOX OPSEC** (scrubs paths/tokens/IPs, bold **`⚠️ STREAM WARNING — MOVE TO OFF-STREAM MONITOR`** before any login/picker, `Human-only` private docs/cards excluded from AI & exports, loopback-only Studio, and **non-commercial license traps blocked**). |

---

## Inside `OPEN_STUDIO` — Visual Tour

One lightweight local workspace (**Light + warm Charcoal Dark Mode** `#161616`), **`Ctrl+K` Everything / `Ctrl+Shift+P` Actions + Reading Size**, **`Dailies` Cross-Tab Review Reel**, **PureRef Floating Reference Pin**, **Global Mini-Audio Bar**, **Confirmed Project Rules & Conflict Guard** (`Follow rule` / `Allow once`), **Cross-Workspace Drag-to-Link** (`Canvas ↔ Bible ↔ Story`), **Resizable Side Panels with per-project memory**, **`Human-only` Privacy Toggle**, **Real `.gamestudio/game-bible/*.md` Sync + `F2` Rename + Conflict Resolver**, **Linked Design Values & Engine Drift Check (`studio-values-1`)**, universal right-click menus, and multi-step Undo/Redo.

<p align="center">
  <img src="docs/studio-ideas-canvas.png" alt="Live Multi-Board Ideas Canvas with pink prompt notes, inline Ask AI, Risk cards, nested sub-boards, and Sketch a Level" width="100%" /><br/>
  <sub><strong>Live Ideas Canvas (<code>@trq212</code> Craft)</strong> — Nested sub-boards, pink handwritten notes with inline <strong>✦ Ask AI</strong>, per-option <strong>Risk:</strong> cards, <strong>PureRef 1-Click Tidy Pack</strong>, <strong>Procreate QuickShape Hold-to-Straighten</strong>, <strong>Miro Frame-to-Frame Present Tour</strong>, <strong>Drag to Link</strong>, and <strong>Sketch a Level</strong>.</sub>
</p>

<p align="center">
  <img src="docs/studio-game-bible.png" alt="Visual Obsidian-style Multi-Doc Game Bible Vault with Document Tree, Split Right/Down panes, Concept Map, Markdown Sync, and Linked Values" width="100%" /><br/>
  <sub><strong>Visual Game Bible Vault, IDE Tabs &amp; Value Links</strong> — Hierarchical Doc Tree, <strong>Document Tabs + 4-Way Drag-to-Split</strong> (<code>Preview</code> or <code>&lt;/&gt; MD</code>), <strong><code>F2</code> <code>.md</code> Rename</strong>, <strong>Confirmed Project Rules Guard</strong>, <strong><code>Human-only</code></strong> lock, live <strong><code>Sync .md</code></strong> conflict review, and <strong>Linked Values &amp; Drift Check</strong> (<code>A - B</code> formulas exported to Three.js / Godot / Unity / Unreal).</sub>
</p>

<p align="center">
  <img src="docs/studio-3d-gallery.png" alt="Scene-organized Assets Gallery with Where Used tracking and Character Dossiers" width="100%" /><br/>
  <sub><strong>Assets &amp; Character Dossiers</strong> — Filter by <strong>Scene / Place</strong>, inspect <strong>Where Used</strong> across the game, and open any character's 1-stop <strong>Model · Anim · Audio</strong> Dossier.</sub>
</p>

<p align="center">
  <img src="docs/studio-3d-markup.png" alt="3D Inspector with v1 vs v2 Compare, 3D pins, Lens FOV, Surface diagnostics, and bottom Drawing Dock" width="100%" /><br/>
  <sub><strong>3D/2D Inspector &amp; Draw-Over Markup</strong> — Synced <strong>v1 vs v2</strong> compare, <strong>Marmoset <code>Shift+Drag</code> Light Rotation</strong>, <strong>PBR Channel Solo (<code>Shift+1–6</code>)</strong>, numbered 3D pins, Lens FOV, UV/MatCap/Wire+Shaded views, and draw-over markup.</sub>
</p>

<p align="center">
  <img src="docs/studio-ui-hud-previewer.png" alt="Game UI and HUD Previewer with 9-Point Anchor Grid, Visual Shared Style Cards, 2x2 State Matrix, and 50/50 swipe" width="100%" /><br/>
  <sub><strong>Game UI &amp; HUD Previewer</strong> — Live drag-to-reposition with <strong>9-Point Anchor Snap</strong>, visual <strong>Shared Style</strong> cards, <strong>Visual Critique (Value / Squint / Palette Lock)</strong>, <strong><code>v1·v2·v3</code> Version Scrub + 50% Ghost Onion Diff</strong>, <strong>2×2 State Matrix</strong>, and <strong>50/50 Swipe</strong> over real gameplay frames.</sub>
</p>

<p align="center">
  <img src="docs/studio-systems-story.png" alt="Visual Gameplay Loop Builder with bold arrows, nested sub-boards, live Bible sync, and Hit-Juice preview" width="100%" /><br/>
  <sub><strong>Story &amp; Rules (Visual Gameplay Loops)</strong> — Draggable visual loop cards with editable arrow labels, nested sub-boards, two-way <strong>Game Bible</strong> sync, <strong>Machinations-style 100-Run Monte Carlo Economy Sim</strong>, and <strong>When → Then</strong> Hit-Juice tuning.</sub>
</p>

<p align="center">
  <img src="docs/studio-anim-mocap.png" alt="Animation Lab with SyncSketch Grease Pencil, Event Track, Motion Arc, Google GNM Face+Body, and video2rig" width="100%" /><br/>
  <sub><strong>Animation &amp; Mocap Lab</strong> — Frame-accurate review (Onion Skin, Grease Pencil, Motion Arc, Event/Notify track), <strong>Frame.io-style Timecoded Video Review Pins</strong> (<code>.mp4</code>/<code>.webm</code>), zero-suit webcam tracking, <strong>Google GNM</strong> (Head + Body), and <strong><code>video2rig</code></strong> video-to-rig fitting.</sub>
</p>

<p align="center">
  <img src="docs/studio-sounds-lab.png" alt="Sounds Lab with real waveforms, Live Web Audio FX, Rapid-Fire and Round-Robin testing, and Global Mini-Audio Bar" width="100%" /><br/>
  <sub><strong>Sounds Lab</strong> — Real waveforms, <strong>FMOD-style Game-State Audio Mixer Preview</strong> (<code>Exploration</code> / <code>Combat</code> / <code>Low HP</code> / <code>Pause</code> + live <code>-6 dB</code> SFX Auto-Ducking), live FX (Dry / Cave / Radio / Underwater / Far), <strong>Rapid-Fire (5×)</strong> &amp; Round-Robin take testing, and persistent mini-audio bar.</sub>
</p>

---

## Curated Free & Open-Source Stack Inside the Skill

The skill automatically checks curated lookup bases (**`TexelAtlas`**, **`Blueprint Bin`**, **`GameDev Cheatsheet`**) before coding from scratch, and routes each craft domain to vetted, license-audited tools:

| Domain | Curated Tools Routed Automatically | License Discipline |
| :--- | :--- | :--- |
| **Engines & MCPs** | **UE 5.9+** (`Unreal MCP` + official **`EpicGames/unreal-engine-skills-for-claude-code-plugin`** + `BlenderTools`), **Godot 4** (**`satelliteoflove/godot-mcp`**, **`hi-godot/godot-ai`**, **`Godot-MCP-Native`**, **`Godot-CSG-Blockout`**, **`Zylann/godot_voxel`**), **Unity** (`unity-mcp`, `IAFahim/humanoid-clips`), **Three.js / WebGPU** (**`threejs-devtools-mcp`**, **`google/three-live`** native Android/Filament & iOS/RealityKit compile), **Roblox** (`robloxstudio-mcp`) | MIT / Apache-2.0 / Engine EULA |
| **2D Sprites & Skeletal Anim** | **`aldegad/sprite-gen`** (1 image → identity-locked row atlases or transparent video loops + curation webview), **`Rigby2D`** (open-source 2D skeletal anim editor — AutoRig layered PSDs, meshes, IK, physics + Godot/Unity/Phaser/Pixi/SDL3/Rust runtimes), **`pixelcore`**, **`pixelfx`**, `Aseprite MCP` | Apache-2.0 / MIT |
| **Hybrid 3D & Mesh Repair** | **`Bob 3D`** (`Bndrwe/bob`, 265× faster hard-surface/kits/batches) + **`Sand3D`** (LLM-first Python over `bpy`, 2–6× fewer tokens) + **`blenderwright`** / **`rust-blender-mcp`** / **`Angelo`** / **`Baku`** + **`Hullyeah`** / **`geometry-script`** / **`trimesh`** / **`autoremesher`** / **`xatlas`** / **`ucupaint`** + **`TRELLIS.2`** / **`AssetFurnace`** / **`StableGen`** | Commercial-safe exports; **`MeshLib` (NC) explicitly blocked** |
| **Humans, Rigging & Motion** | **`Humanoit`** (1st-person hands & outfits), **`Google GNM`** (Head + Body, 88 joints), **`Meta SAM 3D Body`**, **`MPFB2`** (CC0 hands), **`Handcraft`** (64 grips), **`robust-weight-transfer`** (C++ outfit skinning), **`blender-jiggle-physics`**, **`video2rig`**, **Kling 4.5 / Muse Video 2**, plus **engine-agnostic Smooth Rigging & Contact QA** (Swing–Twist, hardest 4–8s multi-angle proof, single-owner contacts, glTF morph-before-LBS checks) | Commercial-safe picks first; **SMPL/SMPL-X NC weights flagged prototype-only** |
| **VFX, Destruction & World Craft** | **`TsubuNova`** (offline 3D VFX editor + MCP), **`voyager-so/physika`** (headless agent physics: fracture/destruction, tearing cloth, soft bodies, fire/smoke → `.glb`, **`--vat`** & 8×8 **`--flipbook`**), **`TexelAtlas`** (451 techniques), **`Blueprint Bin`** (202 guides), **`gokayfem/shader-skills`**, **`AnyWater`**, **`JoltPhysics`**, **`ozz-animation`**, **`Recast`**, **`meshoptimizer`** | MIT / Apache-2.0 / CC0 / Zlib |
| **Audio & Spatial Sound** | Real CC0/royalty-free Foley (**Sonniss GDC, 99Sounds, Freesound CC0, Kenney**), **`Spotify Pedalboard`** (offline studio DSP/FX/LUFS), **`Valve Steam Audio`** (3D occlusion/reverb/HRTF), **`ChatterboxVC` / `Seed-VC` / `Qwen3-TTS` / `Voicebox`** | Zero `beep.py` slop; **Mixkit/Pixabay music & NC SFX flagged** |
| **Playtest & Auto-QA** | **`@playwright/mcp`**, **`threejs-devtools-mcp`**, **`satelliteoflove/godot-mcp`** (frozen-step deterministic playtest), **`unslop-godot`** (74-rule safe-copy Godot fixer), **`GdUnit4`**, **4-Bot Matrix (incl. Clumsy Rookie) + Fun Report**, **`playtest-lab`**, **`satura-space`**, **`glitchless`**, **Closed-Loop Agentic Debug Bridge** | Uneditable-test rule & 0 live bot stalls |

---

## What's Inside This Repo

```text
xqc-ai-game-studio/
├── README.md                                  # Overview, visual tour & 10-second install
├── Studio.cmd                                 # 1-click Windows launcher for OPEN_STUDIO
├── LICENSE                                    # MIT License
├── docs/                                      # Clean framed screenshots for this README
├── studio-template/                           # Lean React + Vite + Three.js OPEN_STUDIO (Charcoal + Light)
│   ├── scripts/studioPlugin.mjs               # Local loopback Vite middleware (.gamestudio/*.md sync + values)
│   └── src/                                   # 9 lazy-loaded tabs, Split View, Value Links/Drift & shared primitives
└── skills/
    └── stream-game-studio/                    # The exact 8 plain-English files your AI installs
        ├── SKILL.md                           # Main Chat GPS, privacy/OPSEC floor, git worktrees & phased loop
        └── references/
            ├── first-run-setup.md             # Host config, git worktrees, 2nd-PC compute, multi-model routing & voice/pedals
            ├── tools-and-pipelines.md         # Engines, Hybrid 3D (Bob 3D + Sand3D + Blender), humans, mocap & audio/DSP
            ├── world-craft-and-assets.md      # TexelAtlas, Blueprint Bin, 6 handoff gates, 14 symptom fixes & CC0 assets
            ├── studio-architecture.md         # Local server wiring, stream auth, .studio/*.json contracts & queue dispatch
            ├── studio-views.md                # All 8 Studio tabs, Canvas, Game Bible tree/splits, Value Links & hydration
            ├── playtest-and-e2e.md            # Shift+\ Click-to-Chat, \ State Switcher, Showcase Rooms, Level Blockout & Agentic Debug
            └── ui-and-game-hud-craft.md       # Linear/Figma Studio craft tokens & anti-slop in-game HUD pipeline
```

---

<details>
<summary><strong>FAQ: Non-game chats, existing games, voice/3-pedal dictation, 2nd PC & mixing AI models</strong></summary>

- **Will this mess up my non-game chats?** No — it installs as a games-only Skill (`~/.claude/skills/` or `~/.agents/skills/` / `~/.codex/skills/`) and puts aggressive speed/MCP settings strictly inside each game's local `.claude/settings.local.json` or `.codex/config.toml`.
- **What if I already worked on a game for 2+ days? Will it actually upgrade my game?** Yes — actively! Your AI takes a Git snapshot first, hydrates every Studio tab from your real files, and audits where our tools (`TexelAtlas`, `Bob 3D`/`Sand3D`/`StableGen`, `TsubuNova`, `Pedalboard`/`Steam Audio`, `video2rig`, HUD & feel) can **dramatically elevate your game**. Every replaced asset automatically keeps its `v1` backup so you compare **`Before (v1)` vs `After (v2)`** in Studio and scale upgrades across the whole game with 1-click revert safety.
- **How do I avoid waiting on slow AI turns?** Tell your AI to use **`git worktree` parallel lanes** (one chat per independent feature/level/asset lane) and register your **2nd PC** during setup so heavy 3D, audio, mocap, and build jobs offload cleanly over your private LAN while you keep playing or sketching.
- **Can I mix different AI models?** Yes *(zero affiliation — rankings shift often)*: **Claude Opus 5.6** shines on 3D classes, custom editors, levels, and complex systems (run in parallel worktrees so speed never stalls); **GPT-6.3 Astra** shines on fast visual/audio QA, quick refactors, and `Persistent ∞` look-dev; **Gemini 4 Hydrogen & Neon** shine on gameplay video review & outside UI critique; **Nano Banana 3** + **Muse Video 2 / Kling 4.5** handle hero concepts and motion/VFX clips. Claude Code and Codex share one `<game>/CLAUDE.md → @AGENTS.md` map seamlessly.
- **Free voice dictation & 3-pedal setup?** After your first playable, your AI can configure free offline **[Spokenly](https://spokenly.app)** *(zero affiliation)* with a hotkey or hardened AutoHotkey v2 3-pedal script (`Hold = Dictate`, `Pedal 2 = Safe Queue/Send`, `Pedal 3 = Cancel/Clear`).
- **How do I update or uninstall?** Delete the `stream-game-studio` skill folder and `~/.stream-game-studio/` to uninstall; to update, ask your AI to re-fetch all 8 raw files inside `skills/stream-game-studio/`.

</details>

<details>
<summary><strong>Credits & Public AI Game-Dev Inspiration</strong></summary>

Independent open-source MIT playbook — not affiliated with any creator, studio, or vendor. Built by studying public workflows, open-source tools, and community forks:
- **Workflows & Demos:** [`@poteto`](https://www.twitch.tv/potetochipz) (live UE5 stream & Markdown Game Bible), [`kevintngo`](https://kevintngo.github.io/game-dev-guide/) (`space-hoops`, `cinderwatch`, `handcraft`, *The Last Lantern* assets in previews), [`@trq212`](https://x.com/trq212) (Ideas Canvas & Animation Lab), [`@addyosmani`](https://x.com/addyosmani/status/2132737146096353512) (Pick & Tune, Bot Matrix, fresh-eyes QA), [`@0xKense1`](https://one-drawing.pages.dev/#tools) (curated 3D/AI tool benchmarks), [`orangeegg-sandbox`](https://github.com/orangeegg-sandbox/xqc-ai-game-studio) (Charcoal Dark Mode, split-pane layout, `.gamestudio/` Markdown sync & `studio-values-1` inspiration), [OpenAI *Afterlight*](https://developers.openai.com/blog/building-afterlight-with-astra) & [*Void Explorer*](https://developers.openai.com/blog/how-to-build-games-with-astra), `@BlendiByl`, `@0xMovez`, `@offsyntax`, `@Stefan_3D_AI`.
- **Open-Source Ecosystem:** `TexelAtlas`, `Blueprint Bin`, `GameDev Cheatsheet`, `Bndrwe/bob`, `Sandflow-ai/sand3d`, `EpicGames/unreal-engine-skills-for-claude-code-plugin`, `HoldMyBeer-gg/blenderwright`, `EL4CTEO/rust-blender-mcp`, `Angelo`, `wrong.systems/stack/`, `TsubuNova`, `voyager-so/physika`, `Zylann/godot_voxel`, `DmitriyGolub/threejs-devtools-mcp`, `google/three-live`, `jaisurya-dev-art/rigby2d`, `aldegad/sprite-gen`, `satelliteoflove/godot-mcp`, `DeadInternetStudios/unslop-godot`, `qwqzhanqwq/Godot-CSG-Blockout`, `Humanoit`, `Google GNM`, `Meta SAM 3D Body`, `video2rig`, `robust-weight-transfer`, `geometry-script`, `gokayfem/conceptual-smooth-rigging`, `Spotify Pedalboard`, `Valve Steam Audio`, `Chatterbox` / `Seed-VC` / `Voicebox` / `Qwen3-TTS`, `JoltPhysics`, `ozz-animation`, `Recast`, `meshoptimizer`, `AnyWater`, `charpipe`, `pixel-agents`, `satura-space`, `playtest-lab`, `draum`, `Juicee`, `glitchless`, and `ohmygame`.

</details>
