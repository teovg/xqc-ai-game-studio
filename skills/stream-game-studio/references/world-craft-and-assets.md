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

### 1.3 GameDev Cheatsheet (`https://gamedev-cheatsheet.com/`) — 39 Numeric Defaults
| Area | Baseline Constants |
|---|---|
| Motion & Feel | Fixed `60 Hz` step + interp; `0.12 s` coyote (consumed on jump); `0.1 s` jump buffer; `50–100 ms` hit stop (keep input/UI/particles alive); `trauma² × smooth Perlin` shake decaying `1/s`; `0.5–1 s` i-frames w/ `10 Hz` blink; `0.15 s` accel / `0.1 s` stop / `2×` reverse brake / `0.5×` air; `25%` cam deadzone; `1.3×` stretch / `0.7×` squash over `0.15 s` (foot pivot); `1 - exp(-k*dt)` (`dt ≤ 0.05 s`). |
| Physics, AI & Stream | Swept/CCD projectiles; spatial grid (`2×` largest obj); time-slice AI across 4–8 buckets; `32×32` chunks loading `≤2` / unloading `>3`. |
| Render & Textures | **Reversed-Z with 32-bit float depth** on large 3D worlds + **zero coplanar faces** (`@krupitskas` — offset overlapping walls/trim/decals `≥ 2–5 mm` in geometry, never rely on depth buffer alone); `near ≥ 0.1`, decal offset `(-1, -4)`; `10%` LOD hysteresis; nearest/no-mips pixel art vs. linear/trilinear/4–8× aniso 3D floors; sRGB albedo vs. linear normal/roughness/metallic (check green flip); GPU instancing, tight sprite trim, half-res smoke. |

### 1.4 Just-in-Time Creator Recipes (Share 2–3 Plain Lines Before Bulk Gen)
1. **VFX (`TsubuNova` · `@kevin_t_ngo`)**: use **`HarukiExplorer/tsubunova`** (MIT offline + MCP, exports to UE5/Unity/Godot/PNG) for fast real-time particle/shader combos; for hero spell VFX, generate keyframes (Nano Banana 3 / native) → fast clips in Muse Video 2 or Kling 4.5 (~2 min) → rebuild favorite as a real-time 60 FPS shader.
2. **Anims, Creatures & Faces (`video2rig` · `Google GNM Head+Body` · `SAM 3D Body` · `Handcraft` · Zero-Suit)**: contrasting clothes webcam clip (no suit, phone-clip fallback if OBS holds webcam) across 4 synced views; 5 s face/body clip → local `Google GNM` (Apache-2.0) or `SAM 3D Body` (commercial-safe); phone video of a real person → playable likeness + `.mp4` preview + 1-key spawn; start/end renders or 2 side-by-side angles → **Seedance / Kling 4.5 / Muse Video 2 / Veo** → **`canitcode/video2rig`** (DINOv2 Blender rig fit); use legal 3D libs (`Mixamo`, `Handcraft`, `IAFahim/humanoid-clips` for Unity) for base moves.
3. **3D Characters & Heroes (`kevintngo` · `Thariq` · `Humanoit` · *Beneath the Surface* [no `fal`])**: real refs + 4–5 Canvas takes w/ Risk notes (`Nano Banana 3` first; built-in fallback) → lock 1 flat-lit front/side/back sheet → use `Humanoit` for 1st-person hands, Character Atelier variants & quest lip-sync; build moving parts separately w/ real hinges.
4. **Environments & Scenes (*The Last Lantern* · `Afterlight` · `TexelAtlas`)**: 20 s flat color sketch or full-level blockout → pick Target Screenshots repainted over real camera shots (`Nano Banana 3` first) → reverse-engineer lighting/mood & fan out multi-angle zones via a Shared Modular Asset Bank (`SM.<Name>`).
5. **Sounds & Voice**: auto-pick real DMCA-safe SFX first into Sounds Lab (no `beep.py` synth slop; Space to preview, comment to tweak); offer local voice swap (`ChatterboxVC` / `Seed-VC` / `Qwen3-TTS`) or cloud audio (`ElevenLabs` / `Eleven Music 2.5` / `Mirelo` / `Seed Audio 1.5`, check paid licenses).
6. **Honest Tool Pairing**: when suggesting a 2nd tool (`Nano Banana 3` for high-impact Studio images — NOT tiny loop icons, `Muse Video 2` / `Kling 4.5`, Gemini 4 Neon feedback, Fable / Opus / Astra planning vs. logic vs. 3D), give 1 plain line on why it helps right now—no sales pitch.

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
| 3. Mesh → Engine | `1 unit = 1m`, Reversed-Z 32-bit float depth + zero coplanar faces (`≥ 2–5 mm` offset), fix broken hinges/pivots/origins before siblings, match collision JSON/bounds. |
| 4. Character → Prop | Inspect approach, grip, release frames at hand/socket (no wrist twist or clipping). |
| 5. Event → Sound | Fire visual, collision, SFX click from one latch event (no sound on blocked/rejected swings). |
| 6. Build → Recording | Decode and inspect exported clip for clean pacing and synced audio. |

