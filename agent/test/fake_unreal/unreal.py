"""A stand-in for the `unreal` module of the Unreal editor, for testing plugins/unreal.

It is strict about names: only the classes, properties, enum values and material pins that the
receiver should be using exist, so a misspelling fails the test. It is no proof the real editor
behaves the same; the names follow Epic's Python API reference (5.1 and 5.8).
"""

import json
import os
import sys
import struct

LOG = {"info": [], "warning": [], "error": []}
ASSETS = {}
IMPORTS = []
CREATED = []
TICKS = {}


def log(m):
    LOG["info"].append(str(m))


def log_warning(m):
    LOG["warning"].append(str(m))


def log_error(m):
    LOG["error"].append(str(m))


class Paths:
    @staticmethod
    def project_saved_dir():
        return os.environ["FAKE_UE_SAVED"]


def register_slate_post_tick_callback(fn):
    handle = object()
    TICKS[handle] = fn
    return handle


def unregister_slate_post_tick_callback(handle):
    TICKS.pop(handle, None)


def _enum(name, values):
    return type(name, (), {v: "%s.%s" % (name, v) for v in values.split()})


TextureCompressionSettings = _enum("TextureCompressionSettings", "TC_DEFAULT TC_NORMALMAP TC_MASKS TC_GRAYSCALE")
TextureFilter = _enum("TextureFilter", "TF_NEAREST TF_BILINEAR TF_TRILINEAR TF_DEFAULT")
MaterialSamplerType = _enum("MaterialSamplerType", "SAMPLERTYPE_COLOR SAMPLERTYPE_NORMAL SAMPLERTYPE_MASKS")
MaterialProperty = _enum(
    "MaterialProperty", "MP_WORLD_POSITION_OFFSET MP_EMISSIVE_COLOR MP_OPACITY_MASK MP_SUBSURFACE_COLOR MP_BASE_COLOR MP_METALLIC MP_ROUGHNESS MP_NORMAL MP_AMBIENT_OCCLUSION"
)


MaterialShadingModel = _enum("MaterialShadingModel", "MSM_TWO_SIDED_FOLIAGE")
BlendMode = _enum("BlendMode", "BLEND_MASKED")
CustomMaterialOutputType = _enum("CustomMaterialOutputType", "CMOT_FLOAT3 CMOT_FLOAT1")


class LinearColor:
    def __init__(self, r=0.0, g=0.0, b=0.0, a=1.0):
        self.rgba = [r, g, b, a]


class _Object:
    PROPS = ()

    def __init__(self):
        self.props = {}
        self.path = None

    def get_name(self):
        return self.path.rsplit("/", 1)[1]

    def set_editor_property(self, k, v):
        if k not in self.PROPS:
            raise AttributeError("%s has no editor property %r" % (type(self).__name__, k))
        self.props[k] = v

    def get_editor_property(self, k):
        if k not in self.PROPS:
            raise AttributeError(k)
        return self.props.get(k)


class Texture2D(_Object):
    PROPS = ("compression_settings", "srgb", "flip_green_channel", "filter")

    def __init__(self):
        super().__init__()
        # what a PNG gets on import; the receiver has to set what differs
        self.props = {"compression_settings": TextureCompressionSettings.TC_DEFAULT, "srgb": True,
                      "flip_green_channel": False, "filter": TextureFilter.TF_DEFAULT}
        self.source = b""


class StaticMaterial(_Object):
    PROPS = ("material_interface", "material_slot_name", "imported_material_slot_name")

    def __init__(self, path, name):
        super().__init__()
        self.props.update(material_interface=path, material_slot_name=name, imported_material_slot_name=name)


class StaticMesh(_Object):
    PROPS = ("body_setup", "static_materials", "asset_import_data")

    @property
    def materials(self):
        return {i: slot.props["material_interface"] for i, slot in enumerate(self.props["static_materials"])}

    def set_material(self, slot, material):
        self.props["static_materials"][slot].props["material_interface"] = material.path

    def get_num_sections(self, lod):
        return len(self.sections[lod])

    def __init__(self):
        super().__init__()
        self.lods = [None]
        self.sections = [[]]
        self.tags = {}
        self.shadows = {}
        self.nanite = {}
        self.collision = None
        self.props["static_materials"] = []
        self.props["body_setup"] = BodySetup()
        self.props["body_setup"].props.update(agg_geom=KAggregateGeom(), collision_trace_flag=CollisionTraceFlag.CTF_USE_DEFAULT)


