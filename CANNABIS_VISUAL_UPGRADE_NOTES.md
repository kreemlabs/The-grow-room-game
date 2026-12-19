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
