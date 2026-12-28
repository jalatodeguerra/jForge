# jForge live link for Unreal Engine 5.1+ (Python Editor Script Plugin).
#
# A small HTTP server on 127.0.0.1 that lets the jForge app send assets into the open project.
# Run it from Tools > Execute Python Script (or add it to Project Settings > Python > Startup
# Scripts). The pairing token is printed to the Output Log and kept in
# <Project>/Saved/jForge/token.txt.
#
#   GET  /ping    -> {"ok": true, "name": "jforge-unreal", "version": 2, "auth": bool}
#   POST /import  -> body is a zip: <Asset>/<Asset>[_LODn].glb and <Asset>/<Asset>.jforge.json,
#                    or for a texture set <Asset>/*.png and <Asset>/<Asset>.jforge.json
#
# jForge sends each LOD as one mesh (bark and leaves as material slots). The link imports them
# into /Game/jForge/<Asset>/ and makes LOD1+ the LODs of the LOD0 static mesh, with jForge's
# screen sizes. A new send re-imports over the same assets, so placed actors update (live sync).
#
# A texture set goes into /Game/jForge/<Asset>/ too: the textures (base colour sRGB, normal as
# Normalmap in DirectX convention, AO/roughness/metalness packed as Masks, height linear) and a
# material instance MI_<Asset> of /Game/jForge/Materials/M_jForge_Surface. That master material
# is created once and never changed afterwards, so it is yours to edit. TileSize is the size of
# one texture tile in metres: meshes with 1 UV unit = 1 m show it at real size. A new send
# replaces the textures; Tint, RoughnessScale, NormalStrength and UseVertexColor stay as you set
# them, and so does TileSize unless the size was changed in jForge.
#
# Running the script again restarts the link. To stop it, or to get a new token, run in the
# Python console:  import _jforge_link_state as j; j.stop()   or   j.start(renew_token=True)

import io
import json
import math
import os
import queue
import re
import secrets
import shutil
import struct
import sys
import tempfile
import threading
import types
import zipfile
import zlib
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer

import unreal

NAME = "jforge-unreal"
VERSION = 2  # 2: texture sets
PORT = int(os.environ.get("JFORGE_UNREAL_PORT", "47656"))
MAX_BODY = 256 * 1024 * 1024
DEST = "/Game/jForge"
MASTER_DIR = DEST + "/Materials"
MASTER = MASTER_DIR + "/M_jForge_Surface"
TILE_TAG = "jForge.TileSize"  # the size jForge last set, to tell it from one you typed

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
            self._send(200, {"ok": True, "name": NAME, "version": VERSION, "auth": _authed(self.headers)})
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


def _job_key(data):
    with zipfile.ZipFile(io.BytesIO(data)) as z:
        return tuple(sorted(z.namelist()))


def _tick(_dt):
    pending = {}
    while not _jobs.empty():  # live sync: of several sends of the same files, only the newest matters
        data = _jobs.get()
        key = _job_key(data)
        pending.pop(key, None)
        pending[key] = data
    for data in pending.values():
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


# ---- texture sets ----

# role in the jForge zip -> (compression, sRGB)
_TEXTURE_SETTINGS = {
    "basecolor": ("TC_DEFAULT", True),
    "normal": ("TC_NORMALMAP", False),
    "orm": ("TC_MASKS", False),
    "height": ("TC_GRAYSCALE", False),
}
_PARAMETERS = {"basecolor": "BaseColor", "normal": "Normal", "orm": "ORM"}


def _asset_name(s):
    return re.sub(r"[^A-Za-z0-9_-]+", "_", str(s)) or "Texture"


def _import_texture(path, dest_path, name, role, nearest=False):
    t = unreal.AssetImportTask()
    t.filename = path
    t.destination_path = dest_path
    t.destination_name = name
    t.automated = True
    t.replace_existing = True
    t.save = False  # saved below, once it has the right settings
    unreal.AssetToolsHelpers.get_asset_tools().import_asset_tasks([t])
    tex = None
    for p in list(t.imported_object_paths or []) + [dest_path + "/" + name]:
        a = unreal.load_asset(p)
        if isinstance(a, unreal.Texture2D):
            tex = a
            break
    if tex is None:
        raise RuntimeError("could not import %s as a texture" % name)
    compression, srgb = _TEXTURE_SETTINGS[role]
    tex.set_editor_property("compression_settings", getattr(unreal.TextureCompressionSettings, compression))
    tex.set_editor_property("srgb", srgb)
    if role == "normal":
        tex.set_editor_property("flip_green_channel", False)  # jForge already sends DirectX
    tex.set_editor_property("filter", unreal.TextureFilter.TF_NEAREST if nearest else unreal.TextureFilter.TF_DEFAULT)
    unreal.EditorAssetLibrary.save_loaded_asset(tex, False)
    return tex