class _Expression(_Object):
    INPUTS = ()
    OUTPUTS = ("",)


def _expression(name, props="", inputs=(), outputs=("",)):
    full = "MaterialExpression" + name
    globals()[full] = type(full, (_Expression,), {"PROPS": tuple(props.split()), "INPUTS": inputs, "OUTPUTS": outputs})


_expression("TextureCoordinate", "coordinate_index")
_expression("Time")
_expression("Custom", "inputs code output_type")
_expression("CollectionParameter", "collection parameter_name")
_expression("ScalarParameter", "parameter_name default_value")
_expression("VectorParameter", "parameter_name default_value", outputs=("", "R", "G", "B", "A"))
_expression("TextureSampleParameter2D", "parameter_name texture sampler_type", ("UVs",), ("RGB", "R", "G", "B", "A"))
_expression("Multiply", inputs=("A", "B"))
_expression("Divide", inputs=("A", "B"))
_expression("AppendVector", inputs=("A", "B"))
_expression("Constant", "r")
_expression("VertexColor", outputs=("", "R", "G", "B", "A"))
_expression("StaticSwitchParameter", "parameter_name default_value", ("True", "False"))


class Material(_Object):
    PROPS = ("two_sided", "shading_model", "blend_mode")

    def __init__(self):
        super().__init__()
        self.expressions = []
        self.wires = {}  # (expression, input) -> (expression, output)
        self.outputs = {}  # MaterialProperty -> (expression, output)
        self.compiled = False
        self.edits = 0

    def parameters(self, cls):
        return {e.props["parameter_name"]: e for e in self.expressions if type(e).__name__ == "MaterialExpression" + cls}


class MaterialInstanceConstant(_Object):
    def __init__(self):
        super().__init__()
        self.parent = None
        self.textures = {}
        self.scalars = {}
        self.vectors = {}
        self.tags = {}


class Factory:
    pass


class MaterialFactoryNew(Factory):
    pass


class MaterialInstanceConstantFactoryNew(Factory):
    pass


class MaterialParameterCollectionFactoryNew(Factory):
    pass


class FoliageType_InstancedStaticMeshFactory(Factory):
    pass


class MaterialParameterCollection(_Object):
    PROPS = ("scalar_parameters", "vector_parameters")


class CollectionScalarParameter(_Object):
    PROPS = ("parameter_name", "default_value")


class CollectionVectorParameter(CollectionScalarParameter):
    pass


CollisionEnabled = _enum("CollisionEnabled", "NO_COLLISION QUERY_ONLY QUERY_AND_PHYSICS")


class BodyInstance(_Object):
    PROPS = ("collision_profile_name", "collision_enabled")


class FoliageType_InstancedStaticMesh(_Object):
    PROPS = ("mesh", "scale_x", "ground_slope_angle", "density", "cull_distance", "cast_shadow", "body_instance")

    def __init__(self):
        super().__init__()
        self.tags = {}
        self.props["body_instance"] = BodyInstance()
        self.props["body_instance"].props.update(collision_profile_name="NoCollision",
                                                 collision_enabled=CollisionEnabled.NO_COLLISION)


class FloatInterval(_Object):
    PROPS = ("min", "max")


class Int32Interval(FloatInterval):
    pass


class CustomInput(_Object):
    PROPS = ("input_name",)


class MeshNaniteSettings(_Object):
    PROPS = ("enabled", "preserve_area")


class KSphylElem(_Object):
    PROPS = ("center", "rotation", "length", "radius")


class KBoxElem(_Object):
    PROPS = ("center", "rotation", "x", "y", "z")


class KAggregateGeom(_Object):
    PROPS = ("sphyl_elems", "box_elems")


