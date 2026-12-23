// Rainmaker, a water cannon made from farm irrigation: three looks; the owner picked v=a, "Rain Gun" (installed, Dec 23 2026).
// A giant sprinkler on a farm carrier: a big water tank with a glowing teal sight glass (the accent), a long slender
// irrigation gun with a brass nozzle, hoses, faded green and cream farm paint chipped to steel, mud on the running gear;
// under it the army's gunmetal armour, team light strips, sensor-slit eye, lamps and brake lenses, as the other robots.
// Straight down, orthographic, facing +x, no ground and no shadow, 10 world units across the frame (256 px after
// compose). Coordinates are robkit px (1 px = 1/25.6 unit), x forward, y across (= world z), heights in units.
//   ?v=a   "Rain Gun": a travelling irrigator. A round tank with a glass roof, the hose wound round its base, a long
//          tapering gun with stays on a ring turntable, two tracks
//   ?v=b   "Impact": a giant ticking lawn sprinkler (brass nozzle, swinging spoon arm, spring, counterweight) on a
//          high-clearance crop sprayer: four tall narrow wheels on portal legs, a saddle tank either side
//   ?v=c   "Pivot": a centre-pivot irrigator folded for the road. Two bowed lattice booms swept back along a tracked
//          hull with a row of small nozzles down each, a long tank down the spine, one big nozzle at the nose
//   ?f=k        driving frame k (0..3): tracks and tyres roll a quarter pitch a frame
//   ?part=      robot (default) | brake (the lit brake lenses alone)
//   ?view=hero  a 3/4 perspective presentation view of the same model (rendered at 2048, 1024 after compose)
// Marks: nozzle (where the jet starts), tank (the middle of the water glass), nose, tail.
import { kit } from './robkit.js';
const Q = new URLSearchParams(location.search);
const HERO = Q.get('view') === 'hero', LOOK = Q.get('v') || 'a';
export const config = { pad: false, size: HERO ? 2048 : 512 };

