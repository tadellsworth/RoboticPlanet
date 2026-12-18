// Design options for two resources still drawn in code: the Energy crop (`crop`) and the Uranium deposit (`uranium`).
// Seen like the groves and plants (orthographic, 70° down, light from the top-left) on a transparent shadow catcher, so
// they lay over any ground; one tile is 10 world units, the frame 10 units across (one tile, 256 px after finishing).
//   ?c=crop&v=a   Pod rows: three rows of leafy stalks, each crowned with a cluster of glowing pink energy pods
//   ?c=crop&v=b   Bulb lilies: six rosettes of broad leaves, each holding up one fat translucent pink energy bulb
//   ?c=crop&v=c   Pod spikes: upright plants with strap leaves and tall spikes beaded with small pink pods
//   ?c=uranium&v=a  Pitchblende outcrop: lumpy black ore rock bristling with bright green crystals
//   ?c=uranium&v=b  Uraninite cubes: a heap of dark metallic cubic crystals, green light seeping between them
//   ?c=uranium&v=c  Glow fissure: a low mound crusted yellow-green, split by glowing green fissures round a vent
// The glow pass (the pods' and crystals' light) becomes a -glow image for the night glow map.
export const config = { pad: false, size: 512 };
export default function (L) {
  const { THREE, M, mesh, sphere, rnd } = L;
  const p = new URLSearchParams(location.search), C = p.get('c') || 'crop', V = p.get('v') || 'a', W = +(p.get('W') || 10);
  L.seed(C === 'crop' ? 501 + V.charCodeAt(0) : 901 + V.charCodeAt(0));
  const R = (a, b) => a + (b - a) * rnd();
  const std = (o) => { const m = new THREE.MeshStandardMaterial(o); m.envMapIntensity = o.env ?? 0.5; return m; };
  const glowM = (hex, k, glow, o = {}) => { const m = new THREE.MeshStandardMaterial({ color: hex, emissive: hex, emissiveIntensity: k, roughness: o.rough ?? 0.35, metalness: 0, flatShading: !!o.flat }); m.envMapIntensity = 0.8; m.userData.glow = glow || hex; return m; };

  // a smooth tube through points, radius r(t)
  function tube(pts, rf, mat, seg = 24, radial = 7) {
    const c = new THREE.CatmullRomCurve3(pts.map(q => new THREE.Vector3(...q)));
    const g = new THREE.TubeGeometry(c, seg, 1, radial, false), pos = g.attributes.position, nrm = g.attributes.normal;
    for (let i = 0; i <= seg; i++) { const t = i / seg, q = c.getPointAt(t), rr = rf(t); for (let j = 0; j <= radial; j++) { const k = i * (radial + 1) + j; pos.setXYZ(k, q.x + nrm.getX(k) * rr, q.y + nrm.getY(k) * rr, q.z + nrm.getZ(k) * rr); } }
    g.computeVertexNormals();
    return mesh(g, mat, 0, 0, 0, { dirt: 0 });
  }
  // a strap leaf along a spine, width w(t), folded a little along its midrib
  function leaf(spine, wf, mat, fold = 0.25) {
    const c = new THREE.CatmullRomCurve3(spine.map(q => new THREE.Vector3(...q))), n = 20, pos = [], idx = [];
    const up = new THREE.Vector3(0, 1, 0);
    for (let i = 0; i <= n; i++) {
      const t = i / n, q = c.getPointAt(t), tg = c.getTangentAt(t), sd = new THREE.Vector3().crossVectors(tg, up).normalize(), nu = new THREE.Vector3().crossVectors(sd, tg).normalize(), w = wf(t);
      for (const s of [-1, 0, 1]) { const v = q.clone().addScaledVector(sd, s * w).addScaledVector(nu, Math.abs(s) * w * fold); pos.push(v.x, v.y, v.z); }
    }
    for (let i = 0; i < n; i++) for (let j = 0; j < 2; j++) { const a = i * 3 + j, b = a + 3; idx.push(a, b, a + 1, a + 1, b, b + 1); }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(idx); g.computeVertexNormals();
    const m = mesh(g, mat, 0, 0, 0, { dirt: 0.25, dirtH: 1.5 }); m.material.side = THREE.DoubleSide; return m;
  }
  // a lumpy rock: an icosphere pushed about by a few random dents and bumps, squashed
  function rock(r, x, z, mat, o = {}) {
    const g = new THREE.IcosahedronGeometry(r, o.detail ?? 3), pos = g.attributes.position;
    const bumps = Array.from({ length: 7 }, () => [new THREE.Vector3(R(-1, 1), R(-1, 1), R(-1, 1)).normalize(), R(-0.22, 0.22)]);
    const v = new THREE.Vector3();
    for (let i = 0; i < pos.count; i++) {
      v.fromBufferAttribute(pos, i); const d = v.clone().normalize(); let k = 1;
      for (const [b, a] of bumps) k += a * Math.max(0, d.dot(b)) ** 3;
      k += 0.05 * Math.sin(v.x * 5.1 + v.z * 3.3) * Math.sin(v.y * 4.7);
      v.multiplyScalar(k); v.y *= o.flat ?? 0.6; pos.setXYZ(i, v.x, v.y, v.z);
    }
    g.computeVertexNormals();
    return mesh(g, mat, x, o.y ?? -r * 0.12, z, { dirt: 0.4, dirtH: r });
  }
  function hexCrystal(r, len, mat, x, y, z, tilt, yaw) {
    const g = new THREE.Group(); g.position.set(x, y, z); g.rotation.set(0, yaw, 0); L.getRoot().add(g);
    const h = new THREE.Group(); h.rotation.z = tilt; g.add(h);
    const body = new THREE.CylinderGeometry(r, r * 1.05, len, 6, 1); body.translate(0, len / 2, 0);
    const cone = new THREE.ConeGeometry(r, r * 1.6, 6, 1); cone.translate(0, len + r * 0.8, 0);
    for (const geo of [body, cone]) { const m = new THREE.Mesh(geo, mat); m.castShadow = true; m.receiveShadow = true; h.add(m); }
  }

  if (C === 'crop') {
    const stemM = std({ color: '#4d7a32', roughness: 0.6 });
    const leafA = std({ color: '#4f8a34', roughness: 0.6 }), leafB = std({ color: '#3a7030', roughness: 0.6 }), leafC = std({ color: '#679a3e', roughness: 0.6 });
    const leaves = [leafA, leafB, leafC];
    const pod = glowM('#e8336a', 0.16, '#ff4f86'), podHi = glowM('#ff6e98', 0.22, '#ff7aa2');
    const plant = (x, z, s) => {
      const H = R(2.0, 2.6) * s, lean = R(-0.15, 0.15);
      tube([[x, 0, z], [x + lean * 0.5, H * 0.5, z], [x + lean, H, z]], t => 0.09 * s * (1 - 0.4 * t), stemM, 12, 6);
      const nl = 5 + Math.floor(rnd() * 3);
      for (let k = 0; k < nl; k++) {
        const a = (k / nl) * Math.PI * 2 + R(-0.3, 0.3), y0 = R(0.2, 0.9) * H * 0.6, ll = R(1.1, 1.7) * s;
        leaf([[x, y0, z], [x + Math.cos(a) * ll * 0.5, y0 + 0.45 * s, z + Math.sin(a) * ll * 0.5], [x + Math.cos(a) * ll, y0 - 0.15, z + Math.sin(a) * ll]], t => 0.2 * s * Math.sin(Math.PI * Math.min(1, t * 1.05)) + 0.015, leaves[k % 3], 0.2);
      }
      return [x + lean, H, z];
    };
    if (V === 'a') {
      for (const [zr, n] of [[-1.9, 3], [1.9, 3]]) for (let k = 0; k < n; k++) {
        const x = -2.9 + k * 2.9 + R(-0.25, 0.25), z = zr + R(-0.25, 0.25);
        const top = plant(x, z, R(1.45, 1.65));
        for (let q = 0; q < 5; q++) { const a = q * 1.4 + rnd(), d = q ? 0.36 : 0; sphere(R(0.32, 0.42), q ? pod : podHi, top[0] + Math.cos(a) * d, top[1] + (q ? -0.08 : 0.12), top[2] + Math.sin(a) * d, { dirt: 0 }); }
      }
    } else if (V === 'b') {
      const bulb = glowM('#e8336a', 0.2, '#ff4f86', { rough: 0.15 });
      for (const [x, z] of [[-2.2, -2.0], [2.3, -2.2], [-2.3, 2.0], [2.2, 2.2]]) {
        const s = R(1.4, 1.55);
        for (let k = 0; k < 7; k++) {
          const a = (k / 7) * Math.PI * 2 + R(-0.2, 0.2), ll = R(1.4, 1.9) * s;
          leaf([[x, 0.05, z], [x + Math.cos(a) * ll * 0.45, 0.65 * s, z + Math.sin(a) * ll * 0.45], [x + Math.cos(a) * ll, 0.15, z + Math.sin(a) * ll]], t => 0.42 * s * Math.sin(Math.PI * Math.min(1, t * 1.05)) + 0.02, leaves[k % 3], 0.35);
        }
        const H = 1.5 * s;
        tube([[x, 0, z], [x + 0.1, H * 0.6, z], [x, H, z]], t => 0.1 * (1 - 0.3 * t), stemM, 10, 6);
        const g = new THREE.SphereGeometry(0.62 * s, 28, 18); g.scale(1, 1.18, 1);
        mesh(g, bulb, x, H + 0.55 * s, z, { dirt: 0 });
        sphere(0.17 * s, podHi, x - 0.2 * s, H + 0.95 * s, z + 0.25 * s, { dirt: 0 });
      }
    } else {
      const bead = glowM('#e8336a', 0.16, '#ff4f86');
      for (const [x, z] of [[-2.5, -2.4], [2.4, -2.2], [0, 0.2], [-2.6, 2.6], [2.5, 2.7]]) {
        const s = R(1.3, 1.5), H = R(2.8, 3.4) * s, lean = R(-0.2, 0.2);
        for (let k = 0; k < 5; k++) {
          const a = (k / 5) * Math.PI * 2 + R(-0.3, 0.3), y0 = R(0.1, 0.8), ll = R(1.3, 1.8) * s;
          leaf([[x, y0, z], [x + Math.cos(a) * ll * 0.4, y0 + 0.7 * s, z + Math.sin(a) * ll * 0.4], [x + Math.cos(a) * ll, y0 + 0.1, z + Math.sin(a) * ll]], t => 0.16 * s * Math.sin(Math.PI * Math.min(1, t * 1.05)) + 0.015, leaves[k % 3], 0.15);
        }
        tube([[x, 0, z], [x + lean * 0.5, H * 0.5, z], [x + lean, H, z]], t => 0.08 * s * (1 - 0.4 * t), stemM, 12, 6);
        for (let q = 0; q < 16; q++) { const t = 0.55 + 0.45 * q / 16, a = q * 2.4; sphere(0.2 * s * (1.1 - 0.4 * (q / 16)), bead, x + lean * t * t + Math.cos(a) * 0.13, H * t, z + Math.sin(a) * 0.13, { dirt: 0 }); }
      }
    }
  } else {
    const dark = std({ color: '#2a2724', roughness: 0.78, metalness: 0.15 });
    const darker = std({ color: '#1d1b19', roughness: 0.6, metalness: 0.35 });
    const green = glowM('#4fc21a', 0.32, '#9dff3a', { rough: 0.12, flat: true });
    const greenHi = glowM('#8ee63a', 0.42, '#c6ff6a', { rough: 0.1, flat: true });
    if (V === 'a') {
      rock(2.3, -0.3, 0.2, dark); rock(1.3, 2.1, 1.2, dark); rock(1.0, -2.5, 1.6, dark, { detail: 2 }); rock(0.7, 1.6, -1.9, dark, { detail: 2 });
      for (const [x, z, n, s] of [[-0.4, -0.2, 7, 1], [2.0, 0.9, 4, 0.7], [-2.4, 1.3, 3, 0.55], [1.5, -1.8, 3, 0.5]]) {
        const y = 0.9 * s + 0.4;
        for (let k = 0; k < n; k++) hexCrystal(R(0.16, 0.26) * s + 0.05, R(0.8, 1.7) * s, k % 3 ? green : greenHi, x + R(-0.5, 0.5) * s, y * R(0.6, 1), z + R(-0.5, 0.5) * s, R(-0.7, 0.7), R(0, 6.28));
      }
      for (let k = 0; k < 6; k++) rock(R(0.15, 0.3), R(-3.5, 3.5), R(-3, 3.3), dark, { detail: 1 });
    } else if (V === 'b') {
      rock(2.6, 0, 0.6, dark, { flat: 0.35 });
      const cubes = [[0, 0.95, 0.3, 1.3, 0.3], [-1.3, 0.6, 0.9, 1.0, -0.4], [1.3, 0.55, 1.0, 0.95, 0.6], [0.4, 0.5, -1.2, 0.9, 0.2], [-1.0, 0.45, -0.8, 0.75, 0.9], [1.8, 0.35, -0.5, 0.6, -0.2], [-2.0, 0.3, 1.9, 0.6, 0.3], [0.8, 1.9, 0.5, 0.7, 0.8], [-0.6, 1.6, 0.2, 0.6, -0.6]];
      for (const [x, y, z, s, a] of cubes) {
        const g = new THREE.BoxGeometry(s, s, s); const m = mesh(g, darker, x, y, z, { dirt: 0 }); m.rotation.set(R(-0.4, 0.4), a, R(-0.4, 0.4));
        // green light seeping from the seams: thin glowing slabs just under each cube
        const gg = new THREE.BoxGeometry(s * 1.1, s * 0.2, s * 1.1); const e = mesh(gg, greenHi, x, y - s * 0.4, z, { dirt: 0, cast: false }); e.rotation.copy(m.rotation);
      }
      for (let k = 0; k < 12; k++) hexCrystal(R(0.1, 0.18), R(0.4, 0.9), k % 2 ? green : greenHi, R(-1.8, 1.8), R(0.4, 1.2), R(-1.3, 1.8), R(-0.8, 0.8), R(0, 6.28));
    } else {
      // a low mound split by glowing fissures: the crust in pieces, the green showing between them
      const crust = std({ color: '#6a6440', roughness: 0.92 }), crust2 = std({ color: '#4e4a34', roughness: 0.92 });
      const base = new THREE.SphereGeometry(3.1, 48, 24, 0, Math.PI * 2, 0, Math.PI / 2); base.scale(1, 0.32, 0.9);
      mesh(base, green, 0, -0.05, 0.3, { dirt: 0, cast: false });
      const n = 9;
      for (let k = 0; k < n; k++) {
        const a0 = (k / n) * Math.PI * 2 + R(-0.15, 0.15), a1 = ((k + 1) / n) * Math.PI * 2 - 0.12;
        const g = new THREE.SphereGeometry(3.15, 18, 10, a0, a1 - a0, 0.28, Math.PI / 2 - 0.28); g.scale(1, 0.34, 0.92);
        mesh(g, k % 2 ? crust : crust2, 0, 0, 0.3, { dirt: 0.3, dirtH: 1 });
      }
      // the vent at the top
      const ring = new THREE.TorusGeometry(0.75, 0.32, 10, 24); ring.rotateX(Math.PI / 2); mesh(ring, crust2, 0, 0.95, 0.3, { dirt: 0 });
      sphere(0.62, greenHi, 0, 0.9, 0.3, { dirt: 0 });
      for (let k = 0; k < 8; k++) hexCrystal(R(0.08, 0.14), R(0.3, 0.7), green, R(-2.6, 2.6), 0.2, R(-2, 2.6), R(-0.8, 0.8), R(0, 6.28));
      for (let k = 0; k < 7; k++) rock(R(0.15, 0.32), R(-3.8, 3.8), R(-3, 3.6), crust2, { detail: 1 });
    }
  }
  const sg = new THREE.PlaneGeometry(40, 40); sg.rotateX(-Math.PI / 2);
  const sh = new THREE.Mesh(sg, new THREE.ShadowMaterial({ opacity: 0.42 })); sh.receiveShadow = true; L.getRoot().add(sh);
  const el = 70 * Math.PI / 180, cam = new THREE.OrthographicCamera(-W / 2, W / 2, W / 2, -W / 2, 0.1, 400);
  cam.position.set(0, Math.sin(el) * 120, Math.cos(el) * 120); cam.lookAt(0, 0.6, 0); cam.updateProjectionMatrix();
  L.getScene().traverse(o => { if (o.isDirectionalLight && o.castShadow) { const c = o.shadow.camera; c.left = c.bottom = -12; c.right = c.top = 12; c.far = 90; c.updateProjectionMatrix(); } });
  L.useCamera(cam);
}
