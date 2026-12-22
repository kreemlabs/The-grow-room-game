extends SceneTree
# Turns the exported plant data into one compressed Godot scene (run headless, not shipped).
var d: Dictionary
var bin: FileAccess
func fl(r) -> PackedFloat32Array: bin.seek(r[0]); return bin.get_buffer(r[1]).to_float32_array()
func v3(a: PackedFloat32Array) -> PackedVector3Array:
	var o := PackedVector3Array(); o.resize(a.size() / 3)
	for i in o.size(): o[i] = Vector3(a[i * 3], a[i * 3 + 1], a[i * 3 + 2])
	return o
func v2(a) -> PackedVector2Array:
	var o := PackedVector2Array(); o.resize(a.size() / 2)
	for i in o.size(): o[i] = Vector2(a[i * 2], a[i * 2 + 1])
	return o
func cl(a) -> PackedColorArray:
	var o := PackedColorArray(); o.resize(a.size() / 4)
	for i in o.size(): o[i] = Color(a[i * 4], a[i * 4 + 1], a[i * 4 + 2], a[i * 4 + 3])
	return o
func tx(n): return load("res://tex/" + n)
func c3(a) -> Color: return Color(a[0], a[1], a[2])
func mats() -> Dictionary:
	var M := {}; var D = d.mats
	for k in D:
		var m = D[k]
		if k.begins_with("leaf_"):
			var s := ShaderMaterial.new(); s.shader = load("res://shaders/leaf.gdshader"); s.set_shader_parameter("map", tx(m.map)); s.set_shader_parameter("nrm", tx(m.nrm)); s.set_shader_parameter("under", Vector3(m.under[0], m.under[1], m.under[2])); s.set_shader_parameter("rough", m.rough); s.set_shader_parameter("sugar", k in ["leaf_18", "leaf_19"]); M[k] = s
		elif k in ["calyx", "body"]:
			for i in ([true, false] if k == "calyx" else [false]):
				var s := ShaderMaterial.new(); s.shader = load("res://shaders/calyx.gdshader"); s.set_shader_parameter("map", tx(m.map)); s.set_shader_parameter("nrm", tx(m.nrm)); s.set_shader_parameter("base", Vector3(m.color[0], m.color[1], m.color[2])); s.set_shader_parameter("rep", Vector2(m.rep[0], m.rep[1])); s.set_shader_parameter("inst", i); s.set_shader_parameter("body", k == "body"); s.set_shader_parameter("rough", m.rough)
				M["body" if k == "body" else ("calyx_i" if i else "calyx_m")] = s
		elif k == "stem":
			var s := ShaderMaterial.new(); s.shader = load("res://shaders/stem.gdshader"); s.set_shader_parameter("map", tx(m.map)); s.set_shader_parameter("nrm", tx(m.nrm)); s.set_shader_parameter("base", Vector3(m.color[0], m.color[1], m.color[2])); M[k] = s
		else:
			var s := StandardMaterial3D.new(); s.albedo_color = c3(m.color).linear_to_srgb(); s.roughness = m.rough; s.metallic = m.metal
			if m.has("map"): s.albedo_texture = tx(m.map)
			if m.has("nrm"): s.normal_enabled = true; s.normal_texture = tx(m.nrm)
			if m.basic: s.shading_mode = BaseMaterial3D.SHADING_MODE_UNSHADED
			elif m.ei > 0 and m.em and m.em[0] > 0: s.emission_enabled = true; s.emission = c3(m.em).linear_to_srgb(); s.emission_energy_multiplier = 3.2; s.resource_name = "lamp"
			if m.has("emap") and s.emission_enabled: s.emission_operator = BaseMaterial3D.EMISSION_OP_MULTIPLY; s.emission_texture = tx(m.emap)
			if m.side == 2: s.cull_mode = BaseMaterial3D.CULL_DISABLED
			if m.has("nrm") and m.metal > 0.5: s.resource_name = "mylar"; s.roughness = 0.42; s.metallic = 0.7; s.normal_scale = 0.45
			M[k] = s
	var h := ShaderMaterial.new(); h.shader = load("res://shaders/stem.gdshader"); h.set_shader_parameter("hair", true); h.set_shader_parameter("textured", false); M["pistil"] = h
	M["shadow"] = StandardMaterial3D.new()
	var ls := ShaderMaterial.new(); ls.shader = load("res://shaders/lod_solid.gdshader"); M["lod_solid"] = ls
	var ll := ShaderMaterial.new(); ll.shader = load("res://shaders/lod_leaf.gdshader"); ll.set_shader_parameter("map", tx(D["leaf_12"].map)); M["lod_leaf"] = ll
	return M
