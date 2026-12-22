extends Node3D
# TGRG Godot test: one grow tent, one White Widow, copied from the web game.

const HOME_T := Vector3(0.0, 0.78, 0.02)
const VIEWS := {
	"Tent": [Vector3(0.02, 0.86, 0.0), 0.2, 0.06, 3.55],
	"Plant": [Vector3(0.0, 0.70, 0.03), 0.45, 0.12, 1.75],
	"Bud": [Vector3.ZERO, 0.5, 0.12, 0.42],
	"Trichomes": [Vector3.ZERO, 0.5, 0.18, 0.062],
	"Warehouse": [Vector3(0.0, 0.75, 0.0), 0.32, 0.42, 11.5],
}
const CY := Color(0.36, 0.95, 0.96)

var cam := Camera3D.new()
var world: Node3D
var plant: Node3D
var tgt := HOME_T; var yaw := 0.2; var pit := 0.06; var dist := 3.5
var g_tgt := HOME_T; var g_yaw := 0.2; var g_pit := 0.06; var g_dist := 3.5
var touches := {}
var pinch := 0.0; var pinch_c := Vector2.ZERO; var tap_t := 0.0; var tap_p := Vector2.ZERO; var moved := 0.0
var clusters := {}      # k -> {c, far:[], near:[], mid:[], hi:[], macro:[], tier}
var leaf_far: Array = []; var leaf_near: Array = []
var shapes: Dictionary
var wh: Node3D; var in_wh := false; var slots: Array = []; var bench := 0.14; var lod_mm := {}; var hero := -1; var sun: DirectionalLight3D; var lod_of := []; var tints := []
var bench_t := -99.0; var bench_f := 0; var bench_w := 0.0; var result: Label
var bud := Vector3(0, 0.9, 0)
var lamp: SpotLight3D; var fills: Array = []; var env: Environment; var lamp_mats: Array = []; var probe: ReflectionProbe
var lit := true; var light_k := 1.0; var smooth_mode := false; var drift := false
var info: Label; var btns := {}; var loading: Control
var fps_acc := 0.0; var fps_n := 0; var worst := 0.0
var shot_mode := ""

func _ready() -> void:
	for a in OS.get_cmdline_user_args():
		if a.begins_with("shot="): shot_mode = a.substr(5)
	_ui()
	add_child(cam); cam.fov = 36; cam.near = 0.02; cam.far = 20
	ResourceLoader.load_threaded_request("res://scenes/world.scn", "", true)
	set_process(false); _wait_load()

func _wait_load() -> void:
	while ResourceLoader.load_threaded_get_status("res://scenes/world.scn") == ResourceLoader.THREAD_LOAD_IN_PROGRESS:
		await get_tree().process_frame
	var ps: PackedScene = ResourceLoader.load_threaded_get("res://scenes/world.scn")
	world = ps.instantiate(); add_child(world); plant = world.get_node("Plant")
	_index(); _lights(); _apply_cam(1.0); set_process(true)
	await get_tree().process_frame
	loading.visible = false
	if shot_mode != "": print("loaded ", Time.get_ticks_msec()); _shots()

func _index() -> void:
	shapes = world.get_meta("shapes")
	for n in plant.get_children():
		var t: String = n.get_meta("tier")
		if t in ["shadow", "all"]: continue
		var c: Vector3 = n.get_meta("c") + plant.position
		var nm := String(n.name)
		if nm.begins_with("lf_"): leaf_far.append(n); continue
		if nm.begins_with("ln_"): leaf_near.append([n, c]); n.visible = false; continue
		var k := int(nm.split("_")[1])
		if not clusters.has(k): clusters[k] = {"c": n.get_meta("c"), "far": [], "near": [], "mm": [], "t": -1}
		clusters[k][t].append(n)
		if t != "far": n.visible = false
	for k in clusters: # the tallest cola near the front is the one the Bud view goes to
		var c: Vector3 = clusters[k].c + plant.position
		if c.y + c.z * 0.5 > bud.y + bud.z * 0.5: bud = c
	for n in world.get_node("Room").get_children():
		var m = n.mesh.surface_get_material(0)
		if m is StandardMaterial3D and m.resource_name == "lamp": lamp_mats.append(m)