def _solid_png(rgb, size=8):
    def chunk(kind, data):
        return struct.pack(">I", len(data)) + kind + data + struct.pack(">I", zlib.crc32(kind + data) & 0xFFFFFFFF)

    rows = (b"\x00" + bytes(rgb) * size) * size
    head = struct.pack(">IIBBBBB", size, size, 8, 2, 0, 0, 0)
    return b"\x89PNG\r\n\x1a\n" + chunk(b"IHDR", head) + chunk(b"IDAT", zlib.compress(rows)) + chunk(b"IEND", b"")


def _default_textures(tmp):
    """The master material's own maps, so it does not depend on any texture you send."""
    out = {}
    for role, name, rgb in (
        ("basecolor", "T_jForge_White", (255, 255, 255)),
        ("normal", "T_jForge_FlatNormal", (128, 128, 255)),
        ("orm", "T_jForge_ORM", (255, 191, 0)),
    ):
        path = MASTER_DIR + "/" + name
        tex = unreal.load_asset(path) if unreal.EditorAssetLibrary.does_asset_exist(path) else None
        if tex is None:
            f = os.path.join(tmp, name + ".png")
            with open(f, "wb") as fh:
                fh.write(_solid_png(rgb))
            tex = _import_texture(f, MASTER_DIR, name, role)
        out[role] = tex
    return out


def _wire(a, outputs, b, inputs):
    # pin names differ a little between engine versions: try each spelling
    for o in outputs:
        for i in inputs:
            if unreal.MaterialEditingLibrary.connect_material_expressions(a, o, b, i):
                return
    raise RuntimeError("could not connect material nodes (%s -> %s)" % (outputs[0], inputs[0]))


def _wire_out(a, outputs, prop):
    for o in outputs:
        if unreal.MaterialEditingLibrary.connect_material_property(a, o, getattr(unreal.MaterialProperty, prop)):
            return
    raise RuntimeError("could not connect the material's %s" % prop)


def _build_master(mat, tex):
    lib = unreal.MaterialEditingLibrary

    def node(cls, x, y, **props):
        e = lib.create_material_expression(mat, getattr(unreal, "MaterialExpression" + cls), x, y)
        for k, v in props.items():
            e.set_editor_property(k, v)
        return e

    def sample(name, sampler, texture, y):
        e = node("TextureSampleParameter2D", -800, y, parameter_name=name, texture=texture)
        e.set_editor_property("sampler_type", getattr(unreal.MaterialSamplerType, sampler))
        _wire(uvs, ("",), e, ("UVs", "Coordinates"))
        return e

    def scalar(name, value, x, y):
        return node("ScalarParameter", x, y, parameter_name=name, default_value=value)

    def math_node(cls, x, y, a, a_out, b, b_out):
        e = node(cls, x, y)
        _wire(a, a_out, e, ("A",))
        _wire(b, b_out, e, ("B",))
        return e

    out, rgb = ("",), ("RGB", "")
    uv = node("TextureCoordinate", -1400, 0)
    tile = scalar("TileSize", 1.0, -1400, 140)
    uvs = math_node("Divide", -1150, 40, uv, out, tile, out)

    base = sample("BaseColor", "SAMPLERTYPE_COLOR", tex["basecolor"], -300)
    tint = node("VectorParameter", -800, -80, parameter_name="Tint", default_value=unreal.LinearColor(1.0, 1.0, 1.0, 1.0))
    tinted = math_node("Multiply", -500, -260, base, rgb, tint, out)
    vertex = node("VertexColor", -500, -100)
    by_vertex = math_node("Multiply", -320, -180, tinted, out, vertex, out)
    switch = node("StaticSwitchParameter", -150, -260, parameter_name="UseVertexColor", default_value=False)
    _wire(by_vertex, out, switch, ("True",))
    _wire(tinted, out, switch, ("False",))
    _wire_out(switch, out, "MP_BASE_COLOR")

    normal = sample("Normal", "SAMPLERTYPE_NORMAL", tex["normal"], 260)
    strength = scalar("NormalStrength", 1.0, -800, 500)
    xy = math_node("AppendVector", -600, 500, strength, out, strength, out)
    one = node("Constant", -600, 620, r=1.0)
    xyz = math_node("AppendVector", -450, 520, xy, out, one, out)
    _wire_out(math_node("Multiply", -250, 320, normal, rgb, xyz, out), out, "MP_NORMAL")

    orm = sample("ORM", "SAMPLERTYPE_MASKS", tex["orm"], 760)
    rough = scalar("RoughnessScale", 1.0, -800, 1000)
    _wire_out(math_node("Multiply", -450, 820, orm, ("G",), rough, out), out, "MP_ROUGHNESS")
    _wire_out(orm, ("R",), "MP_AMBIENT_OCCLUSION")
    _wire_out(orm, ("B",), "MP_METALLIC")
    errors = lib.recompile_material(mat)  # newer versions return the compile errors
    if errors:
        unreal.log_warning("jForge link: %s: %s" % (MASTER, "; ".join(str(e) for e in errors)))


