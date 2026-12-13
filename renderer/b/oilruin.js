// Burning-oil ruins: what an Oil Pump, a Refinery or a Fuel Tank destroyed by force leaves standing while its fire burns
// and smoulders (js/warfx.js wfxOil, drawn by drawWfxOilGround). `c=` picks the building:
//   pump      the Oil Pump (b/oilpump.js): the walking beam and its horse head have come off the samson post and lie on
//             their side in front of it, the post's legs have snapped halfway up; the bridle and the polished rod
//             are gone, the wellhead stands alone, burnt black; the storage tank has burst, its roof gone and its shell
//             torn down to a ragged ring; the pump house roof has burned through; the floodlight pole is down.
//   refinery  the Refinery (b/refinery.js): the tall column has toppled forward across the pipe rack, which sags under
//             it; the short column's top has been blown off; the big sphere has burst, its bowl left on its legs; the
//             small sphere's legs gave on one side; a product tank has burst, the other lost its roof; the flare stack
//             has bent over; the heater's and the control room's roofs have burned through.
//   fueltank  the Fuel Tank (b/fueltank.js): the big tank burst open, its shell torn down to ragged shards; the second
//             lost its roof into itself and its top is torn; the third has buckled; the catwalk fell between them; the
//             pump house roof has burned through; the floodlight pole is down.
// Each is the building's own scene, built as usual (the same camera, scale and anchor as its art), then broken here, the
// way b/wreck.js breaks an aircraft: every mesh baked into world space and cut into small triangles, each given to a
// piece by where it lies; pieces burned away, toppled, sagged or crushed; the paint charred (soot over the hottest
// places, heat-browned metal round them), every light and glow dead. No pad: the pad went down with the building as it
// collapsed; a shadow catcher keeps the ruin's shadows on the ground, where the game's soot already lies.
// Team-neutral (render once). The embers, the soot on the ground and the fire's light stay drawn in code.
import { fbm, noise3, hash3, soup, subdivide } from './wreck.js';
import pumpScene from './oilpump.js';
import refineryScene from './refinery.js';
import tankScene from './fueltank.js';

