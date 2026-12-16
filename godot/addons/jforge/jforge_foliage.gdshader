// jForge foliage shader for Godot 4.
// Alpha-cutout leaf cards, optional vertex colour, and height-weighted wind sway.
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
	VERTEX.xz += dir * sway * k * wind_strength * wind_height * 0.06;
	VERTEX.xz += vec2(sin(t * 5.0 + VERTEX.x * 3.0 + ph), cos(t * 4.3 + VERTEX.z * 3.0)) * k * flutter * wind_strength * wind_height * 0.02;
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
		ALPHA = c.a;
		ALPHA_SCISSOR_THRESHOLD = alpha_scissor;
		ALPHA_ANTIALIASING_EDGE = alpha_to_coverage ? 0.3 : 0.0;
		ALPHA_TEXTURE_COORDINATE = UV * vec2(textureSize(albedo_texture, 0));
	}
}
