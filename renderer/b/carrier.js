// The Troop Carrier (BOTS.carrier), the owner's pick from the concept sheet (b/carrier_concepts.js): direction B,
// "Drover", a troop carrier rather than an armoured vehicle. The Freight Truck's Lancer cab on a troop body: a covered
// bay on hoops seating eight army robots on two benches of four. Changed from the concept so it reads apart from the
// Freight Truck at game zoom and on every ground:
//   - the cover is dark olive-grey canvas (the concept's tan sat too close to the desert);
//   - one broad team-coloured band runs down the middle of the cover's roof (the truck shows two glowing edge lines),
//     with the eight rider lamps on the roof in two rows of four either side of it;
//   - six wheels evenly spaced under their own arched fenders (the truck has a steer axle and a close rear pair half
//     under long skirts), and no light strips along the bay walls;
//   - a brush guard across the nose and a spare wheel on the cab's back.
// The rider lamps are rendered unlit (dark amber lenses): the game lights one per rider over the art (js/render.js,
// CARRIER_LAMPS), so a carrier with three aboard shows three. Empty, the cover is rolled up against the cab and the
// benches show. Top-down, orthographic, facing +x, no ground and no shadow, 10 world units across the frame (256 px
// after compose), as the robots. Coordinates in robkit px (1 px = 1/25.6 unit), x forward, y across (= world z).
//   ?load=0|1   empty (cover rolled up) / riders aboard (cover shut; default 1)
//   ?f=k        driving frame k (0..3): the tyres roll a quarter tread block a frame
//   ?part=      truck (default) | brake (the lit brake lenses alone)
//   ?view=hero  a 3/4 perspective presentation view (1024 render), the same model
//   ?lit=n      presentation only: the first n rider lamps lit in the render (the game's sprites have none lit)
// Marks: lamp0..lamp7 (the rider lamps on the shut cover), nose, tail.
// tools/render_carrier.sh renders the set; tools/install_carrier.py installs it (ART_GUIDE, The Troop Carrier).
import { lancer } from './lancertruck.js';
const Q = new URLSearchParams(location.search);
const HERO = Q.get('view') === 'hero';
export const config = { pad: false, size: HERO ? 1024 : 512 };