export default function (L) {
  const { M, TEAM, THREE } = L;
  L.seed(4207);
  const R = kit(L, { a: 2.5, b: 7, c: 1 }[LOOK], 0), k = R.k;
  const { rect, rr, poly, ext, disc, strip, track, tyre, brake, eye, G } = R;
  const rnd = L.rnd, Rr = (a, b) => a + (b - a) * rnd();

  // ---- materials: the army's own armour and lights, and the farm's paint, brass, galvanised pipe, rubber and water
  const armor = M.paint('#3a4046'), dark = M.plain('#1a1c1f', 0.7, 0.3), black = M.plain('#08090a', 0.8);
  const steel = M.plain('#7a8186', 0.38, 0.6), iron = M.plain('#33383b', 0.55, 0.45);
  const glow = M.emit(TEAM, 1.1), lamp = M.emit('#fff1d0', 2.2), amber = M.emit('#ff9a2a', 1.3);
  const bare = M.plain('#70756f', 0.55, 0.3), bolt = M.plain('#8d9498', 0.4, 0.5);
  const std = o => new THREE.MeshStandardMaterial(Object.assign({ vertexColors: true, roughness: 0.7, metalness: 0.2, envMapIntensity: 0.55 }, o));
  // farm paint: sun-bleached and dusty, chipped to primer and bare steel, rust weeping under the chips
  function farm(hex, o = {}) {
    const chips = [];
    const spots = Array.from({ length: 9 }, () => [rnd() < 0.6 ? (rnd() < 0.5 ? 256 : 24) + Rr(-14, 14) : Rr(30, 480), Rr(30, 480)]);
    for (let i = 0; i < (o.chips ?? 130); i++) {
      const sp = spots[i % 9], near = rnd() < 0.75, x = near ? sp[0] + Rr(-1, 1) * Rr(4, 34) : Rr(16, 496), y = near ? sp[1] + Rr(-1, 1) * Rr(4, 60) : Rr(16, 496);
      const r = Rr(1.2, 3.4) + Math.pow(rnd(), 4) * (o.big ?? 13), a0 = Rr(-0.4, 0.4), n = 9, el = Rr(0.3, 0.8), pts = [];
      for (let j = 0; j < n; j++) { const a = j / n * Math.PI * 2, q = r * Rr(0.45, 1.25); pts.push([Math.cos(a) * q, Math.sin(a) * q * el]); }
      chips.push({ x, y, a0, r, pts });
    }
    const chip = (g, c, s) => { g.save(); g.translate(c.x, c.y); g.rotate(c.a0); g.scale(s, s); g.beginPath(); c.pts.forEach(([x, y], i) => i ? g.lineTo(x, y) : g.moveTo(x, y)); g.closePath(); g.fill(); g.restore(); };
    const map = L.canvasTex(512, (g, n) => {
      g.fillStyle = hex; g.fillRect(0, 0, n, n);
      L.blotches(g, n, 26, 50, 150, 0.14, '214,206,170'); L.blotches(g, n, 40, 20, 90, 0.16, '20,18,12'); L.blotches(g, n, 22, 30, 100, 0.2, '120,86,50');
      for (let i = 0; i < 70; i++) { const x = Rr(0, n), y = Rr(0, n), l = Rr(30, 170), gr = g.createLinearGradient(0, y, 0, y + l); gr.addColorStop(0, `rgba(40,30,18,${Rr(0.08, 0.3)})`); gr.addColorStop(1, 'rgba(40,30,18,0)'); g.fillStyle = gr; g.fillRect(x, y, Rr(2, 9), l); }
      if (o.seams !== false) { g.strokeStyle = 'rgba(18,16,12,0.6)'; g.lineWidth = 3; for (const t of [0.5, 256.5, 511]) { g.beginPath(); g.moveTo(t, 0); g.lineTo(t, n); g.moveTo(0, t); g.lineTo(n, t); g.stroke(); } }
      for (const c of chips) if (c.r > 6 && rnd() < 0.7) { const l = Rr(20, 80), gr = g.createLinearGradient(0, c.y, 0, c.y + l); gr.addColorStop(0, 'rgba(112,58,24,0.5)'); gr.addColorStop(1, 'rgba(112,58,24,0)'); g.fillStyle = gr; g.fillRect(c.x - 3, c.y, Rr(3, 8), l); }
      g.fillStyle = 'rgba(70,42,24,0.55)'; for (const c of chips) chip(g, c, 1.45);
      for (const c of chips) { g.fillStyle = rnd() < 0.72 ? '#7d8283' : '#6b4023'; chip(g, c, 0.95); }
      for (let i = 0; i < 46; i++) { g.strokeStyle = `rgba(${rnd() < 0.6 ? '205,205,190' : '30,26,20'},${Rr(0.12, 0.4)})`; g.lineWidth = Rr(0.8, 2); const x = Rr(0, n), y = Rr(0, n); g.beginPath(); g.moveTo(x, y); g.lineTo(x + Rr(-60, 60), y + Rr(-14, 14)); g.stroke(); }
      L.speckle(g, n, 5000, 0.14);
    });
    const bump = L.canvasTex(512, (g, n) => { g.fillStyle = '#a0a0a0'; g.fillRect(0, 0, n, n); g.fillStyle = '#505050'; for (const c of chips) chip(g, c, 1.1); L.speckle(g, n, 2500, 0.1); }, false);
    return std({ map, bumpMap: bump, bumpScale: 0.6, roughness: 0.72, metalness: 0.12 });
  }
  const blotched = (hex, sp, o) => std(Object.assign({ map: L.canvasTex(256, (g, n) => { g.fillStyle = hex; g.fillRect(0, 0, n, n); for (const [c, r0, r1, a, col] of sp) L.blotches(g, n, c, r0, r1, a, col); L.speckle(g, n, 2200, 0.14); }) }, o));
  const GR = '#475c36', CR = '#aca488', green = farm(GR), cream = farm(CR, { chips: 120, big: 6 }), greenP = farm(GR, { seams: false, chips: 100 }), creamP = farm(CR, { seams: false, chips: 90, big: 7 });
  const brass = blotched('#80662c', [[26, 20, 60, 0.3, '44,28,10'], [12, 8, 22, 0.34, '70,118,98'], [10, 10, 30, 0.14, '240,200,120']], { roughness: 0.36, metalness: 0.62, envMapIntensity: 1.7 });
  const galv = blotched('#7c8487', [[50, 8, 34, 0.34, '44,52,58'], [40, 6, 26, 0.22, '214,222,224'], [10, 6, 18, 0.4, '116,68,34']], { roughness: 0.42, metalness: 0.45, envMapIntensity: 1.1 });
  const rubber = std({ map: L.canvasTex(256, (g, n) => { g.fillStyle = '#26322b'; g.fillRect(0, 0, n, n); L.blotches(g, n, 40, 10, 50, 0.4, '8,10,8'); L.blotches(g, n, 26, 10, 40, 0.25, '132,112,80'); g.fillStyle = 'rgba(186,190,160,0.5)'; g.fillRect(0, n * 0.26, n, n * 0.07); g.fillStyle = 'rgba(0,0,0,0.35)'; for (let i = 0; i < 16; i++) g.fillRect(i * 16, 0, 5, n); }), roughness: 0.42, metalness: 0.05, envMapIntensity: 1 });
  // the water behind the glass: deep teal, lit from inside, a web of light on it
  const waterM = (() => {
    const map = L.canvasTex(256, (g, n) => {
      g.fillStyle = '#0a5a5c'; g.fillRect(0, 0, n, n); L.blotches(g, n, 26, 24, 80, 0.6, '2,30,42'); L.blotches(g, n, 22, 16, 60, 0.5, '30,176,158');
      for (const [bl, a, w] of [[4, 0.4, 7], [1.2, 0.3, 2.5]]) { g.filter = `blur(${bl}px)`; for (let i = 0; i < 26; i++) { const x = Rr(0, n), y = Rr(0, n), r = Rr(18, 40); g.strokeStyle = `rgba(110,240,214,${Rr(0.4, 1) * a})`; g.lineWidth = w; g.beginPath(); for (let j = 0; j <= 24; j++) { const t = j / 24 * Math.PI * 2, q = r * (1 + 0.16 * Math.sin(t * 3 + i) + 0.08 * Math.sin(t * 5 + 2 * i)); g.lineTo(x + Math.cos(t) * q, y + Math.sin(t) * q * 0.75); } g.stroke(); } }
      g.filter = 'none'; for (let i = 0; i < 46; i++) { g.fillStyle = `rgba(190,255,238,${Rr(0.2, 0.7)})`; g.beginPath(); g.arc(Rr(0, n), Rr(0, n), Rr(0.8, 2.6), 0, 7); g.fill(); }
    });
    const m = std({ map, emissive: '#ffffff', emissiveMap: map, emissiveIntensity: 0.62, roughness: 0.14, metalness: 0 }); m.userData.glow = '#3f7a70'; return m;
  })();
  const pool = waterM.clone(); pool.color = new THREE.Color('#8a9a98'); pool.emissiveIntensity = 0.5; pool.roughness = 0.5; pool.envMapIntensity = 0.12; pool.userData = { glow: '#2a5a52' };

  // ---- builders. A point is [x px, height, y px]; parts in a turned group (`par`) use the same units inside it
  const P = ([x, h, y]) => new THREE.Vector3(x * k, h, y * k), O = (o = {}) => Object.assign({ parent: G, dirt: 0 }, o);
  const turnTo = (x, h, y, yaw = 0, pitch = 0) => { const g = L.group(x * k, h, y * k, yaw, G); g.rotation.order = 'YZX'; g.rotation.z = pitch; return g; };
  function rod(a, b, r, mat, o) {
    const A = P(a), B = P(b), d = B.clone().sub(A), geo = new THREE.CylinderGeometry((o && o.r2 || r) * k, r * k, d.length(), o && o.seg || 8, 1);
    const m = L.mesh(geo, mat, 0, 0, 0, O(o)); m.position.copy(A).add(B).multiplyScalar(0.5); m.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), d.normalize()); return m;
  }
  function hose(pts, r, o = {}) {
    const c = new THREE.CatmullRomCurve3(pts.map(P), false, 'centripetal'), len = c.getLength(), geo = new THREE.TubeGeometry(c, o.seg ?? Math.ceil(len * 14), r * k, 10);
    const uv = geo.attributes.uv; for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * len / 1.6, uv.getY(i));
    return L.mesh(geo, o.mat ?? rubber, 0, 0, 0, O(o));
  }
  // a turned part along +x (or up, `up: true`): crisp steps along its profile [[along px, radius px], ...], round about it
  function turn(prof, mat, x = 0, h = 0, y = 0, o = {}) {
    const S = o.seg ?? 32, pos = [], nor = [], uv = [], idx = [], rm = Math.max(...prof.map(p => p[1])) * k;
    for (let i = 0; i < prof.length - 1; i++) {
      const [s0, r0] = prof[i], [s1, r1] = prof[i + 1], ds = s1 - s0, dr = r1 - r0, l = Math.hypot(ds, dr); if (l < 1e-6) continue;
      const b = pos.length / 3, flat = o.flat;
      for (let j = 0; j <= S; j++) for (const [s, r] of [[s0, r0], [s1, r1]]) {
        const a = j / S * Math.PI * 2 + (o.a0 ?? 0), c = Math.cos(a), z = Math.sin(a);
        pos.push(s * k, r * k * c, r * k * z); nor.push(-dr / l, ds / l * c, ds / l * z); uv.push(j / S * Math.PI * rm, s * k / 2 + (dr ? r * k / 2 : 0));
      }
      for (let j = 0; j < S; j++) { const q = b + j * 2; idx.push(q, q + 2, q + 1, q + 2, q + 3, q + 1); }
    }
    let g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(idx);
    if (S < 9) { g = g.toNonIndexed(); g.computeVertexNormals(); }
    if (o.up) g.rotateZ(Math.PI / 2);
    return L.mesh(g, mat, x * k, h, y * k, O(o));
  }
  const nut = (s, w, r, mat, x, h, y, o) => turn([[s, 0], [s, r], [s + w, r], [s + w, 0]], mat, x, h, y, Object.assign({ seg: 6 }, o));
  // a bolted pipe flange across a turned part
  function flange(s, r, par, o = {}) {
    turn([[s - 1.4, 0], [s - 1.4, r], [s + 1.4, r], [s + 1.4, 0]], o.mat ?? steel, 0, 0, 0, { parent: par, seg: 24 });
    for (let i = 0; i < 8; i++) { const a = (i + 0.5) / 8 * Math.PI * 2; rod([s - 2.4, Math.cos(a) * (r - 1.3) * k, Math.sin(a) * (r - 1.3)], [s + 2.4, Math.cos(a) * (r - 1.3) * k, Math.sin(a) * (r - 1.3)], 0.75, bolt, { parent: par, seg: 6 }); }
  }
  // a cylinder tank lying along x with dished ends, steel straps round it
  function drum(x0, x1, h, y, r, mat, straps = [], ends = mat, xe = 0) {
    const e = r * 0.42, prof = [], n = 9;
    for (let i = 0; i <= n; i++) { const a = i / n * Math.PI / 2; prof.push([x0 + e - Math.cos(a) * e, Math.sin(a) * r]); }
    for (let i = n; i >= 0; i--) { const a = i / n * Math.PI / 2; prof.push([x1 - e + Math.cos(a) * e, Math.sin(a) * r]); }
    const co = { seg: 48, dirt: 0.5, dirtH: 0.9 }, cut = [prof.slice(0, n + 1), prof.slice(n + 1)];
    if (ends === mat) turn(prof, mat, 0, h, y, co); else { turn([...cut[0], [x0 + xe, r]], ends, 0, h, y, co); turn([[x0 + xe, r], [x1 - xe, r]], mat, 0, h, y, co); turn([[x1 - xe, r], ...cut[1]], ends, 0, h, y, co); }
    for (const x of straps) turn([[x - 1.8, r], [x - 1.8, r + 0.9], [x + 1.8, r + 0.9], [x + 1.8, r]], steel, 0, h, y, { seg: 40 });
  }
  // the sight glass: a slot of lit water let into the top of a drum, a bolted steel frame and level ticks (no numbers)
  function sight(xa, xb, h, y, r, w, o = {}) {
    const th = w / r, geo = new THREE.CylinderGeometry((r + 0.5) * k, (r + 0.5) * k, (xb - xa) * k, 12, 1, true, Math.PI / 2 - th / 2, th); geo.rotateZ(Math.PI / 2);
    const uv = geo.attributes.uv, pa = geo.attributes.position; for (let i = 0; i < uv.count; i++) uv.setXY(i, pa.getX(i) / 2.2, pa.getZ(i) / 2.2);
    L.mesh(geo, waterM, (xa + xb) / 2 * k, h, y * k, O({ cast: false }));
    const ht = h + (r + 0.6) * Math.cos(th / 2) * k, dy = r * Math.sin(th / 2);
    for (const s of [-1, 1]) rod([xa - 1, ht, y + s * (dy + 0.6)], [xb + 1, ht, y + s * (dy + 0.6)], 1.3, o.frame ?? steel);
    for (const x of [xa - 0.8, xb + 0.8]) { rod([x, ht, y - dy], [x, h + (r + 0.9) * k, y], 1.5, o.frame ?? steel); rod([x, h + (r + 0.9) * k, y], [x, ht, y + dy], 1.5, o.frame ?? steel); }
    for (let x = xa + (o.step ?? 10); x < xb - 3; x += o.step ?? 10) rod([x, h + (r + 0.8) * k, y - dy * 0.1], [x, ht, y + dy], 0.55, dark);
  }
  // bare metal along the edges of a painted plate: chips a few px long, scattered where boots and tools catch it
  function wear(pts, h, dens = 0.5) {
    const v = [];
    for (let i = 0; i < pts.length; i++) {
      const [x0, y0] = pts[i], [x1, y1] = pts[(i + 1) % pts.length], l = Math.hypot(x1 - x0, y1 - y0), tx = (x1 - x0) / l, ty = (y1 - y0) / l;
      let nx = -ty, ny = tx; const c = pts.reduce((a, p) => [a[0] + p[0] / pts.length, a[1] + p[1] / pts.length], [0, 0]);
      if ((c[0] - x0) * nx + (c[1] - y0) * ny < 0) { nx = -nx; ny = -ny; }
      for (let s = Rr(0, 6); s < l - 2;) {
        const w = Math.min(1.2 + Math.pow(rnd(), 2) * 7, l - s), d = Rr(0.5, 1.8), a = 0.7, Pt = (u, q) => [(x0 + tx * u + nx * q) * k, h + 0.004, (y0 + ty * u + ny * q) * k];
        const A = Pt(s, a), B = Pt(s + w, a), C = Pt(s + w * Rr(0.6, 0.95), a + d), D = Pt(s + w * Rr(0.05, 0.4), a + d * Rr(0.6, 1.2));
        v.push(...A, ...B, ...C, ...A, ...C, ...D); s += w + (rnd() < 0.62 ? Rr(0.5, 3) : Rr(8, 34) * 0.5 / dens);
      }
    }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(v, 3)); const n = new Float32Array(v.length); for (let i = 1; i < n.length; i += 3) n[i] = 1;
    g.setAttribute('normal', new THREE.BufferAttribute(n, 3)); g.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(v.length / 3 * 2), 2));
    const m = bare.clone(); m.side = THREE.DoubleSide; m.polygonOffset = true; m.polygonOffsetFactor = -1; return L.mesh(g, m, 0, 0, 0, O({ cast: false }));
  }
  const plate = (pts, y0, hgt, mat, o = {}) => { const m = ext(poly(pts), y0, hgt, mat, Object.assign({ bevel: 0.05 }, o)); if (o.wear !== 0) wear(pts, y0 + hgt, o.wear); return m; };
  const box4 = (x, y, w, h) => [[x, y], [x + w, y], [x + w, y + h], [x, y + h]];
  const mir = (pts, s) => pts.map(([x, y]) => [x, s * y]);
  // mud: splashes of field soil thrown up by the running gear
  function mud(x, y, w, h, y0, amt = 1, seed = 1) {
    const t = L.canvasTex(256, (g, n) => {
      let sd = Math.abs(seed) * 7919 + 13; const r = () => (sd = (sd * 9301 + 49297) % 233280) / 233280;
      for (let i = 0; i < 26 * amt; i++) { const cx = r() * n, cy = r() * n, q = 20 + r() * 50, gr = g.createRadialGradient(cx, cy, 0, cx, cy, q); gr.addColorStop(0, `rgba(104,76,46,${0.15 + r() * 0.3})`); gr.addColorStop(1, 'rgba(104,76,46,0)'); g.fillStyle = gr; g.fillRect(cx - q, cy - q, 2 * q, 2 * q); }
      for (let i = 0; i < 26 * amt; i++) {
        const cx = r() * n, cy = r() * n, q = 3 + r() * r() * r() * 24; g.fillStyle = `rgba(${r() < 0.5 ? '78,56,34' : '112,84,54'},${0.3 + r() * 0.4})`;
        g.beginPath(); for (let j = 0; j < 11; j++) { const a = j / 11 * Math.PI * 2, e = q * (0.6 + r() * 0.7); g.lineTo(cx + Math.cos(a) * e, cy + Math.sin(a) * e); } g.closePath(); g.fill();
        for (let j = 0; j < 9; j++) { const a = r() * 7, e = q * (1.2 + r() * 1.5); g.beginPath(); g.arc(cx + Math.cos(a) * e, cy + Math.sin(a) * e, 0.8 + r() * 2.4, 0, 7); g.fill(); }
      }
    });
    const m = new THREE.MeshStandardMaterial({ map: t, transparent: true, roughness: 0.95, depthWrite: false }), geo = new THREE.PlaneGeometry(w * k, h * k); geo.rotateX(-Math.PI / 2);
    const uv = geo.attributes.uv; for (let i = 0; i < 4; i++) uv.setXY(i, uv.getX(i) * w / 64 + seed * 0.37, uv.getY(i) * h / 64);
    const o = new THREE.Mesh(geo, m); o.position.set((x + w / 2) * k, y0 + 0.007, (y + h / 2) * k); o.userData.decal = true; o.receiveShadow = true; G.add(o);
  }
  // the Lancer sensor-slit eye, a glowing bracket pointing forward, its tip at x
  const slit = (x, y0, w = 14) => ext(poly([[x - 6, -w], [x, -5], [x, 5], [x - 6, w], [x - 10.5, w - 2], [x - 5, 4], [x - 5, -4], [x - 10.5, -w + 2]]), y0, 0.1, eye(TEAM, 1.3, 0.32), { bevel: 0.01, cast: false });
  // an LED bar on a nose chamfer from (ax, ay) to (bx, by), and its mirror
  function leds(ax, ay, bx, by, y0, h = 0.18) {
    const dx = bx - ax, dy = by - ay, l = Math.hypot(dx, dy), nx = dy / l * 0.9, ny = -dx / l * 0.9;
    for (const s of [-1, 1]) strip(ax + dx * 0.2 + nx, s * (ay + dy * 0.2 + ny), ax + dx * 0.8 + nx, s * (ay + dy * 0.8 + ny), 3.4, y0, h, lamp, { cast: false });
  }
  const beacon = (x, y, h) => { disc(x, y, 3.6, h, 0.06, dark); disc(x, y, 2.6, h + 0.04, 0.14, amber, { cast: false }); };
  const cap = (x, y, r, h) => { turn([[0, r + 1.6], [1.6, r + 1.6], [1.6, r], [3.6, r], [3.6, 0]], iron, x, h, y, { up: true, seg: 24 }); rod([x - r, h + 4.2 * k, y], [x + r, h + 4.2 * k, y], 0.9, steel); };
  // a hand valve: a spoked wheel on a stub
  function valve(x, y, h, r = 5) {
    rod([x, h, y], [x, h + 0.22, y], 1.4, steel); L.hoop(r * k, 0.85 * k, rustRed, x * k, h + 0.22, y * k, O());
    for (const a of [0.3, 1.35, 2.4]) rod([x - Math.cos(a) * r, h + 0.22, y - Math.sin(a) * r], [x + Math.cos(a) * r, h + 0.22, y + Math.sin(a) * r], 0.6, rustRed);
  }
  const rustRed = M.plain('#8a3d24', 0.6, 0.2);
  // two tracks caked with field mud, the army's skirts over them with the team strips and bolts
  function tracks(xr, xf, y, w, r, sk, lit = true) {
    for (const s of [-1, 1]) {
      track(xr, xf, s * y, w, r, { pitch: 0.29, link: M.plain('#2a2622', 0.75, 0.3), cleat: M.plain('#564c40', 0.75, 0.25) });
      const wo = s * (y + w / 2 - 0.6), rr0 = r / k * 0.62, nw = Math.round((xf - xr) / 27);
      for (let i = 0; i <= nw; i++) {
        const e = i === 0 || i === nw, q = e ? r / k * 0.86 : rr0, x = xr + r / k + (xf - xr - 2 * r / k) * i / nw, hw = turnTo(x, e ? r + 0.05 : rr0 * k + 0.12, wo, -s * Math.PI / 2);
        turn([[0, q], [2.2, q], [2.2, q * 0.78], [1.2, q * 0.7], [1.2, q * 0.34], [3, q * 0.3], [3, 0]], e ? iron : greenP, 0, 0, 0, { parent: hw, seg: 24 });
      }
      rect(xr + 14, wo - (s > 0 ? 0 : 2), xf - xr - 28, 2, 2 * r - 0.16, 0.1, iron, { dirt: 0 });
      const [y0, y1] = sk, pts = mir([[xf - 6, y0], [xf - 18, y1], [xr + 10, y1], [xr + 1, y1 - 6], [xr + 1, y0]], s);
      plate(pts, 2 * r - 0.34, 0.5, armor, { bevel: 0.05, wear: 0.4 });
      const h = 2 * r + 0.17; if (lit) strip(xr + 14, s * (y1 - 5), xf - 24, s * (y1 - 5), 3, h, 0.02, glow);
      for (let x = xr + 22; x < xf - 26; x += 25) disc(x, s * (y1 - 1.6), 0.9, h - 0.01, 0.03, bolt, { seg: 8 });
      mud(xr + 10, s < 0 ? 2 - y1 : y0, xf - xr - 29, y1 - y0 - 2, h, 1.1, 5 + s);
    }
  }

  // ======================================================================== A: Rain Gun, a travelling irrigator
  function rainGun() {
    const cx = -38;
    tracks(-109, 34, 53, 23, 0.42, [46, 63], false);
    ext(poly([[42, -15], [29, -43], [-98, -43], [-108, -34], [-108, 34], [-98, 43], [29, 43], [42, 15]]), 0.34, 0.62, armor, { bevel: 0.08, dirt: 0.6 });
    plate([[37, -15], [25, -39], [-95, -39], [-104, -31], [-104, 31], [-95, 39], [25, 39], [37, 15]], 0.95, 0.07, green);
    mud(-100, -30, 124, 60, 1.022, 0.8, 3);
    // the nose: a low armoured brow with the sensor slit, the lamps on its chamfers
    plate([[42, -12], [33, -32], [22, -37], [22, 37], [33, 32], [42, 12]], 1.0, 0.22, greenP); slit(41.5, 1.19, 14); leds(42, 15, 29, 43, 0.6);
    // the hose tray round the tank: a dished steel pan, the hose wound on it in two layers, cream keepers over it
    turn([[0, 0], [0, 65], [4, 67], [5, 67], [5, 63], [1.6, 62], [1.6, 0]], iron, cx, 1.02, 0, { up: true, seg: 64 });
    const wind = [];
    for (let i = 0; i <= 200; i++) {
      const t = i / 200, turns = 5.4, a = 0.5 + t * turns * Math.PI * 2, u = t * turns, lay = u < 3.05 ? 0 : 1, r = lay ? 42.6 + Math.min(2.4, u - 3.05) * 6.2 + 0.4 * Math.sin(a * 2.3) : 58.4 - u * 6.2;
      wind.push([cx + Math.cos(a) * r, 1.21 + (lay ? 0.17 : 0) + 0.012 * Math.sin(a * 3), Math.sin(a) * r]);
    }
    hose(wind, 3.4, { seg: 560 });
    for (const s of [-1, 1]) for (const [a0, a1] of [[48, 88], [92, 132]]) { const sh = new THREE.Shape(), q = Math.PI / 180; sh.absarc(cx * k, 0, 66.4 * k, s * a0 * q, s * a1 * q, s < 0); sh.absarc(cx * k, 0, 63.6 * k, s * a1 * q, s * a0 * q, s > 0); ext(sh, 1.02 + 5 * k, 0.03, glow, { bevel: 0, cast: false }); }
    for (let i = 0; i < 6; i++) {
      const a = (i + 0.5) / 6 * Math.PI * 2, c = Math.cos(a), s = Math.sin(a), at = (r, h) => [cx + c * r, h, s * r];
      rod(at(61, 1.05), at(61, 1.54), 1.7, creamP); rod(at(61, 1.54), at(36, 1.7), 1.8, creamP); disc(cx + c * 61, s * 61, 2.6, 1.54, 0.07, steel, { seg: 12 });
    }
    // the round tank: cream staves, a hooped rim, a glass roof over the lit water, cream ribs across the glass
    const ht = 1.98;
    L.cyl(35 * k, ht - 1.02, cream, cx * k, 1.02, 0, O({ seg: 56, dirt: 0.5 }));
    for (const h of [1.6, 1.82]) L.hoop(35 * k, 0.7 * k, steel, cx * k, h, 0, O());
    L.cyl(31 * k, 0.012, pool, cx * k, ht, 0, O({ seg: 56, cast: false }));
    turn([[0, 35.6], [1.2, 35.6], [2, 34.8], [2, 31.4], [0, 30.8]], creamP, cx, ht - 0.02, 0, { up: true, seg: 56 });
    for (let i = 0; i < 18; i++) { const a = i / 18 * Math.PI * 2; disc(cx + Math.cos(a) * 33.2, Math.sin(a) * 33.2, 0.8, ht + 0.055, 0.02, bolt, { seg: 6 }); }
    for (let i = 0; i < 8; i++) { const a = (i + 0.5) / 8 * Math.PI * 2, c = Math.cos(a), s = Math.sin(a); rod([cx + c * 17, ht + 0.05, s * 17], [cx + c * 32, ht + 0.05, s * 32], 1.1, creamP); }
    // the ring turntable: a toothed slewing ring, its green deck, the yoke
    const T = 34, gp = []; for (let i = 0; i < T; i++) for (const [q, r] of [[0, 17.6], [0.2, 20], [0.55, 20], [0.75, 17.6]]) { const a = (i + q) / T * Math.PI * 2; gp.push([cx + Math.cos(a) * r, Math.sin(a) * r]); }
    ext(poly(gp), ht + 0.04, 0.1, steel, { bevel: 0.015 });
    turn([[0, 16], [2.6, 16], [3.4, 15], [3.4, 0]], greenP, cx, ht + 0.13, 0, { up: true, seg: 40 });
    for (let i = 0; i < 10; i++) { const a = i / 10 * Math.PI * 2; disc(cx + Math.cos(a) * 13.4, Math.sin(a) * 13.4, 0.9, ht + 0.26, 0.03, bolt, { seg: 6 }); }
    const hy = ht + 0.24, hg = 2.74;
    for (const s of [-1, 1]) { plate(mir([[cx - 13, 9.5], [cx + 11, 9.5], [cx + 11, 13], [cx - 13, 13]], s), hy, 0.66, greenP, { bevel: 0.02 }); turn([[0, 4.6], [2, 4.6], [2, 0]], steel, cx, hg, 0, { parent: turnTo(cx, hg, s * 13, -s * Math.PI / 2), seg: 20 }).position.set(0, 0, 0); }
    // the gun: cast breech and barrel in green, a galvanised reach, the brass ring nozzle; stays from outriggers
    const g = turnTo(cx, hg, 0, 0, 0.055);
    turn([[-17, 0], [-17, 7.4], [-15, 9], [-3, 10], [9, 10], [13, 8.8], [58, 7.2]], greenP, 0, 0, 0, { parent: g });
    turn([[58, 6.5], [113, 5]], galv, 0, 0, 0, { parent: g }); flange(14, 11.2, g); flange(58, 9.8, g); flange(113, 8.4, g, { mat: brass });
    turn([[114, 6.8], [120, 6.8], [122, 5.6], [128, 5.6], [128.6, 6.4], [130.4, 6.4], [131, 5.4], [145, 4.4], [145.5, 6.6], [147, 7.3], [153, 7.3], [154.5, 6.4], [154.5, 3.8], [148, 3.2], [148, 0]], brass, 0, 0, 0, { parent: g });
    turn([[148.6, 3.1], [148.7, 0]], waterM, 0, 0, 0, { parent: g, cast: false });
    for (const x of [30, 84]) turn([[x - 1.6, x < 50 ? 8.9 : 6.6], [x + 1.6, x < 50 ? 8.9 : 6.6]], creamP, 0, 0, 0, { parent: g });
    // stays: a king post and wires over the top, two struts out from the yoke to hold it steady in plan
    for (const s of [-1, 1]) { rod([0, 0.1, s * 9], [2, 0.86, 0], 1.3, galv, { parent: g }); rod([-8, 0.05, s * 17], [57, 0.02, s * 8.4], 1.1, galv, { parent: g }); rod([57, 0.02, s * 8.4], [112, 0, s * 7.8], 1, galv, { parent: g }); }
    rod([-8, 0.05, -17], [-8, 0.05, 17], 1.7, steel, { parent: g }); rod([2, 0.86, 0], [58, 0.35, 0], 0.8, bare, { parent: g }); rod([2, 0.86, 0], [-36, 0.2, 0], 0.8, bare, { parent: g });
    hose([[-4, 0.3, 10], [12, 0.36, 10.5], [40, 0.2, 8.6], [80, 0.14, 7.4], [111, 0.14, 7.4]], 1.3, { parent: g });
    // the counterweight on its two arms, the feed hose looping up from the pump into the breech
    for (const s of [-1, 1]) rod([-8, 0, s * 8], [-38, 0.02, s * 9], 1.8, steel, { parent: g });
    const cw = new THREE.Group(); cw.position.set(0, -0.2, 0); g.add(cw);
    ext(rr(-47, -13, 12, 26, 3), 0, 0.42, iron, { bevel: 0.05, parent: cw }); ext(rr(-45, -13.4, 3, 26.8, 0.5), 0.41, 0.02, R.hazard('#c99a34'), { bevel: 0.005, parent: cw });
    hose([[-92, 1.3, 20], [-90, 1.9, 21], [-78, 2.55, 16], [-66, 2.86, 6], [-53, 2.72, 0]], 4, {}); turn([[0, 6.2], [6, 6.2], [6, 4.4], [9, 4.4]], brass, -54, 2.7, 0, {});
    // tail: the pump, its grille and exhaust, brake lenses and team lights
    ext(rr(-106, -36, 18, 28, 3), 1.02, 0.4, greenP, { bevel: 0.05 }); for (let y = -32; y < -11; y += 5) rect(-103.5, y, 13, 2.4, 1.42, 0.02, black, { dirt: 0, cast: false });
    turn([[0, 11], [5, 11], [7, 9], [7, 0]], iron, -93, 1.02, 21, { up: true, seg: 28 }); turn([[0, 5], [9, 5], [9, 6.4], [11, 6.4], [11, 0]], brass, -93, 1.02, 21, { up: true, seg: 24 });
    hose([[-93, 1.22, 31], [-90, 1.2, 38], [-86, 1.18, 42], [-78, 1.2, 40]], 2.4); valve(30, -26, 1.22, 4.4); beacon(30, 25, 1.22);
    tail(-109, 34, 22);
    L.mark('nozzle', 155 * k, 0, 0, g); L.mark('tank', cx * k, ht, 0, G); return [117, -110];
  }
  // rear lights and brake lenses, as the other robots carry them
  function tail(x, yl, yb, h = 0.5) { for (const s of [-1, 1]) { rect(x - 1, s * yl - 4, 3.5, 8, h, 0.34, glow, { dirt: 0, cast: false }); brake(x, s * yb - 3.5, 5, 7, h + 0.4); } }

  // ======================================================================== B: Impact, a lawn sprinkler gone to war
  function impact() {
    const wy = 60, wx = [66, -68];
    // four tall narrow row-crop wheels on portal legs, cream rims, green mudguards with the team strips
    for (const x of wx) for (const s of [-1, 1]) {
      const w = tyre(x, s * wy, 27, 15, { blocks: 18 }); w.traverse(o => { if (o.isMesh && o.material.color.getHexString() === '4a4c50') o.material = M.plain('#544b40', 0.85); });
      for (const q of [-1, 1]) {
        const wg = L.group(0, 0, q * 7.4 * k, -q * Math.PI / 2, w), W = o => Object.assign({ parent: wg }, o);
        turn([[0, 25], [1.6, 22.5], [1.6, 19], [0, 17]], M.plain('#1d1e1f', 0.9), 0, 0, 0, W()); turn([[0, 17.4], [1.8, 17.2], [1.8, 15], [-2.4, 13.4], [-2.4, 7.4], [-0.6, 6.8], [-0.6, 5], [3, 4.6], [3, 0]], creamP, 0, 0, 0, W());
        for (let i = 0; i < 8; i++) { const a = i / 8 * Math.PI * 2; turn([[-2.4, 1.1], [-0.6, 1.1], [-0.6, 0]], bolt, 0, Math.cos(a) * 10.4 * k, Math.sin(a) * 10.4, W({ seg: 6 })); }
        turn([[3, 2.4], [4.2, 2], [4.2, 0]], iron, 0, 0, 0, W({ seg: 6 }));
      }
      plate(box4(x - 21, s < 0 ? -62 : 51, 42, 11), 2.16, 0.1, greenP, { bevel: 0.03 }); strip(x - 16, s * 58.5, x + 16, s * 58.5, 2.6, 2.265, 0.02, glow);
      // the leg: a box arm out from the frame, a drop leg to the hub, a hydraulic ram and a brace
      plate(mir([[x - 6, 12], [x + 6, 12], [x + 4.5, 52], [x - 4.5, 52]], s), 1.86, 0.3, greenP, { bevel: 0.04 });
      ext(rr(x - 5, s < 0 ? -52 : 46, 10, 6, 1.5), 0.85, 1.3, iron, { bevel: 0.03, dirt: 0.8 });
      const d = x > 0 ? -1 : 1; rod([x + d * 9, 1.72, s * 13], [x + d * 8, 2.0, s * 36], 2.6, iron); rod([x + d * 8, 2.0, s * 34], [x + d * 3, 2.14, s * 49], 1.4, M.chrome);
      mud(x - 19, s < 0 ? -60 : 52, 38, 8, 2.262, 0.8, 11 + x + s);
    }
    // the frame down the middle and its green deck
    ext(poly([[84, -13], [-92, -13], [-97, -9], [-97, 9], [-92, 13], [84, 13]]), 1.2, 0.45, armor, { bevel: 0.06, dirt: 0.5 });
    plate([[48, -13], [-56, -13], [-56, 13], [48, 13]], 1.62, 0.08, green);
    // two saddle tanks in cream, hung either side, each with its long sight glass, a lid and straps
    for (const s of [-1, 1]) {
      const y = s * 31.5, h = 1.72, r = 17.2;
      drum(-54, 50, h, y, r, green, [-38, 34], green, 16); sight(-26, 23, h, y, r, 10.5);
      for (const q of [-34.6, 26.6]) turn([[q, r], [q, r + 0.35], [q + 4.4, r + 0.35], [q + 4.4, r]], creamP, 0, h, y, { seg: 40 }); cap(43.5, y, 4.6, h + 15.6 * k); 
      for (const x of [-38, 34]) ext(rr(x - 4, s < 0 ? -30 : 12, 8, 18, 1), 1.0, 0.45, iron, { bevel: 0.03 });
      hose([[52, 1.62, y - s * 4], [58, 1.5, y - s * 8], [52, 1.66, s * 12], [30, 1.86, s * 9], [10, 1.92, s * 8]], 2.6);
      
    }
    // the driver's hood at the nose: a green wedge, a cream roof, the slit and lamps
    ext(poly([[96, -11], [84, -23], [52, -23], [52, 23], [84, 23], [96, 11]]), 1.15, 0.72, armor, { bevel: 0.07, dirt: 0.5 });
    plate([[92, -10], [81, -20], [53, -20], [53, 20], [81, 20], [92, 10]], 1.85, 0.16, greenP); plate(box4(64, -16, 12, 32), 2.0, 0.06, creamP, { bevel: 0.02 });
    slit(91.5, 1.98, 13); leds(96, 11, 84, 23, 1.42); beacon(59.5, 14, 2.02);
    // the engine deck at the tail
    ext(poly([[-56, -22], [-92, -22], [-98, -16], [-98, 16], [-92, 22], [-56, 22]]), 1.15, 0.66, armor, { bevel: 0.07, dirt: 0.5 }); plate([[-58, -19], [-90, -19], [-95, -14], [-95, 14], [-90, 19], [-58, 19]], 1.79, 0.12, greenP);
    rect(-91, -13, 20, 26, 1.91, 0.03, dark, { dirt: 0 }); for (let y = -11; y < 12; y += 4.4) rect(-89.5, y, 17, 2, 1.94, 0.012, black, { dirt: 0, cast: false });
    L.cyl(2.8 * k, 0.75, iron, -64 * k, 1.9, -14 * k, O({ soot: 0.4 })); disc(-64, -14, 1.9, 2.65, 0.01, black); disc(-64, 13, 3.2, 1.91, 0.06, steel);
    tail(-98, 17, 8, 1.2);
    // the pedestal: a ring base, the toothed trip collar with its two stops, the brass sleeve the head turns on
    const px = -8, hb = 1.7;
    turn([[0, 17], [3, 17], [5, 14.5], [8, 12.5], [8, 0]], greenP, px, hb, 0, { up: true, seg: 40 }); for (let i = 0; i < 10; i++) { const a = i / 10 * Math.PI * 2; disc(px + Math.cos(a) * 15.6, Math.sin(a) * 15.6, 1, hb + 0.13, 0.04, bolt, { seg: 6 }); }
    const gp = []; for (let i = 0; i < 30; i++) for (const [q, r] of [[0, 12.4], [0.25, 14.4], [0.5, 14.4], [0.75, 12.4]]) { const a = (i + q) / 30 * Math.PI * 2; gp.push([px + Math.cos(a) * r, Math.sin(a) * r]); }
    ext(poly(gp), 2.02, 0.12, steel, { bevel: 0.015 }); for (const a of [2.2, -1.9]) rod([px + Math.cos(a) * 13, 2.16, Math.sin(a) * 13], [px + Math.cos(a) * 20, 2.3, Math.sin(a) * 20], 1.6, brass);
    turn([[0, 9.5], [6, 9.5], [6, 8], [16, 8]], brass, px, 2.12, 0, { up: true, seg: 6 });
    // the head: the brass body and its long nozzle, a short spreader nozzle behind
    const hh = 2.84, g = turnTo(px, hh, 0, 0, 0.06);
    turn([[-13, 0], [-12, 6], [-8, 10], [7, 11], [13, 9.6], [18, 8.6], [66, 7.2], [96, 6.4]], brass, 0, 0, 0, { parent: g });
    nut(95, 8, 9.4, brass, 0, 0, 0, { parent: g, a0: Math.PI / 6 }); turn([[103, 6.6], [106, 6.6], [118, 4.8], [118.6, 5.9], [122, 5.9], [122, 3.4], [116, 2.8], [116, 0]], brass, 0, 0, 0, { parent: g });
    turn([[116.5, 2.7], [116.6, 0]], waterM, 0, 0, 0, { parent: g, cast: false }); for (const x of [34, 64]) turn([[x - 1.3, 8.8], [x + 1.3, 8.6]], brass, 0, 0, 0, { parent: g });
    const g2 = turnTo(px, hh + 0.05, 0, Math.PI - 0.3, 0.12); turn([[6, 6], [26, 4.6]], brass, 0, 0, 0, { parent: g2 }); nut(26, 5, 6.4, steel, 0, 0, 0, { parent: g2 }); turn([[31, 4], [36, 3], [36, 0]], brass, 0, 0, 0, { parent: g2 });
    // the bridge over the pin, the pin, and the spring that snaps the arm back
    for (const s of [-1, 1]) rod([px + 2, hh + 0.2, s * 9.5], [px + 2, hh + 1.02, s * 9.5], 2, brass); rod([px + 2, hh + 1.02, -11], [px + 2, hh + 1.02, 11], 2.4, brass); 
    rod([px, hh + 0.3, 0], [px, hh + 1.2, 0], 2.2, steel); nut(0, 2.6, 4.4, bolt, px, hh + 1.12, 0, { up: true });
    const sp = []; for (let i = 0; i <= 90; i++) { const a = i / 90 * Math.PI * 2 * 4.5; sp.push([px + Math.cos(a) * (6 + i * 0.02), hh + 0.66 + i / 90 * 0.32, Math.sin(a) * (6 + i * 0.02)]); } hose(sp, 0.85, { mat: M.plain('#c3c9ca', 0.3, 0.5), seg: 260 });
    // the swinging arm: a long flat bar through the pin, a cupped spoon at its end, the cast counterweight behind
    const ga = turnTo(px, hh + 0.5, 0, 0.4, 0), A = o => Object.assign({ parent: ga, bevel: 0.03 }, o);
    ext(poly([[-34, -4.8], [-8, -6], [0, -10], [9, -7], [90, -4.2], [98, -1.6], [98, 4.2], [90, 4.2], [9, 7], [0, 10], [-8, 6], [-34, 4.8]]), 0, 0.14, galv, A()); ext(poly([[14, -1.4], [84, -0.9], [84, 0.9], [14, 1.4]]), 0.13, 0.08, galv, A({ bevel: 0.01 }));
    ext(R.shape(p => { p.m(94, -4); p.c(104, -5, 113, 0, 114, 10); p.l(110, 15); p.c(108, 6, 102, 3, 94, 5); p.l(94, -4); }), -0.34, 0.62, galv, A()); ext(rr(100, 8, 13, 9, 3), -0.36, 0.1, galv, A());
    ext(rr(-55, -13, 23, 26, 6), -0.16, 0.46, iron, A({ bevel: 0.07 })); for (const s of [-1, 1]) turn([[0, 3], [1.4, 3], [1.4, 0]], bolt, -43.5, 0.3, s * 6, { up: true, parent: ga, seg: 6 });
    ext(rr(-53, -13.4, 3.4, 26.8, 0.4), 0.29, 0.02, R.hazard('#c99a34'), A({ bevel: 0.005 }));
    L.mark('nozzle', 122 * k, 0, 0, g); L.mark('tank', -1.5 * k, 2.4, 31.5 * k, G); return [115, -101];
  }

  // ======================================================================== C: Pivot, a centre-pivot irrigator folded
  function pivot() {
    tracks(-98, 62, 45, 25, 0.42, [38, 56]);
    ext(poly([[76, -12], [62, -34], [-94, -34], [-103, -26], [-103, 26], [-94, 34], [62, 34], [76, 12]]), 0.34, 0.62, armor, { bevel: 0.08, dirt: 0.6 });
    plate([[71, -12], [59, -31], [-91, -31], [-99, -24], [-99, 24], [-91, 31], [59, 31], [71, 12]], 0.95, 0.07, green); mud(-96, -30, 152, 60, 1.022, 0.9, 9);
    // the long tank down the spine, its sight glass nearly as long
    const h = 1.62, r = 22; for (const x of [-84, -30, 24]) ext(rr(x - 5, -20, 10, 40, 1), 1.0, 0.35, iron, { bevel: 0.03 });
    drum(-104, 40, h, 0, r, cream, [-86, -31, 24], greenP, 18); sight(-78, 6, h, 0, r, 10, { step: 12 }); cap(-94, 0, 5, h + 19.4 * k); cap(15, 0, 5, h + 21.4 * k);
    for (const x of [-68, -48, -12, 8]) for (const s of [-1, 1]) disc(x, s * 27.5, 1, 1.02, 0.05, bolt, { seg: 6 });
    // the nose: the pump under an armoured brow, the slit, lamps
    plate([[76, -10], [66, -26], [44, -28], [44, 28], [66, 26], [76, 10]], 1.0, 0.34, greenP); slit(75, 1.32, 13); leds(76, 12, 62, 34, 0.62);
    // the manifold: a cross pipe from the tank to both booms, a hinge post at each end
    const hy = 2.28, hx = 45; rod([hx, hy, -25], [hx, hy, 25], 3.6, galv, { seg: 16 }); for (const s of [-1, 1]) { ext(rr(hx - 6, s * 25 - 6, 12, 12, 2), 1.02, 0.9, greenP, { bevel: 0.04 }); turn([[0, 6.4], [2, 7], [12, 7], [14, 5], [14, 0]], steel, hx, hy - 0.32, s * 25, { up: true, seg: 24 }); nut(0, 3, 3.4, bolt, hx, hy + 0.22, s * 25, { up: true }); }
    hose([[36, 1.7, 0], [42, 1.9, 0], [hx, hy - 0.1, 0]], 5, { mat: galv });
    // the big nozzle: a fat steel water gun on a ball mount, brass from the shaper out, two rams under it
    const g = turnTo(56, 1.98, 0, 0, 0.05); L.sphere(11 * k, iron, 56 * k, 1.86, 0, O());
    turn([[-14, 0], [-14, 6], [-8, 9], [6, 10], [10, 8.6], [30, 7.4]], galv, 0, 0, 0, { parent: g }); flange(10, 11.4, g); flange(30, 10, g, { mat: brass });
    turn([[31, 8.4], [36, 8.4], [38, 7], [54, 5.4], [54.5, 7.4], [56, 8], [63, 8], [64.5, 7], [64.5, 4.2], [58, 3.6], [58, 0]], brass, 0, 0, 0, { parent: g }); turn([[58.6, 3.5], [58.7, 0]], waterM, 0, 0, 0, { parent: g, cast: false });
    hose([[hx, hy, 0], [47, 2.34, 0], [46, 2.0, 0]], 5, { mat: galv }); for (const s of [-1, 1]) { rod([62, 1.36, s * 16], [72, 1.6, s * 13], 2.2, iron); rod([72, 1.6, s * 13], [86, 1.96, s * 8], 1.2, M.chrome); }
    // the two booms: a pipe with bowed truss rods either side, zigzag bracing, and the row of small nozzles outboard
    for (const s of [-1, 1]) {
      const A = [hx, hy, s * 25], B = [-108, hy, s * 65], n = 9, dx = B[0] - A[0], dy = B[2] - A[2], l = Math.hypot(dx, dy), nx = -s * dy / l * -1, ny = s * -dx / l;
      const at = (t, q, up) => [A[0] + dx * t + nx * q, hy + up, A[2] + dy * t + ny * q], bow = t => 4 * t * (1 - t);
      rod(A, B, 2.7, galv, { seg: 12 });
      let po = null, pi = null, pc = null;
      for (let i = 0; i <= n; i++) {
        const t = 0.04 + i / n * 0.92, b = bow(t), o = at(t, 3 + 11 * b, -0.1 - 0.32 * b), q = at(t, -3 - 11 * b, -0.1 - 0.32 * b), c = at(t, 0, 0);
        if (i && i < n) { rod(c, o, 1.05, galv, { seg: 6 }); rod(c, q, 1.05, galv, { seg: 6 }); rod(o, q, 0.8, galv, { seg: 6 }); }
        turn([[-1.6, 4], [1.6, 4]], steel, 0, 0, 0, { parent: turnTo(c[0], c[1], c[2], Math.atan2(-dy, dx)), seg: 16 });
        if (po) { rod(po, o, 1.35, galv); rod(pi, q, 1.35, galv); rod(i % 2 ? po : pc, i % 2 ? c : o, 0.9, galv, { seg: 6 }); rod(i % 2 ? pi : pc, i % 2 ? c : q, 0.9, galv, { seg: 6 }); }
        po = o; pi = q; pc = c;
      }
      for (let i = 0; i < n; i++) {
        const t = 0.04 + (i + 0.5) / n * 0.92, b = bow(t), e = 9 + 11 * b, a = at(t, 0, 0.02), m = at(t, e * 0.6, 0.2), z = at(t, e, 0.02);
        hose([a, m, z, [z[0], z[1] - 0.3, z[2]]], 1.2, { mat: iron }); turn([[-8, 1.6], [-7, 3.2], [-1, 3.4], [1, 2.6], [1, 0]], brass, z[0], z[1] - 0.02, z[2], { up: true, seg: 12 });
      }
      turn([[0, 0], [0, 4], [4, 4], [6, 2.6], [15, 2], [15, 0]], brass, 0, 0, 0, { parent: turnTo(B[0] + 4, hy, B[2] - s * 1, Math.atan2(-dy, dx)), seg: 16 });
      // the rest the folded boom lies in at the tail
      rod([-92, 1.1, s * 28], [-92, 1.98, s * 57.6], 2.2, creamP); rod([-92, 1.1, s * 28], [-92, 1.98, s * 28], 2, creamP); rod([-92, 1.98, s * 26], [-92, 1.98, s * 60], 2.2, creamP); ext(rr(-96, s * 57.6 - 5, 8, 10, 1.5), 1.98, 0.14, black, { bevel: 0.02 });
    }
    valve(58, -20, 1.34); beacon(57, 19, 1.34); tail(-104, 28, 17);
    L.mark('nozzle', 65 * k, 0, 0, g); L.mark('tank', -36 * k, h + r * k, 0, G); return [121, -113];
  }

  const [nose, end] = ({ a: rainGun, b: impact, c: pivot })[LOOK]();
  L.mark('nose', nose * k, 1, 0, G); L.mark('tail', end * k, 1, 0, G);
  R.finish();
  if (HERO) {
    // the 3/4 view: the same model under the full sun with a cool light behind it, on a ground shadow alone
    L.getScene().traverse(o => { if (o.isDirectionalLight || o.isHemisphereLight) o.intensity *= 1.12; });
    const rim = new THREE.DirectionalLight(0x9fc4ff, 1.1); rim.position.set(-9, 7, -10); L.getScene().add(rim);
    const seen = new Set(); L.getRoot().traverse(o => { if (o.isMesh && !seen.has(o.material) && o.material.envMapIntensity !== undefined) { seen.add(o.material); o.material.envMapIntensity *= 1.4; } });
    const sg = new THREE.PlaneGeometry(40, 40); sg.rotateX(-Math.PI / 2); const sh = new THREE.Mesh(sg, new THREE.ShadowMaterial({ opacity: 0.5, color: 0x0a0806 })); sh.receiveShadow = true; sh.userData.decal = true; L.getRoot().add(sh);
    const cam = new THREE.PerspectiveCamera(24, 1, 0.5, 200), az = 0.8, el = 0.6, d = LOOK === 'c' ? 24.6 : 23.2;
    cam.position.set(Math.sin(az) * Math.cos(el) * d, Math.sin(el) * d, Math.cos(az) * Math.cos(el) * d);
    const [tx, ty, tz] = { a: [-0.55, 0.75, 0], b: [0.1, 1.2, 0], c: [-0.5, 1.15, 0] }[LOOK]; cam.position.x += tx; cam.position.z += tz; cam.lookAt(tx, ty, tz); cam.updateProjectionMatrix(); L.useCamera(cam);
  }
}
