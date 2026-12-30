# jForge live link for Unreal Engine 5.1+ (Python Editor Script Plugin).
#
# A small HTTP server on 127.0.0.1 that lets the jForge app send assets into the open project.
# Run it from Tools > Execute Python Script (or add it to Project Settings > Python > Startup
# Scripts). The pairing token is saved in <Project>/Saved/jForge/token.txt; startup logs
# the token file path rather than the token itself.
#
#   GET  /ping    -> {"ok": true, "name": "jforge-unreal", "version": 3, "auth": bool}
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
VERSION = 3  # 2: texture sets, 3: wind, placement options and scatter instances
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


def _mesh_candidates(dest, stem, name):
    """Only this GLB's Interchange subfolder or its flat legacy destination."""
    lib = unreal.EditorAssetLibrary
    nested = dest + "/" + stem + "/StaticMeshes"
    found = set(lib.list_assets(nested, recursive=True)) if lib.does_directory_exist(nested) else set()
    for leaf in {name, stem, "SM_" + stem}:
        flat = dest + "/" + leaf
        if lib.does_asset_exist(flat):
            found.add(flat)
    return found


def _import_file(path, dest_path, name):
    stem = os.path.splitext(os.path.basename(path))[0]
    before = _mesh_candidates(dest_path, stem, name)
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
    if not out and hasattr(t, "get_objects"):
        out = [obj for obj in t.get_objects() if isinstance(obj, unreal.StaticMesh)]
    if not out:
        # Interchange can ignore destination_name. A resend updates the same
        # object, but each zip has its own temporary source directory.
        source = os.path.normcase(os.path.abspath(path))
        for p in sorted(_mesh_candidates(dest_path, stem, name)):
            mesh = unreal.load_asset(p)
            if not isinstance(mesh, unreal.StaticMesh):
                continue
            if p in before:
                data = mesh.get_editor_property("asset_import_data")
                filename = data.get_first_filename() if data else ""
                if not filename or os.path.normcase(os.path.abspath(filename)) != source:
                    continue
            out.append(mesh)
    return out


def _reduction_types():
    # UE 5.1+: StaticMeshReductionOptions; older editor-scripting names as a fallback
    for o, st in (("StaticMeshReductionOptions", "StaticMeshReductionSettings"), ("EditorScriptingMeshReductionOptions", "EditorScriptingMeshReductionSettings")):
        if hasattr(unreal, o) and hasattr(unreal, st):
            return getattr(unreal, o), getattr(unreal, st)
    return None, None


def _set_lods(base, lods, screen, reuse_slots=True):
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
        if sub.set_lod_from_static_mesh(base, i, m, 0, reuse_slots) != i:
            raise RuntimeError("Could not copy LOD%d into %s" % (i, base.get_name()))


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


# ---- foliage (link v3) ----

WIND = MASTER_DIR + "/MPC_jForge_Wind"
FOLIAGE = MASTER_DIR + "/M_jForge_Foliage"


def _props(obj, **props):
    for k, v in props.items():
        obj.set_editor_property(k, v)
    return obj


def _asset(path, cls, factory, initialize):
    if unreal.EditorAssetLibrary.does_asset_exist(path):
        obj = unreal.load_asset(path)
        if not isinstance(obj, cls):
            raise RuntimeError("Unexpected asset type at " + path)
        return obj
    folder, name = path.rsplit("/", 1)
    obj = unreal.AssetToolsHelpers.get_asset_tools().create_asset(name, folder, cls, factory())
    if obj is None:
        raise RuntimeError("Could not create " + path)
    try:
        initialize(obj)
        unreal.EditorAssetLibrary.save_loaded_asset(obj, False)
    except Exception:
        unreal.EditorAssetLibrary.delete_asset(path)  # discard only our unfinished asset
        raise
    return obj


def _wind_collection():
    def init(mpc):
        scalars = [_props(unreal.CollectionScalarParameter(), parameter_name=name, default_value=1.0)
                   for name in ("Strength", "Speed")]
        direction = _props(unreal.CollectionVectorParameter(), parameter_name="Direction",
                           default_value=unreal.LinearColor(1, 0, 0, 0))
        _props(mpc, scalar_parameters=scalars, vector_parameters=[direction])

    return _asset(WIND, unreal.MaterialParameterCollection, unreal.MaterialParameterCollectionFactoryNew, init)


