# jForge live link for Unreal Engine 5.1+ (Python Editor Script Plugin).
#
# A small HTTP server on 127.0.0.1 that lets the jForge app send assets into the open project.
# Run it from Tools > Execute Python Script (or add it to Project Settings > Python > Startup
# Scripts). The pairing token is printed to the Output Log and kept in
# <Project>/Saved/jForge/token.txt.
#
#   GET  /ping    -> {"ok": true, "name": "jforge-unreal", "auth": bool}
#   POST /import  -> body is a zip: <Asset>/<Asset>[_LODn].glb and <Asset>/<Asset>.jforge.json
#
# jForge sends each LOD as one mesh (bark and leaves as material slots). The link imports them
# into /Game/jForge/<Asset>/ and makes LOD1+ the LODs of the LOD0 static mesh, with jForge's
# screen sizes. A new send re-imports over the same assets, so placed actors update (live sync).
#
# Running the script again restarts the link. To stop it, or to get a new token, run in the
# Python console:  import _jforge_link_state as j; j.stop()   or   j.start(renew_token=True)

import io
import json
import os
import queue
import secrets
import shutil
import sys
import tempfile
import threading
import types
import zipfile
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer

import unreal

NAME = "jforge-unreal"
PORT = int(os.environ.get("JFORGE_UNREAL_PORT", "47656"))
MAX_BODY = 256 * 1024 * 1024
DEST = "/Game/jForge"

# Execute Python Script reruns this file as a fresh __main__: keep the running server in a
# module that outlives reruns, so running the script again restarts it instead of failing.
_shared = sys.modules.setdefault("_jforge_link_state", types.ModuleType("_jforge_link_state"))
if not hasattr(_shared, "state"):
    _shared.state = {"server": None, "tick": None, "token": ""}
    _shared.jobs = queue.Queue()
_state = _shared.state
_jobs = _shared.jobs


def _log(msg):
    unreal.log("jForge link: " + msg)


def _token_path():
    return os.path.join(unreal.Paths.project_saved_dir(), "jForge", "token.txt")


def _load_token(renew=False):
    p = _token_path()
    t = ""
    if not renew and os.path.exists(p):
        with open(p, encoding="utf-8") as f:
            t = f.read().strip()
    if not t:
        chars = "abcdefghijkmnpqrstuvwxyz23456789"
        t = "".join(secrets.choice(chars) for _ in range(12))
        os.makedirs(os.path.dirname(p), exist_ok=True)
        with open(p, "w", encoding="utf-8") as f:
            f.write(t)
    return t


def _authed(headers):
    t = headers.get("X-JForge-Token", "")
    tok = _state["token"]
    return bool(tok) and secrets.compare_digest(t.encode(), tok.encode())


def _check_zip(data):
    with zipfile.ZipFile(io.BytesIO(data)) as z:
        names = set()
        for i in z.infolist():
            p = i.filename
            if p.startswith("/") or ".." in p.split("/") or "\\" in p or ":" in p:
                raise ValueError("bad path in zip: " + p)
            if not p.lower().endswith((".glb", ".json", ".png", ".jpg")):
                raise ValueError("unexpected file in zip: " + p)
            names.add(p.split("/")[0])
        return sorted(names)


class _Handler(BaseHTTPRequestHandler):
    def log_message(self, *args):
        pass

    def _send(self, code, data=None):
        body = json.dumps(data).encode() if data is not None else b""
        self.send_response(code)
        self.send_header("Access-Control-Allow-Origin", "*")
        self.send_header("Access-Control-Allow-Methods", "GET, POST, OPTIONS")
        self.send_header("Access-Control-Allow-Headers", "Content-Type, X-JForge-Token")
        self.send_header("Access-Control-Allow-Private-Network", "true")
        self.send_header("Access-Control-Max-Age", "600")
        self.send_header("Content-Type", "application/json")
        self.send_header("Content-Length", str(len(body)))
        self.end_headers()
        if body:
            self.wfile.write(body)

    def do_OPTIONS(self):
        self._send(204)

    def do_GET(self):
        if self.path.split("?")[0] == "/ping":
            self._send(200, {"ok": True, "name": NAME, "version": 1, "auth": _authed(self.headers)})
        else:
            self._send(404, {"ok": False, "error": "not found"})

    def do_POST(self):
        if self.path.split("?")[0] != "/import":
            return self._send(404, {"ok": False, "error": "not found"})
        try:
            n = int(self.headers.get("Content-Length", "0") or 0)
        except ValueError:
            n = -1
        if n <= 0 or n > MAX_BODY:
            self.close_connection = True
            return self._send(413 if n > 0 else 400, {"ok": False, "error": "empty or too large"})
        if not _authed(self.headers):
            left = n  # drain without keeping it, so the client gets the error, not a broken pipe
            while left > 0:
                b = self.rfile.read(min(left, 65536))
                if not b:
                    break
                left -= len(b)
            self.close_connection = True
            return self._send(401, {"ok": False, "error": "wrong or missing pairing token"})
        data = self.rfile.read(n)
        try:
            names = _check_zip(data)
        except Exception as e:  # noqa: BLE001
            return self._send(400, {"ok": False, "error": str(e)})
        _jobs.put(data)  # the editor may only be touched on the game thread: _tick imports
        self._send(200, {"ok": True, "assets": names})


