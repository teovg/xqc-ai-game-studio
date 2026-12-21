# Engine-Agnostic Tools, AI Asset Pipelines, Free Assets & Optimization

## Contents
- [§1. Engine Detection & Selection](#1-engine-detection--selection)
- [§2. Broad Discovery & `RESOURCE_INDEX.md` Escape Hatch](#2-broad-discovery--resource_indexmd-escape-hatch)
- [§3. Lean On-Demand Reference Skill Repos](#3-lean-on-demand-reference-skill-repos)
- [§4. Day-1 Core & Smart Stream-Safe 3D Routing](#4-day-1-core--smart-stream-safe-3d-routing)
- [§5. Specialist Tools & Libraries (By Domain)](#5-specialist-tools--libraries-by-domain)
- [§6. Lookup-First Knowledge Bases & Just-in-Time Creator Recipes](#6-lookup-first-knowledge-bases--just-in-time-creator-recipes)
- [§7. Grounded World Craft, 6 Handoff Gates & 14 Symptom Fixes](#7-grounded-world-craft-6-handoff-gates--14-symptom-fixes)
- [§8. DMCA-Safe Free Asset Launchpad & Silent Runtime Optimization](#8-dmca-safe-free-asset-launchpad--silent-runtime-optimization)

## 1. Engine Detection & Selection
Stay engine-agnostic—match the engine to the project:
- **Existing project**: inspect the repo first to detect engine (UE5, Unity, Godot, Three.js/Web) and build tools.
- **New project**: recommend the best fit (visual wow, stream build speed, genre) in 2 plain sentences before scaffolding; suggest a PII-free root like `C:\Games\<slug>\` (fallback `C:\Users\Public\Games\<slug>\`).
- **Paid-release license note** (commercial plans only): Godot 4 is `$0` MIT; UE5 is `$0` up to `$1M` revenue; Unity Personal requires Pro ≥`$200K/yr`.
- **Local map (`<game>/AGENTS.md`)**: keep the 4-line Studio anchor, engine quirks, build/run commands, key paths, past fixes, and non-obvious "WHY" invariants (save keys, intentional streamer quirks) so compacted sessions stay accurate. Assign distinct ports to parallel web/server test worktrees.

## 2. Broad Discovery & `RESOURCE_INDEX.md` Escape Hatch
Search across sources and timeframes (classics + recent releases): `skills.sh`, `agentskills.io`, `smithery.ai`, `glama.ai`, `pulsemcp.com`, `trendshift.io`, GitHub (top stars + recent commits), and `zhuyansen/awesome-3d-skills`.
Study shipped AI games & field guides: `kevintngo/space-hoops`, `kevintngo/cinderwatch`, and `kevintngo.github.io/game-dev-guide/` (`/guides/the-last-lantern/`, `/topics/scenes-and-space/`, `/topics/light-and-surfaces/`, `/topics/motion-and-feel/`, `/topics/controls-and-combat/`, `/topics/game-systems/`, `/topics/performance/`, `/topics/pitfalls-and-fixes/`, `/concepts/`, `/glossary/`). Save strong finds to `~/.stream-game-studio/learned-playbook.md`.

- **`<game>/RESOURCE_INDEX.md`** (`@offsyntax` progressive disclosure): index local assets, ref repos, and docs once (filenames + TOCs) into a 1-page task map (`"water shader"`, `"wall-run physics"`, `"footsteps"` → paths). Add to `<game>/AGENTS.md`: *"Treat `RESOURCE_INDEX.md` as baseline, not cage. Read only the 1–3 relevant files before building; if local assets are weak/outdated or better OSS exists, pitch the upgrade first."*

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

- **Active Engine MCP + `@playwright/mcp` (`--headless`, Apache-2.0)**: UE5 (native UE 5.9+ Experimental MCP on `port 8000 /mcp`, `ChiR24/Unreal_mcp`, `db-lyon/ue-mcp`, `kevinpbuckley/VibeUE`); Unity (`CoplayDev/unity-mcp`, `IvanMurzak/Unity-MCP`); Godot (`IvanMurzak/Godot-MCP`, `tugcantopaloglu/godot-mcp`, `Coding-Solo/godot-mcp`); multi-engine ref `OpenDCAI/GameFactory-3A`.
- **Visual Direction**: prioritize **Nano Banana 3** when connected (suggest once calmly in 1 plain line, zero affiliation, off-stream `⚠️ STREAM WARNING` for any key/login) for **all** Studio visuals—Canvas boards, Game Bible embeds, Target Gameplay Screenshots, multi-angle greybox repaints, Target HUD Mockups over real frames, 4-view turnarounds, and VFX keyframes—falling back seamlessly to Codex/Astra built-in image gen when unconfigured. Pair with **Muse Video 2** (faster) / **Kling 4.5** / **Seedance 2.6** for motion and VFX clips. Hand off 3D, anatomy, shaders, audio, and E2E to §5 (never hand-code weak DIY approximations when a vetted specialist exists).
- **Anti-Stock-Blender Routing**: even if asked to *"use Blender"*, route automatically—these beat stock GUI Blender on speed, stability, and stream safety:

| Asset Type | Default Pipeline |
|---|---|
| Hard-surface props, weapons, furniture, blockouts | `wrong-nebula/sculta` (~1.7 MB Rust, 0% VRAM, ~15 ms watertight GLB), `instruktlabs/kiln` (MIT headless TS CLI/MCP w/ visual review), or `anomalyco/baku` (Blender 5.3 daemon, CPU edits, `gpu_slots = 1`, snapshots, `render.contact_sheet`). **Baku runs sandboxed JS/Psychoscript, not Python** (`v0.6.1+`, `windows-x64.zip`/`install.ps1`, short `BAKU_RUNTIME_DIR` like `C:\baku`). |
| Organic chars, creatures, stylized silhouettes | Real photos + 4-view Astra turnarounds → multiview-to-3D → cleanup/retopo/rig/shade/contact sheets in `Baku` (JS) or `Angelo`. *Beneath the Surface* modular rule: raw auto-3D (Tripo) is silhouette study only—rebuild moving heroes (aircraft, vehicles, weapons, doors, mechanisms) in modular scripted parts w/ real pivots. Offer `charpipe` swaps for multi-outfit RPGs (`<0.5°`). |
| Realistic / stylized 3D humans & 1st-person hands | `Humanoit` (`https://github.com/azakhary/humanoit`) headless MCP for **(1) 1st-person viewmodel hands** (dress sleeves/gloves over rigged hands—never let raw AI 3D sculpt hands), **(2) Character Atelier** batch body/face/outfit variants, and **(3) quick quest lip-sync**; plus `Google GNM` heads or MetaHuman / Mesh-to-MetaHuman (UE5). |
| Accelerated Blender 5.3.1 & Python fallback | `Angelo` (`https://angelo.studio/`, `github.com/call-me-sensei-app/angelo`, GPL-3.0, side-by-side): 1.55× EEVEE, 1.18–1.28× Cycles, 83 tools, 2.4× faster agent workflows vs. Blender MCP. Use stock `blender --background` + `EL4CTEO/rust-blender-mcp` (Apache-2.0, 20–30× faster than Python MCPs, atomic 200-call `batch` w/ rollback, `look` clay/wire/UV/diff, `measure`) only for required Python `bpy` addons or open `.blend` files. |

## 5. Specialist Tools & Libraries (By Domain)

### 2D, Pixel, Voxel, Blockout & PBR
| Domain | Tools & Repos |
|---|---|
| 2D / Pixel / Voxel | `xikhar/pixelcore` (3k★ MIT skill + WebGL2 lit pixel engine w/ palette snap), `Aseprite MCP`, `Blockbench MCP` (low-poly/voxel/PSX + tex/rig), `LDtk` / `Tiled` |
| Blockout, PBR, VFX & Feel | `TrenchBroom` / `ProBuilder` / `Cyclops` / UE Modeling Mode; `RodZill4/material-maker` (MIT PBR), Materialize, ComfyUI/StableGen; `Effekseer`. Baseline feel (coyote, buffer, hitstop, SFX jitter) + Borderless Windowed, Master/Music/SFX sliders, gamepad. |

### Engine Core Pillars, Feel, Cameras, VFX & Water
| Pillar / Engine | Tools, Repos & Licenses |
|---|---|
| 4 AAA Core Pillars (custom/Web/WASM) | `jrouwe/JoltPhysics` (MIT rigid-body, vehicles, ragdolls, WASM); `guillaumeblanc/ozz-animation` (MIT SIMD skeletal/WASM); `recastnavigation/recastnavigation` (Zlib navmesh, `DetourTileCache`, `DetourCrowd`); `zeux/meshoptimizer` (MIT `gltfpack`, `clusterlod.h`) |
| Godot 4 (MIT) | `ramokz/phantom-camera`, `Kelpekk/Juicee`, `haowg/GODOT-VFX-LIBRARY`, `TokisanGames/Terrain3D`, `HungryProton/scatter` (*ProtonScatter*), `func-godot`, `limbonaut/limboai`, `nathanhoad/godot_dialogue_manager` |
| Unity | `KyryloKuzyk/PrimeTween` (MIT), `Cinemachine`, `Cysharp/UniTask` (MIT), `keijiro` VFX/Kino (Unlicense/MIT) |
| UE5 (EULA) | Game Animation Sample (`GASP`, 500+ Motion Matching anims, UE 5.7–5.9: Mover Plugin, Chooser Pose Search, Physics Control Component, Multi-Character Motion Matching, Powered Ragdoll `SandboxCharacter_Mover_Ragdoll`) — `dev.epicgames.com/documentation/unreal-engine/game-animation-sample-project-in-unreal-engine`; Lyra Starter Game; UE5 PCG / Electric Dreams |
| Three.js / WebGPU / Water | `mustache-dev/Three-VFX` (MIT), `pmndrs/postprocessing`, `n8python/n8ao` (CC0 AO), `pmndrs/ecctrl` (MIT), `gkjohnson/three-mesh-bvh` (MIT), `apekshik/anywater` (synced UE5.8/Blender 5.2/Three.js ocean + CC0 `orca.glb`), Tidewater (MIT WebGPU/WGSL FFT + sky + GTAO), Clearwater (MIT WebGL2 FFT), Speedball GI (MIT WebGPU DDGI) |

### AI 3D, Part Decomposition, Auto-Rigging & Compression
Check `laxshmate/genmodelfit` vs. VRAM first (2nd-PC offload: `references/first-run-setup.md §3`).

| Stage | Tools & License Notes |
|---|---|
| 3D Gen & Parts | `microsoft/TRELLIS.2` (MIT 4B O-Voxel PBR — Linux/WSL2, 24 GB VRAM; avoid optional NVIDIA NC rasterizers for paid builds); `wgsxm/PartCrafter` (MIT modular parts from 1 image); `Tencent-Hunyuan/Hunyuan3D-2.1+` (1M MAU/geo terms); TripoSG / Tripo API. Registry: Open Source 3D Assets (991+ CC0 GLB JSON registry w/ `AGENTS.md`). |
| Auto-Rigging | `VAST-AI-Research/UniRig` (MIT), `SkinTokens` (MIT), `Mesh2Motion` (MIT/CC0), `OpenDCAI/GameFactory-3A` (`Motion`), `AccuRIG` (finger weights) |
| Compression | `gltf-transform` / `meshoptimizer` (`gltfpack`) for builds; keep `.studio/previews/*.glb` uncompressed for Three.js. |

### Hands, Faces, Video VFX & Zero-Suit Mocap
- **Hands (`kevintngo/handcraft`, MIT)**: 64 60fps anims (128 sided grips, lifts, catches, tosses, two-hand pulls, finger-pad contact & wrist yield) for UE 5.9, Blender 5.2, glTF (`hands.glb`).
- **Faces (`google/GNM` — `GNM Head` + `GNM Prediction`, Apache-2.0)**: offer for talking/close-up chars. Webcam clip → fitted head + 68 OpenXR blendshapes (eyes, teeth, tongue, wink refinement, temporal stability; stylized OK). Local GPU or 2nd PC.
- **VFX Video-to-Shader (`@kevin_t_ngo`)**: keyframes (Nano Banana 3 / native) → Kling 4.5 or Muse Video 2 clips (~2 min for 5) → real-time GLSL/Niagara/VFX Graph/Three.js shader in GPT-6.3 Astra (or `3AGameFactory-VFX`).
- **Video as 3D Mocap** (offer both paths):
  1. **First-Frame + Last-Frame Blender/Engine → Video → 3D Pose Extraction**: for paired interactions, takedowns, chests, doors, or 1st-person actions, render exact start & end frames with real game rigs/camera → generate the bridging clip in **Muse Video 2** (faster iteration) or **Kling 4.5** (stronger physical fidelity) → extract 3D hand/skeleton pose & contacts back onto the rigs.
  2. **Dual-Angle (`patch.gg/blendi/motion-lab`, `@BlendiByl`)**: for stunts / non-humanoids (dragons, spiders, wall-flips, wings/fingers), render 2 orthogonal angles side-by-side → animate in **Kling 4.5**, **Muse Video 2**, or **Seedance 2.6** (silhouette overlap 64% → 90%) → iterative 3D joint/silhouette fit (bone-length, joint-limit, foot-contact) → Blender/Three.js.
- **Legal 3D Motion Refs > 2D Video & Cheap Reuse**: prefer rotatable 3D skeletal clips from legal libraries (`Handcraft` MIT, UE5 `GASP`, `Mixamo`, Quaternius, CMU Mocap, Rokoko Free) and blend verified base walk/run cycles calibrated to stride speed (`m/s`) instead of reinventing locomotion. **NEVER extract or rip animations/assets from commercial Steam/storefront games** (IP/DMCA hazard). Reuse smartly via procedural IK weapon/arm sway and inverting/mirroring existing clips (e.g., sprint enter/exit).
- **Zero-Suit One-Take Mocap**: state upfront **no suit/stickers needed**—fitted contrasting clothes, clean camera, 2 s A-pose, in-place moves (also accept `.fbx`/`.bvh`). Give per-move filming guide (prop, distance, angles, reps).
  - **Intake & staged previews**: 1 narrated video (auto-transcribe labels, drop *"redo/forget that"*, trim desk walk, slice) → `Video + Skeleton Overlay` → `3D Stickman` → `Fast Unclothed Clay Base Mannequin` → dressed-rig bake (Mirror L↔R, In-Place, Loop Seam smooth, Firm Feet, `Natural | Snappy | Anime`).
  - **OSS starters** (pick best current): `MediaPipe` (Apache-2.0), `AccuRIG`, Rokoko Free Library, `zju3dv/GVHMR` / `PromptHMR` (prototype/free; SMPL NC), `Tencent-Hunyuan/HY-Motion-1.0`, local Whisper + `ffmpeg`, optional Cascadeur (Free=NC; Pro=paid) → retarget in `Baku`. Audit via `ffmpeg` contact sheets + loudness/spectral checks.
- **UE5 Biped Retargeting** (`dev.epicgames.com/documentation/unreal-engine/retargeting-bipeds-with-ik-rig-in-unreal-engine`): (1) set Retarget Root + bone Chains, (2) match T-/A-pose before export, (3) bind IK Goals on feet/hands.

### Automated E2E Playtesting, Visual Debug & QA
- **Native first**: `@playwright/mcp` (`--headless`, Web), `GdUnit4` (MIT, Godot 4), Unity Test Framework Play Mode, UE5 Functional Testing / Gauntlet.
- **Add-on QA**: `miandbits/playtest-lab` (MIT bot Fun Reports + AI Personas, Web/Unity/Godot), `saturadev/satura-space` (Apache-2.0 Unity 6 Spotlight Tuner + Before/After), `theisegoria/game-development-studio` (MIT GLB checks + semantic Render Diff Heatmaps), `prometheion/draum` (Apache-2.0 3D Click-to-Pin + deterministic replay), `koronto11/ludo-npc-ai` (MIT dialogue graph), on-demand `glitchless-gg/glitchless` (MIT death/rage-quit heatmaps + MCP) or `ramenvr/autopilot`. Isolate `AltTester` (GPL-3.0) via `defineConstraints: ["DEVELOPMENT_BUILD"]`.

### Audio Pipeline (AI-Side Capabilities)
> Source these automatically behind the scenes; surface finished picks in the Studio Sounds Lab for preview, A/B, and feedback (`references/studio-and-playtest.md §3`).

| Stage | Tools, Repos & License Rules |
|---|---|
| 1. Real DMCA-Safe SFX Packs First | Pick, trim, layer, pitch-shift from Sonniss GDC, 99Sounds, Freesound CC0, Shapeforms, Kenney Audio, OpenGameArt CC0, Versilian Studios CC0 Orchestra, ChipTone/`ZzFX`, Mixkit SFX (§8). **No `beep.py` / Python-synth slop:** NEVER synthesize realistic footsteps, weapons, doors, or ambiences with Python/numpy sine-noise scripts (instant AI tell); keep `ZzFX`/`ChipTone` strictly for retro/chiptune games. For surreal/sci-fi AI SFX, prompt: **material/source + transient/attack + body/layer + space/dry-vs-reverb + *"clean isolated sound effect, no music or voice"***. |
| 2. Act Dialogue → Voice Changer (STS) | Offer when TTS feels flat or streamer wants to act (keeps timing, laughs, pauses, energy). MIT local (main/2nd PC): `resemble-ai/chatterbox` (`ChatterboxVC`, S3Gen flow-matching; yells/laughs) & `IAHispano/Applio` (RVC v2 trained). Zero-shot + singing: `Plachtaa/seed-vc` (GPL-3.0, 1–30 s ref, v2 `hubert-bsqvae-small` accent fix). Cloud: ElevenLabs Voice Changer v2 (0% VRAM, 17k+ voices). |
| 3. Local TTS (Commercial-Safe) | `QwenLM/Qwen3-TTS` (Apache-2.0, 1.7B/0.6B, 3 s clone, NL voice/emotion, 97 ms stream); `canopyai/Orpheus-TTS` (Apache-2.0, 3B Llama w/ emotion tags); `Zyphra/Zonos` (Apache-2.0, 44 kHz, 2× RT 4090, 6 GB+ VRAM); `FunAudioLLM/CosyVoice` 3.0 (Apache-2.0, multilingual + 25 Hz VC); `resemble-ai/chatterbox` (`Chatterbox-Turbo` 350M / `Nano` 110M, MIT, `[laugh]`, Nano 3× RT CPU); `myshell-ai/OpenVoice` (MIT v2); `hexgrad/kokoro` (82M CPU); `jamiepine/voicebox` (MIT all-in-one bundling Qwen3-TTS/Chatterbox Turbo/Kokoro/LuxTTS + `voicebox_speak` MCP). |
| 4. Stream/Prototype TTS & Music | Verify paid licenses: `fishaudio/fish-speech` (`Fish Audio S2 Pro / Drama 3`, `[whisper]`/`[angry]`/`[laughing]`, **Research/Community License restricts commercial redistribution**); `SWivid/F5-TTS` (MIT code, **CC-BY-NC** weights); `index-tts/index-tts` (check license). Cloud (0% VRAM): ElevenLabs MCP, `Eleven Music 2.5` (music), `Seed Audio 1.5` (scene audio/voice — verify commercial license before shipping). Music: FreePD (CC0) / Incompetech (CC-BY), or `ace-step/ACE-Step-1.5` (MIT/Apache). |
| 5. Local AI SFX & Avoid List | Prototype/free only: `declare-lab/TangoFlux` (NC), `hkchengrex/MMAudio` (CC-BY-NC video-to-Foley), ThinkSound (mixed Stability VAE), Stable Audio Open (Community; paid cloud clears commercial), AudioGen (CC-BY-NC). Standalone cloud 0%-VRAM option: `Mirelo` (video/text-to-SFX — verify commercial license before shipping). Swap to CC0 Foley (§8), paid ElevenLabs SFX, or Stable Audio Cloud for paid builds. Avoid `FMOD` caps, `Strudel` AGPL bundles, `LYGIA` Prosperity, `BBC SFX` NC. |

**Audio safety**: normalize music, cutscenes/intros, ambience to `-14 LUFS`, SFX peaks `-6 dB`; dev builds start ~75% Master (+ Title & Playtest `\` slider; `references/studio-and-playtest.md §5`). Tie footsteps to post-collision distance moved (walls stay silent). Run a small-speaker phone-mix check.

## 6. Lookup-First Knowledge Bases & Just-in-Time Creator Recipes
Query these zero-key references before guessing render stacks, shader math, or feel constants:

### 6.1 TexelAtlas (`https://texelatlas.wrong.systems` / `/for-agents/`) — 451 Techniques, 8 Engines
- **Access**: `npx -y texelatlas-mcp` (14 offline-cached stdio tools: `texel_scene_recipe`, `texel_search`, `texel_choose`, `texel_diagnose`, `texel_compare`, `texel_budget_plan`, `texel_pipeline_scaffold`) or `<10 KB` guides: `/guides/threejs.md`, `webgpu.md`, `babylonjs.md`, `godot.md`, `unity.md`, `unreal.md`, `blender.md`, `scene-audit.md`.
- **6-Stage Pipeline**:
  1. Env/IBL (`PMREM`/`split-sum-ibl`/sky/LTC lights) → 2. Shadows (`CSM` `>20m`, `PCSS` + `contact-shadows`) → 3. AO/GI (`n8ao`/`GTAO` + `multi-bounce-ao`)
  4. BRDF/Micro (`clearcoat`/`anisotropy`/`sheen`/`iridescence`/`sss`/toon + `POM`/`Toksvig` + `hex-tiling`/`triplanar`) → 5. Reflections/Cutouts/Volumes (`SSR`/oblique `planar-reflections` + `Schlick Fresnel`, `hashed-alpha-testing`, height/froxel fog) → 6. Post/Display (linear HDR `HalfFloat`, `AgX`/`Khronos PBR Neutral`, bloom `≥0.9`, `SMAA`; single tonemap; hide glass/particles in `GTAOPass`).
- **7 Prototype-to-AAA Traps**: (1) oversized single shadow frustum, (2) uniform `0.4–0.6` plastic roughness, (3) missing/monochrome AO, (4) repeating UV tiles, (5) hard `alphaTest` foliage shimmer, (6) flat ambient fill w/o IBL/`AgX`, (7) `sin(x)*cos(y)` water w/o Fresnel/oblique clip.
- **16 Defect Archetypes** (8-point audit, `/api/v1/symptoms.json`): `shadow-acne`, `peter-panning`, `light-leaking`, `temporal-ghosting`, `disocclusion-halos`, `specular-shimmer`, `fireflies-noise`, `color-banding`, `subpixel-aliasing`, `energy-loss`, `ringing-halos`, `uv-seams`, `lod-popping`, `z-fighting`, `alpha-overdraw`, `blur-smearing`.

### 6.2 Blueprint Bin (`https://blueprintbin.com/browse` / `/llms.txt`) — 202 Engineering Guides
- **Access**: `codex mcp add blueprintbin --url https://blueprintbin.com/api/mcp` (no sign-in to read) or `/index.json` + `/guides/<id>.json`.
- **Scope**: 140 techniques, 21 goals, 13 packs (`big-scenes-fast`, `driving-sandbox`, `engine-skeleton`, `generated-town`, `npc-brains`, `open-world`, `realtime-lighting`, `rivers-coasts`, `roguelike-core`, `rollback-versus`, `rpg-systems`, `server-authoritative-multiplayer`, `third-person-character`). Use `Research` / `Implement` / `Improve` prompts to learn contracts/tradeoffs, then write engine-native code.

### 6.3 GameDev Cheatsheet (`https://gamedev-cheatsheet.com/`) — 39 Numeric Defaults
| Area | Baseline Constants |
|---|---|
| Motion & Feel | Fixed `60 Hz` step + interp; `0.12 s` coyote (consumed on jump); `0.1 s` jump buffer; `50–100 ms` hit stop (keep input/UI/particles alive); `trauma² × smooth Perlin` shake decaying `1/s`; `0.5–1 s` i-frames w/ `10 Hz` blink; `0.15 s` accel / `0.1 s` stop / `2×` reverse brake / `0.5×` air; `25%` cam deadzone; `1.3×` stretch / `0.7×` squash over `0.15 s` (foot pivot); `1 - exp(-k*dt)` (`dt ≤ 0.05 s`). |
| Physics, AI & Stream | Swept/CCD projectiles; spatial grid (`2×` largest obj); time-slice AI across 4–8 buckets; `32×32` chunks loading `≤2` / unloading `>3`. |
| Render & Textures | `near ≥ 0.1`, decal offset `(-1, -4)`; `10%` LOD hysteresis; nearest/no-mips pixel art vs. linear/trilinear/4–8× aniso 3D floors; sRGB albedo vs. linear normal/roughness/metallic (check green flip); GPU instancing, tight sprite trim, half-res smoke. |

### 6.4 Just-in-Time Creator Recipes (Share 2–3 Plain Lines Before Bulk Gen)
1. **VFX (`@kevin_t_ngo`)**: (1) keyframes in Nano Banana 3 / Astra, (2) fast clips in Muse Video 2 or Kling 4.5 (~2 min) for timing, (3) rebuild favorite as a real-time 60 FPS shader in Astra.
2. **Anims, Creatures & Faces (`@BlendiByl` · `Google GNM` · `Handcraft` · Zero-Suit)**: contrasting clothes webcam clip (no suit) across 4 synced views; 5 s face clip → local `Google GNM` (68 expressions); first/last-frame renders or 2 side-by-side angles → `Muse Video 2` (fast) or `Kling 4.5` → fit 3D pose to rig (use legal 3D libs like `Mixamo`/`Handcraft` for base moves).
3. **3D Characters & Heroes (`kevintngo` · `Thariq` · `Humanoit` · *Beneath the Surface* [no `fal`])**: real refs + 4–5 Canvas takes w/ Risk notes (`Nano Banana 3` first; built-in fallback) → lock 1 flat-lit front/side/back sheet → use `Humanoit` for 1st-person hands, Character Atelier variants & quest lip-sync; build moving parts separately w/ real hinges.
4. **Environments & Scenes (*The Last Lantern* · `Afterlight` · `TexelAtlas`)**: 20 s flat color sketch or full-level blockout → pick Target Screenshots repainted over real camera shots (`Nano Banana 3` first) → reverse-engineer lighting/mood & fan out multi-angle zones via a Shared Modular Asset Bank (`SM.<Name>`).
5. **Sounds & Voice**: auto-pick real DMCA-safe SFX first into Sounds Lab (no `beep.py` synth slop; Space to preview, comment to tweak); offer local voice swap (`ChatterboxVC` / `Seed-VC` / `Qwen3-TTS`) or cloud audio (`ElevenLabs` / `Eleven Music 2.5` / `Mirelo` / `Seed Audio 1.5`, check paid licenses).
6. **Honest Tool Pairing**: when suggesting a 2nd tool (`Nano Banana 3` for all Studio images, `Muse Video 2` / `Kling 4.5`, Gemini 4 Neon feedback, Fable / Opus / Astra planning vs. logic vs. 3D), give 1 plain line on why it helps right now—no sales pitch.

## 7. Grounded World Craft, 6 Handoff Gates & 14 Symptom Fixes
Ground open-ended details in real references—avoid random filler:
1. **Real Refs First & Local Cache**: pair 6–10 real screenshots/photos w/ AI synthesis (`kevintngo`). Cache web refs locally in `.studio/previews/refs/` (prevents Codex `Unloaded image` warnings & broken hotlinks); burn labels onto grid panels. Extract 4–6 frames from public YouTube URLs internally (`&t=` respected, no manual `yt-dlp`/cookies, no copyrighted audio), log CC in `THIRD_PARTY_LICENSES.md`, and strip real logos/sponsors.
2. **Restyle Free Bases**: check §8 first, then adapt every domain (decimate/re-tex/cel-shade in `Baku`, grade PBR/HDRIs, retarget + hitstop, layer/pitch/filter SFX, re-skin UI/shaders)—no raw asset flips.
3. **Target-Screenshot Reverse-Engineering & Full-Level Multi-Angle Repaint**: lock a camera-matched Target Gameplay Screenshot over real Day & Night greybox frames (prefer **Nano Banana 3**; built-in fallback), test hero/boss silhouettes inside it, and iterate incremental visual-diff passes (`Target vs Engine`, ideal for `Persistent ∞`) to match light, materials, and reflections—keeping 1 locked style in Game Bible (or a 2-finalist toggle in Playtest `\`). To prevent one-angle illusions, block out the full level in 3D, capture multi-angle greybox views, repaint them consistently, and assign **parallel subagents per zone/angle** sharing a **Shared Modular Asset Bank** (labeled `SM.<Name>` catalog with zone/category tags + contact sheet checked *before* modeling so agents reuse props/architecture).
4. **`.studio/art-standard.md`, Tool-Failure Retry Cap & Convergent Look-Dev**: log preferences/rejections in `.studio/art-standard.md`. Scoped QA: *Prop* (`Photo | 3D` turntable, `1.7m` scale, PBR); *Rigged* (+ 8-pose skinning, hand/socket grip, real-engine motion/dash clip); *Hero Scene* (+ Day/Night, wall tiling). Separate **wrong-tool / broken-asset retries (cap at 2**, e.g., AI hand anatomy → switch to `Humanoit`/specialist or 3-Column Visual Technique Picker) from **Target-Screenshot Look-Dev**, where `Persistent ∞` runs bounded multi-pass visual-diff loops with periodic `Target vs Engine` checkpoints in Studio/Kanban. Propagate fixes to siblings, import via 1 integrator, show 1 contact sheet.
5. **Silent Vocab Bridge & Feel**: translate casual vibes (`subsurface scattering`, `hitstop`, `i-frames`, `exposure clamp`, `center of mass`) for subagents; expose 5 s Studio sliders for taste calls; run a "5–10× better" pass on hero systems. Anchor each system to 1 ref game, grab frame data (windup/active/recovery/hitstop), mark boss `Tell:` panels.
6. **Shipped AI Game Pipelines** (`kevintngo/space-hoops`, `kevintngo/cinderwatch`, `kevintngo.github.io/game-dev-guide/topics/*`):
   - Auto-fill sub-parts tagged `AI Pick` in Studio (`references/studio-and-playtest.md §2`).
   - **3-Anchor Lock (`xikhar`)**: lock (1) in-play keyframe, (2) to-scale cast lineup, (3) building/prop sheet—pass to every downstream art/edit call. On stalls/drift, strengthen refs before retrying.
   - **Blockout → Painted Map → 5 Layers**: paint over flat code/Canvas blockout → segment/trace roads & pads back (SAM 3 / mask) 1:1 → `Painted Map → Soft Cast Shadows → Dynamic Firelight/Rim → Depth-Sorted Cast → Film Pass [glow/grain/vignette]`.
   - **Sheets, `1.08×` Crop & Sockets**: 4-view ortho (`FRONT / SIDE / BACK / 3/4` + scale bar + hex) for 3D; transparent 8-frame strips (`contact / down / passing / up`) trimmed to shared `1.08×` box (`px/m`, foot/center pivot) into atlases for 2D. Draw interactive props unlit & empty w/ socket marks.
   - **Lab `b*` Tint Fix**: correct AI yellow/blue casts in per-level shader white-balance instead of regenerating.
   - **Blank-Face A-Pose 45° & `≤30k` Budget**: organic chars in wide A-pose (arms 45° clear), smooth blank face w/ nose bump (runtime projected expressions/visors), flat shadowless light; share 1 core rig w/ modular armor or `PartCrafter`. Cap AI organic meshes ≤`30k` tris; script hard-surface (`1 unit = 1m`) co-exporting collision JSON.
   - **Feel & Pitfall Guardrails** (§6.3 constants): `fixed timestep`, `acceleration & friction`, `coyote time`, `input buffering`, `hitboxes vs. hurtboxes`, `i-frames`, `hit-stop`, squared `screen shake`, `squash & stretch`, `camera dead-zone & smoothing`. Prevent gimbal lock (`quaternions`), `shadow acne`, `z-fighting`, bad `transparency sorting`, `tunnelling` (CCD), `overdraw`, `16.6 ms` hitches (`time-slicing`), AI tiling (CC0 PBR / stochastic / triplanar), bare invisible walls (diegetic fog/trees/fences + ambience), hidden interactables (rim/outline + cursor tooltip).
   - **Audio Anti-Fatigue & Fast-Boot**: log intent + negative guards per audio prompt; duck SFX >6× in 2 s up to `-4 dB`. Wire `skipTitle`, `skipCinematics`, `seed`, `level`/`biome`, `fastForward`.
   - **5-View Capture** (same lens, aspect, seed): (1) gameplay cam, (2) tight contact (hands/feet/wheel/hinge), (3) 180° reverse, (4) worst corner/wall grazing, (5) gameplay-speed pass w/ 1 deliberate mistake.
   - **Production Habits** (*Beneath the Surface* [no `fal`], `Afterlight`, `Void Explorer`, `@0xMovez`, `@kevin_t_ngo`, `gamedev-craft` 60 checks):
     - Prompt PBR albedo: *"one continuous surface, no joints/grout, flat uniform diffuse light, no shine or shadows"*.
     - Add logical wear (rain under windows, rust below fittings, dark waterlines) & real river/bridge/plot town layouts.
     - Run `Wireframe → Clay → Final` gates + read-only Critics (4 sub-frames on spinning blades, audio-offset drift, phone readability).
     - Hide tough close-ups (visor/wet glass/silhouette), cut fake shots, auto-snap pixel strips to grid/palette (Python).
     - Sync moving riders & platforms, keep telegraph choice windows, pre-warm first special, distinguish reward tiers by silhouette+sound+light, track retry travel time.
7. **Build Paths**: **Option A (Fast Playable, default)** — placeholders + minimal HUD + blunt fun audit + E2E → 1 AAA hero level → parallel assets. **Option B (Visuals Alongside)** — lock style first, build hero art + gameplay together.

### 6 Art → Engine Handoff Gates
| Handoff | Check Before Advancing |
|---|---|
| 1. Sketch → Image | Match silhouette, perspective, scale bar, unlit neutral framing from locked anchor. |
| 2. Image → Mesh | Slice 1 clean isolated view or true multi-view slots (avoid 4-panel sheets in single-view gen); crisp outlines, wall thickness, no inverted backfaces. |
| 3. Mesh → Engine | `1 unit = 1m`, fix broken hinges/pivots/origins before siblings, match collision JSON/bounds. |
| 4. Character → Prop | Inspect approach, grip, release frames at hand/socket (no wrist twist or clipping). |
| 5. Event → Sound | Fire visual, collision, SFX click from one latch event (no sound on blocked/rejected swings). |
| 6. Build → Recording | Decode and inspect exported clip for clean pacing and synced audio. |

### 14 Symptom → Cheap Local Fix (Try Before Regenerating)
| Symptom | First Check | Cheap Local Fix |
|---|---|---|
| 1. Miniature look | FOV, focal length, DoF, prop/door ratio | Lower cam to eye height, scale vs. `1.7m` hero, cut tilt-shift/DoF. |
| 2. Wrong facade | Anchor, ground-floor ratio, window rhythm | Swap modular facade panels/decals or repaint elevation. |
| 3. Empty place | Eye-level silhouettes & ground clutter | Scatter instanced props (curbs, signs, debris, light pools). |
| 4. Copied street | Repeat intervals & identical offsets | Vary Y-rot, scale jitter, roof/trim swaps, grime, triplanar/stochastic. |
| 5. Weightless motion | Accel/decel, air control, landing | Ease-in/out ramps, squash/cam dip, dust puff, low-end thud. |
| 6. Sliding hero | Root-motion vs. capsule speed | Sync stride to velocity; IK foot-lock / ground pin. |
| 7. Lost face/outfit | Dropped ref lock / img2img drift | Re-pin lineup + blank-face projection; mask edits. |
| 8. Missed exit | Sightline contrast, light, affordance | Warm/cool contrast, floor lines, landmark, subtle motion. |
| 9. Plastic wet stone | Uniform roughness, flat normals | Puddle mask (glossy vs. damp matte); sharpen normals. |
| 10. Floating boat | Water height, buoy pivot, waterline | Lower pivot to waterline; bobbing/wake + dark wet hull stripe. |
| 11. Flat trees/cliffs | Uniform normals, flat albedo, no AO | Spherical canopy normals, crevice vertex AO, rim light. |
| 12. Good shot, stutter | `p95` spikes, shader compile, GC | Pre-warm shaders/PSOs, pool objs, time-slice AI, cap sizes. |
| 13. Dead sound | Missing room tone, flat triggers, clip | Ambient bed, `±5%` pitch/vol jitter, duck hits, `-14 LUFS`/`-6 dB`. |
| 14. Works-here-fails-there | Hardcoded paths, cache, port clash | Cold-boot clean dir via `PLAY_GAME`, relative paths, seeded state. |

## 8. DMCA-Safe Free Asset Launchpad & Silent Runtime Optimization
Use as a starting launchpad—search beyond for genre/newer CC0 packs, and restyle bases. Prefer zero-login / public-API CC0. Before login-gated sites (Mixamo, Fab, Sketchfab, Freesound WAVs), print **`⚠️ STREAM WARNING — MOVE TO YOUR OFF-STREAM MONITOR FIRST`**. Log credits in `THIRD_PARTY_LICENSES.md`. **Do not use `Mixkit` music (prohibited in games) or `Pixabay` music (Twitch Content ID / VOD mute trap).**

| Category | Free / Commercial-Safe Starting Sites |
|---|---|
| 3D Photoreal & Props | `3dassets.one` (meta: ambientCG/PolyHaven/CGBookcase/ShareTextures); `polyhaven.com/models` (CC0 API); `3d.si.edu` (Smithsonian CC0); `fab.com` / Quixel Megascans (free all engines, Fab Standard; off-stream Epic login); Sketchfab (CC0/CC-BY). |
| 3D Stylized / PSX | `quaternius.com` (CC0 rigged chars, creatures, vehicles); `kenney.nl/assets` (CC0 + Prototype Textures); `kaylousberg.itch.io` (KayKit CC0); `elbolilloduro.itch.io` (CC0 PSX/horror); `market.pmnd.rs` (CC0 GLBs); `poly.pizza` (check CC0/CC-BY). |
| PBR & HDRIs | `ambientcg.com` (2,000+ CC0 PBR/HDRI JSON API); `polyhaven.com/textures` & `/hdris` (CC0 8K–16K); `texturecan.com`, `cgbookcase.com` (CC0); `matlib.gpuopen.com` (AMD MaterialX); 3DTextures.me / ShareTextures; `lospec.com/palette-list`. |
| Anims & Mocap | `mixamo.com` (free commercial; off-stream Adobe login, no API); Quaternius Universal Animation Library & KayKit Character Animations (CC0); CMU Mocap (`mocap.cs.cmu.edu`, 2,600+ clips); Rokoko Free Library; UE5 `GASP` (EULA). |
| SFX, Foley & Music (0% DMCA) | `gdc.sonniss.com` (GDC 2026) & `sonniss.com/gameaudiogdc` (GDC 2024 WAVs); `99sounds.org` (royalty-free); `freepd.com` (CC0 music, 0% Content ID); Shapeforms Free SFX; `incompetech.com` (CC-BY 4.0 credit); `freesound.org` (CC0; OAuth2 WAVs); `kenney.nl` Audio (CC0); `opengameart.org` & `itch.io` (CC0); Mixkit SFX only; `KilledByAPixel/ZzFX` / `Tone.js` (MIT) / jsfxr. |
| UI, Icons & Fonts | `gameuidatabase.com` & `interfaceingame.com`; `game-icons.net` (4,000+ CC-BY); Kenney UI & Input Prompts, Xelu's Input Prompts (`thoseawesomeguys.com/prompts/`, CC0); PromptFont (`shinmera.com/promptfont`, SIL OFL glyphs); Lucide / Phosphor (MIT); Google Fonts / Font Squirrel (OFL). |
| Shaders, VFX & Packs | JangaFX Free VDBs (`jangafx.com`, CC0 fire/smoke/explosions); Kenney Particle Pack (CC0); `godotshaders.com` (MIT/CC0); ShaderToy (check license); Godot Asset Library; Unity Asset Store (Free); Epic/Fab Content Examples & Niagara VFX. |

### Silent Runtime Optimization (60+ FPS, Zero Stutter)
Profile CPU/GPU ms, draw calls, VRAM, and 1% lows internally; check the active engine's current docs before tuning. Apply frustum/occlusion/distance/backface culling; LODs/HLODs/GPU instancing/MultiMesh + AI mesh decimation; World Partitioning, async streaming, mipmaps, KTX2/Draco, chunked procgen; object pooling (no GC hitches); shader pre-warming / PSO caching; dynamic res / upscaling (TSR/DLSS/FSR) or foveated rendering. Keep profiling silent unless asked for telemetry.
