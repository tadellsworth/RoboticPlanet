// The rest of the wildlife for b/fauna.js (ART_GUIDE Batch 61, style A "Rendered 3D"): the animals the review rated OK and
// good, modelled in the same kit and light as Batch 60. Units are the game's s (K.size * zoom); b/fauna.js grows them by G
// and sets the camera: straight down for the 'walk' and 'fly' poses (facing +x, turned in code to the heading), side on from
// a little above for 'side', 'swim', 'perch' and 'leap' (facing right, flipped in code), the near side at +z.
//   top-down walkers  alligator, lizard, turtle, crab, crawler            ?c=<kind>&pose=walk&f=0..   (walk 0..5, then still)
//   side-on walkers   fox, arcticfox, hare, snowhare, switchtail, deer, bison, gnu   ?pose=side (gait frames, then still)
//   fliers            bat, moth, sailwing, cavewing (top-down membranes; the birds are bird() in fauna.js)
//   others            goose ?pose=swim, owl|snowyowl ?pose=perch (face on), fish|dolphin ?pose=leap
export const KIN_FRAME = {
  alligator: { walk: [1.95, -0.17] }, lizard: { walk: [1.45, -0.19] }, turtle: { walk: [1.12, 0.03] }, crab: { walk: [1.15, 0.08] },
  crawler: { walk: [1.3, 0.14] },
  fox: { side: [1.4, -0.09, 0.31] }, arcticfox: { side: [1.4, -0.09, 0.31] }, hare: { side: [1.3, -0.04, 0.33] }, snowhare: { side: [1.3, -0.04, 0.33] },
  switchtail: { side: [1.35, -0.17, 0.42] }, deer: { side: [1.35, 0.0, 0.5] }, bison: { side: [1.4, 0.02, 0.4] }, gnu: { side: [1.4, 0.0, 0.44] },
  goose: { swim: [1.1, 0.0, 0.26] }, owl: { perch: [0.9, 0.0, 0.36] }, snowyowl: { perch: [0.9, 0.0, 0.36] },
  fish: { leap: [1.2, -0.1, 0.0] }, dolphin: { leap: [1.75, -0.12, 0.0] },
  bat: { fly: [1.75, -0.13] }, moth: { fly: [1.5, -0.03] }, sailwing: { fly: [2.1, -0.1] }, cavewing: { fly: [2.1, -0.1] },
};
// per kind and pose: the frame count (b/fauna.js and tools/render_fauna.sh)
export const KIN_FRAMES = {
  alligator: { walk: 9 }, lizard: { walk: 7 }, turtle: { walk: 7 }, crab: { walk: 7 }, crawler: { walk: 7 },
  fox: { side: 14 }, arcticfox: { side: 14 }, hare: { side: 7 }, snowhare: { side: 7 }, switchtail: { side: 7 },
  deer: { side: 14 }, bison: { side: 14 }, gnu: { side: 14 }, goose: { swim: 1 }, owl: { perch: 3 }, snowyowl: { perch: 3 },
  fish: { leap: 1 }, dolphin: { leap: 3 }, bat: { fly: 18 }, moth: { fly: 4 }, sailwing: { fly: 6 }, cavewing: { fly: 6 },
};

