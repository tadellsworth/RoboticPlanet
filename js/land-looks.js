'use strict';
/*
 * How each biome's natural ground looks: what LAND.look (js/land-look.js, which says what each number does) holds beside the
 * Rust's and Greenreach's. One biome, one entry; its pictures are art/biomes/<biome>/land-*.webp (renderer/terrain/land_look.py).
 */
Object.assign(LAND.look, {
  // ---- polar (The Polar Caps)
  polar: { flat: [[126, 140, 152], [184, 198, 208], [66, 84, 100]], drift: 1, dark: '78,104,142', step: [0, 0.27, 0.14, 0.10, 0.06, 0.05, 0.04], lift: 0.19, pale: 'rgba(255,255,255,0.10)', deep: [0.40, 0.36], shade: [30, 52, 88], shadeA: 0.46, sun: [255, 255, 255], sunA: 0.50,
    wet: [86, 122, 158], wetA: 0.62, shoal: [126, 178, 204], shoalA: 0.66, abyss: [4, 14, 28], abyssA: 0.24, rag: 0.40, chip: 0.40, rugged: 0.52, bits: 1, rim: '255,255,255' },
  // ---- autumn (Emberwood)
  autumn: { flat: [[106, 86, 62], [150, 126, 92], [54, 43, 32]], drift: 1, dark: '24,13,6', step: [0, 0.27, 0.13, 0.09, 0.05, 0.04, 0.035], lift: 0.24, pale: 'rgba(255,226,170,0.06)', deep: [0.36, 0.33], shade: [18, 9, 4], shadeA: 0.54, sun: [255, 214, 150], sunA: 0.30,
    wet: [38, 26, 16], wetA: 0.64, shoal: [128, 120, 84], shoalA: 0.56, abyss: [6, 26, 36], abyssA: 0.24, rag: 0.45, chip: 0.38, rugged: 0.5, bits: 1, rim: '232,196,140' },
  // ---- savanna (The Long Grass)
  savanna: { flat: [[144, 116, 76], [194, 164, 112], [82, 63, 40]], drift: 1, dark: '58,34,12', step: [0, 0.27, 0.13, 0.09, 0.05, 0.04, 0.035], lift: 0.20, pale: 'rgba(255,240,200,0.06)', deep: [0.35, 0.32], shade: [36, 19, 7], shadeA: 0.50, sun: [255, 236, 186], sunA: 0.32,
    wet: [70, 48, 26], wetA: 0.62, shoal: [160, 142, 92], shoalA: 0.60, abyss: [18, 24, 14], abyssA: 0.24, rag: 0.44, chip: 0.38, rugged: 0.46, bits: 1, rim: '255,232,178' },
  // ---- tropical (The Shoals)
  tropical: { flat: [[200, 174, 128], [234, 214, 170], [138, 110, 74]], drift: 1, dark: '74,58,32', step: [0, 0.25, 0.12, 0.085, 0.05, 0.04, 0.035], lift: 0.15, pale: 'rgba(255,250,236,0.05)', deep: [0.34, 0.32], shade: [52, 42, 26], shadeA: 0.46, sun: [255, 252, 236], sunA: 0.42,
    wet: [142, 110, 70], wetA: 0.62, shoal: [206, 232, 196], shoalA: 0.74, abyss: [4, 58, 84], abyssA: 0.22, rag: 0.42, chip: 0.40, rugged: 0.55, bits: 1, rim: '255,250,226' },
  // ---- springs (Steamwells)
  springs: { flat: [[180, 142, 94], [224, 196, 146], [114, 79, 46]], drift: 1, dark: '66,44,22', step: [0, 0.27, 0.13, 0.09, 0.05, 0.04, 0.035], lift: 0.17, pale: 'rgba(255,246,222,0.05)', deep: [0.35, 0.32], shade: [46, 31, 17], shadeA: 0.48, sun: [255, 246, 218], sunA: 0.38,
    wet: [150, 88, 40], wetA: 0.60, shoal: [226, 214, 160], shoalA: 0.70, abyss: [2, 52, 60], abyssA: 0.22, rag: 0.40, chip: 0.30, rugged: 0.42, bits: 1, rim: '255,246,216' },
  // ---- swamp (Blackwater)
  swamp: { flat: [[76, 66, 46], [112, 99, 68], [34, 30, 20]], drift: 0.80, dark: '22,24,10', step: [0, 0.30, 0.13, 0.09, 0.055, 0.045, 0.04], lift: 0.14, pale: 'rgba(214,220,170,0.06)', deep: [0.42, 0.34], shade: [12, 14, 6], shadeA: 0.54, sun: [214, 220, 158], sunA: 0.26,
    wet: [30, 24, 12], wetA: 0.80, shoal: [96, 100, 58], shoalA: 0.62, abyss: [8, 14, 12], abyssA: 0.30, rag: 0.48, chip: 0.38, rugged: 0.55, bits: 1, rim: '198,206,140', way: [[104, 84, 54], [214, 190, 138]],
    bed: { 2: [[108, 104, 82], 0.60, '#93958a', 0.48], 3: [[44, 28, 16], 0.78, '#3a2b20', 0.42], 4: [[48, 42, 40], 0.66, '#565058', 0.38] } },
  // ---- volcanic (Cinderlands)
  volcanic: { flat: [[60, 54, 54], [90, 82, 80], [27, 23, 25]], drift: 0.85, dark: '16,12,12', step: [0, 0.32, 0.14, 0.095, 0.06, 0.045, 0.04], lift: 0.14, pale: 'rgba(222,208,196,0.07)', deep: [0.36, 0.32], shade: [12, 8, 8], shadeA: 0.56, sun: [232, 212, 196], sunA: 0.28,
    wet: [24, 14, 12], wetA: 0.86, shoal: [120, 40, 14], shoalA: 0.55, abyss: [20, 6, 4], abyssA: 0.16, rag: 0.42, chip: 0.50, rugged: 0.62, bits: 1, rim: '212,196,184', way: [[178, 162, 150], [262, 248, 234]],
    bed: { 2: [[132, 124, 114], 0.60, '#a09a92', 0.55], 3: [[52, 26, 18], 0.80, '#3c2620', 0.45], 4: [[44, 38, 46], 0.70, '#544c58', 0.42] } },
  // ---- lunar (Argos)
  lunar: { flat: [[118, 118, 124], [156, 156, 162], [64, 66, 74]], drift: 0.90, dark: '14,14,20', step: [0, 0.28, 0.12, 0.085, 0.055, 0.045, 0.04], lift: 0.10, pale: 'rgba(236,238,246,0.05)', deep: [0.30, 0.30], shade: [6, 6, 12], shadeA: 0.70, sun: [250, 250, 255], sunA: 0.34,
    wet: [204, 214, 226], wetA: 0.30, shoal: [204, 222, 236], shoalA: 0.70, abyss: [20, 34, 50], abyssA: 0.26, rag: 0.34, chip: 0.50, rugged: 0.60, bits: 1, rim: '240,242,250', way: [[206, 207, 213], [276, 277, 280]],
    bed: { 2: [[156, 156, 160], 0.55, '#b4b4b8', 0.45], 3: [[74, 62, 56], 0.72, '#5c504a', 0.45], 4: [[76, 76, 88], 0.66, '#70707e', 0.40] } },
  // ---- alien (The Bloom)
  alien: { flat: [[118, 86, 122], [164, 130, 168], [60, 39, 68]], drift: 0.80, dark: '20,8,34', step: [0, 0.30, 0.13, 0.09, 0.055, 0.045, 0.04], lift: 0.14, pale: 'rgba(224,200,240,0.06)', deep: [0.38, 0.32], shade: [14, 6, 26], shadeA: 0.54, sun: [230, 200, 250], sunA: 0.26,
    wet: [38, 14, 44], wetA: 0.78, shoal: [206, 120, 190], shoalA: 0.55, abyss: [52, 8, 52], abyssA: 0.26, rag: 0.46, chip: 0.40, rugged: 0.55, bits: 1, rim: '214,184,240', way: [[176, 154, 194], [262, 246, 270]],
    bed: { 2: [[126, 118, 140], 0.60, '#a29cb0', 0.50], 3: [[44, 24, 34], 0.80, '#3a2630', 0.45], 4: [[52, 40, 66], 0.66, '#5c5070', 0.38] } },
  // ---- hollow (The Hollow)
  hollow: { flat: [[94, 84, 122], [132, 120, 164], [42, 36, 62]], drift: 0.85, dark: '8,6,16', step: [0, 0.28, 0.12, 0.085, 0.055, 0.045, 0.04], lift: 0.14, pale: 'rgba(206,196,232,0.08)', deep: [0.40, 0.34], shade: [6, 4, 14], shadeA: 0.56, sun: [206, 190, 240], sunA: 0.34,
    wet: [150, 134, 190], wetA: 0.34, shoal: [104, 92, 150], shoalA: 0.60, abyss: [4, 4, 12], abyssA: 0.34, rag: 0.42, chip: 0.44, rugged: 0.55, bits: 1, mass: 0.78, rim: '212,196,246', way: [[176, 164, 204], [262, 252, 276]],
    bed: { 2: [[128, 122, 136], 0.60, '#a49eb0', 0.50], 3: [[46, 28, 26], 0.80, '#3c2a2a', 0.45], 4: [[50, 44, 66], 0.66, '#5a5270', 0.38] } },
});
