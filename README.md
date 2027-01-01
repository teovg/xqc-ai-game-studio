<div align="center">

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="docs/graphics/wordmark-dark.svg" />
  <source media="(prefers-color-scheme: light)" srcset="docs/graphics/wordmark-light.svg" />
  <img src="docs/graphics/wordmark-light.svg" alt="xQc AI Game Studio" width="436" />
</picture>

<h3>Make real games by talking to your AI. Watch everything it builds.</h3>

<p>
  One prompt turns <strong>Cursor</strong> (Grok 5 + Cloud GPUs), <strong>Claude Code</strong>, <strong>Codex</strong>, <strong>Antigravity</strong>, or <strong>OpenCode</strong> into a full game studio — with a live visual workspace to sketch, compare, and approve every change in plain English.
</p>

<p>
  <img src="https://img.shields.io/badge/license-MIT-27272a?style=flat-square" alt="MIT License" />
  <img src="https://img.shields.io/badge/AI_hosts-Cursor_%C2%B7_Claude_%C2%B7_Codex_%C2%B7_Antigravity_%C2%B7_OpenCode-1d4ed8?style=flat-square" alt="Supported AI Hosts" />
  <img src="https://img.shields.io/badge/engines-UE5_%C2%B7_Unity_%C2%B7_Godot_%C2%B7_Web-0f766e?style=flat-square" alt="Supported Engines" />
  <img src="https://img.shields.io/badge/preview-1--Click_Windows-3f3f46?style=flat-square" alt="Windows 1-Click Preview" />
</p>

<p>
  <a href="#try-it-in-10-seconds">Install</a> &nbsp;·&nbsp;
  <a href="#how-it-works">How it works</a> &nbsp;·&nbsp;
  <a href="#why-it-feels-different">Why it's different</a> &nbsp;·&nbsp;
  <a href="#studio-tour">Studio tour</a> &nbsp;·&nbsp;
  <a href="#built-in-game-dev-brain">Game-dev brain</a> &nbsp;·&nbsp;
  <a href="#faq">FAQ</a>
</p>

<br />

<a href="docs/studio-3d-markup.png">
  <img src="docs/studio-walkthrough.gif" alt="Live walkthrough of the Studio across 3D Markup, Ideas Canvas, Game Bible IDE, Game UI Previewer, Sounds Lab, and Light/Charcoal Dark Mode" width="100%" />
</a>

</div>

---

## Try It in 10 Seconds

1. Open any new or existing game folder in **Cursor**, **Claude Code**, **Codex**, **Antigravity**, or **OpenCode**.
2. Paste this **once** into chat:

```text
Fetch SKILL.md and every file inside skills/stream-game-studio/references/ from
github.com/teovg/xqc-ai-game-studio (raw, never summarized) and install
stream-game-studio as a games-only skill.

Then follow it step by step in plain English: inspect my live setup first (AI
models, cloud GPUs, AWS servers, 2nd PC, engines), back up my game if it already
exists, wire the Studio from studio-template/ to my real project with zero demo
mockups, and guide me from here.
```

> [!TIP]
> **On Windows and just want to look around first?** Clone this repo and double-click **[Studio.cmd](Studio.cmd)** to preview the Studio locally in one click.

---

## How It Works

<p align="center">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="docs/graphics/how-it-works-dark.svg" />
    <source media="(prefers-color-scheme: light)" srcset="docs/graphics/how-it-works-light.svg" />
    <img src="docs/graphics/how-it-works-light.svg" alt="Four steps: Checks your setup, Backs up safely, Opens your Studio, Ships a playable" width="100%" />
  </picture>
</p>

---

## Why It Feels Different

<p align="center">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="docs/graphics/smart-pillars-dark.svg" />
    <source media="(prefers-color-scheme: light)" srcset="docs/graphics/smart-pillars-light.svg" />
    <img src="docs/graphics/smart-pillars-light.svg" alt="Self-discovering setup and Fun Audit engine overview" width="100%" />
  </picture>
</p>

