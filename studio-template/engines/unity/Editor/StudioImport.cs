using System;
using System.Collections.Generic;
using System.IO;
using System.Security.Cryptography;
using UnityEditor;
using UnityEditor.SceneManagement;
using UnityEngine;
using UnityEngine.SceneManagement;

public static class StudioImport {
    [MenuItem("Studio/Preview selected story")]
    public static void Preview() {
        var text = Selection.activeObject as TextAsset;
        if (!text) throw new InvalidOperationException("Select a Studio manifest in the Project window.");
        Build(text);
    }

    // Batch verification in a disposable project. Never saves over a game scene.
    public static void Verify() {
        AssetDatabase.Refresh(ImportAssetOptions.ForceSynchronousImport);
        string[] paths = Directory.GetFiles("Assets", "studio-*.json", SearchOption.AllDirectories);
        foreach (string path in paths) {
            var text = AssetDatabase.LoadAssetAtPath<TextAsset>(path.Replace('\\', '/'));
            if (text && text.text.Contains("studio-game-1")) {
                Build(text);
                return;
            }
        }
        throw new InvalidOperationException("No Studio story found.");
    }

    private static void Build(TextAsset file) {
        var data = JsonUtility.FromJson<StudioManifest>(file.text);
        if (data.format != "studio-game-1" || data.engine != "unity" ||
            data.story == null || data.story.scenes == null || data.story.scenes.Length == 0 ||
            Array.FindIndex(data.story.scenes, s => s.id == data.story.start) < 0) {
            throw new InvalidOperationException("Select a Unity story export with a start scene.");
        }
        var assets = new Dictionary<string, UnityEngine.Object>();
        foreach (var item in data.files) {
            if (!item.path.StartsWith("Assets/", StringComparison.Ordinal) || item.path.Contains("..") ||
                item.path.Contains("\\") || item.path.Contains(":")) throw new InvalidOperationException("Invalid asset path");
            if (String.IsNullOrEmpty(item.asset) || item.kind == "timings") continue;
            using (var sha = SHA256.Create()) {
                var hash = BitConverter.ToString(sha.ComputeHash(File.ReadAllBytes(item.path))).Replace("-", "").ToLowerInvariant();
                if (hash != item.sha256) throw new InvalidOperationException("Asset changed since export: " + item.path);
            }
            var type = item.kind == "model" ? typeof(GameObject) :
                       item.kind == "audio" ? typeof(AudioClip) : typeof(Texture2D);
            var value = AssetDatabase.LoadAssetAtPath(item.path, type);
            if (!value) throw new InvalidOperationException("Unity import failed for " + item.path);
            assets.Add(item.asset, value);
        }
        // Unity starts a fresh project with an untitled scene. Add the
        // preview under one undoable parent without closing any open scenes.
        Scene scene = SceneManager.GetActiveScene();
        if (!String.IsNullOrEmpty(scene.path)) {
            scene = EditorSceneManager.NewScene(NewSceneSetup.EmptyScene, NewSceneMode.Additive);
            SceneManager.SetActiveScene(scene);
        }
        var root = new GameObject("Studio story").AddComponent<StudioStory>();
        int count = data.story.scenes.Length, models = 0;
        root.story = data.story;
        root.stages = new GameObject[count];
        root.backgrounds = new Texture2D[count];
        root.audioClips = new AudioClip[count];
        for (int i = 0; i < count; i++) {
            var room = data.story.scenes[i];
            var stage = root.stages[i] = new GameObject(room.title);
            stage.transform.SetParent(root.transform);
            foreach (var key in room.assets) {
                UnityEngine.Object value;
                if (!assets.TryGetValue(key, out value)) throw new InvalidOperationException("Missing asset");
                if (value is GameObject) {
                    var obj = (GameObject)PrefabUtility.InstantiatePrefab(value, stage.transform);
                    if (obj.GetComponentsInChildren<MeshFilter>().Length == 0) throw new InvalidOperationException("Missing mesh");
                    obj.transform.localPosition = new Vector3(stage.transform.childCount - 1, 0, 0);
                    models++;
                }
                else if (value is Texture2D) root.backgrounds[i] = (Texture2D)value;
                else if (value is AudioClip) root.audioClips[i] = (AudioClip)value;
            }
            stage.SetActive(room.id == data.story.start);
        }
        var camera = new GameObject("Story camera").AddComponent<Camera>();
        camera.transform.SetParent(root.transform);
        camera.transform.position = new Vector3(2.5f, 2.2f, -4.8f);
        camera.transform.LookAt(new Vector3(-.85f, 1.1f, 0));
        camera.clearFlags = CameraClearFlags.SolidColor;
        camera.backgroundColor = new Color(.05f, .12f, .16f);
        camera.depth = 50;
        var light = new GameObject("Studio sunlight").AddComponent<Light>();
        light.transform.SetParent(root.transform);
        light.type = LightType.Directional;
        light.transform.rotation = Quaternion.Euler(50, -32, 0);
        light.intensity = 1.3f;
        Undo.RegisterCreatedObjectUndo(root.gameObject, "Create Studio story preview");
        Selection.activeObject = root.gameObject;
        Debug.Log("STUDIO_VERIFIED " + count + " scene(s), " + assets.Count + " imported assets, " + models + " model instance(s)");
    }
}
