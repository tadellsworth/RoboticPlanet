// The regular robots WATERPROOFED for the sea floor: three looks for the owner to choose from (concepts, not installed),
// each shown on the Warbot (after rob_warbot.js) and carried over to the Hauler (after rob_hauler.js).
//   ?v=a   "Hard Suit": a deep-diving hard suit for a machine. Cast pressure shells with bolted brass flanges, a helmet
//          for a turret, a great glass porthole for a nose, the gun in a sealed jacket, twin helmet lamps.
//   ?v=b   "Dry Suit" (picked: its parts are in drykit.js, the game's robots in rob_dry.js): the plain robot dressed for it. Pleated rubber skirts, bellows round the turret ring and the gun,
//          orange sealing bands on every seam, strapped-on air bottles, clip-on lamps.
//   ?v=c   "Float Rig": a deep-sea work robot. Yellow foam float blocks, an open tube frame, ballast tanks down the
//          flanks, ducted thrusters and a bar of lamps.
//   ?r=warbot|hauler   ?f=0..3 driving frame   ?view=hero  a 3/4 shot on the sea floor (1280 x 1124 after compose)
// Top view: robkit's frame (10 units across, straight down, nose to +x, no ground, no shadow); render with tod=night
// (the deep sea is always dark): this scene adds its own cool key and rim lights so the shape stays readable.
// Marks: lamp0, lamp1 (the headlamps), seal0.. (where bubbles leave).
import { kit } from './robkit.js';
import { dryKit } from './drykit.js';
import { suits as army } from './dry_army.js';
import { suits as workers } from './dry_work.js';
const Q = new URLSearchParams(location.search);
const HERO = Q.get('view') === 'hero', HS = +(Q.get('hs') || 1);
export const config = HERO ? { pad: false, w: Math.round(2560 * HS), h: Math.round(2248 * HS) } : { pad: false, size: 512 };

