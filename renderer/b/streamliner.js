// The Streamliner (TRAIN_STREAM): a Freight Train refitted for speed. Three design directions; the owner picked C,
// "Needle" (Dec 5 2026), which is the default and the game's art (tools/render_streamliner.sh, then
// tools/install_streamliner.py; ART_GUIDE Batch 50; its cars with the freight ones, Batch 49).
// Same frame as b/freight.js: top-down, orthographic straight down, facing +x, 10 units across the frame (256 px final),
// each car 8 units coupler to coupler (couplers at x +-3.95, z 0), symmetric about z = 0, bogie wheels on the rail lines
// (z +-2.19). The locomotive's nose runs on past its front coupler line into the frame's margin (to x 4.85): nothing is
// coupled ahead of it. Low profile: roof at about 2.2 (the Freight Train's hood is 2.9, its cab 3.1).
//   ?v=a  "Lancer Dart":      the Freight Train's gunmetal armour, stretched: a long flattened duck-bill nose, the
//                             Lancer sensor-slit eye drawn out along it, flush skirts with team light bars.
//   ?v=b  "Phase 2 Express":  the Accord's transit standard (the Maglev pod's sibling): off-white shell over a gunmetal
//                             skirt, a rounded ogive nose with a glass canopy, a continuous dark window band.
//   ?v=c  "Needle":           a graphite armoured dart: a long knife-point nose tipped in hazard yellow, a team light
//                             spine down the roof of every car, tail fins, closed gangway shrouds.
//   ?part=loco | goods | wagon (the goods car empty, as the game's) | troop | tank
//        | troop-lit (the troop windows alone, lit: the game shows one per two riders) | brake (the tail lenses alone, lit)
//        | layer (the Track Layer, ART_GUIDE Batch 51: ?fill=2|1|0 its sleepers full, half, gone) | layer-rails (its two
//          lengths of rail alone) | layer-arm (its slewing gantry alone, about x 2.45): b/layerkit.js
//   ?load=crates|ore (goods)   ?riders=0..12 (troop: lit windows)
//   Evening and night (Needle): a brighter team spine, the nose's marker lamps and a cool low rim light, so its dark
//   hull still reads on a dark map.
//   ?view=top (default) | hero (a 3/4 presentation shot of a whole train on track; ?consist=loco,troop,goods)
import { layerLoad, layerRails, layerTurntable, layerArm, only } from './layerkit.js';
const Q = new URLSearchParams(location.search);
const HERO = Q.get('view') === 'hero';
export const config = HERO ? { pad: false, size: 2400, w: 2400, h: 1260 } : { pad: false, size: 512 };

