shader_type spatial;
render_mode world_vertex_coords, diffuse_burley, specular_schlick_ggx, cull_disabled, alpha_to_coverage;
#include "plant.gdshaderinc"
uniform sampler2D map : source_color, repeat_disable, filter_linear_mipmap_anisotropic;
uniform sampler2D nrm : hint_normal, repeat_disable, filter_linear_mipmap_anisotropic;
uniform vec3 under = vec3(2.2);
uniform float rough = 0.64;
uniform bool sugar = false;
varying vec3 wp;
varying float ph;
void vertex() {
	ph = COLOR.a;
	float t = TIME, lp = ph * 6.2831, h = max((VERTEX.y - plant_y) * 100.0, 0.0);
	float gust = 0.55 + 0.45 * sin(t * 0.31) * sin(t * 0.17), tip = UV2.y;
	float fl = sin(t * (2.0 + ph * 1.8) + lp) * (0.55 + 0.45 * sin(t * 0.45 + lp * 1.3));
	VERTEX += sway(VERTEX, t) + NORMAL * fl * tip * tip * 0.0032 * min(h * 0.03, 1.0) * wind_amp * (0.4 + gust * 0.6);
	COLOR.rgb = dec(COLOR.rgb);
	wp = VERTEX;
}
void fragment() {
	vec4 t = texture(map, UV);
	vec3 c = t.rgb * COLOR.rgb;
	c *= mix(vec3(0.92, 0.97, 0.95), vec3(1.10, 1.04, 0.9), ph);
	if (!FRONT_FACING) c *= mix(vec3(1.0), under, 0.55);
	float ao = clamp(UV2.x, 0.0, 1.0);
	ALBEDO = c;
	ROUGHNESS = FRONT_FACING ? rough * 0.82 : 0.85; SPECULAR = 0.45;
	NORMAL_MAP = texture(nrm, UV).xyz;
	BACKLIGHT = c * vec3(1.15, 1.35, 0.35) * 0.9;
	AO = ao; AO_LIGHT_AFFECT = 0.45;
	if (sugar) {
		vec3 V = normalize(CAMERA_POSITION_WORLD - wp), N = normalize((INV_VIEW_MATRIX * vec4(NORMAL, 0.0)).xyz);
		EMISSION = vec3(1.0, 0.98, 0.92) * glint(UV * vec2(0.5, 2.0), N, normalize(V + normalize(lamp_pos - wp)), ph * 31.0) * 2.5 * ao * lamp_on * (1.0 - UV2.y);
	}
	ALPHA = t.a; ALPHA_SCISSOR_THRESHOLD = 0.4; ALPHA_ANTIALIASING_EDGE = 0.3; ALPHA_TEXTURE_COORDINATE = UV * vec2(textureSize(map, 0));
}