export default function (L) {
  const { M, THREE, TEAM } = L;
  const v = Q.get('v') || 'a', who = Q.get('r') || 'warbot';
  L.seed(4177);
  const R = kit(L, who === 'hauler' ? 0 : 16, 0), K = dryKit(L, R, { hero: HERO, hub: v === 'a' ? 'brass' : v === 'c' ? 'foam' : 'bright' });
  const { k, G, O, rect, rr, poly, ext, disc, strip, tyre, grime, eye, E, surf, cast, castD, brass, jacket, bright, armor, top, roof, work, foam, tank, tubeM, dark, black, seam, steel, gun, rubber, glow, haz, inner, visor, V3,
    glassM, smooth, arc, grow, skin, shell, saddle, bolts, along, turn, xturn, xring, coilRing, tube, hose, lamp, lamps, seal, seals, scanner, fittings, tracks, wheel, tail, stop, band, roll, bedM, waterEnv, light, reflect } = K;
  const bed = workers(K).bed;

  // ================================================================================================ A: the Hard Suit
  // a rounded cast fender over a track or a pair of wheels, clamped with brass, the team strip let into its crown
  function pontoon(x0, x1, s, clamps, strips) {
    const y = s * 57, o = smooth([[x0, y - 11.5], [x1, y - 11.5], [x1, y + 11.5], [x0, y + 11.5]], 11, 120);
    shell(o, 0.56, 0.56, 10.4, cast, { wall: 0.12 });
    for (const [a, b] of strips) { strip(a - 2, y, b + 2, y, 5.4, 1.105, 0.03, seam); strip(a, y, b, y, 3.2, 1.12, 0.035, glow); }
    for (const x of clamps) saddle(x - 2.5, 5, y, 11.5, 0.56, 0.56, 10.4, 0.12, brass, 1.2, { bolts: 3, br: 1.0 });
  }
  // the great porthole: a glass globe held in a bolted brass ring that leans forward, the sensor eye lit inside it
  function porthole(x, h, rad, lean, q = {}) {
    const a = lean * Math.PI / 180, g = L.group(x * k, h, 0, 0, G); g.rotation.z = -a;
    const rr0 = rad * k, ph = 58 * Math.PI / 180, r = rr0 / Math.sin(ph), d = -Math.cos(ph) * r;       // (the glass is a cap of a globe r)
    const T = (pr, mat, o = {}) => L.mesh(new THREE.LatheGeometry(pr.map(([u, w]) => new THREE.Vector2(Math.max(0.0001, rr0 + u * k), w * k)), 72), mat, 0, 0, 0, Object.assign({ parent: g, dirt: 0 }, o));
    T([[14, -22], [11.5, -9], [9.4, -2.4]], q.boss || castD);                                            // the cast boss it sits on
    T([[-rr0 / k, -7], [-4, -6.5], [-1, -1]], inner);                                    // the dark inside
    T([[9.6, -4], [10, -1], [9.2, 0.8], [7.6, 1.6], [2.6, 2.0], [1.0, 3.6], [-1.2, 3.4], [-2, 0]], brass); // the ring
    T([[3.0, 1.8], [3.5, 2.6], [4.2, 2.6], [4.7, 1.6]], bright);
    const n = q.bolts ?? 18; for (let i = 0; i < n; i++) { const t = (i + 0.5) / n * Math.PI * 2, m = L.mesh(new THREE.CylinderGeometry(1.4 * k, 1.7 * k, 0.1, 6), bright, Math.cos(t) * (rr0 + 6.8 * k), 2.2 * k, Math.sin(t) * (rr0 + 6.8 * k), { parent: g, dirt: 0 }); m.rotation.y = t; }
    // inside: instrument rings, and the sensor eye, a lit bracket looking ahead
    for (const [rr1, hh, mat] of [[0.8, -3, brass], [0.5, -4.5, steel]]) { const e = new THREE.TorusGeometry(rr0 * rr1, 1.0 * k, 8, 44); e.rotateX(Math.PI / 2); L.mesh(e, mat, 0, hh * k, 0, { parent: g, dirt: 0 }); }
    const pts = []; for (let i = 0; i <= 28; i++) { const b = (-78 + 156 * i / 28) * Math.PI / 180; pts.push(new THREE.Vector3(Math.cos(b) * rr0 * 0.62, 1.5 * k, Math.sin(b) * rr0 * 0.68)); }
    L.mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 48, 2.3 * k, 8, false), eye(TEAM, 2.4, 0.6), 0, 0, 0, { parent: g, dirt: 0, cast: false });
    const gg = new THREE.SphereGeometry(r, 56, 28, 0, Math.PI * 2, 0, ph), m = new THREE.Mesh(gg, glassM('#86dfe6', { a: 0.12 })); m.position.y = d; m.renderOrder = 5; g.add(m);
    // two guard bars bowed over the glass
    if (q.guards !== false) for (const s of [-1, 1]) { const e = []; for (let i = 0; i <= 18; i++) { const u = -1 + 2 * i / 18, z = s * rr0 * 0.52, half = Math.sqrt(rr0 * rr0 - z * z) + 1.5 * k, xx = u * half; e.push(new THREE.Vector3(xx, d + Math.sqrt(Math.max(0, (r + 1.4 * k) ** 2 - xx * xx - z * z)), z)); } L.mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(e), 36, 1.2 * k, 8, false), brass, 0, 0, 0, { parent: g, dirt: 0 }); }
  }
  function sidePort(x, h, y, r, az, up) { // a small lit porthole set in a curved wall
    const g = L.group(x * k, h, y * k, 0, G); g.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), new THREE.Vector3(Math.cos(az) * Math.cos(up), Math.sin(up), Math.sin(az) * Math.cos(up)));
    const T = (pr, mat, o = {}) => L.mesh(new THREE.LatheGeometry(pr.map(([u, w]) => new THREE.Vector2(Math.max(0.0001, u * r * k), w * r * k)), 32), mat, 0, 0, 0, Object.assign({ parent: g, dirt: 0 }, o));
    T([[1.32, -0.6], [1.32, 0.16], [1.2, 0.28], [0.86, 0.3], [0.8, 0.1]], brass); T([[0.84, 0.1], [0.7, 0.22], [0.4, 0.32], [0, 0.36]], eye(TEAM, 1.5, 0.42), { cast: false });
    for (let i = 0; i < 8; i++) { const t = i / 8 * Math.PI * 2; L.mesh(new THREE.CylinderGeometry(0.11 * r * k, 0.11 * r * k, 0.05, 6), bright, Math.cos(t) * 1.08 * r * k, 0.3 * r * k, Math.sin(t) * 1.08 * r * k, { parent: g, dirt: 0 }); }
  }
  function hardWarbot() {
    tracks();
    for (const s of [-1, 1]) pontoon(-94, 88, s, [-58, 44], [[-86, 78]]);
    // the hull: one cast bottle, blunt behind, drawn in to the porthole ahead, split by a bolted flange all round it
    const H = smooth([[-102, 0], [-102, -30], [-92, -45], [30, -46], ...arc(62, 0, 39, -62, 62, 11), [30, 46], [-92, 45], [-102, 30]], 9, 220);
    shell(H, 0.3, 0.86, 17, castD, { wall: 0.34, fall: x => 1 - 0.5 * Math.min(1, Math.max(0, (x - 32) / 66)) });
    const F = grow(H, 4.2); skin([F.map(([x, y]) => [x, 0.56, y]), F.map(([x, y]) => [x, 0.66, y]), grow(F, -0.8).map(([x, y]) => [x, 0.69, y])], brass, { dirt: 0.1 });
    bolts(along(grow(H, 1.6), 9), 1.5, bright, 0.76).position.y = 0;
    for (const x of [22, 28]) saddle(x, 4, 0, 46, 0.5, 0.66, 17, 0.14, x < 25 ? castD : brass, 1.6, { bolts: x > 25 ? 1 : 0, br: 1.2 });
    porthole(75, 1.02, 27, 33, { bolts: 20 });
    // the rear deck: two bolted caps, a hand wheel between them, ribbed breathing hoses up to the helmet
    for (const s of [-1, 1]) {
      turn([[12, 1.1], [12, 1.2], [10.5, 1.24], [8, 1.24], [7.4, 1.3], [5, 1.42], [0, 1.46]], -80, s * 23, brass); disc(-80, s * 23, 4.4, 1.43, 0.05, dark);
      bolts(arc(-80, s * 23, 10, 0, 330, 12).map(([x, y]) => [x, 1.24, y]), 1.1, bright);
      hose([[-80, 1.45, s * 23], [-82, 1.78, s * 26], [-70, 1.92, s * 35], [-52, 1.8, s * 33], [-42, 1.62, s * 26]], 4.6, rubber, { rib: 2.8, amp: 0.3 });
    }
    disc(-83, 0, 8, 1.14, 0.08, bright); wheel(-83, 0, 1.36, 7.5, brass); L.cyl(1.4 * k, 0.16, steel, -83 * k, 1.2, 0, O({ dirt: 0 }));
    // the turret: a diver's helmet on a bolted collar
    const tx = -22;
    turn([[41, 1.08], [41.5, 1.22], [40, 1.28], [36.5, 1.29], [36, 1.38], [34.5, 1.42]], tx, 0, brass);
    bolts(arc(tx, 0, 38.6, 7, 352, 24).map(([x, y]) => [x, 1.28, y]), 1.5, bright, 0.07);
    const dome = []; for (let i = 0; i <= 14; i++) { const t = i / 14 * Math.PI / 2; dome.push([34.5 * Math.cos(t), 1.5 + 0.95 * Math.sin(t)]); } turn([[34.5, 1.3], ...dome], tx, 0, cast, { dirt: 0.35 });
    for (const s of [-1, 1]) sidePort(tx - 2, 2.08, s * 25, 8.6, s * Math.PI / 2, 0.72);
    // a brass comb over the crown and the hatch with its wheel
    { const e = []; for (let i = 0; i <= 20; i++) { const t = (-84 + 168 * i / 20) * Math.PI / 180; e.push([tx + Math.sin(t) * 35, 1.5 + 0.96 * Math.cos(t), 0]); } tube(e, 1.8, brass, { bend: 0.01, n: 60 }); }
    turn([[12.5, 2.3], [12.5, 2.47], [11, 2.52], [8, 2.52], [7, 2.49], [0, 2.5]], tx - 4, 0, brass); bolts(arc(tx - 4, 0, 10.4, 0, 315, 8).map(([x, y]) => [x, 2.52, y]), 1.1, bright); wheel(tx - 4, 0, 2.61, 6.4, bright);
    scanner(-47, -19, 1.72);
    // the gun in its pressure jacket: a brass gland at the helmet, bolted joints between the lit coils, a sealed glass muzzle
    const gh = 2.02; xturn([[4, 14], [12, 16], [19, 15], [23, 12.5]], gh, 0, brass); xturn([[20, 11], [44, 11], [46, 9.4], [122, 9.4]], gh, 0, jacket);
    for (const x of [24, 28, 32, 36]) xring(x, 2, 12, gh, 0, rubber);
    for (const x of [50, 64, 78, 92, 106]) xring(x - 1.5, 3, 10.0, gh, 0, coilS, { cast: false });
    for (const x of [57, 85]) xring(x - 1.4, 2.8, 11.4, gh, 0, bright); for (const x of [71, 99]) { xring(x - 2.6, 2.4, 12.4, gh, 0, brass); xring(x + 0.2, 2.4, 12.4, gh, 0, bright); }
    xturn([[116, 9.4], [119, 12], [126, 13], [131, 12.4], [132, 10], [129, 8.5]], gh, 0, brass); xturn([[129, 9.6], [132.5, 8.8], [135, 6], [136, 0]], gh, 0, eye(TEAM, 1.4, 0.55), { cast: false });
    // twin helmet lamps on brackets
    for (const s of [-1, 1]) { tube([[2, 1.6, s * 26], [10, 1.84, s * 37]], 2.6, brass); lamp(20, 1.86, s * 37, 10.5, { yaw: s * 4, pitch: -9, len: 1.7 }); }
    tail(-106, [-40, 32]); stop(-104, -28, 0.7); stop(-104, 21, 0.7);
    seal(-20, 1.35, 40); seal(64, 0.8, 32); seal(16, 1.9, 14); seal(-80, 1.4, -24);
  }
  function hardHauler() {
    for (const x of [-79, -27, 71]) for (const z of [-59, 59]) tyre(x, z, 22, 30, { y0: -0.78 });
    for (const s of [-1, 1]) { pontoon(-106, -4, s, [-55], [[-96, -14]]); pontoon(44, 100, s, [72], [[54, 90]]); }
    // chassis: a cast keel with the flange round it
    const H = smooth([[-111, -40], [-104, -49], [44, -49], [44, 49], [-104, 49], [-111, 40]], 8, 160);
    shell(H, 0.45, 0.62, 6, castD, { wall: 0.4 }); bolts(along(grow(H, -2.6), 11), 1.4, bright, 0.68);
    bed();
    for (const s of [-1, 1]) { xturn([[-104, 0.1], [-102, 4], [34, 4], [38, 0.1]], 1.22, s * 47, cast); for (const x of [-84, -48, -12, 24]) xring(x - 2, 4, 4.9, 1.22, s * 47, brass); } // the rails, now sealed tubes
    ext(rr(-110, -48, 8, 96, 3), 1.08, 0.26, castD, { bevel: 0.05 });
    // the cab: a bathysphere with the great porthole, its bolted joint behind
    const C = smooth([[40, -30], [48, -47], [66, -47], ...arc(70, 0, 44, -58, 58, 9), [66, 47], [48, 47], [40, 30]], 9, 180);
    shell(C, 0.5, 1.5, 24, cast, { wall: 0.4, steps: 12 }); const F = grow(C, 3.6); skin([F.map(([x, y]) => [x, 0.84, y]), F.map(([x, y]) => [x, 0.94, y]), grow(F, -0.8).map(([x, y]) => [x, 0.97, y])], brass, { dirt: 0.1 }); bolts(along(grow(C, 1.4), 9), 1.5, bright, 1.02);
    for (const x of [44, 50]) saddle(x, 4, 0, 47, 0.8, 1.2, 24, 0.12, x < 47 ? castD : brass, 1.4, { bolts: x > 47 ? 1 : 0, br: 1.3 });
    porthole(86, 2.08, 25, 27, { boss: cast, bolts: 20 });
    ext(rr(55.5, -26, 6, 52, 2), 1.98, 0.05, work, { bevel: 0.02 });
    disc(60, 34, 4.5, 1.82, 0.14, dark); disc(60, 34, 3, 1.94, 0.06, M.emit('#ffb340', 0.7), { cast: false });
    for (const s of [-1, 1]) { tube([[86, 1.3, s * 34], [88, 1.4, s * 42]], 2.6, brass); lamp(97, 1.4, s * 42, 9.5, { yaw: s * 4, pitch: -8, len: 1.7 }); }
    ext(poly([[-115, -34], [-112, -42], [-106, -42], [-106, 42], [-112, 42], [-115, 34]]), 0.55, 0.6, haz, { bevel: 0.03 });
    tail(-113, [-49, 42], 0.6); stop(-114, -40, 1.16); stop(-114, 32, 1.16);
    seal(50, 1.6, 40); seal(-56, 1.2, 57); seal(76, 1.7, -28);
  }

  // ================================================================================================ C: the Float Rig
  // a block of float foam: an outline with rolled edges, bolted through
  function float(pts, y0, h, r = 5, o = {}) { const s = smooth(pts, r, 150); shell(s, y0, h, o.inset ?? 4.6, foam, { wall: h - 0.16, dirt: 0.25, dirtH: 0.5 }); for (const [x, y] of o.bolts || []) { disc(x, y, 3.4, y0 + h - 0.03, 0.04, black, { cast: false }); disc(x, y, 2.1, y0 + h - 0.01, 0.05, bright, { cast: false }); } }
  // a ballast tank along x with straps, a team strip along its crown and valves
  function ballast(x0, x1, y, h, r, straps, strips) {
    const p = []; for (let i = 0; i <= 7; i++) { const t = i / 7 * Math.PI / 2; p.push([x0 + r * 0.8 * (1 - Math.cos(t)), r * Math.sin(t)]); } const q = p.map(([x, rr1]) => [x1 - (x - x0), rr1]).reverse();
    xturn([...p, ...q], h, y, tank, { seg: 40 }); for (const x of straps) { xring(x - 2.4, 4.8, r + 1, h, y, gun); bolts([[x, h + (r + 0.8) * k, y - 3.4], [x, h + (r + 0.8) * k, y + 3.4]], 1.2, bright, 0.06); }
    for (const [a, b] of strips) { strip(a - 2.6, y, b + 2.6, y, 7.4, h + r * k - 0.05, 0.065, seam); strip(a, y, b, y, 3.2, h + r * k, 0.04, glow); }
    xring(x1 - 1.5, 5, 3.4, h, y, brass); xring(x0 - 3, 4.5, 3.4, h, y, brass);
  }
  // a ducted thruster: axis 'x' (pushing astern) or 'y' (straight up)
  function thruster(x, h, y, r, len, up, o = {}) {
    const g = L.group(x * k, h, y * k, 0, G); if (!up) { g.rotation.order = 'YZX'; g.rotation.y = -(o.yaw ?? 0); g.rotation.z = Math.PI / 2 - (o.tip ?? 0); }
    const T = (pr, mat, q = {}) => L.mesh(new THREE.LatheGeometry(pr.map(([u, w]) => new THREE.Vector2(Math.max(0.0001, u * k), w * k)), 40), mat, 0, 0, 0, Object.assign({ parent: g, dirt: 0 }, q)), l = len / 2;
    T([[r - 2.6, -l], [r - 0.4, -l - 0.4], [r + 0.4, -l + 1], [r, 0], [r + 0.4, l - 1.4], [r - 0.6, l], [r - 2, l - 0.4], [r - 2.8, l - 2.4], [r - 2.8, -l + 1]], o.duct || gun); T([[r - 1.7, l + 0.1], [r - 0.9, l + 0.5], [r + 0.2, l - 0.4]], o.lip || steel);
    if (up) T([[r - 2.8, -l + 0.6], [0, -l + 0.6]], black);
    T([[0, l - 0.6], [1.8, l - 1.4], [2.6, l - 3.6], [2.6, -l + 2], [0.2, -l + 1]], brass);
    for (let i = 0; i < 4; i++) { const b = new THREE.BoxGeometry((r - 4) * k, 0.03, 4.6 * k); b.translate((r - 4) / 2 * k + 1.4 * k, 0, 0); b.rotateX(0.55); const m = L.mesh(b, o.blade || bright, 0, (l - 3.4) * k, 0, { parent: g, dirt: 0 }); m.rotation.y = i * Math.PI / 2 + 0.4 + R.f * 0.4; m.rotation.order = 'YXZ'; }
    for (let i = 0; i < 3; i++) { const b = new THREE.BoxGeometry((r - 2.6) * k, 0.03, 1.4 * k); b.translate((r - 2.6) / 2 * k, 0, 0); const m = L.mesh(b, o.duct || gun, 0, (-l + 2) * k, 0, { parent: g, dirt: 0 }); m.rotation.y = i * Math.PI * 2 / 3; }
  }
  // the bar of lamps across the nose
  function lampBar(x, h, ys, r, half) {
    tube([[x - 5, h, -half], [x - 5, h, half]], 2.6, tubeM); let i = 0; const order = ys.map((y, j) => [y, j]);
    for (const [y] of order) { lamp(x + 2, h, y, r, { pitch: -9, yaw: y * 0.12, len: 1.5, body: gun, rim: orange, guard: false, fins: false, main: Math.abs(y) === 36, k: 0.6 }); L.box(4 * k, 0.1, 7 * k, gun, (x - 5) * k, h - 0.05, y * k, O({ dirt: 0 })); i++; }
  }
  function floatWarbot() {
    tracks();
    // the wedge hull, bare, low between the tanks
    ext(poly([[104, 0], [70, -44], [-88, -44], [-100, -34], [-100, 34], [-88, 44], [70, 44]]), 0.34, 0.66, armor, { bevel: 0.08 }); ext(poly([[98, 0], [68, -37], [30, -37], [30, 37], [68, 37]]), 1.0, 0.06, top, { bevel: 0.03 }); grime(0, -44, 100, 88, 1.07, 0.6, 41);
    ext(poly([[86, -14], [92, -6], [92, 6], [86, 14], [81, 12], [85, 4], [85, -4], [81, -12]]), 1.05, 0.12, eye(TEAM, 1.0, 0.22), { bevel: 0.01, cast: false });
    for (const s of [-1, 1]) {
      ballast(-88, 74, s * 59, 1.14, 12.6, [-70, -4, 58], [[-64, -10], [2, 52]]);
      for (const x of [-70, -4, 58]) rect(x - 3, s * 47 - 4, 6, 8, 0.7, 0.5, gun, { dirt: 0 });
      // the float: a front block and a rear block a side, split round the gun and the turret
      float([[-10, s * 13], [66, s * 13], [84, s * 19], [66, s * 43], [-10, s * 43]].slice(0), 1.0, 0.66, 5, { bolts: [[2, s * 38], [58, s * 34], [58, s * 19]] });
      float([[-98, s * 3], [-14, s * 3], [-14, s * 43], [-88, s * 43], [-98, s * 34]], 1.0, 0.66, 5, { bolts: [[-20, s * 38], [-92, s * 8]] });
      thruster(-78, 1.55, s * 24, 13.5, 12, true, { lip: tubeM });                        // lift thrusters, sunk in the rear block
      thruster(-96, 1.2, s * 24, 12.5, 13, false, { duct: foam, lip: gun, tip: 0.62, yaw: -s * 0.25 });                 // main thrusters at the tail
      strip(-10, s * 28, 60, s * 28, 9, 1.665, 0.02, rubber);                                 // a tread strip
      // the tube frame: a rail outside each tank, posts at its ends, tied to plates on the foam
      tube([[-98, 0.62, s * 74], [-98, 1.74, s * 74], [84, 1.74, s * 74], [93, 0.66, s * 74]], 2.5, tubeM, { bend: 10, n: 96 });
      for (const x of [-37, 17]) { tube([[x, 1.74, s * 74], [x, 1.74, s * 40]], 2.0, tubeM); ext(rr(x - 5, s * 39 - 5, 10, 10, 2), 1.64, 0.07, gun, { bevel: 0.02 }); bolts([[x - 3, 1.7, s * 36], [x + 3, 1.7, s * 36], [x - 3, 1.7, s * 42], [x + 3, 1.7, s * 42]], 0.9, bright); L.sphere(2.7 * k, tubeM, x * k, 1.74, s * 74 * k, O({ dirt: 0 })); }
    }
    tube([[-90, 1.74, -74], [-90, 1.74, 74]], 2.2, tubeM); tube([[-98, 0.66, -74], [-98, 0.66, 74]], 2.2, tubeM); for (const s of [-1, 1]) for (const [x, h] of [[-90, 1.74], [-98, 0.64], [93, 0.66]]) L.sphere(3 * k, tubeM, x * k, h, s * 74 * k, O({ dirt: 0 })); tube([[93, 0.66, -74], [113, 0.66, -32], [113, 0.66, 32], [93, 0.66, 74]], 2.6, tubeM, { bend: 12 });
    // the turret on top of the foam, its rail gun with two float collars
    const h0 = 1.6; ext(poly([[24, -18], [10, -34], [-46, -34], [-56, -22], [-56, 22], [-46, 34], [10, 34], [24, 18]]), h0, 0.42, top, { bevel: 0.08 }); ext(rr(-44, -24, 50, 48, 8), h0 + 0.41, 0.06, roof, { bevel: 0.02 }); grime(-50, -32, 70, 64, h0 + 0.48, 0.6, 12);
    disc(-20, 14, 8, h0 + 0.47, 0.06, gun); wheel(-20, 14, h0 + 0.6, 5.4, steel); L.hoop(8 * k, 0.025, steel, -20 * k, h0 + 0.52, 14 * k, O()); scanner(-36, -12, h0 + 0.46); fittings(h0 + 0.42);
    const gh = h0 + 0.24; ext(rr(12, -16, 23, 32, 4), h0 + 0.04, 0.42, gun, { bevel: 0.07 }); for (const y of [-9, 0, 9]) rect(16, y - 1.5, 14, 3, h0 + 0.46, 0.03, seam, { dirt: 0 });
    for (const s of [-1, 1]) ext(rr(34, s * 4.2 - 2, 95, 4, 1), gh - 0.14, 0.28, steel, { bevel: 0.02, dirt: 0 }); xturn([[34, 2.6], [128, 2.6]], gh, 0, gun);
    for (const x of [48, 62, 76, 90, 104]) coilRing(x, 8.0, 2.0, gh);
    for (const x of [38, 110]) { xturn([[x, 8], [x + 0.8, 12], [x + 2.4, 13.4], [x + 11, 13.4], [x + 12.6, 12], [x + 13.4, 8]].map(([a, b]) => [a - 0, b]), gh + 0.04, 0, foam); xring(x + 5.6, 2.2, 13.9, gh + 0.04, 0, gun); }
    xturn([[126, 4], [127, 8.6], [128, 10], [133.4, 10], [134.6, 9], [134.6, 7.4], [132, 7]], gh, 0, gun); xturn([[132.4, 7.4], [134.4, 6.4], [135.6, 3.6], [136, 0]], gh, 0, eye(TEAM, 1.4, 0.55), { cast: false });
    lampBar(92, 1.5, [-52, -36, -20, 20, 36, 52], 7.4, 61); for (const s of [-1, 1]) tube([[87, 1.5, s * 60], [80, 1.74, s * 74]], 2.4, tubeM);
    // the tether: a coil of cable on the tail
    for (let i = 0; i < 3; i++) L.hoop((6.5 - i * 0.2) * k, 1.5 * k, orange, -64 * k, h0 + 0.1 + i * 0.09, 0, O());
    tail(-104, [-44, 36], 0.6); stop(-102, -12, 0.75); stop(-102, 5, 0.75);
    seal(-78, 1.7, 24); seal(-108, 1.1, -26); seal(74, 1.2, 60); seal(-20, 1.66, 44);
  }
  function floatHauler() {
    for (const x of [-79, -27, 71]) for (const z of [-59, 59]) tyre(x, z, 22, 30, { y0: -0.78 });
    ext(poly([[108, -30], [100, -48], [-102, -50], [-110, -42], [-110, 42], [-102, 50], [100, 48], [108, 30]]), 0.5, 0.52, armor, { bevel: 0.08 });
    bed();
    for (const s of [-1, 1]) {
      ballast(-104, 98, s * 60, 1.12, 11.6, [-70, -20, 30, 78], [[-64, -26], [36, 72]]);
      float([[-102, s * 42.5], [38, s * 42.5], [38, s * 50.5], [-102, s * 50.5]], 1.04, 0.36, 3, { inset: 2.6 }); for (const x of [-70, -20]) rect(x - 2.5, s * 47 - 5, 5, 10, 1.4, 0.04, gun, { dirt: 0 });
      thruster(-108, 1.0, s * 26, 11.5, 12, false, { duct: foam, lip: gun, tip: 0.62, yaw: -s * 0.2 });
      tube([[-106, 0.62, s * 71], [-106, 1.5, s * 71], [92, 1.5, s * 71], [100, 0.7, s * 71]], 2.5, tubeM, { bend: 9, n: 90 }); for (const x of [-70, -20, 30, 78]) tube([[x, 1.5, s * 71], [x, 1.36, s * 50]], 1.9, tubeM);
      tube([[-104, 0.66, s * 71], [100, 0.66, s * 71]], 2.0, tubeM);
    }
    tube([[-98, 1.5, -71], [-98, 1.5, 71]], 2.2, tubeM); for (const s of [-1, 1]) for (const [x, h] of [[-98, 1.5], [-106, 0.64], [100, 0.66]]) L.sphere(3 * k, tubeM, x * k, h, s * 71 * k, O({ dirt: 0 })); tube([[100, 0.66, -71], [117, 0.66, -34], [117, 0.66, 34], [100, 0.66, 71]], 2.6, tubeM, { bend: 12 });
    ext(rr(38, -48, 8, 96, 2), 1.04, 0.8, top, { bevel: 0.03 });
    ext(poly([[106, -26], [96, -46], [50, -46], [46, -42], [46, 42], [50, 46], [96, 46], [106, 26]]), 1.0, 0.86, armor, { bevel: 0.1 });
    ext(poly([[103, -24], [95, -40], [88, -40], [88, 40], [95, 40], [103, 24]]), 1.85, 0.06, top, { bevel: 0.02 });
    // the float over the cab, its lift thruster in the middle
    for (const s of [-1, 1]) float([[49, s * 14], [86, s * 14], [89, s * 20], [84, s * 43], [49, s * 43]], 1.84, 0.5, 5, { bolts: [[56, s * 37], [79, s * 36], [56, s * 20]] }); float([[49, -12], [55, -12], [55, 12], [49, 12]], 1.84, 0.5, 2, { inset: 2 }); float([[81, -12], [87, -12], [87, 12], [81, 12]], 1.84, 0.5, 2, { inset: 2 });
    thruster(68, 2.18, 0, 13.5, 11, true, { lip: tubeM });
    ext(poly([[98, -20], [103, -8], [103, 8], [98, 20], [93, 18], [97, 6], [97, -6], [93, -18]]), 1.9, 0.1, eye(TEAM, 1.6, 0.42), { bevel: 0.01, cast: false });
    disc(74, 28, 4.5, 2.34, 0.1, dark); disc(74, 28, 3, 2.42, 0.05, M.emit('#ffb340', 0.7), { cast: false });
    lampBar(106, 1.62, [-52, -36, -20, 20, 36, 52], 7.2, 61); for (const s of [-1, 1]) tube([[101, 1.62, s * 60], [92, 1.5, s * 71]], 2.4, tubeM);
    tail(-113, [-49, 42], 0.6); stop(-110, -10, 1.0); stop(-110, 3, 1.0);
    seal(68, 2.3, 0); seal(-110, 1.0, 26); seal(80, 1.2, 60);
  }

  // ================================================================================================ build
  ({ a: { warbot: hardWarbot, hauler: hardHauler }, b: { warbot: army(K).warbot, hauler: workers(K).hauler }, c: { warbot: floatWarbot, hauler: floatHauler } })[v][who]();
  const sc = L.getScene(); sc.environment = waterEnv();
  if (HERO) stage(); else {
    light('#e2f1ef', 2.0, [-9, 10, -9], true); light('#35b9c8', 1.7, [9, 3.2, 10]); light('#5fd0e0', 0.6, [-14, 3, 2]); sc.add(new THREE.HemisphereLight('#7fb0ba', '#1c2a2c', 0.8));
    for (const l of lamps) L.pointLight('#d6fff2', 3.2 * l.k, l.p.x + 0.35, l.p.y + 0.5, l.p.z, 3.2);
  }
  reflect();

  // ================================================================================================ the hero shot
  function stage() {
    const rn = L.getRenderer(), root = L.getRoot();
    if (v === 'c') { root.updateMatrixWorld(true); const bb = new THREE.Box3(), ct = new THREE.Vector3(); root.traverse(o => { if (o.isMesh && (o.material === tubeM || bb.setFromObject(o).getCenter(ct).x > 2.7)) o.castShadow = false; }); }   // the thin rail's shadow, cast far off, made it look afloat
    const cam = new THREE.PerspectiveCamera(27, 1280 / 1124, 0.5, 200), az = (+(Q.get('az') || 50)) * Math.PI / 180, el = (+(Q.get('el') || (v === 'c' ? 25 : 21))) * Math.PI / 180, d = +(Q.get('d') || 21.5);
    const at = new THREE.Vector3(+(Q.get('ax') || 0.44), +(Q.get('ay') || 1.0), +(Q.get('atz') || 0.26)); cam.position.set(Math.cos(az) * Math.cos(el) * d, Math.sin(el) * d, Math.sin(az) * Math.cos(el) * d).add(at); cam.lookAt(at); cam.updateProjectionMatrix(); cam.updateMatrixWorld(true); L.useCamera(cam);
    sc.fog = new THREE.Fog('#000000', d + 1, d + 14); sc.fog.color.setRGB(0.00006, 0.0011, 0.0015);   // (the fog is mixed in after the picture is encoded: a deep blue-green)
    light('#d3ebec', 2.1, [-9, 12, -8], true); light('#35b8c6', 1.6, [-10, 4, 9]); light('#2a9fb4', 1.1, [4, 5, -14]); light('#a9d6da', 1.2, [5, 3.4, 14]); sc.add(new THREE.HemisphereLight('#3f8da0', '#141c1c', 0.75));
    // the sea bed: soft dunes, sand ripples, the ruts of its own tracks behind it
    const hash = (x, y) => { const s = Math.sin(x * 127.1 + y * 311.7) * 43758.5453; return s - Math.floor(s); }, sm = t => t * t * (3 - 2 * t);
    const noise = (x, y) => { const i = Math.floor(x), j = Math.floor(y), u = sm(x - i), w = sm(y - j); return (hash(i, j) * (1 - u) + hash(i + 1, j) * u) * (1 - w) + (hash(i, j + 1) * (1 - u) + hash(i + 1, j + 1) * u) * w; };
    const bedH = (x, z) => { const n = noise(x * 0.28 + 9, z * 0.28 + 4), n2 = noise(x * 1.3, z * 1.3), near = Math.min(1, Math.max(0, (Math.hypot(x * 0.75, z) - 3.6) / 3.5)); let h = (n - 0.45) * 0.75 * near + (n2 - 0.5) * 0.09;
      h += 0.055 * Math.sin((x * 0.42 + z) * 5.2 + n * 9 + n2 * 1.3) * (0.35 + 0.65 * near) * sm(Math.min(1, noise(x * 0.4 + 30, z * 0.4) * 1.5));
      const E = v === 'b' ? 0.80 : 0.60, X0 = v === 'b' ? -3.6 : -3.3, X1 = v === 'b' ? 3.45 : 3.3; // it stands IN the sand: pressed under the tracks, squeezed up along their edges
      for (const s of [-1, 1]) { const q = Math.abs(z - s * 2.34), on = sm(Math.min(1, Math.max(0, (X1 + 0.12 - x) / 0.3))), back = sm(Math.min(1, Math.max(0, (X0 + 0.1 - x) / 0.4)));
        if (on > 0 && q < E + 0.06) { const e = on * sm(Math.min(1, (E + 0.06 - q) / 0.12)), fl = 0.13 * (1 - back) + back * (-0.03 + 0.04 * Math.sign(Math.sin(x * 12))); h = h * (1 - e) + e * fl; }
        const dz = q - E - 0.08, dx = Math.max(0, x - X1 - 0.02), t = dz > 0 || dx > 0 ? Math.hypot(Math.max(0, dz), dx) : 0; if (q > E - 0.05 || dx > 0) h += (0.17 - 0.05 * back) * (dx > 0 && q < E ? 0.8 : 1) * Math.exp(-((t / 0.26) ** 2)) * (0.75 + 0.5 * noise(x * 3.1, z * 3.1)); }
      return h; };
    const pg = new THREE.PlaneGeometry(64, 60, 800, 750); pg.rotateX(-Math.PI / 2); const pp = pg.attributes.position; for (let i = 0; i < pp.count; i++) { const o = a => a + Math.sign(a) * Math.max(0, Math.abs(a) - 17) ** 2 * 0.7; pp.setX(i, o(pp.getX(i))); pp.setZ(i, o(pp.getZ(i))); } for (let i = 0; i < pp.count; i++) pp.setY(i, bedH(pp.getX(i), pp.getZ(i)) - 0.02); const pu = pg.attributes.uv; for (let i = 0; i < pu.count; i++) pu.setXY(i, pp.getX(i) / 5, pp.getZ(i) / 5); pg.computeVertexNormals(); { const cl = new Float32Array(pp.count * 3), Zo = 2.34 + (v === 'b' ? 0.80 : 0.60); for (let i = 0; i < pp.count; i++) { const x = pp.getX(i), z = pp.getZ(i), dx = Math.max(0, Math.abs(x) - 3.35), dz = Math.max(0, Math.abs(z) - Zo), q = 1 - 0.72 * Math.exp(-Math.hypot(dx, dz) / 0.42); cl[i * 3] = cl[i * 3 + 1] = cl[i * 3 + 2] = q; } pg.setAttribute('color', new THREE.BufferAttribute(cl, 3)); }
    const sand = L.canvasTex(1024, (g, n) => { g.fillStyle = '#8b9086'; g.fillRect(0, 0, n, n); L.blotches(g, n, 200, 10, 120, 0.1); L.blotches(g, n, 160, 8, 90, 0.09, '255,255,240'); L.speckle(g, n, 60000, 0.34); for (let i = 0; i < 260; i++) { g.fillStyle = `rgba(${L.rnd() < 0.5 ? '30,34,34' : '190,196,180'},${L.R(0.3, 0.8)})`; g.beginPath(); g.ellipse(L.rnd() * n, L.rnd() * n, L.R(1, 4), L.R(1, 3), L.R(0, 3), 0, 7); g.fill(); } });
    const sm0 = new THREE.MeshStandardMaterial({ map: sand, bumpMap: sand, bumpScale: 1.4, roughness: 0.95, metalness: 0, color: '#5c6c6c', vertexColors: true }); sm0.userData.e = 0.12; const bedMesh = new THREE.Mesh(pg, sm0); bedMesh.receiveShadow = true; bedMesh.userData.decal = false; root.add(bedMesh);
    // stones, half sunk
    const stone = surf('stone', { hex: '#5d6663', rough: 0.9, metal: 0, e: 0.1, bump: 3, blot: 0.2 });
    for (const [x, z, r] of [[-7.5, -4.6, 0.9], [-8.4, -3.6, 0.45], [6.4, -5.2, 1.2], [7.6, -4.6, 0.5], [3.2, -7.8, 0.6], [2.6, 5.4, 0.3], [3.4, 5.9, 0.16], [-4.4, 5.2, 0.42], [-5.1, 4.8, 0.2], [9.4, 0.8, 0.34], [-2, -9, 1.4], [8.4, 3.2, 0.2], [-12, 1.5, 0.7]]) {
      const g = new THREE.IcosahedronGeometry(r, 4), p = g.attributes.position; for (let i = 0; i < p.count; i++) { const a = p.getX(i), b = p.getY(i), c = p.getZ(i), w = 0.72 + 0.5 * noise(a / r * 1.3 + x, c / r * 1.3 + b / r + z); p.setXYZ(i, a * w * 1.15, b * w * 0.62, c * w); } g.computeVertexNormals(); L.mesh(g, stone, x, bedH(x, z) + r * 0.12, z, { dirt: 0.2 }); }
    // the lamps' light on the ground and on the nose
    const own = lamps.length > 2 ? 0.45 : 1;
    lamps.forEach((l, i) => { const s = new THREE.SpotLight('#c4f7ea', 92 * own * l.k ** 0.3, 30, 0.33, 0.85, 0.95); s.position.copy(l.p); s.target.position.copy(l.p).addScaledVector(l.d, 6).add(new THREE.Vector3(0, -0.55, 0)); if (i < 4) { s.castShadow = true; s.shadow.mapSize.set(1024, 1024); s.shadow.bias = -0.001; s.shadow.camera.near = 0.2; s.shadow.radius = 3; } sc.add(s, s.target); L.pointLight('#d6fff2', 1.1 * l.k, l.p.x + 0.5, l.p.y + 0.35, l.p.z, 3.5); });
    // silt boiling up behind the tracks: soft cards facing the camera
    const puff = L.canvasTex(256, (g, n) => { g.clearRect(0, 0, n, n); for (let i = 0; i < 90; i++) { const a = L.rnd() * 6.28, r = L.rnd() ** 0.7 * n * 0.3, x = n / 2 + Math.cos(a) * r, y = n / 2 + Math.sin(a) * r, w = L.R(12, 46); const q = g.createRadialGradient(x, y, 0, x, y, w); q.addColorStop(0, `rgba(255,255,255,${L.R(0.05, 0.16)})`); q.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = q; g.fillRect(x - w, y - w, 2 * w, 2 * w); } });
    for (let i = 0; i < 46; i++) { const s = i % 2 ? 1 : -1, t = L.rnd(), x = -4.1 - t * 6.5, z = s * 2.34 + L.R(-0.7, 0.7) * (0.6 + t), w = 0.9 + t * 2.6 + L.rnd(), m = new THREE.Mesh(new THREE.PlaneGeometry(w * 1.5, w), new THREE.MeshBasicMaterial({ map: puff, color: new THREE.Color('#7fa3a0').multiplyScalar(0.62 - 0.3 * t), transparent: true, opacity: 0.8 * (1 - t * 0.55), depthWrite: false, fog: true })); m.position.set(x, 0.2 + w * 0.22 + t * L.rnd() * 0.8, z); m.quaternion.copy(cam.quaternion); m.rotateZ(L.R(-0.6, 0.6)); m.renderOrder = 3; m.userData.decal = true; root.add(m); }
    // bubbles climbing from the seals
    const bm = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, vertexShader: 'varying vec3 n; varying vec3 vd; void main(){ vec4 w=modelMatrix*vec4(position,1.); n=normalize(mat3(modelMatrix)*normal); vd=normalize(cameraPosition-w.xyz); gl_Position=projectionMatrix*viewMatrix*w; }', fragmentShader: 'varying vec3 n; varying vec3 vd; void main(){ vec3 N=normalize(n),V=normalize(vd); float f=pow(1.-max(dot(N,V),0.),2.); vec3 r=reflect(-V,N); float s=smoothstep(.9,.97,dot(r,normalize(vec3(-.45,.8,-.1)))); float u=smoothstep(.75,1.,dot(r,normalize(vec3(.6,-.6,.4)))); gl_FragColor=vec4(vec3(.45,.86,.92)*(.35+f)+vec3(1.)*s,clamp(.07+f*.75+s*.9+u*.3,0.,.95)); }' });
    seals.forEach((p, i) => { const n = 13; for (let j = 0; j < n; j++) { const t = (j + L.rnd()) / n, r = (0.026 + 0.075 * L.rnd() ** 2.2) * (0.7 + t * 0.7), m = new THREE.Mesh(new THREE.SphereGeometry(r, 16, 12), bm); m.position.set(p.x + L.R(-0.12, 0.12) + Math.sin(t * 9 + i) * 0.12 * t - 0.5 * t * t, p.y + 0.1 + t * t * 0.6 + t * 3.4, p.z + L.R(-0.12, 0.12) * (1 + 2 * t)); m.scale.y = 0.86; m.renderOrder = 8; m.userData.decal = true; root.add(m); } });
    // the beams: light scattered by the water, marched through the depth of the picture
    const W = config.w, H = config.h, rt = new THREE.WebGLRenderTarget(W, H, { depthTexture: new THREE.DepthTexture(W, H, THREE.FloatType) }), hid = []; root.traverse(o => { if (o.isMesh && o.material.transparent) { hid.push(o); o.visible = false; } });
    rn.setRenderTarget(rt); const sh = rn.shadowMap.enabled; rn.shadowMap.enabled = false; sc.overrideMaterial = new THREE.MeshBasicMaterial(); rn.render(sc, cam); sc.overrideMaterial = null; rn.setRenderTarget(null); rn.shadowMap.enabled = sh; hid.forEach(o => (o.visible = true));
    const n = lamps.length, qm = new THREE.ShaderMaterial({ transparent: true, depthTest: false, depthWrite: false, blending: THREE.AdditiveBlending, defines: { NL: n },
      uniforms: { tD: { value: rt.depthTexture }, iv: { value: new THREE.Matrix4().multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse).invert() }, cp: { value: cam.position.clone() }, lp: { value: lamps.map(l => l.p) }, ld: { value: lamps.map(l => l.d.clone().add(new THREE.Vector3(0, -0.03, 0)).normalize()) }, pw: { value: own * +(Q.get('beam') || 1) } },
      vertexShader: 'varying vec2 u; void main(){ u=position.xy*.5+.5; gl_Position=vec4(position.xy,0.,1.); }',
      fragmentShader: `varying vec2 u; uniform sampler2D tD; uniform mat4 iv; uniform vec3 cp; uniform vec3 lp[NL]; uniform vec3 ld[NL]; uniform float pw;
        float h1(vec2 p){ return fract(52.9829189*fract(dot(p,vec2(.06711056,.00583715)))); }
        void main(){ float z=texture2D(tD,u).x; vec4 w=iv*vec4(u*2.-1.,z*2.-1.,1.); vec3 e=w.xyz/w.w; vec3 r=e-cp; float len=min(length(r),44.); r=normalize(r); float t0=9.; float dt=(len-t0)/44.; float t=t0+dt*h1(gl_FragCoord.xy); vec3 c=vec3(0.);
          if(dt>0.) for(int s=0;s<44;s++){ vec3 p=cp+r*t; for(int i=0;i<NL;i++){ vec3 q=p-lp[i]; float d=length(q); vec3 qd=q/max(d,1e-3); float a=dot(qd,ld[i]); float cone=smoothstep(.958,.992,a);
              vec3 sd=normalize(cross(ld[i],vec3(0.,1.,0.))); float an=atan(dot(qd,sd),dot(qd,cross(sd,ld[i]))); cone*=.86+.14*sin(an*7.+float(i)*2.)*sin(an*13.+1.);
              float I=1.9*cone*exp(-d*.13)/(.6+d*.42+d*d*.012)+.42*exp(-d*3.6); c+=I*exp(-vec3(.30,.055,.075)*(d+.25*max(0.,t-14.)))*dt; } t+=dt; }
          c*=vec3(.58,1.0,.98)*.85*pw; c=1.-exp(-c); gl_FragColor=vec4(c,1.); }` });
    const qd = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), qm); qd.frustumCulled = false; qd.renderOrder = 100; qd.userData.decal = true; root.add(qd);
  }
}
