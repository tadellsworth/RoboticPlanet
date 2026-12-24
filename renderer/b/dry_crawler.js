// The Crawler in the Dry Suit (drykit.js): its plain self (crawler.js) at half its size, so that it fills the robots' frame (12.8 px to one of
// its own units: every place the game uses is where the plain one has it), dressed for the sea floor. Rubber aprons over the treads, a row of
// air bottles across its stern, two sealed cargo pods, riveted bands round its bridge, a bank of work lamps, a sonar on its mast. Called by rob_dry.js.
//   crawler   ?f=0..7 a driving frame; ?d=0..9 settling into a base: legs out, up on them, side panels down, charging arms out, mast up (9: the base)
//   dish      the sonar's head alone, stowed, for the game to turn about the mast (px -38, 0)
export const CX = { crawler: 0, dish: 0 };

export function suits(K) {
  const { L, M, THREE, TEAM, k, O, rect, rr, poly, ext, disc, strip, hazard, grime, eye, E, surf, bright, armor, top, roof, bedM, rubber, orange, dark, black, steel, gun, seam, glow, haz,
    smooth, grow, shell, saddle, bolts, along, xturn, xring, turn, tube, hose, seal, scanner, stop, skirt, band, buckle, tape, air, lay, clipLamp, lamp, boot, bell, track } = K;
  const Q = new URLSearchParams(location.search), D = +(Q.get('d') || 0), U = 12.8;

  const lit = (hex, i) => { const m = M.emit(hex, i).clone(); delete m.userData.glow; return E(m, 0.1); };
  const dim = (m, g) => { const n = m.clone(); n.userData.glow = g; return n; };
  const plate = surf('plate', { hex: '#59656e', rough: 0.5, metal: 0.35, e: 0.3, blot: 0.12, stains: [['122,70,34', 18, 0.22, 6, 26], ['20,26,30', 30, 0.25, 10, 50]], chips: 22, bump: 1.4 });
  const ringM = surf('ringM', { hex: '#8b969c', rough: 0.36, metal: 0.55, e: 0.7, stains: [['122,70,34', 20, 0.25, 4, 18]], bump: 0.6 });
  const hoop = (x, w, hw, y0, h, inset, o = {}) => { saddle(x - w / 2 - 1.2, w + 2.4, 0, hw, y0, h, inset, 0.08, orange, 0.6); saddle(x - w / 2, w, 0, hw, y0, h, inset, 0.08, ringM, 1.4, { bolts: 2, br: 0.8, bm: bright }); };
  const teamP = E(M.paint(TEAM, { rivets: false }), 0.1), work5 = (() => { const m = M.emit('#eafff6', 1.1).clone(); m.userData.glow = '#141a18'; return m; })(), padG = dim(M.emit(TEAM, 1.6), '#' + new THREE.Color(TEAM).multiplyScalar(0.5).getHexString()), pad2 = lit(TEAM, 1.1);
  const PB = (parent, w, h, d, mat, x, y, z, o = {}) => L.box(w * k, h, d * k, mat, x * k, y, z * k, O(Object.assign({ parent, dirt: 0 }, o))); // (a box in a turned frame, px)

  // the sonar's head: a drum in a rubber collar, its long pale bar, lit along its face; r: how big
  function sonar(x, y0, q, up) {
    const g = L.group(x * k, y0, 0, 0, K.G); g.scale.set(q, q, q);
    const T = (prof, mat) => { const e = new THREE.LatheGeometry(prof.map(([r, h]) => new THREE.Vector2(Math.max(0.0001, r * k), h)), 40); return L.mesh(e, mat, 0, 0, 0, { parent: g, dirt: 0 }); };
    T([[9.4, 0], [10, 0.05], [9.4, 0.12], [7.6, 0.14], [7.4, 0.3], [0, 0.32]], gun); L.hoop(9 * k, 0.03, orange, 0, 0.08, 0, { parent: g });
    const s = rr(-5, -20, 11, 40, 4), bar = ext(s, 0.32, 0.2, E(M.plain('#aeb7bb', 0.5, 0.2), 0.3), { parent: g, bevel: 0.05, dirt: 0 }); void bar;
    PB(g, 1.6, 0.12, 34, pad2, 6.6, 0.36, 0, { cast: false }); PB(g, 2, 0.03, 30, lit(TEAM, 0.8), 3.4, 0.525, 0, { cast: false }); for (const y of [-17, -9, 9, 17]) PB(g, 10, 0.05, 1.6, dark, 0.5, 0.5, y);
    PB(g, 10, 0.16, 8, orange, -9, 0.3, 0); disc(0, 0, 3.6, 0.52, 0.06, eye(TEAM, 1.4, 0.4), { parent: g, cast: false });
    if (up) L.sphere(2.6 * k, M.emit(TEAM, 1.6), -9 * k, 0.5, 0, { parent: g, dirt: 0 });
  }
  function dish() { sonar(-38, 2.3, 1, false); }

  function crawler() {
    const legT = Math.min(1, D / 3), legDown = D >= 3, wing = D <= 4 ? 1 : D === 5 ? 0.5 : 0, armOut = D >= 7, mast = D >= 8, base = D >= 9;
    // ---- the treads, and the rubber aprons hung over them in four lengths a side, a riveted strap between each
    for (const s of [-1, 1]) {
      track(-115, 115, s * 60, 33, 0.38, { pitch: 0.36, link: E(M.plain('#2c3034', 0.55, 0.5), 0.4), cleat: E(M.plain('#5d656b', 0.5, 0.5), 0.5) });
      for (const [a, b] of [[-112, -63], [-57, -4], [2, 55], [61, 110]]) skirt(a, b, s, { yi: 46, yo: 70, hem: 6.6, h: 1.16, pleat: 6.2, yc: 61, strips: [[a + 9, b - 9]] });
      for (const x of [-60, -1, 58]) { rect(x - 3, s * 58 - 13, 6, 26, 0.5, 0.62, ringM, { dirt: 0 }); bolts([[x, 1.12, s * 49], [x, 1.12, s * 57], [x, 1.12, s * 65]], 1, bright); }
    }
    // ---- the hull: armour, a sealing band round its deck
    ext(poly([[110, -30], [104, -44], [-100, -45], [-108, -38], [-108, 38], [-100, 45], [104, 44], [110, 30]]), 0.3, 0.9, armor, { bevel: 0.08 }); grime(-106, -44, 60, 88, 1.21, 0.8, 41);
    { const N = smooth([[-55, -42.5], [-104, -42.5], [-104, 42.5], [-55, 42.5]], 4, 200); band(grow(N, 1), grow(N, -2.4), 1.2, 0.06, orange); }
    // ---- the stern: seven bottles in a cradle, strapped down two ways, their manifold ahead of them
    rect(-103, -39, 47, 78, 1.2, 0.06, dark, { dirt: 0 }); for (const x of [-94, -70]) rect(x - 2.5, -40, 5, 80, 1.24, 0.14, steel, { dirt: 0 });
    for (let i = 0; i < 6; i++) air(-103, -63, -32.5 + i * 13, 1.5, 6.1, { straps: [-94, -72] });
    tube([[-59, 1.5, -36], [-59, 1.5, 36]], 2, bright, { n: 40 }); for (const s of [-1, 1]) hose([[-59, 1.5, s * 36], [-55, 1.6, s * 40], [-48, 1.6, s * 41], [-40, 1.5, s * 41]], 1.8, rubber, { rib: 2, amp: 0.25 });
    ext(poly([[-104, -42], [-110, -42], [-114, -38], [-114, 38], [-110, 42], [-104, 42]]), 0.45, 0.8, armor, { bevel: 0.05 }); ext(rr(-114, -22, 6.5, 44, 1), 1.24, 0.06, haz, { bevel: 0.01 });
    for (const s of [-1, 1]) { rect(-116, s * 38 - 4, 4, 8, 0.85, 0.3, glow, { dirt: 0, cast: false }); stop(-113, s * 28 - 3.5, 1.26); }
    // ---- amidships: the racks (seen once the side panels are down), the spine with its two pods, and the mast's foot
    rect(-54, -43, 110, 86, 1.2, 0.05, dark, { dirt: 0 });
    const cols = ['#8a4a2c', '#b9b7a8', '#4f7376', '#7d7a4a', '#9a6a3a'], pick = [0, 2, 1, 3, 4, 1, 2, 0, 3, 0, 1, 2, 4, 2, 0, 1];
    let c = 0; for (const s of [-1, 1]) for (const x of [-42, -19, 4, 27]) for (const y of [20, 34]) { ext(rr(x - 9.4, s * y - 6, 18.8, 12, 1.4), 1.24, 0.4, E(M.ribbed(cols[pick[c++]], { period: 10 }), 0.3), { bevel: 0.03 }); tape(x, s * y - 6.4, x, s * y + 6.4, 1.64, 2.6); }
    for (const s of [-1, 1]) for (const x of [-53, -30.5, -7.5, 15.5, 38.5]) rect(x - 0.8, s * 27 - 14.5, 1.6, 29, 1.26, 0.46, steel, { dirt: 0 });
    rect(-54, -12.5, 110, 25, 1.2, 0.36, top, { dirt: 0.1 }); for (const s of [-1, 1]) rect(-54, s * 12.5 - 1, 110, 2, 1.5, 0.12, orange, { dirt: 0 });
    [['#a4552f', -21, 9], ['#4f7f84', 11, 41]].forEach(([hex, a, b], i) => { const m = surf('pod' + i, { hex, rough: 0.42, metal: 0.2, e: 0.5, blot: 0.12, stains: [['50,30,20', 20, 0.25, 6, 30]], chips: 26, chip: '#6d7478', bump: 0.6 }), p = []; for (let j = 0; j <= 6; j++) { const t = j / 6 * Math.PI / 2; p.push([a + 5 - 5 * Math.cos(t), 9.6 * Math.sin(t)]); } for (let j = 0; j <= 6; j++) { const t = j / 6 * Math.PI / 2; p.push([b - 5 + 5 * Math.sin(t), 9.6 * Math.cos(t)]); } xturn(p, 1.86, 0, m); xring((a + b) / 2 - 2.6, 5.2, 10.5, 1.86, 0, orange); xring((a + b) / 2 - 1.2, 2.4, 11.2, 1.86, 0, ringM); });
    disc(49, 0, 8, 1.56, 0.06, rubber); disc(49, 0, 6, 1.62, 0.05, bright); L.hoop(8 * k, 0.03, orange, 49 * k, 1.62, 0, O()); { const a = 0.5; for (let i = 0; i < 3; i++) strip(49 - Math.cos(a + i * 1.047) * 5, -Math.sin(a + i * 1.047) * 5, 49 + Math.cos(a + i * 1.047) * 5, Math.sin(a + i * 1.047) * 5, 1.2, 1.68, 0.03, steel); }
    disc(-38, 0, 12, 1.56, 0.14, gun); for (let i = 0; i < 3; i++) { const g = new THREE.TorusGeometry((10.6 - i * 2.4) * k, 1.9 * k, 10, 40); g.rotateX(Math.PI / 2); L.mesh(g, rubber, -38 * k, 1.74 + i * 0.09, 0, O({ dirt: 0 })); } L.hoop(12 * k, 0.034, orange, -38 * k, 1.7, 0, O());

    // ---- the side panels: hinged along the hull, folded over the racks (their armour up) or let down over the treads (their charging bays up)
    for (const s of [-1, 1]) {
      const g = L.group(1.9 * k, 1.78, s * 43 * k, 0, K.G), A = 52, W = 31, T = 0.09; g.rotation.x = -s * Math.PI * wing;
      PB(g, 2 * A, T, W, bedM, 0, 0, s * W / 2); PB(g, 2 * A, 0.03, W, plate, 0, -0.03, s * W / 2, { dirt: 0.1 });
      for (const [w, d, x, z] of [[2 * A, 2.6, 0, W - 1.3], [2.6, W, -A + 1.3, W / 2], [2.6, W, A - 1.3, W / 2]]) PB(g, w, 0.04, d, orange, x, -0.06, s * z, { cast: false }); // (its seal)
      for (let x = -A + 17.3; x < A - 5; x += 17.3) { PB(g, 3, 0.03, W - 4, ringM, x, -0.055, s * W / 2, { cast: false }); for (const z of [6, 15.5, 25]) PB(g, 1.6, 0.03, 1.6, bright, x, -0.08, s * z, { cast: false }); }
      for (const cx of [17, 24, 31]) for (const e of [-1, 1]) { const q = PB(g, 9.6, 0.02, 3.2, teamP, cx - 2.8, -0.09, s * (15.5 + e * 3.9), { cast: false }); q.rotation.y = e * s * 0.95; }
      PB(g, 2 * A - 9, 0.02, 1.8, pad2, 0, -0.085, s * (W - 4.6), { cast: false });
      for (const x of [-A + 7, A - 7]) PB(g, 8, 0.02, 8, haz, x, -0.075, s * (W - 9), { cast: false });
      if (wing < 1) for (const x of [-26, 26]) { // the bays (folded under, there's nothing of them to see): a mat with a glowing ring let into it, a lip of rubber round it
        PB(g, 32, 0.03, 26, E(M.plain('#171b1e', 0.8, 0.1), 0.3), x, T, s * 16); for (const [w, d, dx, dz] of [[34, 2.2, 0, -13], [34, 2.2, 0, 13], [2.2, 26, -16.5, 0], [2.2, 26, 16.5, 0]]) PB(g, w, 0.09, d, rubber, x + dx, T, s * 16 + dz);
        for (const [r, t, m] of [[9.4, 1, padG], [5.4, 0.55, pad2]]) { const e = new THREE.TorusGeometry(r * k, t * k, 10, 48); e.rotateX(Math.PI / 2); L.mesh(e, m, x * k, T + 0.05, s * 16 * k, { parent: g, dirt: 0, cast: false }); }
        PB(g, 5, 0.26, 4.4, plate, x + 12.5, T, s * 5); PB(g, 3.4, 0.1, 0.8, lit(TEAM, 1.3), x + 12.5, T + 0.13, s * 7.4, { cast: false }); PB(g, 30, 0.02, 2.4, haz, x, T + 0.03, s * 27.4, { cast: false });
      }
      for (const x of [-38, 0, 38]) L.hcyl(2 * k, 9 * k, gun, x * k, 0.02, 0, { parent: g, axis: 'x', dirt: 0 });
    }

    // ---- the charging arms: folded over the panels, or swung out over the bays: a concertina boot at the shoulder, their cable, a lit head
    for (const s of [-1, 1]) {
      const g = lay(54, s * 32.6, 180 - (armOut ? s * 24 : 0)), h = 2.0;
      turn([[7.4, 1.5], [7.4, 1.66], [6, 1.74], [7, 1.84], [5.8, 1.92], [6.4, 2]], 54, s * 32.6, rubber); disc(54, s * 32.6, 5, 2.0, 0.16, gun); L.hoop(5.4 * k, 0.03, orange, 54 * k, 2.12, s * 32.6 * k, O());
      PB(g, 46, 0.16, 5, plate, 45, h - 0.08, 0); PB(g, 44, 0.02, 1.4, orange, 45, h + 0.08, 0, { cast: false }); boot(6, 23, 3.4, 3, h, 0, { n: 5, amp: 1.1, w: 2.4, parent: g }); for (const x of [36, 56]) PB(g, 3, 0.22, 7, ringM, x, h - 0.1, 0);
      PB(g, 9, 0.2, 9, gun, 73, h - 0.12, 0); L.mesh(new THREE.CylinderGeometry(2.8 * k, 2.8 * k, 0.05, 20), armOut ? M.emit(TEAM, 1.8) : lit(TEAM, 0.5), 73 * k, h + 0.1, 0, { parent: g, dirt: 0, cast: false });
      hose([[54, 2.1, s * 38], [50, 2.0, s * 42], [44, 1.9, s * 43], [38, 1.8, s * 42.5]], 1.5, rubber, { rib: 2, amp: 0.25 });
    }

    // ---- the four legs: folded fore and aft along the hull, swung out, their jacks down in fat rubber boots
    for (const [x, s, dep, stow] of [[92, 1, 60, 180], [92, -1, -60, -180], [-92, 1, 120, 0], [-92, -1, -120, 0]]) {
      const a = stow + (dep - stow) * legT, g = lay(x, s * 45, a), h = 1.66;
      disc(x, s * 45, 7.6, 1.18, 0.3, ringM); disc(x, s * 45, 5, 1.72, 0.12, bright); L.hoop(7.6 * k, 0.034, orange, x * k, 1.48, s * 45 * k, O());
      PB(g, 30, 0.2, 6.4, plate, 26, h - 0.1, 0); PB(g, 28, 0.02, 2, haz, 26, h + 0.1, 0, { cast: false }); boot(3, 13, 4.6, 4, h, 0, { n: 3, amp: 1.2, w: 2.4, parent: g }); xturn([[8, 0.1], [8, 1.5], [38, 1.5], [38, 0.1]], h + 0.04, 5, steel, { parent: g });
      const J = (prof, m) => { const e = new THREE.LatheGeometry(prof.map(([r, y]) => new THREE.Vector2(Math.max(0.0001, r * k), y)), 36); L.mesh(e, m, 44 * k, 0, 0, { parent: g, dirt: 0 }); };
      const lo = legDown ? 0.12 : 1.1, n = legDown ? 6 : 2, P = []; for (let i = 0; i <= n * 6; i++) { const t = i / (n * 6); P.push([(legDown ? 8.6 : 7) - (legDown ? 3.6 : 1) * t + 1.3 * Math.abs(Math.sin(t * n * Math.PI)), lo + (h + 0.1 - lo) * t]); } J(P, rubber);
      J([[0, h + 0.24], [4.4, h + 0.24], [5.2, h + 0.16], [5.2, h + 0.02]], ringM); J([[0, h + 0.27], [2.4, h + 0.27], [2.4, h + 0.2]], bright);
      if (legDown) { J([[0, 0.2], [11.4, 0.2], [12.2, 0.12], [12.2, 0]], gun); const e = new THREE.TorusGeometry(11.4 * k, 0.04, 8, 40); e.rotateX(Math.PI / 2); L.mesh(e, orange, 44 * k, 0.2, 0, { parent: g, dirt: 0 }); }
    }

    // ---- the bridge: a pressure hull across the bows, riveted bands round it, its long eye, the bank of work lamps on its brow
    for (let i = 0; i < 3; i++) ext(rr(55 + i * 2.6, -39 + (i % 2) * 1.4, 2.6, 78 - (i % 2) * 2.8, 1.2), 1.2, 0.86 - (i % 2) * 0.08, rubber, { bevel: 0.04, dirt: 0 });
    ext(poly([[114, -24], [108, -38], [66, -41], [62, -37], [62, 37], [66, 41], [108, 38], [114, 24]]), 0.6, 1.3, armor, { bevel: 0.09 });
    const N = smooth([[110, -21], [104.5, -34], [64, -37], [64, 37], [104.5, 34], [110, 21]], 5, 260); band(grow(N, 1.6), grow(N, -2.4), 1.88, 0.07, orange); shell(grow(N, -1.4), 1.9, 0.44, 10, plate, { wall: 0.1, dirt: 0.12 });
    for (const x of [69, 86]) hoop(x, 4.4, 35, 1.9, 0.44, 10); grime(64, -30, 44, 60, 2.35, 0.5, 29);
    rect(90.4, -29, 5, 58, 2.32, 0.12, dark, { dirt: 0 }); for (const y of [-24, -12, 0, 12, 24]) lamp(96, 2.56, y, 4.3, { len: 1.2, lens: work5, shine: false, main: false, guard: false, fins: false, pitch: -8, body: E(M.plain('#4a5359', 0.42, 0.4), 0.6), rim: orange });
    ext(poly([[104, -22], [109.5, -11], [109.5, 11], [104, 22], [100.6, 20.6], [105.6, 10], [105.6, -10], [100.6, -20.6]]), 2.06, 0.14, eye(TEAM, 1.5, 0.34), { bevel: 0.01, cast: false });
    disc(77.6, 12, 6.4, 2.34, 0.05, rubber); disc(77.6, 12, 5, 2.39, 0.04, bright); L.hoop(6.4 * k, 0.026, orange, 77.6 * k, 2.39, 12 * k, O()); disc(77.6, -2, 3.4, 2.34, 0.12, dark); disc(77.6, -2, 2.5, 2.46, 0.04, lit('#ffb340', 1.4), { cast: false }); bell(77.6, -2, 4.4, 2.34, 0.2, { w: 1, hl: 0.35 });
    scanner(77.6, -17, 2.33); clipLamp(104, 2.14, -30, 6.8, -6, 1.92); clipLamp(104, 2.14, 30, 6.8, 6, 1.92);
    ext(poly([[119, -23], [113, -39], [109, -39], [115, -22], [115, 22], [109, 39], [113, 39], [119, 23]]), 0.5, 0.7, haz, { bevel: 0.03 });

    // ---- the mast, once it's up: three steel stages in a boot, the sonar turning no more, a glass dome over it
    if (mast) { turn([[8, 1.9], [6, 2], [7, 2.12], [5.6, 2.24], [6.6, 2.36], [5, 2.5], [5, 3.4], [3.6, 3.42], [3.6, 4]], -38, 0, rubber); sonar(-38, 4, 1.22, base); }
    else { disc(-38, 0, 6, 1.98, 0.34, gun); }
    seal(-62, 1.4, 40); seal(-62, 1.4, -40); seal(97, 1.4, 46); seal(-97, 1.4, 46); seal(58, 1.9, -38); seal(-1, 1.1, 66); seal(-38, 1.9, 10);
  }
  return { crawler, dish };
}
