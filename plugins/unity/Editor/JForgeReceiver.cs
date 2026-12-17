// jForge live link for Unity (2021.3+). Put this file in any Editor folder of your project.
//
// A small HTTP server on 127.0.0.1 that lets the jForge app send assets into the open project.
// Every import needs the pairing token shown in Window > jForge Link.
//
//   GET  /ping    -> {"ok": true, "name": "jforge-unity", "auth": bool}
//   POST /import  -> body is a zip: <Asset>/<Asset>[_LODn].glb and <Asset>/<Asset>.jforge.json
//
// Files land in Assets/jForge/<Asset>/. Unity needs a glTF importer for .glb files: install
// glTFast (Package Manager > Add package by name > com.unity.cloud.gltfast). With it, the link
// also builds Assets/jForge/<Asset>/<Asset>.prefab with a LODGroup. A new send overwrites the
// files and the prefab, so prefab instances in your scenes update in place (live sync).

using System;
using System.Collections.Concurrent;
using System.Collections.Generic;
using System.IO;
using System.IO.Compression;
using System.Net;
using System.Net.Sockets;
using System.Security.Cryptography;
using System.Text;
using System.Threading;
using UnityEditor;
using UnityEngine;

namespace JForge
{
    [InitializeOnLoad]
    public static class JForgeReceiver
    {
        public const string Name = "jforge-unity";
        public const int DefaultPort = 47655;
        const int MaxBody = 256 * 1024 * 1024;
        const string Root = "Assets/jForge";

        static TcpListener listener;
        static Thread thread;
        static volatile bool running;
        static string token = "";
        static readonly ConcurrentQueue<byte[]> jobs = new ConcurrentQueue<byte[]>();

        public static string Status = "Stopped";
        public static string Last = "";
        static bool noImporter;

        public static int Port
        {
            get => EditorPrefs.GetInt(Key("port"), DefaultPort);
            set => EditorPrefs.SetInt(Key("port"), value);
        }
        public static bool AutoStart
        {
            get => EditorPrefs.GetBool(Key("autostart"), true);
            set => EditorPrefs.SetBool(Key("autostart"), value);
        }
        public static string Token
        {
            get
            {
                var t = EditorPrefs.GetString(Key("token"), "");
                if (string.IsNullOrEmpty(t))
                {
                    t = NewToken();
                    EditorPrefs.SetString(Key("token"), t);
                }
                return t;
            }
        }
        public static bool Running => running;

        // EditorPrefs are per user, not per project: key them by project so two open projects
        // can each have their own port and token.
        static string prefix;
        static string Key(string k)
        {
            if (prefix == null)
            {
                using (var md5 = MD5.Create())
                {
                    var h = md5.ComputeHash(Encoding.UTF8.GetBytes(Application.dataPath));
                    prefix = "jForge." + BitConverter.ToString(h, 0, 6).Replace("-", "") + ".";
                }
            }
            return prefix + k;
        }

        static JForgeReceiver()
        {
            EditorApplication.update += Pump;
            AssemblyReloadEvents.beforeAssemblyReload += Stop;
            EditorApplication.quitting += Stop;
            if (AutoStart) EditorApplication.delayCall += Start;
        }

        public static string NewToken()
        {
            const string chars = "abcdefghijkmnpqrstuvwxyz23456789";
            var b = new byte[12];
            using (var rng = RandomNumberGenerator.Create()) rng.GetBytes(b);
            var sb = new StringBuilder();
            foreach (var x in b) sb.Append(chars[x % chars.Length]);
            return sb.ToString();
        }

        public static void ResetToken()
        {
            EditorPrefs.SetString(Key("token"), NewToken());
            token = Token;
        }

        public static void Start()
        {
            Stop();
            token = Token;
            try
            {
                listener = new TcpListener(IPAddress.Loopback, Port);
                listener.Start();
            }
            catch (Exception e)
            {
                listener = null;
                Status = "Could not listen on port " + Port + ": " + e.Message;
                return;
            }
            running = true;
            Status = "Listening on port " + Port;
            thread = new Thread(Loop) { IsBackground = true, Name = "jForge link" };
            thread.Start();
        }