func _lights() -> void:
	env = Environment.new(); env.background_mode = Environment.BG_COLOR; env.background_color = Color(0.008, 0.009, 0.011)
	env.ambient_light_source = Environment.AMBIENT_SOURCE_COLOR; env.ambient_light_color = Color(0.95, 0.93, 0.92); env.ambient_light_energy = 0.03
	env.tonemap_mode = Environment.TONE_MAPPER_AGX; env.tonemap_exposure = 1.15
	env.glow_enabled = true; env.glow_intensity = 0.35; env.glow_bloom = 0.02; env.glow_hdr_threshold = 1.3; env.glow_blend_mode = Environment.GLOW_BLEND_MODE_SOFTLIGHT
	env.adjustment_enabled = true; env.adjustment_contrast = 1.08; env.adjustment_saturation = 1.12
	var we := WorldEnvironment.new(); we.environment = env; add_child(we)
	lamp = SpotLight3D.new(); lamp.position = Vector3(0, 1.75, 0); lamp.rotation_degrees.x = -90; lamp.spot_range = 4.5; lamp.spot_angle = 52; lamp.spot_angle_attenuation = 0.55; lamp.spot_attenuation = 0.6
	lamp.light_color = Color(1.0, 0.955, 0.91); lamp.light_energy = 5.0; lamp.light_specular = 0.8; lamp.shadow_enabled = true; lamp.shadow_blur = 2.4; lamp.shadow_bias = 0.02; lamp.shadow_normal_bias = 0.8; add_child(lamp)
	# light bouncing back off the reflective walls and floor
	for f in [[Vector3(-0.5, 0.95, 0.25), 0.30], [Vector3(0.5, 0.95, 0.25), 0.30], [Vector3(0.0, 0.85, -0.5), 0.30], [Vector3(0.15, 1.0, 0.95), 0.34]]:
		var o := OmniLight3D.new(); o.position = f[0]; o.omni_range = 1.5; o.omni_attenuation = 0.8; o.light_energy = f[1]; o.light_color = Color(1.0, 0.96, 0.93); o.light_specular = 0.25; add_child(o); fills.append([o, f[1]])
	var rl := SpotLight3D.new(); rl.position = Vector3(1.1, 3.4, 2.7); add_child(rl); rl.look_at(Vector3(0, 0.6, 0)); rl.spot_range = 7; rl.spot_angle = 55; rl.light_energy = 0.8; rl.light_color = Color(1.0, 0.86, 0.72); rl.light_specular = 0.2
	probe = ReflectionProbe.new(); probe.position = Vector3(0, 1.0, 0); probe.size = Vector3(1.24, 2.02, 1.3); probe.box_projection = true; probe.update_mode = ReflectionProbe.UPDATE_ONCE; probe.interior = true
	probe.ambient_mode = ReflectionProbe.AMBIENT_ENVIRONMENT; probe.origin_offset = Vector3(0, 0.45, 0.35); probe.max_distance = 6; probe.intensity = 0.9; add_child(probe)

