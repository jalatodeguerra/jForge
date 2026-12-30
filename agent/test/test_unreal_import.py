"""Run with python3 -m unittest discover -s agent/test -p 'test_unreal*.py'."""

import importlib.util
import io
import json
import os
from pathlib import Path
import struct
import sys
import tempfile
import unittest
from unittest.mock import Mock, patch
import zipfile

HERE = Path(__file__).resolve().parent
sys.path.insert(0, str(HERE / "fake_unreal"))
import unreal

spec = importlib.util.spec_from_file_location("jforge_unreal", HERE.parents[1] / "plugins/unreal/jforge_unreal.py")
link = importlib.util.module_from_spec(spec)
spec.loader.exec_module(link)


def glb(slots, wind=True):
    # The editor double reads only the primitive and material tables.
    attrs = {"TEXCOORD_2": 1, "TEXCOORD_3": 2} if wind else {}
    materials = [{"name": name, "alphaMode": "MASK" if name == "Leaf" else "OPAQUE"} for name in slots]
    primitives = [{"attributes": attrs, "material": i} for i in range(len(slots))]
    data = json.dumps({"materials": materials, "meshes": [{"primitives": primitives}]}).encode()
    data += b" " * (-len(data) % 4)
    return struct.pack("<4sIII4s", b"glTF", 2, 28 + len(data), len(data), b"JSON") + data + struct.pack("<I4s", 0, b"BIN\0")


def send(levels, kind="tree", nanite=False, collision="none", legacy=False):
    data = io.BytesIO()
    files = ["Oak_LOD%d.glb" % i for i in range(len(levels))]
    meta = {"files": files, "height": 4, "screen": [0.3, 0.1], "version": 1 if legacy else 3}
    wind = not legacy and kind != "rock"
    if not legacy:
        meta["unreal"] = dict(kind=kind, wind=wind, nanite=nanite, collision=collision, shadows=True, foliage=wind)
    with zipfile.ZipFile(data, "w") as archive:
        archive.writestr("Oak/Oak.jforge.json", json.dumps(meta))
        for filename, slots in zip(files, levels):
            archive.writestr("Oak/" + filename, glb(slots, wind))
    link.import_zip(data.getvalue())
    return unreal.load_asset("/Game/jForge/Oak/SM_Oak")


