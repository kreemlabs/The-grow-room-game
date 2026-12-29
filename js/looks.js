/* Species looks: how each plant really looks, and what its seed is.
 * The 3D renderer reads S.look for the tree's habit (how the trunk and limbs grow), leaf shape, size,
 * colour, vein colour, underside colour, gloss, how leaves hang, the colour of new flushes and the bark.
 * The sim reads S.look.germ (days to sprout at a good temperature) and the renderer S.look.seed
 * (what you see on the soil before it sprouts). First matching pattern wins. Load after library.js. */
(function () {
  // habits: cone = one straight leader with near-level tiers of limbs (durian, mangosteen)
  //         tier = leader with opposite pairs of level, arching side branches (coffee)
  //         jorq = straight trunk that splits into a fan of 3-5 limbs (cacao)
  //         dome = short trunk, wide scaffolds, rounded crown (mango, avocado, rambutan, fig)
  //         bush = many stems from the base, dense and rounded (tea, citrus, blueberry, coca)
  //         pole = upright tree with few, rising opposite limbs and huge leaves (kratom)
  // arr: dist = two flat rows along each twig, opp = opposite pairs, tip = clustered at the twig ends, spiral = alternate
  const SEED = {
    tear: { k: 'tear', cm: 0.35, col: [150, 120, 80] },
    flat: { k: 'flat', cm: 0.35, col: [214, 196, 146] },
    tiny: { k: 'round', cm: 0.15, col: [60, 52, 44] },
  };
  const L = [
    [/^micro_/, { seed: { k: 'round', cm: 0.2, col: [120, 90, 60] }, germ: 2, dicot: 1 }],
    [/lettuce|spinach|kale|chard|arugula|mizuna|collard|watercress|bok|napa/, { seed: { k: 'tear', cm: 0.25, col: [200, 190, 160] }, germ: 3, dicot: 1 }],
    // ---- v0.81 herbs, matched to the real plants: clump = several stems from the base (see plant3d buildClump)
    [/rosemary/, { habit: 'clump', stems: 15, mound: 0.35, estab: 60, spread: 0.3, rise: 0.4, woody: 0.55, bark: [112, 96, 80], sr: 1.6, leaf: 'needle', cm: 4.2, col: [50, 80, 58], under: [178, 188, 172], uk: 0.85, gloss: 0.45, fold: 0.85, pet: 0, droop: 0.02, nodeCm: 0.6, up: 0.66, open: 0.3, axil: 0.85, side: 1.3, sideL: 1.4, bare: 0.1, seed: { k: 'tear', cm: 0.3, col: [120, 96, 70] }, germ: 18, dicot: 1 }],
    [/lavender/, { habit: 'clump', stems: 26, mound: 0.8, estab: 60, spread: 0.55, rise: 0.35, woody: 0.4, bark: [132, 118, 96], sr: 0.8, leaf: 'needle', a: 0.1, cm: 4.4, col: [118, 140, 112], under: [170, 182, 164], uk: 0.6, gloss: 0.05, fold: 0.6, pet: 0, droop: 0.05, nodeCm: 0.9, up: 0.75, open: 0.2, axil: 0.9, side: 1.7, sideL: 1.1, bare: 0.15, stalk: 0.3, seed: { k: 'tear', cm: 0.2, col: [60, 50, 44] }, germ: 21, dicot: 1 }],
    [/thyme/, { habit: 'clump', stems: 26, mound: 0.9, estab: 45, spread: 0.85, rise: 0.4, woody: 0.5, bark: [116, 92, 74], sr: 0.7, leaf: 'ellip', cm: 1.4, col: [84, 108, 72], under: [140, 150, 128], uk: 0.5, gloss: 0.1, fold: 0.35, pet: 0.04, droop: 0.05, nodeCm: 0.5, up: 0.95, axil: 1, side: 1.1, bare: 0.08, seed: SEED.tiny, germ: 10, dicot: 1 }],
    [/sage/, { habit: 'clump', stems: 10, mound: 0.7, estab: 60, spread: 0.55, rise: 0.4, woody: 0.3, bark: [126, 112, 92], sr: 1.1, leaf: 'oblong', cm: 7, col: [126, 144, 116], under: [176, 186, 168], uk: 0.6, gloss: 0, fold: 0.3, pet: 0.22, droop: 0.25, nodeCm: 2.6, up: 1.0, side: 0.6, bare: 0.12, prom: 1, seed: { k: 'round', cm: 0.3, col: [60, 50, 40] }, germ: 12, dicot: 1 }],
    [/oregano/, { habit: 'clump', stems: 18, mound: 0.8, estab: 45, spread: 0.6, rise: 0.4, woody: 0.12, leaf: 'ovate', cm: 3.4, col: [70, 110, 60], gloss: 0.1, fold: 0.25, pet: 0.18, droop: 0.15, nodeCm: 1.4, up: 1.15, side: 0.9, axil: 0.6, bare: 0.08, seed: SEED.tiny, germ: 8, dicot: 1 }],
    [/peppermint/, { habit: 'clump', stems: 14, mound: 0.4, estab: 35, spread: 0.32, rise: 0.5, leaf: 'serr', a: 0.24, cm: 6, col: [48, 96, 52], gloss: 0.3, fold: 0.3, pet: 0.12, droop: 0.2, nodeCm: 3.2, up: 1.2, side: 0.45, bare: 0.06, seed: SEED.tiny, germ: 12, dicot: 1 }],
    [/spearmint/, { habit: 'clump', stems: 14, mound: 0.4, estab: 35, spread: 0.32, rise: 0.5, leaf: 'serr', cm: 5.5, col: [72, 136, 60], gloss: 0.2, fold: 0.3, pet: 0.05, droop: 0.15, nodeCm: 3, up: 1.15, side: 0.45, bare: 0.06, prom: 1, seed: SEED.tiny, germ: 12, dicot: 1 }],
    [/lemon_balm/, { habit: 'clump', stems: 13, mound: 0.6, estab: 40, spread: 0.45, rise: 0.5, leaf: 'serrB', cm: 6, col: [96, 150, 70], gloss: 0.35, fold: 0.25, pet: 0.25, droop: 0.25, nodeCm: 3.2, up: 1.2, side: 0.5, bare: 0.08, prom: 1, seed: SEED.tiny, germ: 10, dicot: 1 }],
    [/stevia/, { habit: 'clump', stems: 7, mound: 0.3, estab: 45, spread: 0.3, rise: 0.5, leaf: 'serr', cm: 5, col: [80, 130, 60], gloss: 0.2, fold: 0.3, pet: 0.06, droop: 0.12, nodeCm: 2.8, up: 1.05, side: 0.7, bare: 0.12, seed: { k: 'tear', cm: 0.3, col: [70, 60, 50] }, germ: 10, dicot: 1 }],
    [/parsley/, { habit: 'clump', cl: 'basal', cmpd: 1, blades: 30, leaf: 'lobed3', cm: 14, col: [34, 92, 30], gloss: 0.55, seed: { k: 'tear', cm: 0.3, col: [150, 130, 90] }, germ: 14, dicot: 1 }],
    [/cilantro/, { habit: 'clump', cl: 'basal', cmpd: 1, blades: 20, leaf: 'lobed3', cm: 10, col: [70, 140, 60], gloss: 0.3, seed: { k: 'round', cm: 0.4, col: [170, 140, 90] }, germ: 7, dicot: 1 }],
    [/dill/, { leaf: 'thread', cm: 14, col: [90, 140, 80], pet: 0.05, droop: 0.2, seed: { k: 'flat', cm: 0.35, col: [150, 120, 80] }, germ: 10, dicot: 1 }],
    [/chives/, { habit: 'clump', cl: 'grass', tube: 1, blades: 60, col: [58, 112, 50], seed: { k: 'round', cm: 0.2, col: [30, 28, 26] }, germ: 10, mono: 1 }],
    [/lemongrass/, { habit: 'clump', cl: 'grass', blades: 36, col: [92, 146, 74], seed: { k: 'round', cm: 0.2, col: [30, 28, 26] }, germ: 10, mono: 1 }],
    [/gotu/, { habit: 'clump', cl: 'basal', blades: 22, leaf: 'heart', a: 0.52, cm: 5, col: [70, 140, 50], gloss: 0.5, seed: SEED.tiny, germ: 14, dicot: 1 }],
    [/calendula/, { habit: 'clump', stems: 6, mound: 0.6, estab: 35, spread: 0.5, rise: 0.45, nodeCm: 2.8, up: 0.95, side: 0.45, bare: 0.08, leaf: 'obov', cm: 9, col: [88, 132, 62], gloss: 0.15, pet: 0.02, droop: 0.2, seed: { k: 'tear', cm: 0.8, col: [130, 110, 80] }, germ: 7, dicot: 1 }],
    [/chamomile/, { habit: 'clump', stems: 10, mound: 0.55, estab: 35, spread: 0.5, rise: 0.4, nodeCm: 2.2, up: 0.85, side: 0.9, sideL: 1.3, bare: 0.12, leaf: 'thread', cm: 5, col: [84, 130, 64], pet: 0.02, seed: SEED.tiny, germ: 9, dicot: 1 }],
    [/yarrow/, { leaf: 'thread', a: 0.24, cm: 9, col: [80, 120, 66], pet: 0.02, seed: SEED.tiny, germ: 9, dicot: 1 }],
    [/feverfew/, { habit: 'clump', stems: 9, mound: 0.75, estab: 40, spread: 0.55, rise: 0.45, nodeCm: 2.4, up: 1.0, side: 0.6, bare: 0.1, leaf: 'fern', cm: 7, col: [100, 146, 70], pet: 0.15, seed: SEED.tiny, germ: 9, dicot: 1 }],
    [/cornflower/, { leaf: 'linear', cm: 9, col: [104, 132, 100], gloss: 0, pet: 0, droop: 0.15, seed: { k: 'tear', cm: 0.4, col: [150, 140, 120] }, germ: 9, dicot: 1 }],
    [/echinacea/, { leaf: 'lanceo', cm: 13, col: [64, 104, 52], gloss: 0.1, pet: 0.1, droop: 0.2, seed: { k: 'tear', cm: 0.5, col: [120, 100, 80] }, germ: 12, dicot: 1 }],
    // ---- cannabis and hops keep their own detailed renderer; only their seeds are set here
    [/^cannabis_photo_hops/, { seed: { k: 'tear', cm: 0.3, col: [120, 104, 80] }, germ: 6, dicot: 1 }],
    [/^cannabis|^hemp/, { seed: { k: 'tear', cm: 0.42, col: [104, 86, 62], mot: 1 }, germ: 3, dicot: 1 }],
    // ---- durian: tall straight trunk, level tiers of limbs, narrow pointed leaves in two flat rows, gold-bronze undersides
    [/durian/, { habit: 'cone', arr: 'dist', leaf: 'ellip', a: 0.16, cm: 14, col: [36, 72, 34], under: [178, 140, 82], uk: 0.9, gloss: 0.85, droop: 0.35, pet: 0.09, bark: [118, 80, 58], barkT: 'rough', brAng: 1.48, crown: 0.62, dens: 1.25, seed: { k: 'big', cm: 3.6, col: [126, 82, 48], gl: 1 }, germ: 9, hypo: 1 }],
    [/mangosteen/, { habit: 'cone', arr: 'opp', leaf: 'ellip', a: 0.23, cm: 18, col: [26, 58, 30], under: [96, 116, 64], uk: 0.6, gloss: 1, droop: 0.15, pet: 0.1, bark: [62, 44, 36], barkT: 'rough', brAng: 1.2, crown: 0.42, dens: 1, flush: [150, 80, 60], seed: { k: 'big', cm: 2, col: [120, 96, 70] }, germ: 18, hypo: 1 }],
    [/rambutan/, { habit: 'dome', arr: 'spiral', leaf: 'ellip', a: 0.22, cm: 12, col: [40, 86, 38], under: [120, 140, 90], uk: 0.5, gloss: 0.7, droop: 0.25, pet: 0.15, bark: [110, 92, 74], barkT: 'smooth', crown: 0.7, dens: 1.2, flush: [170, 110, 70], seed: { k: 'big', cm: 2.2, col: [150, 120, 90] }, germ: 12, hypo: 1 }],
    [/mango/, { habit: 'dome', arr: 'tip', leaf: 'lanceo', a: 0.11, cm: 26, col: [30, 68, 34], under: [110, 130, 90], uk: 0.4, gloss: 0.6, droop: 0.6, pet: 0.12, bark: [78, 70, 62], barkT: 'rough', crown: 0.85, dens: 1.1, flush: [150, 66, 50], seed: { k: 'husk', cm: 8, col: [214, 200, 160] }, germ: 14, hypo: 1 }],
    [/avocado/, { habit: 'dome', arr: 'spiral', leaf: 'ellip', a: 0.26, cm: 18, col: [58, 100, 50], under: [140, 160, 120], uk: 0.6, gloss: 0.35, droop: 0.35, pet: 0.2, bark: [92, 82, 62], barkT: 'rough', crown: 0.6, dens: 1.2, flush: [150, 90, 60], seed: { k: 'big', cm: 5, col: [150, 100, 60], round: 1 }, germ: 21, hypo: 1 }],
    [/cacao/, { habit: 'jorq', arr: 'dist', leaf: 'ellip', a: 0.17, cm: 30, col: [44, 82, 40], under: [110, 130, 90], uk: 0.5, gloss: 0.55, droop: 0.95, pet: 0.08, bark: [122, 102, 80], barkT: 'smooth', crown: 0.8, dens: 0.8, flush: [196, 104, 112], seed: { k: 'big', cm: 2.4, col: [110, 70, 70] }, germ: 7, hypo: 0 }],
    [/coffee_geisha/, { habit: 'tier', arr: 'opp', leaf: 'ellip', a: 0.15, cm: 15, col: [30, 74, 36], under: [100, 130, 90], uk: 0.5, gloss: 1, ruffle: 0.55, droop: 0.2, pet: 0.08, bark: [150, 140, 118], barkT: 'smooth', crown: 0.55, dens: 1, flush: [150, 112, 70], seed: { k: 'bean', cm: 1, col: [204, 184, 140] }, germ: 30 }],
    [/coffee/, { habit: 'tier', arr: 'opp', leaf: 'ellip', a: 0.27, cm: 13, col: [26, 70, 34], under: [100, 130, 90], uk: 0.5, gloss: 1, ruffle: 0.6, droop: 0.2, pet: 0.08, bark: [150, 140, 118], barkT: 'smooth', crown: 0.6, dens: 1.1, seed: { k: 'bean', cm: 1, col: [204, 184, 140] }, germ: 30 }],
    [/meyer_lemon|key_lime|yuzu/, { habit: 'bush', fork: 0.18, stems: 1, arr: 'spiral', leaf: 'citrus', a: 0.24, cm: 9, col: [42, 92, 40], under: [120, 150, 90], uk: 0.5, gloss: 1, droop: 0.1, pet: 0.12, bark: [120, 120, 96], barkT: 'smooth', crown: 0.8, dens: 1.5, flush: [96, 150, 62], seed: { k: 'tear', cm: 0.9, col: [226, 214, 180] }, germ: 18, hypo: 1 }],
    [/calamansi|kumquat/, { habit: 'bush', fork: 0.15, stems: 1, arr: 'spiral', leaf: 'citrus', a: 0.25, cm: 6, col: [40, 90, 40], under: [120, 150, 90], uk: 0.5, gloss: 1, droop: 0.08, pet: 0.1, bark: [120, 120, 96], barkT: 'smooth', crown: 0.85, dens: 1.9, seed: { k: 'tear', cm: 0.7, col: [226, 214, 180] }, germ: 18, hypo: 1 }],
    [/fig_/, { habit: 'dome', arr: 'spiral', cm: 22, col: [68, 108, 50], gloss: 0.15, droop: 0.2, pet: 0.35, bark: [146, 140, 128], barkT: 'smooth', crown: 0.9, dens: 0.55, seed: { k: 'cutting', cm: 14, col: [140, 126, 104] }, germ: 21 }],
    [/blueberry/, { habit: 'bush', stems: 5, arr: 'spiral', leaf: 'ellip', a: 0.24, cm: 5, col: [70, 108, 76], under: [150, 170, 150], uk: 0.6, gloss: 0.3, droop: 0.1, pet: 0.04, bark: [128, 72, 58], barkT: 'smooth', crown: 0.9, dens: 2.1, flush: [150, 70, 60], seed: SEED.tiny, germ: 21 }],
    [/miracle/, { habit: 'cone', arr: 'tip', leaf: 'obov', a: 0.22, cm: 8, col: [36, 80, 40], under: [110, 140, 90], uk: 0.5, gloss: 0.75, droop: 0.15, pet: 0.06, bark: [110, 96, 80], barkT: 'smooth', brAng: 1.05, crown: 0.4, dens: 1.4, seed: { k: 'tear', cm: 0.8, col: [120, 90, 60] }, germ: 21 }],
    // ---- kratom: upright tree, few rising limbs, huge broad opposite leaves on long stalks; the vein colour names the strain
    [/kratom_red/, { habit: 'pole', arr: 'opp', leaf: 'broad', a: 0.31, cm: 24, col: [56, 100, 42], vein: [164, 46, 44], vk: 0.95, under: [120, 140, 96], uk: 0.4, gloss: 0.75, droop: 0.12, pet: 0.24, bark: [150, 132, 112], barkT: 'smooth', brAng: 0.85, crown: 0.42, dens: 0.85, seed: SEED.tiny, germ: 14 }],
    [/kratom_green/, { habit: 'pole', arr: 'opp', leaf: 'broad', a: 0.31, cm: 24, col: [52, 104, 42], vein: [150, 196, 110], vk: 0.85, under: [120, 140, 96], uk: 0.4, gloss: 0.75, droop: 0.12, pet: 0.24, bark: [150, 132, 112], barkT: 'smooth', brAng: 0.85, crown: 0.42, dens: 0.85, seed: SEED.tiny, germ: 14 }],
    [/kratom_white/, { habit: 'pole', arr: 'opp', leaf: 'broad', a: 0.31, cm: 23, col: [62, 112, 48], vein: [232, 234, 210], vk: 0.9, under: [130, 150, 106], uk: 0.4, gloss: 0.75, droop: 0.12, pet: 0.24, bark: [150, 132, 112], barkT: 'smooth', brAng: 0.85, crown: 0.42, dens: 0.85, seed: SEED.tiny, germ: 14 }],
    [/coca/, { habit: 'bush', stems: 3, arr: 'spiral', leaf: 'ellip', a: 0.25, cm: 6, col: [72, 132, 62], under: [140, 170, 120], uk: 0.6, gloss: 0.5, droop: 0.1, pet: 0.05, bark: [140, 86, 68], barkT: 'smooth', crown: 0.6, dens: 1.8, seed: { k: 'tear', cm: 0.5, col: [180, 60, 50] }, germ: 20 }],
    [/tea_.*assamica/, { habit: 'bush', stems: 3, arr: 'spiral', leaf: 'serr', a: 0.2, cm: 15, col: [40, 84, 40], under: [120, 150, 100], uk: 0.5, gloss: 0.9, droop: 0.15, pet: 0.05, bark: [130, 120, 108], barkT: 'smooth', crown: 0.9, flat: 1, dens: 1.2, seed: { k: 'big', cm: 1.4, col: [110, 80, 60], round: 1 }, germ: 30, hypo: 1 }],
    [/tea_/, { habit: 'bush', stems: 4, arr: 'spiral', leaf: 'serr', a: 0.2, cm: 8, col: [30, 74, 34], under: [110, 140, 90], uk: 0.5, gloss: 0.9, droop: 0.1, pet: 0.05, bark: [130, 120, 108], barkT: 'smooth', crown: 1, flat: 1, dens: 1.7, seed: { k: 'big', cm: 1.3, col: [110, 80, 60], round: 1 }, germ: 30, hypo: 1 }],
    [/yerba/, { habit: 'dome', arr: 'spiral', leaf: 'obovS', a: 0.22, cm: 9, col: [40, 90, 40], under: [120, 150, 100], uk: 0.4, gloss: 0.6, droop: 0.15, pet: 0.08, bark: [150, 146, 130], barkT: 'smooth', crown: 0.7, dens: 1.4, seed: { k: 'round', cm: 0.3, col: [110, 70, 50] }, germ: 30 }],
    [/damiana/, { habit: 'bush', stems: 4, arr: 'spiral', leaf: 'serr', a: 0.28, cm: 2.6, col: [90, 130, 70], under: [150, 170, 130], uk: 0.6, gloss: 0.15, droop: 0.1, pet: 0.04, bark: [120, 100, 80], barkT: 'smooth', crown: 0.9, dens: 2.4, seed: SEED.tiny, germ: 14 }],
    [/salvia_divinorum/, { tree: false, leaf: 'serrB', a: 0.3, cm: 18, col: [82, 150, 62], under: [140, 180, 120], uk: 0.5, gloss: 0.1, droop: 0.45, pet: 0.18, seed: { k: 'cutting', cm: 9, col: [96, 140, 70] }, germ: 14 }],
    [/kanna/, { tree: false, leaf: 'obov', a: 0.3, cm: 3, col: [118, 158, 100], gloss: 0.55, droop: 0.1, pet: 0.02, seed: SEED.tiny, germ: 14 }],
    [/tobacco_mapacho/, { leaf: 'ellip', a: 0.36, cm: 22, col: [84, 132, 62], under: [150, 180, 120], uk: 0.5, gloss: 0.2, droop: 0.3, pet: 0.04, vein: [190, 210, 160], vk: 0.5, seed: { k: 'round', cm: 0.06, col: [90, 64, 44] }, germ: 9 }],
    [/tobacco/, { leaf: 'ellip', a: 0.3, cm: 42, col: [106, 156, 78], under: [160, 190, 130], uk: 0.5, gloss: 0.2, droop: 0.35, pet: 0.02, vein: [196, 214, 160], vk: 0.55, seed: { k: 'round', cm: 0.06, col: [90, 64, 44] }, germ: 9 }],
    [/moringa/, { col: [92, 150, 66], seed: { k: 'wing', cm: 1.2, col: [100, 80, 60] }, germ: 7 }],
    [/kava/, { habit: 'cane', caneCol: [64, 84, 50], leaf: 'heart', a: 0.46, cm: 18, col: [50, 112, 50], under: [120, 160, 110], uk: 0.4, gloss: 0.45, droop: 0.25, pet: 0.3, seed: { k: 'cutting', cm: 6, col: [130, 120, 80] }, germ: 21 }],
    [/sweet_potato/, { leaf: 'heart', a: 0.42, cm: 10, col: [60, 116, 50], gloss: 0.4, droop: 0.2, pet: 0.5, seed: { k: 'tuber', cm: 7, col: [196, 100, 62] }, germ: 14 }],
    [/ashwagandha/, { leaf: 'ellip', a: 0.3, cm: 9, col: [96, 124, 84], under: [160, 170, 150], uk: 0.6, gloss: 0.05, droop: 0.2, pet: 0.15, seed: { k: 'flat', cm: 0.2, col: [214, 190, 130] }, germ: 14 }],
    [/vanilla/, { habit: 'vine', vr: 0.55, aerial: 1, leaf: 'ellip', a: 0.2, cm: 16, col: [62, 122, 50], gloss: 0.85, droop: 0.2, pet: 0.02, seed: { k: 'cutting', cm: 8, col: [70, 120, 60] }, germ: 21 }],
    [/passionfruit/, { habit: 'vine', vr: 0.3, leaf: 'lobed3', a: 0.5, cm: 14, col: [52, 108, 44], gloss: 0.6, droop: 0.15, pet: 0.3, seed: { k: 'flat', cm: 0.5, col: [60, 44, 34] }, germ: 14 }],
    [/passionflower/, { leaf: 'lobed3', a: 0.5, cm: 14, col: [52, 108, 44], gloss: 0.6, droop: 0.15, pet: 0.3, seed: { k: 'flat', cm: 0.5, col: [60, 44, 34] }, germ: 14 }],
    [/papaya/, { seed: { k: 'round', cm: 0.5, col: [40, 34, 30] }, germ: 14, dicot: 1 }],
    [/^herb_tropical_banana/, { seed: { k: 'corm', cm: 10, col: [150, 120, 80] }, germ: 21, mono: 1 }],
    [/^herb_tropical_pineapple/, { seed: { k: 'crown', cm: 12, col: [90, 120, 70] }, germ: 14, mono: 1 }],
    [/dragon/, { seed: { k: 'cutting', cm: 12, col: [104, 148, 90], cactus: 1 }, germ: 21 }],
    // ---- fruiting veg and herbs: leaf character only, the stem builder does the rest
    [/pepper_chinense/, { leaf: 'ellip', a: 0.28, cm: 12, ruffle: 0.45, gloss: 0.55, droop: 0.15, pet: 0.2, seed: { k: 'flat', cm: 0.35, col: [226, 206, 150] }, germ: 12, dicot: 1 }],
    [/pepper_pubescens/, { leaf: 'ellip', a: 0.27, cm: 9, gloss: 0.05, col: [70, 108, 56], droop: 0.15, pet: 0.2, seed: { k: 'flat', cm: 0.4, col: [50, 40, 34] }, germ: 14, dicot: 1 }],
    [/pepper/, { leaf: 'ellip', a: 0.24, cm: 9, gloss: 0.6, droop: 0.12, pet: 0.22, seed: { k: 'flat', cm: 0.4, col: [226, 206, 150] }, germ: 9, dicot: 1 }],
    [/eggplant/, { leaf: 'broad', a: 0.36, cm: 18, ruffle: 0.5, col: [70, 102, 62], under: [140, 160, 130], uk: 0.6, gloss: 0.1, droop: 0.2, pet: 0.25, seed: { k: 'flat', cm: 0.3, col: [214, 190, 130] }, germ: 9, dicot: 1 }],
    [/tomato/, { seed: { k: 'flat', cm: 0.3, col: [206, 186, 130], hairy: 1 }, germ: 6, dicot: 1 }],
    [/^melon_watermelon/, { habit: 'trail', leaf: 'wmelon', seed: { k: 'flat', cm: 0.9, col: [52, 36, 26], long: 1 }, germ: 6, dicot: 1, big: 1, gloss: 0.15, col: [74, 104, 66] }],
    [/^(melon|cucumber)/, { habit: 'climb', leaf: 'cuke', seed: { k: 'flat', cm: 0.9, col: [240, 232, 204], long: 1 }, germ: 5, dicot: 1, big: 1, gloss: 0.2, col: [58, 104, 44] }],
    [/^squash_(maxima|moschata|pepo|zucchini)/, { habit: 'trail', leaf: 'gourd', seed: { k: 'flat', cm: 1.7, col: [240, 230, 200], long: 1 }, germ: 6, dicot: 1, big: 1, gloss: 0.2, col: [44, 74, 36] }],
    [/^corn_/, { habit: 'maize', leaf: 'corn', seed: { k: 'tear', cm: 0.9, col: [226, 180, 90] }, germ: 5, mono: 1, gloss: 0.35, col: [62, 112, 42] }],
    [/cucumber|squash|melon/, { seed: { k: 'flat', cm: 0.9, col: [236, 226, 190], long: 1 }, germ: 5, dicot: 1, big: 1 }],
    [/bean_/, { seed: { k: 'kidney', cm: 1.4, col: [236, 232, 222] }, germ: 7, dicot: 1, big: 0.6 }],
    [/pea_/, { seed: { k: 'round', cm: 0.7, col: [186, 196, 140] }, germ: 7, hypo: 1 }],
    [/okra/, { seed: { k: 'round', cm: 0.45, col: [60, 70, 54] }, germ: 6, dicot: 1 }],
    [/basil/, { seed: { k: 'round', cm: 0.15, col: [34, 30, 28] }, germ: 6, dicot: 1 }],
    [/chives|lemongrass/, { seed: { k: 'round', cm: 0.2, col: [30, 28, 26] }, germ: 10, mono: 1 }],
    [/leafy_herb/, { seed: SEED.tiny, germ: 10, dicot: 1 }],
    [/radish|turnip|beet/, { seed: { k: 'round', cm: 0.3, col: [140, 100, 70] }, germ: 4, dicot: 1 }],
    [/carrot|valerian/, { seed: { k: 'tear', cm: 0.25, col: [150, 120, 80] }, germ: 12, dicot: 1 }],
    [/potato/, { seed: { k: 'tuber', cm: 6, col: [214, 180, 110] }, germ: 14 }],
    [/garlic/, { seed: { k: 'clove', cm: 3, col: [236, 228, 214] }, germ: 10, mono: 1 }],
    [/onion/, { seed: { k: 'bulb', cm: 2.5, col: [200, 160, 100] }, germ: 8, mono: 1 }],
    [/ginger|turmeric/, { seed: { k: 'rhizome', cm: 6, col: [214, 180, 120] }, germ: 21, mono: 1 }],
    [/saffron/, { seed: { k: 'bulb', cm: 2.5, col: [150, 110, 80] }, germ: 14, mono: 1 }],
    [/ginseng/, { seed: { k: 'flat', cm: 0.5, col: [220, 210, 180] }, germ: 30, dicot: 1 }],
    [/strawberry/, { seed: { k: 'crown', cm: 4, col: [80, 120, 60] }, germ: 7 }],
    [/aloe/, { seed: { k: 'crown', cm: 6, col: [100, 150, 110] }, germ: 10 }],
    [/gotu/, { seed: SEED.tiny, germ: 14, dicot: 1 }],
    [/flower_herb/, { seed: { k: 'tear', cm: 0.25, col: [120, 100, 70] }, germ: 9, dicot: 1 }],
  ];
  function lookOf(S) { if (S.bloom) return Object.assign({}, S.look0 || (S.look0 = S.look)); /* js/blooms.js brings its own */ const m = L.find(([re]) => re.test(S.id)); return m ? Object.assign({}, m[1]) : {}; }
  function apply(list) {
    for (const S of list) {
      const lk = lookOf(S);
      if (!lk.seed) lk.seed = SEED.tear;
      if (lk.germ == null) lk.germ = S.lifecycle === 'micro' ? 2 : 7;
      if (lk.tree === false) S.morph.tree = false;
      if (lk.col) S.morph.leafColor = lk.col.slice();
      if (/strap|paddle/.test(S.morph.leaf) && lk.mono == null) lk.mono = 1;
      lk.shoot = /tuber|clove|bulb|rhizome|corm|crown|cutting/.test(lk.seed.k); // grown from a piece of the plant: a shoot comes straight up
      if (lk.dicot == null) lk.dicot = !lk.mono && !lk.hypo && !lk.shoot && S.morph.leaf !== 'cactus' ? 1 : 0;
      S.look = lk;
    }
  }
  // real leaf sizes (cm, the whole leaf at full size) where the generic size for the leaf shape was far too small
  const CM = [[/^cucumber/, 19], [/^squash_maxima/, 30], [/^squash_moschata/, 27], [/^squash_pepo/, 27], [/^corn_/, 75], [/^squash_zucchini/, 32], [/^squash/, 34], [/watermelon/, 15], [/^melon/, 15], [/^okra/, 24], [/^tomato_dwarf/, 16], [/^tomato_cherry/, 32], [/^tomato_/, 37],
    [/papaya/, 42], [/banana_super_dwarf/, 48], [/banana/, 60], [/moringa/, 42], [/^bean_/, 16], [/^pea_/, 9], [/passionflower|wild_dagga/, 11], [/kale|collard/, 30], [/chard/, 26]];
  apply(window.PLANTS || []);
  for (const S of window.PLANTS || []) { const m = CM.find(([re]) => re.test(S.id)); if (m && S.look && !S.look.cmSet) { S.look.cm = m[1]; S.look.cmSet = 1; } }
  for (const S of window.PLANTS || []) if (S.gourd && S.look) S.look.leaf = /_maxima_/.test(S.id) ? 'gourdR' : /_pepo_|_zucchini_/.test(S.id) ? 'gourdL' : 'gourd';
  for (const S of window.PLANTS || []) if (S.melo && S.look) { if (S.melo === 'melon') { S.look.leaf = 'melon'; S.look.col = S.morph.leafColor = [70, 112, 54]; } }
  for (const S of window.PLANTS || []) if (S.zuc && S.look) { S.look.cm = 32; S.look.upright = 1; }
  window.LOOKS = { lookOf, apply };
})();