# Wind UVs are dimensionless. Displacement and the per-asset amplitude are in centimetres.
_WIND_CODE = """
float t = ClockSec * WindSpeed;
float phase = PathUV.y * 6.2831853;
float trunk = PathUV.x * PathUV.x * sin(t * 1.37);
float branch = SwayUV.x * sin(t * 2.71 + phase) * 0.48;
float flutter = SwayUV.y * PathUV.x * sin(t * 10.37 + phase * 3.0) * 0.095;
float2 dir = WindDir.xy / max(length(WindDir.xy), 0.0001);
return float3(dir * (trunk + branch + flutter), flutter * 0.5) * WindStrength * Amplitude;
"""


def _foliage_master(tmp, card=False):
    mpc = _wind_collection()

    def init(mat):
        lib = unreal.MaterialEditingLibrary
        _props(mat, two_sided=True, shading_model=unreal.MaterialShadingModel.MSM_TWO_SIDED_FOLIAGE,
               blend_mode=unreal.BlendMode.BLEND_MASKED)

        def node(kind, x, y, **props):
            expr = lib.create_material_expression(mat, getattr(unreal, "MaterialExpression" + kind), x, y)
            return _props(expr, **props)

        def vector(name, y):
            return node("VectorParameter", -900, y, parameter_name=name, default_value=unreal.LinearColor(1, 1, 1, 1))

        def collection(name, y):
            return node("CollectionParameter", -900, y, collection=mpc, parameter_name=name)

        tex = node("TextureSampleParameter2D", -900, -820, parameter_name="BaseColor",
                   texture=_default_textures(tmp)["basecolor"], sampler_type=unreal.MaterialSamplerType.SAMPLERTYPE_COLOR)
        _wire(node("TextureCoordinate", -1150, -820, coordinate_index=0), ("",), tex, ("UVs", "Coordinates"))
        if card:
            cutoff = node("ScalarParameter", -900, -1080, parameter_name="AlphaCutoff", default_value=0.5)
            mask = node("Custom", -420, -990,
                        inputs=[_props(unreal.CustomInput(), input_name=k) for k in ("Coverage", "Cutoff")],
                        code="return step(Cutoff, Coverage);",
                        output_type=unreal.CustomMaterialOutputType.CMOT_FLOAT1)
            _wire(tex, ("A", "Alpha"), mask, ("Coverage",))
            _wire(cutoff, ("",), mask, ("Cutoff",))
            _wire_out(mask, ("",), "MP_OPACITY_MASK")
            glow = node("TextureSampleParameter2D", -900, -1500, parameter_name="EmissionMap",
                        texture=_default_textures(tmp)["basecolor"], sampler_type=unreal.MaterialSamplerType.SAMPLERTYPE_COLOR)
            _wire(node("TextureCoordinate", -1150, -1500, coordinate_index=0), ("",), glow, ("UVs", "Coordinates"))
            emission = node("Multiply", -420, -1440)
            _wire(glow, ("RGB", ""), emission, ("A",))
            _wire(vector("Emission", -1240), ("RGB", ""), emission, ("B",))
            _wire_out(emission, ("",), "MP_EMISSIVE_COLOR")
        else:
            _wire_out(tex, ("A", "Alpha"), "MP_OPACITY_MASK")
        color = tex
        for i, factor in enumerate((node("VertexColor", -900, -540), vector("BaseFactor", -390),
                                    vector("Tint", -240), vector("SeasonTint", -90))):
            product = node("Multiply", -640 + i * 145, -640 + i * 125)
            _wire(color, ("RGB", ""), product, ("A",))
            _wire(factor, ("RGB", ""), product, ("B",))
            color = product
        _wire_out(color, ("",), "MP_BASE_COLOR")
        _wire_out(color, ("",), "MP_SUBSURFACE_COLOR")
        sources = {
            "ClockSec": node("Time", -900, 110),
            "PathUV": node("TextureCoordinate", -900, 240, coordinate_index=2),
            "SwayUV": node("TextureCoordinate", -900, 380, coordinate_index=3),
            "WindSpeed": collection("Speed", 530),
            "WindDir": collection("Direction", 680),
            "WindStrength": collection("Strength", 830),
            "Amplitude": node("ScalarParameter", -900, 980, parameter_name="WindAmplitude", default_value=5.0),
        }
        inputs = [_props(unreal.CustomInput(), input_name=key) for key in sources]
        wind = node("Custom", -420, 230, inputs=inputs, code=_WIND_CODE,
                    output_type=unreal.CustomMaterialOutputType.CMOT_FLOAT3)
        for key, source in sources.items():
            _wire(source, ("", "RGB"), wind, (key,))
        _wire_out(wind, ("",), "MP_WORLD_POSITION_OFFSET")
        errors = lib.recompile_material(mat)
        if errors:
            raise RuntimeError("Could not compile foliage material: " + str(errors))

    return _asset(FOLIAGE + ("_Card" if card else ""), unreal.Material, unreal.MaterialFactoryNew, init)