export default function (L) {
  const { M, THREE, TEAM, TOD } = L;
  const V = Q.get('v') || 'c', DARK = TOD === 'evening' || TOD === 'night';
  const brakeLens = [], litWin = [];
  L.seed(2207);
  let PAR = L.getRoot();
  const O = (o = {}) => Object.assign({ parent: PAR }, o);
  const box = (w, h, d, m, x, y, z, o) => L.box(w, h, d, m, x, y, z, O(o));
  const cyl = (r, h, m, x, y, z, o) => L.cyl(r, h, m, x, y, z, O(o));
  const hcyl = (r, len, m, x, y, z, o) => L.hcyl(r, len, m, x, y, z, O(o));
  const mesh = (g, m, x, y, z, o) => L.mesh(g, m, x, y, z, O(o));

  // ---------- materials per direction ----------
  const eye = (hex, k = 1.2, g = 0.3) => { const m = M.emit(hex, k).clone(); m.color = new THREE.Color(hex).multiplyScalar(0.12); m.roughness = 0.6; m.envMapIntensity = 0.1; m.userData.glow = '#' + new THREE.Color(hex).multiplyScalar(g).getHexString(); return m; };
  const hazTex = L.canvasTex(256, (g, n) => {
    g.fillStyle = '#1b1a17'; g.fillRect(0, 0, n, n); g.fillStyle = '#f0a030'; const s = n / 10;
    for (let x = -n; x < 2 * n; x += 2 * s) { g.beginPath(); g.moveTo(x, n); g.lineTo(x + s, n); g.lineTo(x + s + n, 0); g.lineTo(x + n, 0); g.closePath(); g.fill(); }
    for (let i = 0; i < 500; i++) { g.fillStyle = `rgba(50,40,30,${L.rnd() * 0.3})`; g.fillRect(L.rnd() * n, L.rnd() * n, 3, 2); }
  });
  const haz = new THREE.MeshStandardMaterial({ map: hazTex, roughness: 0.7, metalness: 0.2, vertexColors: true });
  const D = {
    a: { shell: M.paint('#3a4046', { rivets: false, panelW: 128, panelH: 512 }), roof: M.paint('#4f565e', { rivets: false, panelW: 128, panelH: 512 }), skirt: M.paint('#2c3135', { rivets: false }) },
    b: { shell: M.paint('#c9c5ba', { rivets: false, panelW: 256, panelH: 512, rough: 0.55 }), roof: M.paint('#b9b5aa', { rivets: false, panelW: 256, panelH: 512, rough: 0.6 }), skirt: M.paint('#50565c', { rivets: false }) },
    c: { shell: M.paint('#2b3035', { rivets: true, panelW: 128, panelH: 256 }), roof: M.paint('#363c42', { rivets: false, panelW: 128, panelH: 256 }), skirt: M.paint('#22262a', { rivets: false }) },
  }[V];
  const dark = M.plain('#1a1c1f', 0.7, 0.3), black = M.plain('#08090a', 0.85), seamM = M.plain('#101214', 0.8), steel = M.plain('#626970', 0.3, 0.85);
  const glass = M.plain('#0b1118', 0.12, 0.7), team = M.emit(TEAM, 1.1), teamHi = M.emit(TEAM, DARK && V === 'c' ? 2.4 : 1.6), lampW = M.emit('#fff1d0', 2.2), amber = M.emit('#ff9a2a', 1.3);
  const brakeM = M.plain('#5a1414', 0.35), yel = M.paint('#d2a326', { rivets: false }), grille = M.grille('#2a2f34');
  const winLit = M.emit('#ffc861', 0.8), winOff = M.plain('#121a22', 0.15, 0.6);

  // ---------- the loft: superellipse half-sections along x ----------
  // a section {w, h, y0, n}: from (z +w/2, y0) up over the roof to (z -w/2, y0); n = squareness (2 ellipse, 4 boxy)
  const SEG = 28;
  function ring(s, a0, a1, off, seg) {
    const pts = [];
    for (let j = 0; j <= seg; j++) {
      const t = a0 + (a1 - a0) * j / seg, c = Math.cos(t), sn = Math.sin(t), e = 2 / s.n;
      const z = (s.w / 2 + off) * Math.sign(c) * Math.pow(Math.abs(c), e), y = s.y0 + (s.h + off) * Math.pow(Math.abs(sn), e);
      pts.push([z, y]);
    }
    return pts;
  }
  // prof(x) -> section; xs: the x stations. o.a0/a1 an angle range (a band), o.off lifted off the surface
  function loft(prof, xs, mat, o = {}) {
    const a0 = o.a0 ?? 0, a1 = o.a1 ?? Math.PI, off = o.off ?? 0, seg = o.seg ?? SEG, full = a0 === 0 && a1 === Math.PI && !o.open;
    const P = [], UV = [], I = [];
    const rings = xs.map(x => ring(prof(x), a0, a1, off, seg));
    const nr = seg + 1;
    xs.forEach((x, i) => { let acc = 0; rings[i].forEach((p, j) => { if (j) acc += Math.hypot(p[0] - rings[i][j - 1][0], p[1] - rings[i][j - 1][1]); P.push(x, p[1], p[0]); UV.push(x / 2, acc / 2); }); });
    for (let i = 0; i < xs.length - 1; i++) for (let j = 0; j < seg; j++) {
      const a = i * nr + j, b = a + 1, c = a + nr, d = c + 1; I.push(a, c, b, b, c, d);
    }
    if (full) {                                   // the flat bottom, then the end caps
      for (let i = 0; i < xs.length - 1; i++) { const a = i * nr + seg, b = i * nr, c = a + nr, d = b + nr; I.push(a, c, b, b, c, d); }
      for (const [i, dir] of [[0, -1], [xs.length - 1, 1]]) {
        const s = prof(xs[i]); if (s.w < 0.02) continue;
        const base = P.length / 3; let cy = 0; rings[i].forEach(p => (cy += p[1])); cy /= nr;
        P.push(xs[i], cy, 0); UV.push(0, 0); const ci = base;
        const st = P.length / 3; rings[i].forEach(p => { P.push(xs[i], p[1], p[0]); UV.push(p[0] / 2, p[1] / 2); });
        for (let j = 0; j < nr; j++) { const j2 = (j + 1) % nr; if (dir > 0) I.push(ci, st + j2, st + j); else I.push(ci, st + j, st + j2); }
      }
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(UV, 2)); g.setIndex(I);
    g.computeVertexNormals();
    return mesh(g, mat, 0, 0, 0, Object.assign({ dirt: 0.35, dirtH: 1.4 }, o.band ? { dirt: 0, cast: false } : {}, o.mo || {}));
  }
  const stations = (x0, x1, n = 60) => Array.from({ length: n + 1 }, (_, i) => x0 + (x1 - x0) * i / n);
  const sm = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
  const band = (prof, x0, x1, ta, tb, mat, off = 0.012, n = 40) => loft(prof, stations(x0, x1, n), mat, { a0: ta, a1: tb, off, band: true, seg: 6 });
  // angle on a section where z = zz (upper surface), for placing bands by their width across the car
  const angAt = (s, zz) => { let lo = 0, hi = Math.PI / 2; for (let k = 0; k < 30; k++) { const m = (lo + hi) / 2, z = s.w / 2 * Math.pow(Math.cos(m), 2 / s.n); if (z > zz) lo = m; else hi = m; } return (lo + hi) / 2; };
  // a band between |z| = za and zb on both sides (zb > za), or across the middle (za = 0)
  function bandZ(prof, x0, x1, za, zb, mat, off = 0.012, n = 40) {
    const s0 = prof((x0 + x1) / 2);
    if (za <= 0) { const t = angAt(s0, zb); return band(prof, x0, x1, t, Math.PI - t, mat, off, n); }
    const t1 = angAt(s0, zb), t2 = angAt(s0, za);
    band(prof, x0, x1, t1, t2, mat, off, n); band(prof, x0, x1, Math.PI - t2, Math.PI - t1, mat, off, n);
  }

  // ---------- running gear ----------
  const RZ = 2.19, WR = 0.5;
  function bogie(bx) {
    for (const ax of [-0.75, 0.75]) {
      hcyl(0.07, RZ * 2, M.steel, bx + ax, WR, 0, { axis: 'z' });
      for (const s of [-1, 1]) { const g = new THREE.CylinderGeometry(WR, WR, 0.2, 32, 1); g.rotateX(Math.PI / 2); mesh(g, M.steel, bx + ax, WR, s * RZ, { dirt: 0 }); }
    }
    for (const s of [-1, 1]) box(2.2, 0.3, 0.14, dark, bx, 0.5, s * (RZ + 0.2), { dirt: 0 });
  }
  function coupler(xe, sgn) {
    box(0.55, 0.22, 0.28, dark, xe - sgn * 0.15, 0.85, 0, { dirt: 0 });
    box(0.22, 0.26, 0.42, M.plain('#4f565e', 0.5, 0.5), xe - sgn * 0.02, 0.83, 0, { dirt: 0 });
  }
  // the skirt: a wide low fairing over the wheels (the rails are 4.38 apart, so the hull flares out over them)
  const SKW = 4.62, SKY = 0.2, SKH = 0.82;
  function skirt(x0, x1, opt = {}) {
    const prof = x => {
      const e0 = Math.sqrt(sm(x0 - 0.05, x0 + 0.4, x)), e1 = opt.noseX != null ? Math.pow(1 - sm(opt.noseX, x1, x), 0.55) : Math.sqrt(1 - sm(x1 - 0.4, x1 + 0.05, x));
      const wt = opt.tipW ?? SKW * 0.8, ws = SKW * (0.8 + 0.2 * e0);
      return { w: opt.noseX != null ? wt + (ws - wt) * e1 : SKW * (0.8 + 0.2 * Math.min(e0, e1)), h: SKH, y0: SKY, n: 6 };
    };
    loft(prof, stations(x0, x1, 50), D.skirt, { mo: { dirt: 0.5, dirtH: 0.6 } });
    // team light bar along the top edge of each skirt
    if (opt.light !== false) {
      const xa = x0 + 0.5, xb = (opt.noseX != null ? opt.noseX : x1) - 0.4;
      for (const s of [-1, 1]) box(xb - xa, 0.03, 0.09, team, (xa + xb) / 2, SKY + SKH + 0.002, s * (SKW / 2 - 0.22), { dirt: 0, cast: false });
    }
    return prof;
  }

  // ---------- body profiles ----------
  const Y0 = 0.9;                      // body bottom (on the skirt)
  const BW = { a: 3.4, b: 3.35, c: 3.15 }[V], BH = { a: 1.0, b: 1.12, c: 0.92 }[V], BN = { a: 2.9, b: 2.35, c: 3.4 }[V];
  const TAIL = -3.72, TIP = 4.85;
  // the locomotive: straight body, then the nose from NX to the tip
  const NX = { a: -0.7, b: 1.0, c: -0.6 }[V], FB = { a: 1.0, b: 1.0, c: 0.2 }[V];
  function locoProf(x) {
    const e0 = Math.sqrt(sm(TAIL - 0.02, TAIL + 0.45, x));
    let w = 0.5 * BW + 0.5 * BW * e0, h = BH * (0.85 + 0.15 * e0), n = BN;
    if (x > NX) {
      const u = Math.min(1, (x - NX) / (TIP - NX));
      if (V === 'a') {          // duck bill: stays wide, roof drops in a long concave sweep, a rounded broad tip
        w = BW * Math.pow(Math.max(0, 1 - Math.pow(u, 3.4)), 0.42); h = BH * (0.2 + 0.8 * Math.pow(1 - u, 1.7)); n = BN - 0.9 * u;
      } else if (V === 'b') {   // ogive: a rounded bullet
        w = BW * Math.pow(Math.max(0, 1 - Math.pow(u, 2.2)), 0.5); h = BH * Math.pow(Math.max(0, 1 - Math.pow(u, 1.8)), 0.55) * 0.92 + BH * 0.08; n = BN - 0.5 * u;
      } else {                  // needle: a long straight-sided knife point
        w = BW * Math.pow(1 - u, 1.05) * (1 - 0.15 * u); h = BH * (0.12 + 0.88 * Math.pow(1 - u, 1.25)); n = BN - 1.6 * u;
      }
      w = Math.max(w, 0.18); h = Math.max(h, 0.12);
    }
    return { w, h, y0: Y0, n };
  }
  // a car: rounded ends both ways
  const CX = 3.62;
  function carProf(bw = BW, bh = BH, bn = BN) {
    return x => { const e = Math.sqrt(Math.min(sm(-CX - 0.02, -CX + 0.3, x), 1 - sm(CX - 0.3, CX + 0.02, x))); return { w: bw * (0.86 + 0.14 * e), h: bh * (0.88 + 0.12 * e), y0: Y0, n: bn }; };
  }

  // ---------- the locomotive ----------
  function loco() {
    for (const bx of [-2.6, FB]) bogie(bx);
    box(6.4, 0.4, 3.0, dark, -0.6, 0.6, 0, { dirt: 0 });
    skirt(TAIL - 0.05, TIP - 0.75, { noseX: FB + 0.95, tipW: 0.4 });
    coupler(-3.95, -1);
    box(0.24, 0.32, 3.0, haz, -3.78, 0.62, 0, { dirt: 0 });                                      // the tail headstock, hazard striped
    const body = loft(locoProf, stations(TAIL, TIP, 90), D.shell);
    // roof: a lighter top panel along the straight body, flush grilles and the faired pantograph
    const roofW = BW * (V === 'b' ? 0.5 : 0.56);
    bandZ(locoProf, TAIL + 0.35, NX - 0.1, 0, roofW / 2, D.roof, 0.006);
    for (const x of { a: [-2.9, -2.1], b: [-2.9, -2.2], c: [-2.6] }[V]) bandZ(locoProf, x, x + 0.55, 0, 0.62, grille, 0.014, 6);
    // the pantograph, folded flat in a low fairing
    {
      const px0 = V === 'c' ? -1.6 : -1.3, px1 = px0 + 1.6;
      const pf = x => { const u = (x - px0) / (px1 - px0), e = Math.sin(Math.PI * Math.min(1, Math.max(0, u))); return { w: 1.0 * Math.pow(e, 0.4) + 0.05, h: 0.16 * Math.pow(e, 0.6) + 0.01, y0: Y0 + BH - 0.02, n: 2.4 }; };
      loft(pf, stations(px0, px1, 24), D.skirt, { mo: { dirt: 0 } });
      box(0.06, 0.05, 1.3, M.plain('#8d959c', 0.3, 0.9), px0 + 0.25, Y0 + BH + 0.15, 0, { dirt: 0 });
      for (const z of [-0.3, 0.3]) box(1.0, 0.03, 0.04, steel, px0 + 0.8, Y0 + BH + 0.14, z, { dirt: 0 });
    }
    // seams across the body
    for (const x of [-2.4, -1.4, -0.3]) bandZ(locoProf, x, x + 0.03, 0, BW / 2 - 0.02, seamM, 0.009, 1);
    // tail: brake lenses (lit at night) and team tail lamps on the rounded end
    for (const s of [-1, 1]) {
      brakeLens.push(box(0.06, 0.1, 0.42, brakeM, TAIL - 0.02, Y0 + 0.35, s * 1.15, { dirt: 0, cast: false }));
      box(0.06, 0.08, 0.3, team, TAIL + 0.03, Y0 + BH * 0.85 - 0.12, s * 0.7, { dirt: 0, cast: false });
    }
    const uAt = u => NX + (TIP - NX) * u;
    if (V === 'a') {
      // light bars along the shoulders, the windscreen wrapping the nose's root, the eye slit drawn out down the nose
      bandZ(locoProf, TAIL + 0.5, uAt(0.05), BW / 2 - 0.32, BW / 2 - 0.2, team, 0.01);
      bandZ(locoProf, uAt(0.06), uAt(0.2), 0, BW / 2 * 0.62, glass, 0.01);
      bandZ(locoProf, uAt(0.06), uAt(0.2), BW / 2 * 0.62, BW / 2 * 0.72, glass, 0.01);
      bandZ(locoProf, uAt(0.22), uAt(0.83), 0, 0.07, eye(TEAM, 1.3, 0.32), 0.012);
      bandZ(locoProf, uAt(0.3), uAt(0.75), 0.2, 0.26, seamM, 0.01);
      // amber hazard chevrons on the skirt's nose, LED headlight bars low on the tip
      for (const s of [-1, 1]) {
        box(0.5, 0.06, 0.12, lampW, TIP - 0.55, SKY + 0.42, s * 0.55, { dirt: 0, cast: false, ry: s * 0.6 });
        box(0.12, 0.08, 0.14, amber, uAt(0.55), SKY + SKH, s * 1.25, { dirt: 0, cast: false });
      }
      box(0.4, 0.08, 0.36, amber, -1.9, Y0 + BH + 0.01, -0.95, { dirt: 0, cast: false });                 // flush amber beacon
    } else if (V === 'b') {
      // the window band (the seats folded inside), a team pinstripe under it, the glass canopy over the cab
      bandZ(locoProf, TAIL + 0.45, NX - 0.05, BW / 2 - 0.5, BW / 2 - 0.22, glass, 0.01);
      for (let x = TAIL + 1.0; x < NX - 0.3; x += 0.75) bandZ(locoProf, x, x + 0.05, BW / 2 - 0.52, BW / 2 - 0.2, D.shell, 0.016, 1);
      bandZ(locoProf, TAIL + 0.45, uAt(0.4), BW / 2 - 0.15, BW / 2 - 0.08, team, 0.012);
      const cp = x => { const s = locoProf(x); return s; };
      bandZ(cp, uAt(0.02), uAt(0.36), 0, BW / 2 * 0.55, glass, 0.012);
      bandZ(cp, uAt(0.36), uAt(0.38), 0, BW / 2 * 0.5, D.skirt, 0.016, 2);
      bandZ(locoProf, uAt(0.55), uAt(0.92), 0, 0.06, eye(TEAM, 1.1, 0.3), 0.012);
      for (const s of [-1, 1]) box(0.36, 0.06, 0.16, lampW, uAt(0.86), SKY + 0.5, s * 0.42, { dirt: 0, cast: false, ry: s * 0.9 });
      for (const s of [-1, 1]) box(0.1, 0.06, 0.12, amber, uAt(0.5), SKY + SKH, s * 1.5, { dirt: 0, cast: false });
    } else {
      // the team spine down the roof, a hazard-yellow tip with chevrons, tail fins, the eye slit
      bandZ(locoProf, TAIL + 0.3, uAt(0.55), 0, DARK ? 0.1 : 0.075, teamHi, 0.012);
      // marker lamps down both flanks of the nose and a white lamp at the tip (they make its outline at night)
      for (const s of [-1, 1]) for (const u of [0.3, 0.5, 0.68]) { const p = locoProf(uAt(u)); box(0.12, 0.05, 0.1, amber, uAt(u), Y0 + 0.08, s * (p.w / 2 - 0.02), { dirt: 0, cast: false }); }
      box(0.1, 0.06, 0.1, lampW, TIP - 0.12, Y0 + 0.08, 0, { dirt: 0, cast: false });
      bandZ(locoProf, uAt(0.78), TIP, 0, 3, yel, 0.008, 12);
      for (const k of [0, 1, 2]) { const x = uAt(0.62) + k * 0.28; bandZ(locoProf, x, x + 0.12, 0, 3, haz, 0.01, 2); }
      bandZ(locoProf, uAt(0.08), uAt(0.22), 0.15, BW / 2 * 0.8, glass, 0.01);
      bandZ(locoProf, uAt(0.1), uAt(0.2), 0, 0.15, eye(TEAM, 1.3, 0.32), 0.012);
      for (const s of [-1, 1]) {
        const fin = new THREE.Shape(); fin.moveTo(0, 0); fin.lineTo(1.1, 0); fin.lineTo(0.25, 0.42); fin.lineTo(0, 0.42); fin.closePath();
        const g = new THREE.ExtrudeGeometry(fin, { depth: 0.07, bevelEnabled: true, bevelThickness: 0.02, bevelSize: 0.02, bevelSegments: 1 });
        const m = mesh(g, D.roof, TAIL + 0.35, Y0 + BH * 0.85 - 0.05, s * 0.75, { dirt: 0 }); m.rotation.x = -s * 0.5;
        box(0.14, 0.06, 0.1, lampW, TIP - 0.6, SKY + 0.25, s * 0.18, { dirt: 0, cast: false, ry: s * 0.3 });
      }
      for (const x of [-3.0, -1.9, -0.8, 0.3]) bandZ(locoProf, x, x + 0.025, 0.2, BW / 2 - 0.05, seamM, 0.01, 1);
    }
    return body;
  }

  // ---------- the cars ----------
  // the goods car: a faired open well (the load the game draws sits inside: x +-3.0, z +-1.35)
  function goods(load) {
    for (const bx of [-2.5, 2.5]) bogie(bx);
    box(6.6, 0.4, 3.0, dark, 0, 0.6, 0, { dirt: 0 });
    skirt(-3.72, 3.72);
    for (const s of [-1, 1]) { coupler(s * 3.95, s); box(0.22, 0.3, 2.6, haz, s * 3.76, 0.62, 0, { dirt: 0 }); }
    const prof = carProf(BW, BH * 0.85, BN);
    const WX = 3.05, WZ = 1.38;
    // the shell: shoulders along both sides, closed ends
    const s0 = prof(0), tOpen = angAt(s0, WZ);
    loft(prof, stations(-3.72, 3.72, 60), D.shell, { a0: 0, a1: tOpen, open: true, seg: 12 });
    loft(prof, stations(-3.72, 3.72, 60), D.shell, { a0: Math.PI - tOpen, a1: Math.PI, open: true, seg: 12 });
    for (const [a, b] of [[-3.72, -WX], [WX, 3.72]]) loft(prof, stations(a, b, 12), D.shell);
    // the well: a dark floor and inner walls
    const top = Y0 + BH * 0.85;
    box(WX * 2, 0.05, WZ * 2, M.plain('#1c1b19', 0.9), 0, Y0 + 0.15, 0, { dirt: 0 });
    for (const s of [-1, 1]) { box(WX * 2, top - Y0 - 0.2, 0.05, M.plain('#24262a', 0.85), 0, Y0 + 0.15, s * WZ, { dirt: 0 }); box(0.05, top - Y0 - 0.2, WZ * 2, M.plain('#24262a', 0.85), s * WX, Y0 + 0.15, 0, { dirt: 0 }); }
    // coaming round the opening
    for (const s of [-1, 1]) { box(WX * 2 + 0.1, 0.05, 0.08, D.roof, 0, top - 0.06, s * (WZ + 0.02), { dirt: 0 }); box(0.08, 0.05, WZ * 2 + 0.1, D.roof, s * (WX + 0.02), top - 0.06, 0, { dirt: 0 }); }
    if (V === 'b') bandZ(prof, -3.4, 3.4, BW / 2 - 0.15, BW / 2 - 0.08, team, 0.012);
    if (V === 'c') { for (const s of [-1, 1]) box(0.5, 0.03, 0.12, teamHi, s * 3.35, top + 0.0, 0, { dirt: 0, cast: false }); shroud(); }
    if (V === 'a') for (const s of [-1, 1]) box(0.08, 0.05, 0.6, team, s * 3.4, top - 0.02, 0, { dirt: 0, cast: false });
    // a sample load (the game draws its own)
    if (load === 'crates') {
      const cols = ['#7d6a4c', '#5a6b73', '#8a5b3c', '#6c705a'];
      for (let i = 0; i < 4; i++) for (const s of [-1, 1]) { const c = M.paint(cols[(i + (s > 0 ? 1 : 0)) % 4], { rivets: false, panelW: 64, panelH: 64 }); box(1.35, 0.75, 1.2, c, -2.25 + i * 1.5, Y0 + 0.2, s * 0.66); }
    } else if (load === 'ore') {
      const g = new THREE.SphereGeometry(1, 48, 24, 0, Math.PI * 2, 0, Math.PI / 2); const pos = g.attributes.position;
      for (let i = 0; i < pos.count; i++) { const y = pos.getY(i); const n = 1 + 0.12 * Math.sin(pos.getX(i) * 9 + pos.getZ(i) * 7) * y + 0.06 * Math.sin(pos.getX(i) * 23) * y; pos.setXYZ(i, pos.getX(i) * 2.95, y * 0.85 * n, pos.getZ(i) * 1.32); }
      g.computeVertexNormals(); mesh(g, M.rough('#8a4f30'), 0, Y0 + 0.2, 0, { dirt: 0 });
      for (let i = 0; i < 26; i++) { const a = L.rnd() * Math.PI * 2, r = Math.sqrt(L.rnd()); box(0.14, 0.1, 0.12, M.plain('#5b3524', 0.95), Math.cos(a) * r * 2.6, Y0 + 0.2 + 0.85 * Math.sqrt(1 - r * r) - 0.05, Math.sin(a) * r * 1.15, { dirt: 0 }); }
    }
  }
  // closed gangway shrouds at both ends (Needle)
  function shroud() {
    for (const s of [-1, 1]) { const g = new THREE.CylinderGeometry(0.9, 0.9, 0.3, 24, 1, false, 0, Math.PI); g.rotateZ(Math.PI / 2); g.rotateX(Math.PI / 2); g.rotateX(-Math.PI / 2); mesh(g, M.ribbed('#1c1f22'), s * 3.82, Y0 + 0.05, 0, { dirt: 0, ry: 0 }); }
  }
  // the troop car: a closed coach, six windows down each side (lit amber for riders aboard), a team band down the roof
  function troop(riders) {
    for (const bx of [-2.5, 2.5]) bogie(bx);
    box(6.6, 0.4, 3.0, dark, 0, 0.6, 0, { dirt: 0 });
    skirt(-3.72, 3.72);
    for (const s of [-1, 1]) { coupler(s * 3.95, s); box(0.22, 0.3, 2.6, haz, s * 3.76, 0.62, 0, { dirt: 0 }); }
    const prof = carProf();
    loft(prof, stations(-3.72, 3.72, 60), V === 'b' ? D.shell : M.paint(V === 'a' ? '#3d4438' : '#2d3330', { rivets: V === 'c', panelW: 128, panelH: 256 }));
    bandZ(prof, -3.3, 3.3, 0, BW * 0.3, D.roof, 0.006);
    bandZ(prof, -3.1, 3.1, 0, V === 'c' ? (DARK ? 0.1 : 0.075) : 0.1, V === 'c' ? teamHi : team, 0.012);
    for (const x of [-2.3, 2.0]) bandZ(prof, x, x + 0.4, 0.25, 0.65, grille, 0.014, 4);
    const zW0 = BW / 2 - 0.48, zW1 = BW / 2 - 0.22;
    for (let i = 0; i < 6; i++) for (const s of [-1, 1]) {
      const x = -3.0 + i * 1.0 + (i >= 3 ? 0.3 : 0), on = i * 2 + (s > 0 ? 1 : 0) < riders;
      const t1 = angAt(prof(x), zW1), t2 = angAt(prof(x), zW0);
      const w = band(prof, x, x + 0.72, s > 0 ? t1 : Math.PI - t2, s > 0 ? t2 : Math.PI - t1, on ? winLit : winOff, 0.012, 4);
      if (on) litWin.push(w);
    }
    for (const s of [-1, 1]) bandZ(prof, -0.12, 0.12, BW / 2 - 0.5, BW / 2 - 0.05, seamM, 0.014, 2);      // the sliding doors
    if (V === 'b') bandZ(prof, -3.4, 3.4, BW / 2 - 0.15, BW / 2 - 0.08, team, 0.012);
    if (V === 'c') shroud();
  }
  // the tank car: a faired tank, a dome with its hatch ringed in team colour, an orange hazard band, a walkway at one end
  function tank() {
    for (const bx of [-2.5, 2.5]) bogie(bx);
    box(6.6, 0.4, 3.0, dark, 0, 0.6, 0, { dirt: 0 });
    skirt(-3.72, 3.72);
    for (const s of [-1, 1]) { coupler(s * 3.95, s); box(0.22, 0.3, 2.6, haz, s * 3.76, 0.62, 0, { dirt: 0 }); }
    const prof = carProf(BW * 0.98, BH * 1.08, 2.05);
    loft(prof, stations(-3.72, 3.72, 70), M.paint('#a9b0b7', { rivets: false, panelW: 512, panelH: 512, rough: 0.45, metal: 0.55 }));
    for (const x of [-1.9, 1.9]) bandZ(prof, x, x + 0.1, 0, 3, M.plain('#2a2f34', 0.6, 0.5), 0.01, 2);         // hoops
    bandZ(prof, -3.0, 3.0, BW / 2 - 0.62, BW / 2 - 0.45, M.plain('#e2792b', 0.6, 0.1), 0.012);                 // hazard band
    const top = Y0 + BH * 1.08;
    cyl(0.5, 0.18, M.plain('#8d959c', 0.4, 0.6), 0, top - 0.06, 0, { seg: 40, dirt: 0 });
    L.hoop(0.5, 0.04, team, 0, top + 0.12, 0, { parent: PAR });
    cyl(0.24, 0.08, M.plain('#3a4047', 0.5, 0.5), 0, top + 0.1, 0, { seg: 28, dirt: 0 });
    box(0.9, 0.04, 0.5, M.grating, -2.85, top - 0.08, 0, { dirt: 0 });
    for (const s of [-1, 1]) box(0.06, 0.04, 0.09, M.plain('#d9d0c0', 0.6), -3.25, top - 0.1, s * 0.38, { dirt: 0 });
    for (const s of [-1, 1]) for (const dx of [-0.25, 0.25]) box(0.2, 0.02, 0.2, M.plain('#f2f0e8', 0.6), dx * 4, top - 0.12, s * 0.95, { dirt: 0, cast: false, ry: Math.PI / 4 }); // FLAMMABLE diamonds
    box(0.06, 0.12, 0.2, brakeM, -3.73, Y0 + 0.6, 0, { dirt: 0, cast: false });                                 // red marker at its tail
    if (V === 'b') bandZ(prof, -3.4, 3.4, BW / 2 - 0.12, BW / 2 - 0.06, team, 0.012);
    if (V === 'c') { bandZ(prof, -3.2, -0.7, 0, DARK ? 0.085 : 0.06, teamHi, 0.012); bandZ(prof, 0.7, 3.2, 0, DARK ? 0.085 : 0.06, teamHi, 0.012); shroud(); }
    if (V === 'a') for (const s of [-1, 1]) box(0.08, 0.05, 0.5, team, s * 3.5, Y0 + BH * 0.75, 0, { dirt: 0, cast: false });
  }

  // the Track Layer: the goods car's faired shell and open well, sleepers stacked in the well in three strapped bundles,
  // two lengths of rail down its sides, a slewing hazard-yellow gantry over its front end on a pedestal in the well
  const layerParts = {};
  function layer(fill) {
    for (const bx of [-2.5, 2.5]) bogie(bx);
    box(6.6, 0.4, 3.0, dark, 0, 0.6, 0, { dirt: 0 });
    skirt(-3.72, 3.72);
    for (const s of [-1, 1]) { coupler(s * 3.95, s); box(0.22, 0.3, 2.6, haz, s * 3.76, 0.62, 0, { dirt: 0 }); }
    const prof = carProf(BW, BH * 0.85, BN), WX = 3.05, WZ = 1.38, s0 = prof(0), tOpen = angAt(s0, WZ), top = Y0 + BH * 0.85, FY = Y0 + 0.15;
    loft(prof, stations(-3.72, 3.72, 60), D.shell, { a0: 0, a1: tOpen, open: true, seg: 12 });
    loft(prof, stations(-3.72, 3.72, 60), D.shell, { a0: Math.PI - tOpen, a1: Math.PI, open: true, seg: 12 });
    for (const [a, b] of [[-3.72, -WX], [WX, 3.72]]) loft(prof, stations(a, b, 12), D.shell);
    box(WX * 2, 0.05, WZ * 2, M.plain('#1c1b19', 0.9), 0, FY, 0, { dirt: 0 });
    for (const s of [-1, 1]) { box(WX * 2, top - Y0 - 0.2, 0.05, M.plain('#24262a', 0.85), 0, FY, s * WZ, { dirt: 0 }); box(0.05, top - Y0 - 0.2, WZ * 2, M.plain('#24262a', 0.85), s * WX, FY, 0, { dirt: 0 }); }
    for (const s of [-1, 1]) { box(WX * 2 + 0.1, 0.05, 0.08, D.roof, 0, top - 0.06, s * (WZ + 0.02), { dirt: 0 }); box(0.08, 0.05, WZ * 2 + 0.1, D.roof, s * (WX + 0.02), top - 0.06, 0, { dirt: 0 }); }
    if (V === 'c') { for (const s of [-1, 1]) box(0.5, 0.03, 0.12, teamHi, s * 3.35, top, 0, { dirt: 0, cast: false }); shroud(); }
    const K = { L, box, cyl, mesh, beam: L.beam, M, THREE, team: V === 'c' ? teamHi : team, haz, dark, steel, top: D.roof, armor: D.shell, roof: D.roof, amber, parent: PAR };
    const PX0 = 2.45, PY = top - 0.12;
    cyl(0.5, PY - FY, dark, PX0, FY, 0, { seg: 32, dirt: 0 });                       // the gantry's pedestal, up out of the well
    layerTurntable(K, { px: PX0, y: PY, r: 0.6 });
    layerLoad(K, { y: FY, sx: 0.95, xs: [-2.15, -0.55, 1.05], fill, n: 5, pitch: 0.32 });
    layerParts.rails = layerRails(K, { y: FY, x0: -2.95, x1: 1.85, z: 1.17 });
    layerParts.arm = layerArm(K, { px: PX0, y: PY + 0.12, span: 1.85, hy: 1.35, r: 0.5 });
  }

  function build(kind) {
    if (kind === 'layer' || kind === 'layer-rails' || kind === 'layer-arm') return layer(kind === 'layer' ? +(Q.get('fill') ?? 2) : 2);
    if (kind === 'loco' || kind === 'brake') loco();
    else if (kind === 'troop') troop(+(Q.get('riders') ?? 8));
    else if (kind === 'troop-lit') troop(12);
    else if (kind === 'wagon') goods('');
    else if (kind === 'tank') tank();
    else goods(kind === 'ore' ? 'ore' : kind === 'empty' ? '' : (Q.get('load') ?? 'crates'));
  }
  const finishMats = () => {
    const seen = new Set(), k = HERO ? 0.7 : 0.35;
    L.getRoot().traverse(o => { if (o.isMesh && !seen.has(o.material) && o.material.envMapIntensity !== undefined) { seen.add(o.material); o.material.envMapIntensity *= o.material.emissiveIntensity > 0 ? 1 : k; } });
  };

  if (!HERO) {
    const W = 10, cam = new THREE.OrthographicCamera(-W / 2, W / 2, W / 2, -W / 2, 0.1, 100);
    cam.position.set(0, 40, 0); cam.up.set(0, 0, -1); cam.lookAt(0, 0, 0); cam.updateProjectionMatrix(); L.useCamera(cam);
    L.getScene().traverse(o => { if (o.isDirectionalLight) o.intensity *= o.castShadow ? 0.58 : 0.6; if (o.isHemisphereLight) o.intensity *= 0.7; });
    const part = Q.get('part') || 'loco';
    build(part);
    finishMats();
    if (DARK && V === 'c') {   // a cool rim light from low ahead and to one side: the dark hull's edges catch it
      const rk = part === 'tank' ? 0.45 : 1;   // (the silver tank catches it far more than the graphite)
      const rim = new THREE.DirectionalLight(0xa9c2ff, (TOD === 'night' ? 4 : 1.6) * rk); rim.position.set(8, 4.5, -10); L.getScene().add(rim);
      const rim2 = new THREE.DirectionalLight(0xa9c2ff, (TOD === 'night' ? 2.2 : 0.9) * rk); rim2.position.set(-8, 4.5, 10); L.getScene().add(rim2);
    }
    if (part === 'layer') { for (const m of layerParts.rails) m.visible = false; layerParts.arm.traverse(o => { if (o.isMesh) o.visible = false; }); }
    if (part === 'layer-rails' || part === 'layer-arm') only(L.getRoot(), part === 'layer-rails' ? layerParts.rails : layerParts.arm);
    if (part === 'brake' || part === 'troop-lit') {   // the overlays: only these parts, lit
      L.getRoot().traverse(o => { if (o.isMesh) o.visible = false; });
      for (const m of part === 'brake' ? brakeLens : litWin) { m.visible = true; if (part === 'brake') m.material = M.emit('#ff2a1e', 4); }
    }
    return;
  }

  // ---------- hero: a whole train on a stretch of track, 3/4 view ----------
  const consist = (Q.get('consist') || 'loco,troop,crates').split(',');
  consist.forEach((kind, i) => { PAR = L.group(-8 * i, 0, 0); build(kind); });
  PAR = L.getRoot();
  const gx0 = -60, gx1 = 40;
  const ground = new THREE.PlaneGeometry(240, 200, 1, 1); ground.rotateX(-Math.PI / 2); { const uv = ground.attributes.uv; for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * 40, uv.getY(i) * 34); }
  L.mesh(ground, M.rough('#a3744a'), -10, -0.32, -40, { dirt: 0, cast: false });
  box(gx1 - gx0, 0.25, 7.6, M.rough('#6f665c'), (gx0 + gx1) / 2, -0.32, 0, { dirt: 0, cast: false });         // ballast
  for (let x = gx0 + 0.3; x < gx1; x += 0.95) box(0.42, 0.12, 5.6, M.plain('#3a2c22', 0.9), x, -0.07, 0, { dirt: 0 });
  for (const s of [-1, 1]) { box(gx1 - gx0, 0.12, 0.16, M.plain('#5a5f66', 0.45, 0.7), (gx0 + gx1) / 2, 0.0, s * RZ, { dirt: 0 }); box(gx1 - gx0, 0.02, 0.1, M.plain('#c9ced6', 0.25, 0.95), (gx0 + gx1) / 2, 0.12, s * RZ, { dirt: 0 }); }
  // a few rocks and a cable trough beside the line
  for (let i = 0; i < 40; i++) { const x = gx0 + L.rnd() * (gx1 - gx0), z = (L.rnd() < 0.5 ? -1 : 1) * (5 + L.rnd() * 14); L.sphere(0.15 + L.rnd() * 0.5, M.rough('#6b4a33'), x, -0.35, z); }
  box(gx1 - gx0, 0.3, 0.6, M.concrete, (gx0 + gx1) / 2, -0.32, -4.6, { dirt: 0 });
  L.getScene().traverse(o => { if (o.isDirectionalLight && o.castShadow) { const c = o.shadow.camera; c.left = -26; c.right = 26; c.top = 26; c.bottom = -26; c.far = 120; o.position.multiplyScalar(2.2); c.updateProjectionMatrix(); o.target.position.set(-6, 0, 0); } });
  if (TOD !== 'day') {
    for (const s of [-1, 1]) {
      const sp = new THREE.SpotLight(0xfff1d0, TOD === 'night' ? 90 : 45, 40, 0.42, 0.6, 1.6);
      sp.position.set(TIP - 0.4, SKY + 0.45, s * 0.5); sp.target.position.set(TIP + 18, -0.3, s * 1.2); L.getScene().add(sp, sp.target);
    }
  }
  const asp = 2400 / 1260, cam = new THREE.PerspectiveCamera(22, asp, 0.5, 300);
  const az = 0.55, el = 0.36, dist = 33;
  cam.position.set(-2 + Math.sin(az) * Math.cos(el) * dist, Math.sin(el) * dist, Math.cos(az) * Math.cos(el) * dist);
  cam.lookAt(-6.0, 1.0, 0.6); cam.updateProjectionMatrix(); L.useCamera(cam);
  finishMats();
}
