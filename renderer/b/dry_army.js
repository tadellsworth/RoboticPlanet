// The army's six robots in the Dry Suit (drykit.js): each its plain self (rob_<kind>.js: its shape, its size, its weapon), dressed for
// the sea floor. CX: how far ahead of the middle of its frame each stands, as in its plain scene. Called by rob_dry.js.
export const CX = { warbot: 16, bulwark: 4, torch: 10, skirmisher: 4, arccaster: 4, railgunner: 12 };

export function suits(K) {
  const { L, M, THREE, TEAM, k, O, rect, rr, poly, ext, disc, strip, hazard, tyre, grime, eye, E, surf, bright, armor, top, roof, rubber, orange, dark, black, steel, gun, seam, glow, haz,
    smooth, grow, bolts, along, xturn, xring, coilRing, tube, hose, seal, scanner, fittings, tracks, wheel, tail, stop, skirt, band, roll, buckle, tape, air, lay, clipLamp, boot, sleeve, cap, bellows, bell, ring, turn } = K;

  const dim = (m, g) => { const n = m.clone(); n.userData.glow = g; return n; }; // (a light that spills less: the thing it's in still shows)

  function warbot() {
    tracks(57, 22);
    for (const s of [-1, 1]) { skirt(-92, 86, s); for (const x of [-50, 6, 58]) buckle(x, s * 49.6, 1.02, 0, 5); }
    // the wedge hull as it always was, its seams taped
    const H = [[104, 0], [70, -46], [-88, -48], [-100, -36], [-100, 36], [-88, 48], [70, 46]];
    ext(poly(H), 0.34, 0.66, armor, { bevel: 0.08 }); ext(poly([[98, 0], [68, -38], [30, -38], [30, 38], [68, 38]]), 1.0, 0.08, top, { bevel: 0.03 });
    grime(-94, -46, 162, 92, 1.01, 0.8, 41);
    const N = smooth([[101, 0], [69, -42], [27, -42], [27, 42], [69, 42]], 3, 160); band(N, grow(N, -5), 1.07, 0.06, orange);
    tape(-60, -46, -60, 46, 1.0, 5.5); for (const s of [-1, 1]) buckle(-60, s * 40, 1.03, Math.PI / 2, 5); for (const s of [-1, 1]) buckle(28.5, s * 34, 1.12, Math.PI / 2, 5);
    // the nose sensor under a clear cover
    ext(poly([[88, -14], [94, -6], [94, 6], [88, 14], [83, 12], [87, 4], [87, -4], [83, -12]]), 1.08, 0.12, eye(TEAM, 1.5, 0.4), { bevel: 0.01, cast: false });
    // turret ring: bellows spreading from under the turret, clamped above and below
    const TT = [[26, -18], [11, -34], [-46, -34], [-57, -22], [-57, 22], [-46, 34], [11, 34], [26, 18]], ro = smooth(TT, 9, 200);
    for (const [d, h] of [[9.6, 1.09], [6.0, 1.19], [2.4, 1.29]]) roll(grow(ro, d), 2.5, h, rubber); band(grow(ro, 14.6), grow(ro, 11.2), 1.0, 0.09, orange); band(grow(ro, 1.8), grow(ro, -2.5), 1.34, 0.09, orange);
    ext(poly(TT), 1.4, 0.4, top, { bevel: 0.08 }); ext(rr(-45, -24, 50, 48, 8), 1.79, 0.06, roof, { bevel: 0.02 }); grime(-50, -32, 70, 64, 1.86, 0.6, 12);
    disc(-20, 14, 9, 1.85, 0.05, rubber); disc(-20, 14, 7, 1.9, 0.06, bright); wheel(-20, 14, 2.02, 5, steel); L.hoop(9 * k, 0.03, orange, -20 * k, 1.9, 14 * k, O());
    scanner(-36, -12, 1.84); fittings(1.82); bolts([[-40, 1.86, 16], [-40, 1.86, 20]], 1, bright);
    // the railgun: a concertina boot at the breech, the rails and coils as before in a clear sleeve, a rubber muzzle cap
    const gh = 1.62; ext(rr(12, -17, 16, 34, 4), 1.44, 0.4, gun, { bevel: 0.05 });
    { const p = []; const n = 7; for (let i = 0; i <= n * 8; i++) { const t = i / (n * 8); p.push([26 + 26 * t, 14.5 - 4 * t + 2.4 * (Math.abs(Math.sin(t * n * Math.PI)) - 0.5)]); } xturn(p, gh, 0, rubber); xring(24, 4, 16.4, gh, 0, orange); xring(50, 4, 11.6, gh, 0, orange); }
    for (const s of [-1, 1]) ext(rr(50, s * 3.6 - 1.7, 82, 3.4, 1), gh - 0.13, 0.26, steel, { bevel: 0.02, dirt: 0 }); xturn([[50, 2.4], [132, 2.4]], gh, 0, gun);
    for (const x of [62, 76, 90, 104]) coilRing(x, 7.6, 1.9, gh);
    sleeve(52, 118, 11, gh);
    xring(82, 2.6, 11.6, gh, 0, orange); xturn([[114, 11.5], [116, 13], [124, 13], [130, 12], [134, 9.5], [132, 7]], gh, 0, rubber); xring(116, 4, 13.8, gh, 0, orange); xturn([[132, 8], [135, 6.5], [137, 0]], gh, 0, eye(TEAM, 1.4, 0.55), { cast: false });
    // two air bottles strapped across the engine deck, their hoses into the bellows
    rect(-98, -30, 36, 60, 1.0, 0.08, dark, { dirt: 0 }); for (const y of [-25, 0, 25]) rect(-99, y - 2, 36, 4, 1.08, 0.1, steel, { dirt: 0 });
    for (const s of [-1, 1]) { air(-109, -68, s * 13, 1.5, 11, { bs: 0, straps: [-97, -78] }); hose([[-64, 1.5, s * 13], [-59, 1.6, s * 18], [-60, 1.45, s * 32], [-50, 1.22, s * 41]], 2.6, rubber, { rib: 2.2, amp: 0.25 }); }
    // clip-on lamps: a big one and a small one, clamped to the hull, their cables taped back
    clipLamp(62, 1.36, -34, 10.5, -3); clipLamp(62, 1.3, 34, 9, 4);
    tail(-104, [-46, 38]); stop(-104, -36, 0.7); stop(-104, 29, 0.7);
    seal(-52, 1.2, 42); seal(38, 1.7, 12); seal(-100, 1.7, 14); seal(40, 1.0, -46);
  }

  // the heavy one: the shield-bow across its front wrapped in a rubber bumper, its three emitters under glass, the violet core sealed under a clear dome
  function bulwark() {
    tracks(64, 28);
    for (const s of [-1, 1]) { skirt(-98, 74, s, { yi: 55, yo: 77, h: 1.12, hem: 11, strips: [[-86, 58]] }); for (const x of [-60, -10, 44]) buckle(x, s * 57.8, 1.12, 0, 5); }
    // the blunt hull, its deck taped round
    ext(poly([[70, -46], [52, -56], [-86, -56], [-100, -42], [-100, 42], [-86, 56], [52, 56], [70, 46]]), 0.36, 0.78, armor, { bevel: 0.09 });
    ext(rr(-94, -47, 156, 94, 10), 1.14, 0.06, top, { bevel: 0.02 }); grime(-94, -46, 156, 92, 1.21, 0.8, 77);
    const D = smooth([[-93, -46], [60, -46], [60, 46], [-93, 46]], 9, 200); band(D, grow(D, -4.4), 1.19, 0.06, orange);
    // the shield-bow: the plain one's thick crescent, a fat rubber bumper along its face, sealed behind with an orange band
    const arcP = (r, a0, a1, n) => { const p = []; for (let i = 0; i <= n; i++) { const a = a0 + (a1 - a0) * i / n; p.push([10 + Math.cos(a) * r, Math.sin(a) * r]); } return p; }, A = 1.02;
    ext(poly([...arcP(107, -A, A, 24), ...arcP(88, A, -A, 24)]), 0.42, 0.98, top, { bevel: 0.07 });
    for (const [r, h, w] of [[109, 0.62, 6.4], [110, 0.98, 5.8], [107.5, 1.28, 4.8]]) tube(arcP(r, -A + 0.02, A - 0.02, 18).map(([x, y]) => [x, h, y]), w, rubber, { n: 90, bend: 3 });
    ext(poly([...arcP(94, -A + 0.03, A - 0.03, 24), ...arcP(89.6, A - 0.03, -A + 0.03, 24)]), 1.38, 0.07, orange, { bevel: 0.02 });
    for (const a of [-0.8, -0.31, 0.31, 0.8]) { const g = lay(10 + Math.cos(a) * 99, Math.sin(a) * 99, a * 180 / Math.PI); L.box(17 * k, 0.1, 5 * k, orange, 0, 1.42, 0, { parent: g, dirt: 0 }); L.box(5 * k, 0.06, 6.6 * k, bright, 0, 1.52, 0, { parent: g, dirt: 0 }); } // straps over the bumper
    for (const a of [-0.55, 0, 0.55]) { const x = 10 + Math.cos(a) * 98, y = Math.sin(a) * 98; disc(x, y, 11.5, 1.38, 0.16, dark); disc(x, y, 7, 1.52, 0.07, eye(TEAM, 2.2, 0.55), { cast: false }); bell(x, y, 10, 1.52, 0.3, { w: 1.5, hl: 0.5 }); }
    // the generator: bellows round its foot, the ring of slots showing the core, a clear dome strapped over it
    const oct = r => ring(8, r, -24, 0);
    bellows(oct(36), 5, [[7.4, 1.24], [3.8, 1.33]], [12, 1.19], null, { r: 2.4 });
    ext(poly(oct(37)), 1.3, 0.34, top, { bevel: 0.05 }); disc(-24, 0, 27, 1.64, 0.06, dim(M.emit('#8a4df2', 0.8), '#3c1f78'), { cast: false });
    for (let i = 0; i < 12; i++) { const a = i * Math.PI / 6; strip(-24 + Math.cos(a) * 18, Math.sin(a) * 18, -24 + Math.cos(a) * 29, Math.sin(a) * 29, 4, 1.7, 0.05, roof); }
    ext(poly(oct(15)), 1.7, 0.12, roof, { bevel: 0.03 }); disc(-24, 0, 6, 1.82, 0.03, eye('#b48cff', 1.4, 0.4), { cast: false }); bell(-24, 0, 30, 1.68, 0.62, { tint: '#b9a6f0' });
    for (let i = 0; i < 4; i++) { const a = (i + 0.5) * Math.PI / 2; disc(-24 + Math.cos(a) * 33.5, Math.sin(a) * 33.5, 2.2, 1.64, 0.1, bright); }
    // the small turret ahead of the core on a bellows, its twin blasters booted and capped
    const TT = ring(24, 18, 36, 0); bellows(TT, 2, [[4.4, 1.27], [1, 1.37]], [8.6, 1.19], [0.4, 1.42], { r: 2.2 });
    disc(36, 0, 18, 1.44, 0.24, top, { seg: 40 }); ext(rr(22, -13, 30, 26, 6), 1.68, 0.08, roof, { bevel: 0.02 }); disc(30, 0, 6, 1.76, 0.05, bright); L.hoop(6.6 * k, 0.03, orange, 30 * k, 1.78, 0, O());
    for (const s of [-1, 1]) { boot(49, 64, 6.6, 5.2, 1.66, s * 8.5, { n: 4, amp: 1.4, w: 2.6 }); xturn([[62, 3.4], [82, 3.4]], 1.66, s * 8.5, steel); cap(78, 5.6, 1.66, s * 8.5, eye(TEAM, 1.6, 0.4)); }
    // rear deck: radiator fins between two bottles
    for (let y = -16; y <= 16; y += 8) rect(-92, y - 2, 24, 4, 1.2, 0.06, black, { dirt: 0, cast: false });
    for (const s of [-1, 1]) { air(-108, -66, s * 35, 1.5, 9.4, { straps: [-97, -78] }); hose([[-62, 1.5, s * 35], [-57, 1.56, s * 37], [-50, 1.42, s * 36], [-46, 1.32, s * 31]], 2.3, rubber, { rib: 2.2, amp: 0.25 }); }
    // lamps out on the ends of the bow
    clipLamp(66, 1.74, -64, 9.5, -5, 1.44); clipLamp(66, 1.7, 64, 9.5, 5, 1.44);
    tail(-104, [-52, 44]); stop(-105, -24, 0.74); stop(-105, 17, 0.74);
    seal(-24, 1.8, 40); seal(-100, 1.7, -35); seal(60, 1.7, 10); seal(-90, 1.0, 84);
  }

  // the flamethrower as a cutting torch: its two fat fuel tanks in rubber straps, a slim oxygen bottle between them, hoses to a long copper-tipped nozzle
  function torch() {
    tracks(53, 20);
    for (const s of [-1, 1]) { skirt(-94, 80, s, { yi: 44, yo: 61, hem: 10.5, strips: [[-82, 66]] }); for (const x of [-46, 8, 56]) buckle(x, s * 46.4, 1.02, 0, 5); }
    ext(poly([[96, 0], [66, -42], [-86, -44], [-98, -32], [-98, 32], [-86, 44], [66, 42]]), 0.34, 0.66, armor, { bevel: 0.08 });
    ext(poly([[90, 0], [64, -35], [26, -36], [26, 36], [64, 35]]), 1.0, 0.07, top, { bevel: 0.03 }); grime(-94, -40, 158, 80, 1.02, 0.8, 53);
    const N = smooth([[93, 0], [65, -38.5], [23, -39], [23, 39], [65, 38.5]], 3, 160); band(N, grow(N, -4.6), 1.06, 0.06, orange); for (const s of [-1, 1]) buckle(25, s * 31, 1.11, Math.PI / 2, 5);
    // the tanks: red-orange, striped as before, rubber collars, a brass valve ahead of each
    const tankM = surf('fuel', { hex: '#cf4f14', rough: 0.36, metal: 0.18, e: 0.45, blot: 0.12, stains: [['70,24,8', 26, 0.3, 6, 30]], chips: 22, chip: '#8a8f92', bump: 0.6 }), hz = E(hazard('#ffb020', '#1b1a17'), 0.2), h = 1.72;
    rect(-96, -38, 96, 76, 1.0, 0.1, dark, { dirt: 0 });
    for (const s of [-1, 1]) {
      const p = [], r = 17.4, x0 = -98, x1 = -9, y = s * 19.4; for (let i = 0; i <= 7; i++) { const t = i / 7 * Math.PI / 2; p.push([x0 + 13 - 13 * Math.cos(t), r * Math.sin(t)]); } for (let i = 0; i <= 7; i++) { const t = i / 7 * Math.PI / 2; p.push([x1 - 13 + 13 * Math.sin(t), r * Math.cos(t)]); }
      xturn(p, h, y, tankM, { seg: 40 }); for (const x of [-82, -30]) { xring(x - 1.2, 9.4, r + 0.5, h, y, rubber); xring(x, 7, r + 1.1, h, y, hz, { seg: 40 }); }
      xring(-58, 4, r + 0.9, h, y, orange); L.box(5 * k, 0.07, 6 * k, bright, -56 * k, h + (r + 0.9) * k, y * k, O({ dirt: 0 })); xring(-11, 7, 5, h, y, K.brass); xring(-5, 3, 7, h, y, K.brass);
      hose([[-3, h, y], [6, h - 0.06, s * 20], [18, 1.36, s * 21], [30, 1.36, s * 14], [38, 1.46, s * 7]], 3.1, rubber, { rib: 2.4, amp: 0.25 });
    }
    air(-92, -20, 0, h + 0.62, 7.4, { straps: [-76, -38], strap: rubber }); hose([[-14, h + 0.62, 0], [-4, h + 0.5, 0], [10, 1.62, 0], [28, 1.62, 0]], 2, rubber, { rib: 2.2, amp: 0.2 });
    // the nozzle: a mount in bellows, a long boot, a ring of small jets round a copper tip, white-hot in its mouth
    const nh = 1.52; ext(poly([[52, -19], [34, -22], [24, -16], [24, 16], [34, 22], [52, 19]]), 1.05, 0.56, gun, { bevel: 0.06 }); ext(rr(28, -12, 20, 24, 4), 1.6, 0.05, roof, { bevel: 0.02 });
    boot(50, 74, 12.5, 9, nh, 0, { n: 6, amp: 2 }); xturn([[72, 5.6], [98, 5.6]], nh, 0, steel); xring(79, 3, 7.4, nh, 0, orange); xring(86, 2, 6.8, nh, 0, K.brass);
    const cu = E(M.plain('#b8672e', 0.34, 0.7), 0.7); xturn([[92, 8.6], [95, 10.6], [101, 10.6], [109, 7.4], [109, 4.4]], nh, 0, cu); xturn([[107, 6.6], [110, 5.2], [111, 0]], nh, 0, M.emit('#ffe1a0', 3.2), { cast: false });
    for (let i = 0; i < 8; i++) { const a = (i + 0.5) * Math.PI / 4; L.sphere(1.1 * k, M.emit('#ff8a2a', 2.6), 102.5 * k, nh + Math.sin(a) * 9 * k, Math.cos(a) * 9 * k, O({ cast: false, dirt: 0 })); }
    L.mark('nozzle', 110 * k, nh, 0, K.G);
    ext(poly([[84, -13], [90, -6], [90, 6], [84, 13], [80, 11], [84, 4], [84, -4], [80, -11]]), 1.07, 0.1, eye(TEAM, 1.5, 0.4), { bevel: 0.01, cast: false });
    disc(12, -31, 5, 1.0, 0.2, M.emit('#ffb02e', 1.4), { cast: false }); bell(12, -31, 7, 1.02, 0.34, { w: 1.4, hl: 0.4 });
    clipLamp(60, 1.34, -31, 9.5, -4); clipLamp(60, 1.3, 31, 8.5, 5);
    tail(-103, [-42, 34]); stop(-103, -30, 0.72); stop(-103, 23, 0.72);
    seal(-6, 1.7, 19); seal(-6, 1.7, -19); seal(-90, 1.0, 64); seal(48, 1.2, -20);
  }

  // the fast one: open on its four great tyres, a gaiter on each axle, a short rubber guard over each wheel, its thrusters now water jets
  function skirmisher() {
    for (const x of [52, -50]) for (const s of [-1, 1]) {
      tyre(x, s * 53, 25, 25, { blocks: 16 }); const g = lay(x, 0, s * 90); boot(22, 42, 6.6, 5.4, 0.92, 0, { n: 5, amp: 1.8, w: 3, parent: g }); // (its axle)
      const F = smooth([[x - 11, s * 44], [x + 11, s * 44], [x + 11, s * 60], [x - 11, s * 60]], 5, 100); roll(grow(F, -0.8), 2.2, 1.96, rubber); ext(poly(grow(F, -2)), 1.9, 0.16, top, { bevel: 0.04 }); band(grow(F, -2.2), grow(F, -4.8), 2.06, 0.05, orange); 
      tube([[x, 1.0, s * 30], [x, 1.6, s * 36], [x, 1.98, s * 46]], 2, steel);
    }
    // the arrowhead body, taped along its edge
    ext(poly([[102, 0], [58, -26], [-58, -30], [-78, -24], [-78, 24], [-58, 30], [58, 26]]), 0.42, 0.56, armor, { bevel: 0.07 });
    ext(poly([[94, 0], [56, -18], [-20, -20], [-20, 20], [56, 18]]), 0.96, 0.08, top, { bevel: 0.025 }); grime(-76, -24, 132, 48, 0.98, 0.7, 29);
    const N = smooth([[98, 0], [57, -21.5], [-22, -24], [-22, 24], [57, 21.5]], 3, 160); band(N, grow(N, -4), 1.02, 0.06, orange); tape(-24, -29, -24, 29, 0.98, 4.6);
    ext(poly([[84, -9], [91, -3], [91, 3], [84, 9], [80, 7], [84, 2], [84, -2], [80, -7]]), 1.03, 0.1, eye(TEAM, 1.5, 0.4), { bevel: 0.01, cast: false });
    for (const s of [-1, 1]) strip(-60, s * 28.6, 54, s * 25.2, 4, 1.02, 0.05, glow); // (the long lights down its flanks, that make the arrow)
    // the swivel mount on its bellows, the twin autoguns booted and capped
    const TT = ring(24, 13, 16, 0); bellows(TT, 2, [[4, 1.09], [0.6, 1.19]], [8, 1.02], [0.2, 1.24], { r: 2.1 }); disc(16, 0, 13.5, 1.24, 0.2, top, { seg: 36 }); ext(rr(4, -11, 25, 22, 5), 1.44, 0.08, roof, { bevel: 0.02 }); disc(11, 0, 5, 1.52, 0.05, bright); L.hoop(5.6 * k, 0.026, orange, 11 * k, 1.54, 0, O());
    for (const s of [-1, 1]) { boot(27, 42, 5.8, 4.6, 1.44, s * 7.6, { n: 5, amp: 1.3, w: 2.4 }); xturn([[40, 3], [92, 3]], 1.44, s * 7.6, bright); xring(54, 9, 4.6, 1.44, s * 7.6, dark); xring(66, 2, 4.2, 1.44, s * 7.6, orange); cap(86, 5.6, 1.44, s * 7.6, eye(TEAM, 1.8, 0.5)); }
    // two slim bottles lying back over the tail, and the jets
    for (const s of [-1, 1]) { air(-73, -36, s * 9.4, 1.32, 7, { straps: [-62, -46] }); hose([[-32, 1.32, s * 9.4], [-24, 1.36, s * 14], [-12, 1.2, s * 14]], 1.9, rubber, { rib: 2, amp: 0.25 }); }
    rect(-84, -23, 16, 46, 0.9, 0.12, dark, { dirt: 0 });
    for (const s of [-1, 1]) { xturn([[-70, 7], [-78, 10], [-92, 10.6], [-92, 7]].reverse(), 0.86, s * 12, gun); xring(-84, 4, 11.4, 0.86, s * 12, orange); disc(-91, s * 12, 7, 0.8, 0.14, eye(TEAM, 2.0, 0.5), { cast: false }); xturn([[-93.4, 0], [-93, 7.2], [-91, 7.4]], 0.86, s * 12, eye(TEAM, 2.0, 0.5), { cast: false }); }
    L.mark('thrusters', -92 * k, 0.8, 0, K.G);
    clipLamp(61, 1.24, -20.5, 7.8, -5, 1.0); clipLamp(61, 1.22, 20.5, 7.8, 5, 1.0);
    tail(-80, [-35, 27]); stop(-82, -28, 0.7); stop(-82, 21, 0.7);
    seal(52, 0.9, 38); seal(-50, 0.9, -38); seal(-28, 1.4, 12); seal(24, 1.2, 14);
  }

  // the lightning thrower: its coil dry under a great glass bell, the charge drums in rubber boots
  function arccaster() {
    tracks(56, 22);
    for (const s of [-1, 1]) { skirt(-92, 78, s, { yi: 46, yo: 64, hem: 11, h: 1.04, strips: [[-80, 64]] }); for (const x of [-54, 0, 52]) buckle(x, s * 48.6, 1.04, 0, 5); }
    ext(poly([[88, -30], [71, -47], [-84, -47], [-97, -34], [-97, 34], [-84, 47], [71, 47], [88, 30]]), 0.34, 0.68, armor, { bevel: 0.08 });
    ext(rr(-91, -41, 170, 82, 9), 1.02, 0.05, top, { bevel: 0.02 }); grime(-90, -40, 160, 80, 1.08, 0.7, 61);
    const D = smooth([[-93, -33], [-84, -43], [70, -43], [84, -29], [84, 29], [70, 43], [-84, 43], [-93, 33]], 4, 220); band(D, grow(D, -4.4), 1.05, 0.06, orange); tape(-40, -43, -40, 43, 1.06, 4.6); for (const s of [-1, 1]) buckle(-40, s * 36, 1.09, Math.PI / 2, 5);
    ext(poly([[79, -13], [85, -6], [85, 6], [79, 13], [75, 11], [79, 4], [79, -4], [75, -11]]), 1.09, 0.1, eye(TEAM, 1.5, 0.4), { bevel: 0.01, cast: false });
    // the coil: plinth, insulators, the torus and its lit seam, the core; the bell over it on a fat bellows
    const cx = 10, ceramic = E(M.plain('#d9d4c8', 0.45, 0.05), 0.4), bolt = dim(M.emit('#6fd2ff', 1.9), '#2f7fae');
    const C = ring(48, 39, cx, 0); bellows(C, 2, [[4.6, 1.16], [1.4, 1.27]], [8.6, 1.08], null, { r: 2.6 });
    L.cyl(37 * k, 0.26, top, cx * k, 1.08, 0, O({ seg: 48 })); for (let i = 0; i < 4; i++) L.cyl((23 - i * 2) * k, 0.12, i % 2 ? dark : ceramic, cx * k, 1.34 + i * 0.12, 0, O({ seg: 36, dirt: 0 }));
    L.hoop(25 * k, 6.6 * k, E(M.plain('#aab2b8', 0.28, 0.8), 0.9), cx * k, 1.98, 0, O()); L.hoop(25 * k, 2.4 * k, bolt, cx * k, 2.2, 0, O({ cast: false })); L.sphere(10 * k, dim(M.emit('#a8e6ff', 2.2), '#4a96b8'), cx * k, 1.86, 0, O({ cast: false, dirt: 0 })); L.mark('core', cx * k, 2.1, 0, K.G);
    for (let i = 0; i < 6; i++) { const a0 = i * Math.PI / 3 + K.f * 0.9 + (i % 2) * 0.3, P = []; for (let j = 0; j <= 5; j++) { const a = a0 + (j % 2 ? 0.16 : -0.12) * (i % 2 ? 1 : -1) * (j > 0 && j < 5 ? 1 : 0), r = 9 + j * 5; P.push([cx + Math.cos(a) * r, 2.24 + 0.1 * Math.sin(j / 5 * Math.PI), Math.sin(a) * r]); } tube(P, 1, bolt, { bend: 1, n: 40, seg: 6 }).castShadow = false; } // its arcs, elsewhere each frame
    bell(cx, 0, 37, 1.34, 1.24, { w: 2.8, hl: 0.75 }); for (let i = 0; i < 12; i++) { const a = (i + 0.5) * Math.PI / 6; disc(cx + Math.cos(a) * 38, Math.sin(a) * 38, 1.5, 1.4, 0.1, bright); }
    // its three stubby rods outside the glass, each in a rubber insulator
    for (const a of [Math.PI * 0.2, Math.PI, -Math.PI * 0.2]) { const r = a === Math.PI ? 48.5 : 52, x = cx + Math.cos(a) * r, y = Math.sin(a) * r; turn([[7, 1.06], [7, 1.16], [4.6, 1.22], [6, 1.3], [4.2, 1.38], [5.2, 1.46], [3.4, 1.56], [3.2, 1.74], [0, 1.74]], x, y, rubber); disc(x, y, 3.2, 1.72, 0.08, bolt, { cast: false }); }
    // the charge drums on the rear deck, a rubber boot on each, hoses to the coil; one bottle between them
    for (const s of [-1, 1]) for (const x of [-81, -61]) { L.cyl(9.6 * k, 0.2, rubber, x * k, 1.06, s * 25 * k, O({ seg: 28, dirt: 0 })); L.cyl(8.4 * k, 0.34, gun, x * k, 1.24, s * 25 * k, O({ seg: 28, dirt: 0 })); L.hoop(8.6 * k, 0.03, orange, x * k, 1.34, s * 25 * k, O()); disc(x, s * 25, 4.6, 1.58, 0.04, eye('#9fe6ff', 2.0, 0.5), { cast: false }); }
    for (const s of [-1, 1]) hose([[-52, 1.34, s * 25], [-46, 1.4, s * 26], [-38, 1.36, s * 23], [-30, 1.3, s * 17]], 2.6, rubber, { rib: 2.2, amp: 0.25 });
    air(-106, -56, 0, 1.46, 9, { straps: [-92, -70] });
    clipLamp(70, 1.4, -31, 9.5, -4, 1.08); clipLamp(70, 1.36, 31, 9, 5, 1.08);
    tail(-101, [-42, 34]); stop(-101, -30, 0.74); stop(-101, 23, 0.74);
    seal(48, 1.2, 26); seal(-28, 1.2, -30); seal(-100, 1.5, 0); seal(-88, 1.0, 66);
  }

  // the long gun: a short heavy chassis, a rail that reaches far past its nose in a clear sleeve, its drums booted, one bottle lying across the tail
  function railgunner() {
    tracks(56, 24, -92, 52);
    for (const s of [-1, 1]) { skirt(-100, 56, s, { yi: 45, yo: 65, hem: 11.5, h: 1.06, strips: [[-88, 42]] }); for (const x of [-64, -16, 32]) buckle(x, s * 47.6, 1.06, 0, 5); }
    ext(poly([[72, 0], [53, -45], [-90, -47], [-105, -34], [-105, 34], [-90, 47], [53, 45]]), 0.34, 0.7, armor, { bevel: 0.08 });
    ext(poly([[66, 0], [51, -37], [8, -38], [8, 38], [51, 37]]), 1.04, 0.07, top, { bevel: 0.03 }); grime(-100, -42, 150, 84, 1.05, 0.8, 87);
    const N = smooth([[69, 0], [52, -40.5], [5, -41], [5, 41], [52, 40.5]], 3, 160); band(N, grow(N, -4.6), 1.1, 0.06, orange); for (const s of [-1, 1]) buckle(7, s * 33, 1.14, Math.PI / 2, 5);
    ext(poly([[60, -11], [65, -5], [65, 5], [60, 11], [56, 9], [60, 3], [60, -3], [56, -9]]), 1.11, 0.1, eye(TEAM, 1.5, 0.4), { bevel: 0.01, cast: false });
    // the spade folded at the tail
    ext(poly([[-102, -26], [-109, -32], [-113, -25], [-113, 25], [-109, 32], [-102, 26]]), 0.4, 0.26, dark, { bevel: 0.03 }); rect(-112, -20, 6, 40, 0.66, 0.03, haz, { dirt: 0.1 });
    // the turret set back on its bellows, a big charge drum either side of it
    const TT = [[-4, -24], [-18, -33], [-58, -33], [-68, -22], [-68, 22], [-58, 33], [-18, 33], [-4, 24]]; bellows(TT, 9, [[9.4, 1.15], [5.8, 1.25], [2.2, 1.35]], [13.6, 1.06], [1.6, 1.4]);
    ext(poly(TT), 1.46, 0.4, top, { bevel: 0.07 }); ext(rr(-60, -19, 40, 38, 7), 1.85, 0.05, roof, { bevel: 0.02 }); grime(-64, -30, 56, 60, 1.91, 0.5, 14); disc(-48, 8, 7, 1.9, 0.06, bright); L.hoop(8 * k, 0.03, orange, -48 * k, 1.92, 8 * k, O()); scanner(-46, -4, 1.88);
    for (const s of [-1, 1]) { const y = s * 31, h = 1.92; xturn([[-66, 6], [-64, 9.6], [-14, 9.6], [-12, 6]], h, y, gun, { seg: 32 }); for (const x of [-54, -41, -28]) xring(x, 3.4, 10.8, h, y, glow, { cast: false }); for (const x of [-65, -20]) xring(x, 7, 11.2, h, y, rubber); for (const x of [-61, -20]) xring(x, 2.6, 11.9, h, y, orange); }
    // the rail: two heavy bars, six coils, a clear sleeve with orange collars, a rubber cap at its very end
    const gh = 1.72; ext(rr(-18, -17, 26, 34, 4), 1.5, 0.44, gun, { bevel: 0.05 }); boot(6, 32, 15.5, 12.6, gh, 0, { n: 6 });
    for (const s of [-1, 1]) ext(rr(30, s * 4.6 - 2, 94, 4, 1), gh - 0.14, 0.28, steel, { bevel: 0.02, dirt: 0 }); xturn([[30, 2.6], [124, 2.6]], gh, 0, gun);
    for (const x of [41, 53.4, 65.8, 78.2, 90.6, 103]) coilRing(x, 8.8, 2, gh); sleeve(32, 112, 12.4, gh); for (const x of [58, 83]) xring(x, 2.8, 13.1, gh, 0, orange); cap(109, 14, gh, 0, eye(TEAM, 1.5, 0.55)); L.mark('muzzle', 133 * k, gh, 0, K.G);
    // the bottle across the tail, the sight on the turret's flank
    air(-34, 30, 0, 1.5, 10, { parent: lay(-88, 0, 90), straps: [-20, 14] }); hose([[-88, 1.5, 36], [-84, 1.56, 41], [-74, 1.42, 40]], 2.2, rubber, { rib: 2.2, amp: 0.25 });
    clipLamp(44, 1.42, -33, 10, -4, 1.12); clipLamp(44, 1.38, 33, 9, 5, 1.12);
    tail(-108, [-44, 36]); stop(-108, -34, 0.72); stop(-108, 27, 0.72);
    seal(-6, 1.3, 36); seal(20, 1.7, 14); seal(-88, 1.5, -38); seal(-90, 1.0, 68);
  }

  return { warbot, bulwark, torch, skirmisher, arccaster, railgunner };
}