# ---------- the full warehouse: 24 flowering plants ----------
func _enter_wh(on: bool) -> void:
	if on == in_wh: return
	in_wh = on
	if on and wh == null:
		wh = load("res://scenes/warehouse.scn").instantiate(); add_child(wh); slots = wh.get_meta("slots"); bench = wh.get_meta("bench")
		var lods: Dictionary = wh.get_meta("lods")
		for q in ["lodA", "lodB"]:
			for part in ["solid", "leaf"]:
				var mm := MultiMesh.new(); mm.transform_format = MultiMesh.TRANSFORM_3D; mm.use_custom_data = true; mm.mesh = lods["%s_%s" % [q, part]]; mm.instance_count = slots.size()
				var n := MultiMeshInstance3D.new(); n.multimesh = mm; n.cast_shadow = GeometryInstance3D.SHADOW_CASTING_SETTING_OFF; n.custom_aabb = AABB(Vector3(-5, 0, -4), Vector3(10, 3, 8)); wh.add_child(n); lod_mm[q + part] = mm
		lod_of.resize(slots.size())
		for i in slots.size(): tints.append(Color(randf_range(1.12, 1.34), randf_range(1.16, 1.32), randf_range(1.1, 1.34), randf()))
		sun = DirectionalLight3D.new(); sun.rotation_degrees = Vector3(-82, 25, 0); sun.light_energy = 1.0; sun.light_color = Color(1.0, 0.96, 0.92); wh.add_child(sun)
	if wh: wh.visible = on
	world.get_node("Room").visible = not on; lamp.visible = not on; probe.visible = not on
	for f in fills: f[0].visible = not on
	for n in plant.get_children():
		if n.get_meta("tier") == "shadow": n.visible = not on
	hero = -1; lod_of.fill(-1); cam.fov = 50.0 if on else 36.0; info.get_parent().get_child(0).text = "WAREHOUSE" if on else "WHITE WIDOW"
	if not on: plant.transform = Transform3D(Basis(), Vector3(0, 0.305, 0)); plant.visible = true
	RenderingServer.global_shader_parameter_set("plant_y", 0.305 + (bench if on else 0.0))
	env.background_color = Color(0.05, 0.055, 0.06) if on else Color(0.008, 0.009, 0.011)
	_last_k = -1.0; _mark("Warehouse", on)

func slot_tf(i: int) -> Transform3D:
	return Transform3D(Basis(Vector3.UP, fmod(i * 2.39996, TAU) if in_wh else 0.0), Vector3(slots[i][0] * 0.01, 0.305 + bench, slots[i][1] * 0.01))

func _wh_step() -> void:
	# the nearest plant is the full-detail one, near ones the light version, far ones the lightest
	var best := -1; var bd := 1.7 if not smooth_mode else 1.2
	for i in slots.size():
		var d := cam.position.distance_to(Vector3(slots[i][0] * 0.01, 0.8 + bench, slots[i][1] * 0.01))
		if d - (0.15 if i == hero else 0.0) < bd: bd = d; best = i
	if best != hero:
		if hero >= 0: lod_of[hero] = -1
		hero = best; plant.visible = hero >= 0
		if hero >= 0: plant.transform = slot_tf(hero); lod_of[hero] = -1
		for k in clusters: clusters[k].t = -1
	var changed := false
	for i in slots.size():
		var d := cam.position.distance_to(Vector3(slots[i][0] * 0.01, 0.8, slots[i][1] * 0.01))
		var L := 2 if i == hero else (0 if d < (2.4 if smooth_mode else 3.8) + (0.2 if lod_of[i] == 0 else 0.0) else 1)
		if L != lod_of[i]: lod_of[i] = L; changed = true
	if not changed: return
	for q in 2:
		var n := 0
		for i in slots.size():
			if lod_of[i] != q: continue
			for part in ["solid", "leaf"]:
				var mm: MultiMesh = lod_mm[["lodA", "lodB"][q] + part]; mm.set_instance_transform(n, slot_tf(i)); mm.set_instance_custom_data(n, tints[i])
			n += 1
		for part in ["solid", "leaf"]: lod_mm[["lodA", "lodB"][q] + part].visible_instance_count = n

func _bench_start() -> void: # ten seconds of slow turning, then one number to remember
	bench_t = -1.5; bench_f = 0; bench_w = 0.0; result.text = "Measuring..."
func _bench_step(dt: float) -> void:
	bench_t += dt; var u := maxf(bench_t, 0.0) * 0.628; g_yaw = 0.32 + 0.5 * sin(u); g_dist = 7.6 + 3.9 * cos(u) # out, in among the plants, and out again
	if bench_t > 0.0: bench_f += 1; bench_w = maxf(bench_w, dt)
	if bench_t >= 10.0: result.text = "24 PLANTS: %d FPS average, slowest frame %d ms" % [roundi(bench_f / bench_t), roundi(bench_w * 1000)]; bench_t = -99.0