const d2 = (x, z, cx, cz) => Math.hypot(x - cx, z - cz);
// the Oil Pump's walking beam: the line through the samson post's top, at the beam's angle (b/oilpump.js: phi -0.13)
const beamY = (x) => 4.55 - Math.tan(0.13) * (x - 0.3);
const RUINS = {
  pump: {
    scene: pumpScene, seed: 71,
    pieces: [
      { name: 'rod', test: (x, y, z) => Math.abs(x + 4.09) < 0.32 && Math.abs(z + 0.9) < 0.3 && y > 0.75 && y < beamY(x) - 1.25, drop: true },
      { name: 'beam', test: (x, y, z) => Math.abs(z + 0.9) < 0.5 && x < 2.9 && y > 3.1 && ((Math.abs(y - beamY(x)) < 0.52 && y > 4.25) || (x < -2.9 && y > beamY(x) - 1.35)),
        pivot: [-0.6, 4.4, -0.9], rx: 1.4, ry: 0.32, rz: 0.13, move: [0.3, 0, 2.2], dig: 0.08, crumple: 0.1 },
      { name: 'postTop', test: (x, y, z) => x > -0.9 && x < 1.5 && Math.abs(z + 0.9) < 1.0 && y > 2.2 + 0.5 * fbm(x * 3, 0, z * 3, 59), drop: true },
      { name: 'cwt', test: (x, y, z) => x > 2.0 && x < 3.4 && Math.abs(z + 0.9) > 0.45 && Math.abs(z + 0.9) < 0.8 && y > 0.6 && y < 2.4 && z > -0.9, pivot: [2.6, 1.45, -0.3], rx: 1.45, ry: -0.5, move: [0.3, 0, 0.9], dig: 0.05, crumple: 0.06 },
      { name: 'tankRoof', test: (x, y, z) => d2(x, z, 2.7, 2.6) < 1.2 && y > 2.2, drop: true },
      { name: 'tank', test: (x, y, z) => d2(x, z, 2.7, 2.6) < 1.25 && y > 0.55 + 1.15 * (0.5 + 0.5 * fbm(Math.atan2(z - 2.6, x - 2.7) * 2.2, 0, 0, 61)) + 0.5 * Math.max(0, noise3(Math.atan2(z - 2.6, x - 2.7) * 5, 1, 0, 67) - 0.55), drop: true },
      { name: 'pole', test: (x, y, z) => x > -3.75 && x < -2.95 && z > 3.45 && z < 4.3 && y > 0.45, pivot: [-3.35, 0.45, 3.85], rz: 1.38, ry: 0.4, move: [0.2, 0, 0], dig: 0.04, crumple: 0.04 },
      { name: 'cable', test: (x, y, z) => x > -0.6 && x < 3.4 && z > -3.9 && z < -2.4 && y > 1.2 && y < 2.2, drop: true },
      { name: 'body', crumple: 0.07 },
    ],
    tanks: [[2.7, 2.6, 1.05, 0.3]],
    holes: [[-2.0, -3.2, 0.95, 0.55, 1.35], [-2.6, -3.0, 0.4, 0.35, 0.9]],
    burn: [[-4.09, 0.6, -0.9, 2.2], [-3.6, 3.6, -0.9, 1.8], [-1.0, 4.4, -0.9, 2.0], [0.3, 3.2, -0.9, 1.8], [2.7, 1.4, 2.6, 1.7], [0.3, 1.2, -0.6, 2.6], [-0.4, 0.2, 1.6, 2.4]],
    debris: [[-1.2, 3.6, 0.6, 0.35], [1.0, 3.9, 0.45, 0.3], [-4.3, 1.9, 0.5, 0.35], [4.3, 0.9, 0.4, 0.3], [0.9, -3.6, 0.5, 0.3], [-3.6, -1.6, 0.4, 0.35]],
  },
  refinery: {
    scene: refineryScene, seed: 83,
    pieces: [
      { name: 'colLink', test: (x, y, z) => x > -2.6 && x < -0.85 && z > -3.05 && z < -2.25 && y > 5.7, drop: true },
      { name: 'flame', test: (x, y, z) => d2(x, z, 4.2, -4.1) < 0.5 && y > 5.15, drop: true },
      { name: 'col1', test: (x, y, z) => d2(x, z, -2.5, -2.4) < 1.2 && y > 0.45, pivot: [-2.5, 0.45, -2.4], rx: 1.08, ry: 0.22, stay: true, crumple: 0.08 },
      { name: 'col2top', test: (x, y, z) => d2(x, z, -1.0, -3.3) < 1.0 && y > 2.7 + 0.9 * (0.5 + 0.5 * fbm(Math.atan2(z + 3.3, x + 1.0) * 2, 0, 0, 71)), drop: true },
      { name: 'rack', test: (x, y, z) => z > -0.5 && z < 0.75 && y > 0.9 && x > -3.9 && x < 3.95, warp: (x, y, z) => [x, y - 1.05 * Math.exp(-(((x + 2.0) / 1.7) ** 2)) * Math.min(1, (y - 0.9) / 1.5), z], crumple: 0.08 },
      { name: 'sph1', test: (x, y, z) => d2(x, z, 1.9, -2.6) < 1.15 && y > 1.75 + 0.55 * fbm(Math.atan2(z + 2.6, x - 1.9) * 2.4, 0, 0, 73), drop: true },
      { name: 'sph2', test: (x, y, z) => d2(x, z, 3.75, -1.25) < 1.0 && y > 0.05, pivot: [3.75, 0, -1.25], rz: -0.42, rx: 0.15, move: [0.2, 0, 0], crumple: 0.12 },
      { name: 'ptankA', test: (x, y, z) => d2(x, z, 1.6, 2.6) < 0.95 && y > 0.5 + 0.75 * (0.5 + 0.5 * fbm(Math.atan2(z - 2.6, x - 1.6) * 2.6, 0, 0, 79)), drop: true },
      { name: 'ptankB', test: (x, y, z) => d2(x, z, 3.4, 2.6) < 0.95 && y > 1.45, drop: true },
      { name: 'chimney', test: (x, y, z) => d2(x, z, -2.7, 2.3) < 0.4 && y > 2.3, drop: true },
      { name: 'flare', test: (x, y, z) => d2(x, z, 4.2, -4.1) < 0.4 && y > 1.6, pivot: [4.2, 1.6, -4.1], rz: 1.25, ry: -0.5, stay: true, crumple: 0.05 },
      { name: 'stays', test: (x, y, z) => d2(x, z, 4.2, -4.1) < 1.0 && y > 2.2, drop: true },
      { name: 'cable', test: (x, y, z) => x > -4.2 && x < -3.3 && z > -3.7 && z < -0.4 && y > 1.2, drop: true },
      { name: 'body', crumple: 0.07 },
    ],
    tanks: [[1.6, 2.6, 0.82, 0.3], [1.9, -2.6, 1.05, 0.9]],
    holes: [[-2.7, 2.3, 0.85, 0.55, 1.7], [-0.35, 3.5, 0.7, 0.45, 1.1]],
    burn: [[0, 1.2, 0, 2.8], [-2.5, 2.0, -2.4, 2.4], [-2.5, 5.0, -2.4, 2.4], [4.2, 3.5, -4.1, 2.2], [1.9, 1.5, -2.6, 2.0], [-2.7, 1.5, 2.3, 1.8], [1.6, 0.8, 2.6, 1.4]],
    debris: [[0.4, 1.9, 0.6, 0.35], [-0.8, -1.3, 0.5, 0.35], [2.6, 0.9, 0.45, 0.3], [-4.0, 0.9, 0.5, 0.3], [4.2, 1.2, 0.4, 0.35], [0.3, -4.0, 0.45, 0.3]],
  },
  fueltank: {
    scene: tankScene, seed: 97,
    pieces: [
      { name: 'catwalk', test: (x, y, z) => x > -0.6 && x < 1.1 && z > -2.6 && z < -0.9 && y > 2.2, pivot: [0.25, 2.8, -1.7], rx: 0.2, ry: 0.5, rz: 0.15, move: [0, 0, 0.3], dig: 0.03, crumple: 0.08 },
      { name: 'roofA', test: (x, y, z) => d2(x, z, -1.75, -1.55) < 1.85 && y > 2.75, drop: true },
      { name: 'shellA', test: (x, y, z) => d2(x, z, -1.75, -1.55) < 1.9 && y > 0.5 + 1.6 * Math.max(0, 0.35 + fbm(Math.atan2(z + 1.55, x + 1.75) * 2.6, 0, 0, 83)), drop: true },
      { name: 'roofB', test: (x, y, z) => d2(x, z, 2.05, -1.85) < 1.55 && y > 2.45, pivot: [2.05, 2.5, -1.85], rx: 0.32, rz: -0.2, move: [0, -1.25, 0], stay: true, crumple: 0.12 },
      { name: 'shellB', test: (x, y, z) => d2(x, z, 2.05, -1.85) < 1.6 && y > 1.55 + 0.8 * (0.5 + 0.5 * fbm(Math.atan2(z + 1.85, x - 2.05) * 2.2, 0, 0, 89)), drop: true },
      { name: 'tankC', test: (x, y, z) => d2(x, z, 1.55, 2.1) < 1.35 && y > 0.2, crumple: 0.26 },
      { name: 'roofC', test: (x, y, z) => d2(x, z, 1.55, 2.1) < 1.3 && y > 2.0, drop: true },
      { name: 'pole', test: (x, y, z) => d2(x, z, -3.7, 3.7) < 0.55 && y > 0.5, pivot: [-3.7, 0.5, 3.7], rx: -1.35, ry: 0.7, move: [0.3, 0, 0], dig: 0.04, crumple: 0.04 },
      { name: 'body', crumple: 0.07 },
    ],
    // (roofC first: tankC's test would take it)
    order: ['catwalk', 'roofA', 'shellA', 'roofB', 'shellB', 'roofC', 'tankC', 'pole', 'body'],
    tanks: [[-1.75, -1.55, 1.75, 0.4], [2.05, -1.85, 1.45, 0.4], [1.55, 2.1, 1.2, 0.4]],
    holes: [[-2.6, 2.35, 0.75, 0.5, 1.0]],
    burn: [[-1.75, 1.2, -1.55, 2.6], [2.05, 1.6, -1.85, 2.0], [1.55, 1.0, 2.1, 1.5], [0, 0.2, 0.4, 3.2]],
    debris: [[-0.6, 1.0, 0.7, 0.4], [-3.4, -0.6, 0.6, 0.35], [0.2, -3.7, 0.5, 0.35], [3.7, 0.4, 0.45, 0.3], [-1.0, 3.0, 0.45, 0.3], [-3.6, -3.4, 0.5, 0.3]],
  },
};