- **Knows your setup.** Inspects which AI, models, cloud GPUs, AWS servers, and engines you already have, researches live strengths, and asks at most two quick questions.
- **Finds the fun first.** Spots the first boring moment, picks from 20 proven mechanics with mistake guards, and simulates 1,000 fights in a second before you playtest.
- **See it. Circle it. Fixed.** Draw straight on 3D models, pin notes on animation clips, compare before and after, and approve or undo in one click.
- **Upgrade without fear.** Already built a game for days? Your AI backs everything up first and keeps every replaced original so any upgrade is one click to undo.
- **Stream-safe by default.** Never shows API keys, logins, AWS consoles, IPs, or local file paths on stream — warns you to move to your off-stream monitor before any private popup.

---

## Studio Tour

Type `OPEN_STUDIO` in chat anytime to launch your local workspace in **Light** or **Warm Charcoal Dark**. Click any screen below to inspect it at full resolution.

<table>
  <tr>
    <td colspan="2" align="center">
      <a href="docs/studio-theme-split.png">
        <img src="docs/studio-theme-split.png" alt="Light and Warm Charcoal Dark split view of Tasks Kanban, Before and After Proof, and Pixel Studio Floor" width="100%" />
      </a>
      <br />
      <sub>Light &amp; Warm Charcoal Dark — Live Tasks, Before/After Proof &amp; Pixel Studio Floor</sub>
    </td>
  </tr>
  <tr>
    <td width="50%" align="center">
      <a href="docs/studio-3d-markup.png">
        <img src="docs/studio-3d-markup.png" alt="3D Inspector in Charcoal Dark Mode with red circle markup, scale reference, and PBR channel solo" width="100%" />
      </a>
      <br />
      <sub>3D Inspector, Draw-Over Markup &amp; PBR Solo</sub>
    </td>
    <td width="50%" align="center">
      <a href="docs/studio-ideas-canvas.png">
        <img src="docs/studio-ideas-canvas.png" alt="Ideas Canvas with pink human notes, biome concepts, red circles, and 20s Sketch-to-World" width="100%" />
      </a>
      <br />
      <sub>Ideas Canvas &amp; 20-Second Sketch-to-World</sub>
    </td>
  </tr>
  <tr>
    <td width="50%" align="center">
      <a href="docs/studio-game-bible.png">
        <img src="docs/studio-game-bible.png" alt="Game Bible IDE in Charcoal Dark Mode with document tabs, WikiLinks, and Locked Project Rules" width="100%" />
      </a>
      <br />
      <sub>Game Bible IDE, Split Panes &amp; Locked Rules</sub>
    </td>
    <td width="50%" align="center">
      <a href="docs/studio-ui-hud-previewer.png">
        <img src="docs/studio-ui-hud-previewer.png" alt="Game UI and HUD Previewer with Value/Squint critique, 50 percent Ghost Diff, and 9-point Anchor Snap" width="100%" />
      </a>
      <br />
      <sub>Game UI Previewer, Value/Squint &amp; Ghost Diff</sub>
    </td>
  </tr>
  <tr>
    <td width="50%" align="center">
      <a href="docs/studio-systems-story.png">
        <img src="docs/studio-systems-story.png" alt="Visual Gameplay Loop Builder with draggable nodes, bold arrows, Monte Carlo Sim, and live Bible sync" width="100%" />
      </a>
      <br />
      <sub>Visual Gameplay Loops &amp; Monte Carlo Sim</sub>
    </td>
    <td width="50%" align="center">
      <a href="docs/studio-sounds-lab.png">
        <img src="docs/studio-sounds-lab.png" alt="Sounds Lab in Charcoal Dark Mode with Game-State Audio Mixer, Voice Budget Matrix, and waveforms" width="100%" />
      </a>
      <br />
      <sub>Sounds Lab &amp; Game-State Audio Mixer</sub>
    </td>
  </tr>
  <tr>
    <td width="50%" align="center">
      <a href="docs/studio-anim-mocap.png">
        <img src="docs/studio-anim-mocap.png" alt="Animation and Zero-Suit Mocap Lab in Charcoal Dark Mode with Dual Timeline and Video Review Pins" width="100%" />
      </a>
      <br />
      <sub>Animation Lab, Video Pins &amp; Zero-Suit Mocap</sub>
    </td>
    <td width="50%" align="center">
      <a href="docs/studio-3d-gallery.png">
        <img src="docs/studio-3d-gallery.png" alt="Scene-filtered Assets Gallery with Character Dossiers, Where Used tracking, and multi-select batch review" width="100%" />
      </a>
      <br />
      <sub>Scene-Filtered Assets &amp; Character Dossiers</sub>
    </td>
  </tr>
