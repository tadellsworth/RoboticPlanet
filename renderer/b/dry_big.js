// The big ones in the Dry Suit (drykit.js), each its plain self (roadtrain.js, carrier.js) dressed for the sea floor, and heavier than the
// robots: a pressure hull with riveted bands, fat bellows at every joint, bottles in rows, work lamps. Called by rob_dry.js.
//   roadtrain    the tractor; trailer: its flatbed (each end where the plain ones have it: the game couples them 5.3 units apart)
//   carrier      the Troop Carrier shut, eight portholes along its hull (port0..7: the game lights one a rider); carrieropen: its hull slid away, the seats showing
export const CX = { roadtrain: 0, trailer: 0, carrier: 0, carrieropen: 0 };

export function suits(K) {
  const { L, M, THREE, TEAM, k, O, rect, rr, poly, ext, disc, strip, hazard, grime, eye, E, surf, bright, jacket, armor, top, roof, bedM, rubber, orange, dark, black, steel, gun, seam, glow, haz,
    smooth, grow, shell, saddle, bolts, along, xturn, xring, tube, hose, seal, scanner, tail, stop, skirt, band, roll, buckle, tape, air, lay, clipLamp, lamp, bell, turn } = K;

  const lit = (hex, i) => { const m = M.emit(hex, i).clone(); delete m.userData.glow; return E(m, 0.1); }; // (bright itself, throwing no glow round it)
  const work4 = (() => { const m = M.emit('#eafff6', 1.1).clone(); m.userData.glow = '#141a18'; return m; })(); // (a small work lamp's lens: there are rows of them, so it glows little)
  const amber = (x, y, h) => { disc(x, y, 4.5, h, 0.12, dark); disc(x, y, 3, h + 0.12, 0.04, lit('#ffb340', 1.4), { cast: false }); bell(x, y, 5.6, h + 0.02, 0.24, { w: 1.2, hl: 0.35 }); };
  const hatch = (x, y, r, h) => { disc(x, y, r, h, 0.05, rubber); disc(x, y, r * 0.78, h + 0.05, 0.04, bright); L.hoop(r * k, 0.03, orange, x * k, h + 0.05, y * k, O()); };
  const plate = surf('plate', { hex: '#59656e', rough: 0.46, metal: 0.38, e: 0.4, blot: 0.12, stains: [['122,70,34', 18, 0.22, 6, 26], ['20,26,30', 30, 0.25, 10, 50]], chips: 22, bump: 1.4 });
  const ringM = surf('ringM', { hex: '#8b969c', rough: 0.36, metal: 0.55, e: 0.7, stains: [['122,70,34', 20, 0.25, 4, 18]], bump: 0.6 });
  // a band round a pressure hull (a shell of half width hw, from y0, h high, its top `inset` in): a rubber gasket showing either side of a riveted steel ring
  const hoop = (x, w, hw, y0, h, inset, o = {}) => { saddle(x - w / 2 - 1.5, w + 3, 0, hw, y0, h, inset, 0.08, o.g || orange, 0.7); saddle(x - w / 2, w, 0, hw, y0, h, inset, 0.08, ringM, 1.7, { bolts: 2, br: 0.9, bm: bright }); };
  // the big bellows between two cars or a cab and its body: n folds across, from x, hw wide, y0..y1 high
  const gaiter = (x, n, p, hw, y0, y1) => { for (let i = 0; i < n; i++) ext(rr(x + i * p, -hw + (i % 2) * 1.8, p, 2 * hw - (i % 2) * 3.6, 1.6), y0, y1 - y0 - (i % 2) * 0.1, rubber, { bevel: 0.06, dirt: 0 }); };
  // rings of rubber one inside the other round a kingpin or a mast: it turns every way
  const boss = (x, y, r, n, y0, step) => { for (let i = 0; i < n; i++) { const g = new THREE.TorusGeometry((r - i * 4.2) * k, 2.6 * k, 10, 48); g.rotateX(Math.PI / 2); L.mesh(g, rubber, x * k, y0 + i * step, y * k, O({ dirt: 0 })); } };
  // the tail of a car: bumper, hazard band, its lights; h: its deck
  function rear(x, hw, h) { ext(poly([[x + 9, -hw], [x + 4, -hw], [x, -hw + 4], [x, hw - 4], [x + 4, hw], [x + 9, hw]]), 0.5, h - 0.48, armor, { bevel: 0.05 }); ext(rr(x, -25, 6.5, 50, 1), h, 0.06, haz, { bevel: 0.01 }); tail(x - 2, [-hw + 1, hw - 9], h - 0.4); for (const s of [-1, 1]) stop(x + 1, s * (hw - 13) - 3.5, h + 0.02); }

  // ---- the Road Train's tractor: a tall pressure cab, three big bottles lying across behind it, the coupling under its trailer's bellows
  function roadtrain() {
    for (const s of [-1, 1]) {
      skirt(-106, -38, s, { yi: 33, yo: 50, hem: 7.4, h: 1.2, pleat: 8, strips: [[-94, -49]] }); skirt(42, 105, s, { yi: 33, yo: 50, hem: 7.4, h: 1.2, pleat: 8, strips: [[54, 93]] }); for (const x of [-72, 74]) buckle(x, s * 35.6, 1.2, 0, 5);
      // the pods between: a long bottle in its cradle, its hose forward into the cab
      ext(rr(-32, s < 0 ? -51 : 33, 70, 18, 4), 0.5, 0.46, armor, { bevel: 0.06 }); air(-32, 29, s * 46, 1.22, 10.4, { straps: [-17, 2, 18] }); hose([[36, 1.22, s * 46], [41, 1.4, s * 44], [43, 1.7, s * 39], [48, 1.8, s * 36]], 2.5, rubber, { rib: 2.2, amp: 0.25 });
    }
    rect(-104, -26, 150, 52, 0.4, 0.5, dark, { dirt: 0 }); ext(poly([[42, -34], [-101, -34], [-106, -29], [-106, 29], [-101, 34], [42, 34]]), 0.5, 0.56, armor, { bevel: 0.06 }); grime(-104, -33, 146, 66, 1.07, 0.8, 23);
    // the fifth wheel: its plate, greased, in an orange ring (its trailer's bellows sits down over it)
    disc(-65, 0, 24, 1.06, 0.14, jacket); disc(-65, 0, 16, 1.2, 0.03, E(M.plain('#1b1c1d', 0.35, 0.4), 0.6)); L.hoop(24 * k, 0.05, orange, -65 * k, 1.16, 0, O());
    // the bottles across the deck, their valves to one side, one hose joining them
    rect(-39, -30, 62, 60, 1.05, 0.05, dark, { dirt: 0 }); for (const y of [-20, 0, 20]) rect(-39, y - 2, 62, 4, 1.1, 0.1, steel, { dirt: 0 });
    [-29, -8, 13].forEach((x, i) => { const f = i % 2 ? -1 : 1, g = lay(x, 0, 90 * f); air(-31, 25, 0, 1.56, 9.8, { parent: g, straps: [-17, 12] }); });
    hose([[-29, 1.56, 32], [-24, 1.6, 36], [6, 1.62, 36], [13, 1.56, 32]], 1.9, rubber, { rib: 2, amp: 0.25 }); hose([[-42, 1.3, -14], [-50, 1.4, -20], [-56, 1.4, -14], [-62, 1.3, -10]], 1.9, orange, { rib: 2, amp: 0.2 }); hose([[-42, 1.3, 14], [-50, 1.4, 20], [-56, 1.4, 14], [-62, 1.3, 10]], 1.9, rubber, { rib: 2, amp: 0.2 });
    // the big bellows behind the cab, a snorkel in a boot at each end of it
    gaiter(24, 5, 4, 34, 0.9, 2.06); tape(24.5, -35, 24.5, 35, 2.04, 3.4);
    // the cab: its wedge, over it a rounded pressure roof with two riveted bands
    ext(poly([[110, -21], [102, -39], [47, -39], [43, -35], [43, 35], [47, 39], [102, 39], [110, 21]]), 0.45, 1.5, armor, { bevel: 0.1 }); const P = smooth([[106, -19], [99, -35.5], [45, -35.5], [45, 35.5], [99, 35.5], [106, 19]], 5, 200);
    band(grow(P, 1.6), grow(P, -2.6), 1.92, 0.07, orange); shell(grow(P, -1.6), 1.94, 0.36, 9, plate, { wall: 0.1, dirt: 0.12 }); for (const x of [53, 80]) hoop(x, 5, 34, 1.94, 0.36, 9);
    grime(46, -30, 56, 60, 2.31, 0.5, 17); hatch(67, 9, 8, 2.32); amber(66, -21, 2.32); scanner(68, -7, 2.3);
    // the brow: a bar of four work lamps
    rect(84, -30, 5.5, 60, 2.28, 0.14, dark, { dirt: 0 }); for (const y of [-21, -7, 7, 21]) lamp(90, 2.6, y, 5, { len: 1.2, lens: work4, shine: false, main: false, guard: false, fins: false, pitch: -8, body: E(M.plain('#4a5359', 0.42, 0.4), 0.6), rim: orange });
    ext(poly([[99, -16], [105.5, -5.5], [105.5, 5.5], [99, 16], [94.5, 14], [100, 4], [100, -4], [94.5, -14]]), 2.16, 0.12, eye(TEAM, 1.5, 0.3), { bevel: 0.01, cast: false });
    clipLamp(97, 2.3, -31, 8.8, -5, 1.96); clipLamp(97, 2.3, 31, 8.8, 5, 1.96);
    ext(poly([[115, -20], [108, -37], [103, -37], [110, -19], [110, 19], [103, 37], [108, 37], [115, 20]]), 0.5, 0.6, haz, { bevel: 0.03 });
    for (const s of [-1, 1]) { turn([[8, 0.95], [8, 1.15], [6, 1.24], [7.6, 1.38], [5.8, 1.52], [7.2, 1.66], [5.4, 1.8], [6.4, 1.94], [4.8, 2.08], [4.8, 2.7]], 33, s * 42, rubber); turn([[5, 2.5], [6, 2.54], [6, 2.8], [4.6, 2.86], [3.8, 2.8]], 33, s * 42, bright); disc(33, s * 42, 3.8, 2.76, 0.02, black, { cast: false }); L.hoop(6 * k, 0.034, orange, 33 * k, 2.62, s * 42 * k, O()); }
    rear(-110, 45, 1.06); seal(33, 2.4, 40); seal(-29, 1.6, 34); seal(-90, 1.0, 58); seal(40, 1.4, -44);
  }

  // ---- its trailer: the long bed (kept clear: x -75..56, y -36..36, where the game lays the load), two bottles across its headboard, the bellows round its kingpin
  function trailer() {
    for (const s of [-1, 1]) { skirt(-76, -8, s, { yi: 38, yo: 51, hem: 7, h: 1.2, pleat: 8, strips: [[-66, -18]] }); skirt(28, 60, s, { yi: 38, yo: 51, hem: 7, h: 1.2, pleat: 8, strips: [[36, 52]] }); for (const x of [-42, 44]) buckle(x, s * 40, 1.2, 0, 4.4); air(-8, 22, s * 47.5, 1.12, 9, { straps: [4, 14] }); }
    ext(poly([[62, -38], [-74, -38], [-80, -32], [-80, 32], [-74, 38], [62, 38]]), 0.4, 0.8, armor, { bevel: 0.06 }); rect(-76.4, -36.5, 133, 73, 1.18, 0.12, bedM, { dirt: 0 }); grime(-76, -36, 132, 72, 1.31, 1.0, 5);
    for (let y = -30; y <= 30; y += 8.57) rect(-75, y - 0.8, 130, 1.6, 1.3, 0.02, seam, { dirt: 0, cast: false }); for (const x of [-48, -20, 8, 36]) strip(x, -35, x, 35, 1.2, 1.3, 0.024, seam);
    for (const s of [-1, 1]) { ext(rr(-77, s < 0 ? -40 : 35.6, 134, 4.4, 1.5), 1.18, 0.3, top, { bevel: 0.03 }); for (const x of [-66, -38, -10, 18, 46]) tape(x, s * 34.8, x, s * 40.6, 1.47, 5); for (const x of [-56, -28, 0, 28]) { const r = new THREE.TorusGeometry(2.4 * k, 0.026, 8, 16); r.rotateX(Math.PI / 2); L.mesh(r, steel, x * k, 1.33, s * 32 * k, O({ dirt: 0 })); } }
    // the headboard, the team's light along it, and its own air lying across the nose
    ext(rr(56, -40, 6, 80, 1.5), 1.16, 0.92, top, { bevel: 0.03 }); strip(59, -36, 59, 36, 4.2, 2.08, 0.02, seam); strip(59, -34, 59, 34, 2.4, 2.1, 0.03, glow);
    ext(poly([[61, -33], [68, -33], [84, -17], [84, 17], [68, 33], [61, 33]]), 0.98, 0.2, armor, { bevel: 0.03 }); for (const s of [-1, 1]) { const g = lay(68, s * 5, 90 * s); air(0, 24, 0, 1.44, 6.4, { parent: g, straps: [6, 18] }); }
    boss(72, 0, 19, 4, 1.22, 0.05); disc(72, 0, 6, 1.36, 0.1, jacket); L.hoop(19.4 * k, 0.045, orange, 72 * k, 1.16, 0, O()); disc(72, 0, 3, 1.46, 0.05, bright);
    rear(-81, 45, 1.2); seal(72, 1.4, 20); seal(-20, 1.2, 52); seal(26, 1.2, -50);
  }

  // ---- the Troop Carrier: six wheels, each in a boot of its own, a pressure hull in five riveted bands behind the truck's cab
  const SEAT = [-79, -49, -19, 11], HOOPS = [-95, -64, -34, -4, 27], HW = 35, HY = 1.2, HH = 1.22, IN = 21;
  function carrier(open) {
    for (const s of [-1, 1]) {
      for (const x of [70, 0, -70]) { skirt(x - 21, x + 21, s, { yi: 36, yo: 50, hem: 7, h: 1.14, pleat: 7.4, strips: [[x - 12, x + 12]] }); buckle(x, s * 38, 1.14, 0, 5); }
      for (const x of [35, -35]) { air(x - 12, x + 8, s * 46.5, 1.05, 7.6, { straps: [x - 1] }); }
    }
    rect(-100, -34, 200, 68, 0.3, 0.6, dark, { dirt: 0 }); ext(poly([[40, -37], [-98, -37], [-102, -33], [-102, 33], [-98, 37], [40, 37]]), 0.45, 0.78, armor, { bevel: 0.06 });
    const N = smooth([[38, -HW], [-100, -HW], [-100, HW], [38, HW]], 7, 260); band(grow(N, 2.4), grow(N, -2), HY - 0.02, 0.08, orange);
    if (!open) {
      shell(N, HY, HH, IN, plate, { wall: 0.1, dirt: 0.12 }); grime(-98, -26, 134, 52, HY + HH + 0.005, 0.7, 13);
      // the team's colour down the middle of its roof, and a row of rivets along either side of it
      const t = HY + HH; rect(-92, -5.4, 116, 10.8, t, 0.03, M.paint(TEAM, { rivets: false }), { dirt: 0 }); rect(-92, -2, 116, 4, t + 0.03, 0.02, lit(TEAM, 1.15), { dirt: 0, cast: false });
      // a porthole over every seat: bezel, bolts, thick glass, dark till someone sits there
      let i = 0; for (const x of SEAT) for (const s of [-1, 1]) { const y = s * 16.5, h = t - 0.05; disc(x, y, 9.2, h - 0.06, 0.12, rubber); L.hoop(7.6 * k, 0.062, ringM, x * k, h + 0.06, y * k, O()); disc(x, y, 6.4, h + 0.02, 0.04, E(M.plain('#0b1a1f', 0.16, 0.2), 1.4), { cast: false }); bolts(Array.from({ length: 8 }, (_, q) => [x + Math.cos(q * Math.PI / 4) * 8.2, h + 0.08, y + Math.sin(q * Math.PI / 4) * 8.2]), 0.9, bright, 0.05); bell(x, y, 5.8, h + 0.04, 0.12, { w: 0.01, hl: 0.7, a: 0.02 }); L.mark('port' + i++, x * k, h, y * k, K.G); }
    } else {
      // the hull's plates slid away into a stack behind the cab: the bay, lit from its floor, and two benches with their harness
      rect(-97, -33, 133, 66, HY, 0.04, E(M.plain('#20272b', 0.7, 0.2), 0.3), { dirt: 0 }); for (let x = -92; x < 28; x += 7.5) rect(x, -11, 1.4, 22, HY + 0.04, 0.02, steel, { dirt: 0, cast: false }); for (const s of [-1, 1]) strip(-92, s * 11.6, 24, s * 11.6, 1.2, HY + 0.05, 0.03, lit('#ffb45e', 0.7));
      const cush = surf('cush', { hex: '#a3a88f', rough: 0.8, metal: 0.02, e: 0.2, blot: 0.12, bump: 0.8 });
      for (const s of [-1, 1]) { ext(rr(-97, s < 0 ? -HW : HW - 5, 134, 5, 2), HY, 0.62, top, { bevel: 0.03 }); for (const x of SEAT) { ext(rr(x - 11.5, s < 0 ? -29.5 : 14, 23, 15.5, 3.5), HY + 0.04, 0.34, cush, { bevel: 0.07 }); ext(rr(x - 11.5, s < 0 ? -31 : 26.6, 23, 4.4, 2), HY + 0.04, 0.58, cush, { bevel: 0.05 }); for (const q of [-1, 1]) strip(x + q * 7, s * 28, x + q * 1.4, s * 17, 2.3, HY + 0.385, 0.03, orange); disc(x, s * 16.6, 2.1, HY + 0.385, 0.05, bright); } }
      for (let i = 0; i < 4; i++) saddle(26.4 + i * 2.8, 1.8, 0, HW - 0.4 * i, HY, HH - 0.07 * i, IN, 0.1, i % 2 ? rubber : plate, 0.5); strip(28, 0, 37, 0, 10, HY + HH + 0.02, 0.03, M.paint(TEAM, { rivets: false })); strip(28, 0, 37, 0, 3.4, HY + HH + 0.05, 0.02, lit(TEAM, 1.15));
    }
    for (const x of HOOPS) if (!open || x < 20) hoop(x, 5.4, HW, HY, HH, IN);
    // the tail: its ramp door and step, hazard, lights
    rear(-110, 43, 1.16); ext(rr(-104, -24, 5, 48, 2), 1.1, 0.62, armor, { bevel: 0.04 }); for (const s of [-1, 1]) xturn([[-104, 0.1], [-104, 2.6], [-99, 2.6], [-99, 0.1]], 1.5, s * 25, bright);
    // the bellows and the cab: the truck's own, its pressure roof in one band, a brush guard across the nose
    gaiter(40, 3, 2.8, 33, 0.9, 1.86); ext(poly([[107, -20], [98, -35], [50, -35], [48, -32], [48, 32], [50, 35], [98, 35], [107, 20]]), 0.45, 1.25, armor, { bevel: 0.08 });
    const C = smooth([[103, -18], [95.5, -31.5], [50, -31.5], [50, 31.5], [95.5, 31.5], [103, 18]], 4, 200); band(grow(C, 1.4), grow(C, -2.6), 1.68, 0.07, orange); shell(grow(C, -1.6), 1.7, 0.28, 7, plate, { wall: 0.08, dirt: 0.12 }); hoop(58, 4.6, 30, 1.7, 0.28, 7);
    grime(50, -28, 52, 56, 1.99, 0.5, 19); hatch(75, 8.5, 7.4, 1.99); amber(67, 21, 1.99); scanner(74, -9, 1.97);
    ext(poly([[96, -15], [102, -5], [102, 5], [96, 15], [91.5, 13], [97, 4], [97, -4], [91.5, -13]]), 1.88, 0.1, eye(TEAM, 1.6, 0.42), { bevel: 0.01, cast: false }); clipLamp(92, 2.16, -25, 8.4, -4, 1.78); clipLamp(92, 2.16, 25, 8.4, 4, 1.78);
    for (const h of [0.6, 1.1]) tube([[104, h, -34], [112, h, -24], [114, h, 0], [112, h, 24], [104, h, 34]], 2, h > 1 ? orange : steel, { bend: 8, n: 60 }); for (const y of [-20, 0, 20]) rect(107, y - 1.6, 7, 3.2, 0.5, 0.7, steel, { dirt: 0 });
    seal(44, 1.8, 32); seal(-64, 1.4, 38); seal(-35, 1.1, 50); seal(35, 1.1, -50);
  }

  return { roadtrain, trailer, carrier: () => carrier(false), carrieropen: () => carrier(true) };
}
