// Optional Unity 6 editor helper. Place in Assets/Editor, then use the menu
// during Play mode. The selected object, scene, prefabs and files stay intact.
using System;
using System.Collections.Generic;
using System.Globalization;
using System.IO;
using System.Security.Cryptography;
using System.Text;
using System.Text.RegularExpressions;
using UnityEditor;
using UnityEngine;
using UnityEngine.SceneManagement;

namespace LocalGameStudio
{
    public static class StudioCapture
    {
        [Serializable] class Field { public string key = "", type = ""; }
        [Serializable] class Kit
        {
            public string format = "", id = "", engine = "", scene = "";
            public Field[] fields = Array.Empty<Field>();
        }
        [Serializable] class Reading { public string key, value; }
        [Serializable] class Report
        {
            public string format = "studio-scene-report-1", engine = "unity", source = "runtime";
            public string request, scene, capture, sha256;
            public Reading[] values;
        }
        const string Menu = "Studio/Capture for Studio...";
        const string CameraMenu = "Studio/Capture Main Camera for Studio...";
        const int Limit = 8 * 1024 * 1024;
        static Report pending;
        static string target;
        static double deadline;

        [MenuItem(Menu, true)]
        static bool Ready() => EditorApplication.isPlaying && pending == null;

        [MenuItem(CameraMenu, true)]
        static bool CameraReady() => Ready();

        [MenuItem(Menu)]
        public static void Capture() => ChooseRequest(false);

        [MenuItem(CameraMenu)]
        public static void CaptureMainCamera() => ChooseRequest(true);

        static void ChooseRequest(bool cameraOnly)
        {
            if (!Ready()) return;
            string file = EditorUtility.OpenFilePanel("Choose request.json in the extracted kit", "", "json");
            CaptureRequest(file, cameraOnly);
        }

        // Keep collection separate from the interactive file picker. A
        // batch editor can exercise the same validations without a dialog.
        internal static void CaptureRequest(string file, bool cameraOnly)
        {
            if (!Ready() || String.IsNullOrEmpty(file)) return;
            try
            {
                if (new FileInfo(file).Length > 131072 || Path.GetFileName(file) != "request.json")
                    throw new InvalidDataException("Choose request.json in the extracted kit.");
                var kit = JsonUtility.FromJson<Kit>(File.ReadAllText(file));
                var scene = SceneManager.GetActiveScene();
                if (kit == null || kit.format != "studio-scene-kit-1" || kit.engine != "unity" ||
                    !Regex.IsMatch(kit.id ?? "", @"\A[a-f0-9]{64}\z") || String.IsNullOrEmpty(scene.path) ||
                    kit.scene != scene.path || kit.fields == null || kit.fields.Length > 32)
                    throw new InvalidDataException("Open the requested Unity scene in Play mode.");
                Camera offscreen = cameraOnly ? SceneCamera(scene) : null;
                var readings = new List<Reading>();
                var keys = new HashSet<string>();
                var obj = Selection.activeGameObject;
                foreach (var field in kit.fields)
                {
                    if (field == null || !Regex.IsMatch(field.key ?? "", @"\A[a-z][a-z0-9_]{0,47}\z") ||
                        !keys.Add(field.key)) throw new InvalidDataException("Invalid requested field.");
                    if (obj == null || obj.scene != scene)
                        throw new InvalidOperationException("Select the object with the requested script fields in the active scene.");
                    readings.Add(new Reading { key = field.key, value = Read(obj, field) });
                }
                string directory = Path.Combine(Path.GetDirectoryName(file), "Return-" + Guid.NewGuid().ToString("N"));
                Directory.CreateDirectory(directory);
                target = Path.Combine(directory, "capture.png");
                pending = new Report {
                    request = kit.id, scene = scene.path, values = readings.ToArray(),
                    capture = cameraOnly ? "camera" : "game-view"
                };
                deadline = EditorApplication.timeSinceStartup + 20;
                EditorApplication.update += Collect;
                if (cameraOnly) CaptureCamera(offscreen);
                else ScreenCapture.CaptureScreenshot(target);
            }
            catch (Exception e) { Stop(e.Message); }
        }

        static Camera SceneCamera(Scene scene)
        {
            if (UnityEngine.Rendering.GraphicsSettings.currentRenderPipeline != null)
                throw new InvalidOperationException("Main Camera capture requires the Built-in Render Pipeline. Use Capture for Studio for the full Game view.");
            Camera result = null;
            foreach (var camera in Camera.allCameras)
            {
                if (camera.gameObject.scene != scene || !camera.isActiveAndEnabled ||
                    camera.cameraType != CameraType.Game || !camera.CompareTag("MainCamera")) continue;
                if (result != null) throw new InvalidOperationException("More than one MainCamera is active in this scene.");
                result = camera;
            }
            if (result == null) throw new InvalidOperationException("Enable one camera tagged MainCamera in this scene.");
            return result;
        }