var _t_us := 0
func _process(dt: float) -> void:
	# measured on the real clock: the engine caps its own frame time, which would hide long stalls
	var now_us := Time.get_ticks_usec(); var real := (now_us - _t_us) / 1e6 if _t_us > 0 else dt; _t_us = now_us
	if bench_t > -90.0: _bench_step(real)
	if in_wh: _wh_step()
	var k := 1.0 - exp(-dt * 9.0)
	if drift and touches.is_empty(): g_yaw += dt * 0.12
	_apply_cam(k)
	light_k = lerpf(light_k, 1.0 if lit else 0.0, 1.0 - exp(-dt * 5.0))
	_light_level(light_k)
	_tiers()
	fps_acc += real; fps_n += 1; worst = maxf(worst, real)
	if fps_acc > 0.5:
		var tr := RenderingServer.get_rendering_info(RenderingServer.RENDERING_INFO_TOTAL_PRIMITIVES_IN_FRAME)
		info.text = "%d FPS   slowest %d ms   %.1fM triangles" % [roundi(fps_n / fps_acc), roundi(worst * 1000.0), tr / 1e6]
		fps_acc = 0.0; fps_n = 0; worst = 0.0

var _last_k := -1.0
func _light_level(v: float) -> void:
	if absf(v - _last_k) < 0.002: return
	_last_k = v
	lamp.light_energy = 5.0 * v; lamp.visible = v > 0.01 and not in_wh
	if sun: sun.light_energy = 1.5 * v + 0.02
	for f in fills: f[0].light_energy = f[1] * v + 0.012; f[0].light_color = Color(1.0, 0.96, 0.93).lerp(Color(0.45, 0.6, 1.0), 1.0 - v)
	env.ambient_light_energy = (0.04 + 0.42 * v) if in_wh else 0.03 + 0.05 * v
	RenderingServer.global_shader_parameter_set("lamp_on", v)
	for m in lamp_mats: m.emission_energy_multiplier = 3.2 * v

func _apply_cam(k: float) -> void:
	g_pit = clampf(g_pit, -0.35, 1.35); g_dist = clampf(g_dist, 0.04, 13.0 if in_wh else 4.2)
	tgt = tgt.lerp(g_tgt, k); yaw = lerpf(yaw, g_yaw, k); pit = lerpf(pit, g_pit, k); dist = exp(lerpf(log(dist), log(g_dist), k))
	var d := Vector3(sin(yaw) * cos(pit), sin(pit), cos(yaw) * cos(pit))
	# stay inside the tent, or come out through the open door
	var L := dist
	var lo := Vector3(-4.4, 0.1, -2.9) if in_wh else Vector3(-0.56, 0.06, -0.56); var hi := Vector3(4.4, 4.2, 2.95) if in_wh else Vector3(0.56, 1.70, 0.56)
	var ex := 99.0; var door := false
	for i in 3:
		if absf(d[i]) < 1e-5: continue
		var q := ((hi[i] if d[i] > 0 else lo[i]) - tgt[i]) / d[i]
		if q < ex: ex = maxf(q, 0.03); door = i == 2 and d[i] > 0
	if not door: L = minf(L, ex)
	else: L = minf(L, 13.0 if in_wh else 3.9)
	cam.position = tgt + d * L; cam.look_at(tgt)
	cam.near = clampf(L * 0.06, 0.004, 0.08)
	RenderingServer.global_shader_parameter_set("wind_amp", clampf(L / 1.6, 0.12, 1.0) * 1.2)

func _tiers() -> void:
	if not plant.visible: return
	var X := plant.transform; var p := cam.position; var s := 0.6 if smooth_mode else 1.0
	for k in clusters:
		var C: Dictionary = clusters[k]; var r: float = p.distance_to(X * C.c); if C.t >= 0: r += [0.02, 0.01, 0.0, -0.02][C.t] * 0.5
		var t := 0 if r > 0.85 * s else (1 if r > 0.36 * s else (2 if r > 0.17 * s else 3))
		if t == C.t: continue
		C.t = t
		for n in C.far: n.visible = t == 0
		for n in C.near: n.visible = t > 0
		for n in C.mm:
			n.visible = t > 0
			if t > 0: n.multimesh.mesh = shapes["cal_%s_%d" % [["", "mid", "hi", "macro"][t], n.get_meta("shape")]]
	var near := p.distance_to(X * Vector3(0, 0.45, 0.05)) < (0.8 if smooth_mode else 1.45)
	for n in leaf_far: n.visible = not near
	for q in leaf_near: q[0].visible = near