class ImportTests(unittest.TestCase):
    def setUp(self):
        unreal.ASSETS.clear()
        unreal.CREATED.clear()
        unreal.IMPORTS.clear()

    def test_nanite_both_apis(self):
        class Modern(unreal._Object):
            PROPS = ("enabled", "shape_preservation")

        shapes = unreal._enum("NaniteShapePreservation", "NONE PRESERVE_AREA")
        for kind in ["grass", "tree", "bush", "rock"]:
            for enabled in [True, False]:
                with self.subTest(kind=kind, enabled=enabled):
                    preserve = enabled and kind != "rock"
                    with patch.object(unreal, "MeshNaniteSettings", Modern), \
                            patch.object(unreal, "NaniteShapePreservation", shapes, create=True):
                        mesh = send([["Base"]], kind, enabled)
                        self.assertEqual(mesh.nanite, dict(enabled=enabled, shape_preservation=(
                            shapes.PRESERVE_AREA if preserve else shapes.NONE)))
                        if kind != "rock":
                            self.assertIsNotNone(unreal.load_asset("/Game/jForge/Oak/FT_Oak"))
                    mesh = send([["Base"]], kind, enabled)
                    self.assertEqual(mesh.nanite, dict(enabled=enabled, preserve_area=preserve))

    def test_lod_sections_and_resend(self):
        levels = [["Bark", "Leaf"], ["Leaf", "Bark"], ["Leaf"]]
        mesh = send(levels)
        self.assertEqual(mesh.sections, [[0, 1], [1, 0], [1]])
        self.assertEqual(len(mesh.materials), 2)
        bark, leaf = [unreal.load_asset(mesh.materials[i]) for i in range(2)]
        self.assertEqual(bark.parent.path, link.FOLIAGE)
        self.assertEqual(leaf.parent.path, link.FOLIAGE + "_Card")
        leaf.scalars["WindAmplitude"] = 17
        self.assertEqual(mesh.screen, [1.0, 0.3, 0.1])
        self.assertEqual(len(mesh.shadows), 5)
        mesh = send(levels)
        self.assertEqual(mesh.sections, [[0, 1], [1, 0], [1]])
        self.assertEqual(len(mesh.materials), 2)
        self.assertEqual(unreal.load_asset(mesh.materials[1]).scalars["WindAmplitude"], 17)
        mesh = send([["Bark", "Leaf"], ["Leaf", "Twig"]])
        self.assertEqual(mesh.sections, [[0, 1], [1, 2]])
        self.assertEqual(len(mesh.materials), 3)
        self.assertEqual(unreal.load_asset(mesh.materials[2]).parent.path, link.FOLIAGE)
        mesh = send([["Bark"]])
        self.assertEqual(mesh.sections, [[0]])
        self.assertEqual(len(mesh.materials), 1)

    def test_reordered_editor_sections_and_old_slots(self):
        levels = [["Bark", "Leaf"], ["Leaf"]]
        mesh = send(levels)
        expected = mesh.materials
        original = unreal._AssetTools.import_asset_tasks

        def reorder(tools, tasks):
            original(tools, tasks)
            if tasks[0].destination_name == "SM_Oak":
                mesh.sections[0].reverse()
                mesh.props["static_materials"].append(unreal.StaticMaterial("Previous", "Stale"))

        with patch.object(unreal._AssetTools, "import_asset_tasks", reorder):
            mesh = send(levels)
        self.assertEqual(mesh.materials, expected)
        self.assertEqual(mesh.sections, [[1, 0], [1]])

    def test_rock_and_v1(self):
        for _ in range(2):
            mesh = send([["Stone", "Moss"], ["Stone"], ["Stone"]], "rock", True, "convex")
            self.assertEqual(mesh.sections, [[0, 1], [0], [0]])
            self.assertEqual(len(mesh.materials), 2)
            self.assertEqual(mesh.collision, "convex")
        self.assertFalse(send([["Stone"]], legacy=True).materials[0].endswith("Foliage_0"))

    def test_trunk_profile_and_trace_restore(self):
        mesh = send([["Bark"]])
        body = mesh.props["body_setup"].props
        flag = unreal.CollisionTraceFlag
        body["collision_trace_flag"] = flag.CTF_USE_COMPLEX_AS_SIMPLE
        ft = unreal.load_asset("/Game/jForge/Oak/FT_Oak")
        sub = unreal.StaticMeshEditorSubsystem()
        tree = dict(kind="tree", collision="capsule", trunkOnly=True)
        for setup in [tree, tree, dict(collision="disabled"), tree]:
            link._collision(mesh, sub, setup, 6)
            link._foliage_collision(ft, setup)
            self.assertEqual(body["collision_trace_flag"], flag.CTF_USE_SIMPLE_AS_COMPLEX)
            shapes = body["agg_geom"].props.get("sphyl_elems", [])
            self.assertEqual(len(shapes), 1 if setup == tree else 0)
            self.assertEqual(ft.props["body_instance"].props["collision_profile_name"],
                             "BlockAll" if setup == tree else "NoCollision")
        send([["Bark"]], collision="box")
        self.assertEqual(body["collision_trace_flag"], flag.CTF_USE_COMPLEX_AS_SIMPLE)
        self.assertEqual(list(body["agg_geom"].props), ["box_elems"])
        instance = ft.props["body_instance"].props
        self.assertEqual(instance["collision_enabled"], unreal.CollisionEnabled.NO_COLLISION)
        # A custom collision profile belongs to the project, even if edited after a send.
        link._foliage_collision(ft, tree)
        instance.update(collision_profile_name="Forest", collision_enabled=unreal.CollisionEnabled.QUERY_ONLY)
        for setup in [dict(collision="none"), tree]:
            link._foliage_collision(ft, setup)
            self.assertEqual(instance["collision_profile_name"], "Forest")
            self.assertEqual(instance["collision_enabled"], unreal.CollisionEnabled.QUERY_ONLY)

    def test_grass_trace_modes(self):
        flag = unreal.CollisionTraceFlag
        for mode, expected in [("none", flag.CTF_USE_DEFAULT), ("disabled", flag.CTF_USE_SIMPLE_AS_COMPLEX),
                               ("disabled", flag.CTF_USE_SIMPLE_AS_COMPLEX), ("none", flag.CTF_USE_DEFAULT)]:
            mesh = send([["Leaf"]], "grass", collision=mode)
            body = mesh.props["body_setup"].props
            self.assertEqual(body["collision_trace_flag"], expected)
            self.assertEqual(body["agg_geom"].props, {})

        body["collision_trace_flag"] = flag.CTF_USE_SIMPLE_AND_COMPLEX
        send([["Leaf"]], "grass", collision="disabled")
        send([["Leaf"]], "grass", collision="none")
        self.assertEqual(body["collision_trace_flag"], flag.CTF_USE_SIMPLE_AND_COMPLEX)

    def test_empty_paths(self):
        root = "/Game/jForge/Oak"
        nested = root + "/Oak_LOD0/StaticMeshes"

        def add(path):
            obj = unreal.StaticMesh()
            obj.path = path
            unreal.ASSETS[path] = obj
            return obj

        for path in ["/Old", "/LODs/LOD1/SM_Oak", "/Other/StaticMeshes/SM_Oak", "/Oak_LOD0/StaticMeshes/Unrelated"]:
            add(root + path)
        with tempfile.TemporaryDirectory() as tmp:
            filename = os.path.join(tmp, "Oak_LOD0.glb")

            def imported(tools, tasks):
                tasks[0].imported_object_paths = []
                add(nested + "/AutoName")

            def receive():
                return link._import_file(filename, root, "SM_Oak")

            with patch.object(unreal._AssetTools, "import_asset_tasks", imported):
                self.assertEqual(receive(), [unreal.load_asset(nested + "/AutoName")])
            with patch.object(unreal._AssetTools, "import_asset_tasks", return_value=None):
                self.assertEqual(receive(), [], "failed import must not reuse stale meshes")
                # A resend can update a mesh in place instead of adding a path.
                same = unreal.load_asset(nested + "/AutoName")
                data = same.props["asset_import_data"] = Mock()
                data.get_first_filename.return_value = os.path.join(tmp, "older", "Oak_LOD0.glb")
                self.assertEqual(receive(), [])
                data.get_first_filename.return_value = filename
                self.assertEqual(receive(), [same])
                current = add(root + "/Current")
                with patch.object(unreal.AssetImportTask, "get_objects", return_value=[current], create=True):
                    self.assertEqual(receive(), [current])


if __name__ == "__main__":
    unittest.main()