export default function (L) {
  const { THREE, M } = L, p = new URLSearchParams(location.search), type = p.get('c') || 'pump', D = RUINS[type];
  if (!D) throw new Error('unknown ruin ' + type);
  D.scene(L);
  const root = L.getRoot(), scene = L.getScene();
  // its lamps and floodlights are dead: only the sun, the sky and the fill light it now
  for (const o of [...scene.children]) if (o.isPointLight || o.isSpotLight) scene.remove(o);
  L.seed(D.seed);

  // ---- materials, charred (as b/wreck.js): paint darkened and dulled, every glowing part and every window black
  const soot = new THREE.MeshStandardMaterial({ color: '#211d1a', roughness: 0.95, metalness: 0.2, vertexColors: true, side: THREE.DoubleSide }); soot.envMapIntensity = 0.1;
  const charred = new Map();
  function charMat(m) {
    if (charred.has(m)) return charred.get(m);
    let c;
    if ((m.userData && m.userData.glow) || (m.emissive && m.emissive.getHex() && m.emissiveIntensity > 0) || m.isMeshPhysicalMaterial) c = soot;
    else {
      c = m.clone();
      if (c.color) c.color.multiplyScalar(m.transparent ? 0.6 : 0.9);
      c.roughness = Math.min(1, (m.roughness ?? 0.7) + 0.2); c.metalness = (m.metalness ?? 0.2) * 0.5;
      c.envMapIntensity = (m.envMapIntensity ?? 0.5) * 0.4; c.vertexColors = true; c.side = THREE.DoubleSide;
      if (c.emissive) c.emissive.setRGB(0, 0, 0);
    }
    if (c !== soot && !c.transparent) {
      c.onBeforeCompile = (sh) => { sh.fragmentShader = sh.fragmentShader.replace('#include <color_fragment>', '#include <color_fragment>\n  if (!gl_FrontFacing) diffuseColor.rgb *= 0.15;'); };
      c.customProgramCacheKey = () => 'ruin-inside';
    }
    charred.set(m, c);
    return c;
  }

  // ---- every mesh but the pad's into world space, cut small; each triangle to its piece
  root.updateMatrixWorld(true);
  const pieces = D.pieces.map((q) => ({ ...q, tris: new Map() })), byName = Object.fromEntries(pieces.map((q) => [q.name, q]));
  const order = (D.order || D.pieces.map((q) => q.name)).map((n) => byName[n]);
  const onPad = (o) => { for (let a = o; a; a = a.parent) if (a.userData && a.userData.pad) return true; return false; };
  const meshes = []; root.traverse((o) => { if (o.isMesh && !onPad(o)) { let vis = true; for (let a = o; a; a = a.parent) if (a.visible === false) vis = false; if (vis) meshes.push(o); } });
  for (const o of meshes) {
    const g = o.geometry.clone(); g.applyMatrix4(o.matrixWorld);
    const S = soup(g), mats = [].concat(o.material);
    for (const gr of S.groups) {
      const mat = mats[gr.materialIndex ?? 0] || mats[0];
      if (!mat || mat.visible === false) continue;
      const tris = [];
      for (let i = gr.start; i < Math.min(S.count, gr.start + gr.count); i += 3) {
        tris.push([0, 1, 2].map((k) => { const v = i + k; return { p: [S.p[v * 3], S.p[v * 3 + 1], S.p[v * 3 + 2]], n: [S.n[v * 3], S.n[v * 3 + 1], S.n[v * 3 + 2]], uv: [S.uv[v * 2], S.uv[v * 2 + 1]], c: [S.c[v * 3], S.c[v * 3 + 1], S.c[v * 3 + 2]] }; }));
      }
      const key = { mat: charMat(mat), decal: !!o.userData.decal || mat.transparent, cast: o.castShadow };
      for (const t of subdivide(tris, key.decal ? 1.2 : 0.3)) {
        const cx = (t[0].p[0] + t[1].p[0] + t[2].p[0]) / 3, cy = (t[0].p[1] + t[1].p[1] + t[2].p[1]) / 3, cz = (t[0].p[2] + t[1].p[2] + t[2].p[2]) / 3;
        const pc = key.decal ? byName.body : order.find((q) => !q.test || q.test(cx, cy, cz));
        if (pc.drop) continue;
        if (!key.decal && D.tanks && D.tanks.some(([tx, tz, tr, ty]) => cy > ty && d2(cx, cz, tx, tz) < tr * 0.97 && Math.abs(t[0].n[1] + t[1].n[1] + t[2].n[1]) > 2.6)) continue; // (a burst tank's inner caps: gone with its roof)
        if (!key.decal && D.holes.some(([hx, hz, rx, rz, hy]) => cy > hy && ((cx - hx) / rx) ** 2 + ((cz - hz) / rz) ** 2 + 0.3 * fbm(cx * 1.8, 0, cz * 1.8, 5) < 1)) continue;
        if (!pc.tris.has(key.mat)) pc.tris.set(key.mat, { key, list: [] });
        pc.tris.get(key.mat).list.push(t);
      }
    }
  }
  for (const o of [...root.children]) if (!o.isLight) root.remove(o);

  // ---- dents everywhere (two scales), more where a piece is crushed; a piece's own warp (a sagging rack)
  const moved = new Map();
  function bend(v, q) {
    const key = q.name + v.p.map((a) => Math.round(a * 2000)).join(',');
    let r = moved.get(key);
    if (!r) {
      let [x, y, z] = q.warp ? q.warp(...v.p) : v.p;
      const amp = (q.crumple || 0.05) * 1.5, s = 1.4, S2 = 0.5, up = Math.min(1, Math.max(0, v.p[1] / 0.6)); // (the feet stay put)
      x += up * amp * 0.9 * fbm(v.p[0] * s, v.p[1] * s, v.p[2] * s, 11);
      y += up * (amp * (fbm(v.p[0] * s, v.p[1] * s, v.p[2] * s, 17) - 0.4) + (q.crumple || 0.05) * 1.2 * (fbm(v.p[0] * S2, 0, v.p[2] * S2, 19) - 0.3));
      z += up * amp * 0.9 * fbm(v.p[0] * s, v.p[1] * s, v.p[2] * s, 23);
      r = [x, y, z];
      moved.set(key, r);
    }
    return r;
  }
  // ---- the char: soot over the hottest places, heat-browned metal round them, a little scorched paint showing
  function charOf(x, y, z) {
    let heat = 0;
    for (const [bx, by, bz, br] of D.burn) heat += Math.exp(-((x - bx) ** 2 + (y - by) ** 2 * 0.5 + (z - bz) ** 2) / (br * br));
    heat = heat * 0.8 + 0.45 * fbm(x * 0.7, y * 0.7, z * 0.7, 29) + (D.heat || 0.1);
    const spot = fbm(x * 2.3, y * 2.3, z * 2.3, 31), fleck = fbm(x * 6, y * 6, z * 6, 37);
    const k = Math.max(0, Math.min(1, heat + 0.25 * spot));
    const paint = [0.92, 0.88, 0.84], scorch = [0.76, 0.6, 0.47], brown = [0.66, 0.4, 0.23], black = [0.2, 0.18, 0.17], ash = [1.1, 1.06, 1.0];
    const mix = (a, b, t) => a.map((v, i) => v + (b[i] - v) * Math.max(0, Math.min(1, t)));
    let c = k < 0.22 ? mix(paint, scorch, k / 0.22) : k < 0.45 ? mix(scorch, brown, (k - 0.22) / 0.23) : mix(brown, black, (k - 0.45) / 0.3);
    // (burnt hottest, the steel has gone to a grey-white scale of ash, so the black ruin still reads on the soot under it)
    if (k > 0.6) c = mix(c, ash, (spot + 0.4 * fleck - 0.05) * 1.8 * Math.min(1, (k - 0.6) / 0.2));
    return c;
  }

  // ---- the pieces: built, moved into place; one that fell rests on the ground
  function matrixOf(q) {
    const P = q.pivot || [0, 0, 0], mv = q.move || [0, 0, 0];
    const R = new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler(q.rx || 0, q.ry || 0, q.rz || 0, 'ZYX'));
    return new THREE.Matrix4().makeTranslation(P[0] + mv[0], P[1] + mv[1], P[2] + mv[2]).multiply(R).multiply(new THREE.Matrix4().makeTranslation(-P[0], -P[1], -P[2]));
  }
  for (const q of pieces) {
    if (q.drop || !q.tris.size) continue;
    const Mx = matrixOf(q), geos = [];
    for (const { key, list } of q.tris.values()) {
      const n = list.length * 3, pos = new Float32Array(n * 3), uv = new Float32Array(n * 2), col = new Float32Array(n * 3);
      let i = 0;
      for (const t of list) for (const v of t) {
        const b = key.decal ? v.p : bend(v, q), c = key.decal ? [0.55, 0.5, 0.48] : charOf(v.p[0], v.p[1], v.p[2]);
        pos.set(b, i * 3); uv.set(v.uv, i * 2); col.set([v.c[0] * c[0], v.c[1] * c[1], v.c[2] * c[2]], i * 3); i++;
      }
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.BufferAttribute(uv, 2)); g.setAttribute('color', new THREE.BufferAttribute(col, 3));
      g.applyMatrix4(Mx); g.computeVertexNormals();
      geos.push([g, key]);
    }
    if ((q.rx || q.ry || q.rz || q.move) && !q.stay) {
      let lo = Infinity;
      for (const [g, key] of geos) if (!key.decal) { g.computeBoundingBox(); lo = Math.min(lo, g.boundingBox.min.y); }
      if (lo < Infinity) for (const [g] of geos) g.translate(0, -(q.dig || 0.06) - lo, 0);
    }
    for (const [g, key] of geos) {
      const m = new THREE.Mesh(g, key.mat); m.castShadow = key.cast && !key.decal; m.receiveShadow = true;
      if (key.decal) { m.userData.decal = true; m.renderOrder = 2; }
      root.add(m);
    }
  }

  // ---- torn sheet and broken concrete lying round it
  const panel = M.paint('#3a4046'), conc = M.concrete;
  D.debris.forEach(([x, z, a, b], k) => {
    const g = new THREE.BoxGeometry(a, k % 2 ? 0.12 : 0.05, b, 3, 1, 3), pa = g.attributes.position;
    for (let i = 0; i < pa.count; i++) pa.setY(i, pa.getY(i) + 0.05 * noise3(pa.getX(i) * 4, k, pa.getZ(i) * 4, 41));
    g.computeVertexNormals();
    const cc = new Float32Array(pa.count * 3); for (let i = 0; i < pa.count; i++) cc.set(charOf(x + pa.getX(i), 1.2, z + pa.getZ(i)), i * 3);
    g.setAttribute('color', new THREE.BufferAttribute(cc, 3));
    const m = new THREE.Mesh(g, charMat(k % 2 ? conc : panel)); m.position.set(x, 0.04, z); m.rotation.set(0.14 * noise3(k, 1, 2, 43), 6.28 * hash3(k, 3, 5, 47), 0.16 * noise3(k, 4, 1, 53));
    m.castShadow = true; m.receiveShadow = true; root.add(m);
  });

  // ---- the ground keeps only the shadows on it
  // (fading out past the pad's edge, so a low sun's long shadows don't run off the frame and end in a hard line)
  const shadowMat = new THREE.ShadowMaterial({ opacity: 0.45 });
  shadowMat.onBeforeCompile = (sh) => {
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec2 vGround;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvGround = (modelMatrix * vec4(position, 1.0)).xz;');
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec2 vGround;').replace('#include <fog_fragment>', '#include <fog_fragment>\ngl_FragColor.a *= 1.0 - smoothstep(4.6, 6.1, length(vGround * vec2(1.0, 1.15)));');
  };
  const catcher = new THREE.Mesh(new THREE.PlaneGeometry(40, 40), shadowMat);
  catcher.rotation.x = -Math.PI / 2; catcher.position.y = 0.002; catcher.receiveShadow = true; catcher.userData.decal = true; root.add(catcher);
  // the well's mouth, where the game's flame rises from (the wellhead; a tank's or the plant's middle)
  const at = { pump: [-4.09, 0.5, -0.9], refinery: [-0.5, 0.6, 0.4], fueltank: [-1.75, 0.6, -1.55] }[type];
  L.mark('fire', ...at);
}
