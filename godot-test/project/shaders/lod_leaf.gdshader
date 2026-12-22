shader_type spatial;
render_mode cull_disabled;
// Light version of the whole plant, drawn many times over for a full warehouse.
global uniform float lamp_on;
uniform sampler2D map : source_color, filter_linear_mipmap;
varying vec3 tint;
vec3 dec(vec3 c) { return c * c * 1.6; }
void vertex() {
	float h = max(VERTEX.y * 100.0, 0.0), t = TIME + INSTANCE_CUSTOM.a * 40.0;
	float k = h * h * 0.00000042 * (0.55 + 0.45 * sin(t * 0.31));
	VERTEX.x += (sin(t * 0.9) + 0.3 * sin(t * 1.9)) * k; VERTEX.z += cos(t * 0.7) * k * 0.6;
	tint = dec(COLOR.rgb) * INSTANCE_CUSTOM.rgb;
}
void fragment() {
	vec4 q = texture(map, UV); vec3 c = q.rgb * tint; ALBEDO = c; BACKLIGHT = c * vec3(1.1, 1.3, 0.35);
	ALPHA = q.a; ALPHA_SCISSOR_THRESHOLD = 0.35;
	ROUGHNESS = 0.65; SPECULAR = 0.35;
	AO = clamp(UV2.x, 0.0, 1.0); AO_LIGHT_AFFECT = 0.7;
}