def _mesh_document(path):
    with open(path, "rb") as f:
        header = f.read(20)
        size = struct.unpack_from("<I", header, 12)[0]
        return json.loads(f.read(size)), 28 + size


def _share_materials(mesh, sub, paths, wind):
    """Match GLB materials, not the distinct Unreal assets created per file."""
    slots = list(mesh.get_editor_property("static_materials"))
    shared = {}
    keep = []
    remap = []
    bindings = []
    for lod, path in enumerate(paths):
        doc, _ = _mesh_document(path)
        primitives = doc["meshes"][0]["primitives"]
        materials = doc.get("materials", [])
        if wind and any(not {"TEXCOORD_2", "TEXCOORD_3"}.issubset(p["attributes"]) for p in primitives):
            raise ValueError("Wind channels missing in " + os.path.basename(path))
        # jForge exports one primitive per material. A lower level can drop
        # bark or introduce a new card. Distinguish repeated material names.
        names = [materials[p["material"]].get("name", "") if "material" in p else "" for p in primitives]
        unique = {name: i for i, name in enumerate(names) if name and names.count(name) == 1}
        count = mesh.get_num_sections(lod)
        if count <= 0:
            raise RuntimeError("No sections for LOD%d on %s" % (lod, mesh.get_name()))
        matches = []
        for section in range(count):
            old = sub.get_lod_material_slot(mesh, lod, section)
            if not 0 <= old < len(slots):
                raise RuntimeError("Missing material slot for LOD%d section %d" % (lod, section))
            # Prefer the original slot name if Interchange reordered the
            # sections. Generated slot names fall back to primitive order.
            imported = str(slots[old].get_editor_property("imported_material_slot_name"))
            index = unique.get(imported, section)
            if index >= len(primitives):
                raise RuntimeError("No matching GLB primitive for LOD%d section %d" % (lod, section))
            matches.append((index, section, old))

        # Keep the original primitive order for existing MI_<asset>_*_<slot>
        # overrides even if Unreal orders the sections differently on resend.
        new = {}
        for index, section, old in sorted(matches):
            key = (names[index], names[:index].count(names[index]))
            if key not in shared:
                shared[key] = len(keep)
                new[index] = len(keep)
                keep.append(slots[old])
            remap.append((lod, section, shared[key]))
        bindings.append(new)

    # Move every reference into the retained prefix before removing any
    # appended or stale slots. The editor setter takes the slot before LOD.
    for lod, section, slot in remap:
        if sub.get_lod_material_slot(mesh, lod, section) != slot:
            sub.set_lod_material_slot(mesh, slot, lod, section)

    def verify():
        if any(sub.get_lod_material_slot(mesh, lod, section) != slot for lod, section, slot in remap):
            raise RuntimeError("Could not remap LOD material slots on " + mesh.get_name())

    verify()
    if keep != slots:
        mesh.set_editor_property("static_materials", keep)
        verify()
    return bindings


