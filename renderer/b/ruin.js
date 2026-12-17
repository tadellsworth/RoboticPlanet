// Building ruins: what any building destroyed by force leaves where it stood (js/ruins.js draws them; README "War
// scars", "Ruins"). `s=` names the building's own scene (b/<s>.js), built as usual (its camera, scale and anchor are
// the building's), then broken the way b/oilruin.js breaks the oil buildings, but by one generic rule instead of a
// hand-placed list, so any scene can be ruined:
//   - every mesh baked into world space and cut into small triangles;
//   - the walls and frames burned and blasted down to a ragged line (`keep`: how much of its height is left, varied
//     over the plan by noise, with one or two corners left standing tall and a blast hole or two down to the floor);
//   - `topple` slabs of what stood above that line toppled outward about their foot and laid on the ground;
//   - everything crumpled (dented at two scales), the paint charred (soot over the hottest places and along every
//     broken edge, heat-browned and rusted metal round them, grey-white scale where it burned hottest), every glow,
//     lamp and window dead, the inside of every broken shell black;
//   - the pad kept, charred black in the middle (the scorched footprint), with rubble heaped round the walls' feet,
//     concrete chunks and torn sheet thrown out round it and twisted girders standing out of the heaps.
// `s=mega` builds a generic megastructure first (a 3 x 3 platform, its great core, buttresses, a lattice mast, a dome
// shell and pylons) and breaks that, framed for a 3 x 3 footprint. Team-neutral: render with a grey team colour.
// Parameters: s (scene), seed, keep (0..1, default 0.46), topple (slabs, default 2), girders, chunks (debris counts).
import { fbm, noise3, hash3, soup, subdivide } from './wreck.js';

const P = new URLSearchParams(location.search), SRC = P.get('s') || 'smelter', MEGA = SRC === 'mega';
const mod = MEGA ? null : await import('./' + SRC + '.js');
export const config = MEGA ? { pad: false } : { ...(mod.config || {}) };

const d2 = (x, z, cx, cz) => Math.hypot(x - cx, z - cz);
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));

/** A generic megastructure on a 30 x 30 platform, for s=mega (broken like any other). */
function megaScene(L) {
  const { box, cyl, hoop, beam, M } = L;
  L.frameCompoundOpts({ half: 15, width: 0.75, cy: 0.6 });
  const conc = M.rough('#8f887c'), steel = M.paint('#5a6066'), off = M.paint('#b9b4a8'), rib = M.ribbed('#9c978c'), dark = M.paint('#3f4449');
  box(30, 0.6, 30, conc, 0, -0.6, 0, { dirt: 0.5, dirtH: 0.6 });
  box(26, 0.5, 26, M.rough('#9a9285'), 0, 0, 0, { dirt: 0.4, dirtH: 0.5 });
  // the core: a great ribbed drum on a stepped plinth, a crown and a mast on it
  cyl(7.2, 1.4, conc, 0, 0.5, -1, { seg: 40 });
  cyl(5.6, 9.5, rib, 0, 1.9, -1, { seg: 40, dirtH: 3 });
  for (const y of [3.5, 6, 8.5, 11]) hoop(5.65, 0.16, steel, 0, y, -1);
  cyl(5.6, 1.6, off, 0, 11.4, -1, { rTop: 4.2, seg: 40 });
  cyl(3.2, 2.2, steel, 0, 13, -1, { seg: 32 });
  for (let k = 0; k < 8; k++) { const a = (k / 8) * Math.PI * 2; box(1.1, 7.5, 2.6, conc, Math.cos(a) * 6.4, 0.5, -1 + Math.sin(a) * 6.4, {}).rotation.y = -a; }
  // a lattice mast on the core
  for (const [x, z] of [[-0.8, -1.8], [0.8, -1.8], [0.8, -0.2], [-0.8, -0.2]]) box(0.18, 9, 0.18, steel, x, 15.2, z);
  for (let y = 15.6; y < 24; y += 1.4) { beam([-0.8, y, -1.8], [0.8, y + 0.7, -0.2], 0.08, 0.08, steel); beam([0.8, y, -1.8], [-0.8, y + 0.7, -0.2], 0.08, 0.08, steel); }
  // a dome shell on one side, a long hall on the other, pylons at the corners, tanks at the back
  const dome = new L.THREE.SphereGeometry(4.2, 36, 18, 0, Math.PI * 2, 0, Math.PI / 2);
  L.mesh(dome, off, 8.5, 0.5, 7.5);
  cyl(4.3, 0.6, conc, 8.5, 0.5, 7.5, { seg: 36 });
  box(10, 4.2, 5.5, M.ribbed('#7d8a8f'), -7.5, 0.5, 8.5); box(10.4, 0.4, 5.9, dark, -7.5, 4.7, 8.5);
  for (const [x, z] of [[-11.5, -11.5], [11.5, -11.5], [-11.5, 11.5], [11.5, 11.5]]) { box(1.8, 9, 1.8, conc, x, 0.5, z); box(2.2, 0.6, 2.2, steel, x, 9.5, z); }
  for (const x of [-9, -4.5, 4.5, 9]) { cyl(1.7, 4.5, off, x, 0.5, -11, { seg: 28 }); hoop(1.72, 0.1, steel, x, 3.2, -11); }
  for (const z of [-6, 0, 6]) box(2.4, 3, 2.4, steel, 11.2, 0.5, z);
}

