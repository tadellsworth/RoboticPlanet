// Design options for the lava fumaroles (js/fx.js lavaVentSprite: a small vent on a lava bank, the steam over it stays
// in code). Seen like the groves and plants (orthographic, 70 degrees down, light from the top-left) on a transparent
// shadow catcher; one tile is 10 world units, the frame 10 units across (one tile, 256 px after finishing).
//   ?v=a  Sulphur cone: a low cinder cone, its rim crusted sulphur-yellow and white, a dark throat with embers deep in it
//   ?v=b  Spatter chimney: a ragged chimney of black glassy spatter on a skirt of ropy lava, its mouth glowing
//   ?v=c  Solfatara: a broad mound of pale cracked sinter stained ochre and rust, bright sulphur crystals round a
//         glowing fissure
// The glow pass (the throat's light) becomes a -glow image for the game to add at night.
// The owner picked a (Dec 18 2026): installed as `vent` and `vent-glow` (art/resources; ART_GUIDE Batch 58). Remade with
//   node run.js out/fum 'fumarole:::vent-a:v=a&W=7', python3 post/vent_post.py out/fum vent-a --W 7,
//   python3 post/resource_post.py out/fum vent-a --day 0.08, then to WebP at 256x256.
export const config = { pad: false, size: 512 };
export default function (L) {
  const { THREE, mesh, rnd } = L;
  const p = new URLSearchParams(location.search), V = p.get('v') || 'a', W = +(p.get('W') || 10);
  L.seed(1201 + V.charCodeAt(0));
  const R = (a, b) => a + (b - a) * rnd();
  // value noise, 2D, seeded
  const perm = Array.from({ length: 512 }, () => rnd());
  const h2 = (i, j) => perm[((i * 73 + j * 151) % 512 + 512) % 512];
  const sm = (t) => t * t * (3 - 2 * t);
  function vn(x, y) { const i = Math.floor(x), j = Math.floor(y), fx = sm(x - i), fy = sm(y - j); const a = h2(i, j), b = h2(i + 1, j), c = h2(i, j + 1), d = h2(i + 1, j + 1); return a + (b - a) * fx + (c - a) * fy + (a - b - c + d) * fx * fy; }
  function fbm(x, y, o = 4) { let s = 0, a = 0.5, f = 1; for (let k = 0; k < o; k++) { s += a * (vn(x * f, y * f) * 2 - 1); a *= 0.5; f *= 2.03; } return s; }
  function cellEdge(x, y) { // distance to the nearest crack between cells (for cracked crusts)
    const i = Math.floor(x), j = Math.floor(y); let d1 = 9, d2 = 9;
    for (let b = -1; b <= 1; b++) for (let a = -1; a <= 1; a++) { const px = i + a + h2(i + a, j + b) * 0.9, py = j + b + h2(j + b + 7, i + a + 3) * 0.9, d = Math.hypot(x - px, y - py); if (d < d1) { d2 = d1; d1 = d; } else if (d < d2) d2 = d; }
    return d2 - d1;
  }
  const C = (hex) => new THREE.Color(hex);
  const lerpC = (a, b, t) => a.clone().lerp(b, Math.max(0, Math.min(1, t)));
  const std = (o) => { const m = new THREE.MeshStandardMaterial(o); m.envMapIntensity = o.env ?? 0.45; return m; };
  const glowM = (hex, k, glow) => { const m = new THREE.MeshStandardMaterial({ color: hex, emissive: hex, emissiveIntensity: k, roughness: 0.5 }); m.userData.glow = glow || hex; return m; };
  const vcol = std({ color: '#ffffff', roughness: 0.93, vertexColors: true });
  const vcolGloss = std({ color: '#ffffff', roughness: 0.42, metalness: 0.1, vertexColors: true, env: 0.8 });

  // A ground disc out to rMax: height(r, a, x, z) and colour(r, a, x, z, y) per vertex.
  function disc(rMax, height, colour, mat = vcol, rings = 120, segs = 220) {
    const pos = [], col = [], idx = [];
    for (let i = 0; i <= rings; i++) {
      const r = rMax * (i / rings) ** 1.15;
      for (let k = 0; k < segs; k++) {
        const a = (k / segs) * Math.PI * 2, x = Math.cos(a) * r, z = Math.sin(a) * r, y = height(r, a, x, z);
        pos.push(x, y, z); const c = colour(r, a, x, z, y); col.push(c.r, c.g, c.b);
      }
    }
    for (let i = 0; i < rings; i++) for (let k = 0; k < segs; k++) {
      const a = i * segs + k, b = i * segs + (k + 1) % segs, c = a + segs, d = b + segs;
      idx.push(a, b, c, b, d, c);
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3)); g.setIndex(idx); g.computeVertexNormals();
    return mesh(g, mat, 0, 0, 0, { cast: true });
  }
  // a lumpy rock: an icosphere pushed about, squashed
  function lump(r, x, y, z, mat, o = {}) {
    const g = new THREE.IcosahedronGeometry(r, o.detail ?? 3), pos = g.attributes.position, v = new THREE.Vector3();
    const bumps = Array.from({ length: 8 }, () => [new THREE.Vector3(R(-1, 1), R(-1, 1), R(-1, 1)).normalize(), R(-0.3, 0.3)]);
    const cols = [];
    for (let i = 0; i < pos.count; i++) {
      v.fromBufferAttribute(pos, i); const d = v.clone().normalize(); let k = 1;
      for (const [b, a] of bumps) k += a * Math.max(0, d.dot(b)) ** 3;
      k += 0.08 * Math.sin(v.x * 9.1 + v.z * 5.3) * Math.sin(v.y * 7.7);
      v.multiplyScalar(k); v.y *= o.flat ?? 0.7; pos.setXYZ(i, v.x, v.y, v.z);
      const c = o.colour ? o.colour(v.x + x, v.y + y, v.z + z, d) : C('#ffffff'); cols.push(c.r, c.g, c.b);
    }
    g.setAttribute('color', new THREE.Float32BufferAttribute(cols, 3));
    g.computeVertexNormals();
    return mesh(g, mat, x, y, z, { dirt: 0 });
  }

  const RM = 4.7; // the disc's reach: its edge fades into the ground in finishing
  if (V === 'a') {
    const cinder = C('#221d1a'), ash = C('#34302c'), dark = C('#0e0a08'), sul = C('#a8892a'), sul2 = C('#cdb452'), sinter = C('#a8a294'), rust = C('#6a3418');
    const H = (r, a, x, z) => {
      const n = fbm(x * 0.9 + 3, z * 0.9 + 1) * 0.22 + fbm(x * 3.1, z * 3.1, 3) * 0.06;
      const cone = 1.55 * Math.exp(-(((r - 1.35) / (r < 1.35 ? 0.62 : 1.25)) ** 2));
      const throat = r < 1.0 ? -0.55 * (1 - r / 1.0) ** 1.5 : 0;
      return Math.max(0, cone + throat + n * Math.min(1, r / 1.2)) * (1 - Math.max(0, (r - 3.9) / 0.8));
    };
    disc(RM, H, (r, a, x, z, y) => {
      let c = lerpC(cinder, ash, 0.3 + 0.5 * fbm(x * 1.7, z * 1.7) + (r - 2.4) * 0.25);
      c = lerpC(c, dark, (1 - r / 0.95) * 1.6);
      // sulphur and sinter crusting the rim, in patches, more on the sunny (north-west) side
      const rim = Math.exp(-(((r - 1.3) / 0.55) ** 2)), sun = 0.5 - 0.5 * Math.cos(a - 3.93);
      const ns = fbm(x * 2.4 + 9, z * 2.4 + 4) + 0.35 * rim + 0.2 * sun - 0.15;
      if (ns > 0.12) c = lerpC(c, lerpC(sul, sul2, fbm(x * 6, z * 6) + 0.4), Math.min(0.85, (ns - 0.12) * 3) * rim * (0.6 + 0.6 * vn(x * 9, z * 9)));
      const nw = fbm(x * 3 + 20, z * 3) + 0.3 * rim;
      if (nw > 0.33) c = lerpC(c, sinter, Math.min(1, (nw - 0.33) * 5) * rim);
      const st = fbm(a * 4, r * 0.8 + 11);
      if (st > 0.22 && r > 1.6) c = lerpC(c, rust, (st - 0.22) * 2.2 * Math.exp(-(((r - 2.2) / 0.9) ** 2)));
      return c;
    });
    const ember = glowM('#c8401a', 0.35, '#ff7a30');
    const g = new THREE.CircleGeometry(0.42, 32); g.rotateX(-Math.PI / 2); mesh(g, ember, 0, H(0.1, 0, 0.1, 0) + 0.02, 0, { dirt: 0, cast: false });
    const ember2 = glowM('#e07a30', 0.5, '#ffc060');
    for (let k = 0; k < 6; k++) { const a = R(0, 6.28), d = R(0, 0.3); const s = new THREE.SphereGeometry(R(0.05, 0.1), 8, 6); mesh(s, ember2, Math.cos(a) * d, H(d, a, 0, 0) + 0.04, Math.sin(a) * d, { dirt: 0, cast: false }); }
    // cinders and bombs strewn on the flanks
    const bomb = std({ color: '#2a2320', roughness: 0.85, vertexColors: true });
    for (let k = 0; k < 26; k++) { const a = R(0, 6.28), r = R(2.0, 4.2), x = Math.cos(a) * r, z = Math.sin(a) * r; lump(R(0.1, 0.24), x, H(r, a, x, z) + 0.02, z, bomb, { detail: 1 }); }
  } else if (V === 'b') {
    const black = C('#141111'), glass = C('#221d1c'), rust = C('#5a2414'), ashy = C('#2e2a27');
    const H = (r, a, x, z) => {
      const skirt = 0.75 * Math.exp(-((r / 2.4) ** 2));
      const ropes = 0.03 * Math.cos(r * 9 + fbm(x * 0.8, z * 0.8) * 7) * Math.min(1, r / 1.2) * Math.exp(-((r / 3.6) ** 2));
      return Math.max(0, skirt + ropes + fbm(x * 2.2, z * 2.2, 3) * 0.08) * (1 - Math.max(0, (r - 3.9) / 0.8));
    };
    disc(RM, H, (r, a, x, z, y) => {
      let c = lerpC(black, glass, 0.5 + fbm(x * 3, z * 3));
      c = lerpC(c, ashy, (r - 2.6) * 0.6 + 0.3 * fbm(x * 1.2, z * 1.2));
      const rr = fbm(x * 1.6 + 5, z * 1.6 + 2); if (rr > 0.15) c = lerpC(c, rust, (rr - 0.15) * 2.5 * Math.exp(-((r / 2.8) ** 2)));
      return c;
    }, vcolGloss);
    // the chimney: rings of spatter lumps, narrowing as they rise, round a glowing mouth
    const spat = std({ color: '#ffffff', roughness: 0.38, metalness: 0.15, vertexColors: true, env: 0.9 });
    const lc = (x, y, z, d) => { let c = lerpC(black, glass, 0.5 + fbm(x * 4, z * 4 + y)); if (d.y > 0.3 && fbm(x * 3 + 7, z * 3) > 0.12) c = lerpC(c, rust, 0.7); return c; };
    const rings = [[1.05, 0.55, 10, 0.48], [0.95, 1.0, 9, 0.42], [0.85, 1.42, 8, 0.36], [0.78, 1.8, 8, 0.3], [0.72, 2.1, 7, 0.24]];
    for (const [rr, y, n, s] of rings) for (let k = 0; k < n; k++) {
      const a = (k / n) * 6.28 + R(-0.2, 0.2) + y; const r = rr + R(-0.08, 0.1);
      lump(s * R(0.85, 1.2), Math.cos(a) * r, y + R(-0.05, 0.08), Math.sin(a) * r, spat, { colour: lc, flat: 0.75, detail: 2 });
    }
    // the mouth: molten light inside, a lip of glowing spatter
    const melt = glowM('#c83a14', 0.42, '#ff6a22');
    const g = new THREE.CircleGeometry(0.62, 32); g.rotateX(-Math.PI / 2); mesh(g, melt, 0, 1.95, 0, { dirt: 0, cast: false });
    const hot = glowM('#e0782c', 0.55, '#ffc45a');
    for (let k = 0; k < 9; k++) { const a = R(0, 6.28), d = R(0.1, 0.45); mesh(new THREE.SphereGeometry(R(0.06, 0.13), 8, 6), hot, Math.cos(a) * d, 2.0, Math.sin(a) * d, { dirt: 0, cast: false }); }
    // a dribble of glowing spatter down the south-east flank
    const drip = glowM('#b8441c', 0.35, '#ff7a30');
    for (let k = 0; k < 7; k++) { const t = k / 7; mesh(new THREE.SphereGeometry(0.11 - t * 0.04, 8, 6), drip, 0.62 + t * 0.95, 2.0 - t * 1.6, 0.55 + t * 0.85, { dirt: 0, cast: false }); }
    const bomb = std({ color: '#ffffff', roughness: 0.5, vertexColors: true });
    for (let k = 0; k < 22; k++) { const a = R(0, 6.28), r = R(1.7, 4.1), x = Math.cos(a) * r, z = Math.sin(a) * r; lump(R(0.08, 0.2), x, H(r, a, x, z) + 0.02, z, bomb, { detail: 1, colour: lc }); }
  } else {
    const cream = C('#6e665a'), pale = C('#8a8272'), ochre = C('#7a5222'), rust = C('#5e2c14'), grey = C('#2e2b28'), sul = C('#c8a824'), sul2 = C('#e8d460'), dark = C('#2a1a12');
    const H = (r, a, x, z) => {
      const mound = 0.8 * Math.exp(-((r / 2.3) ** 2));
      const fis = Math.exp(-(((z * 1.0 + 0.25 * Math.sin(x * 1.6)) / 0.22) ** 2)) * Math.exp(-((x / 1.5) ** 2));
      const crack = Math.max(0, 0.06 - cellEdge(x * 1.5 + 4, z * 1.5 + 4)) * 2.2;
      return Math.max(0, mound - 0.5 * fis - crack * Math.exp(-((r / 3) ** 2)) + fbm(x * 2, z * 2, 3) * 0.05) * (1 - Math.max(0, (r - 3.9) / 0.8));
    };
    disc(RM, H, (r, a, x, z, y) => {
      let c = lerpC(cream, pale, 0.5 + fbm(x * 2.5, z * 2.5));
      // bands of iron staining running out from the vent, grey ash at the edge
      const band = fbm(a * 3 + 2, r * 1.4);
      c = lerpC(c, ochre, Math.max(0, band + 0.1) * 1.6 * Math.exp(-((r / 2.6) ** 2)));
      c = lerpC(c, rust, Math.max(0, band - 0.18) * 2.6 * Math.exp(-((r / 2.0) ** 2)));
      c = lerpC(c, grey, (r - 1.9) * 0.6);
      const fis = Math.exp(-(((z * 1.0 + 0.25 * Math.sin(x * 1.6)) / 0.5) ** 2)) * Math.exp(-((x / 1.8) ** 2));
      const ns = fbm(x * 3 + 8, z * 3 + 1) + fis * 0.8 - 0.2;
      if (ns > 0) c = lerpC(c, lerpC(sul, sul2, fbm(x * 7, z * 7) + 0.4), Math.min(1, ns * 3.5) * Math.min(1, fis * 1.8 + 0.2));
      const fin = Math.exp(-(((z * 1.0 + 0.25 * Math.sin(x * 1.6)) / 0.16) ** 2)) * Math.exp(-((x / 1.4) ** 2));
      c = lerpC(c, dark, fin * 1.3);
      const crack = Math.max(0, 0.06 - cellEdge(x * 1.5 + 4, z * 1.5 + 4)) * 14 * Math.exp(-((r / 3) ** 2));
      return lerpC(c, C('#5a4a38'), crack);
    });
    // the fissure's light, down in it
    const melt = glowM('#b8361a', 0.4, '#ff5a1c');
    const g = new THREE.PlaneGeometry(2.4, 0.16, 24, 1); g.rotateX(-Math.PI / 2);
    const pp = g.attributes.position; for (let i = 0; i < pp.count; i++) { const x = pp.getX(i); pp.setZ(i, pp.getZ(i) * Math.exp(-((x / 1.3) ** 2)) * 1.4 - 0.25 * Math.sin(x * 1.6)); }
    mesh(g, melt, 0, 0.42, 0, { dirt: 0, cast: false });
    // sulphur crystals: little yellow needles in clusters along the fissure
    const xm = std({ color: '#f2d43a', roughness: 0.3, metalness: 0, flatShading: true, emissive: '#3a2a00', emissiveIntensity: 0.4 });
    for (let k = 0; k < 70; k++) {
      const x = R(-1.6, 1.6), z = -0.25 * Math.sin(x * 1.6) + R(-0.75, 0.75) * (Math.abs(R(-1, 1)) + 0.3);
      if (Math.abs(z + 0.25 * Math.sin(x * 1.6)) < 0.18) continue;
      const r = Math.hypot(x, z), a = Math.atan2(z, x), len = R(0.12, 0.3);
      const geo = new THREE.ConeGeometry(R(0.035, 0.06), len, 5); geo.translate(0, len / 2, 0);
      const m = mesh(geo, xm, x, H(r, a, x, z) - 0.02, z, { dirt: 0 }); m.rotation.set(R(-0.6, 0.6), R(0, 6), R(-0.6, 0.6));
    }
  }
  const sg = new THREE.PlaneGeometry(40, 40); sg.rotateX(-Math.PI / 2);
  const sh = new THREE.Mesh(sg, new THREE.ShadowMaterial({ opacity: 0.42 })); sh.position.y = -0.01; sh.receiveShadow = true; L.getRoot().add(sh);
  const el = 70 * Math.PI / 180, cam = new THREE.OrthographicCamera(-W / 2, W / 2, W / 2, -W / 2, 0.1, 400);
  cam.position.set(0, Math.sin(el) * 120, Math.cos(el) * 120); cam.lookAt(0, 0.6, 0); cam.updateProjectionMatrix();
  L.getScene().traverse(o => { if (o.isDirectionalLight && o.castShadow) { const c = o.shadow.camera; c.left = c.bottom = -12; c.right = c.top = 12; c.far = 90; c.updateProjectionMatrix(); } });
  L.useCamera(cam);
}
