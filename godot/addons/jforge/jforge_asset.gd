@tool
class_name JForgeAsset
extends Node3D
## Runtime setup for an asset exported from jForge.
##
## The scene root holds one instanced GLB per LOD, named LOD0, LOD1, LOD2.
## This script switches them by distance (visibility ranges), swaps the imported
## materials for the jForge foliage shader (alpha cutout + wind), and exposes the
## settings below in the Inspector.

const FOLIAGE_SHADER := preload("res://addons/jforge/jforge_foliage.gdshader")
# Single-sided copy of the foliage shader. jForge exports grass blades and leaf
# cards with their back faces already built in (each side has its own normals),
# so those materials must keep back-face culling: with culling off Godot draws
# both copies and flips the normals of the back-facing one, which shades the
# plant dark and blotchy.
static var _cull_back_shader: Shader

## Distances (metres) at which LOD0 -> LOD1 and LOD1 -> LOD2 switch.
@export var lod_distances: PackedFloat32Array = PackedFloat32Array([25.0, 60.0]):
	set(v):
		lod_distances = v
		_apply_lods()
## Hide the last LOD beyond this distance. 0 means never hide.
@export var cull_distance: float = 0.0:
	set(v):
		cull_distance = v
		_apply_lods()
## Distance over which LODs cross-fade. 0 switches instantly.
@export var lod_fade: float = 4.0:
	set(v):
		lod_fade = v
		_apply_lods()

@export_group("Wind")
@export var wind_enabled: bool = true:
	set(v):
		wind_enabled = v
		_update_wind()
@export_range(0.0, 2.0, 0.01) var wind_strength: float = 0.35:
	set(v):
		wind_strength = v
		_update_wind()
@export var wind_speed: float = 1.2:
	set(v):
		wind_speed = v
		_update_wind()
## Height of the asset in metres. Sway grows towards the top. jForge fills this in.
@export var wind_height: float = 3.0:
	set(v):
		wind_height = v
		_update_wind()
@export var wind_direction: Vector2 = Vector2(1.0, 0.3):
	set(v):
		wind_direction = v
		_update_wind()
@export_range(0.0, 1.0, 0.01) var flutter: float = 0.35:
	set(v):
		flutter = v
		_update_wind()
## How far main limbs swing on their own phase (needs a jForge export with wind data).
@export_range(0.0, 2.0, 0.01) var limb_sway: float = 1.0:
	set(v):
		limb_sway = v
		_update_wind()

@export_group("Rendering")
## Nearest texture filtering for a pixelated look. jForge sets this from the asset's Texture filtering.
@export var pixel_filter: bool = false:
	set(v):
		pixel_filter = v
		for sm in _materials:
			sm.set_shader_parameter("nearest_filter", pixel_filter)
@export var cast_shadows: bool = true:
	set(v):
		cast_shadows = v
		_apply_shadows()

var _materials: Array[ShaderMaterial] = []
var _ready_done := false


func _ready() -> void:
	_setup_materials()
	_apply_lods()
	_apply_shadows()
	_update_wind()
	_ready_done = true


func _lod_nodes() -> Array[Node3D]:
	var out: Array[Node3D] = []
	var i := 0
	while true:
		var n := get_node_or_null("LOD%d" % i)
		if n == null:
			break
		out.append(n as Node3D)
		i += 1
	return out


func _meshes(root: Node) -> Array[MeshInstance3D]:
	var out: Array[MeshInstance3D] = []
	var stack: Array[Node] = [root]
	while not stack.is_empty():
		var n: Node = stack.pop_back()
		if n is MeshInstance3D:
			out.append(n)
		stack.append_array(n.get_children())
	return out


func _setup_materials() -> void:
	_materials.clear()
	var cache := {}
	for m in _meshes(self):
		if m.mesh == null:
			continue
		for s in m.mesh.get_surface_count():
			var src := m.mesh.surface_get_material(s)
			if src == null:
				continue
			if not cache.has(src):
				cache[src] = _convert(src)
			if cache[src] != null:
				m.set_surface_override_material(s, cache[src])
				# Per-vertex wind data from jForge (glTF TEXCOORD_2/3 -> CUSTOM0).
				if m.mesh.surface_get_format(s) & Mesh.ARRAY_FORMAT_CUSTOM0:
					(cache[src] as ShaderMaterial).set_shader_parameter("use_wind_data", true)


func _convert(src: Material) -> ShaderMaterial:
	if src is ShaderMaterial:
		return null
	var sm := ShaderMaterial.new()
	sm.shader = FOLIAGE_SHADER
	if src is BaseMaterial3D:
		var b := src as BaseMaterial3D
		if b.cull_mode == BaseMaterial3D.CULL_BACK:
			sm.shader = _single_sided_shader()
		sm.set_shader_parameter("albedo_color", b.albedo_color)
		if b.albedo_texture != null:
			sm.set_shader_parameter("albedo_texture", b.albedo_texture)
			sm.set_shader_parameter("albedo_texture_nearest", b.albedo_texture)
			sm.set_shader_parameter("use_texture", true)
		sm.set_shader_parameter("use_vertex_color", b.vertex_color_use_as_albedo)
		sm.set_shader_parameter("roughness", b.roughness)
		if b.transparency == BaseMaterial3D.TRANSPARENCY_ALPHA_SCISSOR:
			sm.set_shader_parameter("alpha_scissor", b.alpha_scissor_threshold)
	sm.set_shader_parameter("nearest_filter", pixel_filter)
	_materials.append(sm)
	return sm


static func _single_sided_shader() -> Shader:
	if _cull_back_shader == null:
		_cull_back_shader = Shader.new()
		_cull_back_shader.code = FOLIAGE_SHADER.code.replace("cull_disabled", "cull_back")
	return _cull_back_shader


func _update_wind() -> void:
	for sm in _materials:
		sm.set_shader_parameter("wind_strength", wind_strength if wind_enabled else 0.0)
		sm.set_shader_parameter("wind_speed", wind_speed)
		sm.set_shader_parameter("wind_height", wind_height)
		sm.set_shader_parameter("wind_direction", wind_direction)
		sm.set_shader_parameter("flutter", flutter)
		sm.set_shader_parameter("limb_sway", limb_sway)


func _apply_lods() -> void:
	if not is_inside_tree() and not _ready_done:
		return
	var lods := _lod_nodes()
	for i in lods.size():
		var begin := 0.0 if i == 0 else _distance(i - 1)
		var end := 0.0
		if i < lods.size() - 1:
			end = _distance(i)
		else:
			end = cull_distance
		for m in _meshes(lods[i]):
			m.visibility_range_begin = begin
			m.visibility_range_end = end
			m.visibility_range_begin_margin = lod_fade if i > 0 else 0.0
			m.visibility_range_end_margin = lod_fade if (end > 0.0) else 0.0
			m.visibility_range_fade_mode = (
				GeometryInstance3D.VISIBILITY_RANGE_FADE_SELF if lod_fade > 0.0
				else GeometryInstance3D.VISIBILITY_RANGE_FADE_DISABLED
			)


func _distance(i: int) -> float:
	if i < lod_distances.size():
		return lod_distances[i]
	if lod_distances.is_empty():
		return 30.0 * (i + 1)
	return lod_distances[lod_distances.size() - 1] * (i + 2 - lod_distances.size())


func _apply_shadows() -> void:
	for m in _meshes(self):
		if m.name == "Impostor":
			continue
		m.cast_shadow = (
			GeometryInstance3D.SHADOW_CASTING_SETTING_ON if cast_shadows
			else GeometryInstance3D.SHADOW_CASTING_SETTING_OFF
		)