</table>

---

## Built-In Game-Dev Brain

Instead of guessing physics, shaders, PBR values, or HUD layouts from scratch, the playbook tells your AI **which pro reference or library to use and when** — matched automatically to your game's genre and loaded into a lean per-game index so every upgrade actually looks and feels studio-made.

<p align="center">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="docs/graphics/knowledge-router-dark.svg" />
    <source media="(prefers-color-scheme: light)" srcset="docs/graphics/knowledge-router-light.svg" />
    <img src="docs/graphics/knowledge-router-light.svg" alt="Genre-aware knowledge and tool router across Lighting, Physics, 3D, Game Design, UI, and Audio" width="100%" />
  </picture>
</p>

Every tool is **license-audited** (blocking non-commercial traps before you ship) and **pulled just-in-time** so your game stays clean and fast. Expand the full 60+ tool matrix below to see every library, MCP, and knowledge base wired into the skill.

---

## FAQ

<details>
<summary><strong>Everything the playbook automates (full workflow guide)</strong></summary>

<br />

| When You Are… | What Your AI Automatically Builds or Does |
| :--- | :--- |
| **Starting from scratch** | Self-discovers your host, active models (e.g. Grok 5 in Cursor, Claude, Codex), Cloud GPUs, AWS servers, 2nd PC, and engines; adapts Turn 1 to your idea (Story, Visuals, or Mechanic); builds 1 killer playable slice fast. |
| **Upgrading an existing game** | Creates a Git backup snapshot + keeps every replaced asset as a 1-click reversible `v1`, hydrates every Studio tab from real project files, proves 1 pilot upgrade (`v1 → v2`), then scales across the game in parallel. |
| **Fixing boring gameplay** | Runs a structured Fun Audit (`whatisfun.keegabit.dev` 5-level loop trace + Four Keys to Fun + 20 proven mechanics w/ mistake guards) and runs 100–1,000 headless sim fights in ~1 s before visual tuning. |
| **Building or iterating on levels** | Wires a genre-adaptive Blockout / Kitbash editor with universal snapping, freehand drawings + pasted reference images with per-item AI context notes, 1-click `AI Naturalize`, and 3 parallel playable `Worlds` variants (`Try A / B / C`). |
| **Making 3D assets & characters** | Uses a Numbers-First Hybrid 3D loop (40× faster text geometry checks + dedicated 2nd visual critic): `Bob 3D` for props/kits → `Sand3D` / `Hullyeah` / `Baku` / `GameRig` for `.blend`/UVs/rigs → `physicallybased.info` PBR → `Humanoit` / `GNM` / `SAM 3D Body` / `GEM-X` for humans → `Ajian-Motion` / `Kimodo` (with clip research isolated in a separate subagent). |
| **Catching runtime & visual bugs** | Wires in-game `Shift+\` Click-to-Chat (freeze frame, Free-Cam, Parent↔Child stepping, reference paste, exact code handle), `\` Live State Switcher & Showcase Rooms (*Asset Zoo* + *3C Gym*), and a closed-loop Agentic Debug bridge with headless 4-Bot QA. |
| **Designing in-game HUD & menus** | Studies `interfaceingame.com` (`/screenshots/`, `/games/`, `/articles/`) and `gameuidatabase.com`, paints 3–4 HUD concepts over a real gameplay screenshot first, rebuilds the winner 1:1 as live dynamic UI, and verifies `16:9 / 21:9 / 16:10` + TV 5% safe area. |
| **Adding SFX, music & voices** | Pulls real DMCA-safe Foley packs first (zero synth-beep slop), applies offline studio DSP (`Spotify Pedalboard`, `-14 LUFS`), wires `Valve Steam Audio` 3D occlusion/reverb, and supports local Act-Your-Own-Voice (`ChatterboxVC` / `Seed-VC` / `Qwen3-TTS`). |
| **Scaling compute & chat hosting** | Offloads heavy builds, parallel `git worktree` lanes, 3D gen, and tests to Cloud GPUs (Cursor Ultra), AWS servers (CloudFront HTTPS web playables & UE5 Linux dedicated servers/cloud builds), or a 2nd PC — with strict OBS OPSEC. |

</details>

<details>
<summary><strong>Complete license-checked open-source stack (60+ tools)</strong></summary>

<br />

| Domain | Curated Tools Routed Automatically | License Discipline |
| :--- | :--- | :--- |
| **Engines, WebGPU & MCPs** | **UE 5.9+** (`Unreal MCP`, `EpicGames/unreal-engine-skills-for-claude-code-plugin`, `winyunq/UnrealMotionGraphicsMCP` UMG UI, `BlenderTools`), **Godot 4** (`satelliteoflove/godot-mcp`, `hi-godot/godot-ai`, `Godot-MCP-Native`, `Godot-CSG-Blockout`, `Zylann/godot_voxel`), **Unity** (`CoplayDev/unity-mcp`, `IvanMurzak/Unity-MCP`, `IAFahim/humanoid-clips`), **Three.js / WebGPU** (`vercel-labs/vgpu` / `vgpu.sh/registry` 131 WGSL primitives + headless Node + free HTTP MCP, `img2threejs`, `ZyFou/ProceduralTerrains`, `threejs-devtools-mcp`, `google/three-live`), **Roblox** (`robloxstudio-mcp`), plus zero-dependency **Engine Companion Kits** in `studio-template/engines/` | MIT / Apache-2.0 / Engine EULA |
| **2D Sprites & Skeletal Anim** | `0x0funky/agent-sprite-forge` (8-style pixel characters/bosses/maps/spritesheets, zero API key), `aldegad/sprite-gen` (1 image → identity-locked row atlases or video loops), `Rigby2D` (AutoRig layered PSDs, meshes, IK, physics + multi-engine runtimes), `diivi/aseprite-mcp` (145 tools + `check_loop_continuity`), `pixelcore`, `pixelfx`, plus Studio's 0-VRAM **2D → 3D Relief `.glb`** converter | Apache-2.0 / MIT |
| **Hybrid 3D, PBR & Mesh Repair** | `Bndrwe/bob` (265× faster hard-surface/kits), `Sandflow-ai/sand3d`, `wrong-nebula` (`Sculta` / `BoneDry` / `Hullyeah`), `blenderwright`, `rust-blender-mcp`, `Angelo`, `Baku`, `Arminando/GameRig`, `physicallybased.info` (CC0 122-material JSON API v2), `claude-photorealistic-materials`, `Haoming9527/realistic`, `TRELLIS.2` / `TRELLIS.3` *(weights watch)*, `AssetFurnace`, `StableGen` | Commercial-safe exports; `MeshLib` (NC) blocked |
| **Humans, Rigging & Motion** | `Ajian-Motion` (200 MIT BVH/JSON clips + Skill, zero login), **`nvidia/MotionBricks`** (SIGGRAPH 2026 Hugging Face / Apache-2.0 real-time SOMA motion w/ Smart Primitives), `nv-tlabs/kimodo`, `NVlabs/GEM-X` (Apache-2.0 SOMA pose), `Humanoit`, `Google GNM` (Head + Body, 88 joints), `Meta SAM 3D Body`, `MPFB2` (CC0 hands), `Handcraft` (64 grips), `gokayfem/conceptual-smooth-rigging` (MIT), `robust-weight-transfer`, `video2rig` | Commercial-safe first; SMPL/SMPL-X NC flagged prototype-only |
| **VFX, Terrain & World Craft** | `TsubuNova` (offline 3D VFX + MCP), `voyager-so/physika` (headless fracture, cloth, fire/smoke → `.glb`, `--vat`, 8×8 `--flipbook`), `eridervishi/cliffgen` (Rust erosion + 39 LOD cliff `.glb`s), `Auburn/FastNoise2`, `TexelAtlas` (451 techniques), `Blueprint Bin` (202 guides), `adriancourreges.com` (AAA Frame Studies), `lisyarus` / `bartwronski` / `webgpufundamentals.org`, `realtimevfx.com`, `shot.cafe` / `film-grab.com`, `gokayfem/shader-skills`, `AnyWater`, `JoltPhysics`, `ozz-animation`, `Recast`, `meshoptimizer` | MIT / Apache-2.0 / CC0 / Zlib |
| **Fun Audits & Game Design** | `whatisfun.keegabit.dev` (5-level loop trace + Four Keys), 20 High-Leverage Mechanics w/ mistake guards (`@gognaa` / `game-mechanics-skill`), Maddy Thorson (*Celeste* physics), Itay Keren (*Scroll Back* cameras), `easings.net`, Octalysis White-Hat check, `honey-greenhouse` 19-prompt guide, glTF `extras.hits`/`path` sync, 1,000-fight headless balance sims | Fix rules — never paper over dull play w/ XP |
| **Audio & Spatial Sound** | Real CC0/royalty-free Foley (Sonniss GDC, 99Sounds, Freesound CC0, Kenney), **`mirli-ai/soundbox`** (*Mirli*, MIT local offline ElevenLabs/Suno alternative + 54-tool MCP), **`maximilianfeix/plinkfx`** (CC0 303 code SFX w/ 4-take anti-repeat), `DominikScholz/walzer` (JS/WASM music), `tiks`/`foley` (Web UI cues), `Spotify Pedalboard` (offline DSP/LUFS), `Valve Steam Audio` (3D occlusion/reverb/HRTF), `ChatterboxVC` / `Seed-VC` / `Qwen3-TTS` / `Voicebox` | Zero beep-synth slop; Mixkit/Pixabay music blocked |
| **Playtest & Auto-QA** | `@playwright/mcp`, `threejs-devtools-mcp`, `satelliteoflove/godot-mcp`, `unslop-godot` (74-rule safe-copy Godot fixer), `GdUnit4`, 4-Bot Matrix + Fun Report, `playtest-lab`, `satura-space`, `glitchless`, Closed-Loop Agentic Debug Bridge + 2nd Visual Critic | Uneditable-test rule & 0 live bot stalls |

</details>

<details>
<summary><strong>What's inside this repo (9 modular skill files + Studio app)</strong></summary>

<br />

```text
xqc-ai-game-studio/
├── README.md                                  # Visual overview & 10-second install
├── Studio.cmd                                 # 1-click Windows preview launcher
├── LICENSE                                    # MIT License
├── docs/                                      # Clean 1520×964 captures, walkthrough GIF & dark/light SVGs
├── studio-template/                           # Lightweight React + Vite + Three.js Studio (Light + Charcoal Dark)
│   ├── engines/                               # Zero-dependency Godot 4, Unity 6, UE5 & Web companion capture/import/cue kits
│   ├── scripts/studioPlugin.mjs               # Loopback Vite middleware (.gamestudio/*.md sync + values)
│   └── src/                                   # 9 lazy-loaded tabs, 2D→3D Relief, Selective Restore, Custom Shortcuts & Safe Areas
└── skills/
    └── stream-game-studio/                    # Modular plain-English playbook your AI installs
        ├── SKILL.md                           # Main Chat GPS, self-discovery, OPSEC floor & phased loop
        └── references/
            ├── first-run-setup.md             # Self-discovering setup, Cloud GPUs, AWS, 2nd PC, live AI pairing & pedals
            ├── tools-and-pipelines.md         # Engines, WebGPU (vgpu.sh, img2threejs), Hybrid 3D, motion & audio/DSP
            ├── world-craft-and-assets.md      # TexelAtlas, physicallybased.info, 40× 3D loop, ground math & CC0 assets
            ├── fun-and-game-design.md         # 5-level loop Fun Audit, 20 mechanics, Octalysis & headless balance sims
            ├── studio-architecture.md         # Local server wiring, stream auth, .studio/*.json contracts & dispatch
            ├── studio-views.md                # All 8 Studio tabs, Canvas, Game Bible IDE, Value Links & hydration
            ├── playtest-and-e2e.md            # Shift+\ Click-to-Chat, \ State Switcher, Showcase Rooms & Agentic Debug
            └── ui-and-game-hud-craft.md       # Studio craft tokens & anti-slop in-game HUD pipeline
