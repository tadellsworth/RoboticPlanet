'use strict';
/*
 * How each biome's natural ground looks: what LAND.look (js/land-look.js, which says what each number does) holds beside the
 * Rust's and Greenreach's. One biome, one entry; its pictures are art/biomes/<biome>/land-*.webp (renderer/terrain/land_look.py).
 */
Object.assign(LAND.look, {
  // ---- polar (The Polar Caps)
  polar: { drift: 1, dark: '78,104,142', step: [0, 0.27, 0.14, 0.10, 0.06, 0.05, 0.04], lift: 0.19, pale: 'rgba(255,255,255,0.10)', deep: [0.40, 0.36], shade: [30, 52, 88], shadeA: 0.46, sun: [255, 255, 255], sunA: 0.50,
    wet: [86, 122, 158], wetA: 0.62, shoal: [126, 178, 204], shoalA: 0.66, abyss: [4, 14, 28], abyssA: 0.24, rag: 0.40, chip: 0.40, rugged: 0.52, bits: 1, rim: '255,255,255' },
  // ---- autumn (Emberwood)
  autumn: { drift: 1, dark: '24,13,6', step: [0, 0.27, 0.13, 0.09, 0.05, 0.04, 0.035], lift: 0.24, pale: 'rgba(255,226,170,0.06)', deep: [0.36, 0.33], shade: [18, 9, 4], shadeA: 0.54, sun: [255, 214, 150], sunA: 0.30,
    wet: [38, 26, 16], wetA: 0.64, shoal: [128, 120, 84], shoalA: 0.56, abyss: [6, 26, 36], abyssA: 0.24, rag: 0.45, chip: 0.38, rugged: 0.5, bits: 1, rim: '232,196,140' },
  // ---- savanna (The Long Grass)
  savanna: { drift: 1, dark: '58,34,12', step: [0, 0.27, 0.13, 0.09, 0.05, 0.04, 0.035], lift: 0.20, pale: 'rgba(255,240,200,0.06)', deep: [0.35, 0.32], shade: [36, 19, 7], shadeA: 0.50, sun: [255, 236, 186], sunA: 0.32,
    wet: [70, 48, 26], wetA: 0.62, shoal: [160, 142, 92], shoalA: 0.60, abyss: [18, 24, 14], abyssA: 0.24, rag: 0.44, chip: 0.38, rugged: 0.46, bits: 1, rim: '255,232,178' },
  // ---- tropical (The Shoals)
  tropical: { drift: 1, dark: '74,58,32', step: [0, 0.25, 0.12, 0.085, 0.05, 0.04, 0.035], lift: 0.15, pale: 'rgba(255,250,236,0.05)', deep: [0.34, 0.32], shade: [52, 42, 26], shadeA: 0.46, sun: [255, 252, 236], sunA: 0.42,
    wet: [142, 110, 70], wetA: 0.62, shoal: [206, 232, 196], shoalA: 0.74, abyss: [4, 58, 84], abyssA: 0.22, rag: 0.42, chip: 0.40, rugged: 0.55, bits: 1, rim: '255,250,226' },
  // ---- springs (Steamwells)
  springs: { drift: 1, dark: '66,44,22', step: [0, 0.27, 0.13, 0.09, 0.05, 0.04, 0.035], lift: 0.17, pale: 'rgba(255,246,222,0.05)', deep: [0.35, 0.32], shade: [46, 31, 17], shadeA: 0.48, sun: [255, 246, 218], sunA: 0.38,
    wet: [150, 88, 40], wetA: 0.60, shoal: [226, 214, 160], shoalA: 0.70, abyss: [2, 52, 60], abyssA: 0.22, rag: 0.40, chip: 0.30, rugged: 0.42, bits: 1, rim: '255,246,216' },
  // ---- swamp (Blackwater)
  // ---- volcanic (Cinderlands)
  // ---- lunar (Argos)
  // ---- alien (The Bloom)
  // ---- hollow (The Hollow)
});
