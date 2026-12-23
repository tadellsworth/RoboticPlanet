// The regular robots WATERPROOFED for the sea floor: three looks for the owner to choose from (concepts, not installed),
// each shown on the Warbot (after rob_warbot.js) and carried over to the Hauler (after rob_hauler.js).
//   ?v=a   "Hard Suit": a deep-diving hard suit for a machine. Cast pressure shells with bolted brass flanges, a helmet
//          for a turret, a great glass porthole for a nose, the gun in a sealed jacket, twin helmet lamps.
//   ?v=b   "Dry Suit": the plain robot dressed for it. Pleated rubber skirts, bellows round the turret ring and the gun,
//          orange sealing bands on every seam, strapped-on air bottles, clip-on lamps.
//   ?v=c   "Float Rig": a deep-sea work robot. Yellow foam float blocks, an open tube frame, ballast tanks down the
//          flanks, ducted thrusters and a bar of lamps.
//   ?r=warbot|hauler   ?f=0..3 driving frame   ?view=hero  a 3/4 shot on the sea floor (1280 x 1124 after compose)
// Top view: robkit's frame (10 units across, straight down, nose to +x, no ground, no shadow); render with tod=night
// (the deep sea is always dark): this scene adds its own cool key and rim lights so the shape stays readable.
// Marks: lamp0, lamp1 (the headlamps), seal0.. (where bubbles leave).
import { kit } from './robkit.js';
const Q = new URLSearchParams(location.search);
const HERO = Q.get('view') === 'hero', HS = +(Q.get('hs') || 1);
export const config = HERO ? { pad: false, w: Math.round(2560 * HS), h: Math.round(2248 * HS) } : { pad: false, size: 512 };

