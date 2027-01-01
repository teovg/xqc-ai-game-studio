# Lookup-First World Craft, 6 Handoff Gates, Free Assets & Optimization

Pointers: engine selection, MCPs & AI asset/audio/mocap pipelines → `references/tools-and-pipelines.md`; Studio views & `.studio/*.json` contracts → `references/studio-views.md` / `references/studio-architecture.md`.

## Contents
- [§1. Lookup-First Knowledge Bases & Just-in-Time Creator Recipes](#1-lookup-first-knowledge-bases--just-in-time-creator-recipes)
- [§2. Grounded World Craft, 6 Handoff Gates & 14 Symptom Fixes](#2-grounded-world-craft-6-handoff-gates--14-symptom-fixes)
- [§3. DMCA-Safe Free Asset Launchpad & Silent Runtime Optimization](#3-dmca-safe-free-asset-launchpad--silent-runtime-optimization)

## 1. Lookup-First Knowledge Bases & Just-in-Time Creator Recipes
Query these zero-key references before guessing render stacks, shader math, or feel constants:

### 1.1 TexelAtlas (`https://texelatlas.wrong.systems` / `/for-agents/`) — 451 Techniques, 8 Engines
- **Access**: `npx -y texelatlas-mcp` (14 offline-cached stdio tools: `texel_scene_recipe`, `texel_search`, `texel_choose`, `texel_diagnose`, `texel_compare`, `texel_budget_plan`, `texel_pipeline_scaffold`) or `<10 KB` guides: `/guides/threejs.md`, `webgpu.md`, `babylonjs.md`, `godot.md`, `unity.md`, `unreal.md`, `blender.md`, `scene-audit.md`.
- **6-Stage Pipeline**:
  1. Env/IBL (`PMREM`/`split-sum-ibl`/sky/LTC lights) → 2. Shadows (`CSM` `>20m`, `PCSS` + `contact-shadows`) → 3. AO/GI (`n8ao`/`GTAO` + `multi-bounce-ao`)
  4. BRDF/Micro (`clearcoat`/`anisotropy`/`sheen`/`iridescence`/`sss`/toon + `POM`/`Toksvig` + `hex-tiling`/`triplanar`) → 5. Reflections/Cutouts/Volumes (`SSR`/oblique `planar-reflections` + `Schlick Fresnel`, `hashed-alpha-testing`, height/froxel fog) → 6. Post/Display (linear HDR `HalfFloat`, `AgX`/`Khronos PBR Neutral`, bloom `≥0.9`, `SMAA`; single tonemap; hide glass/particles in `GTAOPass`).
- **7 Prototype-to-AAA Traps**: (1) oversized single shadow frustum, (2) uniform `0.4–0.6` plastic roughness, (3) missing/monochrome AO, (4) repeating UV tiles, (5) hard `alphaTest` foliage shimmer, (6) flat ambient fill w/o IBL/`AgX`, (7) `sin(x)*cos(y)` water w/o Fresnel/oblique clip.
- **16 Defect Archetypes** (8-point audit, `/api/v1/symptoms.json`): `shadow-acne`, `peter-panning`, `light-leaking`, `temporal-ghosting`, `disocclusion-halos`, `specular-shimmer`, `fireflies-noise`, `color-banding`, `subpixel-aliasing`, `energy-loss`, `ringing-halos`, `uv-seams`, `lod-popping`, `z-fighting`, `alpha-overdraw`, `blur-smearing`.

### 1.2 Blueprint Bin (`https://blueprintbin.com/browse` / `/llms.txt`) — 202 Engineering Guides
- **Access (Any AI Host)**: HTTP MCP (no sign-in to read) at `https://blueprintbin.com/api/mcp` — **Claude Code**: `claude mcp add --transport http blueprintbin https://blueprintbin.com/api/mcp` (or `.mcp.json`); **Codex**: `codex mcp add blueprintbin --url https://blueprintbin.com/api/mcp`; or direct `/index.json` + `/guides/<id>.json`.
- **Scope**: 140 techniques, 21 goals, 13 packs (`big-scenes-fast`, `driving-sandbox`, `engine-skeleton`, `generated-town`, `npc-brains`, `open-world`, `realtime-lighting`, `rivers-coasts`, `roguelike-core`, `rollback-versus`, `rpg-systems`, `server-authoritative-multiplayer`, `third-person-character`). Use `Research` / `Implement` / `Improve` prompts to learn contracts/tradeoffs, then write engine-native code.

### 1.2b Physically Based (`https://physicallybased.info/` / `api.physicallybased.info/v2/`) — CC0 PBR Values API
- **Access (Zero-Key CC0 Public Domain):** `https://api.physicallybased.info/v2/materials` (**122** measured real-world materials), `/v2/lightsources` (**25** real lights), `/v2/cameras` (**125** camera profiles), or raw JSON from `github.com/AntonPalmqvist/physically-based-api`.
- **Use Before Guessing Materials:** pull physically measured sRGB/Linear/ACEScg albedo, metalness, roughness, complex IOR, and density calibrated for **Blender, UE5, Unity, Godot, and Three.js** (pair with `cbevss/claude-photorealistic-materials` to verify Principled → glTF → Three.js values don't silently drift).

### 1.3 GameDev Cheatsheet (`https://gamedev-cheatsheet.com/`) — 39 Numeric Defaults
| Area | Baseline Constants |
|---|---|
| Motion & Feel | Fixed `60 Hz` step + interp; `0.12 s` coyote (consumed on jump); `0.1 s` jump buffer; `50–100 ms` hit stop (keep input/UI/particles alive); `trauma² × smooth Perlin` shake decaying `1/s`; `0.5–1 s` i-frames w/ `10 Hz` blink; `0.15 s` accel / `0.1 s` stop / `2×` reverse brake / `0.5×` air; `25%` cam deadzone; `1.3×` stretch / `0.7×` squash over `0.15 s` (foot pivot); `1 - exp(-k*dt)` (`dt ≤ 0.05 s`). |
| Physics, AI & Stream | Swept/CCD projectiles; spatial grid (`2×` largest obj); time-slice AI across 4–8 buckets; `32×32` chunks loading `≤2` / unloading `>3`. |
| Render & Textures | **Reversed-Z with 32-bit float depth** on large 3D worlds + **zero coplanar faces** (`@krupitskas` — offset overlapping walls/trim/decals `≥ 2–5 mm` in geometry, never rely on depth buffer alone); `near ≥ 0.1`, decal offset `(-1, -4)`; `10%` LOD hysteresis; nearest/no-mips pixel art vs. linear/trilinear/4–8× aniso 3D floors; sRGB albedo vs. linear normal/roughness/metallic (check green flip); GPU instancing, tight sprite trim, half-res smoke. |

### 1.4 Just-in-Time Creator Recipes (Share 2–3 Plain Lines Before Bulk Gen)
1. **VFX (`TsubuNova` · `Physika` · `@kevin_t_ngo`)**: use **`HarukiExplorer/tsubunova`** (MIT, MCP, UE5/Unity/Godot/PNG) for fast real-time VFX and **`voyager-so/physika`** (`--vat`/`--flipbook`) for physics destruction/fire/cloth; for hero spells, keyframes (Nano Banana 3/native) → Muse Video 2 / Kling 4.5 (~2 min) → rebuild as real-time 60 FPS shader.
2. **Anims, Creatures & Faces**: isolate clip search in a **research subagent** (never flood the animator's context — `@DuncanCantDie`); base moves from **`Ajian-Motion`** (MIT, 200 BVH/JSON, 0 login), **`Kimodo`** / `HY-Motion-1.0`, `Handcraft`, `IAFahim/humanoid-clips`, `Mixamo`; contrasting clothes webcam clip (no suit; phone fallback if OBS holds webcam) across 4 synced views; 5 s face/body clip → local `Google GNM` (Apache-2.0), `NVlabs/GEM-X` (Apache-2.0), or `SAM 3D Body`; start/end or dual-angle renders → Seedance/Kling 4.5/Muse Video 2 → `canitcode/video2rig`.
3. **3D Heroes (`kevintngo` · `Thariq` · `Humanoit` [no `fal`])**: real refs + 4–5 Canvas takes w/ Risk notes (`Nano Banana 3` first) → lock 1 flat-lit turnaround → `Humanoit` for 1st-person hands/Atelier/lip-sync; moving parts separate w/ real hinges.
4. **Environments (*The Last Lantern* · `Afterlight` · `TexelAtlas`)**: 20 s color sketch or full-level blockout → repaint camera-matched Target Screenshots (`Nano Banana 3` first) → reverse-engineer lighting & fan out zones via Shared Asset Bank (`SM.<Name>`).
5. **Sounds & Voice**: real DMCA-safe SFX first into Sounds Lab (zero `beep.py` slop; Space to preview); offer `ChatterboxVC`/`Seed-VC`/`Qwen3-TTS` or cloud (`ElevenLabs`/`Eleven Music 2.5`/`Mirelo`/`Seed Audio 1.5`, check paid licenses).
6. **Honest Tool Pairing**: suggest a 2nd tool (`Nano Banana 3` for high-impact Studio images—NOT tiny loop icons, `Muse Video 2`/`Kling 4.5`, Gemini Neon/Hydrogen, Opus vs. Astra) in 1 plain line on why it helps now.

### 1.5 Genre-Adaptive Concept, Reference & Tool Matrix (Run in Phase 2)
Match the game's genre (**combine rows for hybrids**, e.g., *Co-op 3D Horror* = Row 1 + 6), read its **1–2 matching guides/MCP packs** before coding, and log the active **4–6 tools + distilled rules** into `<game>/RESOURCE_INDEX.md`:

| Archetype | Concept Guides & Core Rules to Consult First | Active Tools (`RESOURCE_INDEX.md`) | Skip |
|---|---|---|---|
| **1. 3D Action / Combat / Horror / FPS** | `TexelAtlas`, `physicallybased.info`, `Blueprint Bin` (`third-person-character`, `realtime-lighting`, `npc-brains`), `kevintngo` (`/controls-and-combat/`, `/light-and-surfaces/`), `The Level Design Book`, **Smooth Rigging QA** (`§2`), frame data (`Tell:`/hitboxes/i-frames/hitstop/`extras.hits`). | Engine MCP, `Bob 3D` + `Sand3D`/`Hullyeah`/`Baku`, `Humanoit`/`GNM`/`Ajian-Motion`/`Kimodo`/`Handcraft`, `Physika` (destruction/VAT/cloth), `TsubuNova`, `vgpu.sh` (WebGPU), `Pedalboard` + `Steam Audio`. | 2D sprite/skeletal stacks, voxel terrain (if indoor). |
| **2. 3D Platformer / Physics / Climbing** *(Only Up / Rolly)* | `GameDev Cheatsheet` (coyote, jump-buffer, drop-shadow landing read, moving support `v = ds/dt + ω×r`), `kevintngo` (`/motion-and-feel/`, `/scenes-and-space/`), `The Level Design Book` (vertical metrics), cam-inversion guard & `Test From Here`. | Engine MCP, `Bob 3D`, `Godot-CSG-Blockout` / Quick Blockout (`AI Naturalize` + 3 `Worlds`), `JoltPhysics`, `cliffgen` (rock/cliff kits), `TsubuNova`, `Pedalboard`. | Heavy RPG economies, realistic face mocap (if mascot). |
| **3. 2D Action / Roguelike / Pixel / HD-2D** | `Blueprint Bin` (`roguelike-core`, `rpg-systems`), `kevintngo` (`/controls-and-combat/`, `/motion-and-feel/`), `Game Programming Patterns` (state/command/pool), `Red Blob Games` (grids/FOV/procgen), `1.08×` crop, nearest/palette snap, `hitstop`/telegraphs. | `aldegad/sprite-gen`, `jaisurya-dev-art/rigby2d`, `patch-gg/pixelfx` / `xikhar/pixelcore`, `Aseprite`/`LDtk`/`Tiled`, Canvas Level Board, `Pedalboard`. | 3D CAD/Blender/UV stacks, `Reversed-Z`, 3D rigging, `Steam Audio`. |
| **4. Driving / Open-World / Survival** | `Blueprint Bin` (`driving-sandbox`, `open-world`, `rivers-coasts`, `big-scenes-fast`, `generated-town`), `TexelAtlas` (`CSM`/fog/water), `physicallybased.info`, `@firtoz` ground math (height-power blend + height-offset contact shadows), `Reversed-Z`, `Red Blob Games` (biomes/chunks), `kevintngo` (`/performance/`, `/pitfalls-and-fixes/`), `lettier`/`glsl-studies`. | Engine MCP, `JoltPhysics` (vehicles), `Terrain3D` / `Zylann/godot_voxel` / `eridervishi/cliffgen`, `FastNoise2`, `AnyWater` / `vgpu.sh`, `Bob 3D` kits, `meshoptimizer` LODs, `Steam Audio`. | 2D sprite stacks, indoor-only lighting tricks. |
| **5. Strategy / TD / Cards / Tactics / Sim** | `Blueprint Bin` (`npc-brains`, `rpg-systems`), `Game Programming Patterns` (event queue/flyweight/spatial grid), `Red Blob Games` (A\*/hex/flow fields), `interfaceingame.com` / `gameuidatabase.com`, `Game Accessibility Guidelines` (non-color tells, tabular nums). | Game UI Previewer (9-point anchor, 2×2 states), Story & Rules economy sim, `Playwright` / `threejs-devtools-mcp` / `satelliteoflove/godot-mcp`, `TsubuNova`/`pixelfx`, `Pedalboard`. | 3D mocap (`video2rig`, `GNM`), high-poly sculpts, 3C gyms. |
| **6. Co-op / Multiplayer / Party / Versus** | `0xFA11/MultiplayerNetworkingResources` (Gambetta, Valve/Riot/Halo), `Blueprint Bin` (`rollback-versus` / `server-authoritative-multiplayer`), prediction, reconciliation, interpolation, lag comp, OBS-safe relay (Steam/EOS P2P, Playroom/PartyKit/Colyseus, or AWS dedicated servers). | Relay SDK / AWS dedicated server + headless 4-Bot Matrix (`playtest-lab`, `satelliteoflove/godot-mcp`, `@playwright/mcp`) + matching gameplay row (1–5). | Client-trusted hits, raw IP / port-forwarding. |

**Universal Baseline:** Check `physicallybased.info` (CC0 PBR values) before guessing materials, `interfaceingame.com`/`gameuidatabase.com` before HUDs, `references/fun-and-game-design.md` (`whatisfun.keegabit.dev` + 20 mechanics) before tuning loops, `Game Accessibility Guidelines` (contrast/remap/mute), `vgpu.sh`/`glsl-studies`/`The Book of Shaders`/`Inigo Quilez` before custom shaders, and `ndragun92/gamedev-craft` (60 checks) + `Haoming9527/realistic` + `AlterLab_GameForge` pitfalls before shipping.

## 2. Grounded World Craft, 6 Handoff Gates & 14 Symptom Fixes
Ground open-ended details in real references—avoid random filler:
1. **Real Refs First & Local Cache**: pair 6–10 real screenshots/photos w/ AI synthesis (`kevintngo`). Cache web refs locally in `.studio/previews/refs/` (prevents Codex `Unloaded image` warnings & broken hotlinks); burn labels onto grid panels. Extract 4–6 frames from public YouTube URLs internally (`&t=` respected, no manual `yt-dlp`/cookies, no copyrighted audio), log CC in `THIRD_PARTY_LICENSES.md`, and strip real logos/sponsors.
2. **Restyle Free Bases**: check §3 first, then adapt every domain (decimate/re-tex/cel-shade in `Baku`, grade PBR/HDRIs, retarget + hitstop, layer/pitch/filter SFX, re-skin UI/shaders)—no raw asset flips.
3. **Target-Screenshot Reverse-Engineering & Full-Level Multi-Angle Repaint**: lock a camera-matched Target Gameplay Screenshot over real Day & Night greybox frames (prefer **Nano Banana 3**; built-in fallback), test hero/boss silhouettes inside it, and iterate incremental visual-diff passes (`Target vs Engine`, ideal for `Persistent ∞`) to match light, materials, and reflections—keeping 1 locked style in Game Bible (or a 2-finalist toggle in Playtest `\`). To prevent one-angle illusions, block out the full level in 3D, capture multi-angle greybox views, repaint them consistently, and assign **parallel subagents per zone/angle** sharing a **Shared Modular Asset Bank** (labeled `SM.<Name>` catalog with zone/category tags + contact sheet checked *before* modeling so agents reuse props/architecture).
4. **`.studio/art-standard.md`, Tool-Failure Retry Cap & Convergent Look-Dev**: log preferences/rejections in `.studio/art-standard.md`. Scoped QA: *Prop* (`Photo | 3D` turntable, `1.7m` scale, PBR); *Rigged* (+ 8-pose skinning, hand/socket grip, real-engine motion/dash clip); *Hero Scene* (+ Day/Night, wall tiling). Separate **wrong-tool / broken-asset retries (cap at 2**, e.g., AI hand anatomy → switch to `Humanoit`/specialist or 3-Column Visual Technique Picker) from **Target-Screenshot Look-Dev**, where `Persistent ∞` runs bounded multi-pass visual-diff loops with periodic `Target vs Engine` checkpoints in Studio/Kanban. Propagate fixes to siblings, import via 1 integrator, show 1 contact sheet.
5. **Silent Vocab Bridge, Skin≠Skinning & Parallel Subagent Header**: translate casual vibes (`subsurface scattering`, `hitstop`, `i-frames`, `exposure clamp`, `center of mass`) for subagents; expose 5 s Studio sliders for taste calls; run a "5–10× better" pass on hero systems. Anchor each system to 1 ref game, grab frame data (windup/active/recovery/hitstop), mark boss `Tell:` panels.
   - **Disambiguate `"skin"` vs `"skinning"` (`@Bingeljell`):** In games, a **"skin"** means a new outfit/material variant; in 3D, **"skinning"** is the bone-weight binding letting 50 outfits share one skeleton & every animation. Never touch rig weights when the streamer asks for a new outfit, and never repaint textures when they report mesh-stretching weights!
   - **Mandatory 4-Line Parallel Subagent Brief Header:** Before fanning out any parallel 3D/scene worker, inject: *(1) Locked `.studio/art-standard.md` + palette swatches, (2) 3 Visual Anchors, (3) Shared Modular Asset Bank `SM.<Name>` check-before-modeling rule, (4) Scale `1.7m` hero / `1u = 1m` + zero coplanar faces.*
6. **Shipped AI Game Pipelines** (`kevintngo/space-hoops`, `kevintngo/cinderwatch`, `kevintngo.github.io/game-dev-guide/topics/*`):
   - Auto-fill sub-parts tagged `AI Pick` in Studio (`references/studio-architecture.md §2`).
   - **3-Anchor Lock (`xikhar`)**: lock (1) in-play keyframe, (2) to-scale cast lineup, (3) building/prop sheet—pass to every downstream art/edit call. On stalls/drift, strengthen refs before retrying.
   - **Blockout → Painted Map → 5 Layers**: paint over flat code/Canvas blockout → segment/trace roads & pads back (SAM 3 / mask) 1:1 → `Painted Map → Soft Cast Shadows → Dynamic Firelight/Rim → Depth-Sorted Cast → Film Pass [glow/grain/vignette]`.
   - **Sheets, `1.08×` Crop & Sockets**: 4-view ortho (`FRONT / SIDE / BACK / 3/4` + scale bar + hex) for 3D; transparent 8-frame strips (`contact / down / passing / up`) trimmed to shared `1.08×` box (`px/m`, foot/center pivot) into atlases for 2D. Draw interactive props unlit & empty w/ socket marks.
   - **Lab `b*` Tint Fix**: correct AI yellow/blue casts in per-level shader white-balance instead of regenerating.
   - **Blank-Face A-Pose 45° & `≤30k` Budget**: organic chars in wide A-pose (arms 45° clear), smooth blank face w/ nose bump (runtime projected expressions/visors), flat shadowless light; share 1 core rig w/ modular armor or `PartCrafter`. Cap AI organic meshes ≤`30k` tris; script hard-surface (`1 unit = 1m`) co-exporting collision JSON.
   - **Feel & Pitfall Guardrails** (§1.3 constants): `fixed timestep`, `acceleration & friction`, `coyote time`, `input buffering`, `hitboxes vs. hurtboxes`, `i-frames`, `hit-stop`, squared `screen shake`, `squash & stretch`, `camera dead-zone & smoothing`. Prevent gimbal lock (`quaternions`), `shadow acne`, `z-fighting`, bad `transparency sorting`, `tunnelling` (CCD), `overdraw`, `16.6 ms` hitches (`time-slicing`), AI tiling (CC0 PBR / stochastic / triplanar), bare invisible walls (diegetic fog/trees/fences + ambience), hidden interactables (rim/outline + cursor tooltip).
   - **Audio Anti-Fatigue & Fast-Boot**: log intent + negative guards per audio prompt; duck SFX >6× in 2 s up to `-4 dB`. Wire `skipTitle`, `skipCinematics`, `seed`, `level`/`biome`, `fastForward`.
   - **5-View Capture** (same lens, aspect, seed): (1) gameplay cam, (2) tight contact (hands/feet/wheel/hinge), (3) 180° reverse, (4) worst corner/wall grazing, (5) gameplay-speed pass w/ 1 deliberate mistake.
   - **Fast 3D Agent Feedback Loop (`@_isaacadams` 40× Loop Principles):**
     1. **Numbers First, Pixels Second:** return cheap text geometry reports on every edit (`dims, tris, parts, PROBLEM: floats / overlaps`) before burning vision tokens; render 4 fixed-angle/fixed-light views only to judge aesthetics.
     2. **Co-Located Asset Invariants:** keep functional rules next to the model definition (e.g., *"bucket width < well opening"*, *"doorway clears `.studio/level-metrics.json`"*).
     3. **Dedicated 2nd Visual Critic Agent:** structural checks miss backwards braces or upside-down parts that still touch a surface — run a separate visual-only critic pass on renders (`Haoming9527/realistic` blind review mindset).
     4. **Fix the Docs/Examples When Agents Repeat a Mistake:** when two workers hit the same convention bug (e.g., positive rotation direction), update `<game>/AGENTS.md` + 1 canonical example instead of only patching one asset.
   - **AAA Terrain & Ground Shader Craft (`@firtoz` *GTA VI* Ground Breakdown):**
     - **Height-Power Material Blend:** compute `score = weight × height`, divide all layers by the max score, then raise to a per-material power (`^3.3..6.7`) so gravel/stones poke sharply through dirt from smooth vertex paint alone.
     - **Parallax & Seam Blend:** use single-correction parallax (`SPX`) for distant tracks or 5-step raymarch (`PXM`, backing off displacement by `w⁴` on blended seams); on dual-UV layout joins, overlap-blend by height and rotate tangent normals across the seam. Add a `6×6` micro-detail grain/normal layer.
     - **Ground Contact Shadows on Small Props:** if a rock/prop looks "floating" even when buried in dirt, add a short-range **screen-space heightmap-offset contact shadow** (~8 mm depth adjustment from the terrain heightmap) subtracting direct sunlight only (keep sky bounce intact).
   - **Production Habits** (*Beneath the Surface* [no `fal`], `Afterlight`, `Void Explorer`, `azakhary/honey-greenhouse`, `@0xMovez`, `@kevin_t_ngo`, `gamedev-craft` 60 checks):
     - Build a **pixel-unit proportion table** from neutral ortho refs before modeling (`honey-greenhouse`), and repair the source pose/clip before smoothing playback.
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
| 3. Mesh → Engine | `1 unit = 1m`, Reversed-Z 32-bit float depth + zero coplanar faces (`≥ 2–5 mm` offset), fix broken hinges/pivots/origins before siblings, match collision JSON/bounds. |
| 4. Character → Prop | Inspect approach, grip, release frames at hand/socket (no wrist twist or clipping). |
| 5. Event → Sound | Fire visual, collision, SFX click from one latch event (no sound on blocked/rejected swings). |
| 6. Build → Recording | Decode and inspect exported clip for clean pacing and synced audio. |

### Universal Smooth Rigging, Contact & Deformation QA (All Engines & 3D Tools)
Applies across **UE5, Unity, Godot 4, Three.js, Bob 3D, Sand3D, Baku/Angelo/Blender, Humanoit & GNM** — humans, creatures, and articulated vehicles/mechs (`gokayfem/conceptual-smooth-rigging` principles):
1. **Isolate Deformation on Fixed Bone Motion:** Never edit animation keys and skinning weights together. Freeze the failing pose on a copy, inspect from **two angles** (game cam + profile/below), and split causes: *(a)* fused bridge faces → rebuild inner surface; *(b)* cross-limb weight bleed → fix weights on both seam sides (never blind proximity weld); *(c)* candy-wrapper twist / volume pinch → **Swing–Twist** helper bones or Dual-Quaternion + bounded corrective shapes; *(d)* prop/armor clipping → adjust clearance/rigid plate without inflating limbs.
2. **Prove the Hardest 4–8 Seconds First (Multi-Angle):** Test the hardest load/transition (deep crouch, vault, sharp turn, hit-react, recovery) from **two uncut angles** + held-out 3/4 view (including quiet/adjacent frames) before authoring 30 clips.
3. **One Transform Owner Per Contact & Moving Support:** Prevent double-parenting, floating hands, and foot slide with explicit ownership handoffs (`Door → hand IK`, `Two-handed → master socket + follower IK`, `Pick up → surface → grasp → carry → release`). On **moving/turning supports**, match true point velocity (`v = ds/dt + ω × (R r)`). Blend unconstrained motion first, then project planted feet/hands back onto support (never blend IK rotations during a plant) rolling heel → flat → ball.
4. **Engine Export Verification (glTF / FBX Morph-Before-LBS):** Core glTF evaluates morphs **before** LBS. Bake helper bones + shape weights, normalize `≤4` bone weights/vertex, split signed morph deltas if clamped `[0,1]`, verify split normals under moving light, and **re-import the `.glb`/`.fbx` in-engine** to check the worst pose.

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

## 3. DMCA-Safe Free Asset Launchpad & Silent Runtime Optimization
Use as a starting launchpad—search beyond for genre/newer CC0 packs, and restyle bases. Prefer zero-login / public-API CC0. Before login-gated sites (Mixamo, Fab, Sketchfab, Freesound WAVs), print **`⚠️ STREAM WARNING — MOVE TO YOUR OFF-STREAM MONITOR FIRST`**. Log credits in `THIRD_PARTY_LICENSES.md`. **Do not use `Mixkit` music (prohibited in games) or `Pixabay` music (Twitch Content ID / VOD mute trap).**

| Category | Free / Commercial-Safe Starting Sites |
|---|---|
| 3D Photoreal & Props | `3dassets.one` (meta: ambientCG/PolyHaven/CGBookcase/ShareTextures); `polyhaven.com/models` (CC0 API); `3d.si.edu` (Smithsonian CC0); `fab.com` / Quixel Megascans (free all engines, Fab Standard; off-stream Epic login); Sketchfab (CC0/CC-BY). |
| 3D Stylized / PSX | `quaternius.com` (CC0 rigged chars, creatures, vehicles); `kenney.nl/assets` (CC0 + Prototype Textures); `kaylousberg.itch.io` (KayKit CC0); `elbolilloduro.itch.io` (CC0 PSX/horror); `market.pmnd.rs` (CC0 GLBs); `poly.pizza` (check CC0/CC-BY). |
| PBR & HDRIs | `physicallybased.info` (CC0 122 materials / 25 lights / 125 cameras JSON API v2); `ambientcg.com` (2,000+ CC0 PBR/HDRI JSON API); `polyhaven.com/textures` & `/hdris` (CC0 8K–16K); `texturecan.com`, `cgbookcase.com` (CC0); `matlib.gpuopen.com` (AMD MaterialX); 3DTextures.me / ShareTextures; `lospec.com/palette-list`. |
| Anims & Mocap | **`Ajian-Motion/ajian-motion`** (MIT v6.5 — 200 ready procedural BVH/JSON human clips + Skill, zero login); `mixamo.com` (free commercial; off-stream Adobe login, no API); Quaternius Universal Animation Library & KayKit Character Animations (CC0); **`IAFahim/humanoid-clips`** (Unity CC0 86-clip git URL w/ validated retarget parity); CMU Mocap (`mocap.cs.cmu.edu`, 2,600+ clips); Rokoko Free Library; UE5 `GASP` (EULA). |
| SFX, Foley & Music (0% DMCA) | `gdc.sonniss.com` (GDC 2026) & `sonniss.com/gameaudiogdc` (GDC 2024 WAVs); `99sounds.org` (royalty-free); `freepd.com` (CC0 music, 0% Content ID); Shapeforms Free SFX; `incompetech.com` (CC-BY 4.0 credit); `freesound.org` (CC0; OAuth2 WAVs); `kenney.nl` Audio (CC0); `opengameart.org` & `itch.io` (CC0); Mixkit SFX only; `KilledByAPixel/ZzFX` / `Tone.js` (MIT) / jsfxr. |
| UI, Icons & Fonts | `gameuidatabase.com` & `interfaceingame.com`; `game-icons.net` (4,000+ CC-BY); Kenney UI & Input Prompts, Xelu's Input Prompts (`thoseawesomeguys.com/prompts/`, CC0); PromptFont (`shinmera.com/promptfont`, SIL OFL glyphs); Lucide / Phosphor (MIT); Google Fonts / Font Squirrel (OFL). |
| Shaders, VFX & Packs | JangaFX Free VDBs (`jangafx.com`, CC0 fire/smoke/explosions); Kenney Particle Pack (CC0); `godotshaders.com` (MIT/CC0); ShaderToy (check license); Godot Asset Library; Unity Asset Store (Free); Epic/Fab Content Examples & Niagara VFX. |

### Silent Runtime Optimization (60+ FPS, Zero Stutter)
Profile CPU/GPU ms, draw calls, VRAM, and 1% lows internally; check the active engine's current docs before tuning. Apply frustum/occlusion/distance/backface culling; LODs/HLODs/GPU instancing/MultiMesh + AI mesh decimation; World Partitioning, async streaming, mipmaps, KTX2/Draco, chunked procgen; object pooling (no GC hitches); shader pre-warming / PSO caching; dynamic res / upscaling (TSR/DLSS/FSR) or foveated rendering. Keep profiling silent unless asked for telemetry.