func _go(v: String) -> void:
	var a: Array = VIEWS[v]; var t: Vector3 = a[0]
	if v == "Bud": t = bud - Vector3(0, 0.05, 0)
	if v == "Trichomes": t = bud + Vector3(sin(a[1]), 0.1, cos(a[1])) * 0.018
	_enter_wh(v == "Warehouse"); result.text = ""; bench_t = -99.0
	g_tgt = t; g_yaw = a[1]; g_pit = a[2]; g_dist = a[3]; yaw = wrapf(yaw, -PI, PI)
	for b in VIEWS: _mark(b, b == v)
	if v == "Warehouse" and shot_mode == "": _bench_start()

func _unhandled_input(e: InputEvent) -> void:
	if e is InputEventScreenTouch:
		if e.pressed:
			if e.position.y > btns["Warehouse"].get_parent().global_position.y - 10.0: return # the buttons are not a drag area
			bench_t = -99.0 if bench_t > 0.0 else bench_t; if result.text == "Measuring...": result.text = ""
			touches[e.index] = e.position; moved = 0.0
			if touches.size() == 2: _pinch_ref()
		else:
			touches.erase(e.index)
			if moved < 14.0 and touches.is_empty():
				var now := Time.get_ticks_msec() / 1000.0
				if now - tap_t < 0.35 and tap_p.distance_to(e.position) < 70: _focus(e.position); tap_t = 0.0
				else: tap_t = now; tap_p = e.position
	elif e is InputEventScreenDrag and touches.has(e.index):
		touches[e.index] = e.position; moved += e.relative.length()
		if touches.size() == 1:
			var h := float(get_viewport().get_visible_rect().size.y)
			g_yaw -= e.relative.x / h * 5.0; g_pit += e.relative.y / h * 3.6
		elif touches.size() == 2:
			var v := touches.values(); var sp: float = maxf(v[0].distance_to(v[1]), 10.0); var c: Vector2 = (v[0] + v[1]) * 0.5
			g_dist *= pinch / sp; var w := g_dist * 0.65 / get_viewport().get_visible_rect().size.y
			var dc := c - pinch_c; g_tgt += (-cam.basis.x * dc.x + cam.basis.y * dc.y) * w
			g_tgt = g_tgt.clamp(Vector3(-4.2, 0.1, -2.7), Vector3(4.2, 2.2, 2.7)) if in_wh else g_tgt.clamp(Vector3(-0.5, 0.05, -0.5), Vector3(0.5, 1.5, 0.55)); _pinch_ref()
	elif e is InputEventMouseButton and e.pressed:
		if e.button_index == MOUSE_BUTTON_WHEEL_UP: g_dist *= 0.9
		if e.button_index == MOUSE_BUTTON_WHEEL_DOWN: g_dist *= 1.1

func _pinch_ref() -> void:
	var v := touches.values(); pinch = maxf(v[0].distance_to(v[1]), 10.0); pinch_c = (v[0] + v[1]) * 0.5