export function kin(C, POSE, F, X) {
  const { L, THREE, K, root, mat, tex } = X;
  const TAU = Math.PI * 2;
  const lin = (h) => { const c = new THREE.Color(h); return [c.r, c.g, c.b]; };
  const mix = (a, b, t) => a.map((v, i) => v + (b[i] - v) * t);
  const sst = (a, b, x) => { const t = Math.max(0, Math.min(1, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
  const vmat = (o = {}) => mat({ vertexColors: true, roughness: 0.88, ...o });
  // a body from cross-sections, coloured per vertex: col(x, a, side) -> linear rgb (side 0 the back .. 1 the belly)
  const body = (parent, st, col, o = {}) => K.loft(parent, st, vmat(o.m), { lump: o.lump ?? 0.012, na: o.na ?? 48, nx: o.nx ?? 70, col, shade: o.shade ?? ((x, s) => 1 - 0.35 * sst(0.5, 1, s)), p: o.p });
  const ell = (parent, at, r, m, o = {}) => K.seg(parent, at, r[0], r[1], r[2], m, { lump: o.lump ?? 0.01, flat: o.flat ?? 0.15, rot: o.rot });
  // a two-bone leg from hip to foot in the side plane (z kept), the knee bent toward +x (bend 1) or -x (bend -1)
  function leg(parent, hip, foot, l1, l2, bend, r, m, m2) {
    const dx = foot[0] - hip[0], dy = foot[1] - hip[1], d0 = Math.hypot(dx, dy), d = Math.min(d0, (l1 + l2) * 0.995);
    const ux = dx / d0, uy = dy / d0, a = (l1 * l1 - l2 * l2 + d * d) / (2 * d), h = Math.sqrt(Math.max(0, l1 * l1 - a * a));
    const px = -uy, py = ux, sg = Math.sign(px || 1) === Math.sign(bend) ? 1 : -1;
    const knee = [hip[0] + ux * a + px * h * sg, hip[1] + uy * a + py * h * sg, (hip[2] + foot[2]) / 2];
    const end = [hip[0] + ux * d, hip[1] + uy * d, foot[2]];
    K.limb(parent, hip, knee, r[0], r[1], m); K.limb(parent, knee, end, r[1], r[2], m2 || m);
    return { knee, end };
  }
  let sd = 31; const rnd = () => { sd = (sd * 16807) % 2147483647; return sd / 2147483647; };
  const glowM = (hex, emi, k = 0.6) => { const m = new THREE.MeshStandardMaterial({ color: hex, emissive: emi, emissiveIntensity: k, roughness: 0.5 }); m.userData.glow = emi; return m; };
  const eyeM = () => { const m = mat({ color: '#070506', roughness: 0.12, metalness: 0.1 }); m.envMapIntensity = 1.3; return m; };
  const mottle = (n, base, spots, k = 0.5, size = 6) => tex(n, (g, w, h) => { g.fillStyle = base; g.fillRect(0, 0, w, h); for (let i = 0; i < n * 2; i++) { g.fillStyle = spots[Math.floor(rnd() * spots.length)]; g.globalAlpha = k * (0.4 + 0.6 * rnd()); g.beginPath(); g.ellipse(rnd() * w, rnd() * h, size * (0.5 + rnd()), size * (0.4 + rnd() * 0.8), rnd() * 3, 0, 7); g.fill(); } g.globalAlpha = 1; });

  /* ================= top-down walkers ================= */
  // walk frames 0..5 cover one stride (the phase the code moves its legs on); the rest stand still
  const walking = F < 6, ph = (F % 6) / 6 * TAU;

  function sprawl(cfg) {
    // a low four-legged body seen from above: alligator, lizard
    const G0 = new THREE.Group(); root.add(G0);
    const wag = walking ? Math.sin(ph + 0.25) * cfg.wag : cfg.idle[F - 6] ?? 0;
    // the spine bends with the wag: lateral offset grows toward the tail
    const bendZ = (x) => (x < cfg.hipX ? wag * Math.pow((cfg.hipX - x) / (cfg.hipX - cfg.tailX), 1.6) * cfg.tailSwing : 0) + (walking ? Math.sin(ph) * 0.015 * Math.cos(x * 4) : 0);
    const st = cfg.stations.map((s) => [...s]);
    const B = K.loft(G0, st, vmat({ map: cfg.map, roughness: cfg.rough ?? 0.7 }), { lump: cfg.lump ?? 0.01, na: 56, nx: 120, p: cfg.p ?? 2.4,
      col: cfg.col, shade: (x, s) => 1 - 0.45 * sst(0.45, 1, s), bump: cfg.bump });
    // bend the loft sideways (a spine curve)
    { const pos = B.mesh.geometry.attributes.position; for (let k = 0; k < pos.count; k++) pos.setZ(k, pos.getZ(k) + bendZ(pos.getX(k))); B.mesh.geometry.computeVertexNormals();
      const uv = B.mesh.geometry.attributes.uv; const xa = st[0][0], xb = st[st.length - 1][0]; for (let k = 0; k < pos.count; k++) uv.setXY(k, (k % 57) / 56 * 2, (pos.getX(k) - xa) / (xb - xa) * cfg.uvLen); uv.needsUpdate = true; }
    // legs: splayed, a stride per the diagonal pairs
    for (const sg of [-1, 1]) for (const front of [false, true]) {
      const hipX = front ? cfg.foreX : cfg.hindX, s0 = cfg.stride * (walking ? Math.sin(ph + (front === (sg > 0) ? 0 : Math.PI)) : 0);
      const up = walking ? Math.max(0, Math.cos(ph + (front === (sg > 0) ? 0 : Math.PI))) * 0.03 : 0;
      const hip = [hipX, cfg.hipY, sg * cfg.hipZ], knee = [hipX - (front ? 0.03 : 0.07) + s0 * 0.4, cfg.hipY + 0.02 + up, sg * cfg.kneeZ], foot = [hipX + (front ? 0.05 : -0.02) + s0, 0.01 + up, sg * cfg.footZ];
      K.limb(G0, hip, knee, cfg.legR, cfg.legR * 0.8, cfg.legM); K.limb(G0, knee, foot, cfg.legR * 0.8, cfg.legR * 0.55, cfg.legM);
      for (const t of [-1, -0.33, 0.33, 1]) { const a = t * 0.55 + (front ? 0.2 : -0.1) * sg; K.limb(G0, foot, [foot[0] + Math.cos(a) * cfg.toe, 0.005, foot[2] + sg * Math.abs(Math.sin(a)) * cfg.toe * 0.8 + Math.sin(a) * 0.01], cfg.legR * 0.35, cfg.legR * 0.15, cfg.legM); }
    }
    return { G0, B, bendZ, wag };
  }

  function alligator() {
    const olive = lin('#3e4e38'), ridge = lin('#6e7a50'), dark = lin('#1e2c24'), belly = lin('#9a9470');
    const scutes = tex(512, (g, w, h) => {
      g.fillStyle = '#fff'; g.fillRect(0, 0, w, h);
      // rows of raised scutes along the back, small square scales on the flanks
      for (let y = 0; y < h; y += 14) for (let x = 0; x < w; x += 16) { const top = Math.abs(x / w - 0.5) > 0.36 || Math.abs(x / w - 0.0) < 0.08 || x / w > 0.92;
        g.fillStyle = `rgba(20,30,20,${0.35 + rnd() * 0.25})`; g.fillRect(x + (y / 14 % 2) * 8, y, 2, 13); g.fillRect(x, y, 15, 2);
        if (top) { g.fillStyle = `rgba(230,235,200,${0.15 + rnd() * 0.15})`; g.fillRect(x + 4, y + 4, 7, 5); } }
    });
    scutes.wrapS = scutes.wrapT = THREE.RepeatWrapping;
    const st = [[-1.05, 0.004, 0.006, 0.004, 0.035], [-0.85, 0.022, 0.03, 0.015, 0.04], [-0.6, 0.045, 0.05, 0.025, 0.05], [-0.4, 0.09, 0.07, 0.035, 0.06],
      [-0.22, 0.17, 0.085, 0.045, 0.07], [0.0, 0.19, 0.09, 0.05, 0.07], [0.17, 0.16, 0.08, 0.045, 0.07], [0.27, 0.1, 0.06, 0.035, 0.065],
      [0.35, 0.115, 0.055, 0.03, 0.06], [0.46, 0.095, 0.04, 0.025, 0.055], [0.58, 0.08, 0.03, 0.02, 0.045], [0.67, 0.065, 0.022, 0.016, 0.04], [0.71, 0.02, 0.01, 0.01, 0.038]];
    const col = (x, a, s) => { const c = mix(mix(ridge, olive, sst(0.0, 0.25, s)), belly, sst(0.6, 0.85, s)); const dk = x < -0.4 ? 0.25 * sst(-0.4, -1, x) : 0; return mix(c, dark, dk + 0.25 * sst(0.25, 0.45, s) * (1 - sst(0.55, 0.7, s))); };
    const legM = vmat({ color: '#4e5c42' });
    const R = sprawl({ stations: st, col, map: scutes, uvLen: 14, rough: 0.55, wag: 0.23, idle: [-0.075, 0, 0.075], hipX: -0.24, tailX: -1.05, tailSwing: 1.3,
      foreX: 0.17, hindX: -0.24, hipY: 0.05, hipZ: 0.13, kneeZ: 0.22, footZ: 0.27, stride: 0.085, legR: 0.036, legM, toe: 0.06,
      bump: (x, a) => { const c = Math.cos(a); return x < 0.3 && c > 0.6 ? 0.06 * Math.max(0, Math.sin(x * 60)) * (Math.abs(Math.sin(a)) < 0.35 ? 1 : 0.3) : 0; } });
    // the raised scutes along the tail's top: two rows of little ridges
    const sm = vmat({ color: '#6e7a58', roughness: 0.6 });
    for (let k = 0; k < 16; k++) { const x = -0.3 - k * 0.045, sp = Math.max(0.006, 0.035 - k * 0.002); for (const sg of (k < 9 ? [-1, 1] : [0])) {
      const s = R.B.at(x); if (!s.w) continue; ell(R.G0, [x, s.cy + s.h * 0.95, (k < 9 ? sg * sp : 0) + R.bendZ(x)], [0.016, 0.018, 0.01], sm); } }
    // eyes and nostrils raised on the skull
    const em = mat({ color: '#a09050', roughness: 0.3 });
    for (const sg of [-1, 1]) { ell(R.G0, [0.36, 0.115, sg * 0.072], [0.04, 0.03, 0.03], vmat({ color: '#66765a' })); L.sphere(0.018, em, 0.375, 0.135, sg * 0.074, { parent: R.G0 }); L.sphere(0.009, eyeM(), 0.383, 0.142, sg * 0.074, { parent: R.G0 }); ell(R.G0, [0.66, 0.085, sg * 0.02], [0.018, 0.012, 0.012], vmat({ color: '#3a4a3a' })); }
  }

  function lizard() {
    const sand = lin('#b88c58'), cream = lin('#e2c898'), scale = lin('#5a3418');
    const spots = tex(256, (g, w, h) => { g.fillStyle = '#fff'; g.fillRect(0, 0, w, h); for (let i = 0; i < 260; i++) { g.fillStyle = rnd() < 0.6 ? 'rgba(90,55,30,0.55)' : 'rgba(255,240,210,0.5)'; g.beginPath(); g.ellipse(rnd() * w, rnd() * h, 3 + rnd() * 4, 2 + rnd() * 3, 0, 0, 7); g.fill(); }
      g.strokeStyle = 'rgba(60,40,20,0.12)'; for (let y = 0; y < h; y += 4) { g.beginPath(); g.moveTo(0, y); g.lineTo(w, y); g.stroke(); } });
    spots.wrapS = spots.wrapT = THREE.RepeatWrapping;
    const st = [[-0.87, 0.003, 0.004, 0.003, 0.03], [-0.6, 0.02, 0.022, 0.012, 0.035], [-0.38, 0.04, 0.035, 0.02, 0.04], [-0.24, 0.1, 0.055, 0.025, 0.045],
      [-0.05, 0.14, 0.065, 0.03, 0.05], [0.12, 0.12, 0.06, 0.028, 0.05], [0.2, 0.075, 0.05, 0.025, 0.05], [0.31, 0.09, 0.05, 0.025, 0.05], [0.42, 0.06, 0.035, 0.02, 0.045], [0.49, 0.012, 0.01, 0.01, 0.04]];
    const col = (x, a, s) => mix(mix(mix(mix(sand, scale, 0.2), sand, sst(0.1, 0.3, s)), cream, sst(0.5, 0.8, s)), scale, 0.85 * sst(-0.25, -0.5, x));
    const legM = vmat({ color: '#6a4424' });
    const R = sprawl({ stations: st, col, map: spots, uvLen: 6, rough: 0.6, wag: 0.2, idle: [0.028], hipX: -0.2, tailX: -0.87, tailSwing: 1.4,
      foreX: 0.165, hindX: -0.19, hipY: 0.04, hipZ: 0.08, kneeZ: 0.18, footZ: 0.245, stride: 0.1, legR: 0.024, legM, toe: 0.05 });
    // a dark stripe along the spine
    const sm = vmat({ color: '#7a5634', roughness: 0.6 });
    for (let k = 0; k < 9; k++) { const x = -0.25 + k * 0.055, s = R.B.at(x); ell(R.G0, [x, s.cy + s.h * 0.9, R.bendZ(x)], [0.022, 0.008, 0.012], sm); }
    for (const sg of [-1, 1]) L.sphere(0.016, eyeM(), 0.34, 0.085, sg * 0.045, { parent: R.G0 });
  }

  function turtle() {
    const G0 = new THREE.Group(); root.add(G0);
    const skin = vmat({ color: '#4e5a3a', roughness: 0.7 });
    // legs: four splayed paddles with claws
    for (const sg of [-1, 1]) for (const front of [false, true]) {
      const hip = front ? 0.2 : -0.21, st = walking ? Math.sin(ph) * 0.12 * sg * (front ? 1 : -1) : 0, up = walking ? Math.max(0, Math.cos(ph) * sg * (front ? 1 : -1)) * 0.03 : 0;
      const foot = [hip + st + (front ? 0.08 : -0.06), 0.02 + up, sg * (front ? 0.3 : 0.29)];
      K.limb(G0, [hip, 0.06, sg * 0.12], foot, 0.05, 0.04, skin);
      ell(G0, foot, [0.07, 0.022, 0.045], skin, { rot: [0, -sg * 0.38, 0] });
      for (const j of [-1, 0, 1]) K.cone(G0, [foot[0] + 0.05, foot[1], foot[2] + j * 0.02], [1, -0.1, j * 0.4 * sg], 0.04, 0.008, mat({ color: '#c8c09a', roughness: 0.4 }));
    }
    // head and striped neck, looking round a little when still
    const look = walking ? 0 : 0.06;
    const neck = vmat({ color: '#5a6a44', roughness: 0.65 });
    const stripeTex = tex(256, (g, w, h) => { g.fillStyle = '#6a7a4c'; g.fillRect(0, 0, w, h); g.fillStyle = '#e2cf86'; for (let k = 0; k < 6; k++) g.fillRect(0, h * (0.08 + k * 0.16), w, h * 0.04); });
    K.tube(G0, [[0.2, 0.07, 0], [0.33, 0.08, look * 0.5], [0.44, 0.09, look]], (t) => 0.055 - t * 0.012, mat({ map: stripeTex, roughness: 0.65 }));
    ell(G0, [0.46, 0.095, look], [0.085, 0.055, 0.062], mat({ map: stripeTex, roughness: 0.55 }));
    for (const sg of [-1, 1]) L.sphere(0.014, eyeM(), 0.49, 0.125, look + sg * 0.04, { parent: G0 });
    ell(G0, [-0.33, 0.04, 0], [0.09, 0.025, 0.035], neck); // the tail
    // the plastron rim and the domed carapace with its scutes
    ell(G0, [-0.02, 0.06, 0], [0.36, 0.04, 0.27], vmat({ color: '#8a7e52', roughness: 0.6 }));
    const shellTex = tex(512, (g, w, h) => {
      g.fillStyle = '#4e5a36'; g.fillRect(0, 0, w, h);
      // seen from above (u along the body, tail to head; v across): marginals round the rim, four costals a side, five
      // vertebrals down the middle
      const sc = (cx, cy, rx, ry) => { const gr = g.createRadialGradient(cx, cy, 2, cx, cy, Math.max(rx, ry)); gr.addColorStop(0, '#8a8450'); gr.addColorStop(0.6, '#56643a'); gr.addColorStop(1, '#3a4628'); g.fillStyle = gr; g.beginPath(); g.ellipse(cx, cy, rx, ry, 0, 0, 7); g.fill(); g.strokeStyle = 'rgba(40,46,30,0.9)'; g.lineWidth = 5; g.stroke();
        g.strokeStyle = 'rgba(200,190,130,0.35)'; g.lineWidth = 2; for (let r = 0.4; r < 1; r += 0.25) { g.beginPath(); g.ellipse(cx, cy, rx * r, ry * r, 0, 0, 7); g.stroke(); } };
      for (let k = 0; k < 24; k++) { const a = k / 24 * TAU; g.fillStyle = k % 2 ? '#56633e' : '#5e6c42'; g.beginPath(); g.moveTo(w / 2, h / 2); g.arc(w / 2, h / 2, w * 0.5, a, a + TAU / 24); g.fill(); g.strokeStyle = 'rgba(30,36,20,0.9)'; g.lineWidth = 3; g.stroke(); }
      g.fillStyle = '#4e5a36'; g.beginPath(); g.ellipse(w / 2, h / 2, w * 0.43, h * 0.43, 0, 0, 7); g.fill();
      for (let k = 0; k < 4; k++) for (const sg of [-1, 1]) sc(w * (0.2 + k * 0.2), h * (0.5 + sg * 0.25), w * 0.1, h * 0.14);
      for (let k = 0; k < 5; k++) sc(w * (0.14 + k * 0.18), h * 0.5, w * 0.085, h * 0.11);
    });
    // a half sphere, u round the rim (tail to head on both sides), v from the top down
    const geo = new THREE.SphereGeometry(1, 64, 24, 0, TAU, 0, Math.PI / 2); geo.scale(0.345, 0.16, 0.25);
    const uv = geo.attributes.uv, pos = geo.attributes.position;
    for (let k = 0; k < pos.count; k++) { const x = pos.getX(k) / 0.345, z = pos.getZ(k) / 0.25, y = pos.getY(k) / 0.16; uv.setXY(k, x * 0.5 + 0.5, z * 0.5 + 0.5); }
    const shell = L.mesh(geo, mat({ map: shellTex, roughness: 0.45 }), -0.025, 0.07, 0, { parent: G0 }); shell.castShadow = true;
  }

  function crab() {
    const G0 = new THREE.Group(); root.add(G0);
    const shellM = vmat({ color: '#a8281c', roughness: 0.38 }), legM = vmat({ color: '#6e1e16', roughness: 0.45 }), hiM = vmat({ color: '#d05a3a', roughness: 0.4 });
    shellM.envMapIntensity = 0.8;
    // legs: four a side, jointed, the tips on the sand; they ripple in turn as it scuttles
    for (const sg of [-1, 1]) for (let k = 0; k < 4; k++) {
      const strand = walking ? Math.sin(ph + k * 1.59 + (sg > 0 ? Math.PI : 0)) : 0, up = walking ? Math.max(0, Math.cos(ph + k * 1.59 + (sg > 0 ? Math.PI : 0))) * 0.03 : 0;
      const root0 = 0.08 - k * 0.1, sweep = (1.4 - k) * 0.08;
      const hip = [root0, 0.06, sg * 0.18], knee = [root0 + sweep + 0.06 * strand, 0.16 + up, sg * 0.36], foot = [root0 + sweep - 0.03 + 0.1 * strand, 0.0 + up, sg * (0.49 - k * 0.015 + strand * 0.03)];
      K.limb(G0, hip, knee, 0.03, 0.025, legM); K.limb(G0, knee, foot, 0.024, 0.008, legM); L.sphere(0.026, hiM, ...knee, { parent: G0 });
    }
    // claws: arms forward, pincers, one a little bigger
    for (const sg of [-1, 1]) {
      const fl = sg > 0 ? 1.1 : 0.92, sway = walking ? Math.sin(ph * 0.55 + sg) * 0.1 : 0;
      const sh = [0.1, 0.07, sg * 0.18], el = [0.2, 0.12, sg * 0.36], wr = [0.29 + sway * 0.3, 0.09, sg * 0.32];
      K.limb(G0, sh, el, 0.04, 0.035, legM); K.limb(G0, el, wr, 0.035, 0.045, shellM);
      const cl = new THREE.Group(); cl.position.set(...wr); cl.rotation.y = -sg * (0.3 - sway); cl.scale.setScalar(fl); G0.add(cl);
      ell(cl, [0.06, 0.0, 0], [0.1, 0.055, 0.065], shellM);
      K.cone(cl, [0.12, 0.0, sg * 0.03], [1, 0, sg * 0.25], 0.1, 0.03, hiM); K.cone(cl, [0.12, -0.01, -sg * 0.02], [1, 0, -sg * 0.15], 0.08, 0.022, shellM);
    }
    // carapace: wide, a little ridged, eyes on stalks
    const cTex = tex(256, (g, w, h) => { const gr = g.createLinearGradient(0, 0, 0, h); gr.addColorStop(0, '#d8603a'); gr.addColorStop(0.45, '#a82a1e'); gr.addColorStop(1, '#5a1a14'); g.fillStyle = gr; g.fillRect(0, 0, w, h); for (let i = 0; i < 300; i++) { g.fillStyle = `rgba(${rnd() < 0.5 ? '255,200,160' : '80,20,10'},${0.1 + rnd() * 0.2})`; g.beginPath(); g.arc(rnd() * w, rnd() * h, 1 + rnd() * 3, 0, 7); g.fill(); } });
    const cm = mat({ map: cTex, roughness: 0.35 }); cm.envMapIntensity = 0.8;
    const geo = new THREE.SphereGeometry(1, 48, 24); geo.scale(0.235, 0.1, 0.31);
    { const p = geo.attributes.position; for (let k = 0; k < p.count; k++) { const x = p.getX(k), z = p.getZ(k); if (p.getY(k) < 0) p.setY(k, p.getY(k) * 0.4); p.setX(k, x - 0.03 * Math.pow(z / 0.31, 2) + (x > 0 ? 0.02 * (1 - Math.pow(z / 0.31, 2)) : 0)); } geo.computeVertexNormals(); }
    const c = L.mesh(geo, cm, -0.01, 0.1, 0, { parent: G0 }); c.castShadow = true;
    for (const sg of [-1, 1]) { K.limb(G0, [0.17, 0.13, sg * 0.12], [0.25, 0.19, sg * 0.15], 0.012, 0.01, legM); L.sphere(0.022, eyeM(), 0.255, 0.2, sg * 0.15, { parent: G0 }); }
  }

  function crawler() {
    const G0 = new THREE.Group(); root.add(G0);
    const shell = '#8a7a90', ridge = '#c8bcc6', shade = '#3e3046';
    const legM = mat({ color: '#8a84c4', roughness: 0.5 });
    const plateTex = tex(256, (g, w, h) => { const gr = g.createLinearGradient(0, 0, 0, h); gr.addColorStop(0, ridge); gr.addColorStop(0.35, shell); gr.addColorStop(1, shade); g.fillStyle = gr; g.fillRect(0, 0, w, h);
      g.strokeStyle = 'rgba(255,250,255,0.5)'; g.lineWidth = 4; g.beginPath(); g.moveTo(0, 4); g.lineTo(w, 4); g.stroke(); for (let i = 0; i < 200; i++) { g.fillStyle = `rgba(${rnd() < 0.5 ? '255,240,255' : '40,30,50'},${0.08 + rnd() * 0.1})`; g.fillRect(rnd() * w, rnd() * h, 2, 2); } });
    const pm = mat({ color: '#a8a8ec', roughness: 0.4 }); // (bluer than the code's lilac: the warm sun turns it) pm.envMapIntensity = 1.4; // (after the room reflections are turned down, below)
    const ripple = (k) => (walking ? Math.sin(ph - k * 0.97) * 0.04 : 0.0);
    for (let k = 0; k < 7; k++) {
      const x = 0.244 - k * 0.108, z = ripple(k), wd = 0.115 - k * 0.007;
      // a domed plate overlapping the one behind
      const geo = new THREE.SphereGeometry(1, 32, 16, 0, TAU, 0, Math.PI / 2); geo.scale(0.085, 0.075 - k * 0.003, wd);
      { const uv = geo.attributes.uv, p = geo.attributes.position; for (let i = 0; i < p.count; i++) uv.setXY(i, uv.getX(i), 1 - p.getY(i) / 0.075); }
      const m = L.mesh(geo, pm, x, 0.035, z, { parent: G0 }); m.rotation.z = -0.12; m.castShadow = true;
      for (const sg of [-1, 1]) {
        const step = walking ? Math.sin(ph - k * 1.07 + (sg > 0 ? Math.PI : 0)) * 0.07 : 0, reach = 0.251 - k * 0.012, up = walking ? Math.max(0, Math.cos(ph - k * 1.07 + (sg > 0 ? Math.PI : 0))) * 0.03 : 0;
        const hip = [x, 0.03, z + sg * 0.05], knee = [x + 0.02 + step * 0.5, 0.09 + up, z + sg * reach * 0.62], foot = [x - 0.06 + step, 0.0 + up, z + sg * reach];
        K.limb(G0, hip, knee, 0.016, 0.012, legM); K.limb(G0, knee, foot, 0.012, 0.004, legM);
      }
    }
    // the blind head and its long feelers
    ell(G0, [0.34, 0.035, 0], [0.1, 0.055, 0.1], mat({ color: '#c4c0ec', roughness: 0.4 }));
    const fm = mat({ color: ridge, roughness: 0.5 });
    for (const sg of [-1, 1]) { const yaw = walking ? 0.03 * Math.sin(ph + sg) : 0.03 * sg; K.tube(G0, [[0.4, 0.05, sg * 0.04], [0.52, 0.07, sg * 0.07], [0.62, 0.06, sg * (0.18 + yaw)], [0.75, 0.04, sg * (0.21 + yaw)]], (t) => 0.012 * (1 - t * 0.7), fm); }
  }

  /* ================= side-on walkers (+z the near side) ================= */
  const gaitN = 6; // gait frames: walk 0..5, run 6..11, then stand, sniff/graze

  function foxRig(arctic) {
    const run = F >= 6 && F < 12, mv = F < 12, ph2 = (F % 6) / 6 * TAU, sniff = F === 13;
    const coat = lin(arctic ? '#e2e2de' : '#c0602c'), back = lin(arctic ? '#f4f3ed' : '#b04a1e'), cream = lin(arctic ? '#ffffff' : '#f2e6d6'), dark = lin(arctic ? '#b7b6bd' : '#2a1a10');
    const gait = mv ? Math.sin(ph2) : 0, bob = run ? Math.cos(ph2 * 2) * 0.025 : 0;
    const G0 = new THREE.Group(); root.add(G0);
    const Bd = new THREE.Group(); G0.add(Bd); Bd.position.y = -bob * 0.5;
    const col = (x, a, s) => { const c = mix(mix(back, coat, sst(0.05, 0.3, s)), cream, sst(0.6, 0.85, s) * (x > 0.05 ? 1 : 0.6)); return c; };
    const st = [[-0.34, 0.03, 0.05, 0.05, 0.29], [-0.29, 0.09, 0.09, 0.085, 0.285], [-0.2, 0.09, 0.085, 0.08, 0.285], [-0.05, 0.085, 0.075, 0.075, 0.285], [0.08, 0.1, 0.09, 0.11, 0.29], [0.19, 0.1, 0.1, 0.115, 0.305], [0.27, 0.06, 0.08, 0.08, 0.325]];
    const B = body(Bd, st, col); K.furShells(B, B.mesh.material, { n: 3, len: 0.018, comb: 0.6, scale: 9, tip: 0.2 });
    // legs: diagonal pairs; near legs at +z; dark stockings on the red fox
    const legM = vmat({ color: arctic ? '#d8d6d6' : '#6a3a1e' }), pawM = vmat({ color: arctic ? '#c9c7cb' : '#2a1a10' });
    for (const far of [true, false]) for (const fore of [false, true]) {
      const top = fore ? 0.16 : -0.235, step = gait * (fore === far ? -1 : 1) * (run ? 0.17 : 0.083);
      const lift = mv ? Math.max(0, Math.cos(ph2 + (fore === far ? Math.PI : 0))) * (run ? 0.06 : 0.035) : 0;
      const z = far ? -0.055 : 0.055, hip = [top, 0.25 - bob, z], foot = [top + step + 0.01, 0.018 + lift, z];
      // the thigh drawn into the body, then the slender lower leg; the paw
      const r = leg(Bd, hip, foot, fore ? 0.12 : 0.13, fore ? 0.14 : 0.15, fore ? -1 : -1, [fore ? 0.035 : 0.05, fore ? 0.02 : 0.024, 0.014], legM, pawM);
      if (!fore) ell(Bd, [top - 0.02, 0.23 - bob, z * 0.7], [0.075, 0.07, 0.045], B.mesh.material);
      ell(Bd, [r.end[0] + 0.018, r.end[1] - 0.003, z], [0.026, 0.014, 0.02], pawM);
    }
    // neck and head
    const hy = sniff ? 0.25 : 0.36, hx = 0.31;
    K.tube(Bd, [[0.16, 0.3, 0], [0.24, 0.33, 0], [hx - 0.01, hy, 0]], (t) => 0.07 - t * 0.02, B.mesh.material);
    const H = new THREE.Group(); H.position.set(hx, hy, 0); H.rotation.z = sniff ? -0.35 : 0.04; H.scale.setScalar(1.25); Bd.add(H);
    const nose = arctic ? 0.13 : 0.19;
    const hcol = (x, a, s) => mix(back, cream, sst(0.45, 0.75, s) * sst(-0.02, 0.04, x));
    body(H, [[-0.08, 0.02, 0.02, 0.02, 0.0], [-0.05, 0.06, 0.06, 0.05, 0.0], [0.02, 0.06, 0.055, 0.045, 0.0], [nose * 0.55, 0.035, 0.03, 0.025, -0.02], [nose, 0.012, 0.012, 0.01, -0.03]], hcol);
    for (const sg of [-1, 1]) {
      K.cone(H, [-0.03, 0.04, sg * 0.035], [-0.25, 1, sg * 0.25], arctic ? 0.08 : 0.12, arctic ? 0.035 : 0.04, vmat({ color: arctic ? '#ecebe6' : '#a8481e' }));
      L.sphere(0.011, eyeM(), 0.04, 0.02, sg * 0.04, { parent: H });
    }
    L.sphere(0.014, eyeM(), nose, -0.025, 0, { parent: H });
    // the brush: full, low, the tip white
    const sway = run ? 0.0 : 0.04;
    const tcol = vmat({ color: arctic ? '#ecebe8' : '#c96a34' });
    const tc = [[-0.29, 0.29, 0], [-0.42, 0.26 + (run ? 0.03 : 0), sway], [-0.56, 0.2 + (run ? 0.06 : 0), sway], [-0.72, 0.17 + (run ? 0.1 : -0.02), sway * 0.6]];
    const tm = K.tube(Bd, tc, (t) => (0.025 + 0.055 * Math.sin(Math.PI * Math.min(1, t * 1.15))) * (t > 0.9 ? Math.max(0.3, 1 - (t - 0.9) * 6) : 1), tcol, { n: 40 });
    // the white tip, in the tube's own vertex colours
    { const c = tm.geometry.attributes.color, uv = tm.geometry.attributes.uv, tip = lin('#f2eee6'), base = lin(arctic ? '#e8e8e4' : '#d27a42'); for (let k = 0; k < c.count; k++) { const v = uv.getY(k), w = sst(0.78, 0.84, v); c.setXYZ(k, ...mix(base, tip, w)); } tcol.color.set('#ffffff'); }
  }

  function hareRig(snow) {
    const mv = F < 6, ph2 = (F % 6) / 6 * Math.PI, gather = mv ? 0.5 + 0.5 * Math.cos(ph2 * 2) : 1, reach = 1 - gather;
    const coat = lin(snow ? '#f4eee2' : '#9c7c5e'), pale = lin(snow ? '#ffffff' : '#e5c9a3'), dk = lin(snow ? '#e1dddd' : '#7a5e46');
    const G0 = new THREE.Group(); root.add(G0);
    const col = (x, a, s) => mix(mix(dk, coat, sst(0.05, 0.3, s)), pale, sst(0.55, 0.85, s));
    // the body stretches out in the bound and gathers into a ball in the crouch
    const L0 = 0.28 + reach * 0.12, cy = 0.2 + reach * 0.04, tilt = reach * 0.1 - gather * 0.15;
    const Bd = new THREE.Group(); Bd.position.set(-0.05, cy, 0); Bd.rotation.z = tilt; G0.add(Bd);
    const B = body(Bd, [[-L0, 0.03, 0.04, 0.04, 0.0], [-L0 * 0.75, 0.12, 0.13, 0.11, 0.0], [-L0 * 0.2, 0.12, 0.12, 0.1, 0.0], [L0 * 0.45, 0.1, 0.1, 0.09, 0.01], [L0 * 0.8, 0.07, 0.07, 0.07, 0.03], [L0, 0.025, 0.025, 0.025, 0.04]], col);
    K.furShells(B, B.mesh.material, { n: 3, len: 0.016, comb: 0.6, scale: 9, tip: 0.2 });
    ell(Bd, [-L0 - 0.015, 0.03, 0], [0.04, 0.04, 0.035], vmat({ color: '#ffffff' })); // the scut
    const legM = vmat({ color: snow ? '#ece8e2' : '#94704e' });
    for (const far of [true, false]) {
      const z = far ? -0.06 : 0.06;
      // hind: a long foot; folded under the haunch in the crouch, thrown out behind in the bound
      const hip = [-0.2 - reach * 0.05, 0.17 + reach * 0.03, z], foot = [-0.27 - reach * 0.3, 0.03 + reach * 0.03, z];
      const hr = leg(G0, hip, foot, 0.12, 0.14, -1, [0.065, 0.035, 0.022], legM);
      K.limb(G0, hr.end, [hr.end[0] + 0.13 - reach * 0.22, hr.end[1] - 0.01 + reach * 0.02, z], 0.024, 0.016, legM);
      // fore: short, under the chest; reaching ahead in the bound
      const sh = [0.13, 0.16 + reach * 0.03, z * 0.8], fp = [0.18 + reach * 0.26, 0.02 + reach * 0.05, z * 0.8];
      leg(G0, sh, fp, 0.08, 0.09, 1, [0.035, 0.022, 0.016], legM);
    }
    // head and long ears, laid back as it runs
    const H = new THREE.Group(); H.position.set(0.19 + reach * 0.1, 0.3 - reach * 0.07, 0); H.scale.setScalar(1.2); G0.add(H);
    body(H, [[-0.07, 0.02, 0.02, 0.02, 0], [-0.04, 0.055, 0.06, 0.05, 0], [0.04, 0.05, 0.05, 0.04, -0.01], [0.09, 0.03, 0.03, 0.025, -0.02], [0.11, 0.01, 0.01, 0.01, -0.025]], (x, a, s) => mix(coat, pale, sst(0.5, 0.8, s)));
    const tuck = mv ? 0.57 + reach * 0.58 : 0.12;
    const earTex = tex(128, (g, w, h) => { g.fillStyle = snow ? '#eeeae4' : '#9c7656'; g.fillRect(0, 0, w, h); g.fillStyle = snow ? '#d8b4b4' : '#c39783'; g.beginPath(); g.ellipse(w / 2, h * 0.55, w * 0.25, h * 0.35, 0, 0, 7); g.fill(); g.fillStyle = snow ? '#3a3632' : '#3a2c24'; g.fillRect(0, 0, w, h * 0.12); });
    for (const sg of [-1, 1]) {
      const E = new THREE.Group(); E.position.set(-0.03, 0.04, sg * 0.025); E.rotation.z = tuck - 0.1 + (sg < 0 ? 0.05 : 0); E.rotation.x = -sg * 0.12; H.add(E);
      const g = new THREE.SphereGeometry(1, 20, 12); g.scale(0.028, 0.15, 0.012); g.translate(0, 0.13, 0);
      L.mesh(g, mat({ map: earTex, roughness: 0.8 }), 0, 0, 0, { parent: E }).rotation.z = 0.0;
      L.sphere(0.011, eyeM(), 0.035, 0.02, sg * 0.04, { parent: H });
    }
  }

  function switchtail() {
    const mv = F < 6, ph2 = (F % 6) / 6 * TAU, stride = mv ? Math.sin(ph2) : 0, bob = mv ? Math.cos(ph2 * 2) * 0.025 : 0;
    const shell = lin('#55536e'), hi = lin('#8e7c98'), shade = lin('#2c2838');
    const G0 = new THREE.Group(); root.add(G0); G0.position.y = -bob * 0.5;
    const col = (x, a, s) => mix(mix(hi, shell, sst(0.0, 0.3, s)), shade, sst(0.45, 0.9, s));
    const B = body(G0, [[-0.36, 0.02, 0.03, 0.03, 0.36], [-0.28, 0.08, 0.07, 0.06, 0.37], [-0.1, 0.11, 0.09, 0.08, 0.38], [0.08, 0.1, 0.08, 0.07, 0.4], [0.18, 0.06, 0.05, 0.05, 0.44], [0.24, 0.05, 0.045, 0.04, 0.48]], col, { m: { roughness: 0.45 } });
    B.mesh.material.envMapIntensity = 0.6;
    // plate seams across the back
    const seamM = glowM('#c8784a', '#edbb85', 0.35);
    for (let k = 0; k < 4; k++) { const x = -0.2 + k * 0.08, s = B.at(x); K.tube(G0, [[x - 0.01, s.cy + s.h * 0.4, -s.w * 0.8], [x + 0.01, s.cy + s.h * 1.02, 0], [x - 0.01, s.cy + s.h * 0.4, s.w * 0.8]], () => 0.007, vmat({ color: '#4a4560' })); }
    // the head: a blunt shield, the eyes warm
    ell(G0, [0.31, 0.49, 0], [0.09, 0.055, 0.06], vmat({ color: '#4e4a66', roughness: 0.4 }), { rot: [0, 0, 0.25] });
    for (const sg of [-1, 1]) L.sphere(0.017, glowM('#e8a060', '#edbb85', 0.9), 0.36, 0.5, sg * 0.04, { parent: G0 });
    // two sensory vanes rising off the head, folded back while it moves; warm edges
    const vaneTex = tex(128, (g, w, h) => { const gr = g.createLinearGradient(0, h, 0, 0); gr.addColorStop(0, '#343044'); gr.addColorStop(0.6, '#8a6a7a'); gr.addColorStop(1, '#edbb85'); g.fillStyle = gr; g.fillRect(0, 0, w, h); g.strokeStyle = 'rgba(255,220,180,0.6)'; g.lineWidth = 3; for (let k = 1; k < 5; k++) { g.beginPath(); g.moveTo(w / 2, h); g.lineTo(w * k / 5, 0); g.stroke(); } });
    for (const sg of [-1, 1]) {
      const back = mv ? 0.75 : 0.35, V = new THREE.Group(); V.position.set(sg < 0 ? 0.25 : 0.22, 0.52, sg * 0.03); V.rotation.z = back; V.rotation.x = sg * 0.15; G0.add(V);
      const g = new THREE.SphereGeometry(1, 16, 12); g.scale(0.045, 0.13, 0.008); g.translate(0, 0.11, 0);
      L.mesh(g, mat({ map: vaneTex, roughness: 0.6, side: THREE.DoubleSide, emissive: '#7a4a2a', emissiveIntensity: 0.25 }), 0, 0, 0, { parent: V });
    }
    // two tails, flexing apart in the stride
    const tm = vmat({ color: '#5a5874', roughness: 0.5 });
    for (const sg of [-1, 1]) { const tip = 0.25 + sg * (0.11 + stride * 0.065); K.tube(G0, [[-0.27, 0.37, sg * 0.03], [-0.45, 0.32 + sg * 0.05, sg * 0.05], [-0.6, tip + 0.03, sg * 0.05], [-0.76, tip, sg * 0.04]], (t) => 0.035 * (1 - t * 0.85), tm); }
    // two legs: hip, knee forward, ankle back, the hooked foot
    const legM = vmat({ color: '#4a4660', roughness: 0.5 }), legD = vmat({ color: '#2c2838', roughness: 0.5 });
    for (const sg of [-1, 1]) {
      const step = sg * stride * 0.13, lift = mv ? Math.max(0, Math.cos(ph2 + (sg > 0 ? 0 : Math.PI))) * 0.05 : 0, z = sg * 0.06;
      const hip = [-0.07, 0.3, z], knee = [0.04 + step * 0.58, 0.18 + lift * 0.5, z], ank = [-0.1 + step, 0.08 + lift, z], toe = [0.0 + step, 0.01 + lift * 0.7, z];
      K.limb(G0, hip, knee, 0.045, 0.03, sg > 0 ? legM : legD); K.limb(G0, knee, ank, 0.03, 0.02, sg > 0 ? legM : legD); K.limb(G0, ank, toe, 0.02, 0.012, legD);
      K.cone(G0, toe, [1, -0.5, 0], 0.035, 0.01, legD);
    }
  }

  /* ================= swimming, perching, leaping ================= */
  function gooseSwim() {
    const G0 = new THREE.Group(); root.add(G0);
    const bodyC = lin('#6e6252'), pale = lin('#d8d0c0'), dark = lin('#4a4036');
    const featherTex = tex(512, (g, w, h) => { g.fillStyle = '#fff'; g.fillRect(0, 0, w, h); for (let y = 8; y < h; y += 16) for (let x = (y / 16 % 2) * 12; x < w; x += 24) { g.strokeStyle = 'rgba(240,232,214,0.7)'; g.lineWidth = 3; g.beginPath(); g.arc(x, y, 10, 0.2, Math.PI - 0.2); g.stroke(); g.strokeStyle = 'rgba(40,30,20,0.25)'; g.lineWidth = 2; g.beginPath(); g.arc(x, y + 3, 10, 0.3, Math.PI - 0.3); g.stroke(); } });
    featherTex.wrapS = featherTex.wrapT = THREE.RepeatWrapping;
    const col = (x, a, s) => mix(mix(dark, bodyC, sst(0.1, 0.35, s)), pale, sst(0.55, 0.8, s) * sst(-0.1, 0.25, x));
    const B = K.loft(G0, [[-0.4, 0.02, 0.04, 0.01, 0.12], [-0.33, 0.08, 0.08, 0.04, 0.1], [-0.15, 0.13, 0.11, 0.07, 0.08], [0.08, 0.12, 0.1, 0.075, 0.08], [0.22, 0.08, 0.09, 0.06, 0.1], [0.27, 0.04, 0.05, 0.03, 0.13]],
      vmat({ map: featherTex, roughness: 0.85 }), { lump: 0.01, na: 48, nx: 70, col, shade: (x, s) => 1 - 0.3 * sst(0.5, 1, s) });
    { const uv = B.mesh.geometry.attributes.uv; for (let k = 0; k < uv.count; k++) uv.setXY(k, uv.getX(k) * 2, uv.getY(k) * 3); }
    K.furShells(B, B.mesh.material, { n: 2, len: 0.01, comb: 0.5, scale: 10, tip: 0.15 });
    // folded wing along the flank, dark primaries crossing over the black tail
    const wm = vmat({ color: '#7a6c5c', roughness: 0.8 });
    const wg = K.seg(G0, [-0.1, 0.17, 0.0], 0.24, 0.05, 0.13, wm, { lump: 0.015, rot: [0, 0, 0.06] });
    K.seg(G0, [-0.3, 0.17, 0], 0.12, 0.03, 0.07, vmat({ color: '#2e2822' }), { rot: [0, 0, 0.12] });
    // the black tail cocked up over a white band
    K.seg(G0, [-0.37, 0.15, 0], 0.07, 0.035, 0.065, vmat({ color: '#f3eee0' }), { rot: [0, 0, 0.3] });
    K.seg(G0, [-0.42, 0.19, 0], 0.07, 0.025, 0.055, vmat({ color: '#1e1c1a' }), { rot: [0, 0, 0.45] });
    // the long black neck, the head, the white chinstrap
    const nm = vmat({ color: '#1e1c1a', roughness: 0.7 });
    K.tube(G0, [[0.18, 0.13, 0], [0.24, 0.28, 0], [0.24, 0.45, 0], [0.26, 0.55, 0]], (t) => 0.05 - t * 0.022, nm);
    const H = new THREE.Group(); H.position.set(0.28, 0.57, 0); G0.add(H);
    K.seg(H, [0, 0, 0], 0.055, 0.035, 0.032, nm, { lump: 0.005 });
    K.cone(H, [0.04, -0.005, 0], [1, -0.15, 0], 0.08, 0.018, vmat({ color: '#141210', roughness: 0.4 }));
    for (const sg of [-1, 1]) { const ch = K.seg(H, [0.0, -0.022, sg * 0.022], 0.035, 0.018, 0.008, vmat({ color: '#f3eee0' }), { rot: [0, 0, -0.5] }); L.sphere(0.008, mat({ color: '#a4a095', roughness: 0.2 }), 0.02, 0.01, sg * 0.028, { parent: H }); }
  }

  function owlPerch(snowy) {
    // seen face on (the game draws perched owls face on), the head turned by the frame: 0 ahead, 1 half, 2 well round
    const turn = [0, 0.5, 0.95][F] || 0;
    const G0 = new THREE.Group(); root.add(G0); G0.rotation.y = -Math.PI / 2; // +x (its front) toward the camera
    const fea = lin(snowy ? '#f2f2ee' : '#7c644a'), pale = lin(snowy ? '#ffffff' : '#ccb48e'), dark = lin(snowy ? '#bdbac5' : '#4a3a2c');
    const bars = tex(256, (g, w, h) => { g.fillStyle = '#fff'; g.fillRect(0, 0, w, h); for (let i = 0; i < (snowy ? 120 : 260); i++) { const x = rnd() * w, y = rnd() * h; g.strokeStyle = snowy ? 'rgba(70,70,80,0.55)' : 'rgba(50,36,24,0.55)'; g.lineWidth = 2 + rnd() * 2; g.beginPath(); g.moveTo(x - 6, y); g.quadraticCurveTo(x, y + (snowy ? 3 : 5), x + 6, y); g.stroke(); } });
    bars.wrapS = bars.wrapT = THREE.RepeatWrapping;
    // the body: an upright egg, pale breast at the front (+x)
    const bcol = (x, a, s) => mix(fea, pale, sst(0.3, 0.65, Math.abs(Math.sin(a))) * 0); // (coloured below per vertex)
    const bodyG = new THREE.SphereGeometry(1, 40, 24); bodyG.scale(0.16, 0.24, 0.17);
    { const p = bodyG.attributes.position, c = new Float32Array(p.count * 3); for (let k = 0; k < p.count; k++) { const x = p.getX(k), y = p.getY(k); const front = sst(-0.02, 0.12, x); const v = mix(mix(fea, pale, front * 0.85), dark, 0.0); const sh = 0.75 + 0.25 * sst(-0.2, 0.2, y); c.set([v[0] * sh, v[1] * sh, v[2] * sh], k * 3); } bodyG.setAttribute('color', new THREE.BufferAttribute(c, 3)); }
    const bm = vmat({ map: bars, roughness: 0.9 });
    const bodyMesh = L.mesh(bodyG, bm, 0, 0.25, 0, { parent: G0 }); bodyMesh.castShadow = true;
    // the wings folded down the sides, darker
    for (const sg of [-1, 1]) K.seg(G0, [-0.03, 0.24, sg * 0.14], 0.12, 0.2, 0.05, vmat({ map: bars, color: snowy ? '#e6e4e0' : '#6a5440' }), { lump: 0.01, rot: [sg * 0.12, 0, 0] });
    K.seg(G0, [-0.08, 0.04, 0], 0.05, 0.09, 0.07, vmat({ color: snowy ? '#e8e6e2' : '#5a4636' }), { rot: [0, 0, -0.3] }); // the tail under
    // feet on the branch: feathered toes and dark talons
    for (const sg of [-1, 1]) { ell(G0, [0.06, 0.03, sg * 0.06], [0.05, 0.03, 0.035], vmat({ color: snowy ? '#f4f4f0' : '#b8a080' })); for (const j of [-1, 0, 1]) K.cone(G0, [0.1, 0.02, sg * 0.06 + j * 0.02], [1, -0.8, j * 0.3], 0.035, 0.008, mat({ color: '#2a2622', roughness: 0.3 })); }
    // the head, turned
    const H = new THREE.Group(); H.position.set(0, 0.5, 0); H.rotation.y = turn * 0.9; G0.add(H);
    const hg = new THREE.SphereGeometry(1, 40, 24); hg.scale(0.15, 0.13, 0.19);
    { const p = hg.attributes.position, c = new Float32Array(p.count * 3); for (let k = 0; k < p.count; k++) { const v = mix(fea, pale, sst(0.0, 0.15, p.getX(k)) * 0.3); c.set(v, k * 3); } hg.setAttribute('color', new THREE.BufferAttribute(c, 3)); }
    L.mesh(hg, vmat({ map: bars, roughness: 0.9 }), 0, 0, 0, { parent: H }).castShadow = true;
    // the facial disc: two shallow dishes with a dark rim, the eyes amber with black pupils, the hooked bill between
    const discM = vmat({ color: snowy ? '#f6f4f2' : '#b89c74', roughness: 0.95 }), rimM = vmat({ color: snowy ? '#dcdae0' : '#6a5440' });
    for (const sg of [-1, 1]) {
      const D = new THREE.Group(); D.position.set(0.128, 0.0, sg * 0.07); D.rotation.y = Math.PI / 2 - sg * 0.4; H.add(D);
      const dg = new THREE.CircleGeometry(0.075, 28); L.mesh(dg, discM, 0, 0, 0.012, { parent: D });
      const rg = new THREE.TorusGeometry(0.075, 0.006, 8, 28); L.mesh(rg, rimM, 0, 0, 0.008, { parent: D });
      const eye = mat({ color: snowy ? '#ffe060' : '#ffc860', roughness: 0.15, emissive: snowy ? '#806010' : '#805010', emissiveIntensity: 0.15 }); eye.envMapIntensity = 1;
      L.sphere(0.03, eye, 0, 0.005, 0.02, { parent: D }); L.sphere(0.017, eyeM(), 0, 0.005, 0.042, { parent: D });
    }
    K.cone(H, [0.155, -0.02, 0], [0.4, -1, 0], 0.05, 0.016, mat({ color: '#2a2420', roughness: 0.3 }));
    if (!snowy) for (const sg of [-1, 1]) K.cone(H, [-0.01, 0.1, sg * 0.1], [-0.1, 1, sg * 0.5], 0.1, 0.035, vmat({ color: '#6a5440' })); // the ear tufts
  }

  function leapFish() {
    const G0 = new THREE.Group(); root.add(G0);
    const tTex = tex(256, (g, w, h) => { const gr = g.createLinearGradient(0, 0, 0, h); gr.addColorStop(0, '#2e5a6a'); gr.addColorStop(0.45, '#7fb0a8'); gr.addColorStop(0.6, '#c9ddd0'); gr.addColorStop(1, '#eef2e8'); g.fillStyle = gr; g.fillRect(0, 0, w, h);
      for (let y = 0; y < h * 0.5; y += 6) for (let x = (y / 6 % 2) * 5; x < w; x += 10) { g.fillStyle = 'rgba(20,40,50,0.35)'; g.beginPath(); g.arc(x, y, 2.4, 0, 7); g.fill(); }
      g.fillStyle = 'rgba(255,255,255,0.35)'; g.fillRect(0, h * 0.5, w, 3); });
    const m = mat({ map: tTex, roughness: 0.25, metalness: 0.25 }); m.envMapIntensity = 1.2;
    // a loft whose texture runs from the back (v 0) round to the belly; built with a vertical u
    const st = [[-0.5, 0.01, 0.03, 0.03, 0], [-0.42, 0.03, 0.07, 0.06, 0], [-0.2, 0.08, 0.17, 0.14, 0.0], [0.05, 0.09, 0.2, 0.16, 0.0], [0.28, 0.07, 0.14, 0.12, -0.01], [0.4, 0.04, 0.07, 0.06, -0.02], [0.44, 0.01, 0.02, 0.02, -0.03]];
    const B = K.loft(G0, st, m, { lump: 0.004, na: 48, nx: 70 });
    { const g = B.mesh.geometry, p = g.attributes.position, uv = g.attributes.uv; for (let k = 0; k < p.count; k++) { const s = B.at(p.getX(k)); uv.setXY(k, (p.getX(k) + 0.5), 1 - (p.getY(k) - s.cy + s.b + 0.0001) / (s.h + s.b + 0.0002)); } uv.needsUpdate = true; tTex.flipY = true; }
    const finM = mat({ color: '#5a8a90', roughness: 0.4, side: THREE.DoubleSide, transparent: false });
    const fin = (pts) => { const sh = new THREE.Shape(); sh.moveTo(pts[0][0], pts[0][1]); for (const p of pts.slice(1)) sh.lineTo(p[0], p[1]); const g = new THREE.ShapeGeometry(sh); return L.mesh(g, finM, 0, 0, 0, { parent: G0 }); };
    fin([[-0.42, 0.0], [-0.64, 0.2], [-0.58, 0.02], [-0.66, -0.17], [-0.42, -0.0]]); // the tail
    fin([[-0.08, 0.18], [0.12, 0.3], [0.16, 0.19]]); fin([[-0.25, -0.12], [-0.34, -0.23], [-0.16, -0.14]]);
    const pf = fin([[0.2, -0.06], [0.08, -0.16], [0.14, -0.04]]); pf.position.z = 0.09;
    L.sphere(0.025, eyeM(), 0.33, 0.03, 0.055, { parent: G0 });
  }

  /* ================= fliers, top-down ================= */
  function membraneWing(parent, sg, ctrl, tm) {
    // a skin over a fan of finger bones: ctrl = [[x, z], ...] round the outline from the shoulder; y from bend(x, z)
    const sh = new THREE.Shape(); sh.moveTo(ctrl[0][0], ctrl[0][1]); for (let k = 1; k < ctrl.length; k++) { const a = ctrl[k - 1], b = ctrl[k]; const mx = (a[0] + b[0]) / 2, mz = (a[1] + b[1]) / 2; sh.quadraticCurveTo(a[0], a[1], mx, mz); } sh.lineTo(ctrl[ctrl.length - 1][0], ctrl[ctrl.length - 1][1]); sh.closePath();
    const g = new THREE.ShapeGeometry(sh, 24); g.rotateX(Math.PI / 2);
    return g;
  }
  function bat() {
    const beat = Math.cos(F / 6 * TAU), stroke = Math.sin(F / 6 * TAU), bank = F < 6 ? 0 : F < 12 ? -0.7 : 0.7; // (6..11 banked left, 12..17 right)
    const G0 = new THREE.Group(); root.add(G0);
    const fur = vmat({ color: '#7a5e50', roughness: 0.95 }), skinM = mat({ color: '#6a5254', roughness: 0.7, side: THREE.DoubleSide, emissive: '#2a1810', emissiveIntensity: 0.15 }), bone = vmat({ color: '#2e221c', roughness: 0.6 });
    for (const sg of [-1, 1]) {
      const span = 0.43 + Math.abs(beat) * 0.37 - bank * sg * 0.15, wrist = 0.158 + 0.09 * stroke, tip = -0.148 - 0.15 * stroke, up = beat * 0.18;
      // the wing in plan (x forward, z out), then lifted toward the tip by the beat
      const P = [[0.12, 0.07], [0.24, span * 0.29], [wrist, span * 0.45], [wrist - 0.05, span * 0.65], [tip, span], [tip + 0.03, span * 0.72], [-0.4, span * 0.72], [-0.28, span * 0.56], [-0.45, span * 0.41], [-0.33, span * 0.38], [-0.4, 0.12], [-0.17, 0.06]];
      const sh = new THREE.Shape(); sh.moveTo(P[0][0], P[0][1]); for (let k = 1; k < P.length; k++) { if (k === 6 || k === 8 || k === 10) { const a = P[k - 1], b = P[k]; sh.quadraticCurveTo((a[0] + b[0]) / 2 + 0.05, (a[1] + b[1]) / 2 - 0.06, b[0], b[1]); } else sh.lineTo(P[k][0], P[k][1]); } sh.closePath();
      const g = new THREE.ShapeGeometry(sh, 16); const p = g.attributes.position;
      for (let k = 0; k < p.count; k++) { const x = p.getX(k), z = p.getY(k); p.setXYZ(k, x, Math.pow(Math.max(0, z - 0.06) / span, 1.3) * span * up + 0.04, sg * z); }
      g.computeVertexNormals();
      const w = L.mesh(g, skinM, 0, 0, 0, { parent: G0 }); w.castShadow = true;
      // the finger bones
      const Y = (z) => Math.pow(Math.max(0, z - 0.06) / span, 1.3) * span * up + 0.045;
      const wr = [wrist, Y(span * 0.45), sg * span * 0.45];
      K.limb(G0, [0.1, 0.045, sg * 0.06], wr, 0.016, 0.01, bone);
      for (const t of [[tip, span], [-0.4, span * 0.72], [-0.45, span * 0.41]]) K.limb(G0, wr, [t[0], Y(t[1]), sg * t[1]], 0.008, 0.003, bone);
      K.cone(G0, wr, [1, 0, sg * 0.3], 0.05, 0.012, bone); // the thumb claw
    }
    const B = K.loft(G0, [[-0.27, 0.02, 0.02, 0.02, 0.05], [-0.2, 0.07, 0.05, 0.04, 0.05], [0.0, 0.09, 0.06, 0.05, 0.05], [0.12, 0.07, 0.05, 0.04, 0.055], [0.2, 0.06, 0.05, 0.04, 0.06], [0.26, 0.02, 0.02, 0.02, 0.06]], fur, { lump: 0.02, na: 40, nx: 50, col: () => lin('#5a463e') });
    K.furShells(B, fur, { n: 3, len: 0.014, comb: 0.5, scale: 9, tip: 0.3 });
    for (const sg of [-1, 1]) { K.cone(G0, [0.17, 0.08, sg * 0.04], [0.2, 0.6, sg * 0.8], 0.09, 0.035, vmat({ color: '#4a3832' })); L.sphere(0.01, eyeM(), 0.24, 0.08, sg * 0.03, { parent: G0 }); }
    // the tail membrane
    const tg = new THREE.ShapeGeometry((() => { const s = new THREE.Shape(); s.moveTo(-0.17, -0.1); s.lineTo(-0.4, -0.12); s.quadraticCurveTo(-0.42, 0, -0.53, 0); s.quadraticCurveTo(-0.42, 0, -0.4, 0.12); s.lineTo(-0.17, 0.1); s.closePath(); return s; })(), 8);
    tg.rotateX(Math.PI / 2); L.mesh(tg, skinM, 0, 0.04, 0, { parent: G0 });
  }
  function moth() {
    const beat = Math.cos(F / 4 * Math.PI * 2 * 0.5 + 0.0), spread = 0.29 + 0.44 * Math.abs([1, 0.55, 0.0, 0.55][F]), lift = [0.0, 0.25, 0.5, -0.2][F];
    const G0 = new THREE.Group(); root.add(G0);
    const fore = tex(256, (g, w, h) => { g.fillStyle = '#3a2a22'; g.fillRect(0, 0, w, h); for (let i = 0; i < 400; i++) { g.fillStyle = `rgba(${rnd() < 0.5 ? '90,70,60' : '20,14,10'},0.4)`; g.fillRect(rnd() * w, rnd() * h, 3, 3); }
      g.strokeStyle = '#ffb060'; g.lineWidth = 10; g.beginPath(); g.moveTo(w * 0.1, h * 0.2); g.quadraticCurveTo(w * 0.5, h * 0.55, w * 0.85, h * 0.9); g.stroke(); g.strokeStyle = 'rgba(222,125,73,0.7)'; g.lineWidth = 5; g.beginPath(); g.moveTo(w * 0.3, h * 0.6); g.quadraticCurveTo(w * 0.35, h * 0.9, w * 0.6, h); g.stroke(); });
    const hind = tex(128, (g, w, h) => { const gr = g.createRadialGradient(0, 0, 4, 0, 0, w); gr.addColorStop(0, '#5a2a14'); gr.addColorStop(0.5, '#ae4d25'); gr.addColorStop(1, '#de7d49'); g.fillStyle = gr; g.fillRect(0, 0, w, h); });
    for (const sg of [-1, 1]) {
      const wing = (pts, t, y0) => { const sh = new THREE.Shape(); sh.moveTo(pts[0][0], pts[0][1]); sh.bezierCurveTo(pts[1][0], pts[1][1], pts[2][0], pts[2][1], pts[3][0], pts[3][1]); sh.quadraticCurveTo(pts[4][0], pts[4][1], pts[5][0], pts[5][1]); sh.quadraticCurveTo(pts[6][0], pts[6][1], pts[0][0], pts[0][1]);
        const g = new THREE.ShapeGeometry(sh, 16); const p = g.attributes.position, uv = g.attributes.uv; for (let k = 0; k < p.count; k++) { const x = p.getX(k), z = p.getY(k); uv.setXY(k, (0.2 - x) / 0.6, z / spread); p.setXYZ(k, x, y0 + z * lift, sg * z); } g.computeVertexNormals();
        L.mesh(g, mat({ map: t, roughness: 0.85, side: THREE.DoubleSide }), 0, 0, 0, { parent: G0 }).castShadow = true; };
      wing([[0.1, 0.05], [-0.085, spread * 0.4], [-0.128, spread * 0.74], [-0.29, spread * 0.66], [-0.49, spread * 0.55], [-0.37, spread * 0.27], [-0.39, 0.07]], hind, 0.02);
      const tip = -0.04 + Math.cos(F / 4 * TAU) * 0.085;
      wing([[0.157, 0.047], [0.36, spread * 0.31], [0.27, spread * 0.62], [tip, spread], [tip - 0.15, spread * 0.99], [-0.218, spread * 0.61], [-0.206, spread * 0.24]], fore, 0.035);
    }
    const bm = vmat({ color: '#2a1a12', roughness: 0.9 });
    const B = K.loft(G0, [[-0.35, 0.01, 0.01, 0.01, 0.04], [-0.25, 0.05, 0.05, 0.04, 0.04], [0.05, 0.06, 0.06, 0.05, 0.04], [0.18, 0.07, 0.06, 0.05, 0.045], [0.26, 0.04, 0.04, 0.03, 0.045]], bm, { lump: 0.03, col: () => lin('#3a2418') });
    K.furShells(B, bm, { n: 2, len: 0.02, comb: 0.3, scale: 6, tip: 0.5 });
    const am = mat({ color: '#eb935c', roughness: 0.5, emissive: '#6a2a08', emissiveIntensity: 0.4 });
    for (const sg of [-1, 1]) K.tube(G0, [[0.24, 0.06, sg * 0.03], [0.34, 0.07, sg * 0.1], [0.42, 0.06, sg * 0.17]], (t) => 0.012 * (1 - t * 0.5), am);
  }


  // hoofed grazers, side on: walk 0..5, run 6..11, standing head up 12, grazing 13 (the fox's frames)
  function hoofRig(k) {
    const run = F >= 6 && F < 12, mv = F < 12, ph2 = (F % 6) / 6 * TAU, graze = F === 13;
    const P = {
      deer: { coat: '#8e5c36', back: '#6e4428', belly: '#e8dccb', leg: '#7a4e2e', hoof: '#2a1a10', hipH: -0.24, foreH: 0.2, top: 0.45, legL: 0.42, bob: 0.038,
        st: [[-0.36, 0.03, 0.04, 0.04, 0.47], [-0.3, 0.075, 0.08, 0.07, 0.47], [-0.15, 0.075, 0.075, 0.07, 0.46], [0.05, 0.075, 0.075, 0.085, 0.46], [0.2, 0.075, 0.08, 0.09, 0.47], [0.27, 0.05, 0.06, 0.06, 0.5]],
        neck: [[0.2, 0.5], [0.27, 0.6], [0.3, 0.68]], neckR: [0.06, 0.035], graze: [[0.2, 0.48], [0.38, 0.35], [0.48, 0.2]], head: 0.06, muzzle: 0.11, ears: 0.09, tail: 'flag' },
      gnu: { coat: '#827e74', back: '#6a665e', belly: '#a8a294', leg: '#5a564e', hoof: '#1a1a18', hipH: -0.29, foreH: 0.2, top: 0.42, legL: 0.38, bob: 0.024,
        st: [[-0.4, 0.03, 0.04, 0.04, 0.41], [-0.33, 0.085, 0.08, 0.08, 0.41], [-0.15, 0.09, 0.09, 0.08, 0.43], [0.05, 0.095, 0.11, 0.1, 0.46], [0.18, 0.09, 0.12, 0.11, 0.49], [0.25, 0.06, 0.08, 0.07, 0.53]],
        neck: [[0.18, 0.54], [0.26, 0.6], [0.32, 0.6]], neckR: [0.075, 0.045], graze: [[0.18, 0.5], [0.36, 0.36], [0.46, 0.2]], head: 0.07, muzzle: 0.14, ears: 0.05, tail: 'tuft', mane: true, horns: 'gnu', stripes: true },
      bison: { coat: '#7a5232', back: '#5a3a22', belly: '#8a6442', leg: '#3a2416', hoof: '#140e0a', hipH: -0.27, foreH: 0.185, top: 0.3, legL: 0.26, bob: 0.027,
        st: [[-0.4, 0.03, 0.05, 0.05, 0.33], [-0.34, 0.11, 0.1, 0.1, 0.33], [-0.15, 0.13, 0.13, 0.12, 0.36], [0.05, 0.15, 0.2, 0.14, 0.4], [0.18, 0.14, 0.19, 0.14, 0.4], [0.27, 0.09, 0.11, 0.1, 0.38]],
        neck: [[0.24, 0.36], [0.3, 0.33], [0.34, 0.3]], neckR: [0.1, 0.07], graze: [[0.24, 0.34], [0.32, 0.22], [0.36, 0.12]], head: 0.09, muzzle: 0.09, ears: 0.03, tail: 'tuft', shag: true, horns: 'bison' },
    }[k];
    const coat = lin(P.coat), back = lin(P.back), belly = lin(P.belly);
    const bob = run ? Math.sin(ph2 * 2) * P.bob : 0;
    const G0 = new THREE.Group(); root.add(G0);
    const Bd = new THREE.Group(); Bd.position.y = bob; G0.add(Bd);
    const col = (x, a, s) => mix(mix(back, coat, sst(0.05, 0.3, s)), belly, sst(0.6, 0.85, s));
    const B = body(Bd, P.st, col); K.furShells(B, B.mesh.material, { n: 3, len: P.shag ? 0.03 : 0.012, comb: 0.6, scale: 9, tip: P.shag ? 0.3 : 0.15 });
    const coatM = mat({ color: P.coat, roughness: 0.9 });
    if (P.shag) K.seg(Bd, [0.12, 0.4, 0], 0.2, 0.2, 0.16, mat({ color: '#3e2616', roughness: 1 }), { lump: 0.1 }); // the bison's shaggy cape
    if (P.stripes) for (let i = 0; i < 5; i++) { const x = 0.0 + i * 0.045, s0 = B.at(x); K.tube(Bd, [[x, s0.cy + s0.h * 0.9, -s0.w * 0.7], [x + 0.01, s0.cy + s0.h, 0], [x, s0.cy + s0.h * 0.9, s0.w * 0.7]], () => 0.008, vmat({ color: '#3a3632' })); }
    const legM = vmat({ color: P.leg }), hoofM = vmat({ color: P.hoof, roughness: 0.4 });
    for (const far of [true, false]) for (const fore of [false, true]) {
      const hip = fore ? P.foreH : P.hipH, swing = mv ? Math.sin(ph2 + (fore === far ? Math.PI : 0)) : 0;
      const foot = hip + swing * (run ? 0.17 : 0.07), lift = Math.max(0, swing) * (run ? 0.08 : 0.03);
      const z = far ? -0.05 : 0.05, top = P.top - (fore ? 0.0 : 0.01);
      const r = leg(Bd, [hip, top - bob, z], [foot, 0.03 + lift - bob, z], P.legL * 0.48, P.legL * 0.6, fore ? 1 : -1, [fore ? 0.045 : 0.06, 0.022, 0.017], legM, legM);
      if (!fore) ell(Bd, [hip - 0.01, top + 0.02, z * 0.7], [0.08, 0.1, 0.05], coatM);
      ell(Bd, [r.end[0] + 0.01, r.end[1] - 0.012, z], [0.022, 0.018, 0.018], hoofM);
    }
    // neck and head (grazing: down to the grass)
    const nk = graze ? P.graze : P.neck;
    K.tube(Bd, nk.map(([x, y]) => [x, y, 0]), (t) => P.neckR[0] + (P.neckR[1] - P.neckR[0]) * t, coatM);
    if (P.mane) K.tube(Bd, nk.map(([x, y]) => [x - 0.015, y + P.neckR[0] * 0.8, 0]), (t) => 0.025 * (1 - t * 0.5), mat({ color: '#1e1c1a', roughness: 1 }));
    const hd = nk[nk.length - 1], H = new THREE.Group(); H.position.set(hd[0], hd[1], 0); H.rotation.z = graze ? -1.2 : -0.45; Bd.add(H);
    const hcol = (x, a, s) => mix(coat, k === 'gnu' ? lin('#2a2826') : back, sst(0.02, P.muzzle, x) * (k === 'deer' ? 0.3 : 0.8));
    body(H, [[-0.05, 0.02, 0.02, 0.02, 0], [-0.02, P.head * 0.8, P.head, P.head * 0.8, 0], [P.muzzle * 0.5, P.head * 0.6, P.head * 0.65, P.head * 0.6, -0.01], [P.muzzle, P.head * 0.45, P.head * 0.45, P.head * 0.45, -0.02], [P.muzzle + 0.025, 0.01, 0.01, 0.01, -0.02]], hcol);
    for (const sg of [-1, 1]) {
      K.cone(H, [-0.02, P.head * 0.6, sg * P.head * 0.6], [-0.6, 0.5, sg * 0.8], P.ears, P.ears * 0.35, vmat({ color: P.coat }));
      L.sphere(0.011, eyeM(), 0.02, P.head * 0.35, sg * P.head * 0.7, { parent: H });
      if (P.horns === 'gnu') K.tube(H, [[-0.01, P.head * 0.8, sg * 0.03], [-0.01, P.head * 1.1, sg * 0.1], [-0.05, P.head * 1.5, sg * 0.1]], (t) => 0.014 * (1 - t * 0.7), mat({ color: '#2a2622', roughness: 0.4 }));
      if (P.horns === 'bison') K.tube(H, [[-0.01, P.head * 0.7, sg * 0.06], [0.0, P.head * 0.9, sg * 0.12], [0.02, P.head * 1.25, sg * 0.12]], (t) => 0.016 * (1 - t * 0.7), mat({ color: '#1e1a16', roughness: 0.4 }));
    }
    if (k === 'bison') { const bm = mat({ color: '#2a1a10', roughness: 1 }); K.seg(H, [0.03, -P.head * 0.9, 0], 0.05, 0.06, 0.05, bm, { lump: 0.1 }); K.seg(H, [-0.02, P.head * 0.6, 0], 0.07, 0.06, 0.08, bm, { lump: 0.1 }); }
    L.sphere(0.012, eyeM(), P.muzzle + 0.02, -0.01, 0, { parent: H });
    // tails: the deer's white flag (raised in a run), a dark tuft
    if (P.tail === 'flag') { const T = new THREE.Group(); T.position.set(-0.34, 0.5, 0); T.rotation.z = run ? 1.1 : -0.7; Bd.add(T); ell(T, [-0.05, 0, 0], [0.06, 0.025, 0.03], vmat({ color: P.coat })); ell(T, [-0.05, -0.012, 0], [0.055, 0.02, 0.028], vmat({ color: '#f6f2ea' })); }
    else { const tx = P.st[0][0], ty = P.st[0][4]; K.tube(Bd, [[tx + 0.02, ty, 0], [tx - 0.05, ty - 0.08, 0], [tx - 0.06, ty - 0.18, 0]], () => 0.012, legM); ell(Bd, [tx - 0.06, ty - 0.2, 0], [0.025, 0.05, 0.025], vmat({ color: '#1a1614', roughness: 1 })); }
  }


  // the alien soarers, top-down: the Bloom's sailwing (warm-ribbed sails) and the Hollow's cavewing (ragged, translucent);
  // six frames over one slow beat
  function sail(cave) {
    const beat = Math.sin(F / 6 * TAU);
    const G0 = new THREE.Group(); root.add(G0);
    const skin = cave ? '#a59aa9' : '#906580', shade = cave ? '#342a49' : '#473151', edge = cave ? '#b4c2c5' : '#ebaf83';
    const memT = tex(256, (g, w, h) => { const gr = g.createLinearGradient(0, 0, w, h); gr.addColorStop(0, shade); gr.addColorStop(0.55, cave ? '#675a83' : '#906580'); gr.addColorStop(1, cave ? '#8d87a2' : '#d9a5af'); g.fillStyle = gr; g.fillRect(0, 0, w, h);
      for (let i = 0; i < 160; i++) { g.strokeStyle = `rgba(${cave ? '210,205,220' : '250,200,190'},${0.05 + rnd() * 0.08})`; g.lineWidth = 1 + rnd() * 2; g.beginPath(); const x = rnd() * w, y = rnd() * h; g.moveTo(x, y); g.lineTo(x + (rnd() - 0.5) * 30, y + 20 + rnd() * 20); g.stroke(); } });
    const memM = mat({ map: memT, roughness: 0.6, side: THREE.DoubleSide, emissive: cave ? '#1a1628' : '#2a1830', emissiveIntensity: 0.2 });
    const ribM = vmat({ color: cave ? '#aaa4bb' : shade, roughness: 0.5 }), edgeM = cave ? ribM : glowM('#d89878', edge, 0.3);
    for (const sg of [-1, 1]) {
      const span = (cave ? 0.69 : 0.72) + (cave ? 0.132 : 0.12) * beat, tip = (cave ? -0.23 : -0.233) - (cave ? 0.07 : 0.09) * beat, up = beat * 0.14;
      const P = cave ? [[0.159, 0.048], [0.21, span * 0.27], [0.17, span * 0.57], [0.085, span * 0.61], [tip, span], [-0.434, span * 0.68], [-0.502, span * 0.39], [-0.466, span * 0.25], [-0.352, 0.063]]
        : [[0.226, 0.087], [0.25, span * 0.44], [0.06, span * 0.83], [tip, span], [-0.393, span * 0.66], [-0.457, span * 0.38], [-0.273, 0.048]];
      const sh = new THREE.Shape(); sh.moveTo(P[0][0], P[0][1]);
      for (let k = 1; k < P.length; k++) { const a = P[k - 1], b = P[k], notch = k >= (cave ? 5 : 4); if (notch) sh.quadraticCurveTo((a[0] + b[0]) / 2 + 0.06, (a[1] + b[1]) / 2 - 0.05, b[0], b[1]); else sh.lineTo(b[0], b[1]); }
      sh.closePath();
      const Y = (z) => Math.pow(Math.max(0, z - 0.05) / span, 1.4) * span * up + 0.05;
      const g = new THREE.ShapeGeometry(sh, 16), p = g.attributes.position, uv = g.attributes.uv;
      for (let k = 0; k < p.count; k++) { const x = p.getX(k), z = p.getY(k); uv.setXY(k, 0.5 - x, z / span); p.setXYZ(k, x, Y(z), sg * z); }
      g.computeVertexNormals(); L.mesh(g, memM, 0, 0, 0, { parent: G0 }).castShadow = true;
      // the leading edge and the ribs
      const lead = cave ? [P[0], P[1], P[2], P[3], P[4]] : [P[0], P[1], P[2], P[3]];
      K.tube(G0, lead.map(([x, z]) => [x, Y(z) + 0.004, sg * z]), (t) => 0.02 * (1 - t * 0.7), edgeM);
      const kn = cave ? P[3] : [0.12, span * 0.55];
      for (const t of (cave ? [P[5], P[6], P[7]] : [P[4], P[5]])) K.tube(G0, [[kn[0], Y(kn[1]) + 0.004, sg * kn[1]], [(kn[0] + t[0]) / 2, Y((kn[1] + t[1]) / 2) + 0.006, sg * (kn[1] + t[1]) / 2], [t[0], Y(t[1]) + 0.004, sg * t[1]]], () => 0.008, ribM);
    }
    // the body: long, tapering to a tail
    const bcol = (x, a, s) => mix(lin(cave ? '#d9d2d3' : '#c89aa7'), lin(skin), sst(0.0, 0.3, s));
    const B = body(G0, [[cave ? -0.73 : -0.65, 0.005, 0.005, 0.005, 0.06], [-0.4, 0.04, 0.035, 0.03, 0.06], [-0.15, 0.1, 0.06, 0.05, 0.06], [0.1, 0.12, 0.07, 0.06, 0.065], [0.3, 0.09, 0.06, 0.05, 0.065], [0.45, 0.01, 0.01, 0.01, 0.06]], bcol, { m: { roughness: 0.45 } });
    if (!cave) { K.tube(G0, [[-0.4, 0.1, 0], [-0.13, 0.125, 0], [0.25, 0.12, 0]], (t) => 0.012, glowM('#d89878', '#ebaf83', 0.5)); for (const sg of [-1, 1]) L.sphere(0.02, glowM('#e8a060', '#ebaf83', 0.9), 0.35, 0.1, sg * 0.04, { parent: G0 }); }
    else { ell(G0, [0.25, 0.1, 0], [0.13, 0.04, 0.065], vmat({ color: '#342a49' })); for (const sg of [-1, 1]) K.tube(G0, [[0.28, 0.1, sg * 0.05], [0.38, 0.1, sg * 0.09], [0.5, 0.09, sg * 0.15]], (t) => 0.008 * (1 - t * 0.6), vmat({ color: '#d9d2d3' })); }
  }


  // the dolphin, side on (the code turns it to its leap's pitch): frames 0..2 the flukes up, level, down
  function dolphin() {
    const G0 = new THREE.Group(); root.add(G0);
    const fl = [0.06, 0.0, -0.06][F] || 0;
    const tTex = tex(256, (g, w, h) => { const gr = g.createLinearGradient(0, 0, 0, h); gr.addColorStop(0, '#2b5366'); gr.addColorStop(0.4, '#4f7d8a'); gr.addColorStop(0.62, '#a8c4c4'); gr.addColorStop(1, '#e0ebe4'); g.fillStyle = gr; g.fillRect(0, 0, w, h); });
    const m = mat({ map: tTex, roughness: 0.3 }); m.envMapIntensity = 0.9;
    const st = [[-0.6, 0.02, 0.03, 0.03, fl * 0.6], [-0.45, 0.06, 0.08, 0.07, fl * 0.25], [-0.2, 0.12, 0.17, 0.13, 0.0], [0.05, 0.13, 0.2, 0.15, 0.0], [0.3, 0.1, 0.15, 0.12, -0.02], [0.45, 0.065, 0.08, 0.075, -0.03], [0.52, 0.035, 0.035, 0.04, -0.05], [0.6, 0.025, 0.022, 0.025, -0.055], [0.63, 0.005, 0.005, 0.005, -0.055]];
    const B = K.loft(G0, st, m, { lump: 0.002, na: 48, nx: 90 });
    { const g = B.mesh.geometry, p = g.attributes.position, uv = g.attributes.uv; for (let k = 0; k < p.count; k++) { const s0 = B.at(p.getX(k)); uv.setXY(k, p.getX(k) + 0.6, 1 - (p.getY(k) - s0.cy + s0.b + 0.0001) / (s0.h + s0.b + 0.0002)); } uv.needsUpdate = true; tTex.flipY = true; }
    const finM = mat({ color: '#335c6a', roughness: 0.35, side: THREE.DoubleSide });
    const fin = (pts, z = 0) => { const sh = new THREE.Shape(); sh.moveTo(pts[0][0], pts[0][1]); for (const q of pts.slice(1)) sh.quadraticCurveTo(q[0], q[1], q[2], q[3]); return L.mesh(new THREE.ExtrudeGeometry(sh, { depth: 0.012, bevelEnabled: false, curveSegments: 8 }), finM, 0, 0, z - 0.006, { parent: G0 }); };
    fin([[-0.12, 0.16], [-0.16, 0.34, -0.3, 0.42], [-0.08, 0.36, 0.12, 0.17]]); // the dorsal fin
    fin([[-0.56, fl * 0.6], [-0.7, fl + 0.05, -0.85, fl + 0.13], [-0.74, fl + 0.02, -0.82, fl - 0.11], [-0.68, fl - 0.04, -0.56, fl * 0.6]]); // the flukes
    const pf = fin([[0.1, -0.08], [0.02, -0.2, -0.12, -0.26], [0.02, -0.15, 0.18, -0.09]], 0.11);
    L.sphere(0.022, eyeM(), 0.42, 0.0, 0.09, { parent: G0 });
  }

  const MAP = { alligator, lizard, turtle, crab, crawler, fox: () => foxRig(false), arcticfox: () => foxRig(true), hare: () => hareRig(false), snowhare: () => hareRig(true),
    switchtail, goose: gooseSwim, deer: () => hoofRig('deer'), bison: () => hoofRig('bison'), gnu: () => hoofRig('gnu'), sailwing: () => sail(false), cavewing: () => sail(true), dolphin, owl: () => owlPerch(false), snowyowl: () => owlPerch(true), fish: leapFish, bat, moth };
  if (!MAP[C]) return false;
  MAP[C]();
  // the room's reflections washed the darker hides out to a pale grey (first renders): keep them faint
  root.traverse((o) => { if (o.isMesh && o.material && o.material.envMapIntensity !== undefined) o.material.envMapIntensity *= C === 'fish' ? 1 : 0.3; });
  return true;
}