def _dress_foliage(mesh, path, base_dir, asset, height, tmp, lod, bindings):
    """Create wind instances only for the materials first seen on this level."""
    doc, offset = _mesh_document(path)
    with open(path, "rb") as f:
        f.seek(offset)
        binary = f.read()
    lib = unreal.MaterialEditingLibrary
    textures = {}
    for primitive_index, slot in bindings.items():
        prim = doc["meshes"][0]["primitives"][primitive_index]
        source = doc["materials"][prim["material"]] if "material" in prim else {}
        pbr = source.get("pbrMetallicRoughness", {})
        masked = source.get("alphaMode") == "MASK"
        glow = source.get("emissiveFactor", [0, 0, 0])
        card = masked or any(glow) or "emissiveTexture" in source
        master = _foliage_master(tmp, card)
        factor = unreal.LinearColor(*pbr.get("baseColorFactor", [1, 1, 1, 1]))

        def read_map(info):
            if not info:
                return None
            ref = doc["textures"][info["index"]]
            index = ref["source"]
            if index not in textures:
                img = doc["images"][index]
                view = doc["bufferViews"][img["bufferView"]]
                start = view.get("byteOffset", 0)
                data = binary[start:start + view["byteLength"]]
                suffix = "LOD%d_" % lod if lod else ""
                name = "T_%s_Leaf_%s%d" % (asset, suffix, index)
                fn = os.path.join(tmp, name + (".jpg" if img["mimeType"] == "image/jpeg" else ".png"))
                with open(fn, "wb") as out:
                    out.write(data)
                sampler = doc["samplers"][ref["sampler"]] if "sampler" in ref else {}
                textures[index] = _import_texture(fn, base_dir, name, "basecolor", sampler.get("magFilter") == 9728)
            return textures[index]

        texture = read_map(pbr.get("baseColorTexture"))
        emission = read_map(source.get("emissiveTexture"))

        def init(mi):
            lib.set_material_instance_parent(mi, master)
            lib.set_material_instance_vector_parameter_value(mi, "BaseFactor", factor)
            lib.set_material_instance_scalar_parameter_value(mi, "WindAmplitude", min(30, max(0.5, height * 2.5)))
            if card:
                opacity = pbr.get("baseColorFactor", [1, 1, 1, 1])[3]
                cutoff = source.get("alphaCutoff", 0.5) / max(1e-8, opacity) if masked else 0
                lib.set_material_instance_scalar_parameter_value(mi, "AlphaCutoff", cutoff)
                strength = source.get("extensions", {}).get("KHR_materials_emissive_strength", {}).get("emissiveStrength", 1)
                light = unreal.LinearColor(*(v * strength for v in glow), 1)
                lib.set_material_instance_vector_parameter_value(mi, "Emission", light)
                if emission:
                    lib.set_material_instance_texture_parameter_value(mi, "EmissionMap", emission)
            if texture:
                lib.set_material_instance_texture_parameter_value(mi, "BaseColor", texture)
            lib.update_material_instance(mi)

        # Texture files update in place. Never overwrite an artist's instance overrides on resend.
        kind = "FoliageCard" if card else "Foliage"
        mi = _asset("%s/MI_%s_%s_%d" % (base_dir, asset, kind, slot), unreal.MaterialInstanceConstant,
                    unreal.MaterialInstanceConstantFactoryNew, init)
        mesh.set_material(slot, mi)


def _point(xyz):
    return [100 * xyz[0], 100 * xyz[2], 100 * xyz[1]]


def _trunk_only(setup):
    return setup.get("trunkOnly") and setup["collision"] == "capsule" and setup["kind"] == "tree"