### Universal Smooth Rigging, Contact & Deformation QA (All Engines & 3D Tools)
Applies across **UE5, Unity, Godot 4, Three.js, Bob 3D, Sand3D, Baku/Angelo/Blender, Humanoit & GNM** — for humans, creatures (quadrupeds, digitigrade, wings, tails), and articulated vehicles/mechs (inspired by `gokayfem/conceptual-smooth-rigging` principles):
1. **Isolate Deformation on Fixed Bone Motion:** Never edit animation keys and skinning weights simultaneously. Freeze the failing pose on a copy, inspect from **two angles** (game cam + profile/below), and separate the root cause: *(a)* fused bridge faces between limbs → cut/rebuild inner surface; *(b)* cross-limb weight bleed → fix weights on both sides of the seam (never blind proximity weld); *(c)* candy-wrapper twist / pinched volume → **Swing–Twist decomposition** (distribute axial twist across helper bones or Dual-Quaternion/Preserve Volume + bounded local corrective shapes); *(d)* motion-only prop/armor clipping → adjust clearance or rigid plate transform without inflating limbs.
2. **Prove the Hardest 4–8 Seconds First (Multi-Angle):** A clean A-pose proves nothing. Test the single hardest load/transition (deep crouch, vault, sharp turn, hit-react, recovery) from **two uncut angles** plus a held-out 3/4 view — checking quiet frames and adjacent frames too — before authoring 30 clips.
3. **One Transform Owner Per Contact & Moving Support:** Prevent double-parenting, floating hands, and foot slide with a clear ownership handoff (`Door hinge → hand IK`, `Two-handed prop → master socket + follower IK`, `Pick up → surface owns → grasp match → carry owns → release`). On **moving/turning platforms or vehicles**, match the surface's true point velocity (`v = ds/dt + ω × (R r)`). For planted feet/hands, blend unconstrained motion first, then project planted patches back onto the support surface (never blend IK solutions in joint-rotation space during a plant) and roll heel → flat → ball without burying toe corners.
4. **Engine Export Verification (glTF / FBX Morph-Before-LBS Rule):** Core glTF evaluates morph/blendshapes **before** linear blend skinning. Always bake helper bones + shape weights, normalize `≤4` bone influences per vertex, split signed morph deltas if the target viewer clamps `[0,1]`, validate split normals under moving light, and **re-import the exported `.glb`/`.fbx` into the target engine** to inspect the worst pose directly.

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
| PBR & HDRIs | `ambientcg.com` (2,000+ CC0 PBR/HDRI JSON API); `polyhaven.com/textures` & `/hdris` (CC0 8K–16K); `texturecan.com`, `cgbookcase.com` (CC0); `matlib.gpuopen.com` (AMD MaterialX); 3DTextures.me / ShareTextures; `lospec.com/palette-list`. |
| Anims & Mocap | `mixamo.com` (free commercial; off-stream Adobe login, no API); Quaternius Universal Animation Library & KayKit Character Animations (CC0); **`IAFahim/humanoid-clips`** (Unity CC0 86-clip git URL w/ validated retarget parity); CMU Mocap (`mocap.cs.cmu.edu`, 2,600+ clips); Rokoko Free Library; UE5 `GASP` (EULA). |
| SFX, Foley & Music (0% DMCA) | `gdc.sonniss.com` (GDC 2026) & `sonniss.com/gameaudiogdc` (GDC 2024 WAVs); `99sounds.org` (royalty-free); `freepd.com` (CC0 music, 0% Content ID); Shapeforms Free SFX; `incompetech.com` (CC-BY 4.0 credit); `freesound.org` (CC0; OAuth2 WAVs); `kenney.nl` Audio (CC0); `opengameart.org` & `itch.io` (CC0); Mixkit SFX only; `KilledByAPixel/ZzFX` / `Tone.js` (MIT) / jsfxr. |
| UI, Icons & Fonts | `gameuidatabase.com` & `interfaceingame.com`; `game-icons.net` (4,000+ CC-BY); Kenney UI & Input Prompts, Xelu's Input Prompts (`thoseawesomeguys.com/prompts/`, CC0); PromptFont (`shinmera.com/promptfont`, SIL OFL glyphs); Lucide / Phosphor (MIT); Google Fonts / Font Squirrel (OFL). |
| Shaders, VFX & Packs | JangaFX Free VDBs (`jangafx.com`, CC0 fire/smoke/explosions); Kenney Particle Pack (CC0); `godotshaders.com` (MIT/CC0); ShaderToy (check license); Godot Asset Library; Unity Asset Store (Free); Epic/Fab Content Examples & Niagara VFX. |

### Silent Runtime Optimization (60+ FPS, Zero Stutter)
Profile CPU/GPU ms, draw calls, VRAM, and 1% lows internally; check the active engine's current docs before tuning. Apply frustum/occlusion/distance/backface culling; LODs/HLODs/GPU instancing/MultiMesh + AI mesh decimation; World Partitioning, async streaming, mipmaps, KTX2/Draco, chunked procgen; object pooling (no GC hitches); shader pre-warming / PSO caching; dynamic res / upscaling (TSR/DLSS/FSR) or foveated rendering. Keep profiling silent unless asked for telemetry.
