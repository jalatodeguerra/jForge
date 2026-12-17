# jForge live link for Blender (4.0+)
#
# A tiny HTTP server on 127.0.0.1 that lets the jForge app send assets straight into the open
# .blend file. Every import needs the pairing token shown in the jForge panel (3D View > N panel).
#
#   GET  /ping    -> {"ok": true, "name": "jforge-blender", "auth": bool}
#   POST /import  -> body is a zip: <Asset>/<Asset>[_LODn].glb and <Asset>/<Asset>.jforge.json
#
# Each asset lives under an empty named "jForge <Asset>" in a collection of the same name. A new
# send replaces the meshes under it and keeps the empty, so its place in the scene survives live
# sync. LOD1+ go to a hidden child collection.

bl_info = {
    "name": "jForge live link",
    "author": "jForge",
    "version": (1, 0, 0),
    "blender": (4, 0, 0),
    "location": "3D View > Sidebar > jForge",
    "description": "Receive vegetation and rocks from the jForge app (live sync)",
    "category": "Import-Export",
}

import io
import json
import os
import queue
import secrets
import shutil
import tempfile
import threading
import zipfile
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer

import bpy

DEFAULT_PORT = 47654
MAX_BODY = 256 * 1024 * 1024
NAME = "jforge-blender"

_server = None
_thread = None
_jobs: "queue.Queue[bytes]" = queue.Queue()
_status = {"listening": False, "error": "", "last": ""}


def _prefs():
    return bpy.context.preferences.addons[__name__].preferences


def _new_token():
    chars = "abcdefghijkmnpqrstuvwxyz23456789"
    return "".join(secrets.choice(chars) for _ in range(12))


class _Handler(BaseHTTPRequestHandler):
    token = ""

    def log_message(self, *args):  # keep the console quiet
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
            # drain without keeping it, so the client gets the error instead of a broken pipe
            _drain(self.rfile, n)
            self.close_connection = True
            return self._send(401, {"ok": False, "error": "wrong or missing pairing token"})
        data = self.rfile.read(n)
        try:
            names = _check_zip(data)
        except Exception as e:  # noqa: BLE001
            return self._send(400, {"ok": False, "error": str(e)})
        # Blender data may only be touched on the main thread: the timer below does the import
        _jobs.put(data)
        self._send(200, {"ok": True, "assets": names})


def _drain(f, n):
    while n > 0:
        b = f.read(min(n, 65536))
        if not b:
            break
        n -= len(b)


def _authed(headers):
    t = headers.get("X-JForge-Token", "")
    return bool(_Handler.token) and secrets.compare_digest(t.encode(), _Handler.token.encode())


def _check_zip(data: bytes):
    with zipfile.ZipFile(io.BytesIO(data)) as z:
        names = set()
        for i in z.infolist():
            p = i.filename
            if p.startswith("/") or ".." in p.split("/") or "\\" in p:
                raise ValueError("bad path in zip: " + p)
            if not p.lower().endswith((".glb", ".json", ".png", ".jpg")):
                raise ValueError("unexpected file in zip: " + p)
            names.add(p.split("/")[0])
        return sorted(names)


def start():
    global _server, _thread
    stop()
    p = _prefs()
    if not p.token:
        p.token = _new_token()
    _Handler.token = p.token
    try:
        _server = ThreadingHTTPServer(("127.0.0.1", int(p.port)), _Handler)
    except OSError as e:
        _status.update(listening=False, error=f"Could not listen on port {p.port}: {e}")
        return
    _server.daemon_threads = True
    _thread = threading.Thread(target=_server.serve_forever, name="jforge-link", daemon=True)
    _thread.start()
    _status.update(listening=True, error="")
    if not bpy.app.timers.is_registered(_pump):
        bpy.app.timers.register(_pump, first_interval=0.25, persistent=True)


def stop():
    global _server, _thread
    if _server:
        _server.shutdown()
        _server.server_close()
    _server = None
    _thread = None
    _status["listening"] = False


