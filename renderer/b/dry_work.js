// The workers in the Dry Suit (drykit.js), each its plain self (rob_<kind>.js) dressed for the sea floor. CX: how far ahead of the middle
// of its frame each stands, as in its plain scene. Called by rob_dry.js.
export const CX = { worker: 1, agribot: 5, paver: -2, hauler: 0, truck: 0, tanker: 0 };

export function suits(K) {
  const { L, M, THREE, TEAM, k, O, rect, rr, poly, ext, disc, strip, hazard, tyre, grime, eye, E, surf, bright, armor, top, roof, work, bedM, rubber, orange, dark, black, steel, gun, seam, glow, haz,
    smooth, grow, bolts, along, xturn, xring, tube, hose, seal, scanner, tracks, wheel, tail, stop, skirt, band, roll, buckle, tape, air, lay, clipLamp, boot, sleeve, cap, bellows, bell, ring, turn } = K;

  const dim = (m, g) => { const n = m.clone(); n.userData.glow = g; return n; }; // (a light that spills less: the thing it's in still shows)
  const lit = (hex, i) => { const m = M.emit(hex, i).clone(); delete m.userData.glow; return E(m, 0.1); }; // (a light that's bright itself but throws none on what's round it)
  const amber = (x, y, h) => { disc(x, y, 4.5, h, 0.12, dark); disc(x, y, 3, h + 0.12, 0.04, lit('#ffb340', 1.4), { cast: false }); bell(x, y, 5.6, h + 0.02, 0.24, { w: 1.2, hl: 0.35 }); }; // the work beacon, under glass
  const hatch = (x, y, r, h) => { disc(x, y, r, h, 0.05, rubber); disc(x, y, r * 0.78, h + 0.05, 0.04, bright); L.hoop(r * k, 0.03, orange, x * k, h + 0.05, y * k, O()); };
  // a joint of an arm: a turntable in a rubber boot, an orange ring round it
  const joint = (x, y, r, h, m = dark) => { disc(x, y, r + 1.6, h - 0.06, 0.12, rubber); disc(x, y, r, h, 0.2, m); L.hoop((r + 0.4) * k, 0.03, orange, x * k, h + 0.17, y * k, O()); disc(x, y, r * 0.42, h + 0.2, 0.05, bright); };
  // a length of arm from joint to joint (px), a concertina boot at each end of it, its ram alongside (ram: which side)
  function limb(x1, y1, x2, y2, w, h, mat, o = {}) {
    const len = Math.hypot(x2 - x1, y2 - y1), g = lay(x1, y1, Math.atan2(y2 - y1, x2 - x1) * 180 / Math.PI), b = o.b ?? 0.26, a = len * b, c = len * (1 - b * 0.8);
    L.box((c - a + 4) * k, 0.2, w * k, mat, (a + c) / 2 * k, h - 0.1, 0, O({ parent: g, dirt: 0.2 })); L.box((c - a - 2) * k, 0.02, 1.4 * k, seam, (a + c) / 2 * k, h + 0.1, 0, O({ parent: g, dirt: 0, cast: false }));
    boot(len * 0.08, a, w * 0.5, w * 0.46, h, 0, { n: 4, amp: 1.5, w: 2.8, parent: g }); boot(c, len * 0.95, w * 0.46, w * 0.42, h, 0, { n: 3, amp: 1.4, w: 2.4, parent: g });
    if (o.ram) { const y = o.ram * (w / 2 + 2.6); xturn([[len * 0.12, 0.1], [len * 0.12, 2.4], [len * 0.5, 2.4], [len * 0.5, 1.3], [len * 0.86, 1.3], [len * 0.86, 0.1]], h, y, steel, { parent: g }); xring(len * 0.48, 2.4, 3, h, y, orange, { parent: g }); }
    return g;
  }

  // the builder: its open deck with the arm folded over it, rubber at every joint; the cream cab; hazard stripes on the blade and the tail
  function worker() {
    tracks(66, 26, -92, 92);
    for (const s of [-1, 1]) { skirt(-97, 88, s, { yi: 51, yo: 70, hem: 11, strips: [[-84, 74]] }); for (const x of [-56, 2, 58]) buckle(x, s * 53.6, 1.02, 0, 5); }
    ext(poly([[92, -26], [82, -50], [-84, -52], [-96, -42], [-96, 42], [-84, 52], [82, 50], [92, 26]]), 0.34, 0.66, armor, { bevel: 0.08 });
    // the deck, its rails taped down
    rect(-88, -42, 88, 84, 1.0, 0.04, dark, { dirt: 0 }); for (const x of [-81, -63, -45, -27]) rect(x, -41, 7, 82, 1.04, 0.05, bedM, { dirt: 0 }); grime(-88, -42, 86, 84, 1.1, 0.7, 5);
    for (const s of [-1, 1]) { ext(rr(-90, s < 0 ? -50 : 42, 92, 8, 2), 1.0, 0.22, top, { bevel: 0.03 }); for (const x of [-82, -46, -10]) tape(x, s * 41.8, x, s * 50.2, 1.22, 5.5); }
    ext(rr(-97, -42, 9, 84, 2), 1.0, 0.24, haz, { bevel: 0.03 });
    // the arm, folded: shoulder, elbow, wrist, two steel fingers
    limb(-12, -25, -72, -23, 13.5, 1.42, work, { ram: 1 }); limb(-72, -23, -34, 6, 10.5, 1.6, work, { b: 0.3 });
    joint(-12, -25, 10.5, 1.3); joint(-72, -23, 8.2, 1.48); joint(-34, 6, 6.2, 1.52);
    for (const s of [-1, 1]) { strip(-31, 6 + s * 3, -22, 6 + s * 9.4, 4.4, 1.6, 0.14, bright, { cast: true }); strip(-22, 6 + s * 9.4, -13, 6 + s * 5.6, 3.8, 1.6, 0.14, bright, { cast: true }); }
    // its air, one bottle down the side of the deck
    air(-87, -26, 32, 1.4, 9, { straps: [-74, -42] }); hose([[-21, 1.4, 32], [-14, 1.46, 32], [-6, 1.5, 27], [2, 1.4, 24]], 2.4, rubber, { rib: 2.2, amp: 0.25 });
    // the gaiter between deck and cab, and the cab
    for (let i = 0; i < 3; i++) ext(rr(-3.5 + i * 3.2, -43 + (i % 2) * 1.6, 3.2, 86 - (i % 2) * 3.2, 1.4), 1.0, 0.46 - (i % 2) * 0.08, rubber, { bevel: 0.05, dirt: 0 }); tape(6, -44, 6, 44, 1.44, 4);
    ext(poly([[90, -22], [78, -44], [11, -46], [6, -41], [6, 41], [11, 46], [78, 44], [90, 22]]), 0.9, 0.62, armor, { bevel: 0.08 });
    ext(poly([[68, -33], [62, -39], [13, -39], [13, 39], [62, 39], [68, 33]]), 1.52, 0.08, work, { bevel: 0.03 }); ext(poly([[86, -18], [76, -38], [70, -38], [70, 38], [76, 38], [86, 18]]), 1.52, 0.06, top, { bevel: 0.02 });
    grime(10, -42, 78, 84, 1.61, 0.7, 7);
    const N = smooth([[88, -21], [77, -42], [10, -43], [10, 43], [77, 42], [88, 21]], 4, 200); band(N, grow(N, -4.4), 1.54, 0.07, orange); tape(69, -39, 69, 39, 1.57, 4.2); for (const s of [-1, 1]) buckle(40, s * 41, 1.58, 0, 5);
    ext(poly([[82, -20], [88, -8], [88, 8], [82, 20], [77, 18], [82, 6], [82, -6], [77, -18]]), 1.58, 0.1, eye(TEAM, 1.6, 0.42), { bevel: 0.01, cast: false });
    hatch(46, 0, 9, 1.6); amber(24, 27, 1.6); scanner(24, -24, 1.58);
    clipLamp(74, 1.86, -27, 9.4, -4, 1.62); clipLamp(74, 1.82, 27, 8.6, 5, 1.62);
    ext(poly([[101, -34], [97, -45], [90, -45], [90, 45], [97, 45], [101, 34]]), 0.4, 0.56, haz, { bevel: 0.03 });
    tail(-100, [-52, 44]); stop(-99, -39, 1.26); stop(-99, 32, 1.26);
    seal(-72, 1.6, -23); seal(0, 1.4, 40); seal(-20, 1.4, 32); seal(-90, 1.0, 72);
  }

  // the farm robot: the seed hopper, a sage dome with its window onto the glowing seed, sealed at its foot; the planting arm down its right side
  function agribot() {
    tracks(74, 17, -84, 84);
    for (const s of [-1, 1]) { skirt(-93, 80, s, { yi: 60, yo: 76, hem: 9, h: 1.04, strips: [[-80, 67]] }); for (const x of [-52, 2, 52]) buckle(x, s * 62.4, 1.04, 0, 5); }
    ext(poly([[84, -30], [76, -60], [-78, -62], [-88, -52], [-88, 52], [-78, 62], [76, 60], [84, 30]]), 0.35, 0.78, armor, { bevel: 0.08 }); grime(-88, -62, 172, 124, 1.14, 0.8, 13);
    const sage = E(M.paint('#a9b596', { rivets: false }), 0.35), green = (() => { const m = M.emit('#5fd85a', 0.75).clone(); m.userData.glow = '#1f5a20'; return m; })();
    // the hopper: bellows round its foot, the shell with its ribs, the seed under glass at its crown
    const cx = -35, HR = 43, y0 = 1.2, DH = 0.5, C = ring(48, HR + 1, cx, 0); bellows(C, 2, [[7, 1.2], [3, 1.3]], [11.6, 1.12], null, { r: 2.7 });
    const up = r => y0 + DH * Math.sqrt(Math.max(0, 1 - (r / HR) ** 2)), dg = new THREE.SphereGeometry(HR * k, 56, 20, 0, Math.PI * 2, 0, Math.PI / 2); dg.scale(1, DH / (HR * k), 1); L.mesh(dg, sage, cx * k, y0, 0, O({ dirt: 0.15, dirtH: 0.4 })); L.hoop(HR * k, 0.075, orange, cx * k, y0 + 0.05, 0, O());
    for (let i = 0; i < 8; i++) { const a = (i + 0.5) * Math.PI / 4, P = []; for (let j = 0; j <= 6; j++) { const r = 18 + j * 3.9; P.push([cx + Math.cos(a) * r, up(r) + 0.02, Math.sin(a) * r]); } tube(P, 1.7, dark, { bend: 1, n: 24, seg: 8 }); }
    disc(cx, 0, 18.5, up(18) - 0.02, 0.1, dark); disc(cx, 0, 15, up(18) + 0.08, 0.02, dim(M.emit('#123f1c', 0.5), '#061a0a'), { cast: false });
    for (let i = 0; i < 9; i++) { const a = i * 2.4, r = 3.6 * Math.sqrt(i); L.sphere(2.7 * k, green, (cx + Math.cos(a) * r) * k, up(18) + 0.1, Math.sin(a) * r * k, O({ cast: false, dirt: 0 })); }
    bell(cx, 0, 17.4, up(18) + 0.06, 0.4, { w: 2, hl: 0.4, tint: '#a8ecc0' });
    // the cab, sage-roofed
    ext(poly([[90, -20], [80, -46], [26, -48], [21, -42], [21, 42], [26, 48], [80, 46], [90, 20]]), 0.9, 0.62, armor, { bevel: 0.08 });
    ext(poly([[68, -35], [62, -41], [28, -41], [28, 41], [62, 41], [68, 35]]), 1.5, 0.08, sage, { bevel: 0.03 }); ext(poly([[86, -17], [76, -39], [70, -39], [70, 39], [76, 39], [86, 17]]), 1.5, 0.06, top, { bevel: 0.02 }); grime(22, -46, 66, 92, 1.59, 0.6, 7);
    const N = smooth([[88, -19], [79, -43.5], [25, -45], [25, 45], [79, 43.5], [88, 19]], 4, 200); band(N, grow(N, -4.2), 1.52, 0.07, orange); tape(69, -40, 69, 40, 1.55, 4); buckle(46, -43, 1.56, 0, 5);
    ext(poly([[82, -19], [88, -7], [88, 7], [82, 19], [77, 17], [82, 5], [82, -5], [77, -17]]), 1.56, 0.1, eye(TEAM, 1.6, 0.42), { bevel: 0.01, cast: false });
    hatch(48, -8, 8.4, 1.58); amber(36, -31, 1.58); scanner(38, 13, 1.56);
    // the planting arm, folded forward down the right side: a claw at its end, just past the nose
    limb(30, 40, 62, 53, 9.5, 1.86, bright, { b: 0.3 }); limb(62, 53, 90, 43, 8, 2.0, bright, { b: 0.34 }); joint(30, 40, 8.4, 1.74); joint(62, 53, 6.6, 1.88); joint(89, 43, 5.4, 1.92);
    for (const s of [-1, 1]) { strip(91, 43 + s * 3, 98, 42.6 + s * 8, 3.4, 1.98, 0.12, bright, { cast: true }); strip(98, 42.6 + s * 8, 105, 42.2 + s * 4.6, 3, 1.98, 0.12, bright, { cast: true }); }
    // the green farm lights at the hull's corners, each under its own glass; a bottle across the tail
    for (const [x, y] of [[-78, -50], [-78, 50], [12, -52], [12, 52]]) { disc(x, y, 5.4, 1.12, 0.06, dark); disc(x, y, 3.8, 1.18, 0.05, green, { cast: false }); bell(x, y, 6.2, 1.12, 0.26, { w: 1.3, hl: 0.35 }); }
    air(-34, 28, 0, 1.1, 8.6, { parent: lay(-95, 0, 90), straps: [-20, 12] }); hose([[-95, 1.1, 34], [-92, 1.2, 39], [-84, 1.24, 38], [-76, 1.22, 32]], 2.2, rubber, { rib: 2.2, amp: 0.25 });
    clipLamp(74, 1.82, -28, 9, -4, 1.58); clipLamp(76, 1.8, 24, 8.4, 5, 1.58);
    tail(-92, [-61, 53]); stop(-93, -49, 0.98); stop(-93, 42, 0.98);
    seal(-35, 1.3, 46); seal(62, 1.9, 53); seal(-95, 1.1, 36); seal(-90, 1.0, 78);
  }

  // the road layer: the black tar tank along its back, hot nozzles behind it; the yellow cab; the great steel roller ahead in its striped yoke
  function paver() {
    const yel = surf('yellow', { hex: '#f2a70f', rough: 0.55, metal: 0.05, e: 0.2, blot: 0.12, stains: [['110,60,20', 18, 0.25, 6, 28]], chips: 30, chip: '#5f666a', bump: 0.7 }), hz = E(hazard('#ffcf4a'), 0.2), lag = surf('lag', { hex: '#23272c', rough: 0.42, metal: 0.2, e: 0.8, blot: 0.14, bump: 1.6, stains: [['90,80,60', 20, 0.18, 8, 34]] }), hot = M.emit('#ff7a1a', 1.5);
    for (const y of [-60, 60]) tyre(-70, y, 16, 16, { blocks: 14, y0: -0.4 });
    for (const s of [-1, 1]) { skirt(-101, 36, s, { yi: 48, yo: 64, hem: 8.5, h: 1.1, strips: [[-88, 23]] }); for (const x of [-66, -18]) buckle(x, s * 50.4, 1.1, 0, 5); }
    ext(poly([[52, -44], [46, -50], [-94, -50], [-100, -44], [-100, 44], [-94, 50], [46, 50], [52, 44]]), 0.4, 0.7, armor, { bevel: 0.06 }); grime(-98, -48, 90, 96, 1.11, 0.8, 23);
    // the tar tank in its lagging: yellow straps, a rubber gland at each end, the filler hatch; the tar's own glow at a small round port
    const TR = 29, h = 1.62, hh = 0.62, prof = []; for (let i = 0; i <= 8; i++) { const t = i / 8 * Math.PI / 2; prof.push([-93 + 20 - 20 * Math.cos(t), TR * Math.sin(t)]); } for (let i = 0; i <= 8; i++) { const t = i / 8 * Math.PI / 2; prof.push([-21 - 20 + 20 * Math.sin(t), TR * Math.cos(t)]); }
    const squash = m => { m.scale.y = hh; m.position.y = h; return m; }; squash(xturn(prof, h, 0, lag, { seg: 48 }));
    for (const x of [-77, -45]) { squash(xring(x, 7, TR + 1.4, h, 0, rubber, { seg: 48 })); squash(xring(x + 1.4, 4.2, TR + 2.2, h, 0, yel, { seg: 48 })); L.box(5 * k, 0.07, 8 * k, bright, (x + 3.5) * k, h + (TR + 2) * k * hh, 0, O({ dirt: 0 })); }
    const th = h + TR * k * hh - 0.04; hatch(-57, 0, 9.4, th); disc(-31, 0, 4.4, th - 0.12, 0.1, dark); disc(-31, 0, 3, th - 0.02, 0.03, hot, { cast: false });
    // its air, a slim bottle down either flank of the tank
    for (const s of [-1, 1]) { air(-95, -34, s * 39.5, 1.42, 7, { straps: [-82, -49] }); hose([[-30, 1.42, s * 39.5], [-24, 1.46, s * 39], [-18, 1.5, s * 34], [-12, 1.5, s * 30]], 2, rubber, { rib: 2.2, amp: 0.25 }); }
    // the spray bar: hot nozzles in rubber collars, hazard bumper
    rect(-106, -46, 8, 92, 0.5, 0.44, dark, { dirt: 0 }); for (const y of [-34, -17, 0, 17, 34]) { disc(-103, y, 4.4, 0.9, 0.1, rubber); disc(-103, y, 2.7, 1.0, 0.04, hot, { cast: false }); } ext(rr(-112, -48, 6, 96, 2), 0.5, 0.46, hz, { bevel: 0.03 });
    // the cab
    ext(poly([[48, -18], [40, -42], [-8, -44], [-14, -38], [-14, 38], [-8, 44], [40, 42], [48, 18]]), 1.0, 0.85, armor, { bevel: 0.08 });
    ext(poly([[30, -35], [24, -38], [-7, -38], [-7, 38], [24, 38], [30, 35]]), 1.83, 0.08, yel, { bevel: 0.03 }); ext(poly([[44, -15], [36, -36], [32, -36], [32, 36], [36, 36], [44, 15]]), 1.83, 0.06, top, { bevel: 0.02 }); grime(-14, -44, 62, 88, 1.92, 0.7, 17);
    const N = smooth([[46, -17], [39, -40], [-10, -41.5], [-10, 41.5], [39, 40], [46, 17]], 4, 200); band(N, grow(N, -4.2), 1.85, 0.07, orange); tape(31, -37, 31, 37, 1.88, 3.8);
    ext(poly([[40, -17], [46, -6], [46, 6], [40, 17], [35.5, 15], [40, 4], [40, -4], [35.5, -15]]), 1.89, 0.1, eye(TEAM, 1.6, 0.42), { bevel: 0.01, cast: false });
    hatch(10, 0, 8, 1.91); amber(2, 25, 1.91); scanner(4, -23, 1.89);
    // the yoke, its push arms in concertina boots; the drum, its ribs rolling; a scraper bar
    rect(46, -74, 9, 148, 1.0, 0.5, armor, { dirt: 0 }); for (const s of [-1, 1]) { const g = lay(30, s * 47, s * 52); xturn([[0, 4], [30, 4]], 1.32, 0, steel, { parent: g }); boot(4, 25, 7, 6, 1.32, 0, { n: 5, amp: 1.7, w: 3, parent: g }); }
    for (const s of [-1, 1]) { ext(rr(44, s < 0 ? -85 : 73, 60, 12, 3), 0.5, 1.12, hz, { bevel: 0.04 }); disc(77, s * 79, 7.4, 1.6, 0.08, rubber); disc(77, s * 79, 4.6, 1.68, 0.06, bright); L.hoop(6.6 * k, 0.04, orange, 77 * k, 1.68, s * 79 * k, O()); }
    const DR = 22 * k, dl = 145 * k, NR = 20, rp = Math.PI * 2 / NR, drum = L.group(78 * k, DR + 0.02, 0, 0, K.G); drum.rotation.z = -K.f * rp / 4;
    const dgeo = new THREE.CylinderGeometry(DR - 0.03, DR - 0.03, dl, 48, 1); dgeo.rotateX(Math.PI / 2); L.mesh(dgeo, E(M.plain('#9aa5ab', 0.36, 0.6), 0.75), 0, 0, 0, { parent: drum, dirt: 0 });
    for (let i = 0; i < NR; i++) { const b = new THREE.BoxGeometry(0.07, 0.06, dl * 0.97); b.translate(0, DR - 0.02, 0); L.mesh(b, E(M.plain('#4f5a60', 0.45, 0.5), 0.5), 0, 0, 0, { parent: drum, dirt: 0 }).rotation.z = i * rp; }
    rect(100, -74, 6, 148, 0.25, 1.0, dark, { dirt: 0 });
    // the lamps stand on the beam and shine across the drum
    clipLamp(54, 1.86, -44, 9, -4, 1.5); clipLamp(54, 1.86, 44, 9, 4, 1.5);
    tail(-112, [-59, 51], 0.6); stop(-111, -45, 0.98); stop(-111, 38, 0.98);
    seal(40, 1.4, 60); seal(-28, 1.5, 39); seal(-96, 1.6, 0); seal(-90, 1.0, 74);
  }

  function hauler() {
    for (const x of [-79, -27, 71]) for (const z of [-59, 59]) tyre(x, z, 22, 30, { y0: -0.78 });
    for (const s of [-1, 1]) { skirt(-108, -2, s, { h: 1.12, strips: [[-94, -16]] }); skirt(44, 102, s, { h: 1.12, strips: [[54, 90]] }); for (const x of [-76, -34, 73]) buckle(x, s * 49.6, 1.12, 0, 5); }
    ext(poly([[108, -30], [100, -48], [-102, -50], [-110, -42], [-110, 42], [-102, 50], [100, 48], [108, 30]]), 0.5, 0.52, armor, { bevel: 0.08 });
    bed();
    for (const s of [-1, 1]) { ext(rr(-104, s < 0 ? -50 : 43, 144, 7, 2), 1.04, 0.24, top, { bevel: 0.03 }); for (const x of [-98, -50, -2]) { tape(x, s * 42.6, x, s * 50.6, 1.28, 6); } }
    ext(rr(-108, -50, 7, 100, 2), 1.04, 0.24, top, { bevel: 0.03 });
    // bottles slung where the skirts leave a gap, one each side
    for (const s of [-1, 1]) { air(-2, 34, s * 60, 1.02, 10, { straps: [10, 24] }); hose([[38, 1.02, s * 60], [42, 1.2, s * 56], [44, 1.5, s * 46], [50, 1.6, s * 40]], 2.4, rubber, { rib: 2.2, amp: 0.25 }); }
    // the gaiter between bed and cab
    { const n = 4; for (let i = 0; i < n; i++) { ext(rr(37.5 + i * 3.4, -45 + (i % 2) * 1.6, 3.4, 90 - (i % 2) * 3.2, 1.4), 1.04, 0.72 + (i % 2) * -0.08, rubber, { bevel: 0.05, dirt: 0 }); } } tape(38, -46, 38, 46, 1.76, 4); tape(51.5, -45, 51.5, 45, 1.92, 4.6);
    ext(poly([[106, -26], [96, -46], [52, -46], [50, -42], [50, 42], [52, 46], [96, 46], [106, 26]]), 1.0, 0.95, armor, { bevel: 0.1 });
    ext(poly([[89, -34], [83, -40], [56, -40], [56, 40], [83, 40], [89, 34]]), 1.95, 0.08, work, { bevel: 0.03 }); ext(poly([[103, -24], [95, -40], [91, -40], [91, 40], [95, 40], [103, 24]]), 1.95, 0.06, top, { bevel: 0.02 });
    grime(52, -44, 52, 88, 2.04, 0.9, 7);
    const N = smooth([[104, -25], [95, -43], [54, -43], [54, 43], [95, 43], [104, 25]], 3, 180); band(N, grow(N, -4.4), 1.96, 0.06, orange); tape(90, -41, 90, 41, 2.0, 4.6); for (const s of [-1, 1]) buckle(72, s * 41, 2.0, 0, 5);
    ext(poly([[98, -20], [103, -8], [103, 8], [98, 20], [93, 18], [97, 6], [97, -6], [93, -18]]), 2.0, 0.1, eye(TEAM, 1.6, 0.42), { bevel: 0.01, cast: false });
    disc(72, 0, 9, 2.03, 0.05, rubber); disc(72, 0, 7, 2.08, 0.04, E(M.plain('#5c5a53', 0.7, 0.2), 0.3)); L.hoop(9 * k, 0.03, orange, 72 * k, 2.08, 0, O());
    disc(64, 28, 4.5, 2.03, 0.12, dark); disc(64, 28, 3, 2.15, 0.04, M.emit('#ffb340', 0.7), { cast: false });
    clipLamp(92, 2.24, -28, 9, -3, 2.02); clipLamp(92, 2.2, 28, 8, 4, 2.02);
    ext(poly([[115, -34], [112, -42], [104, -42], [104, 42], [112, 42], [115, 34]]), 0.55, 0.6, haz, { bevel: 0.03 }); ext(poly([[-115, -34], [-112, -42], [-106, -42], [-106, 42], [-112, 42], [-115, 34]]), 0.55, 0.6, haz, { bevel: 0.03 });
    tail(-113, [-49, 42], 0.6); stop(-114, -40, 1.16); stop(-114, 32, 1.16);
    seal(44, 1.8, 40); seal(20, 1.4, 62); seal(-60, 1.1, 66);
  }
  // its open flatbed (kept clear for the crates the game draws)
  function bed() {
    rect(-102, -43, 141, 86, 1.02, 0.12, bedM, { dirt: 0 }); grime(-102, -43, 141, 86, 1.14, 0.9, 3);
    for (let y = -36; y <= 36; y += 12) rect(-99, y - 1, 136, 2, 1.14, 0.03, E(M.plain('#2c3135', 0.6, 0.5), 0.3), { dirt: 0, cast: false });
    for (const x of [-84, -48, -12, 24]) for (const y of [-38, 38]) { const r = new THREE.TorusGeometry(2.6 * k, 0.028, 8, 16); r.rotateX(Math.PI / 2); L.mesh(r, steel, x * k, 1.18, y * k, O({ dirt: 0 })); }
  }

  // ---- the two trucks: long and slim, one chassis and one cab
  function chassis() {
    for (const s of [-1, 1]) {
      skirt(-107, -7, s, { yi: 34, yo: 49.5, hem: 6.4, h: 1.16, pleat: 8.5, strips: [[-95, -19]] }); skirt(52, 104, s, { yi: 34, yo: 49.5, hem: 6.4, h: 1.16, pleat: 8.5, strips: [[63, 92]] });
      for (const x of [-74, -38, 78]) buckle(x, s * 36.4, 1.16, 0, 4.4);
      // a bottle slung in the gap between the skirts, then the breather: a stubby snorkel in a rubber boot
      air(-6, 31, s * 45, 1.06, 9, { straps: [6, 21] }); rect(-4, s * 39 - 5, 36, 10, 0.5, 0.2, dark, { dirt: 0 });
      turn([[7.4, 0.9], [7.4, 1.1], [5.6, 1.18], [7, 1.3], [5.4, 1.42], [6.6, 1.54], [5, 1.66], [6, 1.78], [4.4, 1.9], [4.4, 2.5]], 43, s * 44.6, rubber); turn([[4.6, 2.3], [5.6, 2.34], [5.6, 2.6], [4.2, 2.66], [3.4, 2.6]], 43, s * 44.6, bright); disc(43, s * 44.6, 3.4, 2.56, 0.02, black, { cast: false }); L.hoop(5.6 * k, 0.03, orange, 43 * k, 2.42, s * 44.6 * k, O());
    }
    rect(-104, -26, 204, 52, 0.3, 0.5, dark, { dirt: 0 }); rect(28, -46, 22, 92, 0.6, 0.36, armor, { dirt: 0 });
    // the tail: bumper, hazard band, lights
    ext(poly([[-102, -47], [-107, -47], [-111, -43], [-111, 43], [-107, 47], [-102, 47]]), 0.5, 0.7, armor, { bevel: 0.05 }); ext(rr(-111, -26, 6.5, 52, 1), 1.18, 0.06, haz, { bevel: 0.01 });
    tail(-113, [-46, 38], 0.8); stop(-110, -37, 1.2); stop(-110, 30, 1.2);
  }
  function cab() {
    // the gaiter behind it, then the wedge: gunmetal, sealed round its roof
    for (let i = 0; i < 3; i++) ext(rr(39.5 + i * 2.6, -34 + (i % 2) * 1.4, 2.6, 68 - (i % 2) * 2.8, 1.2), 0.9, 0.98 - (i % 2) * 0.08, rubber, { bevel: 0.04, dirt: 0 }); tape(48.4, -34, 48.4, 34, 1.86, 3.6);
    ext(poly([[109, -20], [101, -36], [50, -36], [47, -33], [47, 33], [50, 36], [101, 36], [109, 20]]), 0.45, 1.27, armor, { bevel: 0.08 }); ext(poly([[104, -17], [98, -31], [51, -31], [51, 31], [98, 31], [104, 17]]), 1.7, 0.26, top, { bevel: 0.05 }); ext(rr(58, -23, 32, 46, 4), 1.94, 0.07, roof, { bevel: 0.02 }); grime(50, -34, 56, 68, 2.02, 0.6, 17);
    const N = smooth([[106, -18.5], [99, -33.5], [50, -33.5], [50, 33.5], [99, 33.5], [106, 18.5]], 4, 200); band(N, grow(N, -4), 1.93, 0.07, orange); tape(93, -30, 93, 30, 1.95, 3.6); for (const s of [-1, 1]) buckle(72, s * 31.4, 1.98, 0, 4.4);
    ext(poly([[97, -15], [103, -5], [103, 5], [97, 15], [92.5, 13], [98, 4], [98, -4], [92.5, -13]]), 1.96, 0.1, eye(TEAM, 1.6, 0.42), { bevel: 0.01, cast: false });
    hatch(74, 8, 7.4, 2.01); amber(62, 17, 2.01); scanner(70, -8, 1.99);
    clipLamp(94, 2.24, -23, 7.8, -4, 2.0); clipLamp(94, 2.24, 23, 7.8, 4, 2.0);
    ext(poly([[113, -19], [106, -34], [102, -34], [109, -18], [109, 18], [102, 34], [106, 34], [113, 19]]), 0.5, 0.56, haz, { bevel: 0.03 });
    seal(44, 1.9, 34); seal(12, 1.2, 50); seal(-60, 1.0, 56);
  }
  // the Freight Truck: the long bed (kept clear: x -100..38, y -31..31, where the game draws its load) behind a headboard with a cap in the team's paint
  function truck() {
    chassis();
    ext(poly([[40, -36], [-101, -36], [-107, -30], [-107, 30], [-101, 36], [40, 36]]), 0.4, 0.76, armor, { bevel: 0.06 }); rect(-102.4, -34, 138, 68, 1.16, 0.14, bedM, { dirt: 0 }); grime(-102, -34, 138, 68, 1.3, 1.0, 3);
    for (let y = -28; y <= 28; y += 8) rect(-101, y - 0.8, 136, 1.6, 1.3, 0.02, seam, { dirt: 0, cast: false }); for (const x of [-74, -46, -18, 10]) strip(x, -32, x, 32, 1.2, 1.3, 0.024, seam);
    for (const s of [-1, 1]) { ext(rr(-103, s < 0 ? -36.5 : 32, 139, 4.5, 1.5), 1.16, 0.3, top, { bevel: 0.03 }); for (const x of [-92, -56, -20, 16]) tape(x, s * 31.4, x, s * 37, 1.45, 5); for (const x of [-83, -55, -27, 1]) { const r = new THREE.TorusGeometry(2.4 * k, 0.026, 8, 16); r.rotateX(Math.PI / 2); L.mesh(r, steel, x * k, 1.33, s * 28.5 * k, O({ dirt: 0 })); } }
    ext(rr(33.5, -36, 6, 72, 1.5), 1.16, 0.92, top, { bevel: 0.03 }); ext(rr(34, -34.5, 5, 69, 1), 2.06, 0.03, M.paint(TEAM, { rivets: false }), { bevel: 0.005 }); for (let y = -28; y <= 28; y += 8) strip(34, y, 39, y, 2, 2.1, 0.01, black);
    cab();
  }
  // the Tanker: the same with a bright steel tank, banded in orange, and along its back a long glass gauge (gauge0 to gauge1, its tail to its head) the
  // game fills with what it carries
  function tanker() {
    chassis();
    ext(poly([[40, -31], [-101, -31], [-107, -25], [-107, 25], [-101, 31], [40, 31]]), 0.4, 0.7, armor, { bevel: 0.06 });
    const steelM = surf('tanker', { hex: '#a4afb3', rough: 0.3, metal: 0.5, e: 0.8, blot: 0.1, stains: [['110,70,40', 16, 0.22, 6, 26], ['50,80,80', 20, 0.16, 10, 44]], chips: 14, bump: 0.5, scr: 60 }), X0 = -102, X1 = 37, W = 33, h = 1.6, sq = 0.64, q = m => { m.scale.y = sq; m.position.y = h; return m; };
    const p = []; for (let i = 0; i <= 8; i++) { const t = i / 8 * Math.PI / 2; p.push([X0 + 9 - 9 * Math.cos(t), W * Math.sin(t)]); } for (let i = 0; i <= 8; i++) { const t = i / 8 * Math.PI / 2; p.push([X1 - 9 + 9 * Math.sin(t), W * Math.cos(t)]); } q(xturn(p, h, 0, steelM, { seg: 64 }));
    for (const x of [-90, -56, -20, 18]) { q(xring(x - 1.4, 8.4, W + 0.7, h, 0, rubber, { seg: 64 })); q(xring(x, 5.4, W + 1.5, h, 0, orange, { seg: 64 })); for (const s of [-1, 1]) buckle(x + 2.7, s * 21, h + Math.sqrt(1 - (21 / (W + 1.5)) ** 2) * (W + 1.5) * k * sq, 0, 5); }
    for (const s of [-1, 1]) for (const [a, b] of [[-80, -59], [-46, -23], [-10, 15]]) { const y = 26.5; strip(a, s * y, b, s * y, 2.6, h + Math.sqrt(1 - (y / W) ** 2) * W * k * sq + 0.02, 0.05, lit(TEAM, 1.2)); } // (the team's lights along its flanks)
    // the gauge: a dark trough down its back, ticks beside it, a glass tube in rubber glands
    const t = h + W * k * sq, g0 = -84, g1 = 20; rect(g0 - 6, -11, g1 - g0 + 12, 22, t - 0.08, 0.12, dark, { dirt: 0 }); for (const s of [-1, 1]) { rect(g0 - 6, s * 11 - 1, g1 - g0 + 12, 2, t - 0.06, 0.18, bright, { dirt: 0 }); for (let i = 0; i <= 8; i++) rect(g0 + (g1 - g0) * i / 8 - 0.6, s * 9.4 - (i % 4 ? 0.9 : 1.7), 1.2, i % 4 ? 1.8 : 3.4, t + 0.05, 0.01, E(M.plain('#cfd8d6', 0.6), 0.1), { dirt: 0, cast: false }); }
    xturn([[g0, 5.6], [g1, 5.6]], t + 0.16, 0, E(M.plain('#12191c', 0.35, 0.1), 0.5)); sleeve(g0, g1, 7, t + 0.16, 0, { a: 0.1, hl: 0.8 }); for (const x of [g0 - 3.5, g1 - 1.5]) { xring(x, 5, 8.6, t + 0.16, 0, rubber); xring(x + 1.2, 2.6, 9.2, t + 0.16, 0, orange); }
    L.mark('gauge0', g0 * k, t, 0, K.G); L.mark('gauge1', g1 * k, t, 0, K.G);
    hatch(-94.5, 0, 5.4, t - 0.18); hatch(29, 0, 5.4, t - 0.14);
    cab();
  }

  return { worker, agribot, paver, hauler, truck, tanker, bed };
}