func _focus(p: Vector2) -> void: # double tap: fly to the bud under the finger
	var o := cam.project_ray_origin(p); var d := cam.project_ray_normal(p); var best := 1e9; var hit := Vector3.ZERO
	for k in clusters:
		var c: Vector3 = plant.transform * clusters[k].c; var t := (c - o).dot(d)
		if t < 0.03: continue
		var off := (o + d * t).distance_to(c)
		if off < 0.045 and t < best: best = t; hit = o + d * (t - 0.02)
	if in_wh and best > 1.5:
		var bi := -1; var bt := 1e9
		for i in slots.size():
			var c := Vector3(slots[i][0] * 0.01, 0.95, slots[i][1] * 0.01); var t := (c - o).dot(d)
			if t > 0.2 and (o + d * t).distance_to(c) < 0.45 and t < bt: bt = t; bi = i
		if bi >= 0: bench_t = -99.0; g_tgt = Vector3(slots[bi][0] * 0.01, 0.92, slots[bi][1] * 0.01); g_dist = 1.35; g_pit = 0.25
		return
	if best < 1e8: g_tgt = hit; g_dist = minf(g_dist * 0.45, 0.45)
	elif not in_wh: _go("Plant")

# ---------- controls on screen ----------
func _box(on := false) -> StyleBoxFlat:
	var s := StyleBoxFlat.new(); s.bg_color = Color(0.03, 0.09, 0.11, 0.78) if not on else Color(0.05, 0.27, 0.30, 0.9); s.border_color = Color(CY, 0.95 if on else 0.38); s.set_border_width_all(2)
	s.corner_radius_top_left = 14; s.corner_radius_bottom_right = 14; s.corner_detail = 1; s.content_margin_left = 10; s.content_margin_right = 10; s.content_margin_top = 20; s.content_margin_bottom = 20; return s
func _mark(b: String, on: bool) -> void:
	for st in ["normal", "hover", "pressed", "focus"]: btns[b].add_theme_stylebox_override(st, _box(on))
func _btn(par: Control, id: String, f: Callable) -> void:
	var b := Button.new(); b.text = id; b.size_flags_horizontal = Control.SIZE_EXPAND_FILL; b.focus_mode = Control.FOCUS_NONE; b.add_theme_font_size_override("font_size", 32); b.add_theme_color_override("font_color", Color(0.88, 0.98, 1.0)); b.custom_minimum_size.y = 104
	par.add_child(b); btns[id] = b; _mark(id, false); b.pressed.connect(f)
func _ui() -> void:
	var cl := CanvasLayer.new(); add_child(cl)
	var root := Control.new(); root.set_anchors_preset(Control.PRESET_FULL_RECT); root.mouse_filter = Control.MOUSE_FILTER_IGNORE; cl.add_child(root)
	var top := VBoxContainer.new(); top.position = Vector2(44, 96); top.mouse_filter = Control.MOUSE_FILTER_IGNORE; root.add_child(top)
	var t := Label.new(); t.text = "WHITE WIDOW"; t.add_theme_font_size_override("font_size", 46); t.add_theme_color_override("font_color", Color(0.9, 1, 1)); top.add_child(t)
	info = Label.new(); info.add_theme_font_size_override("font_size", 30); info.add_theme_color_override("font_color", CY); top.add_child(info)
	result = Label.new(); result.add_theme_font_size_override("font_size", 34); result.add_theme_color_override("font_color", Color(1, 0.86, 0.45)); top.add_child(result)
	for q in [t, info, result]: q.add_theme_color_override("font_outline_color", Color(0.01, 0.03, 0.04, 0.9)); q.add_theme_constant_override("outline_size", 12)
	var bot := VBoxContainer.new(); bot.set_anchors_and_offsets_preset(Control.PRESET_BOTTOM_WIDE); bot.offset_left = 36; bot.offset_right = -36; bot.offset_bottom = -70; bot.grow_vertical = Control.GROW_DIRECTION_BEGIN; bot.add_theme_constant_override("separation", 14); bot.mouse_filter = Control.MOUSE_FILTER_IGNORE; root.add_child(bot)
	var r1 := HBoxContainer.new(); var r2 := HBoxContainer.new()
	for r in [r2, r1]: r.add_theme_constant_override("separation", 14); r.mouse_filter = Control.MOUSE_FILTER_IGNORE; bot.add_child(r)
	for v in VIEWS: _btn(r2 if v == "Warehouse" else r1, v, _go.bind(v))
	_btn(r2, "Light", func(): lit = not lit; _mark("Light", lit))
	_btn(r2, "Spin", func(): drift = not drift; _mark("Spin", drift))
	_btn(r2, "Best detail", _quality)
	_mark("Light", true); _mark("Tent", true); _mark("Best detail", true)
	loading = ColorRect.new(); loading.color = Color(0.02, 0.03, 0.04); loading.set_anchors_preset(Control.PRESET_FULL_RECT); root.add_child(loading)
	var l := Label.new(); l.text = "Loading the plant"; l.add_theme_font_size_override("font_size", 44); l.add_theme_color_override("font_color", CY); l.set_anchors_and_offsets_preset(Control.PRESET_CENTER); l.grow_horizontal = Control.GROW_DIRECTION_BOTH; loading.add_child(l)