def _pump():
    if _jobs.empty():
        return 0.25
    if bpy.context.mode != "OBJECT":
        _status["last"] = "Waiting for Object Mode to import"
        return 0.5
    while not _jobs.empty():
        data = _jobs.get()
        # keep only the newest send when several queued up (live sync)
        while not _jobs.empty():
            data = _jobs.get()
        try:
            names = import_zip(data)
            _status["last"] = "Received " + ", ".join(names)
            try:
                bpy.ops.ed.undo_push(message="jForge import")
            except Exception:  # noqa: BLE001
                pass
        except Exception as e:  # noqa: BLE001
            _status["last"] = "Import failed: " + str(e)
            print("jForge:", _status["last"])
    return 0.25


def _collection(name, parent):
    c = bpy.data.collections.get(name)
    if c is None:
        c = bpy.data.collections.new(name)
    if c.name not in parent.children:
        parent.children.link(c)
    return c


def _clear(coll):
    """Removes the meshes of the previous send, and the data blocks only they used, so live sync
    does not pile up copies of meshes, materials and textures."""
    datas, mats, imgs = set(), set(), set()
    for o in list(coll.all_objects):
        if not o.get("jforge_mesh"):
            continue
        if o.data is not None:
            datas.add(o.data)
            for m in getattr(o.data, "materials", []) or []:
                if m is not None:
                    mats.add(m)
        bpy.data.objects.remove(o, do_unlink=True)
    for m in mats:
        if m.node_tree:
            for n in m.node_tree.nodes:
                if n.type == "TEX_IMAGE" and n.image is not None:
                    imgs.add(n.image)
    for pool, items in ((None, datas), (bpy.data.materials, mats), (bpy.data.images, imgs)):
        for d in items:
            where = pool or _pool_for(d)
            if where is not None and d.users == 0 and not d.use_fake_user:
                where.remove(d)


def _pool_for(d):
    if isinstance(d, bpy.types.Mesh):
        return bpy.data.meshes
    if isinstance(d, bpy.types.Armature):
        return bpy.data.armatures
    if isinstance(d, bpy.types.Camera):
        return bpy.data.cameras
    if isinstance(d, bpy.types.Light):
        return bpy.data.lights
    return None


def _import_glb(path, coll, holder, prefix):
    before = set(bpy.data.objects)
    bpy.ops.import_scene.gltf(filepath=path)
    new = [o for o in bpy.data.objects if o not in before]
    for o in new:
        for c in list(o.users_collection):
            c.objects.unlink(o)
        coll.objects.link(o)
        o["jforge_mesh"] = True
        if o.parent is None:
            o.name = prefix  # the LOD's root node, e.g. "Oak_LOD0"
            o.parent = holder
        else:
            o.name = prefix + "_" + o.name
    return new


def import_zip(data: bytes):
    names = []
    tmp = tempfile.mkdtemp(prefix="jforge_")
    try:
        with zipfile.ZipFile(io.BytesIO(data)) as z:
            z.extractall(tmp)
        scene = bpy.context.scene
        view_layer = bpy.context.view_layer
        selected = [o for o in bpy.context.selected_objects]
        active = view_layer.objects.active
        for asset in sorted(os.listdir(tmp)):
            d = os.path.join(tmp, asset)
            if not os.path.isdir(d):
                continue
            meta = {}
            mp = os.path.join(d, asset + ".jforge.json")
            if os.path.exists(mp):
                with open(mp, encoding="utf-8") as f:
                    meta = json.load(f)
            lods = [os.path.basename(str(x)) for x in (meta.get("files") or [])]
            lods = [x for x in lods if x.lower().endswith(".glb") and os.path.isfile(os.path.join(d, x))]
            lods = lods or sorted(x for x in os.listdir(d) if x.lower().endswith(".glb"))
            title = "jForge " + asset
            coll = _collection(title, scene.collection)
            holder = bpy.data.objects.get(title)
            if holder is None:
                holder = bpy.data.objects.new(title, None)
                holder.empty_display_type = "PLAIN_AXES"
                coll.objects.link(holder)
            _clear(coll)
            lod_coll = None
            for i, fn in enumerate(lods):
                target = coll
                if i > 0:
                    if lod_coll is None:
                        new_lods = bpy.data.collections.get(title + " LODs") is None
                        lod_coll = _collection(title + " LODs", coll)
                    target = lod_coll
                objs = _import_glb(os.path.join(d, fn), target, holder, "%s_LOD%d" % (asset, i))
                for o in objs:
                    o["jforge_lod"] = i
            if lod_coll is not None and new_lods:  # hide them once; later sends keep the user's choice
                for layer in _layer_collections(bpy.context.view_layer.layer_collection, lod_coll.name):
                    layer.exclude = True
            holder["jforge_meta"] = json.dumps(meta)
            names.append(asset)
        for o in bpy.context.selected_objects:
            o.select_set(False)
        for o in selected + [active]:
            try:  # objects from the previous send are gone
                if o is not None and o.name in view_layer.objects:
                    o.select_set(o in selected)
                    if o is active:
                        view_layer.objects.active = o
            except ReferenceError:
                pass
    finally:
        shutil.rmtree(tmp, ignore_errors=True)
    return names


