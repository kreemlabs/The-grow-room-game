# Grow Room

A realistic indoor grow-room simulator, built as a plain-HTML progressive web app.

## Play

- **Quickest:** open `index.html` in Chrome, Edge or Safari. Everything works from a folder, except installing as an app.
- **Install as an app (PWA):** serve the folder over HTTP, then use the browser's "Install" / "Add to Home Screen":
  - `python3 -m http.server 8080` in this folder, then open http://localhost:8080
  - On a phone, open your computer's LAN address (e.g. http://192.168.1.20:8080). Installing from a phone needs HTTPS, so host it on any static host (Netlify drop, GitHub Pages, Cloudflare Pages) when you want it on your home screen.

## Playing

- You start on day 1 with an empty tent and $1,500. Tap a **+** in the tent to choose what to plant, its medium and its container.
- Time only moves while the game is open. Closing it freezes the room, and it saves every few seconds and when you leave.
- Every pot has its own light: fixture, hanging height, dimmer and day length are set per plant in its Light tab, with recommendations for that plant and stage. Swipe the tent view (or use the arrows) to move between pots; tap the label for the whole tent.
- Choose Guided (all ideal ranges shown) or Grower (ranges hidden; a notebook fills in from what your plants do) when you start a room.
- Realistic plants: every plant is built as real 3D geometry (leaves, stems, buds, fruit and flowers) with lighting and soft shadows, rendered into the tent view. In pot view, tap the plant or the magnifier to open Inspect: drag to turn, pinch or scroll to zoom, tap a leaf or bud to see what it shows. Uses three.js (MIT, bundled in js/vendor so it works offline); without WebGL the game falls back to the flat art.
- Game layout (v0.11): the grow room fills the screen. Time, money, level and speed float in a slim top bar with the climate readouts under it; each site has a card along the bottom (tap to look at it, tap again to open its care menu); Grow, Room, Shop and Notebook live in a dock (right rail on a laptop, bottom bar on a phone) and open as slide-in drawers that close with ×, Esc, a swipe down or a second tap.
- Tech realism and story (v0.12): the grow room is now a real-time 3D scene (reflective mylar tent standing in a room, LED bars with light beams and shadows, ducting, carbon filter and fans, moonlight when lights are off) and the interface uses a sharper glass-and-accent "tech" skin. New games can start the story: Mara, head grower at Halcyon Grow Lab, guides you through growing one basil plant in a top-end tent (planting, light settings, fixing dry air with a humidifier, feeding, inspecting, pinching, harvesting). Then you leave with a $500 bonus and a 4 × 4 tent to start your own grow.
- Processing room and plant upgrade (v0.13): harvests now go into a store instead of selling instantly. A new Process room (its own 3D tiled kitchen-lab) holds 20 machines from the shop (dehydrator, freeze dryer, canner, fermentation crocks, copper steam still, tincture kit, roaster, melanger, rosin press and more) and 40 recipes: dried herbs, pickles, kimchi, tempoyak, black garlic, hot sauce, jam, passata, pesto, teas and blends, essential oils with hydrosol, tinctures, coffee, chocolate, cured vanilla and cannabis products. Food and herb methods use real yields, times, shelf lives and effects; cannabis products are game mechanics only. Products spoil, market prices move daily, and quality carries through. 3D plants are smoother and higher detail, sway gently, differ plant to plant, show clean cuts after topping or pinching, supercrop knuckles and stakes, and Inspect gains view presets and a health check.
- Outdoor garden, phenotypes and sound (v0.14): a Garden tab adds a 4-pot patio with real sun (position and strength from your latitude and the date), daily weather (rain, wind, storms, hail, frost) for six climates, pests that arrive and breed, and 227 outdoor items in 12 categories (shade cloth, covers and structures, mulches, slow feeds, sprays with waiting periods, beneficial insects, watering, supports, tools, companion plants, wildlife aids, beds). Every plant gets its own phenotype at planting (leaf shape, colour, aroma, vigour, stretch); cannabis has terpene chemotypes. About 1 in 11 plants carries a mutation (variegated, freak, webbed, mono leaf, whorled, albino, twin, fasciated or striped fruit and more) that shows on the 3D plant. Inspect gains a Smell & feel panel. Shop lights have brands with their own spectra and a Yours vs This comparison for lights, fans and gear. Sound is synthesised live: snips, bends, ties, watering, spraying, the inline fan and clip fan, wind, rain, birds and crickets outdoors, plus a very quiet ambient score (Notebook settings to switch each off and set the volume).
- Plant structure (v0.10): stems grow node by node with a leaf and side shoot at each node, so plants branch like the real thing. Cannabis colas are dense stacked calyxes with pistils and frost; fruit hangs from the branches (tomato trusses, cucumbers from the vine); fruit trees have a woody trunk and scaffold limbs; lettuce forms a cupped head; dragon fruit climbs a post on three-winged stems; aloe is a rosette. Inspect shows a fabric pot with real-looking soil, coco or clay pebbles.
- Read the leaves: deficiencies, overfeeding, heat, light burn, thirst, overwatering, mildew and cold all show on the plant before any warning appears (lower leaves yellowing, scorched edges, taco-folded tops, white spots and so on). Notebook › Journal › Reading the leaves explains each sign.
- Career: complete goals and harvest to earn XP. Grower levels unlock mid-range gear at level 3 and pro gear at level 5. Goals and level live in Notebook › Journal.
- Speeds: pause, Slow (15 game minutes per second), 1, 6 or 24 game hours per second.
- With "Pause when a plant needs me" on (Log tab), time stops by itself when a plant gets a problem, runs dry or is ready to harvest.
- Tap any reading, product, technique or item for an explanation card. Shop items show specs, whether they suit your room, and a comparison table.

## How it works

- `js/plants.js` holds the 7 hand-tuned base species (full stage tables, risks, training, look).
- `js/catalog.js` holds the equipment and nutrient catalogs: 7 tents up to a 3 × 3 m room, 51 lights (quantum boards, LED bars, commercial fixtures, COB, T5, MH, CMH, HPS), under-canopy, UV and far-red bars, 15 inline fans, 43 climate, sensor, irrigation and training items, 12 containers, 13 media, and 191 nutrient products with EC contribution, N/P/K/Ca split, price and effects.
- `js/library.js` builds the rest of the 304 plants from botanically grouped templates (cannabis THC/CBD/hemp/autos, peppers by species, tomatoes, fruiting veg, greens, herbs, microgreens, roots, tropical and subtropical fruit trees, medicinal and ethnobotanical plants).
- `js/sim.js` steps one simulated hour at a time: tent heat and moisture balance from lights, fans and climate gear; leaf temperature and VPD; growth from intercepted light with temperature, VPD, water, nutrient, pH, CO2 and health factors; root-zone EC/pH drift; disease and disorder risk; photoperiod and age-driven stage changes.
- `js/pheno.js` gives each plant its phenotype and any mutation. `js/garden.js` is the outdoor garden (sun, weather, pests, items). `js/sfx.js` is the WebAudio sound engine.
- `js/render.js` draws the tent, fixtures, pots and each plant procedurally on a canvas.
- `js/guide.js` holds the explain-card text for every reading, stage, technique, gear type, medium and nutrient type.
- `js/ui.js` is the panel, HUD, nutrient mixing tank, shop, game loop and autosave (browser storage).

Growing content is horticulture only: environment, feeding, training and harvest timing. Nothing in the game covers processing or extraction.
