# Engine Selection, Tool Discovery & AI Asset Pipelines

Pointers: lookup-first bases, world craft, free assets & optimization → `references/world-craft-and-assets.md`; Studio views & Sounds Lab → `references/studio-views.md`; Codex config & 2nd-PC offload → `references/first-run-setup.md`.

## Contents
- [§1. Engine Detection & Selection](#1-engine-detection--selection)
- [§2. Broad Discovery & `RESOURCE_INDEX.md` Escape Hatch](#2-broad-discovery--resource_indexmd-escape-hatch)
- [§3. Lean On-Demand Reference Skill Repos](#3-lean-on-demand-reference-skill-repos)
- [§4. Day-1 Core & Smart Stream-Safe 3D Routing](#4-day-1-core--smart-stream-safe-3d-routing)
- [§5. Specialist Tools & Libraries (By Domain)](#5-specialist-tools--libraries-by-domain)

## 1. Engine Detection & Selection
Stay engine-agnostic—match the engine to the project:
- **Existing project**: inspect the repo first to detect engine (UE5, Unity, Godot, Three.js/Web) and build tools.
- **New project**: recommend the best fit (visual wow, stream build speed, genre) in 2 plain sentences before scaffolding; suggest a PII-free root like `C:\Games\<slug>\` (fallback `C:\Users\Public\Games\<slug>\`).
- **Paid-release license note** (commercial plans only): Godot 4 is `$0` MIT; UE5 is `$0` up to `$1M` revenue; Unity Personal requires Pro ≥`$200K/yr`.
- **Local map (`<game>/AGENTS.md`)**: keep the 4-line Studio anchor, engine quirks, build/run commands, key paths, past fixes, and non-obvious "WHY" invariants (save keys, intentional streamer quirks) so compacted sessions stay accurate. Assign distinct ports to parallel web/server test worktrees.

## 2. Broad Discovery & `RESOURCE_INDEX.md` Escape Hatch
Search across sources and timeframes (classics + recent releases): `skills.sh`, `agentskills.io`, `smithery.ai`, `glama.ai`, `pulsemcp.com`, `trendshift.io`, GitHub (top stars + recent commits), and `zhuyansen/awesome-3d-skills`.
Study shipped AI games & field guides: `kevintngo/space-hoops`, `kevintngo/cinderwatch`, and `kevintngo.github.io/game-dev-guide/` (`/guides/the-last-lantern/`, `/topics/scenes-and-space/`, `/topics/light-and-surfaces/`, `/topics/motion-and-feel/`, `/topics/controls-and-combat/`, `/topics/game-systems/`, `/topics/performance/`, `/topics/pitfalls-and-fixes/`, `/concepts/`, `/glossary/`). Save strong finds to `~/.stream-game-studio/learned-playbook.md`.

- **`<game>/RESOURCE_INDEX.md`** (`@offsyntax` progressive disclosure & *"Free & Open-Source Game Dev Resources"*): index local assets, ref repos, and docs once (filenames + TOCs) into a 1-page task map (`"water shader"`, `"wall-run physics"`, `"footsteps"` → paths). Add to `<game>/AGENTS.md` (mirrored by `CLAUDE.md`): *"Never reinvent from scratch before checking `RESOURCE_INDEX.md`, `TexelAtlas`, `Blueprint Bin`, and free CC0/MIT packs. Read only the 1–3 relevant files before building; if local assets are weak/outdated or better OSS exists, pitch the upgrade first."*

| Category | Curated Free / OSS References (on demand) |
|---|---|
| Directories & Packs | `github.com/ellisonleao/magictools` (18k★), `github.com/Calinou/awesome-godot` (11k★), `github.com/agmmnn/awesome-blender` (8k★), `directedgames.com/packs/` |
| Multiplayer & Netcode | `github.com/0xFA11/MultiplayerNetworkingResources` (8.8k★ — Gambetta, Valve/Riot/Halo, rollback vs. client-server, prediction/reconciliation) |
| Shaders & Math | `github.com/lettier/3d-game-shaders-for-beginners` (20k★ GLSL Fresnel, rim, cel, SSR, refraction, foam, flow maps, DoF, LUT), `The Book of Shaders`, `Inigo Quilez` (SDFs), `Red Blob Games` (A\*, hex, procgen) |
| Architecture & Debug | `Game Programming Patterns`, `The Level Design Book`, `RenderDoc` (MIT GPU frame/draw-call/shader debugger), `Game Accessibility Guidelines` |

## 3. Lean On-Demand Reference Skill Repos
Load **1 lean pack for the active engine** in Phase 2 (e.g., `awesome-gamedev-agent-skills` filtered) for zero upfront token tax. Consult others only when their domain enters the game. Audit scripts before running, install to `<project>/.agents/skills/`, and log kept/dropped notes to `.studio/setup-log.md` (1 chat sentence).

| Repo (`github.com/<slug>`) | Scope & Usage |
|---|---|
| `gamedev-skills/awesome-gamedev-agent-skills` | 82 cross-engine skills, 12 engines, native Codex router; load active engine only. |
| `Donchitos/Claude-Code-Game-Studios` | Cherry-pick feel, polish, audio, QA, active engine; skip unused engines & 49-agent org chart. |
| `scenario-labs/skills` | Zero-MCP folders (`skills/dcc/blender/*`, `skills/game-engines/<active-engine>/*`). Python `bpy`—translate for Baku JS. |
| `EL4CTEO/blender-skills` & `arjun988/blender-skills` | `EL4CTEO` (Blender 5.2/5.3) vs. `arjun988` (combat-anim/rig/export). Pick ~8–15 recipes, not 95; Python `bpy`. |
| `WhiteTowerAI/ohmygame` | OSS Electron studio app (not skills); study engine plugins/patterns only. |
| `MiniMax-AI/skills` (`shader-dev`) | MIT — 36 GLSL, volumetric, post-process shaders. |
| `gokayfem/shader-skills` & `gokayfem/glsl-studies` | MIT — 275 GLSL ES 3.00 funcs (25 modules), `glsl_tools.py` linter/bundler, `#define DEBUG_MODE 0..6`, AgX/`Khronos PBR Neutral`; 1,000 studies (lookup first). |
| `majidmanzarpour/threejs-game-skills`, `CloudAI-X/threejs-skills`, `patch-gg/pixelfx` | MIT — Three.js WebGPU/TSL & feel; 240+ code-driven pixel VFX sprite sheets. |
| `ndragun92/gamedev-craft` | MIT — 20 skills, 60 playtest/craft checks, Multi-Model Game Director (`docs/game-director.md`). |
| `OpenDCAI/GameFactory-3A` | Apache-2.0 — `3AGameFactory-VFX` (text/video → UE5/Unity/Godot ~4× faster) & `3AGameFactory-Motion` (multiped/winged/axial/mech rigging). |
| `bakboem/ai-3d-character-pipeline` (*charpipe*) | MIT — Dressed GLB swaps (~1.1 MB), 1 Mixamo rig `<0.5°` (`align_bones.ts`, `mask_arms.py`, `fist_socket.ts`, T→A bake, 19 repair CLIs). |
| `bmad-code-org/bmad-module-game-dev-studio` | MIT — GDD + `DESIGN.md` (visuals) & `EXPERIENCE.md` (HUD, inputs, journeys). |
| `AlterLab-IEU/AlterLab_GameForge` | MIT — Pitfalls (Godot 4.7, Unity 6.3 LTS, UE 5.8, Three.js r187, Phaser 4) + role templates. |
| `ZSeven-W/dsh-game-studio` | MIT — Playable-first 2D/3D web loops & numbered AI art swapping. |

## 4. Day-1 Core & Smart Stream-Safe 3D Routing
Pair frontier AI (logic, architecture, UI, 2D concepts, 4-view turnarounds, repainting, orchestration) with specialists for anatomy, shaders, retopo/rigging, cameras/juice/VFX, PBR, Foley, voice swap, and E2E. Pull tools just-in-time: defer multi-GB weights until needed, ask before desktop installs.

- **Active Engine MCP + `@playwright/mcp` (`--headless`, Apache-2.0)**: UE5 (native UE 5.9+ Experimental MCP on `port 8000 /mcp` + official MIT **`EpicGames/unreal-engine-skills-for-claude-code-plugin`** [30+ toolsets, `/plugin install unreal-engine-skills-for-claude-code@claude-plugins-official`] + **`EpicGames/BlenderTools`** `send2ue`/`ue2rigify`, `ChiR24/Unreal_mcp`, `db-lyon/ue-mcp`, `kevinpbuckley/VibeUE`); Unity (`CoplayDev/unity-mcp`, `IvanMurzak/Unity-MCP`); Godot (`IvanMurzak/Godot-MCP`, `tugcantopaloglu/godot-mcp`, `Coding-Solo/godot-mcp`); Roblox (`Chrrxs/robloxstudio-mcp`, MIT); multi-engine ref `OpenDCAI/GameFactory-3A`.
- **Visual Direction**: prioritize **Nano Banana 3** when connected (suggest once calmly in 1 plain line, zero affiliation, off-stream `⚠️ STREAM WARNING` for any key/login) for **high-impact Studio visuals**—Canvas concepts, Game Bible hero embeds, Target Gameplay Screenshots, multi-angle greybox repaints, Target HUD Mockups over real frames, 4-view turnarounds, and VFX keyframes—falling back seamlessly to Codex/Astra built-in image gen when unconfigured. **Do NOT waste Nano Banana 3 on tiny storyboard/gameplay-loop node icons** (use real game screenshots, existing item icons, 3D-to-2D renders, or clean Astra SVGs/images instead; `references/studio-views.md` §1). Pair with **Muse Video 2** (faster) / **Kling 4.5** / **Seedance 2.6** for motion and VFX clips. Hand off 3D, anatomy, shaders, audio, and E2E to §5 (never hand-code weak DIY approximations when a vetted specialist exists).
- **Hybrid 3D Routing (Anti-Stock-Blender — Combine Strengths, Cover Gaps):** No single 3D tool wins every task. Even if asked to *"use Blender"*, combine these automatically for 10–265× faster iteration, 0% idle VRAM, and stream safety:

| Asset / Stage | Best Tool(s) | Strengths vs. Gaps (Why Hybrid) |
|---|---|---|
| **1. Fast hard-surface props, modular level kits, rapid 20-variant batches & renders** | **`Bob` (`github.com/Bndrwe/bob`, MIT)** — 1.25 MB static binary, 0% VRAM, **265× faster than Blender & 2× faster than Sculta** (runs Sculta `.pipe` scripts unchanged!). MCP batch mode (~70% fewer tokens), `bob-live --lan`, CPU/`bob-gpu` path tracer, procedural rigs + named game clips (`humanoid`/`mixamo`/`unreal` + `bob-fbx`), Blender add-on, & automatic geometry checks (`WT=ok`, holes, *"parts almost touch"* gap warnings). *(Complements: `wrong.systems/stack/` `Rootcause` flora/terrain, `Clipen` 2D SVG, `Sculta`/`Jolteon`, or `instruktlabs/kiln` MIT.)* | **Shines:** millisecond cold start (`0.85 ms`), self-correcting solid geometry, instant contact sheets & rapid prop/level-kit variants. **Gaps:** 1 material per part, box-projected textures (no full seam UV/PBR bake), no organic sculpting, cannot read `.blend`; Windows `bob.exe` falls back to WSL if needed → pair with rows 2–5. |
| **2. LLM-first Blender scenes, Geometry Nodes, UV/retopo & collision hulls** | **`Sandflow-ai/sand3d`** (Apache-2.0, `bpy 4.5\|5.2` — **2–6× fewer tokens** than raw `bpy`, named parts/edges/faces, kinematic joints & nature/water/terrain guides) + **`carson-katri/geometry-script`** (GPL-3.0, Geometry Nodes/Shaders/Compositor as Python w/ `.claude-plugin/`) + **`Hullyeah`** (`wrong.systems/stack/`, GPL-3.0 offline — quad retopo, UV packing, PBR bake & collision hulls; exported assets 100% yours, never link GPL in closed binaries) + **`Baku`** (`anomalyco/baku`, Blender 5.3 daemon, `gpu_slots = 1`, short `BAKU_RUNTIME_DIR` like `C:\baku`). Mesh-repair/UV MIT kit for broken multi-piece AI meshes: `mikedh/trimesh`, `huxingyi/autoremesher`, `jpcy/xatlas`, `danielgatis/rembg`, `nutti/fake-bpy-module` (real `bpy` stubs), `ucupumar/ucupaint` (GPL-3.0 layered PBR paint). | **Covers Bob's UV, `.blend` & multi-material gaps:** full Blender scenes/shaders at 2–6× lower token cost + clean quad retopo, UV unwrap, PBR baking & collision hulls. *(Avoid `MeshInspector/MeshLib` — Non-Commercial license trap!)* |
| **3. Organic creatures, hero silhouettes & multi-view re-texturing** | 4-view turnaround → **`TRELLIS.2`** / **`AssetFurnace`** (`Bingeljell/image-to-3dlab`) → **`StableGen`** (multi-camera consistent re-texturing) → **`Hullyeah`/`Baku`/`Angelo`** cleanup *(2nd-PC offload)*. Modular rule: raw auto-3D (Tripo / `Tripo-Studio-MCP` OAuth off-stream) is silhouette study only—rebuild moving parts with real pivots; `charpipe` or **`sentfromspacevr/robust-weight-transfer`** (GPL-3.0 offline C++ Laplacian weight inpainting) for multi-outfit/armor swaps (`<0.5°`) + **`naelstrof/blender-jiggle-physics`** (GPL-3.0 Verlet secondary hair/cape motion). | **Covers Bob's organic/texture gap:** sculpted forms, painted PBR detail & clean outfit skinning transfer without mesh tearing. |
| **4. Humans, 1st-person hands & faces** | **`Humanoit`** (`azakhary/humanoit`, MIT — 1st-person viewmodel hands, Character Atelier, quest lip-sync), **`Google GNM`** (`Head + Body`, Apache-2.0, 88 joints + 68 OpenXR blendshapes), **`facebookresearch/sam-3d-body`** (SAM License, commercial-safe), **`makehumancommunity/mpfb2`** (CC0 1.0 assets/clean hands inside Blender), or UE5 MetaHuman. | **Never** let raw AI 3D or CAD tools sculpt human hands/faces. |
| **5. Safe Blender MCP, `.blend` finishing & `video2rig`** | **`Angelo`** (`angelo.studio`, GPL-3.0 side-by-side: 1.55× EEVEE, 1.18–1.28× Cycles, 83 tools, 2.4× faster agent loops), **`HoldMyBeer-gg/blenderwright`** (MIT, 279 typed tools, HMAC-signed socket, raw Python OFF by default, `uvx blenderwright`), or `blender --background` + **`EL4CTEO/rust-blender-mcp`** (Apache-2.0, 20–30× faster, atomic 200-call `batch` w/ rollback). *(Prefer over unsigned `ahujasid/mcp-for-blender`.)* | **Finishing hub:** opens Bob/Sand3D scenes for manual sculpts, complex shaders, `video2rig`, or existing `.blend` projects. |

## 5. Specialist Tools & Libraries (By Domain)

### 2D, Pixel, Voxel, Blockout & PBR
| Domain | Tools & Repos |
|---|---|
| 2D / Pixel / Voxel | `xikhar/pixelcore` (3k★ MIT skill + WebGL2 lit pixel engine w/ palette snap), `Aseprite MCP`, `Blockbench MCP` (low-poly/voxel/PSX + tex/rig), `LDtk` / `Tiled` |
| Blockout, PBR, VFX & Feel | `TrenchBroom` / `ProBuilder` / `Cyclops` / UE Modeling Mode; **`HarukiExplorer/tsubunova`** (MIT offline browser/Win 3D VFX editor — 256 parts, 88 presets, exports to UE5/Unity/Godot/PNG flipbooks + optional MCP; prefer over `Effekseer`); `RodZill4/material-maker` (MIT PBR), **`sakalond/StableGen`** (GPL-3.0 Blender 4.2–5.1+ + ComfyUI multi-camera consistent re-texturing, masked part edits, Marigold PBR bake, TRELLIS.2 + LATO.2 + SkinTokens — great for upgrading existing flat meshes & 2nd-PC offload; skip Day-1 on live OBS GPU). Baseline feel + Borderless Windowed, Master/Music/SFX sliders, gamepad. |

### Engine Core Pillars, Feel, Cameras, VFX & Water
| Pillar / Engine | Tools, Repos & Licenses |
|---|---|
| 4 AAA Core Pillars (custom/Web/WASM) | `jrouwe/JoltPhysics` (MIT rigid-body, vehicles, ragdolls, WASM); `guillaumeblanc/ozz-animation` (MIT SIMD skeletal/WASM); `recastnavigation/recastnavigation` (Zlib navmesh, `DetourTileCache`, `DetourCrowd`); `zeux/meshoptimizer` (MIT `gltfpack`, `clusterlod.h`) |
| Godot 4 (MIT) | `ramokz/phantom-camera`, `Kelpekk/Juicee`, `haowg/GODOT-VFX-LIBRARY`, `TokisanGames/Terrain3D`, `HungryProton/scatter` (*ProtonScatter*), `func-godot`, `limbonaut/limboai`, `nathanhoad/godot_dialogue_manager` |
| Unity | `KyryloKuzyk/PrimeTween` (MIT), `Cinemachine`, `Cysharp/UniTask` (MIT), `keijiro` VFX/Kino (Unlicense/MIT), **`IAFahim/humanoid-clips`** (CC0 Quaternius UAL 1+2 — 86 validated Humanoid clips `≤1.0°/1.0cm` retarget parity via 1-line Unity Package Manager git URL) |
| UE5 (EULA) | Game Animation Sample (`GASP`, 500+ Motion Matching anims, UE 5.7–5.9: Mover Plugin, Chooser Pose Search, Physics Control Component, Multi-Character Motion Matching, Powered Ragdoll `SandboxCharacter_Mover_Ragdoll`) — `dev.epicgames.com/documentation/unreal-engine/game-animation-sample-project-in-unreal-engine`; Lyra Starter Game; UE5 PCG / Electric Dreams |
| Three.js / WebGPU / Water | `mustache-dev/Three-VFX` (MIT), `pmndrs/postprocessing`, `n8python/n8ao` (CC0 AO), `pmndrs/ecctrl` (MIT), `gkjohnson/three-mesh-bvh` (MIT), `apekshik/anywater` (synced UE5.8/Blender 5.2/Three.js ocean + CC0 `orca.glb`), Tidewater (MIT WebGPU/WGSL FFT + sky + GTAO), Clearwater (MIT WebGL2 FFT), Speedball GI (MIT WebGPU DDGI) |

### AI 3D, Part Decomposition, Auto-Rigging & Compression
Check `laxshmate/genmodelfit` vs. VRAM first (2nd-PC offload: `references/first-run-setup.md §3`).

| Stage | Tools & License Notes |
|---|---|
| 3D Gen & Parts | `microsoft/TRELLIS.2` (MIT 4B O-Voxel PBR — Linux/WSL2, 24 GB VRAM; avoid optional NVIDIA NC rasterizers for paid builds); `wgsxm/PartCrafter` (MIT modular parts from 1 image); **`Bingeljell/image-to-3dlab`** (*AssetFurnace* — local offline pipeline: text/image → TRELLIS.2/Hunyuan3D → auto-rig → Kimodo anim presets → `.glb`, ideal for 2nd PC); `Tencent-Hunyuan/Hunyuan3D-2.1+` (1M MAU/geo terms); TripoSG / Tripo API. Registry: Open Source 3D Assets (991+ CC0 GLB JSON registry w/ `AGENTS.md`). |
| Auto-Rigging | `VAST-AI-Research/UniRig` (MIT), `SkinTokens` (MIT), `Mesh2Motion` (MIT/CC0), `OpenDCAI/GameFactory-3A` (`Motion`), `AccuRIG` (finger weights) |
| Compression | `gltf-transform` / `meshoptimizer` (`gltfpack`) for builds; keep `.studio/previews/*.glb` uncompressed for Three.js. |

### Hands, Faces, Phone Video → Character, Video VFX & Zero-Suit Mocap
- **Hands (`kevintngo/handcraft`, MIT)**: 64 60fps anims (128 sided grips, lifts, catches, tosses, two-hand pulls, finger-pad contact & wrist yield) for UE 5.9, Blender 5.2, glTF (`hands.glb`).
- **Faces & Full Body (`google/GNM` — `GNM Head` + `GNM Body` + `GNM Prediction`, Apache-2.0)**: commercial-safe parametric human ecosystem. `GNM Head` maps webcam clips → fitted head + 68 OpenXR blendshapes (eyes, teeth, tongue, wink refinement, stylized OK). **`GNM Body`** (`google.github.io/GNM/body/`) unifies body, head & hands (37k-vert continuous mesh, 61 skeletal scale + 100–291 shape modes, 88 LBS joints incl. 24 swing-twist helper joints, sharing GNM Head's 383 facial modes). Local GPU or 2nd PC.
- **Commercial-Safe Full-Body Recovery (`facebookresearch/sam-3d-body`, SAM License)**: Meta's single-image/frame full-body + hands + feet 3D Human Mesh Recovery (Momentum Human Rig, mask/keypoint promptable, occlusion-robust). **Royalty-free commercial use allowed** (include SAM License on redistribution; beats SMPL NC weights for paid builds).
- **Phone Video / Real-Person Clip → Playable Character**: when the streamer drops a short phone clip of a real person (e.g., `IMG_0303.mov`) and asks to put them in the game:
  1. Reuse the game's existing character pipeline first (UE5 MetaHuman / Mesh-to-MetaHuman + custom `Baku`/Blender clothing, hair & facial hair; or `Humanoit` / `Google GNM` Head+Body / `SAM 3D Body` + rigged body in Unity/Godot/Web).
  2. Integrate them as animated, playable/rescuable right away while keeping the regular game opening unchanged; state honestly in 1 plain line that the likeness is an approximation.
  3. Ship a clickable short `.mp4` animation preview (`Watch [Name]'s in-game animation`) plus a **1-key instant test-spawn** (`"Press Enter / [Key] to start directly facing [Name]"`; see `references/playtest-and-e2e.md` §1).
- **VFX (`TsubuNova` + Video-to-Shader `@kevin_t_ngo`)**: for fast real-time particle/shader VFX, use **`HarukiExplorer/tsubunova`** (MIT, offline, MCP, exports to UE5/Unity/Godot/PNG). For hero cinematic VFX, generate keyframes (Nano Banana 3 / native) → Kling 4.5 or Muse Video 2 clips (~2 min for 5) → real-time GLSL/Niagara/VFX Graph/Three.js shader (or `3AGameFactory-VFX`).
- **Video as 3D Mocap** (offer both paths):
  1. **`canitcode/video2rig` (DINOv2 + Blender 4.x, AGPL-3.0 offline authoring tool)**: render start picture of your own rigged model (`render_start.py`, front+side) → animate from first frame in **Seedance / Kling 4.5 / Muse Video 2 / Veo / Runway** → `video2rig` fits the full clip onto your Blender skeleton as an editable Action (`.glb`/`.fbx`, zero manual tracking points). *License guard: exported `.glb`/`.fbx` animations are yours; never embed or host `video2rig` as a SaaS.*
  2. **First/Last-Frame or Dual-Angle (`patch.gg/blendi/motion-lab`, `@BlendiByl`)**: for paired interactions (takedowns, doors, chests) or non-humanoids (dragons, spiders, wings), render start/end or 2 orthogonal angles side-by-side → animate in **Muse Video 2 / Kling 4.5 / Seedance 2.6** (64% → 90% silhouette match) → fit 3D joints/contacts onto Blender/Three.js rigs.
- **Zero-Suit One-Take Mocap**: state upfront **no suit/stickers needed**—fitted contrasting clothes, clean camera, 2 s A-pose, in-place moves (also accept `.fbx`/`.bvh`). **OBS Webcam-Busy Fallback:** streamers' main webcam is often held by OBS; if `getUserMedia` reports busy/denied, immediately accept a dropped phone `.mp4`/`.webm` clip or secondary camera without stalling. Give per-move filming guide (prop, distance, angles, reps).
  - **Intake & staged previews**: 1 narrated video (auto-transcribe labels, drop *"redo/forget that"*, trim desk walk, slice) → `Video + Skeleton Overlay` → `3D Stickman` → `Fast Unclothed Clay Base Mannequin` → dressed-rig bake (Mirror L↔R, In-Place, Loop Seam smooth, Firm Feet, `Natural | Snappy | Anime`).
  - **OSS starters** (pick best current): `facebookresearch/sam-3d-body` (SAM License, commercial-safe), `MediaPipe` (Apache-2.0), `AccuRIG`, Rokoko Free Library, `zju3dv/GVHMR` / `PromptHMR` / `MaxLiu22/Motion2MixamoRig` (prototype/free only — SMPL/SMPL-X NC weights!), `Tencent-Hunyuan/HY-Motion-1.0`, local Whisper + `ffmpeg`, optional Cascadeur (Free=NC; Pro=paid) → retarget in `Baku`. Audit via `ffmpeg` contact sheets + loudness/spectral checks.
- **UE5 Biped Retargeting** (`dev.epicgames.com/documentation/unreal-engine/retargeting-bipeds-with-ik-rig-in-unreal-engine`): (1) set Retarget Root + bone Chains, (2) match T-/A-pose before export, (3) bind IK Goals on feet/hands.

### Automated E2E Playtesting, Visual Debug & QA
- **Native first**: `@playwright/mcp` (`--headless`, Web), `GdUnit4` (MIT, Godot 4), Unity Test Framework Play Mode, UE5 Functional Testing / Gauntlet.
- **Add-on QA**: `miandbits/playtest-lab` (MIT bot Fun Reports + AI Personas, Web/Unity/Godot), `saturadev/satura-space` (Apache-2.0 Unity 6 Spotlight Tuner + Before/After), `theisegoria/game-development-studio` (MIT GLB checks + semantic Render Diff Heatmaps), `prometheion/draum` (Apache-2.0 3D Click-to-Pin + deterministic replay), `koronto11/ludo-npc-ai` (MIT dialogue graph), on-demand `glitchless-gg/glitchless` (MIT death/rage-quit heatmaps + MCP) or `ramenvr/autopilot`. Isolate `AltTester` (GPL-3.0) via `defineConstraints: ["DEVELOPMENT_BUILD"]`.

### Audio Pipeline (AI-Side Capabilities)
> Source these automatically behind the scenes; surface finished picks in the Studio Sounds Lab for preview, A/B, and feedback (`references/studio-views.md §1`).

| Stage | Tools, Repos & License Rules |
|---|---|
| 1. Real DMCA-Safe SFX, Offline DSP & Spatial 3D Audio | Pick, trim, layer, pitch-shift from Sonniss GDC, 99Sounds, Freesound CC0, Shapeforms, Kenney Audio, OpenGameArt CC0, Versilian CC0, ChipTone/`ZzFX`, Mixkit SFX (`references/world-craft-and-assets.md §3`). **Offline studio DSP (`spotify/pedalboard`, GPL-3.0 offline authoring tool — exported `.wav`/`.ogg` are 100% yours; NEVER bundle GPL Python lib inside a shipped binary):** apply real reverb, radio/helmet/cave/underwater EQ, compression, pitch-shift, `-14 LUFS` mastering & VST3/AU effects via Python scripts. **Real-time 3D spatial sound (`ValveSoftware/steam-audio`, Apache-2.0):** official Valve HRTF, geometry occlusion & physics reverb plugins for UE5, Unity, FMOD, Wwise & C++. **No `beep.py` synth slop:** NEVER synthesize realistic footsteps/weapons/doors with numpy sine-noise; keep `ZzFX`/`ChipTone` strictly retro/chiptune. |
| 2. Act Dialogue → Voice Changer (STS) | Offer when TTS feels flat or streamer wants to act (keeps timing, laughs, pauses, energy). MIT local (main/2nd PC): `resemble-ai/chatterbox` (`ChatterboxVC`, S3Gen flow-matching; yells/laughs) & `IAHispano/Applio` (RVC v2 trained). Zero-shot + singing: `Plachtaa/seed-vc` (GPL-3.0, 1–30 s ref, v2 `hubert-bsqvae-small` accent fix). Cloud: ElevenLabs Voice Changer v2 (0% VRAM, 17k+ voices). |
| 3. Local TTS (Commercial-Safe) | `QwenLM/Qwen3-TTS` (Apache-2.0, 1.7B/0.6B, 3 s clone, NL voice/emotion, 97 ms stream); `canopyai/Orpheus-TTS` (Apache-2.0, 3B Llama w/ emotion tags); `Zyphra/Zonos` (Apache-2.0, 44 kHz, 2× RT 4090, 6 GB+ VRAM); `FunAudioLLM/CosyVoice` 3.0 (Apache-2.0, multilingual + 25 Hz VC); `resemble-ai/chatterbox` (`Chatterbox-Turbo` 350M / `Nano` 110M, MIT, `[laugh]`, Nano 3× RT CPU); `myshell-ai/OpenVoice` (MIT v2); `hexgrad/kokoro` (82M CPU); `jamiepine/voicebox` (MIT all-in-one bundling Qwen3-TTS/Chatterbox Turbo/Kokoro/LuxTTS + `voicebox_speak` MCP). |
| 4. Stream/Prototype TTS & Music | Verify paid licenses: `fishaudio/fish-speech` (`Fish Audio S2 Pro / Drama 3`, `[whisper]`/`[angry]`/`[laughing]`, **Research/Community License restricts commercial redistribution**); `SWivid/F5-TTS` (MIT code, **CC-BY-NC** weights); `index-tts/index-tts` (check license). Cloud (0% VRAM): ElevenLabs MCP, `Eleven Music 2.5` (music), `Seed Audio 1.5` (scene audio/voice — verify commercial license before shipping). Music: FreePD (CC0) / Incompetech (CC-BY), or `ace-step/ACE-Step-1.5` (MIT/Apache). |
| 5. Local AI SFX & Avoid List | Prototype/free only: `declare-lab/TangoFlux` (NC), `hkchengrex/MMAudio` (CC-BY-NC video-to-Foley), ThinkSound (mixed Stability VAE), Stable Audio Open (Community; paid cloud clears commercial), AudioGen (CC-BY-NC). Standalone cloud 0%-VRAM option: `Mirelo` (video/text-to-SFX — verify commercial license before shipping). Swap to CC0 Foley (`references/world-craft-and-assets.md §3`), paid ElevenLabs SFX, or Stable Audio Cloud for paid builds. Avoid `FMOD` caps, `Strudel` AGPL bundles, `LYGIA` Prosperity, `BBC SFX` NC. |

**Audio safety**: normalize music, cutscenes/intros, ambience to `-14 LUFS`, SFX peaks `-6 dB`; dev builds start ~75% Master (+ Title & Playtest `\` slider; `references/playtest-and-e2e.md §1`). Tie footsteps to post-collision distance moved (walls stay silent). Run a small-speaker phone-mix check.