export default function (L) {
  const { M, THREE, TEAM } = L;
  const v = Q.get('v') || 'a', who = Q.get('r') || 'warbot';
  L.seed(4177);
  const R = kit(L, who === 'hauler' ? 0 : 16, 0), { rect, rr, poly, ext, disc, strip, hazard, track, tyre, grime, eye, G, O } = R, k = R.k;
  const V3 = (x, h, y) => new THREE.Vector3(x * k, h, y * k);
  const ENVK = { day: 1, morning: 0.85, evening: 0.55, night: 0.12 }[L.TOD] || 1;

  // ================================================================================================ materials
  // (e = how strongly it mirrors the water round it; the kit dims every reflection at night, so it is undone at the end)
  const mats = {};
  const E = (m, e) => { m.userData.e = e; return m; };
  function surf(key, o) {
    if (mats[key]) return mats[key];
    const map = L.canvasTex(512, (g, n) => {
      g.fillStyle = o.hex; g.fillRect(0, 0, n, n);
      L.blotches(g, n, 80, 14, 80, o.blot ?? 0.12); L.blotches(g, n, 40, 10, 50, (o.blot ?? 0.12) * 0.7, '255,255,255');
      for (const [c, num, a, r0, r1] of o.stains || []) L.blotches(g, n, num, r0 ?? 6, r1 ?? 34, a, c);
      for (let i = 0; i < (o.scr ?? 40); i++) { g.strokeStyle = `rgba(${L.rnd() < 0.55 ? '255,255,255' : '0,0,0'},${L.R(0.06, 0.24)})`; g.lineWidth = L.R(0.8, 1.8); const x = L.rnd() * n, y = L.rnd() * n; g.beginPath(); g.moveTo(x, y); g.lineTo(x + L.R(-40, 40), y + L.R(-14, 14)); g.stroke(); }
      for (let i = 0; i < (o.chips ?? 0); i++) { g.fillStyle = o.chip || '#8b9298'; const x = L.rnd() * n, y = L.rnd() * n; g.beginPath(); g.ellipse(x, y, L.R(1.5, 6), L.R(1, 4), L.R(0, 3), 0, 7); g.fill(); }
      L.speckle(g, n, 6000, o.speck ?? 0.14);
    });
    const bump = L.canvasTex(256, (g, n) => { g.fillStyle = '#808080'; g.fillRect(0, 0, n, n); L.blotches(g, n, 60, 6, 30, 0.25); L.blotches(g, n, 60, 6, 30, 0.2, '255,255,255'); for (let i = 0; i < 5000; i++) { const c = L.rnd() < 0.5 ? 0 : 255; g.fillStyle = `rgba(${c},${c},${c},${L.R(0.05, 0.3)})`; g.fillRect(L.rnd() * n, L.rnd() * n, L.R(1, 2.5), L.R(1, 2.5)); } }, false);
    const m = new THREE.MeshStandardMaterial({ map, bumpMap: bump, bumpScale: o.bump ?? 1.2, roughness: o.rough ?? 0.6, metalness: o.metal ?? 0.3, vertexColors: true, side: o.side ?? THREE.FrontSide });
    return (mats[key] = E(m, o.e ?? 0.35));
  }
  const rust = ['122,70,34', 26, 0.3], verd = ['52,120,104', 22, 0.34];
  const cast = surf('cast', { hex: '#5b666e', rough: 0.5, metal: 0.42, e: 0.5, stains: [rust, ['20,26,30', 40, 0.25, 10, 60]], chips: 26, bump: 2.2 });
  const castD = surf('castD', { hex: '#3e474e', rough: 0.52, metal: 0.42, e: 0.5, stains: [rust, ['14,18,22', 30, 0.25, 10, 60]], chips: 26, bump: 2.2 });
  const brass = surf('brass', { hex: '#d8923a', rough: 0.36, metal: 0.55, e: 0.8, stains: [verd, ['60,36,10', 40, 0.35, 8, 40]], bump: 0.8, blot: 0.16 });
  const jacket = surf('jacket', { hex: '#7d8a92', rough: 0.4, metal: 0.45, e: 0.6, stains: [rust, ['20,26,30', 30, 0.25, 8, 40]], chips: 20, bump: 1.2 });
  const bright = surf('bright', { hex: '#8d989f', rough: 0.32, metal: 0.65, e: 0.8, stains: [rust], bump: 0.6 });
  const armor = E(M.paint('#48515a'), 0.4), top = E(M.paint('#5d6871'), 0.4), roof = E(M.paint('#707b85', { rivets: false }), 0.4), work = E(M.paint('#b3af9f', { rivets: false }), 0.35);
  const bedM = E(M.paint('#535c64', { panelW: 128, panelH: 512 }), 0.35);
  const rubber = surf('rubber', { hex: '#30363b', rough: 0.3, metal: 0.12, e: 1.1, blot: 0.1, scr: 30, stains: [['120,120,104', 26, 0.12, 8, 40]], bump: 0.5, side: THREE.DoubleSide });
  const orange = surf('orange', { hex: '#ff7414', rough: 0.55, metal: 0.05, e: 0.2, blot: 0.12, stains: [['70,30,10', 20, 0.3, 4, 20]], bump: 0.4 });
  const bottle = surf('bottle', { hex: '#d8d9cc', rough: 0.4, metal: 0.1, e: 0.35, blot: 0.1, stains: [rust], chips: 30, chip: '#6d7478', bump: 0.5 });
  const foam = surf('foam', { hex: '#ffab10', rough: 0.72, metal: 0.0, e: 0.16, blot: 0.1, stains: [['80,52,10', 34, 0.3, 6, 30], ['30,34,30', 14, 0.25, 6, 22]], scr: 90, chips: 34, chip: '#5a4a22', bump: 1.6 });
  const tank = surf('tank', { hex: '#939e9f', rough: 0.36, metal: 0.25, e: 0.5, blot: 0.1, stains: [rust, ['40,60,60', 24, 0.2, 10, 50]], chips: 24, chip: '#59625f', bump: 0.6 });
  const tubeM = surf('tube', { hex: '#aab4b8', rough: 0.34, metal: 0.55, e: 0.8, stains: [rust], bump: 0.4 });
  const dark = E(M.plain('#1c1f22', 0.7, 0.3), 0.3), black = E(M.plain('#08090a', 0.8), 0.1), seam = E(M.plain('#0e1113', 0.8), 0.1), steel = E(M.plain('#78828a', 0.3, 0.7), 0.7), gun = E(M.plain('#3d474e', 0.42, 0.4), 0.7);
  const hubM = v === 'a' ? brass : v === 'c' ? foam : bright, glow = M.emit(TEAM, 1.1), coilS = eye(TEAM, 1.25, 0.42);
  const lampM = lensM(1.9, '#c9dcd4'), lampS = lensM(1.6, '#66776f');
  function lensM(i, g) { const t = L.canvasTex(128, (c, n) => { const q = c.createLinearGradient(0, 0, 0, n); q.addColorStop(0, '#e9fff4'); q.addColorStop(0.3, '#8fb8ac'); q.addColorStop(0.36, '#e4fff2'); q.addColorStop(0.6, '#9cc4b8'); q.addColorStop(0.66, '#ffffff'); q.addColorStop(1, '#ffffff'); c.fillStyle = q; c.fillRect(0, 0, n, n); }); t.wrapT = THREE.ClampToEdgeWrapping; t.flipY = false; const m = new THREE.MeshStandardMaterial({ color: '#0c1412', emissive: '#f2fff8', emissiveMap: t, emissiveIntensity: i, roughness: 0.3 }); m.userData.glow = g; return m; }
  const haz = E(hazard('#f0a030'), 0.2);
  const inner = M.emit('#ffc274', 0.36).clone(); inner.color = new THREE.Color('#2a1c0c'); inner.userData.glow = '#4a2f12';           // the porthole's lit inside
  // glass: clear face-on, a bright edge, and the soft window of a highlight; drawn over what's behind it
  function glassM(tint, o = {}) {
    return new THREE.ShaderMaterial({ transparent: true, depthWrite: false, side: THREE.FrontSide,
      uniforms: { t: { value: new THREE.Color(tint) }, a0: { value: o.a ?? 0.1 }, hl: { value: o.hl ?? 1 }, ax: { value: new THREE.Vector3(...(o.hi || [-0.42, 0.78, -0.46])).normalize() } },
      vertexShader: 'varying vec3 n; varying vec3 vd; void main(){ vec4 w=modelMatrix*vec4(position,1.); n=normalize(mat3(modelMatrix)*normal); vd=isOrthographic?vec3(0.,1.,0.):normalize(cameraPosition-w.xyz); gl_Position=projectionMatrix*viewMatrix*w; }',
      fragmentShader: `uniform vec3 t; uniform float a0,hl; uniform vec3 ax; varying vec3 n; varying vec3 vd;
        void main(){ vec3 N=normalize(n), V=normalize(vd); float f=pow(1.-max(dot(N,V),0.),2.4); vec3 r=reflect(-V,N);
        float s=smoothstep(.86,.93,dot(r,ax)); float s2=smoothstep(.965,.985,dot(r,normalize(vec3(.75,.42,.5)))); float edge=smoothstep(.0,1.,f);
        vec3 c=t*(.25+1.1*edge)+vec3(.82,.98,1.)*(s*.85+s2*.6)*hl; float a=clamp(a0+edge*.62+(s*.62+s2*.5)*hl,0.,.95); gl_FragColor=vec4(c,a); }` });
  }

  // ================================================================================================ modelling helpers
  // an outline of points [x, y] with its corners rounded, evenly resampled, counter-clockwise
  function smooth(pts, r = 6, n = 140) {
    const P = new THREE.Path(), N = pts.length, v2 = p => new THREE.Vector2(p[0], p[1]);
    for (let i = 0; i < N; i++) {
      const a = v2(pts[(i + N - 1) % N]), b = v2(pts[i]), c = v2(pts[(i + 1) % N]), rr0 = Array.isArray(r) ? r[i] : r;
      const la = a.distanceTo(b), lc = c.distanceTo(b), p = b.clone().lerp(a, Math.min(0.49, rr0 / la)), q = b.clone().lerp(c, Math.min(0.49, rr0 / lc));
      if (i === 0) P.moveTo(p.x, p.y); else P.lineTo(p.x, p.y);
      P.quadraticCurveTo(b.x, b.y, q.x, q.y);
    }
    P.closePath(); const s = P.getSpacedPoints(n); s.pop(); let ar = 0; for (let i = 0; i < s.length; i++) { const p = s[i], q = s[(i + 1) % s.length]; ar += p.x * q.y - q.x * p.y; }
    if (ar < 0) s.reverse(); return s.map(p => [p.x, p.y]);
  }
  const arc = (cx, cy, r, a0, a1, n) => Array.from({ length: n }, (_, i) => { const a = (a0 + (a1 - a0) * i / (n - 1)) * Math.PI / 180; return [cx + r * Math.cos(a), cy + r * Math.sin(a)]; });
  function grow(o, d) { const n = o.length; return o.map((p, i) => { const a = o[(i + n - 2) % n], b = o[(i + 2) % n], dx = b[0] - a[0], dy = b[1] - a[1], l = Math.hypot(dx, dy) || 1; return [p[0] + dy / l * d, p[1] - dx / l * d]; }); }
  // surface through rings of the same number of points [x, h, y], optionally capped on top
  function skin(rings, mat, o = {}) {
    const n = rings[0].length, P = [], uv = [], I = [], cl = o.open ? n - 1 : n;
    rings.forEach((g, j) => g.forEach(([x, h, y], i) => { P.push(x * k, h, y * k); if (o.uv === 'wrap') uv.push(i / n * (o.ur ?? 2), j / rings.length * (o.vr ?? 2)); else uv.push(x * k / 2, y * k / 2 + h * 0.4); }));
    for (let j = 0; j < rings.length - 1; j++) for (let i = 0; i < cl; i++) { const a = j * n + i, b = j * n + (i + 1) % n, c = a + n, d = b + n; if (o.flip) I.push(a, b, c, b, d, c); else I.push(a, c, b, b, c, d); }
    if (o.cap !== false) { const t = rings[rings.length - 1], base = (rings.length - 1) * n; for (const [a, b, c] of THREE.ShapeUtils.triangulateShape(t.map(p => new THREE.Vector2(p[0], p[2])), [])) o.flip ? I.push(base + a, base + b, base + c) : I.push(base + a, base + c, base + b); }
    const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); geo.setIndex(I); geo.computeVertexNormals();
    return L.mesh(geo, mat, 0, 0, 0, O(Object.assign({ dirt: 0.3, dirtH: 0.8 }, o)));
  }
  // a cast shell: an outline that rises `wall` straight up, then rolls over to a flat top `inset` px further in
  function shell(o, y0, h, inset, mat, q = {}) {
    const w = q.wall ?? 0.1, J = q.steps ?? 9, r = [o.map(([x, y]) => [x, y0, y])];
    for (let j = 0; j <= J; j++) { const t = j / J * Math.PI / 2, g = grow(o, -inset * (1 - Math.cos(t))); r.push(g.map(([x, y]) => [x, y0 + w + (h - w) * Math.sin(t), y])); }
    if (q.fall) for (const g of r) for (const p of g) p[1] = y0 + (p[1] - y0) * q.fall(p[0]);
    return skin(r, mat, q);
  }
  // a band that hugs a shell of half width hw across it (a flange or a clamp), from x to x + w px
  function saddle(x, w, yc, hw, y0, h, inset, wall, mat, lift = 1.6, o = {}) {
    const prof = d => { const a = []; const J = 8, hh = h + d * k * 0.9; a.push([-(hw + d), y0]); for (let j = 0; j <= J; j++) { const t = j / J * Math.PI / 2; a.push([-(hw + d - inset * (1 - Math.cos(t))), y0 + wall + (hh - wall) * Math.sin(t)]); } return a.concat(a.slice().reverse().map(([y, z]) => [-y, z])); };
    const out = prof(lift), s = new THREE.Shape(); out.forEach(([y, z], i) => i ? s.lineTo(y * k, z) : s.moveTo(y * k, z)); s.closePath();
    const g = new THREE.ExtrudeGeometry(s, { depth: w * k, bevelEnabled: true, bevelThickness: 0.012, bevelSize: 0.012, bevelSegments: 1 });
    g.rotateY(Math.PI / 2); g.scale(1, 1, -1); g.translate(x * k, 0, yc * k); const idx = g.attributes.position; // (mirrored: flip the winding)
    for (let i = 0; i < idx.count; i += 3) for (const a of Object.values(g.attributes)) for (let c = 0; c < a.itemSize; c++) { const u = a.array[i * a.itemSize + c]; a.array[i * a.itemSize + c] = a.array[(i + 2) * a.itemSize + c]; a.array[(i + 2) * a.itemSize + c] = u; }
    g.computeVertexNormals(); L.mesh(g, mat, 0, 0, 0, O({ dirt: 0.2 }));
    if (o.bolts) { const mid = prof(lift + 0.6), P = []; const tot = mid.length; for (let i = 2; i < tot - 2; i += o.bolts) P.push([x + w / 2, mid[i][1], yc + mid[i][0]]); bolts(P, o.br ?? 1.1, o.bm || bright, 0.05); }
  }
  // bolt heads at points [x, h, y]
  function bolts(P, r, mat, h = 0.05) {
    if (!P.length) return; const g = new THREE.CylinderGeometry(r * 0.86 * k, r * k, h, 6); g.translate(0, h / 2, 0); const c = new Float32Array(g.attributes.position.count * 3).fill(1); g.setAttribute('color', new THREE.BufferAttribute(c, 3));
    const m = new THREE.InstancedMesh(g, mat, P.length), t = new THREE.Matrix4(); P.forEach(([x, hh, y], i) => { t.makeRotationY(i * 0.7); t.setPosition(x * k, hh, y * k); m.setMatrixAt(i, t); });
    m.castShadow = m.receiveShadow = true; G.add(m); return m;
  }
  const along = (o, step) => { const out = []; let acc = 0; for (let i = 0; i < o.length; i++) { const p = o[i], q = o[(i + 1) % o.length], d = Math.hypot(q[0] - p[0], q[1] - p[1]); acc += d; if (acc >= step) { acc -= step; out.push(q); } } return out; };
  // turned shapes: a profile [radius px, h] about a standing axis; [x px, radius px] about the x axis at height h
  function turn(prof, x, y, mat, o = {}) { const g = new THREE.LatheGeometry(prof.map(([r, h]) => new THREE.Vector2(Math.max(0.0001, r * k), h)), o.seg ?? 56); const u = g.attributes.uv; for (let i = 0; i < u.count; i++) u.setXY(i, u.getX(i) * 2, u.getY(i) * 0.8); return L.mesh(g, mat, x * k, 0, y * k, O(Object.assign({ dirt: 0.15 }, o))); }
  function xturn(prof, h, y, mat, o = {}) { const g = new THREE.LatheGeometry(prof.map(([x, r]) => new THREE.Vector2(Math.max(0.0001, r * k), x * k)), o.seg ?? 36); const u = g.attributes.uv; for (let i = 0; i < u.count; i++) u.setXY(i, u.getX(i) * 1.5, u.getY(i) * 1.2); g.rotateZ(-Math.PI / 2); return L.mesh(g, mat, 0, h, y * k, O(Object.assign({ dirt: 0 }, o))); }
  const xring = (x, w, r, h, y, mat, o = {}) => xturn([[x, 0.01], [x, r - 0.5], [x + 0.5, r], [x + w - 0.5, r], [x + w, r - 0.5], [x + w, 0.01]], h, y, mat, o);
  const coilRing = (x, r, t, h) => { const g = new THREE.TorusGeometry(r * k, t * k, 10, 40); g.rotateY(Math.PI / 2); return L.mesh(g, coilS, x * k, h, 0, O({ dirt: 0, cast: false })); };
  // a tube through points [x, h, y] with rounded bends; or ribbed (a hose)
  function curveOf(pts, bend = 6) {
    const c = new THREE.CurvePath(), P = pts.map(p => V3(p[0], p[1], p[2])); let last = P[0];
    for (let i = 1; i < P.length; i++) { if (i === P.length - 1) { c.add(new THREE.LineCurve3(last, P[i])); break; } const a = P[i - 1], b = P[i], d = P[i + 1], r = bend * k; const p = b.clone().lerp(a, Math.min(0.49, r / a.distanceTo(b))), q = b.clone().lerp(d, Math.min(0.49, r / d.distanceTo(b))); c.add(new THREE.LineCurve3(last, p)); c.add(new THREE.QuadraticBezierCurve3(p, b.clone(), q)); last = q; }
    return c;
  }
  function tube(pts, r, mat, o = {}) { const c = curveOf(pts, o.bend); return L.mesh(new THREE.TubeGeometry(c, o.n ?? pts.length * 14, r * k, o.seg ?? 12, false), mat, 0, 0, 0, O({ dirt: 0 })); }
  function hose(pts, r, mat, o = {}) { // a soft curve with ribs along it
    const c = new THREE.CatmullRomCurve3(pts.map(p => V3(p[0], p[1], p[2])), false, 'centripetal'), len = c.getLength(), rib = (o.rib ?? 3) * k, N = Math.round(len / rib) * 6, g = new THREE.TubeGeometry(c, N, 1, 12, false), p = g.attributes.position, q = new THREE.Vector3();
    for (let i = 0; i <= N; i++) { c.getPointAt(i / N, q); const w = r * k * (1 - (o.amp ?? 0.2) * 0.5 * (1 - Math.cos(i / 6 * Math.PI * 2))); for (let j = 0; j <= 12; j++) { const a = i * 13 + j; p.setXYZ(a, q.x + (p.getX(a) - q.x) * w, q.y + (p.getY(a) - q.y) * w, q.z + (p.getZ(a) - q.z) * w); } }
    g.computeVertexNormals(); return L.mesh(g, mat, 0, 0, 0, O({ dirt: 0 }));
  }
  // a work lamp looking along +x (yaw and pitch in degrees): finned housing, bezel, bulging lit lens, wire guard
  const lamps = []; let heads = 0;
  function lamp(x, h, y, r, o = {}) {
    const g = L.group(x * k, h, y * k, 0, G); g.rotation.order = 'YZX'; g.rotation.y = -(o.yaw ?? 0) * Math.PI / 180; g.rotation.z = (o.pitch ?? -10) * Math.PI / 180;
    const T = (prof, mat, q = {}) => { const e = new THREE.LatheGeometry(prof.map(([a, b]) => new THREE.Vector2(Math.max(0.0001, b * r * k), a * r * k)), 28); e.rotateZ(-Math.PI / 2); return L.mesh(e, mat, 0, 0, 0, Object.assign({ parent: g, dirt: 0 }, q)); };
    const len = o.len ?? 1.5;
    T([[-len, 0.01], [-len, 0.42], [-len + 0.12, 0.56], [-len * 0.72, 0.66], [-len * 0.5, 0.86], [-0.3, 0.98], [0.1, 1.0], [0.1, 0.6]], o.body || cast);
    if (o.fins !== false) for (const a of [-len * 0.42, -len * 0.24]) T([[a, 0.5], [a, 1.06], [a + 0.1, 1.06], [a + 0.1, 0.5]], o.body || cast);
    T([[0.0, 0.7], [0.0, 1.1], [0.1, 1.16], [0.26, 1.14], [0.34, 1.02], [0.3, 0.84], [0.1, 0.8]], o.rim || brass);
    T([[0.12, 0.9], [0.4, 0.86], [0.66, 0.68], [0.84, 0.4], [0.9, 0.0]], (o.k ?? 1) < 1 ? lampS : lampM, { cast: false });
    if (o.guard !== false) for (const a of [0, Math.PI / 2]) { const e = new THREE.TorusGeometry(0.98 * r * k, 0.055 * r * k, 6, 20, Math.PI); e.rotateZ(-Math.PI / 2); e.scale(1.05, 1, 1); e.rotateX(a); L.mesh(e, o.rim || brass, 0.18 * r * k, 0, 0, { parent: g, dirt: 0, cast: false }); }
    if (o.main !== false) L.mark('lamp' + heads++, 0.6 * r * k, 0, 0, g);
    g.updateMatrixWorld(true); G.updateMatrixWorld(true); const p = new THREE.Vector3(0.7 * r * k, 0, 0).applyMatrix4(g.matrixWorld), d = new THREE.Vector3(1, 0, 0).transformDirection(g.matrixWorld);
    lamps.push({ p, d, r, k: o.k ?? 1 }); return g;
  }
  const seals = []; const seal = (x, h, y) => { L.mark('seal' + seals.length, x * k, h, y * k, G); seals.push(V3(x, h, y).add(G.position)); };
  // the Warbot's own pale scanner bar on its stub mast: kept on every look
  function scanner(x, y, h) {
    L.cyl(1.6 * k, 0.34, E(M.plain('#15171a', 0.6, 0.5), 0.3), x * k, h, y * k, O({ dirt: 0 }));
    ext(rr(x - 10, y - 10, 20, 8, 3), h + 0.34, 0.06, E(M.plain('#d3d9dc', 0.4, 0.2), 0.4), { bevel: 0.015 }); disc(x, y, 3.2, h + 0.36, 0.06, eye(TEAM, 1.2, 0.4), { cast: false });
  }
  const visor = eye('#7fd8e0', 0.35, 0.05);
  function fittings(h) {
    for (const y of [-16, 0, 16]) { ext(rr(6, y - 4, 7, 8, 1.4), h - 0.02, 0.16, gun, { bevel: 0.03 }); rect(12.4, y - 3, 1.4, 6, h + 0.03, 0.08, visor, { dirt: 0, cast: false }); }
    for (const s of [-1, 1]) tube([[-42, h - 0.05, s * 29], [-42, h + 0.13, s * 29], [2, h + 0.13, s * 29], [2, h - 0.05, s * 29]], 1.05, bright, { bend: 3, n: 50 });
    bolts(along(smooth([[-46, -26], [5, -26], [5, 26], [-46, 26]], 8, 160), 10.5), 1.0, bright, 0.05).position.y = h - 0.02;
  }
  const tracks = (yc = 60, w = 28) => { for (const y of [-yc, yc]) track(-84, 84, y, w, 0.4, { pitch: 0.31, link: E(M.plain('#2c3034', 0.55, 0.5), 0.4), cleat: E(M.plain('#5d656b', 0.5, 0.5), 0.5) }); if (HERO) for (const s of [-1, 1]) { const y = s * (yc + w / 2 - 0.4), W = (x, h, r, m1) => { for (const [rr1, t, m] of [[r, 1.8, gun], [r * 0.76, 1.4, dark], [r * 0.62, 1.9, gun], [r * 0.4, 3.4, m1], [r * 0.2, 4.4, dark]]) L.hcyl(rr1 * k, t * k, m, x * k, h, y * k, O({ axis: 'z', seg: 28, dirt: 0 })); for (let i = 0; i < 6; i++) { const a = i * Math.PI / 3 + x; L.hcyl(0.8 * k, 3.2 * k, bright, x * k + Math.cos(a) * r * 0.55 * k, h + Math.sin(a) * r * 0.55 * k, y * k, O({ axis: 'z', seg: 6, dirt: 0 })); } }; W(-74, 0.45, 8.4, hubM); W(74, 0.45, 8.4, hubM); for (const x of [-52, -31, -10, 11, 32, 53]) W(x, 0.36, 7.6, hubM); L.box(120 * k, 0.1, 1.6 * k, gun, 0, 0.68, y * k, O({ dirt: 0 })); } };
  function wheel(x, y, h, r, mat) { L.hoop(r * k, 0.028, mat, x * k, h, y * k, O()); for (let i = 0; i < 3; i++) { const a = i * Math.PI / 3; strip(x - Math.cos(a) * r, y - Math.sin(a) * r, x + Math.cos(a) * r, y + Math.sin(a) * r, 1.3, h - 0.02, 0.04, mat); } disc(x, y, 2, h - 0.05, 0.1, mat); }
  const tail = (x, ys, y0 = 0.5) => { for (const y of ys) rect(x, y, 4, 8, y0, 0.3, glow, { dirt: 0, cast: false }); };
  const stop = (x, y, h) => rect(x, y, 5, 7, h, 0.05, M.plain('#5a1414', 0.35), { dirt: 0, cast: false });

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
  // the Hauler's open flatbed (kept clear for the crates the game draws)
  function bed() {
    rect(-102, -43, 141, 86, 1.02, 0.12, bedM, { dirt: 0 }); grime(-102, -43, 141, 86, 1.14, 0.9, 3);
    for (let y = -36; y <= 36; y += 12) rect(-99, y - 1, 136, 2, 1.14, 0.03, E(M.plain('#2c3135', 0.6, 0.5), 0.3), { dirt: 0, cast: false });
    for (const x of [-84, -48, -12, 24]) for (const y of [-38, 38]) { const r = new THREE.TorusGeometry(2.6 * k, 0.028, 8, 16); r.rotateX(Math.PI / 2); L.mesh(r, steel, x * k, 1.18, y * k, O({ dirt: 0 })); }
  }

  // ================================================================================================ B: the Dry Suit
  // a pleated rubber skirt hung over a running gear: x0..x1 along it, round both ends, from its top clamp down to a hem
  function skirt(x0, x1, s, o = {}) {
    const yi = 47, yo = o.yo ?? 66, hem = o.hem ?? 12, pts = smooth([[x0 - 1, s * yi], [x1 + 1, s * yi], [x1 + 1, s * yo], [x0 - 1, s * yo]], [3, 3, 13, 13], 520), rows = 14, ht = o.h ?? 1.02;
    let acc = 0; const at = pts.map((p, i) => { const q = pts[(i + 1) % pts.length], a = acc; acc += Math.hypot(q[0] - p[0], q[1] - p[1]); return a; }), N = Math.round(acc / (o.pleat ?? 9.5)), nr = grow(pts, 1).map((p, i) => [p[0] - pts[i][0], p[1] - pts[i][1]]);
    const R2 = []; for (let j = rows; j >= 0; j--) { const t = j / rows; R2.push(pts.map(([x, y], i) => {
      const q0 = Math.min(1, Math.max(0, 0.42 + 0.62 * nr[i][1] * s)), f = q0 * q0 * (3 - 2 * q0) * Math.min(1, Math.max(0, (s * y - yi) / 2)), w = Math.cos(at[i] / acc * N * Math.PI * 2 + 0.7 * Math.sin(at[i] * 0.05)), d = f * (hem * Math.sin(t * Math.PI / 2) ** 1.2 + w * 1.7 * Math.min(1, t * 1.6) * (0.75 + 0.25 * Math.sin(at[i] * 0.13)));
      return [x + nr[i][0] * d, ht - (ht - 0.12) * t ** 3, y + nr[i][1] * d]; })); }
    skin(R2, rubber, { dirt: 0.12, dirtH: 0.4 });
    // the clamp band round its crown, and the team strip on top
    band(grow(pts, -1.2), grow(pts, -4.6), ht - 0.01, 0.05, orange);
    for (const [a, b] of o.strips || [[x0 + 12, x1 - 12]]) { strip(a - 2, s * 57, b + 2, s * 57, 5.6, ht + 0.0, 0.03, seam); strip(a, s * 57, b, s * 57, 3.2, ht + 0.02, 0.035, glow); }
  }
  // a flat closed band between two outlines (a sealing band laid on a seam)
  function band(o, i, h, t, mat) { return skin([o.map(([x, y]) => [x, h, y]), o.map(([x, y]) => [x, h + t, y]), i.map(([x, y]) => [x, h + t, y]), i.map(([x, y]) => [x, h, y])], mat, { cap: false, dirt: 0 }); }
  function roll(o, r, h, mat) { const c = new THREE.CatmullRomCurve3(o.filter((_, i) => i % 3 === 0).map(([x, y]) => V3(x, h, y)), true); return L.mesh(new THREE.TubeGeometry(c, 220, r * k, 12, true), mat, 0, 0, 0, O({ dirt: 0 })); } // one fold of a bellows
  function buckle(x, y, h, ry = 0, w = 6) { L.box(w * k, 0.09, 6.4 * k, bright, x * k, h, y * k, O({ ry, dirt: 0 })); L.box(w * 0.5 * k, 0.05, 8.6 * k, dark, x * k, h + 0.07, y * k, O({ ry, dirt: 0 })); }
  function tape(x1, y1, x2, y2, h, w = 5) { strip(x1, y1, x2, y2, w, h, 0.05, orange, { cast: true }); }
  // an air bottle lying along x, strapped down
  function air(x0, x1, y, h, r, o = {}) {
    const p = [[x0, 0.1], [x0 + 0.6, r * 0.6], [x0 + 3, r * 0.94], [x0 + 5, r]]; for (let i = 0; i <= 6; i++) { const t = i / 6 * Math.PI / 2; p.push([x1 - r * 0.9 + Math.sin(t) * r * 0.9, r * (0.28 + 0.72 * Math.cos(t))]); }
    xturn(p, h, y, bottle, { seg: 32 }); xring(x0 + 1, 7, r + 0.7, h, y, rubber); xring(x1, 5, r * 0.36, h, y, brass); xring(x1 + 2, 2.4, r * 0.62, h, y, brass);
    for (const x of o.straps || [x0 + 13, x1 - 13]) { xring(x - 2.2, 4.4, r + 0.9, h, y, orange); L.box(5.2 * k, 0.07, 4 * k, bright, x * k, h + (r + 0.8) * k, (y + (o.bs ?? 0)) * k, O({ dirt: 0 })); }
  }
  function dryWarbot() {
    tracks(57, 22);
    for (const s of [-1, 1]) { skirt(-92, 86, s); for (const x of [-50, 6, 58]) buckle(x, s * 49.6, 1.02, 0, 5); }
    // the wedge hull as it always was, its seams taped
    const H = [[104, 0], [70, -46], [-88, -48], [-100, -36], [-100, 36], [-88, 48], [70, 46]];
    ext(poly(H), 0.34, 0.66, armor, { bevel: 0.08 }); ext(poly([[98, 0], [68, -38], [30, -38], [30, 38], [68, 38]]), 1.0, 0.08, top, { bevel: 0.03 });
    grime(-94, -46, 196, 92, 1.01, 0.8, 41);
    const N = smooth([[101, 0], [69, -42], [27, -42], [27, 42], [69, 42]], 3, 160); band(N, grow(N, -5), 1.07, 0.06, orange);
    tape(-60, -46, -60, 46, 1.0, 5.5); for (const s of [-1, 1]) buckle(-60, s * 40, 1.03, Math.PI / 2, 5); for (const s of [-1, 1]) buckle(28.5, s * 34, 1.12, Math.PI / 2, 5);
    // the nose sensor under a clear cover
    ext(poly([[88, -14], [94, -6], [94, 6], [88, 14], [83, 12], [87, 4], [87, -4], [83, -12]]), 1.08, 0.12, eye(TEAM, 1.5, 0.4), { bevel: 0.01, cast: false });
    // turret ring: bellows spreading from under the turret, clamped above and below
    const TT = [[26, -18], [11, -34], [-46, -34], [-57, -22], [-57, 22], [-46, 34], [11, 34], [26, 18]], ro = smooth(TT, 9, 200);
    for (const [d, h] of [[9.6, 1.09], [6.0, 1.19], [2.4, 1.29]]) roll(grow(ro, d), 2.5, h, rubber); band(grow(ro, 14.6), grow(ro, 11.2), 1.0, 0.09, orange); band(grow(ro, 1.8), grow(ro, -2.5), 1.34, 0.09, orange);
    ext(poly(TT), 1.4, 0.4, top, { bevel: 0.08 }); ext(rr(-45, -24, 50, 48, 8), 1.79, 0.06, roof, { bevel: 0.02 }); grime(-50, -32, 70, 64, 1.86, 0.6, 12);
    disc(-20, 14, 9, 1.85, 0.05, rubber); disc(-20, 14, 7, 1.9, 0.06, bright); wheel(-20, 14, 2.02, 5, steel); L.hoop(9 * k, 0.03, orange, -20 * k, 1.9, 14 * k, O());
    scanner(-36, -12, 1.84); fittings(1.82); bolts([[-40, 1.86, 16], [-40, 1.86, 20]], 1, bright);
    // the railgun: a concertina boot at the breech, the rails and coils as before in a clear sleeve, a rubber muzzle cap
    const gh = 1.62; ext(rr(12, -17, 16, 34, 4), 1.44, 0.4, gun, { bevel: 0.05 });
    { const p = []; const n = 7; for (let i = 0; i <= n * 8; i++) { const t = i / (n * 8); p.push([26 + 26 * t, 14.5 - 4 * t + 2.4 * (Math.abs(Math.sin(t * n * Math.PI)) - 0.5)]); } xturn(p, gh, 0, rubber); xring(24, 4, 16.4, gh, 0, orange); xring(50, 4, 11.6, gh, 0, orange); }
    for (const s of [-1, 1]) ext(rr(50, s * 3.6 - 1.7, 82, 3.4, 1), gh - 0.13, 0.26, steel, { bevel: 0.02, dirt: 0 }); xturn([[50, 2.4], [132, 2.4]], gh, 0, gun);
    for (const x of [62, 76, 90, 104]) coilRing(x, 7.6, 1.9, gh);
    { const g = new THREE.CylinderGeometry(11 * k, 11 * k, 66 * k, 32, 1, true); g.rotateZ(Math.PI / 2); const m = new THREE.Mesh(g, glassM('#9fe0e4', { a: 0.04, hl: 0.5 })); m.position.set(85 * k, gh, 0); m.renderOrder = 6; G.add(m); }
    xring(82, 2.6, 11.6, gh, 0, orange); xturn([[114, 11.5], [116, 13], [124, 13], [130, 12], [134, 9.5], [132, 7]], gh, 0, rubber); xring(116, 4, 13.8, gh, 0, orange); xturn([[132, 8], [135, 6.5], [137, 0]], gh, 0, eye(TEAM, 1.4, 0.55), { cast: false });
    // two air bottles strapped across the engine deck, their hoses into the bellows
    rect(-98, -30, 36, 60, 1.0, 0.08, dark, { dirt: 0 }); for (const y of [-25, 0, 25]) rect(-99, y - 2, 36, 4, 1.08, 0.1, steel, { dirt: 0 });
    for (const s of [-1, 1]) { air(-109, -68, s * 13, 1.5, 11, { bs: 0, straps: [-97, -78] }); hose([[-64, 1.5, s * 13], [-59, 1.6, s * 18], [-60, 1.45, s * 32], [-50, 1.22, s * 41]], 2.6, rubber, { rib: 2.2, amp: 0.25 }); }
    // clip-on lamps: a big one and a small one, clamped to the hull, their cables taped back
    clipLamp(62, 1.36, -34, 10.5, -3); clipLamp(62, 1.3, 34, 9, 4);
    tail(-104, [-46, 38]); stop(-104, -36, 0.7); stop(-104, 29, 0.7);
    seal(-52, 1.2, 42); seal(38, 1.7, 12); seal(-100, 1.7, 14); seal(40, 1.0, -46);
  }
  function clipLamp(x, h, y, r, yaw, hy = 1.06) {
    const s = Math.sign(y); L.box(12 * k, 0.12, 9 * k, orange, (x - 8) * k, hy, y * k, O({ dirt: 0 })); disc(x - 8, y, 3, hy + 0.1, 0.1, bright); tube([[x - 8, hy + 0.05, y], [x - 9, h - 0.06, y]], 2.2, steel);
    lamp(x, h, y, r, { yaw, pitch: -9, body: E(M.plain('#4a5359', 0.42, 0.4), 0.6), rim: orange, len: 1.45 });
    hose([[x - r * 1.4, h, y], [x - r * 2.1, h + 0.05, y - s * 1], [x - r * 2.8, hy + 0.16, y - s * 6], [x - r * 3.4, hy + 0.08, y - s * 2]], 1.5, rubber, { rib: 2, amp: 0.1 });
  }
  function dryHauler() {
    for (const x of [-79, -27, 71]) for (const z of [-59, 59]) tyre(x, z, 22, 30, { y0: -0.78 });
    for (const s of [-1, 1]) { skirt(-108, -2, s, { h: 1.12, strips: [[-94, -16]] }); skirt(44, 102, s, { h: 1.12, strips: [[54, 90]] }); for (const x of [-76, -34, 73]) buckle(x, s * 49.6, 1.12, 0, 5); }
    ext(poly([[108, -30], [100, -48], [-102, -50], [-110, -42], [-110, 42], [-102, 50], [100, 48], [108, 30]]), 0.5, 0.52, armor, { bevel: 0.08 });
    bed();
    for (const s of [-1, 1]) { ext(rr(-104, s < 0 ? -50 : 43, 144, 7, 2), 1.04, 0.24, top, { bevel: 0.03 }); for (const x of [-98, -50, -2]) { tape(x, s * 42.6, x, s * 50.6, 1.28, 6); } }
    ext(rr(-108, -50, 7, 100, 2), 1.04, 0.24, top, { bevel: 0.03 });
    // bottles slung where the skirts leave a gap, one each side
    for (const s of [-1, 1]) { air(-2, 34, s * 60, 1.02, 10, { straps: [10, 24] }); hose([[38, 1.02, s * 60], [42, 1.2, s * 56], [44, 1.5, s * 46], [50, 1.6, s * 40]], 2.4, rubber, { rib: 2.2, amp: 0.25 }); }
    // the gaiter between bed and cab
    { const n = 4; for (let i = 0; i < n; i++) { ext(rr(37.5 + i * 3.4, -45 + (i % 2) * 1.6, 3.4, 90 - (i % 2) * 3.2, 1.4), 1.04, 0.72 + (i % 2) * -0.08, rubber, { bevel: 0.05, dirt: 0 }); } } tape(38, -46, 38, 46, 1.76, 4); tape(51.5, -45, 51.5, 45, 1.92, 4.6);
    ext(poly([[106, -26], [96, -46], [52, -46], [50, -42], [50, 42], [52, 46], [96, 46], [106, 26]]), 1.0, 0.95, armor, { bevel: 0.1 });
    ext(poly([[89, -34], [83, -40], [56, -40], [56, 40], [83, 40], [89, 34]]), 1.95, 0.08, work, { bevel: 0.03 }); ext(poly([[103, -24], [95, -40], [91, -40], [91, 40], [95, 40], [103, 24]]), 1.95, 0.06, top, { bevel: 0.02 });
    grime(52, -44, 52, 88, 2.04, 0.9, 7);
    const N = smooth([[104, -25], [95, -43], [54, -43], [54, 43], [95, 43], [104, 25]], 3, 180); band(N, grow(N, -4.4), 1.96, 0.06, orange); tape(90, -41, 90, 41, 2.0, 4.6); for (const s of [-1, 1]) buckle(72, s * 41, 2.0, 0, 5);
    ext(poly([[98, -20], [103, -8], [103, 8], [98, 20], [93, 18], [97, 6], [97, -6], [93, -18]]), 2.0, 0.1, eye(TEAM, 1.6, 0.42), { bevel: 0.01, cast: false });
    disc(72, 0, 9, 2.03, 0.05, rubber); disc(72, 0, 7, 2.08, 0.04, E(M.plain('#5c5a53', 0.7, 0.2), 0.3)); L.hoop(9 * k, 0.03, orange, 72 * k, 2.08, 0, O());
    disc(64, 28, 4.5, 2.03, 0.12, dark); disc(64, 28, 3, 2.15, 0.04, M.emit('#ffb340', 0.7), { cast: false });
    clipLamp(92, 2.24, -28, 9, -3, 2.02); clipLamp(92, 2.2, 28, 8, 4, 2.02);
    ext(poly([[115, -34], [112, -42], [104, -42], [104, 42], [112, 42], [115, 34]]), 0.55, 0.6, haz, { bevel: 0.03 }); ext(poly([[-115, -34], [-112, -42], [-106, -42], [-106, 42], [-112, 42], [-115, 34]]), 0.55, 0.6, haz, { bevel: 0.03 });
    tail(-113, [-49, 42], 0.6); stop(-114, -40, 1.16); stop(-114, 32, 1.16);
    seal(44, 1.8, 40); seal(20, 1.4, 62); seal(-60, 1.1, 66);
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

  // ================================================================================================ light
  function waterEnv() { // what the metal mirrors: dark water, a pale patch overhead, two soft lights to the sides
    const s = new THREE.Scene(), m = new THREE.ShaderMaterial({ side: THREE.BackSide, vertexShader: 'varying vec3 d; void main(){ d=normalize(position); gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }',
      fragmentShader: `varying vec3 d; float b(vec3 a,float w,float s){ return smoothstep(w,s,dot(normalize(d),normalize(a))); }
        void main(){ float u=normalize(d).y; vec3 c=mix(vec3(.05,.05,.045),vec3(.02,.05,.065),smoothstep(-.6,.1,u)); c+=vec3(.12,.3,.36)*smoothstep(.2,1.,u);
        c+=vec3(1.3,2.1,2.3)*b(vec3(-.7,.8,-.55),.93,.97); c+=vec3(.5,1.1,1.2)*b(vec3(.8,.5,.75),.9,.96); c+=vec3(1.2,1.3,1.2)*b(vec3(1.,.35,-.1),.94,.98); c+=vec3(.2,.55,.65)*b(vec3(-.9,.15,.6),.86,.95); gl_FragColor=vec4(c,1.); }` });
    s.add(new THREE.Mesh(new THREE.SphereGeometry(10, 48, 32), m)); const p = new THREE.PMREMGenerator(L.getRenderer()); return p.fromScene(s, 0.02).texture;
  }
  function light(hex, i, pos, shadow) { const l = new THREE.DirectionalLight(hex, i); l.position.set(...pos); if (shadow) { l.castShadow = true; l.shadow.mapSize.set(2048, 2048); const c = l.shadow.camera; c.left = c.bottom = -8; c.right = c.top = 8; c.near = 1; c.far = 60; l.shadow.bias = -0.0005; l.shadow.normalBias = 0.02; l.shadow.radius = 4; } L.getScene().add(l, l.target); return l; }

  // ================================================================================================ build
  ({ a: { warbot: hardWarbot, hauler: hardHauler }, b: { warbot: dryWarbot, hauler: dryHauler }, c: { warbot: floatWarbot, hauler: floatHauler } })[v][who]();
  const sc = L.getScene(); sc.environment = waterEnv();
  if (HERO) stage(); else {
    light('#e2f1ef', 2.0, [-9, 10, -9], true); light('#35b9c8', 1.7, [9, 3.2, 10]); light('#5fd0e0', 0.6, [-14, 3, 2]); sc.add(new THREE.HemisphereLight('#7fb0ba', '#1c2a2c', 0.8));
    for (const l of lamps) L.pointLight('#d6fff2', 3.2 * l.k, l.p.x + 0.35, l.p.y + 0.5, l.p.z, 3.2);
  }
  const seen = new Set(); L.getRoot().traverse(o => { if (o.isMesh && !seen.has(o.material) && o.material.envMapIntensity !== undefined) { seen.add(o.material); o.material.envMapIntensity = o.material.userData.glow ? 0.1 : (o.material.userData.e ?? 0.3) / ENVK; } });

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
