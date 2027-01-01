"""Review the exact source set before importing into Unreal Editor.

Run with ordinary Python for a dry run. In Unreal, enable Python Editor
Script Plugin and Editor Scripting Utilities, then run this file from
the extracted kit. Existing native assets are never replaced.
"""
from pathlib import Path
import hashlib
import json
import re

ROOT = Path(__file__).resolve().parent
FOLDERS = {".fbx": "Models", ".png": "Textures", ".wav": "Audio"}
LIMIT = 48 * 1024 * 1024


def plan_import(root):
    directory = root / "Content" / "SourceAssets" / "Story"
    if directory.resolve() != directory:
        raise ValueError("Invalid manifest location")
    manifests = [p for p in directory.glob("studio-*.json")
                 if re.fullmatch(r"studio-[a-f0-9]{8}\.json", p.name)]
    if len(manifests) != 1:
        raise ValueError("Use an extracted Studio Unreal kit with a single manifest")
    path = manifests[0]
    if path.is_symlink() or path.stat().st_size > 8 * 1024 * 1024:
        raise ValueError("Invalid Studio manifest")
    info = json.loads(path.read_text(encoding="utf8"))
    if info.get("format") != "studio-game-1" or info.get("engine") != "unreal":
        raise ValueError("Use a Studio Unreal import kit")
    project = info.get("project", "")
    if not re.fullmatch(r"[0-9a-f-]{36}", project):
        raise ValueError("Invalid Studio project")
    base = "/Game/Studio/Study_" + project[:8]
    rows, seen = [], set()
    for item in info["files"]:
        parts = item["path"].split("/")
        if parts[:2] != ["Content", "SourceAssets"] or len(parts) != 4:
            raise ValueError("Unknown source location")
        if not re.fullmatch(r"[A-Za-z0-9_]+", parts[2]) or not re.fullmatch(
            r"studio-[\w-]+\.(?:png|wav|fbx|json)", parts[3]
        ):
            raise ValueError("Invalid source name")
        source = root
        for part in parts:
            source = source / part
            if source.is_symlink() or source.resolve() != source:
                raise ValueError("Follow the original source tree. Links are not supported.")
        if not source.is_file() or source.stat().st_size > LIMIT:
            raise ValueError("Missing or oversized game file")
        if hashlib.sha256(source.read_bytes()).hexdigest() != item["sha256"]:
            raise ValueError("Source has changed since export: " + source.name)
        if source.suffix == ".json":
            continue
        group = base + "/" + FOLDERS[source.suffix] + "/V_" + item["sha256"][:12]
        name = re.sub(r"[^A-Za-z0-9_]", "_", source.stem)
        target = group + "/" + name
        if target.lower() in seen:
            raise ValueError("Duplicate destination")
        seen.add(target.lower())
        rows.append((source, group, name))
    return rows


def import_in_editor(editor, rows):
    pending = []
    for source, folder, name in rows:
        if editor.EditorAssetLibrary.does_asset_exist(folder + "/" + name):
            editor.log("Already imported: " + folder + "/" + name)
        else:
            pending.append((source, folder, name))
    if not pending:
        editor.log("No new Studio assets.")
        return
    message = "Import " + str(len(pending)) + " source files into this project?\n"
    message += "\n".join(folder + "/" + name for _, folder, name in pending[:8])
    if len(pending) > 8:
        message += "\n… and " + str(len(pending) - 8) + " more"
    if editor.EditorDialog.show_message("Studio import", message, editor.AppMsgType.YES_NO) != editor.AppReturnType.YES:
        return
    jobs = []
    for source, folder, name in pending:
        job = editor.AssetImportTask()
        for prop, value in {
            "filename": str(source),
            "destination_path": folder,
            "destination_name": name,
            "automated": True,
            "replace_existing": False,
            "save": True,
        }.items():
            job.set_editor_property(prop, value)
        jobs.append(job)
    editor.AssetToolsHelpers.get_asset_tools().import_asset_tasks(jobs)
    for job in jobs:
        paths = job.get_editor_property("imported_object_paths")
        if not paths:
            editor.log_warning("Inspect the import log for " + job.get_editor_property("filename"))
        else:
            editor.log("Imported: " + ", ".join(paths))


def main():
    rows = plan_import(ROOT)
    try:
        import unreal
    except ImportError:
        for source, folder, name in rows:
            print(source.name, "->", folder + "/" + name)
        print("DRY RUN:", len(rows), "verified source(s). No Unreal project was changed.")
        return
    import_in_editor(unreal, rows)


if __name__ == "__main__":
    main()
