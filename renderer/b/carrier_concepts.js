// Troop Carrier (BOTS.carrier), three design directions for the owner to choose from (not installed). The Lancer
// vehicle line (lancertruck.js: gunmetal armour, the glowing sensor-slit eye, white LED bars, amber beacon, team light
// strips) on a six-wheeled troop vehicle that seats eight army robots. Top-down, orthographic, facing +x, no ground and
// no shadow, 10 world units across the frame (256 px after compose), the vehicle about 7.8 long; coordinates in robkit
// px (1 px = 1/25.6 unit), x forward, y across (= world z).
//   ?v=a   "Bastion": a one-piece sloped APC hull, eight round roof hatches (shut, an amber rider lamp each; empty, open)
//   ?v=b   "Drover": a Lancer cab and a covered troop bay with side benches (canopy shut when loaded, bare hoops when empty)
//   ?v=c   "Rhino": a heavier six-wheel MRAP, bonnet and bull bar, a tall V-hulled crew capsule, a spotlight bar,
//          eight roof ports (riders' heads up through them when loaded, shut when empty)
//   ?load=0|1   empty / riders aboard (default 1)
//   ?f=k        driving frame k (0..3): the tyres roll a quarter tread block a frame
//   ?part=      truck (default) | brake (the lit brake lenses alone)
//   ?view=hero  a 3/4 perspective presentation view (1024 render), the same model
// Marks: seat0..seat7 (where the game could draw each rider's lamp), nose, tail.
import { lancer } from './lancertruck.js';
const Q = new URLSearchParams(location.search);
const HERO = Q.get('view') === 'hero';
export const config = { pad: false, size: HERO ? 1024 : 512 };

