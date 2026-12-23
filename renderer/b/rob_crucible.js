// The Crucible (BOTS.crucible), VERMILION's furnace on tracks: it melts what is destroyed round it and casts new warbots.
// Three design directions; the owner picked v=b, "Furnace Sled" (installed, Dec 23 2026). No gun; its pool of molten metal, seen from
// above, is the strongest light on it. Refractory brick, soot-black riveted iron, the robots' gunmetal armour and team
// strips (robkit), and one family colour on the working parts: worn red-lead paint. Top-down, orthographic, facing +x,
// no ground and no shadow, 10 world units across the frame (256 px after compose); coordinates in robkit px
// (1 px = 1/25.6 unit), x forward, y across (= world z).
//   ?v=a   "Ladle": a round open pot slung on two trunnions between two track pontoons, its pouring lip at the front,
//          two casting moulds on the deck behind it. The fire reads as a disc.
//   ?v=b   "Furnace Sled": a long brick kiln, a toothed scrap jaw at the front feeding a glowing throat, a slit of fire
//          down its roof running to a warbot-shaped mould on a tray at the tail. The fire reads as a line.
//   ?v=c   "Hearth": a squat square furnace on four short track units, three chimneys at the back, a turning slotted
//          cover over the ring hearth, two folded claw arms over the casting tray at the front. The fire reads as a ring.
//   ?f=k        driving frame k (0..3): the tracks roll a quarter pitch a frame
//   ?part=      robot (default) | brake (the lit brake lenses alone)
//   ?view=hero  a 3/4 perspective presentation view on a plain dark ground (2048 render), the same model
//   ?cast=0|1   the casting in the mould cooled to grey / glowing hot (default 1)
//   ?turn=deg   Hearth only: the cover plate turned by so many degrees (its slots repeat every 60)
// Marks: melt (the middle of the pool), mould (where a warbot comes out), nose, tail.
import { kit } from './robkit.js';
const Q = new URLSearchParams(location.search);
const HERO = Q.get('view') === 'hero', v = Q.get('v') || 'a';
export const config = { pad: false, size: HERO ? 2048 : 512 };

