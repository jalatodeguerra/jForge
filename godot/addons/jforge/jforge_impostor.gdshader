// Octahedral impostor for jForge assets: a camera-facing quad that shows the nearest baked view.
// The atlas is a frames x frames grid (hemi-octahedral directions, u = x+z, v = x-z).
shader_type spatial;
render_mode unshaded, cull_disabled, shadows_disabled;

uniform sampler2D atlas : source_color, filter_linear;
uniform int frames = 8;
uniform float size = 2.0;
uniform float center_y = 1.0;
uniform float alpha_cut = 0.5;

varying vec2 v_local;
varying vec3 v_dir;

vec2 oct(vec3 d) {
	d.y = max(d.y, 0.0);
	d /= (abs(d.x) + abs(d.y) + abs(d.z));
	return vec2(d.x + d.z, d.x - d.z) * 0.5 + 0.5;
}

vec4 frame_at(vec2 ij) {
	vec2 img = (ij + v_local) / float(frames);
	return texture(atlas, img);
}

void vertex() {
	vec3 org = MODEL_MATRIX[3].xyz;
	float sc = length(MODEL_MATRIX[0].xyz);
	vec3 ctr = org + vec3(0.0, center_y * length(MODEL_MATRIX[1].xyz), 0.0);
	vec3 dir = normalize(CAMERA_POSITION_WORLD - ctr);
	vec3 right = abs(dir.y) > 0.999 ? vec3(1.0, 0.0, 0.0) : normalize(cross(vec3(0.0, 1.0, 0.0), dir));
	vec3 up = cross(dir, right);
	vec3 wp = ctr + (right * VERTEX.x + up * VERTEX.y) * size * sc;
	v_local = vec2(VERTEX.x + 0.5, 0.5 - VERTEX.y);
	vec3 lx = normalize(MODEL_MATRIX[0].xyz);
	vec3 ly = normalize(MODEL_MATRIX[1].xyz);
	vec3 lz = normalize(MODEL_MATRIX[2].xyz);
	v_dir = vec3(dot(dir, lx), dot(dir, ly), dot(dir, lz));
	POSITION = PROJECTION_MATRIX * VIEW_MATRIX * vec4(wp, 1.0);
}

void fragment() {
	float n = float(frames);
	vec2 g = oct(v_dir) * (n - 1.0);
	vec2 i0 = clamp(floor(g), vec2(0.0), vec2(n - 2.0));
	vec2 f = g - i0;
	vec4 a = frame_at(i0);
	vec4 b = frame_at(i0 + vec2(1.0, 0.0));
	vec4 c = frame_at(i0 + vec2(0.0, 1.0));
	vec4 d = frame_at(i0 + vec2(1.0, 1.0));
	float wa = (1.0 - f.x) * (1.0 - f.y);
	float wb = f.x * (1.0 - f.y);
	float wc = (1.0 - f.x) * f.y;
	float wd = f.x * f.y;
	float al = a.a * wa + b.a * wb + c.a * wc + d.a * wd;
	if (al < alpha_cut) {
		discard;
	}
	ALBEDO = (a.rgb * a.a * wa + b.rgb * b.a * wb + c.rgb * c.a * wc + d.rgb * d.a * wd) / max(al, 0.001);
}
