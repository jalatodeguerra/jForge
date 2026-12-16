// jForge foliage shader for Godot 4.
// Alpha-cutout leaf cards, optional vertex colour, and wind sway.
// Wind: meshes exported by jForge carry per-vertex wind data in CUSTOM0
// (glTF TEXCOORD_2/3): x = weight along the branches, y = limb phase,
// z = bend from the limb base, w = flutter (leaves). With it the trunk sways,
// each main limb swings on its own phase and leaves flutter. Older exports
// without it fall back to height-weighted sway.
// JForgeAsset builds one ShaderMaterial per imported material and drives the wind uniforms.
shader_type spatial;
render_mode cull_disabled, depth_draw_opaque;

uniform vec4 albedo_color : source_color = vec4(1.0);
uniform sampler2D albedo_texture : source_color, filter_linear_mipmap, repeat_disable;
// Same texture with nearest sampling, used when nearest_filter is on (pixel-art look).
uniform sampler2D albedo_texture_nearest : source_color, filter_nearest_mipmap, repeat_disable;
uniform bool nearest_filter = false;
uniform bool use_texture = false;
uniform bool use_vertex_color = false;
uniform float alpha_scissor : hint_range(0.0, 1.0) = 0.0;
// Alpha to coverage on cutout edges: softer, denser-looking leaf cards when MSAA is on.
uniform bool alpha_to_coverage = true;
uniform float roughness : hint_range(0.0, 1.0) = 0.9;

uniform float wind_strength : hint_range(0.0, 2.0) = 0.35;
uniform float wind_speed = 1.2;
uniform float wind_height = 3.0;
uniform vec2 wind_direction = vec2(1.0, 0.3);
uniform float flutter : hint_range(0.0, 1.0) = 0.35;
// Set by JForgeAsset when the mesh has CUSTOM0 wind data.
uniform bool use_wind_data = false;
// How far main limbs swing on their own, relative to the whole-asset sway.
uniform float limb_sway : hint_range(0.0, 2.0) = 1.0;
// Alpha-tested leaves thin out in distant mipmaps. This raises alpha with the
// mip level so leaf cards keep their coverage far away (0 turns it off).
uniform float mip_alpha_boost : hint_range(0.0, 1.0) = 0.25;

varying vec4 v_color;

void vertex() {
	v_color = COLOR;
	// Weight grows with height above the asset origin, so the base stays planted.
	float k = clamp(VERTEX.y / max(wind_height, 0.01), 0.0, 1.0);
	k *= k;
	// Phase from world position so neighbouring instances do not move in lockstep.
	vec3 wp = MODEL_MATRIX[3].xyz;
	float ph = dot(wp.xz, vec2(0.37, 0.53));
	float t = TIME * wind_speed;
	float sway = sin(t + ph) + 0.5 * sin(t * 2.3 + ph * 1.7);
	vec2 dir = normalize(wind_direction + vec2(0.0001));
	if (use_wind_data) {
		float w = CUSTOM0.x;
		float lp = CUSTOM0.y * 6.2831853;
		float bend = CUSTOM0.z;
		float fl = CUSTOM0.w;
		float amp = wind_strength * wind_height;
		// Whole asset: planted at the root, most at the longest branch tips.
		VERTEX.xz += dir * sway * w * w * amp * 0.06;
		// Each main limb (and its twigs) on its own phase. Bend is 0 at the limb base, so joints stay attached.
		float ls = sin(t * 1.7 + lp + ph) + 0.4 * sin(t * 3.1 + lp * 1.3 + ph);
		vec2 side = vec2(-dir.y, dir.x);
		VERTEX.xz += (dir * 0.8 + side * 0.45 * cos(t * 1.3 + lp)) * ls * bend * amp * 0.035 * limb_sway;
		VERTEX.y -= abs(ls) * bend * bend * amp * 0.01 * limb_sway;
		// Leaf flutter, more towards the outside of the crown.
		vec3 f = vec3(sin(t * 6.0 + VERTEX.x * 4.0 + lp * 3.0), 0.5 * sin(t * 5.3 + VERTEX.y * 4.0 + lp), cos(t * 5.7 + VERTEX.z * 4.0 + lp * 2.0));
		VERTEX += f * fl * (0.3 + 0.7 * w) * flutter * amp * 0.012;
	} else {
		VERTEX.xz += dir * sway * k * wind_strength * wind_height * 0.06;
		VERTEX.xz += vec2(sin(t * 5.0 + VERTEX.x * 3.0 + ph), cos(t * 4.3 + VERTEX.z * 3.0)) * k * flutter * wind_strength * wind_height * 0.02;
	}
}

void fragment() {
	vec4 c = albedo_color;
	if (use_texture) {
		c *= nearest_filter ? texture(albedo_texture_nearest, UV) : texture(albedo_texture, UV);
	}
	if (use_vertex_color) {
		c.rgb *= v_color.rgb;
	}
	ALBEDO = c.rgb;
	ROUGHNESS = roughness;
	if (alpha_scissor > 0.0) {
		// Keep coverage in small mipmaps: raise alpha by the mip level the GPU is sampling.
		vec2 tc = UV * vec2(textureSize(albedo_texture, 0));
		float mip = max(0.0, 0.5 * log2(max(dot(dFdx(tc), dFdx(tc)), dot(dFdy(tc), dFdy(tc)))));
		ALPHA = clamp(c.a * (1.0 + mip * mip_alpha_boost), 0.0, 1.0);
		ALPHA_SCISSOR_THRESHOLD = alpha_scissor;
		ALPHA_ANTIALIASING_EDGE = alpha_to_coverage ? 0.3 : 0.0;
		ALPHA_TEXTURE_COORDINATE = UV * vec2(textureSize(albedo_texture, 0));
	}
}