export default function (L) {
  const { M, TEAM, THREE } = L;
  L.seed({ a: 4111, b: 4222, c: 4333 }[v]);
  const cx = { a: 3, b: 0, c: 1 }[v];
  const R = kit(L, cx, 0), { rect, rr, poly, ext, disc, strip, track, brake, grime, hazard, beamL, eye, G } = R, k = R.k, O = R.O;
  // ---- materials
  const armor = M.paint('#3a4046'), top = M.paint('#4f565e'), roof = M.paint('#5e666f', { rivets: false });
  // worn metal: soot, rust bleeding out of the seams, scratches, and chips down to the metal under the paint
  function worn(hex, chip, o = {}) {
    const t = L.canvasTex(512, (g, n) => {
      const q = L.rnd; g.fillStyle = hex; g.fillRect(0, 0, n, n);
      L.blotches(g, n, 70, 20, 110, o.soot ?? 0.2); L.blotches(g, n, 40, 8, 46, o.rust ?? 0.3, '104,54,26'); L.blotches(g, n, 30, 10, 60, 0.07, '255,240,225');
      for (let i = 0; i < 34; i++) { const x = q() * n, y = q() * n, l = 40 + q() * 160, gr = g.createLinearGradient(0, y, 0, y + l); gr.addColorStop(0, 'rgba(18,12,9,0.42)'); gr.addColorStop(1, 'rgba(18,12,9,0)'); g.fillStyle = gr; g.fillRect(x, y, 3 + q() * 9, l); }
      for (let i = 0; i < (o.chips ?? 90); i++) {
        const x = q() * n, y = q() * n, r = 2 + q() * q() * 15, m = 7, P = Array.from({ length: m }, (_, a) => { const f = r * (0.45 + q() * 0.8); return [x + Math.cos(a / m * 6.28) * f * 1.3, y + Math.sin(a / m * 6.28) * f * 0.8]; });
        for (const [d, c, al] of [[-1.2, '255,225,200', o.edge ?? 0.2], [0, chip, 0.85]]) { g.fillStyle = `rgba(${c},${al})`; g.beginPath(); P.forEach(([a, b], e) => e ? g.lineTo(a + d, b + d) : g.moveTo(a + d, b + d)); g.closePath(); g.fill(); }
      }
      for (let i = 0; i < 60; i++) { g.strokeStyle = `rgba(${q() < 0.5 ? '220,205,190' : '10,8,7'},${0.08 + q() * 0.2})`; g.lineWidth = 1 + q(); const x = q() * n, y = q() * n; g.beginPath(); g.moveTo(x, y); g.lineTo(x + (q() - 0.5) * 70, y + (q() - 0.5) * 26); g.stroke(); }
      L.speckle(g, n, 6000, 0.16);
    });
    const m = new THREE.MeshStandardMaterial({ map: t, roughness: o.rough ?? 0.7, metalness: o.metal ?? 0.35, vertexColors: true }); m.envMapIntensity = 0.55; return m;
  }
  const iron = worn('#26282b', '52,54,58', { edge: 0.08, rough: 0.62, metal: 0.45, chips: 60, soot: 0.3, rust: 0.24 }), ironL = worn('#393c40', '66,69,73', { edge: 0.1, rough: 0.56, metal: 0.5, chips: 70, rust: 0.26 });
  const red = worn('#7d3625', '44,42,41', { rough: 0.74, metal: 0.2, chips: 120, soot: 0.26, rust: 0.2 });                              // red-lead paint, the working parts
  const dark = M.plain('#1a1c1f', 0.7, 0.3), black = M.plain('#08090a', 0.8), glow = M.emit(TEAM, 1.1), seam = M.plain('#101214', 0.8);
  const steel = M.plain('#626970', 0.3, 0.85), bright = M.plain('#7c8288', 0.4, 0.8), pipeM = M.plain('#2b2f33', 0.45, 0.65);
  const tooth = worn('#50565c', '104,110,116', { rough: 0.5, metal: 0.55, chips: 60, rust: 0.4 }), rubber = M.plain('#17181a', 0.9), copper = M.plain('#a86a3a', 0.35, 0.85), lamp = M.emit('#fff1d0', 1.7), amber = M.emit('#ff9a2a', 1.3);
  const sand = M.rough('#40342b'), mortar = M.plain('#2a201b', 0.95);
  const BR = ['#7a4d3a', '#694030', '#865a46', '#5a362b', '#724937'].map(h => M.rough(h));           // fired brick
  const BS = ['#43291f', '#382219', '#4d3026', '#2e1d17'].map(h => M.rough(h));                       // sooted brick next to the fire
  const BB = ['#8b7257', '#7b644c', '#968064', '#6b5743', '#857058'].map(h => M.rough(h));             // buff firebrick
  const pick = a => a[Math.floor(L.rnd() * a.length)];
  const mir = (pts, s) => pts.map(([x, y]) => [x, s * y]);
  const arc = (ax, ay, r, a0, a1, n = 24) => Array.from({ length: n + 1 }, (_, i) => { const a = a0 + (a1 - a0) * i / n; return [ax + Math.cos(a) * r, ay + Math.sin(a) * r]; });

  // ---- molten metal: a pool lit from within, a skin of cooling slag broken into plates with hot cracks between them.
  // edge(u, v) says how near the wall a point is (0 middle .. 1 wall): the skin gathers there.
  const ramp = [[0, 8, 4, 4], [0.2, 34, 11, 7], [0.36, 92, 24, 6], [0.5, 200, 66, 8], [0.62, 244, 112, 18], [0.76, 255, 168, 44], [0.88, 255, 212, 112], [1, 255, 246, 218]];
  function heatCol(t) {
    t = Math.min(1, Math.max(0, t)); let i = 0; while (i < ramp.length - 2 && t > ramp[i + 1][0]) i++;
    const a = ramp[i], b = ramp[i + 1], q = (t - a[0]) / (b[0] - a[0]); return [1, 2, 3].map(j => a[j] + (b[j] - a[j]) * q);
  }
  function meltMat(o = {}) {
    const n = 256, cells = o.cells ?? 46, edge = o.edge, cover = o.cover ?? 0.22, base = o.heat ?? 0.92, sx = o.sx ?? 1, sy = o.sy ?? 1, swirl = o.swirl ?? 0;
    const P = Array.from({ length: cells }, () => [L.rnd() * 1.2 - 0.1, L.rnd() * 1.2 - 0.1, L.rnd(), L.rnd()]);
    const ph = Array.from({ length: 6 }, () => L.rnd() * 6.28), ss = (a, b, x) => { x = Math.min(1, Math.max(0, (x - a) / (b - a))); return x * x * (3 - 2 * x); };
    const t = L.canvasTex(n, g => {
      const im = g.createImageData(n, n);
      for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) {
        let u = i / n, w = j / n; const e = edge(u, w);
        const du = u - 0.5, dw = w - 0.5, rad = Math.hypot(du, dw), an = swirl * (0.5 - rad); // the melt turns: the plates are drawn out round the middle
        let uu = 0.5 + du * Math.cos(an) - dw * Math.sin(an), ww = 0.5 + du * Math.sin(an) + dw * Math.cos(an);
        uu += 0.022 * Math.sin(ww * 17 + ph[0]) + 0.012 * Math.sin(ww * 41 + ph[1]); ww += 0.022 * Math.sin(uu * 15 + ph[2]) + 0.012 * Math.sin(uu * 37 + ph[3]);
        let d1 = 9, d2 = 9, c = 0, c2 = 0;
        for (const p of P) { const d = Math.hypot((uu - p[0]) * sx, (ww - p[1]) * sy); if (d < d1) { d2 = d1; d1 = d; c = p[2]; c2 = p[3]; } else if (d < d2) d2 = d; }
        const wave = 0.5 + 0.5 * Math.sin(uu * 11 + ph[4] + 2 * Math.sin(ww * 9 + ph[5]));
        let h = base + 0.1 * (wave - 0.5) - 0.26 * e * e;
        if (c < cover + 0.75 * ss(0.35, 1, e)) h = h + (0.14 + 0.2 * c2 - h) * ss(0.008, 0.05, d2 - d1) * (0.72 + 0.28 * e);
        else h -= 0.1 * (1 - ss(0, 0.04, d2 - d1));
        h -= 0.3 * ss(0.9, 1.05, e);
        const C = heatCol(h), q = (j * n + i) * 4; im.data[q] = C[0]; im.data[q + 1] = C[1]; im.data[q + 2] = C[2]; im.data[q + 3] = 255;
      }
      g.putImageData(im, 0, 0);
    });
    t.wrapS = t.wrapT = THREE.ClampToEdgeWrapping;
    const m = new THREE.MeshStandardMaterial({ color: '#000000', emissive: '#ffffff', emissiveMap: t, emissiveIntensity: o.k ?? 1.45, roughness: 1, metalness: 1 });   // (black metal: no sheen of the sky on the slag)
    m.envMapIntensity = 0; m.userData.glow = o.glow ?? '#3a1a07'; return m;
  }
  // a flat glowing sheet over the outline pts, its picture stretched over the outline's box
  function sheet(pts, y0, mat) {
    const xs = pts.map(p => p[0]), ys = pts.map(p => p[1]), x0 = Math.min(...xs), x1 = Math.max(...xs), z0 = Math.min(...ys), z1 = Math.max(...ys);
    const g = new THREE.ShapeGeometry(new THREE.Shape(pts.map(([x, y]) => new THREE.Vector2(x * k, -y * k)))); g.rotateX(-Math.PI / 2);
    const p = g.attributes.position, uv = g.attributes.uv;
    for (let i = 0; i < p.count; i++) uv.setXY(i, (p.getX(i) / k - x0) / (x1 - x0), 1 - (p.getZ(i) / k - z0) / (z1 - z0));
    return L.mesh(g, mat, 0, y0, 0, O({ cast: false, dirt: 0 }));
  }
  // the fire's light on what stands round it
  const fire = (x, y, h, power, dist = 3.2, hex = '#ff7420') => L.pointLight(hex, power, (x - cx) * k, h, y * k, dist);

  // ---- modelling helpers
  function plate(outer, holes, y0, h, mat, o = {}) {
    const s = poly(outer); for (const H of holes) s.holes.push(new THREE.Path(H.map(([x, y]) => new THREE.Vector2(x * k, -y * k))));
    return ext(s, y0, h, mat, o);
  }
  // a sloped solid: the outline `bot` at height h0 lofted to the outline `top` at h1 (same vertex count), capped on top
  function loft(bot, tp, h0, h1, mat, o = {}) {
    const n = bot.length, P = [];
    const B = bot.map(([x, y]) => new THREE.Vector3(x * k, h0, y * k)), T = tp.map(([x, y]) => new THREE.Vector3(x * k, h1, y * k));
    const mx = T.reduce((a, p) => a + p.x, 0) / n, mz = T.reduce((a, p) => a + p.z, 0) / n;
    const tri = (a, b, c, out) => {
      const nr = new THREE.Vector3().subVectors(b, a).cross(new THREE.Vector3().subVectors(c, a));
      if (nr.dot(out) < 0) P.push(a, c, b); else P.push(a, b, c);
    };
    for (let i = 0; i < n; i++) {
      const j = (i + 1) % n, out = new THREE.Vector3((B[i].x + B[j].x) / 2 - mx, 0, (B[i].z + B[j].z) / 2 - mz);
      tri(B[i], B[j], T[j], out); tri(B[i], T[j], T[i], out);
    }
    for (const [a, b, c] of THREE.ShapeUtils.triangulateShape(tp.map(([x, y]) => new THREE.Vector2(x, y)), [])) tri(T[a], T[b], T[c], new THREE.Vector3(0, 1, 0));
    const geo = new THREE.BufferGeometry().setFromPoints(P), pos = geo.attributes.position, uv = new Float32Array(pos.count * 2);
    for (let i = 0; i < pos.count; i++) { uv[2 * i] = pos.getX(i) / 2; uv[2 * i + 1] = pos.getZ(i) / 2 + pos.getY(i) * 0.25; }
    geo.setAttribute('uv', new THREE.BufferAttribute(uv, 2)); geo.computeVertexNormals();
    return L.mesh(geo, mat, 0, 0, 0, O(Object.assign({ dirt: 0.25, dirtH: 1.2 }, o)));
  }
  const rivet = (x, y, y0, r = 1.5, mat = steel) => L.cyl(r * k, 0.05, mat, x * k, y0, y * k, O({ seg: 8, dirt: 0, rTop: r * 0.6 * k, cast: false }));
  const rivets = (x1, y1, x2, y2, n, y0, r, mat) => { for (let i = 0; i < n; i++) { const t = n > 1 ? i / (n - 1) : 0.5; rivet(x1 + (x2 - x1) * t, y1 + (y2 - y1) * t, y0, r, mat); } };
  const bolts = (ax, ay, r, n, y0, q, mat, a0 = 0) => { for (let i = 0; i < n; i++) { const a = a0 + i / n * Math.PI * 2; rivet(ax + Math.cos(a) * r, ay + Math.sin(a) * r, y0, q, mat); } };
  // one ring of bricks (wedges between r0 and r1, over the angles a0..a1), a mortar bed under them
  function brickRing(ax, ay, r0, r1, n, y0, h, mats, a0 = 0, a1 = Math.PI * 2) {
    const st = (a1 - a0) / n, g = 0.7 / ((r0 + r1) / 2);
    for (let i = 0; i < n; i++) { const p = a0 + i * st + g, q = a0 + (i + 1) * st - g;
      ext(poly([...arc(ax, ay, r1, p, q, 3), ...arc(ax, ay, r0, q, p, 3)]), y0, h + (L.rnd() - 0.5) * 0.06, pick(mats), { bevel: 0.025, dirt: 0 }); }
  }
  // a line of n bricks of width w from (x1, y1) to (x2, y2)
  function brickLine(x1, y1, x2, y2, w, n, y0, h, mats, jit = 0.05) {
    const dx = (x2 - x1) / n, dy = (y2 - y1) / n, len = Math.hypot(dx, dy), ry = -Math.atan2(dy, dx);
    for (let i = 0; i < n; i++) L.box((len - 1.3) * k, h + (L.rnd() - 0.5) * jit, (w - 1.2) * k, pick(mats), (x1 + dx * (i + 0.5)) * k, y0, (y1 + dy * (i + 0.5)) * k, O({ ry, dirt: 0 }));
  }
  // a rectangle of bricks in running bond, courses along x (or along y with `turn`)
  function bricks(x, y, w, h, y0, hgt, mats, o = {}) {
    const bw = o.bw ?? 6, bl = o.bl ?? 12, turn = o.turn, rows = Math.round((turn ? w : h) / bw), step = (turn ? w : h) / rows, len = turn ? h : w;
    rect(x, y, w, h, y0, hgt - 0.05, mortar, { dirt: 0 });
    for (let r = 0; r < rows; r++) {
      const n = Math.max(1, Math.round(len / bl)), s = len / n, cuts = r % 2 ? [0, ...Array.from({ length: n }, (_, i) => (i + 0.5) * s), len] : Array.from({ length: n + 1 }, (_, i) => i * s);
      for (let i = 0; i < cuts.length - 1; i++) { const a = cuts[i], b = cuts[i + 1], q = (r + 0.5) * step, hh = hgt + (L.rnd() - 0.5) * 0.05;
        if (turn) L.box((step - 1.2) * k, hh, (b - a - 1.2) * k, pick(mats), (x + q) * k, y0, (y + (a + b) / 2) * k, O({ dirt: 0 }));
        else L.box((b - a - 1.2) * k, hh, (step - 1.2) * k, pick(mats), (x + (a + b) / 2) * k, y0, (y + q) * k, O({ dirt: 0 })); }
    }
  }
  function hose(pts, r, mat = rubber) {
    const c = new THREE.CatmullRomCurve3(pts.map(([x, y, h]) => new THREE.Vector3(x * k, h, y * k)));
    return L.mesh(new THREE.TubeGeometry(c, 28, r * k, 8), mat, 0, 0, 0, O({ dirt: 0 }));
  }
  // a rounded link (an arm member) from (x1, y1) to (x2, y2), w px wide
  function link(x1, y1, x2, y2, w, y0, h, mat, o = {}) {
    const a = Math.atan2(y2 - y1, x2 - x1), w2 = o.w2 ?? w;
    return ext(poly([...arc(x2, y2, w2 / 2, a - Math.PI / 2, a + Math.PI / 2, 8), ...arc(x1, y1, w / 2, a + Math.PI / 2, a + Math.PI * 1.5, 8)]), y0, h, mat, Object.assign({ bevel: 0.04 }, o));
  }
  // ---- a warbot fresh from the mould, still glowing: its two tracks, wedge hull, turret and gun, cooling from the outside in.
  // Lies in a bed of moulding sand in an iron tray; (x, y) the tray's middle, s its scale, dir 1 facing the nose, -1 the tail.
  function castMat(hex, i, g) { const m = new THREE.MeshStandardMaterial({ color: '#0e0807', emissive: hex, emissiveIntensity: i, roughness: 0.75 }); m.envMapIntensity = 0.3; m.userData.glow = g; return m; }
  const cold = M.plain('#4b5056', 0.55, 0.6), coldD = M.plain('#2a2d31', 0.7, 0.5);
  const CAST = Q.get('cast') !== '0';
  function casting(x, y, s, dir, y0, heat = 1) {
    if (!CAST) heat = Math.min(heat, 0.4);
    const T = (pts, sy = 1) => pts.map(([a, b]) => [x + dir * a * s, y + sy * b * s]);
    const hot = heat > 0.5, o = { bevel: 0.03, dirt: 0, cast: false };                        // a cooled one: grey steel, its seams still red
    const skin = castMat('#7c1c06', (hot ? 0.55 : 0.42) * heat, '#0c0200'), m1 = hot ? castMat('#c43e08', 0.8 * heat, '#200700') : coldD, m2 = hot ? castMat('#f0660f', 0.9 * heat, '#2c0d02') : cold, m3 = hot ? castMat('#ffa23a', 1.05 * heat, '#381804') : cold;
    for (const q of [-1, 1]) {
      ext(poly(T([[-52, 23], [34, 23], [38, 27], [38, 34], [34, 38], [-52, 38]], q)), y0, 0.12, skin, o);
      for (let i = 0; i < 7; i++) { const a = -50 + i * 12.3; ext(poly(T([[a, 25], [a + 8.5, 25], [a + 8.5, 36.5], [a, 36.5]], q)), y0 + 0.1, 0.06, m1, { bevel: 0.01, dirt: 0, cast: false }); }
    }
    ext(poly(T([[56, 0], [28, 20.5], [-48, 20.5], [-56, 13], [-56, -13], [-48, -20.5], [28, -20.5]])), y0, 0.2, skin, o);
    ext(poly(T([[49, 0], [26, 16], [17, 16], [17, -16], [26, -16]])), y0 + 0.18, 0.05, m2, { bevel: 0.01, dirt: 0, cast: false });
    ext(poly(T([[-51, 11], [-46, 17], [-36, 17], [-36, -17], [-46, -17], [-51, -11]])), y0 + 0.18, 0.05, m2, { bevel: 0.01, dirt: 0, cast: false });
    ext(poly(T([[14, 10], [6, 17], [-26, 17], [-33, 10], [-33, -10], [-26, -17], [6, -17], [14, -10]])), y0 + 0.18, 0.14, skin, o);
    ext(poly(T([[8, 7], [2, 12], [-24, 12], [-28, 7], [-28, -7], [-24, -12], [2, -12], [8, -7]])), y0 + 0.31, 0.05, m3, { bevel: 0.01, dirt: 0, cast: false });
    ext(poly(T([[10, 4.6], [63, 4.6], [63, -4.6], [10, -4.6]])), y0 + 0.24, 0.08, skin, { bevel: 0.02, dirt: 0, cast: false });
    ext(poly(T([[12, 2], [61, 2], [61, -2], [12, -2]])), y0 + 0.31, 0.04, m3, { bevel: 0.01, dirt: 0, cast: false });
  }
  function joint(x, y, q, y0) { disc(x, y, q, y0, 0.14, ironL); L.hoop((q - 0.6) * k, 0.8 * k, iron, x * k, y0 + 0.14, y * k, O()); bolts(x, y, q - 2.6, 6, y0 + 0.14, 0.95, bright); disc(x, y, q * 0.3, y0 + 0.14, 0.05, black, { cast: false }); }
  function tray(x, y, w, h, y0) { // the open mould box: iron walls round a sand bed, bolted corner lugs
    rect(x, y, w, h, y0, 0.1, sand, { dirt: 0 });
    for (const [a, b, c, d] of [[x, y, w, 4], [x, y + h - 4, w, 4], [x, y, 4, h], [x + w - 4, y, 4, h]]) rect(a, b, c, d, y0, 0.34, ironL, { dirt: 0.1 });
    for (const [a, b] of [[x + 2, y + 2], [x + w - 2, y + 2], [x + 2, y + h - 2], [x + w - 2, y + h - 2]]) rivet(a, b, y0 + 0.34, 1.9, bright);
  }
  // a team eye in an iron socket, a pair of white lamps, an exhaust seen from above
  const slit = (pts, y0) => ext(poly(pts), y0, 0.08, eye(TEAM, 1.3, 0.32), { bevel: 0.01, cast: false });
  function flue(x, y, r, y0, h, o = {}) {
    L.cyl(r * k, h, o.mat ?? iron, x * k, y0, y * k, O({ seg: 28, dirt: 0.2, rTop: (o.rt ?? r) * k, soot: Math.min(1, h * 0.5) }));
    const rt = o.rt ?? r; L.hoop(rt * k, 1.5 * k, o.rim ?? ironL, x * k, y0 + h, y * k, O());
    disc(x, y, rt - 1, y0 + h - 0.02, 0.03, black, { cast: false });
  }
  const mk = (n, x, y, h) => L.mark(n, x * k, h, y * k, G);

  ({ a: ladle, b: sled, c: hearth })[v]();

  // ================================================================ A: the Ladle
  function ladle() {
    const px = 22, yt = 2.75;
    // two track pontoons, the pot hanging in the gap between them
    for (const s of [-1, 1]) {
      track(-98, 92, s * 76, 34, 0.46, { pitch: 0.33 });
      ext(poly(mir([[88, 60], [78, 82], [-84, 82], [-98, 74], [-98, 58], [84, 58]], s)), 0.55, 0.5, armor, { bevel: 0.07 });
      ext(poly(mir([[82, 62], [74, 74], [54, 74], [54, 61], [82, 61]], s)), 1.05, 0.12, top, { bevel: 0.03 });
      ext(rr(-92, s < 0 ? -74 : 61, 76, 13, 3), 1.05, 0.1, top, { bevel: 0.03 });
      strip(-86, s * 78.5, -14, s * 78.5, 3, 1.06, 0.02, glow); strip(56, s * 78.5, 76, s * 78.5, 3, 1.06, 0.02, glow);
      grime(-98, s < 0 ? -84 : 58, 186, 26, 1.17, 0.9, 7 + s);
      slit(mir([[80, 61.5], [83, 61.5], [77, 73], [74, 73]], s), 1.18);                                         // an eye on each pontoon's nose
      rect(86, s * 68 - 3, 5, 6, 0.62, 0.22, lamp, { dirt: 0, cast: false });
      // the trunnion tower: a splayed pedestal, its bearing split and bolted, the pot's axle running through it
      loft(mir([[px - 30, 60], [px + 30, 60], [px + 30, 84], [px - 30, 84]], s), mir([[px - 17, 63], [px + 17, 63], [px + 17, 82], [px - 17, 82]], s), 1.05, 2.2, red);
      ext(rr(px - 21, s < 0 ? -82 : 63, 42, 19, 3), 2.18, 0.14, ironL, { bevel: 0.03 });
      L.hcyl(13 * k, 15 * k, red, px * k, 2.32, s * 72.5 * k, O({ axis: 'z', dirt: 0.1 }));
      L.hcyl(9 * k, 48 * k, bright, px * k, 2.32, s * 74 * k, O({ axis: 'z', dirt: 0 }));
      L.hcyl(13.5 * k, 4 * k, M.plain('#33373b', 0.6, 0.5), px * k, 2.32, s * 96 * k, O({ axis: 'z', dirt: 0 })); L.hcyl(5.5 * k, 6 * k, M.plain('#5b6167', 0.5, 0.6), px * k, 2.32, s * 96 * k, O({ axis: 'z', dirt: 0, seg: 6 }));
      for (const x of [-17.5, 17.5]) for (const y of [66, 79]) rivet(px + x, s * y, 2.32, 2.2, bright);
    }
    // the tilting gear on one side, its motor and worm on the pontoon behind it
    L.gear(29 * k, 25 * k, 24, 5 * k, tooth, px * k, 2.32, 59.5 * k, O({}));
    L.hcyl(6.5 * k, 26 * k, red, -26 * k, 1.42, 67 * k, O({ dirt: 0.1 })); L.hcyl(3 * k, 16 * k, bright, -8 * k, 1.42, 67 * k, O({ dirt: 0 }));
    for (const x of [-37, -31, -20]) L.hoop(6.8 * k, 1 * k, iron, x * k, 1.42, 67 * k, O({})).rotation.z = Math.PI / 2;
    // ... and a hydraulic pack with its hoses on the other
    rect(-44, -73, 24, 11, 1.15, 0.3, ironL, { dirt: 0.1 }); for (const x of [-39, -32, -25]) disc(x, -67.5, 2.6, 1.45, 0.04, steel);
    hose([[-20, -66, 1.3], [-10, -61, 1.7], [0, -62, 1.5], [6, -66, 1.9]], 1.6); hose([[-20, -70, 1.3], [-8, -70, 1.6], [4, -72, 1.6]], 1.6);
    // the rear deck joins them: two casting moulds side by side
    const bite = arc(px, 0, 50, Math.PI - 1.35, Math.PI + 1.35, 26);
    ext(poly([[-104, 52], [-98, 59], ...bite.map(([x, y]) => [x, y]).filter(([, y]) => Math.abs(y) < 59), [-98, -59], [-104, -52]]), 0.36, 0.64, armor, { bevel: 0.06 });
    grime(-104, -58, 84, 116, 1.0, 1.2, 22);
    for (const s of [-1, 1]) {
      const y = s * 29.5; tray(-102, y - 23, 68, 46, 1.0); casting(-66, y, 0.5, -1, 1.1, s > 0 ? 1.2 : 0.4);
      // the runner from the pot's tap to the mould
      loft(mir([[-40, 14], [-22, 6], [-18, 12], [-36, 21]], s), mir([[-40, 14], [-22, 6], [-18, 12], [-36, 21]], s), 1.0, 1.42, iron);
    }
    if (CAST) fire(-66, 29.5, 1.9, 1.2, 1.8, '#ff5a18');
    rect(-103, -5, 68, 10, 1.0, 0.16, top, { dirt: 0.1 }); for (const x of [-96, -84, -72, -60, -48]) rivet(x, 0, 1.16, 1.7, steel);
    ext(rr(-106, -37, 4, 74, 1), 0.98, 0.06, hazard('#b8862e'), { bevel: 0.01, dirt: 0 });
    for (const s of [-1, 1]) { rect(-90, s * 67.5 - 5, 34, 10, 1.14, 0.05, dark, { dirt: 0 }); for (let i = 0; i < 6; i++) rect(-88 + i * 5.4, s * 67.5 - 4, 3, 8, 1.19, 0.02, black, { dirt: 0, cast: false }); }
    // the pot: a tapered iron shell with hoops, a brick lining, a pouring lip at the front
    const tear = (r, a, tip) => [...arc(px, 0, r, a, Math.PI * 2 - a, 60), ...[...tip].reverse().map(([x, y]) => [px + x, -y]), ...tip.map(([x, y]) => [px + x, y])];
    L.cyl(43 * k, yt - 0.75, iron, px * k, 0.7, 0, O({ rTop: 53.5 * k, seg: 56, dirt: 0.2, open: true }));
    disc(px, 0, 43, 0.68, 0.06, iron);
    for (const [y, r] of [[1.15, 46], [1.85, 50]]) { L.hoop(r * k, 2.2 * k, ironL, px * k, y, 0, O()); }
    for (let i = 0; i < 16; i++) { const a = 0.42 + i * (Math.PI * 2 - 0.84) / 15, c = Math.cos(a), q = Math.sin(a); // iron staves down the shell
      beamL([(px + c * 43.5) * k, 0.72, q * 43.5 * k], [(px + c * 53.5) * k, yt - 0.1, q * 53.5 * k], 4 * k, 0.09, ironL, { dirt: 0 }); }
    loft([[px + 36, -15], [px + 60, -5], [px + 60, 5], [px + 36, 15]], [[px + 44, -26], [px + 88, -10], [px + 88, 10], [px + 44, 26]], 1.7, yt - 0.34, iron);
    for (const s of [-1, 1]) ext(poly(mir([[px + 40, 20], [px + 40, 28], [px + 46, 26], [px + 88, 10.5], [px + 88, 6.5], [px + 82, 7]], s)), yt - 0.4, 0.38, iron, { bevel: 0.03, dirt: 0 });
    plate(tear(54.5, 0.52, [[84, 12], [90, 7]]), [tear(46, 0.4, [[82, 7], [82, 6.5]])], yt - 0.06, 0.14, ironL, { bevel: 0.04, dirt: 0 });
    for (let i = 0; i < 26; i++) { const a = 0.72 + i / 25 * (Math.PI * 2 - 1.44); rivet(px + Math.cos(a) * 50.5, Math.sin(a) * 50.5, yt + 0.08, 1.7, bright); }
    for (const s of [-1, 1]) rivets(px + 52, s * 22, px + 80, s * 12.5, 4, yt + 0.08, 1.7, bright);
    for (const a of [Math.PI * 0.78, -Math.PI * 0.78]) { const c = Math.cos(a), q = Math.sin(a); link(px + c * 52, q * 52, px + c * 61, q * 61, 13, yt - 0.12, 0.2, red); disc(px + c * 61, q * 61, 3, yt + 0.08, 0.02, black, { cast: false }); }
    disc(px, 0, 47, yt - 0.32, 0.12, mortar);
    brickRing(px, 0, 38.5, 46.5, 24, yt - 0.3, 0.26, BS, 0.42, Math.PI * 2 - 0.42);
    for (const s of [-1, 1]) brickLine(px + 42, s * 16.5, px + 82, s * 7.5, 6, 4, yt - 0.3, 0.26, BS);
    const pool = tear(39.5, 0.36, [[83, 4.6], [83, 4.5]]), bx0 = px - 39.5, bw = 122.5;
    sheet(pool, yt - 0.16, meltMat({ swirl: 5, sx: 1.55, edge: (u, w) => { const x = u * bw - 39.5, y = (w - 0.5) * 79; let q = Math.min(1, Math.max(0, (x - 18) / 30)); q = q * q * (3 - 2 * q); return Math.min(1, Math.hypot(x, y) / 39.5) * (1 - q) + q * (0.3 + 0.7 * Math.min(1, Math.abs(y) / Math.max(5, 20 - 0.19 * x))); } }));
    // what is left of the last wreck going under: a run of track, a length of gun
    const wreckM = castMat('#5a1505', 0.5, '#080100');
    for (let q = 0; q < 4; q++) ext(poly([[-31 + q * 5.2, 9 + q * 3.4], [-28 + q * 5.2, 11 + q * 3.4], [-32 + q * 5.2, 19 + q * 3.4], [-35 + q * 5.2, 17 + q * 3.4]].map(([x, y]) => [px + x, y])), yt - 0.18, 0.05, wreckM, { bevel: 0.01, dirt: 0, cast: false });
    L.hcyl(1.8 * k, 17 * k, wreckM, (px - 8) * k, yt - 0.15, -29 * k, O({ cast: false, dirt: 0 })).rotation.y = 0.25;
    // the skimmer: a brick dam across the neck keeps the slag in the pot, the clean metal runs under it into the lip
    brickLine(px + 40.5, -17, px + 40.5, 17, 7, 3, yt - 0.3, 0.42, BS); rect(px + 38.8, -19, 3.4, 38, yt + 0.1, 0.05, ironL, { dirt: 0 });
    sheet([[px + 82, -4], [px + 91, -3], [px + 91, 3], [px + 82, 4]], yt + 0.1, meltMat({ cells: 6, cover: 0, edge: () => 0.5, glow: '#2c1004' }));
    fire(px, 0, yt + 0.75, 7, 3.4); fire(px + 74, 0, yt + 0.4, 1.4, 2);
    // rear lights and brake lenses
    for (const s of [-1, 1]) { rect(-107, s * 66 - 5, 4, 10, 0.62, 0.3, glow, { dirt: 0, cast: false }); brake(-107, s * 46 - 5, 5, 10, 0.72); }
    mk('melt', px, 0, yt); mk('mould', -66, 29.5, 1.4); mk('nose', px + 90, 0, 1); mk('tail', -106, 0, 1);
  }

  // ================================================================ B: the Furnace Sled
  function sled() {
    const y2 = 2.3;
    for (const s of [-1, 1]) {
      track(-82, 60, s * 51, 26, 0.42, { pitch: 0.31 });
      for (const [x0, x1] of [[-76, -36], [-30, 8], [14, 50]]) { // fenders in three, a team dash on each
        ext(poly(mir([[x0, 38], [x1, 38], [x1, 52], [x1 - 5, 57], [x0 + 5, 57], [x0, 52]], s)), 0.62, 0.4, armor, { bevel: 0.05 });
        strip(x0 + 6, s * 52, x1 - 6, s * 52, 3, 1.03, 0.02, glow);
      }
    }
    // the hull, and the kiln on it: brick courses corbelled up to the fire
    ext(poly([[60, -30], [54, -42], [-68, -42], [-74, -36], [-74, 36], [-68, 42], [54, 42], [60, 30]]), 0.34, 0.8, armor, { bevel: 0.07 });
    for (const s of [-1, 1]) for (const [y, h] of [[37, 1.62], [30.5, 1.9], [24, 2.14]]) { rect(-66, s < 0 ? -y - 3 : y - 3, 118, 6, 1.1, h - 1.16, mortar, { dirt: 0 }); brickLine(-66, s * y, 52, s * y, 6.6, 10, 1.1, h - 1.1, y > 30 ? BR : BS); }
    // the slot down the roof: wide at the throat, narrow at the tail
    const w = x => 7 + 9 * (x + 62) / 116;
    for (const s of [-1, 1]) {
      ext(poly(mir([[54, w(54)], [-62, w(-62)], [-62, 21], [54, 21]], s)), 1.4, y2 - 1.4, ironL, { bevel: 0.05, dirt: 0 });
      rivets(-56, s * 17.5, 48, s * 19.4, 12, y2, 1.4, steel);
    }
    const slot = [[56, -w(56)], [-64, -w(-64)], [-64, w(-64)], [56, w(56)]];
    sheet(slot, y2 - 0.22, meltMat({ sx: 3.2, sy: 1, cells: 110, cover: 0.14, edge: (u, q) => Math.min(1, Math.abs(q - 0.5) * 2 / (w(-64 + u * 120) / 16.2)) * 0.9 }));
    // iron buckstays over the kiln, gripping its sides
    for (const x of [38, 14, -10, -34, -58]) {
      const P = [[-43, 1.2], [-41, 1.75], [-26, 2.3], [-14, y2 + 0.16], [14, y2 + 0.16], [26, 2.3], [41, 1.75], [43, 1.2]].map(([y, h]) => [x * k, h, y * k]);
      for (let i = 0; i < P.length - 1; i++) beamL(P[i], P[i + 1], 6 * k, 0.12, iron, { dirt: 0 });
      for (const s of [-1, 1]) { rivet(x, s * 20, y2 + 0.2, 1.9, bright); rivet(x, s * 33, 2.06, 1.7, steel); }
    }
    grime(-68, -42, 122, 20, 1.95, 0.7, 5); grime(-68, 22, 122, 20, 1.95, 0.7, 9);
    // the throat and the scrap in it
    ext(poly([[50, -30], [74, -28], [92, -14], [95, 0], [92, 14], [74, 28], [50, 30]]), 0.4, 0.42, iron, { bevel: 0.05 });
    const th = [[50, -25], [72, -23], [86, -11], [88, 0], [86, 11], [72, 23], [50, 25]];
    sheet(th, 0.84, meltMat({ cells: 34, cover: 0.12, edge: (u, q) => Math.min(1, u * 0.55 + Math.abs(q - 0.5) * 0.7) }));
    const scrapM = [castMat('#5a1505', 0.35, '#060100'), iron, armor];
    for (const [x, y, a, bw, bh] of [[80, -7, 0.5, 12, 5], [77, 9, -0.7, 14, 5], [68, -17, 0.3, 10, 6], [64, 15, 0.9, 9, 5]]) {
      const m = L.box(bw * k, 0.1, bh * k, pick(scrapM), x * k, 0.86 + L.rnd() * 0.12, y * k, O({ ry: a, dirt: 0 })); m.rotation.z = (L.rnd() - 0.5) * 0.7; }
    // the brow over the throat: a heavy lintel, an eye on each side
    ext(poly([[50, -34], [60, -28], [60, 28], [50, 34], [44, 34], [44, -34]]), 1.3, 1.1, iron, { bevel: 0.07 });
    for (const s of [-1, 1]) { slit(mir([[58, 12], [58, 25], [51, 31], [49, 28], [54, 23], [54, 12]], s), 2.38); rivet(50, s * 8, 2.4, 2, bright); }
    const mouth = new THREE.PlaneGeometry(40 * k, 0.62); mouth.rotateY(Math.PI / 2);
    L.mesh(mouth, meltMat({ sx: 3, cells: 40, cover: 0.2, edge: (u, q) => Math.max(Math.abs(u - 0.5) * 1.7, Math.abs(q - 0.5) * 1.6) }), 60.6 * k, 1.45, 0, O({ cast: false, dirt: 0 }));
    rect(58, -23, 5, 46, 1.76, 0.2, ironL, { dirt: 0 }); for (const y of [-21, -14, -7, 0, 7, 14, 21]) rect(59.6, y - 1.3, 2.4, 2.6, 1.14, 0.66, iron, { dirt: 0 });
    // the jaw: two mandibles, their teeth inward, a ram behind each
    for (const s of [-1, 1]) {
      ext(poly(mir([[46, 34], [50, 48], [70, 57], [92, 54], [108, 41], [116, 20], [108, 25], [98, 34], [80, 38], [64, 32], [54, 28]], s)), 0.95, 0.42, red, { bevel: 0.07 });
      ext(poly(mir([[60, 45], [72, 51.5], [89, 49.5], [97, 43], [84, 46.5], [68, 44]], s)), 1.36, 0.07, ironL, { bevel: 0.02 });
      const inner = [[60, 30], [70, 33.5], [80, 35.5], [90, 34], [99, 30], [107, 24.5], [114, 18]], saw = [];   // the blade's line; its teeth lean back toward the throat
      for (let i = 0; i < 6; i++) { const [ax, ay] = inner[i], [bx, by] = inner[i + 1], dx = bx - ax, dy = by - ay, n = Math.hypot(dx, dy), nx = dy / n, ny = -dx / n, d = i ? 8 : 5; saw.push([ax, ay], [ax + dx * 0.24 + nx * d, ay + dy * 0.24 + ny * d]); }
      saw.push([114, 18]);
      ext(poly(mir([...saw, [111, 26], [100, 37], [86, 42], [70, 40], [58, 35]], s)), 1.3, 0.13, tooth, { bevel: 0.03, dirt: 0 });
      ext(poly(mir([...saw.map(([x, y]) => [x + 3, y + 1.5]), [111, 26], [100, 37], [86, 42], [70, 40], [58, 35]], s)), 0.9, 0.13, steel, { bevel: 0.03, dirt: 0 });
      for (const [x, y] of [[67, 37.5], [79, 39.5], [91, 38], [102, 32]]) rivet(x, s * y, 1.43, 1.5, dark);
      joint(56, s * 38, 8.5, 1.38);
      L.hcyl(3.6 * k, 26 * k, ironL, 34 * k, 1.34, s * 47 * k, O({ dirt: 0 })); L.hcyl(2 * k, 18 * k, bright, 54 * k, 1.34, s * 49 * k, O({ dirt: 0 }));
      rect(50, s * 49 - 3, 3, 6, 0.74, 0.16, lamp, { dirt: 0, cast: false });
    }
    // the tail: the runner drops to a mould on a drawn-out tray
    for (const s of [-1, 1]) {
      ext(poly(mir([[-70, 32], [-70, 44], [-88, 44], [-94, 40], [-94, 34], [-88, 32]], s)), 0.5, 0.8, armor, { bevel: 0.06 });
      rect(-119, s * 33 - 1.5, 50, 3, 0.5, 0.2, steel, { dirt: 0 });
      rect(-96.5, s * 38 - 3, 4, 6, 0.95, 0.25, glow, { dirt: 0, cast: false }); brake(-96.5, s * 38 - 3, 4.5, 6, 0.6);
      flue(-66, s * 31, 6, 1.4, 1.1);
    }
    tray(-118, -31, 54, 62, 0.62); casting(-87, 0, 0.44, -1, 0.72, 1.2);
    ext(poly([[-60, -9], [-72, -7], [-72, 7], [-60, 9]]), 0.7, 0.9, iron, { bevel: 0.05 });
    sheet([[-60, -5], [-71, -4], [-71, 4], [-60, 5]], 1.62, meltMat({ cells: 8, cover: 0.1, edge: (u, q) => Math.abs(q - 0.5) * 2, glow: '#3c1404' }));
    for (const s of [-1, 1]) ext(rr(-119, s < 0 ? -31 : 25, 5, 6, 1), 0.96, 0.05, hazard('#d08a2c'), { bevel: 0.01, dirt: 0 });
    fire(78, 0, 1.7, 4, 2.8); for (const x of [40, 2, -36]) fire(x, 0, y2 + 0.6, 2.4, 2.3); if (CAST) fire(-90, 0, 1.5, 1, 1.8, '#ff5a18');
    mk('melt', 0, 0, y2); mk('mould', -90, 0, 1.0); mk('nose', 112, 0, 1); mk('tail', -118, 0, 1);
  }

  // ================================================================ C: the Hearth
  function hearth() {
    const hx = -10, y1 = 1.95, turn = +(Q.get('turn') || 0) * Math.PI / 180;
    // four short track units, a fender on each
    for (const s of [-1, 1]) for (const x0 of [-94, 12]) {
      track(x0, x0 + 68, s * 66, 34, 0.42, { pitch: 0.31 });
      ext(poly(mir([[x0 + 8, 50], [x0 + 60, 50], [x0 + 60, 70], [x0 + 54, 76], [x0 + 14, 76], [x0 + 8, 70]], s)), 0.62, 0.42, armor, { bevel: 0.06 });
      ext(rr(x0 + 13, s < 0 ? -68 : 52, 42, 16, 3), 1.04, 0.07, top, { bevel: 0.02 });
      strip(x0 + 16, s * 72, x0 + 52, s * 72, 3, 1.05, 0.02, glow);
      grime(x0 + 6, s < 0 ? -78 : 50, 56, 28, 1.12, 0.9, 130 + x0 + s);
    }
    // the furnace: a square of brick in an iron frame
    ext(poly([[44, -42], [36, -54], [-56, -54], [-68, -42], [-68, 42], [-56, 54], [36, 54], [44, 42]]), 0.4, 0.9, armor, { bevel: 0.07 });
    bricks(-62, -50, 100, 100, 1.2, y1 - 1.2, BR, { bw: 7, bl: 13 });
    for (const [a, b] of [[-1, -1], [-1, 1], [1, -1], [1, 1]]) { // iron corner posts
      const x = hx - 2 + a * 41, y = b * 41;
      ext(poly([[x - 11 * a, y + 11 * b], [x + 7 * a, y + 11 * b], [x + 11 * a, y + 7 * b], [x + 11 * a, y - 11 * b]]), 1.2, 0.95, ironL, { bevel: 0.05 });
      rivet(x + 5 * a, y + 6 * b, 2.15, 2, bright); rivet(x - 4 * a, y + 8 * b, 2.15, 1.6, steel); rivet(x + 8 * a, y - 4 * b, 2.15, 1.6, steel);
    }
    for (const s of [-1, 1]) { rect(-64, s * 51 - 2, 104, 4, 1.2, 0.85, iron, { dirt: 0 }); rivets(-40, s * 51, 16, s * 51, 6, 2.05, 1.5, steel); }
    // the ring hearth: iron curb, brick lining, the melt, and the turning cover with its slots
    disc(hx, 0, 47, 1.2, 0.72, mortar, { seg: 48 });
    plate(arc(hx, 0, 50, 0, Math.PI * 2, 56), [arc(hx, 0, 43, 0, Math.PI * 2, 56)], y1 - 0.1, 0.36, ironL, { bevel: 0.05, dirt: 0 });
    bolts(hx, 0, 46.5, 20, y1 + 0.26, 1.6, bright);
    brickRing(hx, 0, 37, 43.5, 22, y1 - 0.1, 0.24, BS);
    sheet(arc(hx, 0, 38, 0, Math.PI * 2, 56), y1 + 0.07, meltMat({ cover: 0.02, swirl: 4, edge: (u, q) => { const e = Math.hypot(u - 0.5, q - 0.5) * 2; return e < 0.75 ? e * 0.4 : 0.3 + (e - 0.75) * 2.2; } }));
    const slots = []; for (let i = 0; i < 6; i++) { // six curved slots, wider outward
      const a = turn + i * Math.PI / 3, e = (r, t) => [hx + Math.cos(a + t) * r, Math.sin(a + t) * r];
      slots.push([e(12, 0), e(17, 0.02), e(22, 0.1), e(27.5, 0.22), ...arc(hx, 0, 27.5, a + 0.32, a + 0.86, 5), e(22, 0.8), e(17, 0.68), e(12, 0.5)]); }
    plate(arc(hx, 0, 31.5, 0, Math.PI * 2, 56), slots, y1 + 0.2, 0.14, iron, { bevel: 0.03, dirt: 0 });
    bolts(hx, 0, 29.6, 12, y1 + 0.34, 1.2, steel, turn);
    disc(hx, 0, 10.5, y1 + 0.34, 0.14, ironL); bolts(hx, 0, 7.8, 6, y1 + 0.48, 1.2, bright, turn); L.cyl(5 * k, 0.12, red, hx * k, y1 + 0.48, 0, O({ seg: 6, dirt: 0 }));
    fire(hx, 0, y1 + 1, 6, 3.2);
    // three chimneys along the back, a bumper beam under them
    ext(rr(-97, -51, 14, 102, 3), 0.46, 0.4, armor, { bevel: 0.05 });
    for (const [y, r, h] of [[-32, 13, 2.2], [0, 15, 2.7], [32, 13, 2.2]]) {
      ext(rr(-88, y - r - 1, 28, 2 * r + 2, 4), 0.6, 1.1, iron, { bevel: 0.05 });
      L.cyl(r * k, h, ironL, -80 * k, 1.5, y * k, O({ seg: 32, dirt: 0.3, rTop: (r - 1.5) * k, soot: 1, open: true }));
      for (const t of [0.12, 0.45, 0.78]) { L.hoop((r - 1.5 * t + 0.4) * k, 1.4 * k, iron, -80 * k, 1.5 + h * t, y * k, O()); for (let i = 0; i < 9; i++) { const a = i * 0.7; L.box(2.4 * k, 0.14, 2.4 * k, ironL, (-80 + Math.cos(a) * (r + 0.6)) * k, 1.43 + h * t, y * k + Math.sin(a) * (r + 0.6) * k, O({ ry: -a, dirt: 0 })); } }
      brickRing(-80, y, r - 5.5, r - 0.2, 11, 1.35 + h, 0.3, BR);
      L.cyl((r - 5.5) * k, 0.02, black, -80 * k, 1.0 + h, y * k, O({ seg: 24, dirt: 0, cast: false }));
      disc(-80, y, r - 9.5, 1.03 + h, 0.02, castMat('#b03208', 0.5, '#2a0c02'), { cast: false });
      L.cyl((r - 5.4) * k, 0.62, black, -80 * k, 1.02 + h, y * k, O({ seg: 24, dirt: 0, open: true, cast: false })).material.side = THREE.DoubleSide;
    }
    for (const s of [-1, 1]) beamL([-80 * k, 2.9, s * 12 * k], [-80 * k, 2.9, s * 20 * k], 0.14, 0.14, steel, { dirt: 0 });
    // the casting tray at the front, the brow's eye over it
    ext(poly([[40, -26], [102, -26], [107, -20], [107, 20], [102, 26], [40, 26]]), 0.45, 0.4, armor, { bevel: 0.05 });
    tray(46, -23, 60, 46, 0.84); casting(73, 0, 0.5, 1, 0.94, 1.2); if (CAST) fire(74, 0, 1.7, 1, 1.8, '#ff5a18');
    ext(poly([[36, -30], [46, -24], [46, 24], [36, 30]]), 1.2, 0.95, iron, { bevel: 0.05 });
    slit([[45, -5], [45, 5], [40, 17], [37, 16], [41, 4], [41, -4], [37, -16], [40, -17]], 2.14);
    // two claw arms folded over it
    for (const s of [-1, 1]) {
      disc(42, s * 42, 11, 1.3, 0.9, ironL);
      link(42, s * 42, 84, s * 54, 13, 2.0, 0.26, red, { w2: 10 });
      link(84, s * 54, 98, s * 30, 9, 2.24, 0.24, red, { w2: 8 });
      L.hcyl(2.4 * k, 30 * k, bright, 62 * k, 2.36, s * 47.7 * k, O({ dirt: 0 })).rotation.y = -s * Math.atan2(12, 42);
      joint(42, s * 42, 7.5, 2.26); joint(84, s * 54, 7, 2.46); joint(98, s * 30, 5.5, 2.46);
      for (const d of [-1, 1]) ext(poly(mir([[98 + d * 2, 30], [98 + d * 9, 25], [98 + d * 8, 15], [98 + d * 3, 10], [98 + d * 4, 17], [98 + d * 3, 23], [98 - d * 1, 26]], s)), 2.1, 0.2, tooth, { bevel: 0.03, dirt: 0 });
      rect(80, s * 66 - 4, 4, 8, 0.7, 0.2, lamp, { dirt: 0, cast: false });
      rect(-97, s * 66 - 5, 4, 10, 0.6, 0.3, glow, { dirt: 0, cast: false }); brake(-97, s * 45 - 4, 5, 8, 0.86);
    }
    mk('melt', hx, 0, y1); mk('mould', 74, 0, 1.2); mk('nose', 107, 0, 1); mk('tail', -97, 0, 1);
    for (let i = 0; i < 3; i++) mk('smoke' + i, -80, (i - 1) * 32, i === 1 ? 4.2 : 3.7);
  }

  if (HERO) {
    const [d, ty, tx] = { a: [28, 0.3, 0], b: [23, 0.75, 0.2], c: [26.6, 1.2, 0] }[v], cam = new THREE.PerspectiveCamera(24, 1, 0.5, 200), az = 0.95, el = 0.72;
    cam.position.set(Math.sin(az) * Math.cos(el) * d + tx, Math.sin(el) * d + ty, Math.cos(az) * Math.cos(el) * d);
    cam.lookAt(tx, ty, 0); cam.updateProjectionMatrix(); L.useCamera(cam);
    const gt = L.canvasTex(2048, (c, n) => { const gr = c.createRadialGradient(n / 2, n / 2, 0, n / 2, n / 2, n / 2); gr.addColorStop(0, '#45423f'); gr.addColorStop(0.45, '#2c2b2b'); gr.addColorStop(1, '#0f1012'); c.fillStyle = gr; c.fillRect(0, 0, n, n); L.speckle(c, n, 90000, 0.035); });
    gt.wrapS = gt.wrapT = THREE.ClampToEdgeWrapping;
    const gg = new THREE.PlaneGeometry(90, 90).rotateX(-Math.PI / 2), gu = gg.attributes.uv; for (let i = 0; i < 4; i++) gu.setXY(i, (gu.getX(i) - 0.5) * 90 / 26 + 0.5, (gu.getY(i) - 0.5) * 90 / 26 + 0.5);
    const g = new THREE.Mesh(gg, new THREE.MeshStandardMaterial({ map: gt, roughness: 0.95 }));
    L.getScene().traverse(o => { if (o.isDirectionalLight) o.intensity *= 1.35; if (o.isHemisphereLight) o.intensity *= 1.5; });
    const rim = new THREE.DirectionalLight(0x8fb4ff, 1.5); rim.position.set(-9, 5, -10); L.getScene().add(rim);
    g.receiveShadow = true; g.userData.decal = true; g.position.y = 0.02; g.material.envMapIntensity = 0.2; L.getRoot().add(g);
  }
  R.finish();
}
