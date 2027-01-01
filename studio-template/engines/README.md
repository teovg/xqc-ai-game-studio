# Studio Engine Companion Kits

Optional, zero-dependency companion scripts adapted from the MIT open-source [`orangeegg-sandbox/xqc-ai-game-studio`](https://github.com/orangeegg-sandbox/xqc-ai-game-studio) fork. Copy only the helper your active game engine needs — Studio never auto-executes or overwrites engine scenes without your review.

| Engine | Included Files | What They Unlock |
| :--- | :--- | :--- |
| **Godot 4** | `godot/addons/studio_values/` (`plugin.cfg`, `plugin.gd`, `values.gd`) | Adds *Project → Tools → Studio · Import game values…* to preview `old → new` diffs from `studio-values-1` JSON and apply with native Undo/Redo. |
| **Godot 4** | `godot/StudioCue.gd` | Plays synced Studio sprite clips, mixed WAV audio, and 400 ms UI pulse/flash/shake cues (`reduce_motion` safe) from one `cue.json`. |
| **Unity 6** | `unity/Editor/StudioCapture.cs` | Captures Game View or `MainCamera` (`capture.png`) + reads live serialized Inspector fields into `report.json` for Studio comparison. |
| **Unity 6** | `unity/Editor/StudioImport.cs` | SHA-256 verified non-destructive importer for Studio story/asset manifests (`Studio/Preview selected story`). |
| **Unreal Engine 5** | `unreal/studio_capture.py` | Editor Python viewport capture (`1280×720`) + `get_editor_property` reader (converts `LinearColor` → sRGB hex) returning `capture.png` + `report.json`. |
| **Unreal Engine 5** | `unreal/import_studio.py` | SHA-256 verified non-destructive source importer (`Content/SourceAssets/Story/studio-*.json`) that never overwrites existing native assets. |
| **Web / Three.js** | `web/studioCuePlayer.mjs` | Lightweight browser Cue Player matching `StudioCue.gd` for synced sprite clips, audio, and UI cues. |