def _collision(mesh, sub, setup, height):
    mode = setup["collision"]
    if mode != "convex":
        sub.remove_collisions(mesh)
    # Route both kinds of query to the trunk (or to empty geometry for
    # "disabled"). Keep the original flag even when switching between them.
    trunk = _trunk_only(setup)
    simple_only = mode == "disabled" or trunk
    lib = unreal.EditorAssetLibrary
    tag = "jForge.PreviousCollisionTraceFlag"
    previous = lib.get_metadata_tag(mesh, tag)
    if simple_only or previous:
        body = mesh.get_editor_property("body_setup")
        flags = unreal.CollisionTraceFlag
        current = body.get_editor_property("collision_trace_flag")
        if simple_only:
            if not previous:
                names = ("CTF_USE_DEFAULT", "CTF_USE_SIMPLE_AND_COMPLEX", "CTF_USE_SIMPLE_AS_COMPLEX", "CTF_USE_COMPLEX_AS_SIMPLE")
                lib.set_metadata_tag(mesh, tag, next(key for key in names if getattr(flags, key) == current))
            body.set_editor_property("collision_trace_flag", flags.CTF_USE_SIMPLE_AS_COMPLEX)
        else:
            if current == flags.CTF_USE_SIMPLE_AS_COMPLEX:
                body.set_editor_property("collision_trace_flag", getattr(flags, previous, flags.CTF_USE_DEFAULT))
            lib.set_metadata_tag(mesh, tag, "")
    if mode == "convex":
        if not sub.set_convex_decomposition_collisions(mesh, 6, 16, 100000):
            raise RuntimeError("Could not decompose the rock into convex hulls")
        return
    if mode in ("none", "disabled"):
        return
    shapes = []
    # Skeleton-free inputs get a narrow centre proxy instead of enclosing the whole crown.
    radius = max(0.02, height * 0.035)
    inset = radius if trunk else 0
    fallback = [{"a": [0, inset, 0], "b": [0, height * 0.72 - inset, 0], "r": radius}]
    for cap in setup.get("capsules") or fallback:
        a, b = _point(cap["a"]), _point(cap["b"])
        delta = [y-x for x, y in zip(a, b)]
        length = math.sqrt(sum(x*x for x in delta))
        radius = max(0.1, 100 * cap["r"])
        center = unreal.Vector(*[(x+y)*0.5 for x, y in zip(a, b)])
        rot = unreal.MathLibrary.make_rot_from_z(unreal.Vector(*delta))
        if mode == "capsule":
            shapes.append(_props(unreal.KSphylElem(), center=center, rotation=rot, radius=radius, length=length))
        elif mode == "box":
            shapes.append(_props(unreal.KBoxElem(), center=center, rotation=rot, x=2*radius, y=2*radius, z=length))
        else:
            raise ValueError("Unknown collision option")
    body = mesh.get_editor_property("body_setup")
    agg = body.get_editor_property("agg_geom")
    agg.set_editor_property("sphyl_elems" if mode == "capsule" else "box_elems", shapes)
    body.set_editor_property("agg_geom", agg)


def _foliage_collision(ft, setup):
    # Foliage has its own profile, independent of the static mesh. Only
    # replace the stock NoCollision profile, and undo only our own change.
    lib = unreal.EditorAssetLibrary
    tag = "jForge.PreviousFoliageProfile"
    previous = lib.get_metadata_tag(ft, tag)
    trunk = _trunk_only(setup)
    if not trunk and not previous:
        return False
    body = ft.get_editor_property("body_instance")
    profile = str(body.get_editor_property("collision_profile_name"))
    enabled = unreal.CollisionEnabled
    if trunk and profile == "NoCollision":
        lib.set_metadata_tag(ft, tag, profile)
        _props(body, collision_profile_name="BlockAll", collision_enabled=enabled.QUERY_AND_PHYSICS)
        ft.set_editor_property("body_instance", body)
    elif previous and not trunk:
        if profile == "BlockAll" and body.get_editor_property("collision_enabled") == enabled.QUERY_AND_PHYSICS:
            _props(body, collision_profile_name=previous, collision_enabled=enabled.NO_COLLISION)
            ft.set_editor_property("body_instance", body)
        lib.set_metadata_tag(ft, tag, "")
    else:
        return False
    return True


def _foliage_type(mesh, path, setup):
    def init(ft):
        small = setup["kind"] == "grass"
        scale = _props(unreal.FloatInterval(), min=0.85, max=1.15)
        slope = _props(unreal.FloatInterval(), min=0.0, max=42.0 if small else 32.0)
        cull = _props(unreal.Int32Interval(), min=4500 if small else 25000, max=7000 if small else 35000)
        _props(ft, mesh=mesh, scale_x=scale, ground_slope_angle=slope, density=140.0 if small else 2.0,
               cull_distance=cull, cast_shadow=setup["shadows"])

    ft = _asset(path, unreal.FoliageType_InstancedStaticMesh, unreal.FoliageType_InstancedStaticMeshFactory, init)
    _props(ft, mesh=mesh, cast_shadow=setup["shadows"])
    _foliage_collision(ft, setup)
    unreal.EditorAssetLibrary.save_loaded_asset(ft, False)
    return ft


