// Landing Beacon (TYRIAN's own army vehicle), three design directions; the owner picked v=a, "Lantern" (installed, Dec 23 2026). A
// small, light rover that calls the Carrier down to it. The army's gunmetal armour, grime, team strips, sensor-slit eye
// and brake lenses (robkit), but slim and precise where the others are heavy: satin platinum shells, thin brass bearings
// and trim, open space between the parts, and one violet-white landing light that the whole machine is built round.
// Top-down, orthographic, facing +x, no ground and no shadow, 10 world units across the frame (256 px after compose),
// the rover about 7 long; coordinates in robkit px (1 px = 1/25.6 unit), x forward, y across (= world z).
//   ?v=a   "Lantern": a thread of a chassis on four slim wheels carrying a banded glass globe inside two gimbal rings,
//          the ground showing through them
//   ?v=b   "Petals": a hexagonal body on six small wheels, six folded mirror petals open round a bright core
//   ?v=c   "Lighthouse": a low arrowhead, a turning lamp between two long curved mirrors set across it, and four
//          landing lamps out on folding arms
//   ?f=k        driving frame k (0..3): the tyres roll a quarter tread block a frame
//   ?part=      robot (default) | brake (the lit brake lenses alone)
//   ?view=hero  a 3/4 perspective presentation view (2048 render, 1024 px after compose), the same model
// Marks: lamp (the middle of the landing light), nose, tail.
// Compose the top view as the robots (compose_any.py --b1 3.5 --b2 10 --glow 1.4), the hero with --b1 9 --b2 30 --glow 1.
import { kit } from './robkit.js';
const Q = new URLSearchParams(location.search);
const HERO = Q.get('view') === 'hero';
export const config = { pad: false, size: HERO ? 2048 : 512 };

