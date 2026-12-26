'use strict';
/*
 * How each biome's natural ground looks: what LAND.look (js/land-look.js, which says what each number does) holds beside the
 * Rust's and Greenreach's. One biome, one entry; its pictures are art/biomes/<biome>/land-*.webp (renderer/terrain/land_look.py).
 */
Object.assign(LAND.look, {
  // ---- polar (The Polar Caps)
  // ---- autumn (Emberwood)
  // ---- savanna (The Long Grass)
  // ---- tropical (The Shoals)
  // ---- springs (Steamwells)
  // ---- swamp (Blackwater)
  swamp: { drift: 0.80, dark: '22,24,10', step: [0, 0.30, 0.13, 0.09, 0.055, 0.045, 0.04], lift: 0.14, pale: 'rgba(214,220,170,0.06)', deep: [0.42, 0.34], shade: [12, 14, 6], shadeA: 0.54, sun: [214, 220, 158], sunA: 0.26,
    wet: [30, 24, 12], wetA: 0.80, shoal: [96, 100, 58], shoalA: 0.62, abyss: [8, 14, 12], abyssA: 0.30, rag: 0.48, chip: 0.38, rugged: 0.55, bits: 1, rim: '198,206,140', way: [[104, 84, 54], [214, 190, 138]],
    bed: { 2: [[108, 104, 82], 0.60, '#93958a', 0.48], 3: [[44, 28, 16], 0.78, '#3a2b20', 0.42], 4: [[48, 42, 40], 0.66, '#565058', 0.38] } },
  // ---- volcanic (Cinderlands)
  volcanic: { drift: 0.85, dark: '16,12,12', step: [0, 0.32, 0.14, 0.095, 0.06, 0.045, 0.04], lift: 0.14, pale: 'rgba(222,208,196,0.07)', deep: [0.36, 0.32], shade: [12, 8, 8], shadeA: 0.56, sun: [232, 212, 196], sunA: 0.28,
    wet: [24, 14, 12], wetA: 0.86, shoal: [120, 40, 14], shoalA: 0.55, abyss: [20, 6, 4], abyssA: 0.16, rag: 0.42, chip: 0.50, rugged: 0.62, bits: 1, rim: '212,196,184', way: [[178, 162, 150], [262, 248, 234]],
    bed: { 2: [[132, 124, 114], 0.60, '#a09a92', 0.55], 3: [[52, 26, 18], 0.80, '#3c2620', 0.45], 4: [[44, 38, 46], 0.70, '#544c58', 0.42] } },
  // ---- lunar (Argos)
  lunar: { drift: 0.90, dark: '14,14,20', step: [0, 0.28, 0.12, 0.085, 0.055, 0.045, 0.04], lift: 0.10, pale: 'rgba(236,238,246,0.05)', deep: [0.30, 0.30], shade: [6, 6, 12], shadeA: 0.70, sun: [250, 250, 255], sunA: 0.34,
    wet: [204, 214, 226], wetA: 0.30, shoal: [204, 222, 236], shoalA: 0.70, abyss: [20, 34, 50], abyssA: 0.26, rag: 0.34, chip: 0.50, rugged: 0.60, bits: 1, rim: '240,242,250', way: [[206, 207, 213], [276, 277, 280]],
    bed: { 2: [[156, 156, 160], 0.55, '#b4b4b8', 0.45], 3: [[74, 62, 56], 0.72, '#5c504a', 0.45], 4: [[76, 76, 88], 0.66, '#70707e', 0.40] } },
  // ---- alien (The Bloom)
  alien: { drift: 0.80, dark: '20,8,34', step: [0, 0.30, 0.13, 0.09, 0.055, 0.045, 0.04], lift: 0.14, pale: 'rgba(224,200,240,0.06)', deep: [0.38, 0.32], shade: [14, 6, 26], shadeA: 0.54, sun: [230, 200, 250], sunA: 0.26,
    wet: [38, 14, 44], wetA: 0.78, shoal: [206, 120, 190], shoalA: 0.55, abyss: [52, 8, 52], abyssA: 0.26, rag: 0.46, chip: 0.40, rugged: 0.55, bits: 1, rim: '214,184,240', way: [[176, 154, 194], [262, 246, 270]],
    bed: { 2: [[126, 118, 140], 0.60, '#a29cb0', 0.50], 3: [[44, 24, 34], 0.80, '#3a2630', 0.45], 4: [[52, 40, 66], 0.66, '#5c5070', 0.38] } },
  // ---- hollow (The Hollow)
  hollow: { drift: 0.85, dark: '8,6,16', step: [0, 0.28, 0.12, 0.085, 0.055, 0.045, 0.04], lift: 0.14, pale: 'rgba(206,196,232,0.08)', deep: [0.40, 0.34], shade: [6, 4, 14], shadeA: 0.56, sun: [206, 190, 240], sunA: 0.34,
    wet: [150, 134, 190], wetA: 0.34, shoal: [104, 92, 150], shoalA: 0.60, abyss: [4, 4, 12], abyssA: 0.34, rag: 0.42, chip: 0.44, rugged: 0.55, bits: 1, rim: '212,196,246', way: [[176, 164, 204], [262, 252, 276]],
    bed: { 2: [[128, 122, 136], 0.60, '#a49eb0', 0.50], 3: [[46, 28, 26], 0.80, '#3c2a2a', 0.45], 4: [[50, 44, 66], 0.66, '#5a5270', 0.38] } },
});
