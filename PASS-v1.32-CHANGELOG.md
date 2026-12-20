# The Grow Room Game — v1.32

Build marker: `LEAF-MORPH / INSPECT-132`

## Included
- Incremented the visible app version to v1.32.
- Incremented the service-worker cache to `growroom-v132`.
- Updated the HUD stylesheet cache-buster to `hud.css?v=132` in both `index.html` and `sw.js`.
- Added a visible build identifier to the title-screen version display and Settings version row.
- Improved mutation leaf presentation: variegated leaves now show irregular pale chimera ribbons within individual blades; albino sectors are rendered as blade-level pale sectors; webbed leaves gain visible membrane structure. Existing freak-leaf geometry variation and mono/giant mutation behavior remain in place.
- Restyled Inspect with the same dark technical HUD language as the rest of the app: compact instrument header, mono labels, cyan/green data accents, sharper panel edges, responsive view controls and phenotype panel.
- Preserved the existing game systems, plant simulation, genetics and save format.

## Validation
- `node --check` passed for every file in `js/*.js`.
- `node --check sw.js` passed.
- ZIP integrity test passed.
- No in-browser visual or mobile-device benchmark was run; appearance and performance still need to be checked in the running game.
