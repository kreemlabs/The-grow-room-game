shader_type spatial;
render_mode world_vertex_coords, cull_back;
#include "plant.gdshaderinc"
uniform sampler2D map : source_color, repeat_enable, filter_linear_mipmap_anisotropic;
uniform sampler2D nrm : hint_normal, repeat_enable, filter_linear_mipmap_anisotropic;
uniform vec3 base = vec3(1.0);
uniform bool hair = false;
uniform bool textured = true;
void vertex() { VERTEX += sway(VERTEX, TIME); COLOR.rgb = dec(COLOR.rgb); }
void fragment() {
	vec3 c = base * COLOR.rgb;
	if (textured) { c *= texture(map, UV).rgb; NORMAL_MAP = texture(nrm, UV).xyz; }
	if (hair) c *= 0.74;
	ALBEDO = c; ROUGHNESS = hair ? 0.42 : 0.6; SPECULAR = 0.45;
	BACKLIGHT = hair ? c * 0.6 : c * 0.12;
	AO = UV2.x; AO_LIGHT_AFFECT = 0.5;
}