export default function (L) {
  const { M, TEAM, THREE } = L;
  const v = Q.get('v') || 'a';
  L.seed(4417);
  const R = kit(L, 0, 0), { rect, rr, poly, ext, disc, strip, tyre, brake, grime, eye, G } = R, k = R.k;

  // ---- materials: the army's paints, then TYRIAN's finer ones
  const armor = M.paint('#3a4046'), top = M.paint('#4f565e');
  const pearl = M.paint('#8a8a97', { rivets: false, panelW: 512, panelH: 512, rough: 0.5 });     // satin platinum
  const dark = M.plain('#1a1c1f', 0.7, 0.3), black = M.plain('#08090a', 0.8), seam = M.plain('#101214', 0.8);
  const steel = M.plain('#7b828a', 0.3, 0.7), brass = M.plain('#b48a4c', 0.34, 0.6), rubber = M.plain('#17181a', 0.85, 0.1);
  const glow = M.emit(TEAM, 1.1), led = M.emit('#fff1d0', 2.0);
  // violet light: `hot` the lamp's heart, `lit` small landing lamps
  const tinted = (hex, e, g) => { const m = M.emit(hex, e).clone(); m.color.multiplyScalar(0.15); m.userData = { glow: g }; return m; };
  const hot = tinted('#f3eeff', 2.6, '#6a4ad8'), lit = tinted('#cdc6ff', 2.1, '#3a34b8');
  const halo = tinted('#7a4cff', 1.8, '#7040ff');                                          // the violet line round a lens: most of its bloom
  // a surface that carries its own light: `draw` paints the emissive map, `g` the bloom's colour
  const lightMap = (draw, e, g, base = '#241a33') => {
    const m = new THREE.MeshStandardMaterial({ color: base, emissive: '#ffffff', emissiveMap: L.canvasTex(256, draw), emissiveIntensity: e, roughness: 0.25, metalness: 0.3 });
    m.envMapIntensity = 0.5; m.userData.glow = g; return m;
  };
  const vio = (a, l = 0, r = 118, g = 60) => `rgba(${Math.round(r + (246 - r) * l)},${Math.round(g + (240 - g) * l)},255,${a})`;

  // ---- helpers
  const px = (x, h, y) => [x * k, h, y * k];
  const rod = (pts, r, mat, parent = G) => L.pipe(pts.map(p => px(...p)), r * k, mat, { parent, cast: true });
  // a solid lofted through outlines [[pts, height], ...] (same vertex count), hard-edged, capped on top
  function hull(rows, mat, o = {}) {
    const P = [], n = rows[0][0].length, V = rows.map(([pts, h]) => pts.map(([x, y]) => new THREE.Vector3(x * k, h, y * k)));
    const tri = (a, b, c, out) => { const nr = new THREE.Vector3().subVectors(b, a).cross(new THREE.Vector3().subVectors(c, a)); if (nr.dot(out) < 0) P.push(a, c, b); else P.push(a, b, c); };
    for (let r = 0; r < V.length - 1; r++) {
      const A = V[r], B = V[r + 1], area = A.reduce((s, p, i) => { const q = A[(i + 1) % n]; return s + p.x * q.z - q.x * p.z; }, 0);
      for (let i = 0; i < n; i++) {
        const j = (i + 1) % n, d = new THREE.Vector3().subVectors(A[j], A[i]), sg = area > 0 ? 1 : -1, out = new THREE.Vector3(d.z * sg, 0.001, -d.x * sg);
        tri(A[i], A[j], B[j], out); tri(A[i], B[j], B[i], out);
      }
    }
    const T = V[V.length - 1];
    for (const [a, b, c] of THREE.ShapeUtils.triangulateShape(rows[rows.length - 1][0].map(([x, y]) => new THREE.Vector2(x, y)), [])) tri(T[a], T[b], T[c], new THREE.Vector3(0, 1, 0));
    const geo = new THREE.BufferGeometry().setFromPoints(P), pos = geo.attributes.position, uv = new Float32Array(pos.count * 2);
    for (let i = 0; i < pos.count; i++) { uv[2 * i] = pos.getX(i) / 2; uv[2 * i + 1] = pos.getZ(i) / 2 + pos.getY(i) * 0.25; }
    geo.setAttribute('uv', new THREE.BufferAttribute(uv, 2)); geo.computeVertexNormals();
    return L.mesh(geo, mat, 0, 0, 0, Object.assign({ parent: G, dirt: 0.25, dirtH: 1 }, o));
  }
  const mirror = pts => [...pts, ...pts.slice().reverse().map(([x, y]) => [x, -y])];       // the near half of an outline, closed
  // a flat ring or an arc of one (angles in turns' radians, + towards the image's top), centred on `parent`
  function ring(r0, r1, h, mat, parent, y = 0, a0 = 0, a1 = Math.PI * 2, o = {}) {
    const s = new THREE.Shape(), full = a1 - a0 > 6.28;
    s.absarc(0, 0, r1 * k, a0, a1, false);
    if (full) { const c = new THREE.Path(); c.absarc(0, 0, r0 * k, 0, Math.PI * 2, true); s.holes.push(c); } else s.absarc(0, 0, r0 * k, a1, a0, true);
    const b = Math.min(o.bevel ?? 0.03, h / 3), geo = new THREE.ExtrudeGeometry(s, { depth: h - 2 * b, bevelEnabled: b > 0, bevelThickness: b, bevelSize: b, bevelOffset: -b, bevelSegments: 2, curveSegments: full ? 90 : 30 });
    geo.rotateX(-Math.PI / 2); geo.translate(0, b - h / 2, 0);
    const uv = geo.attributes.uv; for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) / 2, uv.getY(i) / 2);
    return L.mesh(geo, mat, 0, y, 0, { parent, dirt: 0, cast: o.cast ?? true });
  }
  // a surface over a grid of points fn(u, v) -> [x px, height, y px], u and v 0..1
  function sheet(fn, nu, nv, mat, parent, o = {}) {
    const uv = o.uv ?? ((u, w) => [u, w]);
    const P = [], U = [], I = [];
    for (let i = 0; i <= nu; i++) for (let j = 0; j <= nv; j++) { P.push(...px(...fn(i / nu, j / nv))); U.push(...uv(i / nu, j / nv)); }
    for (let i = 0; i < nu; i++) for (let j = 0; j < nv; j++) { const a = i * (nv + 1) + j, b = a + nv + 1; if (o.flip) I.push(a, b, a + 1, b, b + 1, a + 1); else I.push(a, a + 1, b, b, a + 1, b + 1); }
    let geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); geo.setAttribute('uv', new THREE.Float32BufferAttribute(U, 2)); geo.setIndex(I);
    if (o.flat) geo = geo.toNonIndexed(); geo.computeVertexNormals();
    return L.mesh(geo, mat, 0, 0, 0, Object.assign({ parent, dirt: 0 }, o));
  }
  // a slim wheel: robkit's tyre, a platinum rim, five spokes and a brass hub cap
  function wheel(x, y, r, w, blocks = 14) {
    const t = tyre(x, y, r, w, { blocks }), wd = w * k, n = { axis: 'z', parent: t, dirt: 0 };
    L.hcyl((r - 4.2) * k, wd + 0.03, steel, 0, 0, 0, n); L.hcyl((r - 6) * k, wd + 0.045, dark, 0, 0, 0, n);
    for (let i = 0; i < 5; i++) { const g = new THREE.Group(); g.rotation.z = i * Math.PI * 0.4; t.add(g); L.box(1.8 * k, (r - 5) * k, wd + 0.08, steel, 0, 0, 0, { parent: g, dirt: 0 }); }
    L.hcyl(2.8 * k, wd + 0.14, brass, 0, 0, 0, n);
    return t;
  }
  // an arched mudguard over a wheel (an arc of a drum, a0..a1 from straight up), with a team strip along its crown
  function guard(x, y, r, w, a = 0.85, mat = pearl) {
    const cy = r * k; r += 3.2;
    const f = (u, s) => { const t = -a + 2 * a * u; return [x + r * Math.sin(t), cy + r * k * Math.cos(t), y + (s - 0.5) * w]; };
    const m = mat.clone(); m.side = THREE.DoubleSide; sheet(f, 14, 1, m, G);
    sheet((u, s) => { const t = -a * 0.72 + 1.44 * a * u; return [x + (r + 0.6) * Math.sin(t), cy + (r + 0.6) * k * Math.cos(t), y + (s - 0.5) * 1.5]; }, 10, 1, glow, G, { cast: false });
  }
  const lens = lightMap((g, n) => {
    const c = n / 2, gr = g.createRadialGradient(c, c, 0, c, c, c); for (const [p, q] of [[0, '#ffffff'], [0.5, '#f4f0ff'], [0.68, '#c0b0ff'], [1, '#7a58ff']]) gr.addColorStop(p, q);
    g.fillStyle = gr; g.fillRect(0, 0, n, n); g.strokeStyle = 'rgba(20,8,60,0.6)'; g.lineWidth = n * 0.02; for (const q of [0.56, 0.8]) { g.beginPath(); g.arc(c, c, c * q, 0, 7); g.stroke(); }
  }, 1.8, '#4038c0');
  // a small round landing lamp: dark cup, steel bezel, violet-white lens
  function landing(x, y, h, r, parent = G) {
    L.cyl(r * k, 0.2, dark, x * k, h - 0.2, y * k, { parent, seg: 28, dirt: 0 });
    L.hoop((r - 0.7) * k, 0.9 * k, steel, x * k, h, y * k, { parent });
    { const c = new THREE.CircleGeometry((r - 1.5) * k, 32); c.rotateX(-Math.PI / 2); L.mesh(c, lens, x * k, h + 0.01, y * k, { parent, dirt: 0, cast: false }); }
  }
  // the sensor-slit eye across a prow, its tip at x (the army's face, narrower)
  const slit = (x, h, w = 9) => ext(poly([[x - 4, -w], [x, -w * 0.35], [x, w * 0.35], [x - 4, w], [x - 7.4, w - 1.6], [x - 4, w * 0.25], [x - 4, -w * 0.25], [x - 7.4, -w + 1.6]]), h, 0.08, eye(TEAM, 1.3, 0.32), { bevel: 0.01, cast: false });
  // a prow's finish: a brass keyline round its shoulder (outline `o` at height h) and a dark intake between the LED bars
  function prow(o, h, x) {
    rod([...o, o[0]].map(([a, b]) => [a, h, b]), 0.65, brass);
    L.box(0.05, 0.2, 8 * k, black, x * k, h - 0.32, 0, { parent: G, dirt: 0 }); for (const y of [-2.6, 0, 2.6]) L.box(0.07, 0.2, 0.9 * k, steel, x * k, h - 0.32, y * k, { parent: G, dirt: 0 });
  }
  // the landing light: a glass globe of stacked prism bands round a white heart, seen banded from above and the side
  const globeMat = lightMap((g, n) => {
    const gr = g.createLinearGradient(0, 0, 0, n);
    gr.addColorStop(0, '#ffffff'); gr.addColorStop(0.13, '#f6f3ff'); gr.addColorStop(0.22, '#c9bcff'); gr.addColorStop(0.32, '#8a68ff'); gr.addColorStop(0.5, '#5a2cf0'); gr.addColorStop(0.75, '#35189a'); gr.addColorStop(1, '#1a0a4a');
    g.fillStyle = gr; g.fillRect(0, 0, n, n);
    for (let y = n * 0.14; y < n; y += n * 0.06) { g.fillStyle = 'rgba(12,4,44,0.8)'; g.fillRect(0, y, n, n * 0.017); g.fillStyle = 'rgba(236,228,255,0.55)'; g.fillRect(0, y + n * 0.017, n, n * 0.012); }
  }, 1.35, '#241266');
  const glass = M.glass('#e9dcff', 0.16); glass.clearcoat = 0.99;
  function globe(r, x, h, y, parent = G) {
    const g = new THREE.SphereGeometry(r * k, 48, 32); L.mesh(g, globeMat, x * k, h, y * k, { parent, dirt: 0, cast: false });
    L.mesh(new THREE.SphereGeometry((r + 1.6) * k, 40, 24), glass, x * k, h, y * k, { parent, dirt: 0, cast: false });
    for (let i = 0; i < 4; i++) {                                                            // steel meridians and a crown ring
      const cut = L.group(x * k, h, y * k, i * Math.PI / 4 + Math.PI / 8, parent);
      for (const s of [0, 1]) { const a = new THREE.TorusGeometry((r + 1.7) * k, 0.55 * k, 6, 24, Math.PI * 0.42); a.rotateZ(-Math.PI * 0.12); const m = L.mesh(a, steel, 0, 0, 0, { parent: cut, dirt: 0 }); m.rotation.y = s * Math.PI; }
    }
    L.hoop(r * 0.4 * k, 0.8 * k, steel, x * k, h + r * 0.97 * k, y * k, { parent });
    L.cyl(r * 0.36 * k, 0.03, hot, x * k, h + r * 0.95 * k, y * k, { parent, seg: 32, dirt: 0, cast: false });
    ring(r + 0.1, r + 1.4, 0.05, halo, L.group(x * k, h - 0.05, y * k, 0, parent), 0, 0, 7, { bevel: 0, cast: false });
  }

  // ======================================================================== A: Lantern
  function lantern() {
    const yc = 1.5;                                                                           // the globe's middle
    // running gear: slim wheels out on double wishbones
    for (const x of [58, -58]) for (const s of [-1, 1]) {
      wheel(x, s * 40, 15, 9, 14);
      for (const d of [-7, 7]) { rod([[x + d, 0.72, s * 12], [x, 0.66, s * 35]], 1.3, steel); rod([[x + d, 0.46, s * 12], [x, 0.42, s * 35]], 1.3, dark); }
      rod([[x - 2, 0.95, s * 14], [x - 1, 0.6, s * 32]], 2.0, brass);                           // the damper
      guard(x, s * 36.8, 15, 5.4, 0.8);
    }
    // the keel: a thread between the two pods, brass lines along it, widening to the bowl under the globe
    rect(-52, -6.5, 104, 13, 0.4, 0.26, armor, { dirt: 0.2 });
    for (const s of [-1, 1]) rod([[-50, 0.66, s * 8.5], [-26, 0.62, s * 8.5]], 1.2, brass), rod([[26, 0.62, s * 8.5], [50, 0.66, s * 8.5]], 1.2, brass);
    L.cyl(19 * k, 0.3, armor, 0, 0.42, 0, { parent: G, rTop: 25 * k, seg: 48, dirt: 0.2 });
    ring(22.5, 26, 0.09, brass, G, 0.74);
    const bowl = lightMap((g, n) => { const gr = g.createRadialGradient(n / 2, n / 2, 0, n / 2, n / 2, n / 2); gr.addColorStop(0, vio(1, 0.9)); gr.addColorStop(0.7, vio(1, 0.3)); gr.addColorStop(1, vio(0.6)); g.fillStyle = '#140a26'; g.fillRect(0, 0, n, n); g.fillStyle = gr; g.fillRect(0, 0, n, n); }, 0.8, '#1c0e50');
    { const c = new THREE.CircleGeometry(22.5 * k, 48); c.rotateX(-Math.PI / 2); L.mesh(c, bowl, 0, 0.735, 0, { parent: G, dirt: 0, cast: false }); }
    // the fore pod: a small platinum prow with the eye across it and LED bars on its chamfers
    const fb = mirror([[90, -5], [80, -15], [54, -18], [45, -12]]), ft = mirror([[82, -4], [75, -9.5], [55, -12], [49, -8]]);
    hull([[fb, 0.36], [fb, 0.74]], armor); hull([[fb, 0.74], [ft, 1.06]], pearl);
    slit(83.5, 0.98, 9);
    for (const s of [-1, 1]) strip(89, s * 7, 82, s * 14.4, 3, 0.52, 0.16, led);
    prow(fb, 0.745, 90);
    strip(67, -10.6, 67, 10.6, 1.1, 1.055, 0.012, seam); strip(67, 0, 77, 0, 1.1, 1.055, 0.012, seam);
    ext(rr(57, -7.6, 7.4, 8.4, 1.5), 1.055, 0.04, dark, { bevel: 0.01 }); for (const x of [58.6, 60.7, 62.8]) strip(x, -6.4, x, -0.4, 0.8, 1.095, 0.01, steel);
    disc(61, 5.2, 1.8, 1.06, 0.1, M.emit('#ff9a2a', 1), { cast: false });
    // the aft pod: the power pack, its cells in brass caps, a radiator, tail lights
    const ab = mirror([[-45, -12], [-54, -18], [-80, -18], [-88, -12]]), at = mirror([[-49, -8], [-56, -13], [-78, -13], [-84, -9]]);
    hull([[ab, 0.36], [ab, 0.78]], armor); hull([[ab, 0.78], [at, 1.0]], top);
    for (const y of [-7.5, 0, 7.5]) { L.hcyl(3.1 * k, 20 * k, dark, -67 * k, 1.03, y * k, { parent: G, seg: 18, dirt: 0 }); for (const x of [-57, -77]) L.hcyl(3.3 * k, 2.6 * k, brass, x * k, 1.03, y * k, { parent: G, seg: 18, dirt: 0 }); }
    for (const s of [-1, 1]) { rect(-89.5, s * 9 - 2.5, 3, 5, 0.5, 0.34, glow, { dirt: 0, cast: false }); brake(-89, s * 3.4 - 2, 3.4, 4, 0.8); }
    grime(-82, -13, 32, 26, 1.0, 0.8, 5); grime(50, -10, 28, 20, 1.06, 0.4, 9);
    // small things: vents and a team line on the pods' flanks, a pair of sensor lenses, cables down the keel, a whip aerial
    for (const s of [-1, 1]) {
      for (const x of [57, 61, 65]) L.beam(px(x, 0.5, s * 17.4), px(x, 0.7, s * 17.4), 1.6 * k, 0.06, black, { parent: G, cast: false });
      strip(-56, s * 18.2, -78, s * 18.2, 1.2, 0.6, 0.07, glow);
      rod([[-46, 0.72, s * 4], [-34, 0.74, s * 5], [-24, 0.7, s * 3.5]], 1.1, rubber);
    }
    L.cyl(0.02, 1.2, dark, -84 * k, 0.95, 6 * k, { parent: G, seg: 8, dirt: 0 }); disc(-84, 6, 1.2, 2.13, 0.05, lit, { cast: false });
    // the fork: a bearing at each end holding the outer ring's fore-and-aft pivots
    for (const s of [-1, 1]) { L.beam(px(s * 54, 0.95, 0), px(s * 52, yc - 0.02, 0), 7 * k, 4 * k, armor, { parent: G }); L.hcyl(4 * k, 7 * k, brass, s * 51.5 * k, yc, 0, { parent: G, seg: 24, dirt: 0 }); L.hcyl(2 * k, 9 * k, dark, s * 51.5 * k, yc, 0, { parent: G, seg: 16, dirt: 0 }); }
    // the outer gimbal: rolls about the fore-and-aft axis; team light along its flanks, four landing lamps on it
    const g1 = L.group(0, yc, 0, 0, G); g1.rotation.x = -0.26;
    ring(41, 48.5, 0.17, pearl, g1); ring(40.4, 41.4, 0.2, brass, g1);
    for (const a of [Math.PI / 2, -Math.PI / 2]) ring(44.2, 46.2, 0.03, glow, g1, 0.09, a - 0.56, a + 0.56, { bevel: 0, cast: false });
    for (const a of [0.55, Math.PI - 0.55, Math.PI + 0.55, -0.55]) landing(45 * Math.cos(a), 45 * Math.sin(a), 0.2, 5, g1);
    for (let i = 0; i < 72; i++) { const a = i / 72 * Math.PI * 2, g = L.group(0, 0, 0, a, g1), big = i % 6 === 0; L.box((big ? 4 : 2.2) * k, 0.012, 0.6 * k, seam, (big ? 43.6 : 42.8) * k, 0.082, 0, { parent: g, dirt: 0, cast: false }); }   // the ring's graduations
    // the inner gimbal: pitches about the crosswise axis
    for (const s of [-1, 1]) L.hcyl(2.6 * k, 9 * k, brass, 0, 0, s * 38.5 * k, { parent: g1, axis: 'z', seg: 20, dirt: 0 });
    const g2 = L.group(0, 0, 0, 0, g1); g2.rotation.z = 0.52;
    ring(30, 35.5, 0.16, steel, g2); ring(29.6, 30.6, 0.2, brass, g2);
    for (const s of [-1, 1]) L.hcyl(1.8 * k, 10 * k, brass, s * 26 * k, 0, 0, { parent: g2, axis: 'x', seg: 16, dirt: 0 });
    globe(19, 0, yc, 0);
    L.mark('lamp', 0, yc, 0, G);
    L.pointLight('#8a5cff', 5, 0, yc + 1.4, 0, 5);
    return [90, -89.5];
  }

  // ======================================================================== B: Petals
  function petals() {
    const D = Math.PI / 180, hex = (r, h) => [[30, 90, 150, 210, 270, 330].map(a => [r * Math.cos(a * D), r * Math.sin(a * D)]), h];
    // six small wheels on arms from the hexagon's corners, showing in the gaps between the petals
    for (const [x, y] of [[56, 33], [0, 66], [-56, 33]]) for (const s of [-1, 1]) {
      wheel(x, s * y, 12, 9, 12);
      const l = Math.hypot(x, y), ux = x / l, uy = y / l;
      rod([[ux * 26, 0.78, s * uy * 26], [x, 0.5, s * (y - 6)]], 2.4, steel); rod([[ux * 24, 0.5, s * uy * 24], [x, 0.42, s * (y - 6)]], 1.5, dark);
    }
    // the chassis: a slim beam carrying the prow and the tail out from under the petals
    rect(-82, -9, 164, 18, 0.36, 0.3, armor);
    const nb = mirror([[92, -4], [83, -13], [66, -15]]), nt = mirror([[86, -3], [79, -9], [66, -11]]);
    hull([[nb, 0.32], [nb, 0.62]], armor); hull([[nb, 0.62], [nt, 0.86]], pearl);
    slit(86.5, 0.82, 8); prow(nb, 0.625, 92);
    strip(75, -8, 75, 8, 1, 0.858, 0.012, seam); ext(rr(68, -6.6, 5, 6.6, 1.2), 0.855, 0.035, dark, { bevel: 0.01 }); for (const x of [69.5, 71.5]) strip(x, -5.6, x, -1, 0.7, 0.892, 0.01, steel);
    disc(71, 5, 1.5, 0.86, 0.09, M.emit('#ff9a2a', 1), { cast: false });
    for (const s of [-1, 1]) strip(91, s * 5.6, 84, s * 12.4, 2.8, 0.44, 0.14, led);
    const tb = mirror([[-66, -13], [-82, -13], [-88, -8]]), tt = mirror([[-66, -10], [-80, -10], [-85, -6]]);
    hull([[tb, 0.32], [tb, 0.66]], armor); hull([[tb, 0.66], [tt, 0.84]], top);
    for (const s of [-1, 1]) { rect(-86.5, s * 9.5 - 2, 3, 4, 0.5, 0.3, glow, { dirt: 0, cast: false }); brake(-87, s * 4 - 2.2, 3.4, 4.4, 0.7); }
    // the hexagonal body, a brass-hinged collar round a mirror bowl
    hull([hex(33, 0.4), hex(35, 0.85), hex(31, 1.12)], armor);
    // the petals: folded along the rib and telescoped in three plates, rising to their tips; dark violet mirror, lit from
    // the core, the team's light round each tip
    const pet = lightMap((g, n) => {
      g.fillStyle = '#000'; g.fillRect(0, 0, n, n);
      const gr = g.createLinearGradient(0, 0, n, 0); gr.addColorStop(0, vio(1, 0.7)); gr.addColorStop(0.1, vio(1, 0.4)); gr.addColorStop(0.24, vio(0.72, 0.06)); gr.addColorStop(0.42, vio(0.3)); gr.addColorStop(0.7, vio(0.08)); gr.addColorStop(1, vio(0));
      g.fillStyle = gr; g.fillRect(0, 0, n, n);
      g.fillStyle = 'rgba(0,0,0,0.6)'; for (let i = 1; i < 14; i++) g.fillRect(0, i * n / 14 - 1.5, n, 3);
    }, 0.95, '#1a0c4c');
    pet.map = L.canvasTex(512, (g, n) => {
      g.fillStyle = '#75738a'; g.fillRect(0, 0, n, n); L.blotches(g, n, 50, 8, 50, 0.1);
      g.fillStyle = 'rgba(16,14,26,0.5)'; for (let i = 1; i < 14; i++) g.fillRect(0, i * n / 14 - 2, n, 4);
      const d = g.createLinearGradient(n * 0.5, 0, n, 0); d.addColorStop(0, 'rgba(70,50,34,0)'); d.addColorStop(1, 'rgba(70,50,34,0.5)'); g.fillStyle = d; g.fillRect(0, 0, n, n);
      L.speckle(g, n, 1500, 0.14);
    });
    pet.color = new THREE.Color('#ffffff'); pet.roughness = 0.34; pet.metalness = 0.45; pet.side = THREE.DoubleSide;
    const under = armor.clone(); under.side = THREE.DoubleSide;
    const r0 = 27, W = t => t < 0.38 ? 9 + 10 * t / 0.38 : t < 0.6 ? 19 : 19 - 14 * (t - 0.6) / 0.4;
    for (let i = 0; i < 6; i++) {
      const g = L.group(0, 0, 0, i * 60 * D, G), len = i === 0 ? 37 : i === 3 ? 46 : 55;
      const at = (t, s, lift = 0) => { const w = W(t); return [r0 + len * t, 1.06 + 0.5 * t * t + 0.42 * Math.abs(s) * Math.max(0, w - 5) / 14 + lift, s * w]; };
      for (const [a, b, l] of [[0, 0.38, 0.1], [0.34, 0.7, 0.05], [0.66, 1, 0]]) {
        const T = u => a + (b - a) * u, n = 18;
        sheet((u, q) => at(T(u), 2 * q - 1, l), n, 14, pet, g, { uv: (u, q) => [T(u), q] });
        sheet((u, q) => at(T(u), 2 * q - 1, l - 0.05), n, 2, under, g);
        if (b < 1) rod([at(b, -1, l), at(b, 0, l), at(b, 1, l)], 0.7, brass, g);                    // the plate's lip
      }
      // the rib, its hinge on the collar and the ram under it
      rod([at(0.02, 0, 0.12), at(0.36, 0, 0.12), at(0.68, 0, 0.07), at(0.94, 0, 0.03)], 1.2, brass, g);
      L.hcyl(3 * k, 17 * k, brass, r0 * k, 1.1, 0, { parent: g, axis: 'z', seg: 18, dirt: 0 });
      for (const s of [-1, 1]) L.hcyl(3.6 * k, 3 * k, dark, r0 * k, 1.1, s * 6 * k, { parent: g, axis: 'z', seg: 18, dirt: 0 });
      rod([[31, 0.6, 0], at(0.42, 0, -0.06)], 2, steel, g);
      rod([at(0.78, -1, 0.03), at(1, -1, 0.03), at(1, 0, 0.03), at(1, 1, 0.03), at(0.78, 1, 0.03)], 1.0, glow, g);   // the team's light round the tip
    }
    // the core: a mirror bowl, six stamen lamps, a hexagonal jewel of light
    ring(21, 25, 0.12, pearl, G, 1.18); ring(20.2, 21.4, 0.14, brass, G, 1.2);
    const bowl = lightMap((g, n) => { const gr = g.createRadialGradient(n / 2, n / 2, 0, n / 2, n / 2, n / 2); gr.addColorStop(0, vio(1, 1)); gr.addColorStop(0.55, vio(1, 0.45)); gr.addColorStop(1, vio(0.9)); g.fillStyle = '#140a26'; g.fillRect(0, 0, n, n); g.fillStyle = gr; g.fillRect(0, 0, n, n); }, 0.85, '#180c48');
    { const c = new THREE.CircleGeometry(21 * k, 48); c.rotateX(-Math.PI / 2); L.mesh(c, bowl, 0, 1.14, 0, { parent: G, dirt: 0, cast: false }); }
    const jewel = [[14, 9.4, 1.2, 0.34, '#5f46ff', 1.35, '#1e1470'], [9.4, 7, 1.54, 0.12, '#aaa0ff', 1.8, '#2a2490']];       // a cut hexagonal lens in two steps, its table white
    for (const [r1, r2, y, h, c, e, gl] of jewel) { const m = tinted(c, e, gl); m.flatShading = true; const q = new THREE.CylinderGeometry(r2 * k, r1 * k, h, 6).toNonIndexed(); q.computeVertexNormals(); L.mesh(q, m, 0, y + h / 2, 0, { parent: G, dirt: 0, cast: false }); }
    disc(0, 0, 7, 1.65, 0.03, hot, { seg: 6, cast: false });
    ring(18.4, 19.8, 0.05, halo, G, 1.17, 0, 7, { bevel: 0, cast: false });
    for (let i = 0; i < 6; i++) { const a = (30 + 60 * i) * D; landing(29.5 * Math.cos(a), 29.5 * Math.sin(a), 1.26, 3.6); }
    L.mark('lamp', 0, 1.6, 0, G);
    L.pointLight('#8a5cff', 6, 0, 2.6, 0, 6);
    return [92, -88];
  }

  // ======================================================================== C: Lighthouse
  function lighthouse() {
    const lx = -4;                                                                            // the lamp's middle
    // running gear, half under the arrowhead's edges
    for (const s of [-1, 1]) { wheel(42, s * 27.5, 12, 9, 12); wheel(-44, s * 54, 14, 10, 14); }
    for (const s of [-1, 1]) { rod([[42, 0.5, s * 8], [42, 0.5, s * 23]], 2.2, steel); rod([[-44, 0.58, s * 30], [-44, 0.58, s * 49]], 2.4, steel); }
    // the arrowhead: a sharp low hull with a notched tail, its flanks and its crown faceted up to a ridge
    const o0 = mirror([[91, -2.5], [81, -9], [-48, -50], [-64, -47], [-53, -24], [-66, -9]]), o1 = mirror([[85, -1.5], [75, -6.5], [-46, -43], [-58, -41], [-48, -22], [-60, -8]]);
    const o2 = mirror([[62, -0.8], [56, -3], [-34, -21], [-42, -20], [-40, -12], [-50, -5]]);
    hull([[o0, 0.4], [o0, 0.62], [o1, 0.86]], armor); hull([[o1, 0.86], [o2, 1.08]], top);
    // a platinum spine up the nose with a brass keyline, platinum plates on the wing tips, team strips down the leading edges
    const c0 = mirror([[74, -2.6], [65, -6], [43, -8.4], [38, -5]]), c1 = mirror([[67, -1.2], [61, -3.2], [47, -5], [43, -2.8]]);
    hull([[c0, 0.84], [c0, 1.06], [c1, 1.18]], pearl); ext(poly(mirror([[75.6, -3.2], [65.5, -7.1], [42, -9.7], [36.3, -5.6]])), 0.98, 0.05, brass, { bevel: 0.01 });
    for (const s of [-1, 1]) {
      ext(poly([[-37, s * 34], [-46, s * 41], [-57, s * 39.5], [-49.5, s * 25], [-44, s * 24]]), 0.9, 0.1, pearl, { bevel: 0.03 });
      strip(-50, s * 38, -46.5, s * 27, 1.2, 1.0, 0.012, seam);
      strip(76, s * 8.4, 34, s * 21.7, 2.4, 0.78, 0.03, glow); strip(12, s * 28.7, -40, s * 45.2, 2.4, 0.78, 0.03, glow);
      strip(-60, s * 44, -52.5, s * 27, 1.8, 0.8, 0.03, glow);
      for (const x of [-38, -34, -30]) strip(x, s * 6, x - 1, s * 15, 1.6, 1.07, 0.02, black);     // louvres behind the turntable
      rod([[-30, 1.1, s * 4], [-38, 1.13, s * 4.5], [-47, 1.08, s * 3]], 1.2, rubber);
      rod([[52, 0.95, s * 12], [40, 1.02, s * 13], [30, 1.0, s * 16]], 0.9, brass);
    }
    slit(83, 0.84, 7);
    for (const s of [-1, 1]) strip(89.4, s * 4.2, 82, s * 9.2, 2.4, 0.5, 0.13, led);
    disc(48, 0, 2.4, 1.17, 0.03, dark, { cast: false }); disc(48, 0, 1.5, 1.2, 0.02, eye(TEAM, 1.2, 0.3), { cast: false });
    grime(-46, -20, 60, 40, 1.085, 0.6, 11); grime(20, -12, 26, 24, 1.0, 0.5, 12);
    // the turntable: a toothed ring, the lamp's drum and its banded lens
    const T = L.group(lx * k, 0, 0, 0, G);
    L.cyl(21.5 * k, 0.14, dark, 0, 1.06, 0, { parent: T, seg: 48, dirt: 0 });
    for (let i = 0; i < 36; i++) { const g = L.group(0, 0, 0, i / 36 * Math.PI * 2, T); L.box(2.2 * k, 0.1, 1.9 * k, steel, 21.4 * k, 1.12, 0, { parent: g, dirt: 0 }); }
    ring(16.5, 20, 0.08, pearl, T, 1.23); ring(15.8, 16.9, 0.12, brass, T, 1.24);
    L.cyl(15 * k, 0.3, armor, 0, 1.2, 0, { parent: T, rTop: 14 * k, seg: 36, dirt: 0 });
    globe(14, lx, 1.86, 0);
    // the two mirrors: long curved troughs across the hull, facing the lamp, brightest beside it
    const mir = lightMap((g, n) => {
      g.fillStyle = '#05030c'; g.fillRect(0, 0, n, n);
      const gr = g.createLinearGradient(0, 0, n, 0); for (const [p, a, l] of [[0, 0.3, 0], [0.18, 0.62, 0], [0.32, 1, 0.14], [0.42, 1, 0.65], [0.5, 1, 1], [0.58, 1, 0.65], [0.68, 1, 0.14], [0.82, 0.62, 0], [1, 0.3, 0]]) gr.addColorStop(p, vio(a, l, 164, 88));
      g.fillStyle = gr; g.fillRect(0, 0, n, n);
      const e = g.createLinearGradient(0, 0, 0, n); e.addColorStop(0, 'rgba(5,3,14,0.7)'); e.addColorStop(0.4, 'rgba(5,3,14,0)'); e.addColorStop(0.75, 'rgba(5,3,14,0)'); e.addColorStop(1, 'rgba(5,3,14,0.6)'); g.fillStyle = e; g.fillRect(0, 0, n, n);
      g.fillStyle = 'rgba(5,3,12,0.85)'; for (let i = 1; i < 14; i++) g.fillRect(i * n / 14 - 1.5, 0, 3, n);
    }, 1.3, '#2c1668', '#0b0912');
    mir.side = THREE.DoubleSide; mir.metalness = 0.1; mir.roughness = 0.75; mir.envMapIntensity = 0.15;
    const back = top.clone(); back.side = THREE.DoubleSide;
    for (const d of [-1, 1]) {
      const HL = 50, cen = q => 25 - 8 * q * q;                                                 // the bracket's curve: 25 px out beside the lamp, 17 at the tips
      const at = (u, w, lift = 0) => { const q = 2 * u - 1, c = Math.sqrt(Math.max(0.2, 1 - Math.pow(Math.abs(q), 8))), a = w * 11.5 * c; return [lx + d * (cen(q) + a + lift), 1.2 + 0.72 * w * w * c + 0.1 * w, q * HL]; };
      sheet((u, w) => at(u, w), 48, 6, mir, G, { flip: d > 0 }); sheet((u, w) => at(u, w * 1.03, 1.1), 48, 6, back, G);
      for (let j = 1; j < 10; j++) rod([0, 0.35, 0.7, 1].map(w => at(j / 10, w, 2)), 0.8, j % 2 ? dark : steel);                 // ribs down its back
      for (const u of [0, 1]) rod([0, 0.35, 0.7, 1].map(w => at(u, w, 0.4)), 1.1, pearl);
      for (const w of [0, 1]) { const e = []; for (let j = 0; j <= 30; j++) e.push(new THREE.Vector3(...px(...at(j / 30, w, w ? 0.5 : 0)))); L.mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(e), 60, (w ? 1.3 : 0.8) * k, 6), w ? pearl : brass, 0, 0, 0, { parent: G, dirt: 0 }); }
      for (const y of [-34, -14, 14, 34]) { const q = y / HL; rod([[lx + d * 14, 1.05, y * 0.6], [lx + d * (cen(q) + 3), 1.18, y]], 1.4, steel); rod([[lx + d * (cen(q) + 14), 0.98, y * 0.45], at((q + 1) / 2, 0.75, 3)], 1.4, steel); L.cyl(2.6 * k, 0.12, dark, (lx + d * (cen(q) + 14)) * k, 0.92, y * 0.45 * k, { parent: G, seg: 16, dirt: 0 }); }
    }
    // the landing lamps: four round heads on folding arms
    for (const s of [-1, 1]) for (const [a, b, c] of [[[56, 13], [70, 27], [62, 43]], [[-56, 40], [-73, 36], [-80, 52]]]) {
      rod([[a[0], 0.95, s * a[1]], [b[0], 1.0, s * b[1]]], 2, pearl); rod([[b[0], 0.94, s * b[1]], [c[0], 0.94, s * c[1]]], 1.6, steel);
      for (const p of [a, b]) { L.cyl(3.2 * k, 0.26, dark, p[0] * k, 0.84, s * p[1] * k, { parent: G, seg: 20, dirt: 0 }); L.cyl(2 * k, 0.05, brass, p[0] * k, 1.1, s * p[1] * k, { parent: G, seg: 20, dirt: 0 }); }
      landing(c[0], s * c[1], 1.12, 6.8);
    }
    // tail lights and brake lenses in the notch
    for (const s of [-1, 1]) { rect(-67, s * 5.5 - 2, 3, 4, 0.52, 0.24, glow, { dirt: 0, cast: false }); brake(-62, s * 15 - 2.5, 3.4, 5, 0.72); }
    L.mark('lamp', lx * k, 1.82, 0, G);
    L.pointLight('#8a5cff', 4, lx * k, 3.0, 0, 5);
    return [91, -87];
  }

  const [nose, tail] = ({ a: lantern, b: petals, c: lighthouse })[v]();
  L.mark('nose', nose * k, 0.8, 0, G); L.mark('tail', tail * k, 0.8, 0, G);
  R.finish();

  if (HERO) {
    const cam = new THREE.PerspectiveCamera(24, 1, 0.5, 200), az = { a: 0.9, b: 0.9, c: 0.62 }[v], el = { a: 0.6, b: 0.66, c: 0.68 }[v], d = { a: 17.2, b: 18.4, c: 19.4 }[v];
    cam.position.set(Math.sin(az) * Math.cos(el) * d, Math.sin(el) * d, Math.cos(az) * Math.cos(el) * d);
    cam.lookAt({ a: 0.15, b: 0.05, c: -0.42 }[v], { a: 0.75, b: 0.6, c: 0.6 }[v], 0); cam.updateProjectionMatrix(); L.useCamera(cam);
    // presentation only: a cool key from the camera's side, so the near flanks read
    const key = new THREE.DirectionalLight('#cfd6ff', 0.9); key.position.set(9, 6, 14); L.getScene().add(key);
    const sh = new THREE.Mesh(new THREE.PlaneGeometry(24, 24).rotateX(-Math.PI / 2), new THREE.ShadowMaterial({ opacity: 0.4 }));
    sh.receiveShadow = true; sh.userData.decal = true; L.getScene().add(sh);
  }
}
