"""Optional Unreal 5 editor helper. Run this file from a fresh extracted kit.

Reads selected actor properties and the active level viewport. It never
edits the map, creates actors or changes properties. Output goes beside
the kit in a new directory. The readings describe editor data, not Play.
"""
import hashlib
import json
import math
from pathlib import Path
import re
import time
import uuid


def read_kit(root):
    path = root / "request.json"
    if path.is_symlink() or path.stat().st_size > 131072:
        raise ValueError("Choose the extracted request.json")
    kit = json.loads(path.read_text(encoding="utf-8-sig"))
    if (kit.get("format") != "studio-scene-kit-1" or kit.get("engine") != "unreal"
            or not re.fullmatch(r"[a-f0-9]{64}", kit.get("id", ""))
            or not isinstance(kit.get("fields"), list) or len(kit["fields"]) > 32):
        raise ValueError("Use an Unreal capture kit")
    return kit


def read_fields(kit, actors):
    if kit["fields"] and len(actors) != 1:
        raise ValueError("Select one actor with the requested editor properties")
    values, keys = [], set()
    for field in kit["fields"]:
        key, kind = field["key"], field["type"]
        if key in keys or not re.fullmatch(r"[a-z][a-z0-9_]{0,47}", key):
            raise ValueError("Invalid requested property")
        keys.add(key)
        raw = actors[0].get_editor_property(key)
        if kind in ("ms", "number"):
            if type(raw) not in (int, float) or not math.isfinite(raw):
                raise ValueError("Expected a number for " + key)
        elif kind == "colour" and not isinstance(raw, str):
            # Unreal's Color stores byte channels. LinearColor is converted
            # to sRGB explicitly so Studio can compare a six-digit swatch.
            def byte(channel):
                if isinstance(channel, int):
                    return max(0, min(255, channel))
                v = max(0.0, min(1.0, float(channel)))
                return round(255 * (12.92 * v if v <= 0.0031308 else 1.055 * v ** (1 / 2.4) - 0.055))
            raw = "#{:02X}{:02X}{:02X}".format(*(byte(c) for c in (raw.r, raw.g, raw.b)))
        elif kind not in ("colour", "text") or not isinstance(raw, str):
            raise ValueError("Expected a string or colour for " + key)
        value = str(raw)
        if not value.strip() or len(value) > 500:
            raise ValueError("Check the property value for " + key)
        values.append({"key": key, "value": value})
    return values


def editor_scene(unreal):
    subsystem = unreal.get_editor_subsystem(unreal.UnrealEditorSubsystem)
    world = subsystem.get_editor_world()
    if not world or subsystem.get_game_world():
        raise ValueError("Stop Play and open the requested map in the editor")
    package = world.get_path_name().split(".")[0]
    if not package.startswith("/Game/"):
        raise ValueError("Choose a saved project map under Content")
    return "Content/" + package[6:] + ".umap"


def capture(unreal, root):
    kit = read_kit(root)
    scene = editor_scene(unreal)
    if kit["scene"] != scene:
        raise ValueError("The open map must match the selected Studio scene")
    actors = unreal.get_editor_subsystem(unreal.EditorActorSubsystem).get_selected_level_actors()
    readings = read_fields(kit, actors)
    output = root / ("Return-" + uuid.uuid4().hex)
    output.mkdir()
    image = output / "capture.png"
    request = unreal.AutomationLibrary.take_high_res_screenshot(1280, 720, str(image))
    if request is None:
        raise RuntimeError("Unreal could not schedule a level viewport screenshot")
    deadline = time.monotonic() + 40
    registration = []

    def collect(_seconds):
        try:
            if time.monotonic() > deadline:
                raise TimeoutError("No screenshot appeared. Check the active level viewport and output path.")
            if not image.exists() or (hasattr(request, "is_task_done") and not request.is_task_done()):
                return
            if image.is_symlink() or image.stat().st_size > 8 * 1024 * 1024:
                raise ValueError("Expected a local PNG up to 8 MiB")
            data = image.read_bytes()
            if not data.startswith(b"\x89PNG\r\n\x1a\n") or data[-8:-4] != b"IEND":
                return
            if editor_scene(unreal) != scene:
                raise ValueError("The active map changed before capture finished")
            result = {
                "format": "studio-scene-report-1", "request": kit["id"],
                "engine": "unreal", "scene": scene, "source": "editor",
                "sha256": hashlib.sha256(data).hexdigest(), "values": readings,
            }
            with (output / "report.json").open("x", encoding="utf-8") as handle:
                json.dump(result, handle, ensure_ascii=False, indent=2)
            unreal.log("Studio capture ready. Choose report.json and capture.png in " + str(output))
        except Exception as err:
            unreal.log_error("Studio capture: " + str(err))
        unreal.unregister_slate_post_tick_callback(registration[0])

    registration.append(unreal.register_slate_post_tick_callback(collect))


if __name__ == "__main__":
    import unreal
    capture(unreal, Path(__file__).resolve().parent)