        // Explicit camera pass only. Game view overlays and other cameras
        // are excluded. Restore both render targets, even if encoding fails.
        static void CaptureCamera(Camera camera)
        {
            int width = Screen.width, height = Screen.height;
            if (width < 1 || height < 1 || width > 4096 || height > 4096)
                throw new InvalidOperationException("Choose a Game view resolution up to 4096 pixels per side.");
            var original = camera.targetTexture;
            var active = RenderTexture.active;
            var frame = RenderTexture.GetTemporary(width, height, 24, RenderTextureFormat.ARGB32);
            Texture2D pixels = null;
            try
            {
                camera.targetTexture = frame;
                camera.Render();
                RenderTexture.active = frame;
                pixels = new Texture2D(width, height, TextureFormat.RGB24, false);
                pixels.ReadPixels(new Rect(0, 0, width, height), 0, 0);
                var png = pixels.EncodeToPNG();
                if (png.Length > Limit) throw new InvalidDataException("Reduce the capture resolution.");
                using (var stream = new FileStream(target, FileMode.CreateNew, FileAccess.Write))
                    stream.Write(png, 0, png.Length);
            }
            finally
            {
                camera.targetTexture = original;
                RenderTexture.active = active;
                RenderTexture.ReleaseTemporary(frame);
                if (pixels != null) UnityEngine.Object.DestroyImmediate(pixels);
            }
        }

        static string Read(GameObject obj, Field field)
        {
            string result = null;
            foreach (var script in obj.GetComponents<MonoBehaviour>())
            {
                if (script == null) continue;
                using (var serialized = new SerializedObject(script))
                {
                    var prop = serialized.FindProperty(field.key);
                    if (prop == null) continue;
                    if (result != null) throw new InvalidOperationException("Ambiguous field: " + field.key);
                    switch (prop.propertyType)
                    {
                        case SerializedPropertyType.Integer when field.type == "number" || field.type == "ms":
                            result = prop.longValue.ToString(CultureInfo.InvariantCulture);
                            break;
                        case SerializedPropertyType.Float when field.type == "number" || field.type == "ms":
                            result = prop.doubleValue.ToString("R", CultureInfo.InvariantCulture);
                            break;
                        case SerializedPropertyType.String when field.type == "text" || field.type == "colour":
                            result = prop.stringValue;
                            break;
                        case SerializedPropertyType.Color when field.type == "colour":
                            result = "#" + ColorUtility.ToHtmlStringRGB(prop.colorValue);
                            break;
                        default: throw new InvalidOperationException("Check the field type: " + field.key);
                    }
                }
            }
            if (String.IsNullOrWhiteSpace(result) || result.Length > 500)
                throw new InvalidOperationException("Expected a serialized script field named " + field.key);
            return result;
        }

        static void Collect()
        {
            try
            {
                if (!EditorApplication.isPlaying || EditorApplication.timeSinceStartup > deadline ||
                    SceneManager.GetActiveScene().path != pending.scene)
                    throw new InvalidOperationException("Stay in the requested Game view until capture finishes.");
                if (!File.Exists(target)) return;
                var size = new FileInfo(target).Length;
                if (size > Limit) throw new InvalidDataException("Reduce Game view resolution to keep the PNG under 8 MiB.");
                if (size < 57) return;
                byte[] png;
                try { png = File.ReadAllBytes(target); }
                catch (IOException) { return; }
                if (png.Length < 57 || Encoding.ASCII.GetString(png, png.Length - 8, 4) != "IEND") return;
                using (var sha = SHA256.Create())
                    pending.sha256 = BitConverter.ToString(sha.ComputeHash(png)).Replace("-", "").ToLowerInvariant();
                var output = Path.Combine(Path.GetDirectoryName(target), "report.json");
                using (var stream = new FileStream(output, FileMode.CreateNew, FileAccess.Write))
                using (var writer = new StreamWriter(stream, new UTF8Encoding(false)))
                    writer.WriteLine(JsonUtility.ToJson(pending, true));
                Debug.Log("Studio capture ready. Select report.json and capture.png together in " + Path.GetDirectoryName(target));
                Stop();
            }
            catch (Exception e) { Stop(e.Message); }
        }

        static void Stop(string error = null)
        {
            EditorApplication.update -= Collect;
            pending = null;
            if (error != null) Debug.LogError("Studio capture: " + error);
        }
    }
}