def _master_material(tmp):
    """Creates the master material the first time. An existing one is used as it is, never rewritten."""
    if unreal.EditorAssetLibrary.does_asset_exist(MASTER):
        mat = unreal.load_asset(MASTER)
        if not isinstance(mat, unreal.Material):
            raise RuntimeError("%s is not a Material: rename or move it, then send again" % MASTER)
        return mat
    tex = _default_textures(tmp)
    folder, name = MASTER.rsplit("/", 1)
    tools = unreal.AssetToolsHelpers.get_asset_tools()
    mat = tools.create_asset(name, folder, unreal.Material, unreal.MaterialFactoryNew())
    if mat is None:
        raise RuntimeError("could not create " + MASTER)
    try:
        _build_master(mat, tex)
    except Exception:
        unreal.EditorAssetLibrary.delete_asset(MASTER)  # half built: let the next send try again
        raise
    unreal.EditorAssetLibrary.save_loaded_asset(mat, False)
    return mat


def _set_instance(base_dir, asset, textures, tile_size, master):
    lib = unreal.MaterialEditingLibrary
    name = "MI_" + asset
    path = base_dir + "/" + name
    created = not unreal.EditorAssetLibrary.does_asset_exist(path)
    if created:
        tools = unreal.AssetToolsHelpers.get_asset_tools()
        mi = tools.create_asset(name, base_dir, unreal.MaterialInstanceConstant, unreal.MaterialInstanceConstantFactoryNew())
        if mi is None:
            raise RuntimeError("could not create " + path)
        lib.set_material_instance_parent(mi, master)
    else:
        mi = unreal.load_asset(path)
        if not isinstance(mi, unreal.MaterialInstanceConstant):
            raise RuntimeError("%s is not a material instance" % path)
    for role, param in _PARAMETERS.items():
        if role in textures:
            lib.set_material_instance_texture_parameter_value(mi, param, textures[role])
    # TileSize follows jForge, unless you changed it here and the size in jForge is still the same
    try:
        last = float(unreal.EditorAssetLibrary.get_metadata_tag(mi, TILE_TAG))
    except (TypeError, ValueError):
        last = None
    current = lib.get_material_instance_scalar_parameter_value(mi, "TileSize")
    if created or last is None or abs(tile_size - last) > 1e-4 or abs(current - last) < 1e-4:
        lib.set_material_instance_scalar_parameter_value(mi, "TileSize", tile_size)
    unreal.EditorAssetLibrary.set_metadata_tag(mi, TILE_TAG, repr(tile_size))
    lib.update_material_instance(mi)
    unreal.EditorAssetLibrary.save_loaded_asset(mi, False)
    return mi


def _import_textures(asset, folder, meta, tmp):
    asset = _asset_name(asset)
    base_dir = "%s/%s" % (DEST, asset)
    maps = meta.get("maps") or {}
    nearest = meta.get("filter") == "nearest"
    textures = {}
    for role in _TEXTURE_SETTINGS:
        if role not in maps:
            continue
        fn = os.path.basename(str(maps[role]))
        path = os.path.join(folder, fn)
        if not fn.lower().endswith(".png") or not os.path.isfile(path):
            raise RuntimeError("missing %s map %r" % (role, fn))
        textures[role] = _import_texture(path, base_dir, _asset_name(fn[:-4]), role, nearest)
    if not textures:
        raise RuntimeError("no maps in the texture set " + asset)
    try:
        tile_size = float(meta.get("tileSize", 2.0))
    except (TypeError, ValueError):
        tile_size = 2.0
    if not math.isfinite(tile_size) or tile_size <= 0:
        tile_size = 2.0
    _set_instance(base_dir, asset, textures, tile_size, _master_material(tmp))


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
            if meta.get("kind") == "texture":
                _import_textures(asset, d, meta, tmp)
                names.append(asset)
                continue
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