func _quality() -> void:
	smooth_mode = not smooth_mode; btns["Best detail"].text = "Smoother" if smooth_mode else "Best detail"
	get_viewport().scaling_3d_scale = 0.75 if smooth_mode else 1.0
	get_viewport().msaa_3d = Viewport.MSAA_2X if smooth_mode else Viewport.MSAA_4X
	for k in clusters: clusters[k].t = -1

func _touch(i: int, p: Vector2, down: bool) -> void:
	var e := InputEventScreenTouch.new(); e.index = i; e.position = p; e.pressed = down; Input.parse_input_event(e); Input.flush_buffered_events()
func _drag(i: int, p: Vector2, r: Vector2) -> void:
	var e := InputEventScreenDrag.new(); e.index = i; e.position = p; e.relative = r; Input.parse_input_event(e); Input.flush_buffered_events()
func _touch_test() -> void:
	var a := [g_yaw, g_pit, g_dist, g_tgt]; _touch(0, Vector2(150, 300), true); _drag(0, Vector2(200, 320), Vector2(50, 20)); _touch(0, Vector2(200, 320), false); print("orbit ", a, " > ", [g_yaw, g_pit])
	_touch(0, Vector2(150, 300), true); _touch(1, Vector2(250, 300), true); _drag(1, Vector2(350, 300), Vector2(100, 0)); print("pinch ", g_dist, " ", g_tgt); _touch(0, Vector2(150, 300), false); _touch(1, Vector2(350, 300), false)
	var p := cam.unproject_position(plant.transform * clusters[0].c) * get_viewport().get_screen_transform().get_scale(); for i in 2: _touch(0, p, true); _touch(0, p, false)
	print("double tap ", g_dist, " ", g_tgt, " cluster ", plant.transform * clusters[0].c)
	var b: Button = btns["Warehouse"]; var q := (b.global_position + b.size * 0.5) * get_viewport().get_screen_transform().get_scale(); _touch(0, q, true); _touch(0, q, false); await get_tree().process_frame; print("button warehouse ", in_wh, " ", result.text)

func _shots() -> void:
	if shot_mode == "Touch": await RenderingServer.frame_post_draw; await _touch_test(); shot_mode = ""; _go("Warehouse")
	if shot_mode == "":
		while bench_t > -90.0: await get_tree().process_frame
		print("bench: ", result.text); get_tree().quit(); return
	for v in shot_mode.split(","):
		var L := v.split(":"); if L[0] == "Dark": lit = false; light_k = 0.0; continue
		_go(L[0])
		if L.size() > 1: g_yaw = float(L[1])
		if L.size() > 2: g_pit = float(L[2])
		if L.size() > 3: g_dist = float(L[3])
		yaw = g_yaw; pit = g_pit; dist = g_dist; tgt = g_tgt
		for i in 3: await RenderingServer.frame_post_draw; print("f ", Time.get_ticks_msec())
		get_viewport().get_texture().get_image().save_png("/tmp/shots/gd_%s.png" % v.replace(":", "_")); print("shot ", v, " ", RenderingServer.get_rendering_info(RenderingServer.RENDERING_INFO_TOTAL_PRIMITIVES_IN_FRAME), " tris ", RenderingServer.get_rendering_info(RenderingServer.RENDERING_INFO_TOTAL_DRAW_CALLS_IN_FRAME), " draws")
	get_tree().quit()