export default async function (L) {
  const { THREE, M } = L;
  const seed = +(P.get('seed') || 7), keep = +(P.get('keep') || 0.46), nTop = +(P.get('topple') ?? 2);
  if (MEGA) megaScene(L); else await mod.default(L);
  const root = L.getRoot(), scene = L.getScene();
  // its lamps and floodlights are dead: only the sun, the sky and the fill light it now
  for (const o of [...scene.children]) if (o.isPointLight || o.isSpotLight) scene.remove(o);
  if (MEGA) for (const o of scene.children) if (o.isDirectionalLight && o.castShadow) { const c = o.shadow.camera; c.left = c.bottom = -24; c.right = c.top = 24; c.far = 120; c.updateProjectionMatrix(); }
  L.seed(seed);
  const rnd = L.rnd;

  // ---- materials, charred (as b/oilruin.js)
  const soot = new THREE.MeshStandardMaterial({ color: '#211d1a', roughness: 0.95, metalness: 0.2, vertexColors: true, side: THREE.DoubleSide }); soot.envMapIntensity = 0.1;
  const charred = new Map();
  function charMat(m) {
    if (charred.has(m)) return charred.get(m);
    let c;
    if ((m.userData && m.userData.glow) || (m.emissive && m.emissive.getHex() && m.emissiveIntensity > 0) || m.isMeshPhysicalMaterial || m.transparent) c = soot;
    else {
      c = m.clone();
      if (c.color) c.color.multiplyScalar(0.88);
      c.roughness = Math.min(1, (m.roughness ?? 0.7) + 0.2); c.metalness = (m.metalness ?? 0.2) * 0.5;
      c.envMapIntensity = (m.envMapIntensity ?? 0.5) * 0.4; c.vertexColors = true; c.side = THREE.DoubleSide;
      if (c.emissive) c.emissive.setRGB(0, 0, 0);
      c.onBeforeCompile = (sh) => { sh.fragmentShader = sh.fragmentShader.replace('#include <color_fragment>', '#include <color_fragment>\n  if (!gl_FrontFacing) diffuseColor.rgb *= 0.15;'); };
      c.customProgramCacheKey = () => 'ruin-inside';
    }
    charred.set(m, c);
    return c;
  }

  // ---- every visible mesh into world space, cut small
  root.updateMatrixWorld(true);
  const onPad = (o) => { for (let a = o; a; a = a.parent) if (a.userData && a.userData.pad) return true; return false; };
  // (the soft contact shadows, ao() decals, are left out: the game lays its own soot under a ruin)
  const meshes = []; root.traverse((o) => { if (o.isMesh && !o.userData.decal) { let vis = true; for (let a = o; a; a = a.parent) if (a.visible === false) vis = false; if (vis) meshes.push(o); } });
  const tris = []; // { t, key, pad }
  const fine = MEGA ? 0.55 : 0.3;
  for (const o of meshes) {
    const g = o.geometry.clone(); g.applyMatrix4(o.matrixWorld);
    const S = soup(g), mats = [].concat(o.material), pad = onPad(o);
    for (const gr of S.groups) {
      const mat = mats[gr.materialIndex ?? 0] || mats[0];
      if (!mat || mat.visible === false) continue;
      const list = [];
      for (let i = gr.start; i < Math.min(S.count, gr.start + gr.count); i += 3) {
        list.push([0, 1, 2].map((k) => { const v = i + k; return { p: [S.p[v * 3], S.p[v * 3 + 1], S.p[v * 3 + 2]], n: [S.n[v * 3], S.n[v * 3 + 1], S.n[v * 3 + 2]], uv: [S.uv[v * 2], S.uv[v * 2 + 1]], c: [S.c[v * 3], S.c[v * 3 + 1], S.c[v * 3 + 2]] }; }));
      }
      const decal = !!o.userData.decal || (mat.transparent && !mat.isMeshPhysicalMaterial);
      const key = { mat: charMat(mat), decal, cast: o.castShadow };
      for (const t of subdivide(list, pad || decal ? 1.2 : fine)) {
        // (faces turned to the ground go: once a building is broken open they only fight the floors they sit on)
        if (!pad && t[0].n[1] + t[1].n[1] + t[2].n[1] < -2.7) continue;
        tris.push({ t, key, pad: pad || decal });
      }
    }
  }
  for (const o of [...root.children]) if (!o.isLight) root.remove(o);

  // ---- the building's extent (not its pad), and where the ruin's line runs
  let x0 = Infinity, x1 = -Infinity, z0 = Infinity, z1 = -Infinity, H = 0;
  for (const q of tris) if (!q.pad) for (const v of q.t) { if (v.p[1] < 0.05) continue; x0 = Math.min(x0, v.p[0]); x1 = Math.max(x1, v.p[0]); z0 = Math.min(z0, v.p[2]); z1 = Math.max(z1, v.p[2]); H = Math.max(H, v.p[1]); }
  if (!isFinite(x0)) { x0 = z0 = -3; x1 = z1 = 3; H = 2; }
  const cx = (x0 + x1) / 2, cz = (z0 + z1) / 2, rx = (x1 - x0) / 2, rz = (z1 - z0) / 2, span = Math.max(rx, rz);
  const tall = H > 2.2 * span; // (a tower or mast: it falls whole)
  // standing corners (the cut lifted round them) and blast holes (dropped to the floor)
  const stands = [], holes = [];
  for (let k = 0; k < (MEGA ? 3 : 2); k++) stands.push([cx + (rnd() * 2 - 1) * rx * 0.9, cz + (rnd() * 2 - 1) * rz * 0.9, span * (0.22 + 0.15 * rnd())]);
  for (let k = 0; k < (MEGA ? 3 : 1 + (rnd() < 0.5 ? 1 : 0)); k++) holes.push([cx + (rnd() * 2 - 1) * rx * 0.7, cz + (rnd() * 2 - 1) * rz * 0.7, span * (0.2 + 0.18 * rnd())]);
  const lo = MEGA ? 1.2 : 0.45; // (never lower than the plinth: a floor and wall stumps stay)
  function cutAt(x, z) {
    let k = keep + 0.32 * fbm(x * (MEGA ? 0.12 : 0.32), 0, z * (MEGA ? 0.12 : 0.32), seed) - 0.12;
    for (const [sx, sz, sr] of stands) k += 0.5 * Math.exp(-(d2(x, z, sx, sz) ** 2) / (sr * sr));
    for (const [hx, hz, hr] of holes) k -= 0.55 * Math.exp(-(d2(x, z, hx, hz) ** 2) / (hr * hr));
    if (tall) k = Math.min(k, 0.22);
    return Math.max(lo, clamp(k, 0.05, 0.92) * H);
  }
  const ragged = (x, y, z) => (MEGA ? 0.9 : 0.35) * fbm(x * (MEGA ? 0.5 : 1.1), y * (MEGA ? 0.5 : 1.1), z * (MEGA ? 0.5 : 1.1), seed + 3);

  // ---- slabs toppled outward: each is what stood over the line in a sector, falling away from the middle
  const slabs = [];
  const nT = tall ? 1 : nTop;
  for (let k = 0; k < nT; k++) {
    // a tower falls whole, sideways across its own pad (kept in the frame); a hall's roof and the walls over the
    // line fall in on themselves, tilted and crushed down onto the rubble
    const a = tall ? (rnd() < 0.5 ? 0 : Math.PI) + (rnd() - 0.5) * 0.5 : ((k + rnd() * 0.6) / Math.max(1, nT)) * Math.PI * 2;
    const dx = Math.cos(a), dz = Math.sin(a);
    const band = tall ? Math.min(H, (MEGA ? 18 : 6.2)) : Math.min(H * 0.45, MEGA ? 9 : 2.6);
    const ang = tall ? 1.45 : 0.22 + 0.3 * rnd();
    const axis = new THREE.Vector3(dz, 0, -dx).normalize();
    slabs.push({ a, dx, dz, band, ang, axis, half: tall ? Math.PI : (Math.PI / Math.max(2, nT)) * 0.7, yaw: (rnd() - 0.5) * 0.5, crumple: 0.1, squash: tall ? 1 : 0.6, tris: new Map() });
  }
  const angOf = (x, z) => Math.atan2(z - cz, x - cx);
  const angDiff = (a, b) => { let d = a - b; while (d > Math.PI) d -= 2 * Math.PI; while (d < -Math.PI) d += 2 * Math.PI; return Math.abs(d); };

  // ---- each triangle to the body, a slab, or gone
  const body = new Map(), padP = new Map();
  const put = (m, q) => { if (!m.has(q.key.mat)) m.set(q.key.mat, { key: q.key, list: [] }); m.get(q.key.mat).list.push(q.t); };
  for (const q of tris) {
    const t = q.t, x = (t[0].p[0] + t[1].p[0] + t[2].p[0]) / 3, y = (t[0].p[1] + t[1].p[1] + t[2].p[1]) / 3, z = (t[0].p[2] + t[1].p[2] + t[2].p[2]) / 3;
    if (q.pad || y < 0.02) { put(padP, q); continue; }
    const cut = cutAt(x, z) + ragged(x, y, z);
    if (y < cut) { put(body, q); continue; }
    const r = d2(x, z, cx, cz), ao = angOf(x, z);
    const s = slabs.find((sl) => (tall || r > span * 0.15) && angDiff(ao, sl.a) < sl.half && y < cut + sl.band);
    if (s) { if (!s.tris.has(q.key.mat)) s.tris.set(q.key.mat, { key: q.key, list: [] }); s.tris.get(q.key.mat).list.push(t); }
    // (the rest burned away, or fell into the rubble)
  }

  // ---- dents, and the char
  const moved = new Map();
  function bend(v, amp0, tag) {
    const key = tag + v.p.map((a) => Math.round(a * 2000)).join(',');
    let r = moved.get(key);
    if (!r) {
      let [x, y, z] = v.p;
      const amp = amp0 * 1.5, s = MEGA ? 0.6 : 1.4, S2 = MEGA ? 0.2 : 0.5, up = clamp(v.p[1] / 0.6, 0, 1);
      x += up * amp * 0.9 * fbm(v.p[0] * s, v.p[1] * s, v.p[2] * s, 11);
      y += up * (amp * (fbm(v.p[0] * s, v.p[1] * s, v.p[2] * s, 17) - 0.4) + amp0 * 1.2 * (fbm(v.p[0] * S2, 0, v.p[2] * S2, 19) - 0.3));
      z += up * amp * 0.9 * fbm(v.p[0] * s, v.p[1] * s, v.p[2] * s, 23);
      r = [x, y, z];
      moved.set(key, r);
    }
    return r;
  }
  const burns = [];
  for (let k = 0; k < (MEGA ? 9 : 5); k++) burns.push([cx + (rnd() * 2 - 1) * rx, H * (0.1 + 0.5 * rnd()), cz + (rnd() * 2 - 1) * rz, span * (0.35 + 0.4 * rnd())]);
  const sc = MEGA ? 0.3 : 0.7;
  function charOf(x, y, z, edge) {
    let heat = 0;
    for (const [bx, by, bz, br] of burns) heat += Math.exp(-((x - bx) ** 2 + (y - by) ** 2 * 0.5 + (z - bz) ** 2) / (br * br));
    heat = heat * 0.55 + 0.38 * fbm(x * sc, y * sc, z * sc, 29) + (edge || 0);
    const spot = fbm(x * sc * 3.3, y * sc * 3.3, z * sc * 3.3, 31), fleck = fbm(x * sc * 8.6, y * sc * 8.6, z * sc * 8.6, 37);
    const k = clamp(heat + 0.25 * spot, 0, 1);
    const paint = [0.92, 0.88, 0.84], scorch = [0.76, 0.6, 0.47], brown = [0.66, 0.4, 0.23], black = [0.2, 0.18, 0.17], ash = [1.1, 1.06, 1.0];
    const mix = (a, b, u) => a.map((v, i) => v + (b[i] - v) * clamp(u, 0, 1));
    let c = k < 0.22 ? mix(paint, scorch, k / 0.22) : k < 0.45 ? mix(scorch, brown, (k - 0.22) / 0.23) : mix(brown, black, (k - 0.45) / 0.3);
    if (k > 0.6) c = mix(c, ash, (spot + 0.4 * fleck - 0.05) * 1.8 * Math.min(1, (k - 0.6) / 0.2));
    return c;
  }
  // the pad: soot spread from the middle out, darkest under where the building stood (the scorched footprint)
  function padChar(x, z) {
    const rr = ((x - cx) / (rx + 1.2)) ** 2 + ((z - cz) / (rz + 1.2)) ** 2, n = fbm(x * sc * 0.8, 0, z * sc * 0.8, 43);
    const k = clamp(0.95 - rr * 1.0 + 0.5 * n, 0, 1);
    const base = [0.9, 0.86, 0.8], black = [0.17, 0.15, 0.14];
    return base.map((v, i) => v + (black[i] - v) * k * 0.78);
  }

  function build(map, how) {
    const geos = [];
    for (const { key, list } of map.values()) {
      const n = list.length * 3, pos = new Float32Array(n * 3), uv = new Float32Array(n * 2), col = new Float32Array(n * 3);
      let i = 0;
      for (const t of list) for (const v of t) {
        const b = how.flat ? v.p : bend(v, how.crumple, how.tag);
        const edge = how.edge ? clamp(1 - (cutAt(v.p[0], v.p[2]) - v.p[1]) / (MEGA ? 2.2 : 0.8), 0, 1) * 0.6 : how.slab ? 0.45 : 0;
        const c = how.flat ? padChar(v.p[0], v.p[2]) : key.decal ? [0.4, 0.37, 0.35] : charOf(v.p[0], v.p[1], v.p[2], edge);
        pos.set(b, i * 3); uv.set(v.uv, i * 2); col.set([v.c[0] * c[0], v.c[1] * c[1], v.c[2] * c[2]], i * 3); i++;
      }
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.BufferAttribute(uv, 2)); g.setAttribute('color', new THREE.BufferAttribute(col, 3));
      g.computeVertexNormals();
      geos.push([g, key]);
    }
    return geos;
  }
  const addGeos = (geos, cast) => { for (const [g, key] of geos) { const m = new THREE.Mesh(g, key.mat); m.castShadow = cast && key.cast !== false && !key.decal; m.receiveShadow = true; root.add(m); } };
  addGeos(build(padP, { flat: true }), false);
  addGeos(build(body, { crumple: MEGA ? 0.22 : 0.08, tag: 'b', edge: true }), true);
  for (const s of slabs) {
    if (!s.tris.size) continue;
    const geos = build(s.tris, { crumple: MEGA ? 0.25 : s.crumple, tag: 's' + s.a, slab: true });
    // pivot: the slab's foot on its outer side
    let px = 0, pz = 0, py = Infinity, n = 0;
    for (const [g] of geos) { const p = g.attributes.position; for (let i = 0; i < p.count; i++) { px += p.getX(i); pz += p.getZ(i); py = Math.min(py, p.getY(i)); n++; } }
    if (!n) continue;
    px /= n; pz /= n;
    const Mx = new THREE.Matrix4().makeTranslation(px, py, pz)
      .multiply(new THREE.Matrix4().makeRotationY(s.yaw))
      .multiply(new THREE.Matrix4().makeRotationAxis(s.axis, s.ang))
      .multiply(new THREE.Matrix4().makeTranslation(-px, -py, -pz));
    let low = Infinity;
    for (const [g] of geos) { g.applyMatrix4(Mx); g.computeBoundingBox(); low = Math.min(low, g.boundingBox.min.y); }
    // (laid on the ground beyond the body, partly sunk in the rubble)
    // (a fallen tower slid back so it lies within the frame)
    let sx = 0;
    if (tall) { let a0 = Infinity, a1 = -Infinity; for (const [g] of geos) { a0 = Math.min(a0, g.boundingBox.min.x); a1 = Math.max(a1, g.boundingBox.max.x); } const L0 = MEGA ? 17 : 5.8; sx = a1 - a0 > 2 * L0 ? -(a0 + a1) / 2 : a0 < -L0 ? -L0 - a0 : a1 > L0 ? L0 - a1 : 0; }
    for (const [g] of geos) { g.translate(sx, -(MEGA ? 0.3 : 0.08) - low, 0); if (s.squash !== 1) g.scale(1, s.squash, 1); g.computeVertexNormals(); }
    addGeos(geos, true);
  }

  // ---- rubble: heaps at the walls' feet, chunks of concrete and torn sheet thrown out round it, girders twisted out of it
  const U = MEGA ? 2.6 : 1, lim = MEGA ? 16.5 : 6.1;
  const conc = charMat(M.concrete), sheet = charMat(M.paint('#4a5056')), rust = charMat(M.paint('#5a4a3c'));
  const chunkGeo = (a, h, b, k) => {
    const g = new THREE.BoxGeometry(a, h, b, 2, 1, 2), pa = g.attributes.position;
    for (let i = 0; i < pa.count; i++) { pa.setX(i, pa.getX(i) * (0.75 + 0.5 * hash3(i, k, 1, 61))); pa.setY(i, pa.getY(i) * (0.7 + 0.6 * hash3(i, k, 2, 61))); pa.setZ(i, pa.getZ(i) * (0.75 + 0.5 * hash3(i, k, 3, 61))); }
    g.computeVertexNormals();
    return g;
  };
  const colour = (g, x, z, kk) => { const pa = g.attributes.position, cc = new Float32Array(pa.count * 3); for (let i = 0; i < pa.count; i++) cc.set(charOf(x + pa.getX(i), 0.8, z + pa.getZ(i), kk), i * 3); g.setAttribute('color', new THREE.BufferAttribute(cc, 3)); };
  const drop = (g, mat, x, y, z, k) => { colour(g, x, z, 0.15); const m = new THREE.Mesh(g, mat); m.position.set(x, y, z); m.rotation.set(0.5 * noise3(k, 1, 2, 43), 6.28 * hash3(k, 3, 5, 47), 0.5 * noise3(k, 4, 1, 53)); m.castShadow = true; m.receiveShadow = true; root.add(m); };
  const nChunks = +(P.get('chunks') || (MEGA ? 260 : 90));
  for (let k = 0; k < nChunks; k++) {
    // most at the walls' feet (on the outline), the rest thrown out round it
    const a = rnd() * Math.PI * 2, out = rnd() < 0.6 ? 0.85 + 0.35 * rnd() : 0.3 + 1.2 * rnd();
    let x = cx + Math.cos(a) * rx * out + (rnd() - 0.5) * 0.6 * U, z = cz + Math.sin(a) * rz * out + (rnd() - 0.5) * 0.6 * U;
    x = clamp(x, -lim, lim); z = clamp(z, -lim, lim);
    const s = (0.12 + 0.42 * rnd() ** 1.6) * U, heap = Math.max(0, 1 - Math.abs(out - 1) * 2.5);
    const y = s * 0.2 + heap * rnd() * 0.35 * U;
    const kind = rnd();
    if (kind < 0.62) drop(chunkGeo(s * 1.6, s, s * 1.3, k), conc, x, y, z, k);
    else if (kind < 0.88) { const g = new THREE.BoxGeometry(s * 2.4, 0.04 * U, s * 1.6, 4, 1, 3), pa = g.attributes.position; for (let i = 0; i < pa.count; i++) pa.setY(i, pa.getY(i) + 0.12 * U * noise3(pa.getX(i) * 3 / U, k, pa.getZ(i) * 3 / U, 41)); g.computeVertexNormals(); drop(g, sheet, x, y + 0.05, z, k); }
    else drop(chunkGeo(s * 2.2, s * 0.5, s * 0.5, k), rust, x, y, z, k);
  }
  // girders: bent I-beams sticking up out of the heaps at a slant, a few lying flat
  const nGird = +(P.get('girders') || (MEGA ? 14 : 5));
  for (let k = 0; k < nGird; k++) {
    const len = (1.2 + 2.2 * rnd()) * U * (tall ? 1.3 : 1), w = 0.09 * U * (MEGA ? 1.2 : 1);
    const g = new THREE.BufferGeometry(), parts = [new THREE.BoxGeometry(w * 2.2, len, w * 0.5, 1, 12, 1), new THREE.BoxGeometry(w * 0.45, len, w * 2.2, 1, 12, 1)];
    const merged = [];
    for (const pg of parts) { pg.translate(0, len / 2, 0); const s2 = soup(pg); for (let i = 0; i < s2.count; i++) merged.push(s2.p[i * 3], s2.p[i * 3 + 1], s2.p[i * 3 + 2]); }
    const pos = new Float32Array(merged), bendK = (rnd() - 0.3) * 0.9, twist = (rnd() - 0.5) * 1.2;
    for (let i = 0; i < pos.length; i += 3) { const v = pos[i + 1] / len, ang = twist * v, xx = pos[i], zz = pos[i + 2]; pos[i] = xx * Math.cos(ang) - zz * Math.sin(ang) + bendK * v * v * len * 0.35; pos[i + 2] = xx * Math.sin(ang) + zz * Math.cos(ang); }
    g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.computeVertexNormals();
    const a = rnd() * Math.PI * 2, out = 0.4 + 0.7 * rnd();
    const x = clamp(cx + Math.cos(a) * rx * out, -lim, lim), z = clamp(cz + Math.sin(a) * rz * out, -lim, lim);
    colour(g, x, z, 0.3);
    const m = new THREE.Mesh(g, rust); m.position.set(x, -0.1 * U, z);
    const flat = rnd() < 0.3;
    m.rotation.set(flat ? 1.5 : 0.35 + 0.6 * rnd(), rnd() * 6.28, (rnd() - 0.5) * 0.6, 'YXZ');
    m.castShadow = true; m.receiveShadow = true; root.add(m);
  }

  // ---- the ground keeps only the shadows on it (fading out past the pad's edge)
  const R0 = MEGA ? 15 : 4.6, R1 = MEGA ? 19 : 6.1;
  const shadowMat = new THREE.ShadowMaterial({ opacity: 0.45 });
  shadowMat.onBeforeCompile = (sh) => {
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec2 vGround;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvGround = (modelMatrix * vec4(position, 1.0)).xz;');
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec2 vGround;').replace('#include <fog_fragment>', `#include <fog_fragment>\ngl_FragColor.a *= 1.0 - smoothstep(${R0.toFixed(1)}, ${R1.toFixed(1)}, length(vGround * vec2(1.0, 1.15)));`);
  };
  const catcher = new THREE.Mesh(new THREE.PlaneGeometry(80, 80), shadowMat);
  catcher.rotation.x = -Math.PI / 2; catcher.position.y = 0.002; catcher.receiveShadow = true; catcher.userData.decal = true; root.add(catcher);
  // where smoke and embers rise in the game: the broken tops of the standing corners, the heart of the ruin
  stands.forEach(([x, z], k) => L.mark('smoke' + k, x, cutAt(x, z), z));
  L.mark('heart', cx, Math.min(H, 0.6), cz);
}