        public static void Stop()
        {
            running = false;
            try { listener?.Stop(); } catch { /* already closed */ }
            listener = null;
            thread = null;
            Status = "Stopped";
        }

        static void Loop()
        {
            var l = listener;
            while (running && l != null)
            {
                TcpClient c;
                try { c = l.AcceptTcpClient(); }
                catch { break; }
                ThreadPool.QueueUserWorkItem(_ => Serve(c));
            }
        }

        static bool Authed(string t)
        {
            if (string.IsNullOrEmpty(token) || t == null) return false;
            var a = Encoding.UTF8.GetBytes(t);
            var b = Encoding.UTF8.GetBytes(token);
            if (a.Length != b.Length) return false;
            int d = 0;
            for (int i = 0; i < a.Length; i++) d |= a[i] ^ b[i];
            return d == 0;
        }

        static void Serve(TcpClient c)
        {
            using (c)
            {
                try
                {
                    c.ReceiveTimeout = 15000;
                    var s = c.GetStream();
                    // Request line and headers, up to the blank line.
                    var head = new List<byte>();
                    while (head.Count < 16384)
                    {
                        int b = s.ReadByte();
                        if (b < 0) return;
                        head.Add((byte)b);
                        int n = head.Count;
                        if (n >= 4 && head[n - 4] == 13 && head[n - 3] == 10 && head[n - 2] == 13 && head[n - 1] == 10) break;
                    }
                    var lines = Encoding.ASCII.GetString(head.ToArray()).Split(new[] { "\r\n" }, StringSplitOptions.None);
                    var first = lines[0].Split(' ');
                    if (first.Length < 2) return;
                    string method = first[0], path = first[1].Split('?')[0];
                    var headers = new Dictionary<string, string>(StringComparer.OrdinalIgnoreCase);
                    for (int i = 1; i < lines.Length; i++)
                    {
                        int k = lines[i].IndexOf(':');
                        if (k > 0) headers[lines[i].Substring(0, k).Trim()] = lines[i].Substring(k + 1).Trim();
                    }
                    headers.TryGetValue("X-JForge-Token", out var tok);
                    if (method == "OPTIONS") { Reply(s, 204, null); return; }
                    if (method == "GET" && path == "/ping")
                    {
                        Reply(s, 200, "{\"ok\":true,\"name\":\"" + Name + "\",\"version\":1,\"auth\":" + (Authed(tok) ? "true" : "false") + "}");
                        return;
                    }
                    if (method != "POST" || path != "/import") { Reply(s, 404, "{\"ok\":false,\"error\":\"not found\"}"); return; }
                    headers.TryGetValue("Content-Length", out var lenS);
                    int.TryParse(lenS, out var len);
                    if (len <= 0 || len > MaxBody) { Reply(s, 413, "{\"ok\":false,\"error\":\"empty or too large\"}"); return; }
                    if (!Authed(tok))
                    {
                        // Drain without keeping it, so the client gets the error instead of a broken pipe.
                        var junk = new byte[65536];
                        for (int left = len; left > 0;)
                        {
                            int r = s.Read(junk, 0, Math.Min(left, junk.Length));
                            if (r <= 0) break;
                            left -= r;
                        }
                        Reply(s, 401, "{\"ok\":false,\"error\":\"wrong or missing pairing token\"}");
                        return;
                    }
                    var body = new byte[len];
                    int got = 0;
                    while (got < len)
                    {
                        int r = s.Read(body, got, len - got);
                        if (r <= 0) return;
                        got += r;
                    }
                    string err = CheckZip(body, out var names);
                    if (err != null) { Reply(s, 400, "{\"ok\":false,\"error\":\"" + Esc(err) + "\"}"); return; }
                    // The AssetDatabase may only be used on the main thread: Pump does the import.
                    jobs.Enqueue(body);
                    Reply(s, 200, "{\"ok\":true,\"assets\":[\"" + string.Join("\",\"", names.ConvertAll(Esc)) + "\"]}");
                }
                catch (Exception e)
                {
                    Debug.LogWarning("jForge link: " + e.Message);
                }
            }
        }

        static string Esc(string s) => s.Replace("\\", "\\\\").Replace("\"", "\\\"");

