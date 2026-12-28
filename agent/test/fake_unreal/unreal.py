"""A stand-in for the `unreal` module of the Unreal editor, for testing plugins/unreal.

It is strict about names: only the classes, properties, enum values and material pins that the
receiver should be using exist, so a misspelling fails the test. It is no proof the real editor
behaves the same; the names follow Epic's Python API reference (5.1 and 5.8).
"""

import json
import os
import sys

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
    "MaterialProperty", "MP_BASE_COLOR MP_METALLIC MP_ROUGHNESS MP_NORMAL MP_AMBIENT_OCCLUSION"
)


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


class StaticMesh(_Object):
    def __init__(self):
        super().__init__()
        self.lods = [None]


class _Expression(_Object):
    INPUTS = ()
    OUTPUTS = ("",)


def _expression(name, props="", inputs=(), outputs=("",)):
    full = "MaterialExpression" + name
    globals()[full] = type(full, (_Expression,), {"PROPS": tuple(props.split()), "INPUTS": inputs, "OUTPUTS": outputs})


_expression("TextureCoordinate")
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
            IMPORTS.append(path)
            t.imported_object_paths = [path + "." + t.destination_name]

    def create_asset(self, asset_name, package_path, asset_class, factory):
        want = {Material: MaterialFactoryNew, MaterialInstanceConstant: MaterialInstanceConstantFactoryNew}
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
    def set_lods_with_notification(self, mesh, options, apply):
        mesh.lods = [None] * len(options.reduction_settings)
        return len(mesh.lods)

    def remove_lods(self, mesh):
        del mesh.lods[1:]

    def set_lod_from_static_mesh(self, mesh, index, source, source_lod, reuse_slots):
        mesh.lods += [None] * (index + 1 - len(mesh.lods))
        mesh.lods[index] = source.path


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
        out[path] = o
    return json.loads(json.dumps({"assets": out, "imports": IMPORTS, "created": CREATED, "log": LOG}))
