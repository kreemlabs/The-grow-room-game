// Shared by every part of the plant. The sway matches the web game: a slow bend that grows with height.
global uniform float wind_amp;
global uniform vec3 lamp_pos;
global uniform float lamp_on;
global uniform float plant_y;
vec3 sway(vec3 w, float t) {
	float h = max((w.y - plant_y) * 100.0, 0.0);
	float gust = 0.55 + 0.45 * sin(t * 0.31) * sin(t * 0.17);
	float k = h * h * 0.000035 * wind_amp * gust * 0.01;
	return vec3((sin(t * 0.9) + 0.3 * sin(t * 1.9)) * k, 0.0, cos(t * 0.7) * k * 0.6);
}
vec3 dec(vec3 c) { return c * c * 1.6; }
float h21(vec2 p) { p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
// Resin glints: each cell of the skin holds one tiny glassy head facing its own way, so they flash as you turn the plant.
float glint(vec2 uv, vec3 n, vec3 hv, float seed) {
	float px = max(length(dFdx(uv)), length(dFdy(uv)));
	float lod = max(log2(px * 1.6) , -7.0);
	vec2 sc = vec2(exp2(-ceil(lod)));
	vec2 c = floor(uv * sc), f = fract(uv * sc) - 0.5;
	float a = h21(c + seed), b = h21(c + seed + 17.3), e = h21(c + seed + 41.7);
	vec3 r = normalize(n + (vec3(a, b, e) * 2.0 - 1.0) * 0.75);
	float d = max(dot(r, hv), 0.0);
	return pow(d, 260.0) * smoothstep(0.5, 0.1, length(f)) * step(0.35, e);
}