CollisionTraceFlag = _enum("CollisionTraceFlag", "CTF_USE_DEFAULT CTF_USE_SIMPLE_AS_COMPLEX CTF_USE_SIMPLE_AND_COMPLEX CTF_USE_COMPLEX_AS_SIMPLE")


class BodySetup(_Object):
    PROPS = ("agg_geom", "collision_trace_flag")


class MathLibrary:
    @staticmethod
    def make_rot_from_z(direction):
        return direction


def Vector(x, y, z):
    return [x, y, z]


def Quat(x, y, z, w):
    return [x, y, z, w]


class Transform(_Object):
    PROPS = ("translation", "rotation", "scale3d")


class ScopedEditorTransaction:
    def __init__(self, title):
        self.title = title

    def __enter__(self):
        return self

    def __exit__(self, *exc):
        return False


class UnrealEditorSubsystem:
    def get_editor_world(self):
        return "Test"


class InstancedFoliageActor:
    layers = {}

    @classmethod
    def remove_all_instances(cls, world, ft):
        cls.layers.pop(ft.path, None)

    @classmethod
    def add_instances(cls, world, ft, transforms):
        cls.layers.setdefault(ft.path, []).extend([t.props for t in transforms])



def _asset_path(p):
    return p.split(".")[0]


def load_asset(path):
    return ASSETS.get(_asset_path(path))


class AssetImportTask:
    _PROPS = ("filename", "destination_path", "destination_name", "automated", "replace_existing", "save",
              "imported_object_paths")

    def __init__(self):
        for p in self._PROPS:
            object.__setattr__(self, p, None)

    def __setattr__(self, k, v):
        if k not in self._PROPS:
            raise AttributeError("AssetImportTask has no property %r" % k)
        object.__setattr__(self, k, v)


class _AssetTools:
    def import_asset_tasks(self, tasks):
        for t in tasks:
            assert t.automated and t.replace_existing, "imports must be silent and replace"
            with open(t.filename, "rb") as f:
                data = f.read()
            path = "%s/%s" % (t.destination_path, t.destination_name)
            png = data[:8] == b"\x89PNG\r\n\x1a\n"
            assert png or data[:4] == b"glTF", "not a PNG or GLB: " + t.filename
            cls = Texture2D if png else StaticMesh
            a = ASSETS.get(path)
            if not isinstance(a, cls):
                a = cls()
                a.path = path
                ASSETS[path] = a
            if png:
                a.source = data
            else:
                a.lods = [None]
                # Interchange gives every GLB its own material assets, even
                # when the material names are identical on two levels.
                doc = json.loads(data[20:20 + struct.unpack_from("<I", data, 12)[0]])
                materials = doc.get("materials") or [{}]
                a.props["static_materials"] = [
                    StaticMaterial(path + "/Material_%d" % i, m.get("name", "Material_%d" % i))
                    for i, m in enumerate(materials)]
                a.sections = [[p.get("material", 0) for p in doc["meshes"][0]["primitives"]]]
                a.shadows = {}
            IMPORTS.append(path)
            t.imported_object_paths = [path + "." + t.destination_name]

    def create_asset(self, asset_name, package_path, asset_class, factory):
        want = {Material: MaterialFactoryNew, MaterialInstanceConstant: MaterialInstanceConstantFactoryNew}
        want.update({MaterialParameterCollection: MaterialParameterCollectionFactoryNew,
                     FoliageType_InstancedStaticMesh: FoliageType_InstancedStaticMeshFactory})
        assert isinstance(factory, want[asset_class]), "wrong factory"
        path = "%s/%s" % (package_path, asset_name)
        if path in ASSETS:
            return None
        a = asset_class()
        a.path = path
        ASSETS[path] = a
        CREATED.append(path)
        return a


class AssetToolsHelpers:
    @staticmethod
    def get_asset_tools():
        return _AssetTools()