```

</details>

<details>
<summary><strong>FAQ: non-game chats, Cloud GPUs/AWS, mixing AI models, voice/pedals & updates</strong></summary>

<br />

- **Will this mess up my non-game chats?** No — it installs as a games-only skill (`~/.claude/skills/`, `~/.agents/skills/`, `~/.codex/skills/`, or `.cursor/rules/`) and scopes speed/MCP settings strictly inside each game folder.
- **How do Cloud GPUs (Cursor Ultra), AWS servers, and 2nd PCs fit in?** Your AI inspects what compute and hosting you have available first (asking only 1–2 quick questions if unclear), offloads heavy builds/3D/tests to Cloud GPUs or a 2nd PC, and deploys web playables or Unreal Engine dedicated servers to AWS without ever leaking credentials or IPs on stream.
- **Can I mix different AI models (Grok 5, Claude, GPT/Astra, Gemini)?** Yes — instead of hardcoding stale pairings, your AI checks which models you have right now, researches their current strengths for your engine, proposes the cleanest role split, and mentions any helpful extra tool once in plain English. Every host shares one `<game>/CLAUDE.md → @AGENTS.md` map.
- **Free voice dictation & 3-pedal setup?** After your first playable, your AI can configure free offline **[Spokenly](https://spokenly.app)** *(zero affiliation)* with a hotkey or AutoHotkey v2 3-pedal script (`Hold = Dictate`, `Pedal 2 = Safe Queue/Send`, `Pedal 3 = Cancel/Clear`).
- **How do I update or uninstall?** Delete the `stream-game-studio` skill folder and `~/.stream-game-studio/` to uninstall; to update, ask your AI to re-fetch `SKILL.md` and every file inside `skills/stream-game-studio/references/`.

</details>

<details>
<summary><strong>Credits & public AI game-dev inspiration</strong></summary>

<br />

Independent open-source MIT playbook — not affiliated with any creator, studio, or vendor. Built by studying public workflows, open-source tools, and community forks:
- **Workflows & Demos:** [`@poteto`](https://www.twitch.tv/potetochipz), [`kevintngo`](https://kevintngo.github.io/game-dev-guide/) (`space-hoops`, `cinderwatch`, `handcraft`, *The Last Lantern* assets in previews), [`@trq212`](https://x.com/trq212), [`@addyosmani`](https://x.com/addyosmani/status/2132737146096353512), [`@0xKense1`](https://one-drawing.pages.dev/#tools), [`orangeegg-sandbox`](https://github.com/orangeegg-sandbox/xqc-ai-game-studio), [OpenAI *Afterlight*](https://developers.openai.com/blog/building-afterlight-with-astra) & [*Void Explorer*](https://developers.openai.com/blog/how-to-build-games-with-astra), `@_isaacadams`, `@firtoz`, `@gognaa` & `luisMDev`, `@DuncanCantDie`, `keegabit`, `azakhary`, `@BlendiByl`, `@0xMovez`, `@offsyntax`, `@Stefan_3D_AI`.
- **Open-Source Ecosystem:** `TexelAtlas`, `physicallybased.info`, `Blueprint Bin`, `GameDev Cheatsheet`, `vercel-labs/vgpu`, `img2threejs`, `Bndrwe/bob`, `Sandflow-ai/sand3d`, `wrong-nebula` (`Sculta` / `BoneDry` / `Hullyeah`), `EpicGames/unreal-engine-skills-for-claude-code-plugin`, `HoldMyBeer-gg/blenderwright`, `EL4CTEO/rust-blender-mcp`, `Angelo`, `Arminando/GameRig`, `Haoming9527/realistic`, `cbevss/claude-photorealistic-materials`, `TsubuNova`, `voyager-so/physika`, `eridervishi/cliffgen`, `Auburn/FastNoise2`, `Zylann/godot_voxel`, `DmitriyGolub/threejs-devtools-mcp`, `google/three-live`, `jaisurya-dev-art/rigby2d`, `aldegad/sprite-gen`, `satelliteoflove/godot-mcp`, `DeadInternetStudios/unslop-godot`, `qwqzhanqwq/Godot-CSG-Blockout`, `Ajian-Motion`, `nv-tlabs/kimodo`, `NVlabs/GEM-X`, `Humanoit`, `Google GNM`, `Meta SAM 3D Body`, `microsoft/TRELLIS.2` & `TRELLIS.3`, `video2rig`, `robust-weight-transfer`, `geometry-script`, `gokayfem/conceptual-smooth-rigging`, `Sstobo/bloodlathe`, `Spotify Pedalboard`, `Valve Steam Audio`, `Chatterbox` / `Seed-VC` / `Voicebox` / `Qwen3-TTS`, `JoltPhysics`, `ozz-animation`, `Recast`, `meshoptimizer`, `AnyWater`, `charpipe`, `pixel-agents`, `satura-space`, `playtest-lab`, `draum`, `Juicee`, `glitchless`, and `ohmygame`.

</details>
