# Cannabis Plant Visual Upgrade — Pass 2

This pass builds on the prior cannabis leaflet geometry upgrade.

## Changes
- Refined the flower-core mesh with additional low-frequency bract/calyx shoulders, subtle longitudinal seams, and finer organic surface variation. This helps the underlying flower mass read as clustered botanical structures instead of a smooth generic sphere.
- Added a stable per-plant flower visual signature for stacking, fullness, calyx proportions, spacing, and pistil abundance.
- Applied the signature only to generated flower geometry. It does not modify simulation timing, yield, genetics records, or gameplay state.
- Kept the existing low/high-detail rendering paths and cached geometry architecture.

## Validation
- All JavaScript files passed `node --check`.

## Scope
This is a visual-rendering pass. It does not provide real-world cultivation guidance or alter plant-care mechanics.


## Pass 3 — adaptive performance and phone rendering
- Added adaptive room quality tiers based on room population, flowering-plant count, and device capability. Close plant inspection retains the high-detail build path; crowded rooms reduce flower geometry budgets and disable expensive plant shadow work.
- Added a room-wide flower geometry budget so late-flower rooms do not pay the maximum per-plant calyx and flower-site cost across every plant.
- Reduced room render pixel ratio progressively as plant population grows, while allowing capable phones to use a higher-quality texture path than the previous blanket touch-device low-memory setting.
- Disabled `preserveDrawingBuffer` on the offscreen plant and shared room renderers to reduce graphics-memory pressure.
- Reduced room shadow-map work and disabled plant receive-shadows in the room view; close-up inspection retains its separate lighting path.
- Fixed disposal of per-plant Points geometry/materials when plant groups are replaced or removed, addressing a potential late-session GPU resource leak.

## Pass 4 — flower structure detail
- Increased rounded and pointed calyx mesh resolution in the high-detail path, with a moderate low-detail counterpart.
- Added subtle multi-frequency asymmetry and shoulder irregularity to rounded calyx geometry so repeated structures read less like identical lathed beads.
- Added a restrained crease-occlusion attribute to rounded calyx meshes to improve the perception of overlapping bract tissue under side lighting.
- Preserved phenotype-driven variation, existing pistil placement, resin textures, and the flower growth model.

## Validation
- Every JavaScript file passed `node --check` after Passes 3 and 4.
- The game was not successfully launched for a visual browser benchmark in this environment. The new adaptive thresholds therefore need real-device testing, especially on older phones and crowded late-flower rooms.
- No simulation values, growth timing, yield, or breeding rules were changed.