class EditorAssetLibrary:
    @staticmethod
    def does_asset_exist(path):
        return _asset_path(path) in ASSETS

    @staticmethod
    def save_loaded_asset(asset, only_if_is_dirty=True):
        assert asset.path in ASSETS
        return True

    @staticmethod
    def delete_asset(path):
        return ASSETS.pop(_asset_path(path), None) is not None

    @staticmethod
    def does_directory_exist(folder):
        return any(p.startswith(folder + "/") for p in ASSETS)

    @staticmethod
    def list_assets(folder, recursive=True):
        return [p for p in ASSETS if p.startswith(folder + "/") and (recursive or "/" not in p[len(folder) + 1:])]

    @staticmethod
    def set_metadata_tag(obj, tag, value):
        assert isinstance(value, str)
        obj.tags[tag] = value

    @staticmethod
    def get_metadata_tag(obj, tag):
        return obj.tags.get(tag, "")


class MaterialEditingLibrary:
    @staticmethod
    def create_material_expression(material, expression_class, node_pos_x=0, node_pos_y=0):
        assert issubclass(expression_class, _Expression)
        e = expression_class()
        material.expressions.append(e)
        material.edits += 1
        return e

    @staticmethod
    def connect_material_expressions(a, out, b, inp):
        if isinstance(b, MaterialExpressionCustom):
            b.INPUTS = [i.props["input_name"] for i in b.props["inputs"]]
        if out not in a.OUTPUTS or inp not in b.INPUTS:
            return False
        b_mat = next(m for m in ASSETS.values() if isinstance(m, Material) and b in m.expressions)
        assert a in b_mat.expressions
        b_mat.wires[(b, inp)] = (a, out)
        return True

    @staticmethod
    def connect_material_property(a, out, prop):
        if out not in a.OUTPUTS:
            return False
        mat = next(m for m in ASSETS.values() if isinstance(m, Material) and a in m.expressions)
        mat.outputs[prop] = (a, out)
        return True

    @staticmethod
    def recompile_material(material):
        # what the real compiler refuses: an unwired math node, or a sampler that does not fit its texture
        want = {
            MaterialSamplerType.SAMPLERTYPE_COLOR: (TextureCompressionSettings.TC_DEFAULT, True),
            MaterialSamplerType.SAMPLERTYPE_NORMAL: (TextureCompressionSettings.TC_NORMALMAP, False),
            MaterialSamplerType.SAMPLERTYPE_MASKS: (TextureCompressionSettings.TC_MASKS, False),
        }
        for e in material.expressions:
            for i in e.INPUTS:
                assert (e, i) in material.wires, "%s input %s is not wired" % (type(e).__name__, i)
            if "sampler_type" in e.PROPS:
                t = e.props["texture"]
                got = (t.props["compression_settings"], t.props["srgb"])
                assert got == want[e.props["sampler_type"]], "sampler type does not fit " + t.path
        material.compiled = True

    @staticmethod
    def set_material_instance_parent(instance, new_parent):
        instance.parent = new_parent

    # The setters return False in several engine versions even when they work: do not rely on it.
    @staticmethod
    def set_material_instance_texture_parameter_value(instance, name, value):
        assert name in instance.parent.parameters("TextureSampleParameter2D") and isinstance(value, Texture2D)
        instance.textures[name] = value
        return False

    @staticmethod
    def set_material_instance_vector_parameter_value(instance, name, value):
        assert name in instance.parent.parameters("VectorParameter")
        instance.vectors[name] = value.rgba

    @staticmethod
    def set_material_instance_scalar_parameter_value(instance, name, value):
        assert name in instance.parent.parameters("ScalarParameter")
        instance.scalars[name] = float(value)
        return False

    @staticmethod
    def get_material_instance_scalar_parameter_value(instance, name):
        if name in instance.scalars:
            return instance.scalars[name]
        return instance.parent.parameters("ScalarParameter")[name].props["default_value"]

    @staticmethod
    def update_material_instance(instance):
        assert instance.parent is not None


