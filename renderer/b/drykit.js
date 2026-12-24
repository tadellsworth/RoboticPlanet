// The DRY SUIT (the owner's pick, look B of rob_deep.js): what the plain robots wear on the sea floor. Pleated rubber skirts over
// the running gear, bellows round the turret ring and the gun, orange sealing bands on every seam, strapped-on air bottles,
// clip-on lamps; and the deep's own light. Used by rob_deep.js (the owner's three looks) and rob_dry.js (the game's sprites).
//   const R = kit(L, cx, 0), K = dryKit(L, R, { hero, hub })     (robkit.js's frame: px, 25.6 to a world unit, nose to +x)
//   materials   K.armor, top, roof, work, bedM (paint), rubber, orange, bottle, bright, steel, gun, dark, black, seam, glow, coilS, haz
//   parts       skirt, band, roll (one fold of a bellows), tape, buckle, air (a bottle), clipLamp, tail, stop, scanner, fittings,
//               wheel, tracks, boot (a gun's concertina), sleeve (clear tube round a gun), cap (its rubber muzzle), gland (a sealed joint)
//   shapes      smooth, grow, skin, turn, xturn, xring, tube, hose, bolts, along, glassM
//   K.seal(x, h, y) marks where bubbles leave (seal0..); lamps mark themselves (lamp0..). K.finish('sea' | 'dome') lights it, last.
export function dryKit(L, R, o = {}) {
  const { M, THREE, TEAM } = L, { rect, rr, poly, ext, disc, strip, hazard, track, tyre, grime, eye, G, O } = R, k = R.k;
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
  const hubM = o.hub === 'brass' ? brass : o.hub === 'foam' ? foam : bright, glow = M.emit(TEAM, 1.1), coilS = eye(TEAM, 1.25, 0.42);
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
  // a work lamp looking along +x (yaw and pitch in degrees): finned housing, bezel, bulging lit lens, wire guard (o.lens: another lens; o.shine false: it lights nothing round it)
  const lamps = []; let heads = 0;
  function lamp(x, h, y, r, o = {}) {
    const g = L.group(x * k, h, y * k, 0, G); g.rotation.order = 'YZX'; g.rotation.y = -(o.yaw ?? 0) * Math.PI / 180; g.rotation.z = (o.pitch ?? -10) * Math.PI / 180;
    const T = (prof, mat, q = {}) => { const e = new THREE.LatheGeometry(prof.map(([a, b]) => new THREE.Vector2(Math.max(0.0001, b * r * k), a * r * k)), 28); e.rotateZ(-Math.PI / 2); return L.mesh(e, mat, 0, 0, 0, Object.assign({ parent: g, dirt: 0 }, q)); };
    const len = o.len ?? 1.5;
    T([[-len, 0.01], [-len, 0.42], [-len + 0.12, 0.56], [-len * 0.72, 0.66], [-len * 0.5, 0.86], [-0.3, 0.98], [0.1, 1.0], [0.1, 0.6]], o.body || cast);
    if (o.fins !== false) for (const a of [-len * 0.42, -len * 0.24]) T([[a, 0.5], [a, 1.06], [a + 0.1, 1.06], [a + 0.1, 0.5]], o.body || cast);
    T([[0.0, 0.7], [0.0, 1.1], [0.1, 1.16], [0.26, 1.14], [0.34, 1.02], [0.3, 0.84], [0.1, 0.8]], o.rim || brass);
    T([[0.12, 0.9], [0.4, 0.86], [0.66, 0.68], [0.84, 0.4], [0.9, 0.0]], o.lens || ((o.k ?? 1) < 1 ? lampS : lampM), { cast: false });
    if (o.guard !== false) for (const a of [0, Math.PI / 2]) { const e = new THREE.TorusGeometry(0.98 * r * k, 0.055 * r * k, 6, 20, Math.PI); e.rotateZ(-Math.PI / 2); e.scale(1.05, 1, 1); e.rotateX(a); L.mesh(e, o.rim || brass, 0.18 * r * k, 0, 0, { parent: g, dirt: 0, cast: false }); }
    if (o.main !== false) L.mark('lamp' + heads++, 0.6 * r * k, 0, 0, g);
    g.updateMatrixWorld(true); G.updateMatrixWorld(true); const p = new THREE.Vector3(0.7 * r * k, 0, 0).applyMatrix4(g.matrixWorld), d = new THREE.Vector3(1, 0, 0).transformDirection(g.matrixWorld);
    if (o.shine !== false) lamps.push({ p, d, r, k: o.k ?? 1 }); return g;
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
  const tracks = (yc = 60, w = 28, x0 = -84, x1 = 84) => { for (const y of [-yc, yc]) track(x0, x1, y, w, 0.4, { pitch: 0.31, link: E(M.plain('#2c3034', 0.55, 0.5), 0.4), cleat: E(M.plain('#5d656b', 0.5, 0.5), 0.5) }); if (o.hero) for (const s of [-1, 1]) { const y = s * (yc + w / 2 - 0.4), W = (x, h, r, m1) => { for (const [rr1, t, m] of [[r, 1.8, gun], [r * 0.76, 1.4, dark], [r * 0.62, 1.9, gun], [r * 0.4, 3.4, m1], [r * 0.2, 4.4, dark]]) L.hcyl(rr1 * k, t * k, m, x * k, h, y * k, O({ axis: 'z', seg: 28, dirt: 0 })); for (let i = 0; i < 6; i++) { const a = i * Math.PI / 3 + x; L.hcyl(0.8 * k, 3.2 * k, bright, x * k + Math.cos(a) * r * 0.55 * k, h + Math.sin(a) * r * 0.55 * k, y * k, O({ axis: 'z', seg: 6, dirt: 0 })); } }; W(-74, 0.45, 8.4, hubM); W(74, 0.45, 8.4, hubM); for (const x of [-52, -31, -10, 11, 32, 53]) W(x, 0.36, 7.6, hubM); L.box(120 * k, 0.1, 1.6 * k, gun, 0, 0.68, y * k, O({ dirt: 0 })); } };
  function wheel(x, y, h, r, mat) { L.hoop(r * k, 0.028, mat, x * k, h, y * k, O()); for (let i = 0; i < 3; i++) { const a = i * Math.PI / 3; strip(x - Math.cos(a) * r, y - Math.sin(a) * r, x + Math.cos(a) * r, y + Math.sin(a) * r, 1.3, h - 0.02, 0.04, mat); } disc(x, y, 2, h - 0.05, 0.1, mat); }
  const tail = (x, ys, y0 = 0.5) => { for (const y of ys) rect(x, y, 4, 8, y0, 0.3, glow, { dirt: 0, cast: false }); };
  const stop = (x, y, h) => R.brake(x, y, 5, 7, h); // (a brake lens: lit alone with part=brake)

  // ================================================================================================ the suit's own parts
  // a pleated rubber skirt hung over a running gear: x0..x1 along it, yi..yo across (its team strip at yc), round both ends, from its top
  // clamp down to a hem. The pleats run back a quarter of the way to the next one a frame: the tracks working under the rubber.
  function skirt(x0, x1, s, o = {}) {
    const yi = o.yi ?? 47, yo = o.yo ?? 66, hem = o.hem ?? 12, yc = o.yc ?? (yi + yo) / 2 + 0.5, pts = smooth([[x0 - 1, s * yi], [x1 + 1, s * yi], [x1 + 1, s * yo], [x0 - 1, s * yo]], [3, 3, 13, 13], 520), rows = 14, ht = o.h ?? 1.02;
    let acc = 0; const at = pts.map((p, i) => { const q = pts[(i + 1) % pts.length], a = acc; acc += Math.hypot(q[0] - p[0], q[1] - p[1]); return a; }), N = Math.round(acc / (o.pleat ?? 9.5)), nr = grow(pts, 1).map((p, i) => [p[0] - pts[i][0], p[1] - pts[i][1]]);
    const R2 = []; for (let j = rows; j >= 0; j--) { const t = j / rows; R2.push(pts.map(([x, y], i) => {
      const q0 = Math.min(1, Math.max(0, 0.42 + 0.62 * nr[i][1] * s)), f = q0 * q0 * (3 - 2 * q0) * Math.min(1, Math.max(0, (s * y - yi) / 2)), w = Math.cos(at[i] / acc * N * Math.PI * 2 + 0.7 * Math.sin(at[i] * 0.05) + R.f * Math.PI / 2 * s), d = f * (hem * Math.sin(t * Math.PI / 2) ** 1.2 + w * 1.7 * Math.min(1, t * 1.6) * (0.75 + 0.25 * Math.sin(at[i] * 0.13)));
      return [x + nr[i][0] * d, ht - (ht - 0.12) * t ** 3, y + nr[i][1] * d]; })); }
    skin(R2, rubber, { dirt: 0.12, dirtH: 0.4 });
    // the clamp band round its crown, and the team strip on top
    band(grow(pts, -1.2), grow(pts, -4.6), ht - 0.01, 0.05, orange);
    for (const [a, b] of o.strips || [[x0 + 12, x1 - 12]]) { strip(a - 2, s * yc, b + 2, s * yc, 5.6, ht + 0.0, 0.03, seam); strip(a, s * yc, b, s * yc, 3.2, ht + 0.02, 0.035, glow); }
  }
  // a flat closed band between two outlines (a sealing band laid on a seam)
  function band(o, i, h, t, mat) { return skin([o.map(([x, y]) => [x, h, y]), o.map(([x, y]) => [x, h + t, y]), i.map(([x, y]) => [x, h + t, y]), i.map(([x, y]) => [x, h, y])], mat, { cap: false, dirt: 0 }); }
  function roll(o, r, h, mat) { const c = new THREE.CatmullRomCurve3(o.filter((_, i) => i % 3 === 0).map(([x, y]) => V3(x, h, y)), true); return L.mesh(new THREE.TubeGeometry(c, 220, r * k, 12, true), mat, 0, 0, 0, O({ dirt: 0 })); } // one fold of a bellows
  function buckle(x, y, h, ry = 0, w = 6) { L.box(w * k, 0.09, 6.4 * k, bright, x * k, h, y * k, O({ ry, dirt: 0 })); L.box(w * 0.5 * k, 0.05, 8.6 * k, dark, x * k, h + 0.07, y * k, O({ ry, dirt: 0 })); }
  function tape(x1, y1, x2, y2, h, w = 5) { strip(x1, y1, x2, y2, w, h, 0.05, orange, { cast: true }); }
  // an air bottle lying along x, strapped down (o.parent: a turned group, for one lying another way: lay)
  function air(x0, x1, y, h, r, o = {}) {
    const q = o.parent ? { parent: o.parent } : {}, p = [[x0, 0.1], [x0 + 0.6, r * 0.6], [x0 + 3, r * 0.94], [x0 + 5, r]]; for (let i = 0; i <= 6; i++) { const t = i / 6 * Math.PI / 2; p.push([x1 - r * 0.9 + Math.sin(t) * r * 0.9, r * (0.28 + 0.72 * Math.cos(t))]); }
    xturn(p, h, y, o.mat || bottle, { seg: 32, ...q }); xring(x0 + 1, 7, r + 0.7, h, y, rubber, q); xring(x1, 5, r * 0.36, h, y, brass, q); xring(x1 + 2, 2.4, r * 0.62, h, y, brass, q);
    for (const x of o.straps || [x0 + 13, x1 - 13]) { xring(x - 2.2, 4.4, r + 0.9, h, y, o.strap || orange, q); L.box(5.2 * k, 0.07, 4 * k, bright, x * k, h + (r + 0.8) * k, (y + (o.bs ?? 0)) * k, O({ dirt: 0, ...q })); }
  }
  // a frame of its own at (x, y), its +x turned a degrees (to the robot's right): for parts made along x (parent: lay(...))
  const lay = (x, y, a = 90) => L.group(x * k, 0, y * k, -a * Math.PI / 180, G);
  // a lamp clamped to the deck (its foot at height hy), looking along +x, its cable taped back
  function clipLamp(x, h, y, r, yaw, hy = 1.06) {
    const s = Math.sign(y); L.box(12 * k, 0.12, 9 * k, orange, (x - 8) * k, hy, y * k, O({ dirt: 0 })); disc(x - 8, y, 3, hy + 0.1, 0.1, bright); tube([[x - 8, hy + 0.05, y], [x - 9, h - 0.06, y]], 2.2, steel);
    lamp(x, h, y, r, { yaw, pitch: -9, body: E(M.plain('#4a5359', 0.42, 0.4), 0.6), rim: orange, len: 1.45 });
    hose([[x - r * 1.4, h, y], [x - r * 2.1, h + 0.05, y - s * 1], [x - r * 2.8, hy + 0.16, y - s * 6], [x - r * 3.4, hy + 0.08, y - s * 2]], 1.5, rubber, { rib: 2, amp: 0.1 });
  }
  // a gun's concertina boot: from x0 (radius r0) to x1 (r1) about the x axis at height h, n folds; an orange clamp at each end
  function boot(x0, x1, r0, r1, h, y = 0, o = {}) {
    const p = [], n = o.n ?? 7, a = o.amp ?? 2.4, q = o.parent ? { parent: o.parent } : {}; for (let i = 0; i <= n * 8; i++) { const t = i / (n * 8); p.push([x0 + (x1 - x0) * t, r0 + (r1 - r0) * t + a * (Math.abs(Math.sin(t * n * Math.PI)) - 0.5)]); }
    xturn(p, h, y, rubber, q); const w = o.w ?? 4; if (w) { xring(x0 - w / 2, w, r0 + 0.8 * a, h, y, orange, q); xring(x1 - w / 2, w, r1 + 0.46 * a, h, y, orange, q); }
  }
  // a clear sleeve round a gun, x0..x1; and the rubber cap over its muzzle at x, r wide, its lit mouth `lit` (null: none)
  function sleeve(x0, x1, r, h, y = 0, o = {}) { const g = new THREE.CylinderGeometry(r * k, r * k, (x1 - x0) * k, 32, 1, true); g.rotateZ(Math.PI / 2); const m = new THREE.Mesh(g, glassM(o.tint || '#9fe0e4', { a: o.a ?? 0.04, hl: o.hl ?? 0.5 })); m.position.set((x0 + x1) / 2 * k, h, y * k); m.renderOrder = 6; G.add(m); return m; }
  function cap(x, r, h, y, lit) { const q = r / 13; xturn([[x, 11.5 * q], [x + 2 * q, 13 * q], [x + 10 * q, 13 * q], [x + 16 * q, 12 * q], [x + 20 * q, 9.5 * q], [x + 18 * q, 7 * q]], h, y, rubber); xring(x + 2 * q, 4 * q, 13.8 * q, h, y, orange); if (lit) xturn([[x + 18 * q, 8 * q], [x + 21 * q, 6.5 * q], [x + 23 * q, 0]], h, y, lit, { cast: false }); }
  // bellows spreading round a turret's outline P (px points): folds [grown by, height], an orange band under them and one over; r a fold's radius
  function bellows(P, corner, folds, lo, hi, o = {}) { const ro = smooth(P, corner, 200), r = o.r ?? 2.5; for (const [d, h] of folds) roll(grow(ro, d), r, h, rubber); if (lo) band(grow(ro, lo[0]), grow(ro, lo[0] - 3.4), lo[1], 0.09, orange); if (hi) band(grow(ro, hi[0]), grow(ro, hi[0] - 4.3), hi[1], 0.09, orange); }
  // a clear dome over something on the deck, r wide, h high, its foot at y0 in an orange ring
  function bell(x, y, r, y0, h, o = {}) { const g = new THREE.SphereGeometry(r * k, 48, 24, 0, Math.PI * 2, 0, Math.PI / 2); g.scale(1, h / (r * k), 1); const m = new THREE.Mesh(g, glassM(o.tint || '#a6e6ea', { a: o.a ?? 0.03, hl: o.hl ?? 0.6 })); m.position.set(x * k, y0, y * k); m.renderOrder = 6; G.add(m); L.hoop((r + 1) * k, (o.w ?? 2.2) * k, orange, x * k, y0 + 0.03, y * k, O()); return m; }
  const ring = (n, r, cx = 0, cy = 0, a = 0.5) => Array.from({ length: n }, (_, i) => { const t = (i + a) * Math.PI * 2 / n; return [cx + Math.cos(t) * r, cy + Math.sin(t) * r]; }); // a regular outline
  // ================================================================================================ light
  function waterEnv() { // what the metal mirrors: dark water, a pale patch overhead, two soft lights to the sides
    const s = new THREE.Scene(), m = new THREE.ShaderMaterial({ side: THREE.BackSide, vertexShader: 'varying vec3 d; void main(){ d=normalize(position); gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }',
      fragmentShader: `varying vec3 d; float b(vec3 a,float w,float s){ return smoothstep(w,s,dot(normalize(d),normalize(a))); }
        void main(){ float u=normalize(d).y; vec3 c=mix(vec3(.05,.05,.045),vec3(.02,.05,.065),smoothstep(-.6,.1,u)); c+=vec3(.12,.3,.36)*smoothstep(.2,1.,u);
        c+=vec3(1.3,2.1,2.3)*b(vec3(-.7,.8,-.55),.93,.97); c+=vec3(.5,1.1,1.2)*b(vec3(.8,.5,.75),.9,.96); c+=vec3(1.2,1.3,1.2)*b(vec3(1.,.35,-.1),.94,.98); c+=vec3(.2,.55,.65)*b(vec3(-.9,.15,.6),.86,.95); gl_FragColor=vec4(c,1.); }` });
    s.add(new THREE.Mesh(new THREE.SphereGeometry(10, 48, 32), m)); const p = new THREE.PMREMGenerator(L.getRenderer()); return p.fromScene(s, 0.02).texture;
  }
  function light(hex, i, pos, shadow) { const l = new THREE.DirectionalLight(hex, i); l.position.set(...pos); if (shadow) { l.castShadow = true; l.shadow.mapSize.set(2048, 2048); const c = l.shadow.camera; c.left = c.bottom = -8; c.right = c.top = 8; c.near = 1; c.far = 60; l.shadow.bias = -0.0005; l.shadow.normalBias = 0.02; l.shadow.radius = 4; } L.getScene().add(l, l.target); return l; }
  /**
   * Its light, last of all. 'sea': the deep's own (render with tod=night): a cool key from up left, a teal rim from below right,
   * its lamps shining on its own nose. 'dome': under a Pressure Dome's lamps, the same key gone warm and stronger, no teal.
   */
  function finish(kind = 'sea') {
    const sc = L.getScene(); sc.environment = waterEnv();
    if (kind === 'dome') { light('#fff0d6', 3.4, [-9, 10, -9], true); light('#ffd9a4', 1.6, [9, 3.6, 10]); light('#e8d2b0', 0.8, [-14, 3, 2]); sc.add(new THREE.HemisphereLight('#f0dcc0', '#4a3e2e', 1.7)); }
    else { light('#e2f1ef', 2.0, [-9, 10, -9], true); light('#35b9c8', 1.7, [9, 3.2, 10]); light('#5fd0e0', 0.6, [-14, 3, 2]); sc.add(new THREE.HemisphereLight('#7fb0ba', '#1c2a2c', 0.8)); }
    for (const l of lamps) L.pointLight('#d6fff2', 3.2 * l.k * (kind === 'dome' ? 0.35 : 1), l.p.x + 0.35, l.p.y + 0.5, l.p.z, 3.2);
    reflect(); if (R.part !== 'robot') R.finish();
  }
  // each material mirrors the water as strongly as it says (userData.e)
  function reflect() { const seen = new Set(); L.getRoot().traverse(o => { if (o.isMesh && !seen.has(o.material) && o.material.envMapIntensity !== undefined) { seen.add(o.material); o.material.envMapIntensity = o.material.userData.glow ? 0.1 : (o.material.userData.e ?? 0.3) / ENVK; } }); }

  return { ...R, L, M, THREE, TEAM, V3, E, surf, eye, cast, castD, brass, jacket, bright, armor, top, roof, work, bedM, rubber, orange, bottle, foam, tank, tubeM, dark, black, seam, steel, gun, hubM, glow, coilS, lampM, lampS, haz, inner, visor,
    glassM, smooth, arc, grow, skin, shell, saddle, bolts, along, turn, xturn, xring, coilRing, curveOf, tube, hose, lamp, lamps, seal, seals, scanner, fittings, tracks, wheel, tail, stop,
    skirt, band, roll, buckle, tape, air, lay, clipLamp, boot, sleeve, cap, bellows, bell, ring, waterEnv, light, reflect, finish };
}