export default function (L) {
  const { M, TEAM, THREE } = L;
  const v = Q.get('v') || 'a', load = +(Q.get('load') ?? 1), part = Q.get('part') || 'truck';
  L.seed(727);
  const V = lancer(L), { R, k, m, mir } = V, { rect, rr, poly, ext, disc, strip, tyre, grime, hazard, beamL, eye, G } = R;
  const haz = hazard('#f0a030'), rider = M.emit('#ffb347', 1.9), riderOff = M.plain('#3b2a18', 0.5, 0.2);
  const seatM = M.plain('#3a3630', 0.85, 0.1), seatTop = M.plain('#7a6a52', 0.9, 0.05), headM = M.plain('#8a929a', 0.4, 0.6);
  const glass = M.plain('#121a22', 0.15, 0.6);
  const seats = [];

  // a sloped solid: the outline `bot` at height h0 lofted to the outline `top` at h1 (same vertex count), capped on top
  function loft(bot, top, h0, h1, mat, o = {}) {
    const n = bot.length, P = [];
    const B = bot.map(([x, y]) => new THREE.Vector3(x * k, h0, y * k)), T = top.map(([x, y]) => new THREE.Vector3(x * k, h1, y * k));
    const cx = T.reduce((a, p) => a + p.x, 0) / n, cz = T.reduce((a, p) => a + p.z, 0) / n;
    const tri = (a, b, c, out) => {
      const nr = new THREE.Vector3().subVectors(b, a).cross(new THREE.Vector3().subVectors(c, a));
      if (nr.dot(out) < 0) P.push(a, c, b); else P.push(a, b, c);
    };
    for (let i = 0; i < n; i++) {
      const j = (i + 1) % n, out = new THREE.Vector3((B[i].x + B[j].x) / 2 - cx, 0, (B[i].z + B[j].z) / 2 - cz);
      tri(B[i], B[j], T[j], out); tri(B[i], T[j], T[i], out);
    }
    for (const [a, b, c] of THREE.ShapeUtils.triangulateShape(top.map(([x, y]) => new THREE.Vector2(x, y)), [])) tri(T[a], T[b], T[c], new THREE.Vector3(0, 1, 0));
    const geo = new THREE.BufferGeometry().setFromPoints(P), pos = geo.attributes.position, uv = new Float32Array(pos.count * 2);
    for (let i = 0; i < pos.count; i++) { uv[2 * i] = pos.getX(i) / 2; uv[2 * i + 1] = pos.getZ(i) / 2 + pos.getY(i) * 0.25; }
    geo.setAttribute('uv', new THREE.BufferAttribute(uv, 2)); geo.computeVertexNormals();
    return L.mesh(geo, mat, 0, 0, 0, R.O(Object.assign({ dirt: 0.25, dirtH: 1.2 }, o)));
  }
  // an LED bar on a nose chamfer from (ax, ay) to (bx, by), nudged out so it sits on the face
  function led(ax, ay, bx, by, y0, h = 0.2, w = 3.4) {
    const dx = bx - ax, dy = by - ay, len = Math.hypot(dx, dy), s = Math.sign(ay + by) || 1;
    const nx = Math.abs(dy) / len, ny = s * Math.abs(dx) / len;
    strip(ax + dx * 0.15 + nx, ay + dy * 0.15 + ny, ax + dx * 0.85 + nx, ay + dy * 0.85 + ny, w, y0, h, m.lamp, { cast: false });
  }
  // the Lancer sensor-slit eye, a glowing bracket pointing forward, its tip at x
  function slit(x, y0, w = 15) {
    ext(poly([[x - 6, -w], [x, -5], [x, 5], [x - 6, w], [x - 10.5, w - 2], [x - 5, 4], [x - 5, -4], [x - 10.5, -w + 2]]), y0, 0.1, eye(TEAM, 1.3, 0.32), { bevel: 0.01, cast: false });
  }
  // a rider: an army robot's domed head with its team sensor eye, looking forward
  function head(x, y, yb) {
    ext(rr(x - 5, y - 6.5, 10, 13, 3), yb - 0.1, 0.2, M.plain('#2a2e33', 0.6, 0.5), { bevel: 0.03, dirt: 0 });   // shoulders
    L.cyl(5.8 * k, 0.12, M.plain('#1d2024', 0.7, 0.4), x * k, yb + 0.08, y * k, R.O({ dirt: 0 }));
    L.sphere(5.8 * k, headM, x * k, yb + 0.2, y * k, R.O({ dome: true, dirt: 0 }));
    L.box(2.8 * k, 0.08, 7.5 * k, eye(TEAM, 2.6, 0.6), (x + 3.6) * k, yb + 0.25, y * k, R.O({ dirt: 0, cast: false }));
  }
  const seat = (i, x, y, yb) => { seats.push([x, y]); L.mark('seat' + i, x * k, yb, y * k, G); };
  const mud = (x, y, w, h, y0, s) => grime(x, y, w, h, y0, 1.2, s);

  // ======================================================================== A: Bastion, a sloped-hull APC
  function bastion() {
    for (const x of [58, 4, -50]) for (const s of [-1, 1]) tyre(x, s * 37, 15.5, 15, { blocks: 16 });
    rect(-96, -24, 192, 48, 0.3, 0.5, m.dark, { dirt: 0 });
    // lower hull over the inner half of the wheels; a team light strip along its shoulder
    ext(poly([[101, -15], [85, -41], [-91, -41], [-99, -34], [-99, 34], [-91, 41], [85, 41], [101, 15]]), 0.5, 0.56, m.armor, { bevel: 0.06 });
    for (const s of [-1, 1]) {
      strip(-86, s * 40, 78, s * 40, 3, 1.06, 0.02, m.glow);
      for (const x of [31, -23]) strip(x, s * 39.5, x, s * 41, 1.5, 1.07, 0.01, m.seam);
    }
    // the upper hull: sloped sides and a long glacis, lofted
    const hb = [[99, -13], [83, -38.5], [-89, -38.5], [-97, -32], [-97, 32], [-89, 38.5], [83, 38.5], [99, 13]];
    const ht = [[60, -9], [49, -28], [-83, -28], [-90, -23], [-90, 23], [-83, 28], [49, 28], [60, 9]];
    loft(hb, ht, 1.05, 1.86, m.armor);
    ext(poly([[56, -8], [46, -25.5], [-80, -25.5], [-86, -21], [-86, 21], [-80, 25.5], [46, 25.5], [56, 8]]), 1.85, 0.06, m.roof, { bevel: 0.02 });
    const yr = 1.92;
    grime(-86, -26, 142, 52, yr + 0.005, 0.7, 31);
    mud(-97, -41, 198, 82, 1.07, 7);
    // the glacis: the sensor slit across its brow, LED bars on the nose chamfers, a dozer-lip of hazard band
    slit(60, 1.83, 13);
    for (const s of [-1, 1]) led(101, s * 15, 85, s * 41, 0.62, 0.28);
    ext(rr(99.5, -12, 2.5, 24, 1), 0.55, 0.4, haz, { bevel: 0.01 });
    // smoke dischargers on the glacis cheeks (three tubes a side, angled out)
    for (const s of [-1, 1]) for (const i of [0, 1, 2]) L.hcyl(1.9 * k, 7 * k, M.plain('#25292d', 0.5, 0.6), (68 - i * 5) * k, 1.62 - i * 0.04, s * (26 + i * 1.5) * k, R.O({ axis: 'x', seg: 12, dirt: 0 }));
    // roof: the spine in team light, eight troop hatches in two rows, the driver's hatch and engine grille ahead
    strip(-82, 0, 30, 0, 3, yr, 0.02, m.glow);
    V.hatch(37, -13, 7, yr);
    for (const [x, y] of [[33, -22], [41, -22], [45, -15]]) rect(x - 1.5, y - 1.5, 3, 3, yr, 0.1, m.black, { dirt: 0 });   // periscopes
    rect(24, 5, 22, 17, yr, 0.04, m.dark, { dirt: 0 });
    L.box(20 * k, 0.03, 15 * k, M.grille('#3d4247'), 35 * k, yr + 0.04, 13.5 * k, R.O({ dirt: 0, ry: Math.PI / 2 }));
    let i = 0;
    for (const x of [-72, -48, -24, 0]) for (const s of [-1, 1]) {
      const y = s * 13.5;
      if (load) {
        disc(x, y, 8.2, yr, 0.06, M.plain('#2d3236', 0.55, 0.5));
        L.hoop(8.2 * k, 0.022, m.steel, x * k, yr + 0.06, y * k, R.O());
        rect(x - 1.2, y - 7, 2.4, 14, yr + 0.06, 0.03, m.seam, { dirt: 0, cast: false });               // the lid's hinge bar
        disc(x, y + s * 3.5, 2.4, yr + 0.07, 0.05, i < 8 ? rider : riderOff, { cast: false });           // the rider's lamp
      } else {
        disc(x, y, 8.2, yr, 0.03, m.steel);
        disc(x, y, 6.8, yr - 0.32, 0.38, m.black, { cast: false });                                      // the open hole
        disc(x - 1.5, y, 4.4, yr - 0.3, 0.1, seatTop, { cast: false });                                  // the seat below
        // the lid swung up and back on its outboard hinge
        const lg = L.group(x * k, yr + 0.06, (y + s * 8.2) * k, 0, G); lg.rotation.x = s * 1.75;
        const lid = new THREE.CylinderGeometry(8 * k, 8 * k, 0.05, 28); lid.translate(0, 0.025, -s * 8 * k);
        L.mesh(lid, M.plain('#2d3236', 0.55, 0.5), 0, 0, 0, { parent: lg, dirt: 0 });
      }
      seat(i++, x, y + s * 3.5, yr + 0.1);
    }
    V.beacon(-80, 19, yr); V.mast(-78, -16, yr);
    L.cyl(0.03, 1.3, M.plain('#15171a', 0.6, 0.5), -86 * k, yr, 22 * k, R.O({ dirt: 0 }));                   // whip antenna
    // tail: a ramp door with a hazard band, brake lenses and team corner lights
    ext(rr(-103, -22, 5, 44, 1.5), 0.42, 0.62, m.top, { bevel: 0.04 });
    ext(rr(-103.5, -20, 2, 40, 1), 1.0, 0.04, haz, { bevel: 0.01 });
    for (const s of [-1, 1]) { V.brake(-101, s * 30 - 3, 4, 6, 0.95); rect(-100.5, s * 37.5 - 2.5, 3, 5, 0.6, 0.42, m.glow, { dirt: 0, cast: false }); }
    return [101, -103];
  }

  // ======================================================================== B: Drover, cab and covered troop bay
  function drover() {
    for (const x of [72, -38, -70]) for (const s of [-1, 1]) tyre(x, s * 38, 16, 16, { blocks: 16 });
    rect(-100, -22, 200, 44, 0.3, 0.45, m.dark, { dirt: 0 });
    // separate arched fenders over the inner half of each wheel (the tyres show, unlike the Freight Truck's skirts)
    for (const x of [72, -38, -70]) for (const s of [-1, 1]) {
      ext(rr(x - 19, s < 0 ? -39.5 : 29.5, 38, 10, 3), 1.0, 0.1, m.top, { bevel: 0.03 });
      strip(x - 15, s * 38, x + 15, s * 38, 2.2, 1.11, 0.02, m.glow);
    }
    // the bay: armoured tub, floor, benches down both sides facing in
    const yf = 1.2, yw = 1.98;
    ext(poly([[40, -37], [-98, -37], [-101, -34], [-101, 34], [-98, 37], [40, 37]]), 0.45, yf - 0.45, m.armor, { bevel: 0.06 });
    rect(-97, -31, 132, 62, yf, 0.03, M.paint('#32373d', { panelW: 96, panelH: 512 }), { dirt: 0 });
    for (let x = -90; x < 34; x += 10) rect(x, -10, 1.5, 20, yf + 0.03, 0.01, m.seam, { dirt: 0, cast: false });
    for (const s of [-1, 1]) {
      ext(rr(-101, s < 0 ? -38 : 32, 141, 6, 2), yf, yw - yf, m.top, { bevel: 0.03 });                        // side wall
      strip(-96, s * 35, 34, s * 35, 2.6, yw + 0.005, 0.02, m.glow);
      ext(rr(-94, s < 0 ? -32 : 21, 126, 11, 2), yf, 0.3, seatM, { bevel: 0.03 });                             // bench
    }
    ext(rr(34, -38, 6, 76, 2), yf, yw + 0.05 - yf, m.top, { bevel: 0.03 });                                     // front wall
    let i = 0;
    for (const x of [-79, -49, -19, 11]) for (const s of [-1, 1]) {
      const y = s * 26.5;
      if (!load) { ext(rr(x - 12, y - 4.5, 24, 9, 2.5), yf + 0.3, 0.08, seatTop, { bevel: 0.02 });                // a seat pad
        rect(x - 12, y + s * 4.6 - 1, 24, 2, yf + 0.3, 0.25, seatM, { dirt: 0 }); }                              // its back on the wall
      seat(i++, x, s * 34.5, load ? 2.5 : yw);
    }
    // tailgate (team stripe across it) and its step
    ext(rr(-104, -37, 4, 74, 1.5), 0.45, yw - 0.45, m.armor, { bevel: 0.03 });
    rect(-103.5, -30, 3, 60, yw, 0.02, M.paint(TEAM, { rivets: false }), { dirt: 0 });
    rect(-109, -12, 5, 24, 0.4, 0.06, m.steel, { dirt: 0 });
    for (const s of [-1, 1]) { V.brake(-104.8, s * 33 - 3, 4, 6, 0.6); rect(-104.5, s * 41 - 2.5, 3, 5, 0.6, 0.3, m.glow, { dirt: 0, cast: false }); }
    // the canopy: armoured slat cover on hoops; shut over the riders, folded away when empty
    const hoops = [-92, -62, -32, -2, 28];
    if (load) {
      const can = M.ribbed('#6d6858', { period: 24 });
      loft([[36, -34], [-98, -34], [-98, 34], [36, 34]], [[34, -24], [-96, -24], [-96, 24], [34, 24]], yw - 0.02, 2.42, can, { dirt: 0.15 });
      loft([[34, -24], [-96, -24], [-96, 24], [34, 24]], [[33, -10], [-95, -10], [-95, 10], [33, 10]], 2.41, 2.6, can, { dirt: 0.1 });
      grime(-96, -26, 130, 52, 2.61, 0.6, 13);
      strip(-92, 0, 30, 0, 4, 2.6, 0.02, M.paint(TEAM, { rivets: false }));                                       // the team spine
      for (const x of hoops) strip(x, -10, x, 10, 2, 2.6, 0.02, m.seam);
      for (const [x, y] of seats) disc(x, y > 0 ? 28 : -28, 2.3, 2.25, 0.05, rider, { cast: false });           // rider lamps
    } else {
      for (const x of hoops) {
        const P = [[-36, yw], [-26, 2.42], [-10, 2.6], [10, 2.6], [26, 2.42], [36, yw]].map(([y, h]) => [x * k, h, y * k]);
        for (let j = 0; j < P.length - 1; j++) beamL(P[j], P[j + 1], 0.07, 0.07, M.plain('#2b2f33', 0.45, 0.65), { dirt: 0 });
      }
      ext(rr(26, -36, 8, 72, 2), yw, 0.18, M.ribbed('#6d6858', { period: 8 }), { bevel: 0.03 });                 // the cover rolled up
    }
    mud(-101, -40, 141, 80, yw + 0.01, 5);
    // the cab
    const C = V.cab({ x0: 42, xf: 105, xc: 95, hw: 34, nf: 20, y0: 0.45, yt: 1.74, roof: [56, -22, 30, 44] });
    V.hatch(74, 10, 6.5, C.yu + 0.07); V.beacon(62, 18, C.yu + 0.07); V.mast(80, -13, C.yu + 0.07);
    V.stack(1.58, -1.66, 3.0);
    return [105, -109];
  }

  // ======================================================================== C: Rhino, a heavy six-wheel MRAP
  function rhino() {
    for (const x of [70, -36, -70]) for (const s of [-1, 1]) tyre(x, s * 40, 18.5, 17, { blocks: 14 });
    rect(-100, -20, 200, 40, 0.35, 0.5, m.dark, { dirt: 0 });
    // the V-hull under the capsule (seen in the 3/4 view between the wheels)
    loft([[50, -12], [-94, -12], [-94, 12], [50, 12]], [[52, -31], [-96, -31], [-96, 31], [52, 31]], 0.5, 1.15, m.armor, { dirt: 0.6 });
    // heavy fenders over the wheels with team strips; mud flaps
    for (const [x0, x1] of [[50, 90], [-92, -14]]) for (const s of [-1, 1]) {
      ext(rr(x0, s < 0 ? -50 : 34, x1 - x0, 16, 3), 1.12, 0.14, m.top, { bevel: 0.04 });
      strip(x0 + 4, s * 47, x1 - 4, s * 47, 2.4, 1.27, 0.02, m.glow);
    }
    // the bonnet: engine louvres, the sensor slit on its brow, LED bars, a bull bar
    const yb = 1.5;
    loft([[104, -24], [98, -31], [50, -32], [50, 32], [98, 31], [104, 24]], [[102, -21], [96, -27], [50, -28], [50, 28], [96, 27], [102, 21]], 0.6, yb, m.armor);
    for (let x = 62; x <= 86; x += 6) rect(x, -18, 3, 36, yb, 0.03, m.black, { dirt: 0, cast: false });
    slit(102, yb - 0.04, 13);
    for (const s of [-1, 1]) led(104, s * 24, 98, s * 31, 0.9, 0.3, 3.6);
    rect(106, -30, 4, 60, 0.55, 0.12, m.steel, { dirt: 0 });                                                       // bull bar
    for (const y of [-26, -9, 9, 26]) rect(103, y - 1.5, 7, 3, 0.55, 0.55, m.steel, { dirt: 0 });
    rect(106, -30, 4, 60, 1.0, 0.1, m.steel, { dirt: 0 });
    // the crew capsule: tall, a raked windscreen up front, chamfered roof edges
    const yt = 2.38;
    loft([[56, -36], [-96, -36], [-100, -32], [-100, 32], [-96, 36], [56, 36]], [[46, -36], [-96, -36], [-100, -32], [-100, 32], [-96, 36], [46, 36]], 1.12, 2.1, m.armor);
    loft([[46, -36], [-96, -36], [-100, -32], [-100, 32], [-96, 36], [46, 36]], [[42, -29], [-92, -29], [-96, -25], [-96, 25], [-92, 29], [42, 29]], 2.09, yt, m.top);
    beamL([55 * k, 1.36, 0], [47.5 * k, 2.06, 0], 64 * k, 0.04, glass, { dirt: 0, cast: false });                 // windscreen
    for (const s of [-1, 1]) strip(51, s * 12, 51, s * 12.5, 0.5, 1.3, 0.8, m.armor);
    const yr = yt + 0.005;
    grime(-96, -29, 138, 58, yr, 0.8, 19);
    mud(-100, -52, 205, 104, 1.28, 9);
    // the spotlight bar along the roof's front edge, and a spotlight on a pivot at each front corner
    rect(36, -26, 4, 52, yr, 0.1, m.dark, { dirt: 0 });
    for (const y of [-21, -7, 7, 21]) { rect(39, y - 4, 3, 8, yr + 0.02, 0.14, m.dark, { dirt: 0 }); rect(41.6, y - 3.2, 1.2, 6.4, yr + 0.04, 0.1, m.lamp, { dirt: 0, cast: false }); }
    for (const s of [-1, 1]) { disc(52, s * 33, 4, 1.4, 0.3, m.dark); rect(55, s * 33 - 3, 1.5, 6, 1.5, 0.2, m.lamp, { dirt: 0, cast: false }); }
    // roof: a team panel down the spine, eight roof ports in two rows (riders up through them when loaded)
    strip(-88, 0, 26, 0, 5, yr, 0.02, M.paint(TEAM, { rivets: false }));
    strip(-88, 0, 26, 0, 1.6, yr + 0.022, 0.01, m.glow);
    let i = 0;
    for (const x of [-80, -56, -32, -8]) for (const s of [-1, 1]) {
      const y = s * 16;
      ext(rr(x - 7.5, y - 7.5, 15, 15, 2), yr, 0.06, M.plain('#2d3236', 0.55, 0.5), { bevel: 0.015 });
      if (load) {
        disc(x, y, 6, yr + 0.02, 0.05, m.black, { cast: false });
        const lg = L.group(x * k, yr + 0.06, (y + s * 7.5) * k, 0, G); lg.rotation.x = s * 1.7;   // the lid swung up on its outboard hinge
        L.box(14 * k, 0.05, 14 * k, M.plain('#2d3236', 0.55, 0.5), 0, 0, -s * 7 * k, { parent: lg, dirt: 0 });
        head(x, y, yr);
      } else {
        for (const d of [-4, 4]) rect(x + d - 0.6, y - 6, 1.2, 12, yr + 0.06, 0.02, m.seam, { dirt: 0, cast: false });
        disc(x, y + s * 5.2, 1.6, yr + 0.06, 0.03, riderOff, { cast: false });
      }
      seat(i++, x, y, yr + 0.3);
    }
    V.beacon(-86, -22, yr); V.mast(-88, 20, yr);
    V.stack(1.86, 1.42, 3.1);
    // tail: the rear door with a step, hazard band, brake lenses, team corner lights
    ext(rr(-104, -18, 5, 36, 1.5), 1.1, 1.0, m.top, { bevel: 0.04 });
    ext(rr(-104.5, -16, 2, 32, 1), 2.12, 0.03, haz, { bevel: 0.01 });
    rect(-110, -14, 6, 28, 0.5, 0.06, m.steel, { dirt: 0 });
    for (const s of [-1, 1]) { V.brake(-102, s * 27 - 3, 4, 6, 1.4); rect(-101.5, s * 34 - 2, 3, 4, 1.6, 0.4, m.glow, { dirt: 0, cast: false }); }
    return [110, -110];
  }

  const [nose, tail] = ({ a: bastion, b: drover, c: rhino })[v]();
  L.mark('nose', nose * k, 1, 0, G); L.mark('tail', tail * k, 1, 0, G);

  if (HERO) {
    const cam = new THREE.PerspectiveCamera(24, 1, 0.5, 200), az = 0.95, el = 0.55, d = 24;
    cam.position.set(Math.sin(az) * Math.cos(el) * d, Math.sin(el) * d, Math.cos(az) * Math.cos(el) * d);
    cam.lookAt(0.2, 0.9, 0); cam.updateProjectionMatrix(); L.useCamera(cam);
  }
  V.finish(part);
}