def _tick(_dt):
    while not _jobs.empty():
        data = _jobs.get()
        while not _jobs.empty():  # live sync: only the newest send matters
            data = _jobs.get()
        try:
            _log("received " + ", ".join(import_zip(data)))
        except Exception as e:  # noqa: BLE001
            unreal.log_error("jForge link: import failed: %s" % e)


def _import_file(path, dest_path, name):
    t = unreal.AssetImportTask()
    t.filename = path
    t.destination_path = dest_path
    t.destination_name = name
    t.automated = True
    t.replace_existing = True
    t.save = True
    unreal.AssetToolsHelpers.get_asset_tools().import_asset_tasks([t])
    out = []
    for p in t.imported_object_paths or []:
        a = unreal.load_asset(p)
        if isinstance(a, unreal.StaticMesh):
            out.append(a)
    if not out:
        # Interchange may not report the paths: look in the folder instead, preferring our name
        found = []
        for p in unreal.EditorAssetLibrary.list_assets(dest_path, recursive=False):
            a = unreal.load_asset(p)
            if isinstance(a, unreal.StaticMesh):
                found.append(a)
        named = [a for a in found if a.get_name() == name]
        out = named or found
    return out


def _reduction_types():
    # UE 5.1+: StaticMeshReductionOptions; older editor-scripting names as a fallback
    for o, st in (("StaticMeshReductionOptions", "StaticMeshReductionSettings"), ("EditorScriptingMeshReductionOptions", "EditorScriptingMeshReductionSettings")):
        if hasattr(unreal, o) and hasattr(unreal, st):
            return getattr(unreal, o), getattr(unreal, st)
    return None, None


def _set_lods(base, lods, screen):
    sub = unreal.get_editor_subsystem(unreal.StaticMeshEditorSubsystem)
    n = len(lods) + 1
    sizes = [1.0] + [float(x) for x in (screen or [])]
    Opts, Sett = _reduction_types()
    made = False
    if Opts is not None and len(sizes) >= n:
        # Make exactly n LOD slots with jForge's screen sizes, then put jForge's meshes in them
        # (set_lod_from_static_mesh keeps each slot's screen size).
        try:
            opts = Opts()
            opts.auto_compute_lod_screen_size = False
            settings = []
            for x in sizes[:n]:
                st = Sett()
                st.percent_triangles = 1.0
                st.screen_size = x
                settings.append(st)
            opts.reduction_settings = settings
            made = sub.set_lods_with_notification(base, opts, False) == n
        except Exception as e:  # noqa: BLE001
            unreal.log_warning("jForge link: could not set LOD screen sizes, Unreal computes them: %s" % e)
    if not made:
        try:
            sub.remove_lods(base)  # so fewer LODs than last time does not keep stale ones
        except Exception:  # noqa: BLE001
            pass
    for i, m in enumerate(lods, start=1):
        sub.set_lod_from_static_mesh(base, i, m, 0, True)
    unreal.EditorAssetLibrary.save_loaded_asset(base)


def import_zip(data):
    names = []
    tmp = tempfile.mkdtemp(prefix="jforge_")
    try:
        with zipfile.ZipFile(io.BytesIO(data)) as z:
            z.extractall(tmp)
        for asset in sorted(os.listdir(tmp)):
            d = os.path.join(tmp, asset)
            if not os.path.isdir(d):
                continue
            meta = {}
            mp = os.path.join(d, asset + ".jforge.json")
            if os.path.exists(mp):
                with open(mp, encoding="utf-8") as f:
                    meta = json.load(f)
            files = [os.path.basename(str(x)) for x in (meta.get("files") or [])]
            files = [x for x in files if x.lower().endswith(".glb") and os.path.isfile(os.path.join(d, x))]
            files = files or sorted(x for x in os.listdir(d) if x.lower().endswith(".glb"))
            base_dir = "%s/%s" % (DEST, asset)
            meshes = []
            for i, fn in enumerate(files):
                sub_dir = base_dir if i == 0 else "%s/LODs/LOD%d" % (base_dir, i)
                got = _import_file(os.path.join(d, fn), sub_dir, "SM_" + asset + ("" if i == 0 else "_LOD%d" % i))
                meshes.append(got)
            if len(meshes) > 1 and all(len(m) == 1 for m in meshes):
                _set_lods(meshes[0][0], [m[0] for m in meshes[1:]], meta.get("screen"))
            elif len(meshes) > 1:
                unreal.log_warning("jForge link: %s LODs came in as several meshes, left them in %s/LODs" % (asset, base_dir))
            names.append(asset)
    finally:
        shutil.rmtree(tmp, ignore_errors=True)
    return names


def start(port=PORT, renew_token=False):
    stop()
    _state["token"] = _load_token(renew_token)
    try:
        srv = ThreadingHTTPServer(("127.0.0.1", port), _Handler)
    except OSError as e:
        unreal.log_error("jForge link: could not listen on port %d (%s). Is another editor using it?" % (port, e))
        return
    srv.daemon_threads = True
    threading.Thread(target=srv.serve_forever, name="jforge-link", daemon=True).start()
    _state["server"] = srv
    _state["tick"] = unreal.register_slate_post_tick_callback(_tick)
    _log("listening on 127.0.0.1:%d, pairing token: %s" % (port, _state["token"]))


def stop():
    srv = _state.get("server")
    if srv:
        srv.shutdown()
        srv.server_close()
    if _state.get("tick") is not None:
        unreal.unregister_slate_post_tick_callback(_state["tick"])
    _state.update(server=None, tick=None)


_shared.start = start
_shared.stop = stop

if __name__ == "__main__":
    start()