        static void Reply(Stream s, int code, string json)
        {
            var body = json == null ? new byte[0] : Encoding.UTF8.GetBytes(json);
            string reason = code == 200 ? "OK" : code == 204 ? "No Content" : code == 401 ? "Unauthorized" : code == 404 ? "Not Found" : code == 413 ? "Payload Too Large" : "Bad Request";
            var h = "HTTP/1.1 " + code + " " + reason + "\r\n" +
                    "Access-Control-Allow-Origin: *\r\n" +
                    "Access-Control-Allow-Methods: GET, POST, OPTIONS\r\n" +
                    "Access-Control-Allow-Headers: Content-Type, X-JForge-Token\r\n" +
                    "Access-Control-Allow-Private-Network: true\r\n" +
                    "Access-Control-Max-Age: 600\r\n" +
                    "Content-Type: application/json\r\n" +
                    "Content-Length: " + body.Length + "\r\n" +
                    "Connection: close\r\n\r\n";
            var hb = Encoding.ASCII.GetBytes(h);
            s.Write(hb, 0, hb.Length);
            if (body.Length > 0) s.Write(body, 0, body.Length);
            s.Flush();
        }

        static string CheckZip(byte[] data, out List<string> names)
        {
            names = new List<string>();
            try
            {
                using (var z = new ZipArchive(new MemoryStream(data), ZipArchiveMode.Read))
                {
                    foreach (var e in z.Entries)
                    {
                        var p = e.FullName;
                        if (p.StartsWith("/") || p.Contains("\\") || p.Contains(":") || Array.IndexOf(p.Split('/'), "..") >= 0)
                            return "bad path in zip: " + p;
                        var lower = p.ToLowerInvariant();
                        if (!(lower.EndsWith(".glb") || lower.EndsWith(".json") || lower.EndsWith(".png") || lower.EndsWith(".jpg")))
                            return "unexpected file in zip: " + p;
                        var top = p.Split('/')[0];
                        if (!names.Contains(top)) names.Add(top);
                    }
                }
            }
            catch (Exception e)
            {
                return "not a zip: " + e.Message;
            }
            return null;
        }

        static void Pump()
        {
            while (jobs.TryDequeue(out var data))
            {
                while (jobs.TryDequeue(out var newer)) data = newer; // live sync: only the latest matters
                try
                {
                    noImporter = false;
                    var names = Import(data);
                    Last = "Received " + string.Join(", ", names) +
                           (noImporter ? ". Files saved, but Unity has no glTF importer: install com.unity.cloud.gltfast to get a prefab." : "");
                }
                catch (Exception e)
                {
                    Last = "Import failed: " + e.Message;
                    Debug.LogError("jForge link: " + Last);
                }
            }
        }

        [Serializable]
        class Meta
        {
            public string name;
            public string[] files;
            public float[] screen;
            public float height;
        }

        static List<string> Import(byte[] data)
        {
            var assets = new List<string>();
            var written = new Dictionary<string, List<string>>();
            using (var z = new ZipArchive(new MemoryStream(data), ZipArchiveMode.Read))
            {
                foreach (var e in z.Entries)
                {
                    if (string.IsNullOrEmpty(e.Name)) continue;
                    var top = e.FullName.Split('/')[0];
                    var dest = Root + "/" + e.FullName;
                    if (!written.ContainsKey(top)) RemoveStaleGlbs(Root + "/" + top, z, top);
                    Directory.CreateDirectory(Path.GetDirectoryName(dest));
                    using (var src = e.Open())
                    using (var dst = File.Create(dest)) src.CopyTo(dst);
                    if (!written.ContainsKey(top)) written[top] = new List<string>();
                    written[top].Add(dest);
                }
            }
            AssetDatabase.Refresh(ImportAssetOptions.ForceUpdate);
            foreach (var kv in written)
            {
                var asset = kv.Key;
                var dir = Root + "/" + asset;
                Meta meta = null;
                var mp = dir + "/" + asset + ".jforge.json";
                if (File.Exists(mp)) meta = JsonUtility.FromJson<Meta>(File.ReadAllText(mp));
                var files = meta?.files != null && meta.files.Length > 0 ? meta.files : kv.Value.FindAll(p => p.EndsWith(".glb")).ConvertAll(p => Path.GetFileName(p)).ToArray();
                BuildPrefab(asset, dir, files, meta?.screen);
                assets.Add(asset);
            }
            return assets;
        }