export default function (L) {
  const { M, TEAM, THREE } = L;
  const load = +(Q.get('load') ?? 1), lit = +(Q.get('lit') ?? 0), part = Q.get('part') || 'truck';
  L.seed(727);
  const V = lancer(L), { R, k, m } = V, { rect, rr, poly, ext, disc, strip, tyre, grime, beamL, G } = R;
  const lens = M.plain('#5a3a12', 0.35, 0.2), socket = M.plain('#16181a', 0.7, 0.3);
  const seatM = M.plain('#3a3630', 0.85, 0.1), seatTop = M.plain('#6e6250', 0.9, 0.05);
  const team = M.paint(TEAM, { rivets: false });
  // the canvas: dark olive-grey, matte, the hoops showing as ribs
  const can = M.ribbed('#4a4e43', { period: 24 }).clone(); can.roughness = 0.93; can.metalness = 0.04;
  const canTeam = team.clone(); canTeam.roughness = 0.9; canTeam.metalness = 0.05;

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

  // ---- running gear: three axles evenly spaced, each wheel under its own arched fender (a 6x6, not the truck's skirts)
  const axles = [70, 0, -68];
  for (const x of axles) for (const s of [-1, 1]) tyre(x, s * 38, 16, 16, { blocks: 16 });
  rect(-100, -22, 204, 44, 0.3, 0.45, m.dark, { dirt: 0 });
  for (const x of axles) for (const s of [-1, 1]) {
    ext(rr(x - 19, s < 0 ? -40 : 30, 38, 10, 3), 1.0, 0.1, m.top, { bevel: 0.03 });
    strip(x - 13, s * 39, x + 13, s * 39, 2, 1.11, 0.02, m.glow);
  }

  // ---- the bay: armoured tub, floor, benches down both sides facing in
  const yf = 1.2, yw = 1.98;
  ext(poly([[40, -37], [-98, -37], [-101, -34], [-101, 34], [-98, 37], [40, 37]]), 0.45, yf - 0.45, m.armor, { bevel: 0.06 });
  rect(-97, -31, 132, 62, yf, 0.03, M.paint('#32373d', { panelW: 96, panelH: 512 }), { dirt: 0 });
  for (let x = -90; x < 34; x += 10) rect(x, -10, 1.5, 20, yf + 0.03, 0.01, m.seam, { dirt: 0, cast: false });
  for (const s of [-1, 1]) {
    ext(rr(-101, s < 0 ? -38 : 32, 141, 6, 2), yf, yw - yf, m.top, { bevel: 0.03 });                        // side wall
    for (const x of [-92, -62, -32, -2, 28]) rect(x - 1.5, s * 35 - 3, 3, 6, yw, 0.05, m.steel, { dirt: 0 });  // hoop sockets
    ext(rr(-94, s < 0 ? -32 : 21, 126, 11, 2), yf, 0.3, seatM, { bevel: 0.03 });                             // bench
  }
  ext(rr(34, -38, 6, 76, 2), yf, yw + 0.05 - yf, m.top, { bevel: 0.03 });                                     // front wall
  const seatX = [-79, -49, -19, 11];
  if (!load) for (const x of seatX) for (const s of [-1, 1]) {
    const y = s * 26.5;
    ext(rr(x - 12, y - 4.5, 24, 9, 2.5), yf + 0.3, 0.08, seatTop, { bevel: 0.02 });                             // a seat pad
    rect(x - 12, y + s * 4.6 - 1, 24, 2, yf + 0.3, 0.25, seatM, { dirt: 0 });                                  // its back on the wall
  }
  // tailgate (a team stripe across it) and its step
  ext(rr(-104, -37, 4, 74, 1.5), 0.45, yw - 0.45, m.armor, { bevel: 0.03 });
  rect(-103.5, -30, 3, 60, yw, 0.02, team, { dirt: 0 });
  rect(-109, -12, 5, 24, 0.4, 0.06, m.steel, { dirt: 0 });
  for (const s of [-1, 1]) { V.brake(-104.8, s * 33 - 3, 4, 6, 0.6); rect(-104.5, s * 41 - 2.5, 3, 5, 0.6, 0.3, m.glow, { dirt: 0, cast: false }); }

  // ---- the cover: olive canvas on five hoops; shut over the riders, rolled up against the cab when the bay is empty
  const hoops = [-92, -62, -32, -2, 28], yr = 2.66;
  if (load) {
    // a rounded tilt: steep sides, a shoulder, a wide flat roof
    loft([[37, -36], [-99, -36], [-99, 36], [37, 36]], [[36, -31], [-98, -31], [-98, 31], [36, 31]], yw - 0.02, 2.42, can, { dirt: 0.12 });
    loft([[36, -31], [-98, -31], [-98, 31], [36, 31]], [[34, -21], [-96, -21], [-96, 21], [34, 21]], 2.41, yr, can, { dirt: 0.1 });
    grime(-96, -30, 130, 60, yr + 0.005, 0.22, 13);
    // the hoops show as darker ribs across the roof; tie-down straps down the shoulders
    for (const x of hoops) strip(x, -21, x, 21, 2.4, yr, 0.012, M.plain('#33372e', 0.95, 0));
    for (const x of [-77, -47, -17, 13]) for (const s of [-1, 1]) strip(x, s * 22, x, s * 35, 1.6, 2.2, 0.32, M.plain('#2a2c26', 0.9, 0.1));
    // one broad team band down the middle of the roof
    rect(-94, -5.5, 126, 11, yr, 0.016, canTeam, { dirt: 0 });
    // the rider lamps: two rows of four on the roof either side of the band, unlit (the game lights one per rider)
    let i = 0;
    for (const x of seatX) for (const s of [-1, 1]) {
      const y = s * 13.5;
      disc(x, y, 3.4, yr, 0.04, socket, { cast: false });
      disc(x, y, 2.4, yr + 0.03, 0.03, i < lit ? M.emit('#ffb347', 1.9) : lens, { cast: false });
      L.mark('lamp' + i++, x * k, yr + 0.06, y * k, G);
    }
  } else {
    for (const x of hoops) {
      const P = [[-36, yw], [-31, 2.42], [-21, yr], [21, yr], [31, 2.42], [36, yw]].map(([y, h]) => [x * k, h, y * k]);
      for (let j = 0; j < P.length - 1; j++) beamL(P[j], P[j + 1], 0.07, 0.07, M.plain('#2b2f33', 0.45, 0.65), { dirt: 0 });
    }
    // the cover rolled up against the front wall, its team band showing on the roll
    L.hcyl(5 * k, 72 * k, can, 30 * k, yw + 0.12, 0, R.O({ axis: 'z', seg: 20, dirt: 0.1 }));
    rect(26, -5.5, 9, 11, yw + 0.24, 0.02, canTeam, { dirt: 0 });
    for (const s of [-1, 1]) strip(30, s * 30, 30, s * 30, 4.5, yw + 0.22, 0.02, M.plain('#2a2c26', 0.9, 0.1));   // straps round the roll
    for (let i = 0; i < 8; i++) L.mark('lamp' + i, (seatX[i >> 1]) * k, yw, ((i & 1) ? 13.5 : -13.5) * k, G);
  }
  grime(-101, -40, 141, 80, yw + 0.01, 1.2, 5);

  // ---- the cab: the Freight Truck's Lancer cab, a brush guard across the nose, a spare wheel on its back
  const C = V.cab({ x0: 42, xf: 105, xc: 95, hw: 34, nf: 20, y0: 0.45, yt: 1.74, roof: [56, -22, 30, 44] });
  V.hatch(74, 10, 6.5, C.yu + 0.07); V.beacon(62, 18, C.yu + 0.07); V.mast(80, -13, C.yu + 0.07);
  V.stack(1.58, -1.66, 3.0);
  rect(108, -26, 3.5, 52, 0.5, 0.12, m.steel, { dirt: 0 });                                                     // brush guard
  rect(108, -26, 3.5, 52, 1.05, 0.1, m.steel, { dirt: 0 });
  for (const y of [-24, -8, 8, 24]) rect(105, y - 1.5, 6, 3, 0.5, 0.62, m.steel, { dirt: 0 });
  const spare = L.group(51 * k, C.yu + 0.2, -6 * k, 0, G);                                                               // spare wheel, lying flat on the cab's back
  L.mesh(new THREE.CylinderGeometry(9.5 * k, 9.5 * k, 0.26, 28), M.plain('#141516', 0.95), 0, 0, 0, { parent: spare, dirt: 0 });
  L.mesh(new THREE.CylinderGeometry(4.5 * k, 4.5 * k, 0.28, 20), M.plain('#4a4f55', 0.5, 0.6), 0, 0.01, 0, { parent: spare, dirt: 0 });
  const nose = 111, tail = -109;
  L.mark('nose', nose * k, 1, 0, G); L.mark('tail', tail * k, 1, 0, G);

  if (HERO) {
    const cam = new THREE.PerspectiveCamera(24, 1, 0.5, 200), az = 0.95, el = 0.55, d = 24;
    cam.position.set(Math.sin(az) * Math.cos(el) * d, Math.sin(el) * d, Math.cos(az) * Math.cos(el) * d);
    cam.lookAt(0.2, 0.9, 0); cam.updateProjectionMatrix(); L.useCamera(cam);
  }
  V.finish(part);
}