def _layer_collections(lc, name):
    if lc.collection.name == name:
        yield lc
    for c in lc.children:
        yield from _layer_collections(c, name)


def _restart(self, context):
    if _status["listening"]:
        start()


class JForgePrefs(bpy.types.AddonPreferences):
    bl_idname = __name__
    port: bpy.props.IntProperty(name="Port", default=DEFAULT_PORT, min=1024, max=65535, update=_restart)
    token: bpy.props.StringProperty(name="Pairing token", default="")
    autostart: bpy.props.BoolProperty(name="Start with Blender", default=True)

    def draw(self, context):
        self.layout.prop(self, "port")
        self.layout.prop(self, "autostart")


class JFORGE_OT_toggle(bpy.types.Operator):
    bl_idname = "jforge.toggle_link"
    bl_label = "Start / stop jForge link"

    def execute(self, context):
        stop() if _status["listening"] else start()
        return {"FINISHED"}


class JFORGE_OT_token(bpy.types.Operator):
    bl_idname = "jforge.new_token"
    bl_label = "New pairing token"

    def execute(self, context):
        _prefs().token = _new_token()
        _Handler.token = _prefs().token
        return {"FINISHED"}


class JFORGE_OT_copy(bpy.types.Operator):
    bl_idname = "jforge.copy_token"
    bl_label = "Copy token"

    def execute(self, context):
        context.window_manager.clipboard = _prefs().token
        return {"FINISHED"}


class JFORGE_PT_panel(bpy.types.Panel):
    bl_label = "jForge link"
    bl_space_type = "VIEW_3D"
    bl_region_type = "UI"
    bl_category = "jForge"

    def draw(self, context):
        p = _prefs()
        col = self.layout.column()
        col.label(text=("Listening on port %d" % p.port) if _status["listening"] else (_status["error"] or "Stopped"))
        col.operator("jforge.toggle_link", text="Stop" if _status["listening"] else "Start")
        row = col.row(align=True)
        row.label(text="Token: " + p.token)
        row.operator("jforge.copy_token", text="", icon="COPYDOWN")
        col.operator("jforge.new_token")
        if _status["last"]:
            col.label(text=_status["last"])


_classes = (JForgePrefs, JFORGE_OT_toggle, JFORGE_OT_token, JFORGE_OT_copy, JFORGE_PT_panel)


def _autostart():
    try:
        if _prefs().autostart:
            start()
    except Exception as e:  # noqa: BLE001
        print("jForge link:", e)
    return None


def register():
    for c in _classes:
        bpy.utils.register_class(c)
    bpy.app.timers.register(_autostart, first_interval=0.5)


def unregister():
    stop()
    if bpy.app.timers.is_registered(_pump):
        bpy.app.timers.unregister(_pump)
    for c in reversed(_classes):
        bpy.utils.unregister_class(c)