func _init():
	d = JSON.parse_string(FileAccess.get_file_as_string("res://data/plant.json")); bin = FileAccess.open("res://data/plant.bin", FileAccess.READ)
	var M := mats(); var root := Node3D.new(); root.name = "World"
	var plant := Node3D.new(); plant.name = "Plant"; plant.position.y = d.y0; root.add_child(plant); plant.owner = root
	var room := Node3D.new(); room.name = "Room"; root.add_child(room); room.owner = root
	var shapes := {}
	var wh := Node3D.new(); wh.name = "Warehouse"; var lods := {}
	var F := Mesh.ARRAY_FLAG_COMPRESS_ATTRIBUTES
	for s in d.surf:
		if s.kind == "mesh":
			var a := []; a.resize(Mesh.ARRAY_MAX)
			a[Mesh.ARRAY_VERTEX] = v3(fl(s.pos)); a[Mesh.ARRAY_NORMAL] = v3(fl(s.nrm)); bin.seek(s.idx[0]); a[Mesh.ARRAY_INDEX] = bin.get_buffer(s.idx[1]).to_int32_array()
			if s.tier != "shadow":
				a[Mesh.ARRAY_TANGENT] = fl(s.tan); a[Mesh.ARRAY_TEX_UV] = v2(fl(s.uv)); a[Mesh.ARRAY_COLOR] = cl(fl(s.col)); a[Mesh.ARRAY_TEX_UV2] = v2(fl(s.uv2))
			var me := ArrayMesh.new(); me.add_surface_from_arrays(Mesh.PRIMITIVE_TRIANGLES, a, [], {}, F)
			if s.has("shape"):
				me.surface_set_material(0, M[s.mat])
				if s.tier == "lod": lods[s.name] = me
				else: shapes[s.name] = me
				continue
			me.surface_set_material(0, M[s.mat])
			var n := MeshInstance3D.new(); n.mesh = me; n.name = s.name; n.set_meta("tier", s.tier); n.set_meta("c", Vector3(s.center[0], s.center[1], s.center[2]))
			if s.tier == "wh":
				n.cast_shadow = GeometryInstance3D.SHADOW_CASTING_SETTING_OFF; wh.add_child(n); n.owner = wh; continue
			var par := room if s.tier == "room" else plant
			if s.tier == "shadow": n.cast_shadow = GeometryInstance3D.SHADOW_CASTING_SETTING_SHADOWS_ONLY
			elif s.tier != "room": n.cast_shadow = GeometryInstance3D.SHADOW_CASTING_SETTING_OFF
			elif M[s.mat].resource_name == "lamp": n.cast_shadow = GeometryInstance3D.SHADOW_CASTING_SETTING_OFF
			par.add_child(n); n.owner = root
			if s.name.begins_with("lf_"): # fan leaves cast their own cut-out shadow, without wind
				var q := StandardMaterial3D.new(); q.albedo_texture = tx(d.mats[s.mat].map); q.transparency = BaseMaterial3D.TRANSPARENCY_ALPHA_SCISSOR; q.alpha_scissor_threshold = 0.4; q.cull_mode = BaseMaterial3D.CULL_DISABLED
				var z := MeshInstance3D.new(); z.mesh = me; z.material_override = q; z.name = "sh_" + s.name; z.set_meta("tier", "shadow"); z.cast_shadow = GeometryInstance3D.SHADOW_CASTING_SETTING_SHADOWS_ONLY; par.add_child(z); z.owner = root
		else:
			var mm := MultiMesh.new(); mm.transform_format = MultiMesh.TRANSFORM_3D; mm.use_custom_data = true; mm.mesh = shapes["cal_mid_%d" % int(s.shape)]; mm.instance_count = int(s.n); mm.buffer = fl(s.buf)
			var n := MultiMeshInstance3D.new(); n.multimesh = mm; n.name = "mm_%d_%d" % [int(s.cluster), int(s.shape)]; n.set_meta("tier", "mm"); n.set_meta("shape", int(s.shape)); n.set_meta("c", Vector3(s.center[0], s.center[1], s.center[2])); n.cast_shadow = GeometryInstance3D.SHADOW_CASTING_SETTING_OFF; n.visible = false
			plant.add_child(n); n.owner = root
	root.set_meta("shapes", shapes)
	var p := PackedScene.new(); print("pack ", p.pack(root)); print("save ", ResourceSaver.save(p, "res://scenes/world.scn", ResourceSaver.FLAG_COMPRESS))
	wh.set_meta("lods", lods); wh.set_meta("slots", d.slots); wh.set_meta("bench", d.benchy)
	var p2 := PackedScene.new(); p2.pack(wh); print("save ", ResourceSaver.save(p2, "res://scenes/warehouse.scn", ResourceSaver.FLAG_COMPRESS))
	root.free(); wh.free(); quit()