class StaticMeshEditorSubsystem:
    def get_nanite_settings(self, mesh):
        return MeshNaniteSettings()

    def set_nanite_settings(self, mesh, settings, apply_changes):
        mesh.nanite = settings.props

    def get_lod_count(self, mesh):
        return len(mesh.lods)

    def get_lod_material_slot(self, mesh, lod, section):
        return mesh.sections[lod][section]

    def set_lod_material_slot(self, mesh, slot, lod, section):
        assert 0 <= slot < len(mesh.materials)
        mesh.sections[lod][section] = slot

    def enable_section_cast_shadow(self, mesh, cast_shadow, lod, section):
        mesh.shadows[str((lod, section))] = cast_shadow

    def remove_collisions(self, mesh):
        mesh.collision = None
        mesh.props["body_setup"].props["agg_geom"] = KAggregateGeom()

    def set_convex_decomposition_collisions(self, mesh, count, verts, precision):
        mesh.collision = "convex"
        return True

    def set_lods_with_notification(self, mesh, options, apply):
        mesh.screen = [st.screen_size for st in options.reduction_settings]
        mesh.lods = [None] * len(options.reduction_settings)
        mesh.sections = [mesh.sections[0]] + [[] for _ in mesh.lods[1:]]
        return len(mesh.lods)

    def remove_lods(self, mesh):
        del mesh.lods[1:]
        del mesh.sections[1:]

    def set_lod_from_static_mesh(self, mesh, index, source, source_lod, reuse_slots):
        mesh.lods += [None] * (index + 1 - len(mesh.lods))
        mesh.lods[index] = source.path
        slots = mesh.props["static_materials"]
        indices = []
        for slot in source.sections[source_lod]:
            material = source.props["static_materials"][slot]
            if reuse_slots and material.props["material_interface"] in mesh.materials.values():
                indices.append(list(mesh.materials.values()).index(material.props["material_interface"]))
            else:
                indices.append(len(slots))
                slots.append(StaticMaterial(material.props["material_interface"], material.props["material_slot_name"]))
        while len(mesh.sections) <= index:
            mesh.sections.append([])
        mesh.sections[index] = indices
        return index


class StaticMeshReductionOptions:
    pass


class StaticMeshReductionSettings:
    pass


def get_editor_subsystem(cls):
    return cls()


def state():
    """Everything the receiver made, as plain JSON."""
    out = {}
    for path, a in ASSETS.items():
        kind = type(a).__name__
        o = {"class": kind}
        if isinstance(a, Texture2D):
            o.update({k: str(v).split(".")[-1] if isinstance(v, str) else v for k, v in a.props.items()})
            if a.source[:8] == b"\x89PNG\r\n\x1a\n":
                o["width"] = int.from_bytes(a.source[16:20], "big")
        elif isinstance(a, Material):
            names = {e: e.props.get("parameter_name", type(e).__name__.replace("MaterialExpression", "")) for e in a.expressions}
            o["compiled"] = a.compiled
            o["edits"] = a.edits
            o["parameters"] = sorted(e.props["parameter_name"] for e in a.expressions if "parameter_name" in e.props)
            o["outputs"] = {k.split(".")[-1]: "%s.%s" % (names[e], out_) for k, (e, out_) in a.outputs.items()}
        elif isinstance(a, MaterialInstanceConstant):
            o["parent"] = a.parent.path
            o["textures"] = {k: v.path for k, v in a.textures.items()}
            o["scalars"] = a.scalars
            o["vectors"] = a.vectors
        elif isinstance(a, StaticMesh):
            o["lods"] = a.lods
            o["sections"] = a.sections
            o["trace"] = a.props["body_setup"].props["collision_trace_flag"]
            o.update(nanite=a.nanite, materials=a.materials, shadows=a.shadows, screen=getattr(a, "screen", []))
            geom = a.props["body_setup"].props["agg_geom"].props
            o["collision"] = a.collision or {k: [shape.props for shape in v] for k, v in geom.items()}
        elif isinstance(a, MaterialParameterCollection):
            o["parameters"] = [p.props["parameter_name"] for arr in a.props.values() for p in arr]
        elif isinstance(a, FoliageType_InstancedStaticMesh):
            o["density"] = a.props["density"]
            o["mesh"] = a.props["mesh"].path
            o["body"] = a.props["body_instance"].props
            o["instances"] = InstancedFoliageActor.layers.get(path, [])
        out[path] = o
    return json.loads(json.dumps({"assets": out, "imports": IMPORTS, "created": CREATED, "log": LOG}))