        /// A resend with fewer LODs, or 1 instead of several, must not leave old .glb files behind.
        static void RemoveStaleGlbs(string dir, ZipArchive z, string top)
        {
            if (!Directory.Exists(dir)) return;
            foreach (var f in Directory.GetFiles(dir, "*.glb"))
            {
                var name = Path.GetFileName(f);
                if (z.GetEntry(top + "/" + name) == null) AssetDatabase.DeleteAsset(dir + "/" + name);
            }
        }

        static void BuildPrefab(string asset, string dir, string[] files, float[] screen)
        {
            var lods = new List<GameObject>();
            foreach (var f in files)
            {
                var go = AssetDatabase.LoadAssetAtPath<GameObject>(dir + "/" + f);
                if (go == null)
                {
                    noImporter = true;
                    Debug.LogWarning("jForge link: no glTF importer for " + f + ". Install com.unity.cloud.gltfast to get a prefab.");
                    return;
                }
                lods.Add(go);
            }
            if (lods.Count == 0) return;
            var root = new GameObject(asset);
            try
            {
                var levels = new List<LOD>();
                for (int i = 0; i < lods.Count; i++)
                {
                    var inst = (GameObject)UnityEngine.Object.Instantiate(lods[i], root.transform);
                    inst.name = lods.Count > 1 ? asset + "_LOD" + i : asset;
                    var rs = inst.GetComponentsInChildren<Renderer>();
                    // jForge's screen sizes are fractions of the viewport height, like LODGroup's.
                    float h = screen != null && i < screen.Length ? screen[i] : (i + 1 < lods.Count ? 0.5f / (i + 1) : 0.01f);
                    if (i == lods.Count - 1) h = Mathf.Min(h, 0.01f);
                    if (i > 0) h = Mathf.Min(h, levels[i - 1].screenRelativeTransitionHeight * 0.95f);
                    levels.Add(new LOD(h, rs));
                }
                if (lods.Count > 1)
                {
                    var g = root.AddComponent<LODGroup>();
                    g.SetLODs(levels.ToArray());
                    g.RecalculateBounds();
                }
                PrefabUtility.SaveAsPrefabAsset(root, dir + "/" + asset + ".prefab");
            }
            finally
            {
                UnityEngine.Object.DestroyImmediate(root);
            }
        }
    }

    public class JForgeWindow : EditorWindow
    {
        [MenuItem("Window/jForge Link")]
        static void Open() => GetWindow<JForgeWindow>("jForge Link");

        void OnInspectorUpdate() => Repaint();

        void OnGUI()
        {
            EditorGUILayout.LabelField(JForgeReceiver.Status, EditorStyles.boldLabel);
            if (GUILayout.Button(JForgeReceiver.Running ? "Stop" : "Start"))
            {
                if (JForgeReceiver.Running) JForgeReceiver.Stop(); else JForgeReceiver.Start();
            }
            EditorGUILayout.Space();
            EditorGUILayout.LabelField("Pairing token");
            EditorGUILayout.BeginHorizontal();
            EditorGUILayout.SelectableLabel(JForgeReceiver.Token, EditorStyles.textField, GUILayout.Height(EditorGUIUtility.singleLineHeight));
            if (GUILayout.Button("Copy", GUILayout.Width(50))) EditorGUIUtility.systemCopyBuffer = JForgeReceiver.Token;
            EditorGUILayout.EndHorizontal();
            if (GUILayout.Button("New token")) JForgeReceiver.ResetToken();
            EditorGUILayout.Space();
            int port = EditorGUILayout.IntField("Port", JForgeReceiver.Port);
            if (port != JForgeReceiver.Port && port > 1023 && port < 65536)
            {
                JForgeReceiver.Port = port;
                if (JForgeReceiver.Running) JForgeReceiver.Start();
            }
            JForgeReceiver.AutoStart = EditorGUILayout.Toggle("Start with the editor", JForgeReceiver.AutoStart);
            if (!string.IsNullOrEmpty(JForgeReceiver.Last)) EditorGUILayout.HelpBox(JForgeReceiver.Last, MessageType.Info);
        }
    }
}
