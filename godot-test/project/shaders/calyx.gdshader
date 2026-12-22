shader_type spatial;
render_mode world_vertex_coords, diffuse_burley, specular_schlick_ggx, cull_back;
#include "plant.gdshaderinc"
uniform sampler2D map : source_color, repeat_enable, filter_linear_mipmap_anisotropic;
uniform sampler2D nrm : hint_normal, repeat_enable, filter_linear_mipmap_anisotropic;
uniform vec3 base = vec3(0.19, 0.35, 0.1);
uniform vec2 rep = vec2(4.0, 3.0);
uniform bool inst = true;
uniform bool body = false;
uniform float rough = 0.55;
varying flat vec4 tint;
varying vec3 part; // x along the calyx, y kind (0 skin, .5 stalk, 1 resin head), z occlusion
varying vec3 wp;
void vertex() {
	float cao = 1.0;
	if (inst) { tint = vec4(dec(INSTANCE_CUSTOM.rgb), fract(INSTANCE_CUSTOM.a * 91.7)); cao = COLOR.r;
		part = vec3(UV2.x, UV2.y, INSTANCE_CUSTOM.a * mix(0.4, 1.0, smoothstep(0.0, 0.75, UV2.x)));
	} else { tint = vec4(dec(COLOR.rgb), COLOR.a); part = vec3(UV2.y, 0.0, UV2.x); }
	COLOR.r = cao;
	VERTEX += sway(VERTEX, TIME);
	wp = VERTEX;
}
void fragment() {
	vec2 uv = UV * rep;
	vec3 t = texture(map, uv).rgb;
	vec3 V = normalize(CAMERA_POSITION_WORLD - wp);
	vec3 N = normalize((INV_VIEW_MATRIX * vec4(NORMAL, 0.0)).xyz);
	float fr = pow(1.0 - clamp(dot(N, V), 0.0, 1.0), 2.5);
	vec3 c = base * tint.rgb * t * (inst ? COLOR.r : 1.0);
	float tip = smoothstep(0.55, 1.0, part.x);
	c *= mix(vec3(0.86, 0.95, 0.9), vec3(1.16, 1.06, 0.92), tip);          // fresher, yellower mouths; cooler bases
	c = mix(c, c * vec3(1.05, 0.93, 1.12), smoothstep(0.6, 1.0, tint.a) * 0.5); // small colour shifts from calyx to calyx
	float ao = clamp(part.z, 0.0, 1.0);
	float resin = (body ? smoothstep(0.42, 0.85, dot(t, vec3(0.34))) : smoothstep(0.74, 0.96, dot(t, vec3(0.34))));                    // painted resin heads in the skin texture
	c = mix(c, vec3(0.70, 0.74, 0.64), (resin * 0.42 + (body ? 0.06 : 0.16)) * (body ? 0.5 : 1.0) * mix(0.55, 1.0, ao));
	c = mix(c, vec3(0.62, 0.66, 0.56), fr * 0.42 * ao);                       // the frost shows as a silvery edge
	NORMAL_MAP = texture(nrm, uv).xyz;
	NORMAL_MAP_DEPTH = body ? 0.7 : 0.9;
	ROUGHNESS = 0.68; SPECULAR = 0.4;
	BACKLIGHT = c * vec3(0.5, 0.55, 0.2) * ao;
	if (part.y > 0.75) { // a resin head: milky glass, some turned amber
		float am = step(0.9, fract(tint.a * 7.0 + floor(UV.x * 40.0) * 0.37));
		c = mix(vec3(0.80, 0.83, 0.76), vec3(0.75, 0.46, 0.16), am);
		c = mix(c * 0.62, vec3(0.95), fr);
		ROUGHNESS = 0.12; SPECULAR = 0.8; BACKLIGHT = c * 0.6; NORMAL_MAP_DEPTH = 0.0;
		EMISSION = c * 0.05 * lamp_on * ao;
	} else if (part.y > 0.2) { c = vec3(0.60, 0.68, 0.50); ROUGHNESS = 0.25; BACKLIGHT = c * 0.6; NORMAL_MAP_DEPTH = 0.0; }
	else {
		vec3 H = normalize(V + normalize(lamp_pos - wp));
		if (!body) EMISSION = vec3(1.0, 0.98, 0.92) * glint(UV * vec2(1.0, 0.8), N, H, tint.a * 31.0) * 3.0 * ao * lamp_on;
	}
	ALBEDO = c; AO = ao; AO_LIGHT_AFFECT = 0.55;
}