def _place_layer(mesh, base_dir, asset, setup):
    scene = _asset_name(setup["scene"])
    # Each generated layer owns a separate type. Updating it cannot remove brush-painted instances.
    ft = _foliage_type(mesh, "%s/FT_Scene_%s_%s" % (base_dir, scene, asset), setup)
    transforms = []
    for row in setup["transforms"]:
        if len(row) != 10 or not all(math.isfinite(x) for x in row):
            raise ValueError("Bad instance transform")
        transforms.append(_props(unreal.Transform(), translation=unreal.Vector(*row[:3]),
                                 rotation=unreal.Quat(*row[3:7]), scale3d=unreal.Vector(*row[7:])))
    world = unreal.get_editor_subsystem(unreal.UnrealEditorSubsystem).get_editor_world()
    with unreal.ScopedEditorTransaction("Update jForge layer " + asset):
        unreal.InstancedFoliageActor.remove_all_instances(world, ft)
        if transforms:
            unreal.InstancedFoliageActor.add_instances(world, ft, transforms)


def _setup_mesh(mesh, paths, base_dir, asset, meta, tmp):
    setup = meta["unreal"]
    sub = unreal.get_editor_subsystem(unreal.StaticMeshEditorSubsystem)
    bindings = _share_materials(mesh, sub, paths, setup["wind"])
    if setup["wind"]:
        for lod, new in enumerate(bindings):
            if new:
                _dress_foliage(mesh, paths[lod], base_dir, asset, meta["height"], tmp, lod, new)
    _collision(mesh, sub, setup, meta["height"])
    settings = sub.get_nanite_settings(mesh)
    enabled = setup["nanite"]
    preserve = enabled and setup["kind"] in ("tree", "grass", "bush")
    shape = getattr(unreal, "NaniteShapePreservation", None)
    if shape is not None:
        _props(settings, enabled=enabled, shape_preservation=shape.PRESERVE_AREA if preserve else shape.NONE)
    else:
        _props(settings, enabled=enabled, preserve_area=preserve)
    sub.set_nanite_settings(mesh, settings, True)
    for lod in range(sub.get_lod_count(mesh)):
        for section in range(mesh.get_num_sections(lod)):
            sub.enable_section_cast_shadow(mesh, setup["shadows"], lod, section)
    unreal.EditorAssetLibrary.save_loaded_asset(mesh, False)
    path = base_dir + "/FT_" + asset
    if setup["foliage"]:
        _foliage_type(mesh, path, setup)
    elif unreal.EditorAssetLibrary.does_asset_exist(path):
        # A previous send may have created a brush type that is still in use.
        ft = unreal.load_asset(path)
        if isinstance(ft, unreal.FoliageType_InstancedStaticMesh) and ft.get_editor_property("mesh") == mesh:
            if _foliage_collision(ft, setup):
                unreal.EditorAssetLibrary.save_loaded_asset(ft, False)
    if "scene" in setup:
        _place_layer(mesh, base_dir, asset, setup)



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
            merged = meshes and all(len(m) == 1 for m in meshes)
            if meta.get("unreal") and not merged:
                raise RuntimeError("Expected one merged static mesh per LOD for " + asset)
            if len(meshes) > 1 and merged:
                _set_lods(meshes[0][0], [m[0] for m in meshes[1:]], meta.get("screen"),
                          reuse_slots=not meta.get("unreal"))
                if not meta.get("unreal"):
                    unreal.EditorAssetLibrary.save_loaded_asset(meshes[0][0])
            elif len(meshes) > 1:
                unreal.log_warning("jForge link: %s LODs came in as several meshes, left them in %s/LODs" % (asset, base_dir))
            if meta.get("unreal"):
                base = meshes[0][0]
                sub = unreal.get_editor_subsystem(unreal.StaticMeshEditorSubsystem)
                if len(files) == 1 and sub.get_lod_count(base) > 1:
                    sub.remove_lods(base)
                _setup_mesh(base, [os.path.join(d, fn) for fn in files], base_dir, asset, meta, tmp)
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
    _log("listening on 127.0.0.1:%d, pairing token file: %s" % (port, _token_path()))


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
