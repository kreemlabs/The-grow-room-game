# TGRG Godot test

A prototype, not a conversion: one grow tent and one White Widow copied from the web game (v1.42), plus a 24-plant warehouse with an FPS test. The web game does not load anything from this folder.

- `tools/grow.js`, `export*.js`: grow the plant in the real game (Playwright) and copy its geometry, textures and room.
- `tools/ao.py`, `build.py`, `imports.py`: remove hidden parts, bake occlusion, make the detail levels, write textures.
- `project/make.gd`: turn that data into the Godot scenes (run headless). `project/main.gd`: camera, detail levels, buttons, FPS test.
- Godot 4.8, Mobile renderer, arm64. The built scenes are too large for the repo; they are in the project files as `grow-sim/godot-test/`.
