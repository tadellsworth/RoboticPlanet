// The Freight Train in the Dry Suit (drykit.js): its cars in their plain ones' frame (freight.js: coupled 8 units apart, about 4 wide), short
// rubber aprons over the bogies, a pleated gangway at each coupling, so a train is one long jointed thing. Called by rob_dry.js.
//   loco      the pressure locomotive: one great lamp in its nose, two pump grilles under guards, air down both shoulders
//   flat, hopper   the goods cars, the load's place clear (x -84..84, y -37..37)
//   tankcar   its load in the glass gauge down its back (gauge0, gauge1); troopcar: twelve portholes (port0..11), one a rider or more
//   layercar  the Track Layer; sleepers, rails: what it carries alone; gantry: its gantry alone, turning about px 67, 0
//   bullet, bulletcar   the Streamliner: one smooth hull drawn out to a point, and its car
export const CX = { loco: 0, flat: 0, hopper: 0, tankcar: 0, troopcar: 0, layercar: 0, sleepers: 0, rails: 0, gantry: 0, bullet: 0, bulletcar: 0 };

export function suits(K) {
  const { L, M, THREE, TEAM, k, O, rect, rr, poly, ext, disc, strip, grime, eye, E, surf, bright, armor, top, bedM, rubber, orange, dark, black, steel, gun, seam, glow, haz,
    smooth, grow, shell, saddle, bolts, xturn, xring, turn, hose, seal, scanner, tail, stop, skirt, band, buckle, tape, air, lay, clipLamp, lamp, sleeve, boot, bell } = K;

  const lit = (hex, i) => { const m = M.emit(hex, i).clone(); delete m.userData.glow; return E(m, 0.1); };
  const work = (() => { const m = M.emit('#eafff6', 1.1).clone(); m.userData.glow = '#141a18'; return m; })();
  const plate = surf('plate', { hex: '#59656e', rough: 0.46, metal: 0.38, e: 0.4, blot: 0.12, stains: [['122,70,34', 18, 0.22, 6, 26], ['20,26,30', 30, 0.25, 10, 50]], chips: 22, bump: 1.4 });
  const ringM = surf('ringM', { hex: '#8b969c', rough: 0.36, metal: 0.55, e: 0.7, stains: [['122,70,34', 20, 0.25, 4, 18]], bump: 0.6 });
  const hoop = (x, w, hw, y0, h, inset) => { saddle(x - w / 2 - 1.4, w + 2.8, 0, hw, y0, h, inset, 0.08, orange, 0.7); saddle(x - w / 2, w, 0, hw, y0, h, inset, 0.08, ringM, 1.6, { bolts: 2, br: 0.9, bm: bright }); };
  const amber = (x, y, h) => { disc(x, y, 4.5, h, 0.12, dark); disc(x, y, 3, h + 0.12, 0.04, lit('#ffb340', 1.4), { cast: false }); bell(x, y, 5.6, h + 0.02, 0.24, { w: 1.2, hl: 0.35 }); };
  const hatch = (x, y, r, h) => { disc(x, y, r, h, 0.05, rubber); disc(x, y, r * 0.78, h + 0.05, 0.04, bright); L.hoop(r * k, 0.03, orange, x * k, h + 0.05, y * k, O()); };
  // the gangway at an end (s: 1 ahead, -1 behind): three deep pleats, clamped to the car
  const gangway = s => { for (let i = 0; i < 3; i++) ext(rr(s > 0 ? 93 + i * 4.4 : -97.4 - i * 4.4, -25 + (i % 2) * 2.4, 4.4, 50 - (i % 2) * 4.8, 1.8), 0.5, 1.0 - (i % 2) * 0.14, rubber, { bevel: 0.07, dirt: 0 }); rect(s * 93 - 1.6, -27, 3.2, 54, 0.55, 1.02, orange, { dirt: 0 }); };
  // the running gear: an apron over each bogie, a bottle slung between them, the car's frame
  function under(front = true, ends = [[-92, -34], [34, 92]]) {
    for (const s of [-1, 1]) { for (const [a, b] of ends) skirt(a, b, s, { yi: 37, yo: 50, hem: 5, h: 1.12, pleat: 7, yc: 43.6, strips: [[a + 9, b - 9]] }); if (ends.length > 1) air(-28, 24, s * 45, 1.0, 6.6, { straps: [-16, 14] }); }
    rect(-94, -38, 188, 76, 0.4, 0.5, dark, { dirt: 0 }); gangway(-1); if (front) gangway(1);
  }

  function loco() {
    under(false, [[-92, -30], [26, 84]]);
    // the hull: one long pressure hull, its bow rounded off; four riveted bands
    const N = smooth([[-93, -37], [62, -37], [88, -32], [103, -17], [103, 17], [88, 32], [62, 37], [-93, 37]], 9, 300);
    ext(poly([[112, -19], [94, -40], [84, -42], [84, 42], [94, 40], [112, 19]]), 0.45, 0.8, armor, { bevel: 0.08 }); ext(poly([[116, -17], [100, -40], [95, -40], [111, -16], [111, 16], [95, 40], [100, 40], [116, 17]]), 0.5, 0.62, haz, { bevel: 0.03 });
    band(grow(N, 2), grow(N, -2.4), 0.98, 0.08, orange); shell(N, 1.0, 1.24, 17, plate, { wall: 0.1, dirt: 0.12 }); const t = 2.24; grime(-90, -24, 170, 48, t + 0.005, 0.6, 31);
    for (const x of [-84, -38, 8, 48]) hoop(x, 5, 37, 1.0, 1.24, 17);
    // two pump grilles: the blades under a guard, a rubber lip
    for (const x of [-61, -15]) { disc(x, 0, 16, t - 0.02, 0.1, rubber); disc(x, 0, 14, t + 0.06, 0.03, black, { cast: false }); for (let i = 0; i < 6; i++) { const a = i * Math.PI / 3 + 0.2; strip(x + Math.cos(a) * 3, Math.sin(a) * 3, x + Math.cos(a + 0.35) * 12, Math.sin(a + 0.35) * 12, 3.6, t + 0.09, 0.03, steel, { cast: false }); } for (const r of [5, 9.4, 13.8]) L.hoop(r * k, 0.026, bright, x * k, t + 0.16, 0, O()); for (let i = 0; i < 4; i++) { const a = i * Math.PI / 4; strip(x - Math.cos(a) * 14, -Math.sin(a) * 14, x + Math.cos(a) * 14, Math.sin(a) * 14, 1.2, t + 0.17, 0.03, bright); } L.hoop(16 * k, 0.034, orange, x * k, t + 0.08, 0, O()); disc(x, 0, 2.6, t + 0.18, 0.04, orange); }
    for (const s of [-1, 1]) for (const [a, b] of [[-79, -43], [-33, 3], [13, 43]]) strip(a, s * 22, b, s * 22, 3, 2.05, 0.05, lit(TEAM, 1.3));
    rect(14, -13, 28, 26, t, 0.05, top, { dirt: 0.1 }); for (const x of [18, 24.5, 31, 37.5]) rect(x, -11, 2, 22, t + 0.05, 0.03, black, { dirt: 0, cast: false }); // (its vent)
    // the bridge: the eye across its brow, a hatch, the scanner, the beacon; one great lamp in the nose, a clip lamp either side
    hatch(66, 0, 7.6, t); amber(57.6, -14, t - 0.04); scanner(58, 17, t - 0.12);
    ext(poly([[87, -24], [94, -12], [94, 12], [87, 24], [82.6, 22], [89, 10], [89, -10], [82.6, -22]]), 2.0, 0.24, eye(TEAM, 1.5, 0.3), { bevel: 0.01, cast: false });
    lamp(104, 1.95, 0, 9, { len: 1, pitch: -10, rim: orange }); clipLamp(92, 1.86, -28, 7, -7, 1.6); clipLamp(92, 1.86, 28, 7, 7, 1.6);
    tail(-97, [-46, 38], 0.9); for (const s of [-1, 1]) stop(-95, s * 32 - 3.5, 1.3);
    seal(-92, 1.4, 30); seal(-92, 1.4, -30); seal(28, 2.2, 0); seal(24, 1, 46);
  }

  // a goods car's sides: a rail taped to the bed, its headstocks in hazard stripes
  function sides(h, w = 4.6) { for (const s of [-1, 1]) { ext(rr(-90, s < 0 ? -42 : 42 - w, 180, w, 1.6), 0.9, h, top, { bevel: 0.03 }); for (const x of [-76, -46, -16, 16, 46, 76]) tape(x, s * (41 - w), x, s * 42.6, 0.9 + h, 5); } for (const s of [-1, 1]) { ext(rr(s > 0 ? 85 : -91, -40, 6, 80, 1.4), 0.9, h + 0.08, armor, { bevel: 0.03 }); rect(s > 0 ? 86.4 : -89.8, -20, 3.4, 40, 0.98 + h, 0.03, haz, { dirt: 0 }); for (const q of [-1, 1]) rect(s * 88 - 1.6, q * 32 - 4, 3.2, 8, 0.98 + h, 0.04, glow, { dirt: 0, cast: false }); } }
  function flat() {
    under(); rect(-88, -38, 176, 76, 0.9, 0.12, bedM, { dirt: 0 }); grime(-86, -36, 172, 72, 1.03, 1.0, 5);
    for (let y = -28; y <= 28; y += 9.33) rect(-85, y - 0.8, 170, 1.6, 1.02, 0.02, seam, { dirt: 0, cast: false }); for (const x of [-63, -31, 0, 31, 63]) strip(x, -37, x, 37, 1.2, 1.02, 0.024, seam);
    for (const x of [-72, -24, 24, 72]) for (const s of [-1, 1]) { const r = new THREE.TorusGeometry(2.4 * k, 0.026, 8, 16); r.rotateX(Math.PI / 2); L.mesh(r, steel, x * k, 1.05, s * 33 * k, O({ dirt: 0 })); }
    sides(0.34); seal(-93, 1, 24); seal(93, 1, -24); seal(0, 1, 46);
  }
  function hopper() {
    under(); const inner = E(M.plain('#4a555b', 0.7, 0.25), 0.4);
    rect(-88, -38, 176, 76, 0.7, 0.06, inner, { dirt: 0 }); for (const s of [-1, 1]) for (const [a, b] of [[-86, -4], [4, 86]]) { const m = (a + b) / 2; ext(poly([[s > 0 ? m : a, -36], [s > 0 ? b : m, -36], [s > 0 ? b : m, 36], [s > 0 ? m : a, 36]]), 0.76, 0.04, inner, { bevel: 0.01 }); rect(m - 9, s * 18 - 9, 18, 18, 0.82, 0.03, black, { dirt: 0, cast: false }); L.hoop(8.6 * k, 0.03, steel, m * k, 0.86, s * 18 * k, O()); }
    rect(-3, -37, 6, 74, 0.8, 0.34, armor, { dirt: 0 });
    for (const s of [-1, 1]) for (let x = -78; x <= 78; x += 13) rect(x - 1.6, s * 41.6 - 2.4, 3.2, 4.8, 0.8, 0.9, ringM, { dirt: 0 });
    // the rim: a pressure lip on a thick gasket, clamped down all round
    const N = smooth([[-90, -42], [90, -42], [90, 42], [-90, 42]], 5, 260); band(grow(N, 1.4), grow(N, -6.4), 1.44, 0.1, orange); band(N, grow(N, -4.6), 1.54, 0.12, ringM);
    for (const s of [-1, 1]) for (const x of [-66, -22, 22, 66]) buckle(x, s * 39.6, 1.66, 0, 7); for (const s of [-1, 1]) { for (const y of [-22, 22]) buckle(s * 87.6, y, 1.66, Math.PI / 2, 7); strip(s * 87.6, -12, s * 87.6, 12, 2.6, 1.67, 0.03, glow); }
    seal(-93, 1, 24); seal(93, 1, -24); seal(0, 1.6, 41);
  }
  function tankcar() {
    under(); const steelM = surf('tanker', { hex: '#a4afb3', rough: 0.3, metal: 0.5, e: 0.8, blot: 0.1, stains: [['110,70,40', 16, 0.22, 6, 26], ['50,80,80', 20, 0.16, 10, 44]], chips: 14, bump: 0.5, scr: 60 }), X0 = -90, X1 = 90, W = 36, h = 1.4, sq = 0.62, q = m => { m.scale.y = sq; m.position.y = h; return m; };
    const p = []; for (let i = 0; i <= 8; i++) { const t = i / 8 * Math.PI / 2; p.push([X0 + 11 - 11 * Math.cos(t), W * Math.sin(t)]); } for (let i = 0; i <= 8; i++) { const t = i / 8 * Math.PI / 2; p.push([X1 - 11 + 11 * Math.sin(t), W * Math.cos(t)]); } q(xturn(p, h, 0, steelM, { seg: 64 }));
    for (const x of [-76, -27, 22, 71]) { q(xring(x - 1.4, 8.4, W + 0.7, h, 0, rubber, { seg: 64 })); q(xring(x, 5.4, W + 1.5, h, 0, orange, { seg: 64 })); for (const s of [-1, 1]) buckle(x + 2.7, s * 23, h + Math.sqrt(1 - (23 / (W + 1.5)) ** 2) * (W + 1.5) * k * sq, 0, 5); }
    for (const s of [-1, 1]) for (const [a, b] of [[-65, -31], [-16, 18], [33, 67]]) strip(a, s * 28.6, b, s * 28.6, 2.6, h + Math.sqrt(1 - (28.6 / W) ** 2) * W * k * sq + 0.02, 0.05, lit(TEAM, 1.2));
    const t = h + W * k * sq, g0 = -62, g1 = 62; rect(g0 - 6, -11, g1 - g0 + 12, 22, t - 0.08, 0.12, dark, { dirt: 0 }); for (const s of [-1, 1]) { rect(g0 - 6, s * 11 - 1, g1 - g0 + 12, 2, t - 0.06, 0.18, bright, { dirt: 0 }); for (let i = 0; i <= 8; i++) rect(g0 + (g1 - g0) * i / 8 - 0.6, s * 9.4 - (i % 4 ? 0.9 : 1.7), 1.2, i % 4 ? 1.8 : 3.4, t + 0.05, 0.01, E(M.plain('#cfd8d6', 0.6), 0.1), { dirt: 0, cast: false }); }
    xturn([[g0, 5.6], [g1, 5.6]], t + 0.16, 0, E(M.plain('#12191c', 0.35, 0.1), 0.5)); sleeve(g0, g1, 7, t + 0.16, 0, { a: 0.1, hl: 0.8 }); for (const x of [g0 - 3.5, g1 - 1.5]) { xring(x, 5, 8.6, t + 0.16, 0, rubber); xring(x + 1.2, 2.6, 9.2, t + 0.16, 0, orange); }
    L.mark('gauge0', g0 * k, t, 0, K.G); L.mark('gauge1', g1 * k, t, 0, K.G); for (const x of [-76, 76]) hatch(x, 0, 5, t - 0.04); seal(-93, 1, 24); seal(93, 1, -24); seal(76, 2, 0);
  }
  function troopcar() {
    under(); const N = smooth([[-92, -36], [92, -36], [92, 36], [-92, 36]], 8, 280), t = 2.12; band(grow(N, 2), grow(N, -2.4), 0.98, 0.08, orange); shell(N, 1.0, 1.12, 19, plate, { wall: 0.1, dirt: 0.12 }); grime(-88, -22, 176, 44, t + 0.005, 0.6, 37);
    rect(-86, -4.4, 172, 8.8, t, 0.03, M.paint(TEAM, { rivets: false }), { dirt: 0 }); rect(-86, -1.6, 172, 3.2, t + 0.03, 0.02, lit(TEAM, 1.15), { dirt: 0, cast: false });
    for (const x of [-86, -29, 29, 86]) hoop(x, 5, 36, 1.0, 1.12, 19);
    let i = 0; for (const x of [-73.5, -57.5, -41.5, 41.5, 57.5, 73.5]) for (const s of [-1, 1]) { const y = s * 17, h = t - 0.06; disc(x, y, 7.4, h - 0.06, 0.12, rubber); L.hoop(6.1 * k, 0.05, ringM, x * k, h + 0.06, y * k, O()); disc(x, y, 5.1, h + 0.02, 0.04, E(M.plain('#0b1a1f', 0.16, 0.2), 1.4), { cast: false }); bell(x, y, 4.6, h + 0.04, 0.1, { w: 0.01, hl: 0.7, a: 0.02 }); L.mark('port' + String(i++).padStart(2, '0'), x * k, h, y * k, K.G); }
    for (const s of [-1, 1]) { ext(rr(-18, s * 17 - 11, 36, 22, 3), t - 0.1, 0.08, top, { bevel: 0.03 }); strip(0, s * 7, 0, s * 27, 1.2, t - 0.02, 0.02, seam); for (const q of [-1, 1]) rect(q * 5 - 1, s * 17 - 5, 2, 10, t - 0.02, 0.06, orange, { dirt: 0 }); } // (its doors)
    seal(-93, 1, 24); seal(93, 1, -24); seal(0, 2, 27);
  }
  const DECK = 1.02;
  function layercar() {
    under(); rect(-88, -38, 176, 76, 0.9, 0.12, bedM, { dirt: 0 }); grime(-86, -36, 172, 72, 1.03, 1.0, 9); for (const x of [-70, -46, -22, 2, 26]) strip(x, -28, x, 28, 1.2, DECK, 0.024, seam);
    for (const s of [-1, 1]) for (const x of [-78, -30, 20]) ext(rr(x - 3, s * 31 - 3, 6, 6, 1.4), DECK, 0.42, orange, { bevel: 0.03 }); // (the stakes that hold the stacks)
    sides(0.3); disc(67, 0, 23, DECK, 0.1, gun); L.hoop(21 * k, 0.045, orange, 67 * k, DECK + 0.1, 0, O()); for (let i = 0; i < 12; i++) { const a = i * Math.PI / 6; disc(67 + Math.cos(a) * 17, Math.sin(a) * 17, 1.5, DECK + 0.1, 0.05, bright); } seal(-93, 1, 24); seal(93, 1, -24); seal(67, 1.2, 22);
  }
  function rails() { for (const s of [-1, 1]) { rect(-86, s * 31.5 - 2.8, 122, 5.6, DECK + 0.02, 0.05, steel, { dirt: 0 }); rect(-86, s * 31.5 - 1.3, 122, 2.6, DECK + 0.06, 0.16, bright, { dirt: 0 }); for (const x of [-60, 8]) rect(x, s * 31.5 - 3.6, 4, 7.2, DECK + 0.1, 0.16, orange, { dirt: 0 }); } }
  function sleepers() { // three stacks down the bed (the game shows as many as are left, tail first)
    const conc = surf('conc', { hex: '#a9aca4', rough: 0.85, metal: 0.02, e: 0.2, blot: 0.2, bump: 1 });
    for (const x0 of [-83, -46, -9]) { for (let i = 0; i < 4; i++) for (const h of [0, 1]) ext(rr(x0 + i * 8.2 + h * 0.8, -26 + h, 6.8, 52 - 2 * h, 1.2), DECK + h * 0.24, 0.22, conc, { bevel: 0.03 }); for (const y of [-15, 15]) tape(x0 - 1, y, x0 + 33, y, DECK + 0.47, 4); }
  }
  function gantry() { // a post on the turntable, its jib out over the nose with a grab, a lamp looking down on the work
    const P = (w, h, d, mat, x, y, z, o = {}) => L.box(w * k, h, d * k, mat, (x) * k, y, z * k, O(Object.assign({ parent: K.G, dirt: 0 }, o)));
    turn([[13, DECK + 0.1], [13, DECK + 0.3], [10, DECK + 0.38], [12, DECK + 0.5], [9.4, DECK + 0.6], [10.6, DECK + 0.72], [8.6, DECK + 0.84]], 67, 0, rubber); disc(67, 0, 9, DECK + 0.84, 0.14, gun);
    for (const s of [-1, 1]) { P(66, 0.2, 4.4, haz, 74, DECK + 0.98, s * 9); boot(50, 62, 3, 2.6, DECK + 1.1, s * 9, { n: 3, amp: 1, w: 2.2 }); } for (const x of [44, 58, 92, 104]) P(3.6, 0.18, 22, steel, x, DECK + 1.0, 0); P(12, 0.26, 26, armor, 104, DECK + 1.0, 0); P(4, 0.2, 40, bright, 104, DECK + 0.8, 0); for (const s of [-1, 1]) P(8, 0.24, 4, orange, 104, DECK + 0.74, s * 19);
    disc(67, 0, 4.6, DECK + 1.1, 0.1, eye(TEAM, 1.4, 0.4), { cast: false }); lamp(112, DECK + 1.2, 0, 4.6, { len: 1.1, lens: work, shine: false, main: false, guard: false, fins: false, pitch: -14, rim: orange });
  }

  // ---- the Streamliner: low and smooth, one apron the whole length of each car
  function slim(o, h, inset) { band(grow(o, 2), grow(o, -2.2), 0.94, 0.08, orange); shell(o, 0.96, h, inset, surf('slim', { hex: '#7b8a92', rough: 0.3, metal: 0.4, e: 0.6, blot: 0.1, stains: [['20,40,46', 24, 0.2, 10, 50]], chips: 8, bump: 0.5 }), { wall: 0.08, dirt: 0.1 }); }
  function bullet() {
    for (const s of [-1, 1]) skirt(-92, 58, s, { yi: 34, yo: 45, hem: 5, h: 1.06, pleat: 7, yc: 40, strips: [[-80, -8], [2, 44]] }); rect(-94, -34, 150, 68, 0.4, 0.5, dark, { dirt: 0 }); gangway(-1);
    const N = smooth([[-93, -35], [40, -35], [82, -25], [118, -5], [118, 5], [82, 25], [40, 35], [-93, 35]], 16, 340), t = 2.06; slim(N, 1.1, 22);
    for (const x of [-84, -20]) hoop(x, 4.6, 35, 0.96, 1.1, 22);
    rect(-78, -4, 52, 8, t, 0.03, M.paint(TEAM, { rivets: false }), { dirt: 0 }); rect(-78, -1.5, 52, 3, t + 0.03, 0.02, lit(TEAM, 1.2), { dirt: 0, cast: false });
    for (const s of [-1, 1]) { strip(-74, s * 21, -30, s * 21, 2.6, t - 0.14, 0.04, lit(TEAM, 1.1)); strip(-10, s * 21, 40, s * 18, 2.6, t - 0.12, 0.04, lit(TEAM, 1.1)); for (const x of [-68, -56, -44, -32]) rect(x, s * 12 - 3, 7, 6, t, 0.02, black, { dirt: 0, cast: false }); }
    // its glass, a dark visor across the slope of the nose; the light bar under it, two clip lamps let into its cheeks
    ext(poly([[46, -17], [70, -12], [78, 0], [70, 12], [46, 17], [40, 14], [40, -14]]), t - 0.05, 0.09, E(M.plain('#0b1a1f', 0.12, 0.3), 1.5), { bevel: 0.03 }); L.mark('visor', 58 * k, t, 0, K.G); for (const y of [-7, 7]) strip(41, y, 74, y * 0.6, 1.4, t + 0.05, 0.03, orange);
    ext(poly([[97, -13], [104, -5], [104, 5], [97, 13], [92.6, 11], [99, 3], [99, -3], [92.6, -11]]), 1.66, 0.24, eye(TEAM, 1.5, 0.3), { bevel: 0.01, cast: false }); clipLamp(84, 1.62, -20, 6.4, -9, 1.4); clipLamp(84, 1.62, 20, 6.4, 9, 1.4); amber(20, 0, t);
    tail(-97, [-42, 34], 0.9); for (const s of [-1, 1]) stop(-95, s * 26 - 3.5, 1.3); seal(-92, 1.4, 30); seal(-92, 1.4, -30); seal(40, 1.4, 34);
  }
  function bulletcar() {
    for (const s of [-1, 1]) skirt(-92, 92, s, { yi: 34, yo: 45, hem: 5, h: 1.06, pleat: 7, yc: 40, strips: [[-80, -4], [4, 80]] }); rect(-94, -34, 188, 68, 0.4, 0.5, dark, { dirt: 0 }); gangway(-1); gangway(1);
    slim(smooth([[-93, -36], [93, -36], [93, 36], [-93, 36]], 14, 320), 0.62, 8); const W = smooth([[-80, -30], [80, -30], [80, 30], [-80, 30]], 7, 220); // the well its load lies in
    ext(poly(grow(W, 1.4)), 1.5, 0.12, rubber, { bevel: 0.03 }); ext(poly(W), 1.6, 0.05, bedM, { bevel: 0.01 }); band(grow(W, 3), grow(W, -1.4), 1.6, 0.1, orange); for (let y = -22; y <= 22; y += 8.8) rect(-78, y - 0.7, 156, 1.4, 1.66, 0.02, seam, { dirt: 0, cast: false });
    seal(-93, 1, 24); seal(93, 1, -24);
  }
  return { loco, flat, hopper, tankcar, troopcar, layercar, sleepers, rails, gantry, bullet, bulletcar };
}
