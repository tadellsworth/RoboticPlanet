// The plain facts of a scene, for a picture that is painted and lit afterwards (?gbuf=1: terrain/space_lit.py, ART_GUIDE.md
// "Space: the shared look"). Instead of a finished photograph, the scene gives, px by px and unsmoothed:
//   pos-x, pos-y, pos-z   where the surface is, in world units (16 bits over -64..64, high byte in red, low in green)
//   nrm                   which way it faces (0.5 + 0.5 n)
//   base                  its paint's own colour, no light on it (a lamp: its light's colour)
//   kind                  red: what it is (KIND below, x 16), green: how strongly a lamp shines (x 32), blue: which part it is
//   sun                   Corvane's light on it with the shadows cast on it (red)
//   sky                   how much of the open sky it sees (red): soft light from all round, dark in the corners
// The camera, the frame and the marks stay the scene's own. sun=x,y,z sets another light. Nothing else in the scene changes.
export const KIND = { paint: 1, plain: 2, steel: 3, hazard: 4, emit: 5, ribbed: 6, rough: 7, grating: 8, grille: 9, glass: 10, pad: 11 };

export function gbuffer(L, { renderer, scene, camera, root, params, N }) {
  const { THREE } = L, gl = renderer, n = +(params.get('px') || N * 2), extra = {};
  const parts = []; let id = 0;
  scene.traverse((o) => { if (!o.isMesh) return; const ms = Array.isArray(o.material) ? o.material : [o.material]; if (o.userData.decal || ms.some((m) => m.transparent)) { o.visible = false; return; } parts.push([o, o.material, ++id]); });
  scene.environment = null; gl.toneMapping = THREE.NoToneMapping; gl.outputColorSpace = THREE.LinearSRGBColorSpace; gl.setClearColor(0, 0);
  const rt = new THREE.WebGLRenderTarget(n, n, { type: THREE.FloatType, minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter, samples: 0 }), buf = new Float32Array(n * n * 4);
  const shoot = () => { gl.setRenderTarget(rt); gl.clear(); gl.render(scene, camera); gl.readRenderTargetPixels(rt, 0, 0, n, n, buf); gl.setRenderTarget(null); return buf; };
  const shader = (out, side) => new THREE.ShaderMaterial({ side: side ?? THREE.DoubleSide, uniforms: { base: { value: new THREE.Vector3() }, kind: { value: new THREE.Vector3() } },
    vertexShader: 'varying vec3 vP; varying vec3 vN; void main() { vec4 w = modelMatrix * vec4(position, 1.0); vP = w.xyz; vN = normalize(mat3(modelMatrix) * normal); gl_Position = projectionMatrix * viewMatrix * w; }',
    fragmentShader: `uniform vec3 base; uniform vec3 kind; varying vec3 vP; varying vec3 vN; void main() { vec3 nn = normalize(vN) * (gl_FrontFacing ? 1.0 : -1.0); gl_FragColor = vec4(${out}, 1.0); }` });
  const srgb = (hex) => { const v = parseInt(String(hex).slice(1), 16); return [(v >> 16) / 255, ((v >> 8) & 255) / 255, (v & 255) / 255]; };
  const pass = (out, side) => { for (const [o, m, k] of parts) { const one = (q) => { const s = shader(out, side), u = q.userData || {}, b = u.glow || u.base || '#' + (q.color ? q.color.getHexString() : '808080'); s.uniforms.base.value.set(...srgb(b)); s.uniforms.kind.value.set((u.glow ? KIND.emit : KIND[u.kind] || KIND.plain) * 16 / 255, Math.min(1, (u.glow ? q.emissiveIntensity || 1 : 0) * 32 / 255), ((k * 37) % 255) / 255); return s; }; o.material = Array.isArray(m) ? m.map(one) : one(m); } return shoot(); };
  const png = (f) => { const c = document.createElement('canvas'); c.width = c.height = n; const g = c.getContext('2d'), im = g.createImageData(n, n), d = im.data; for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) { const a = ((n - 1 - y) * n + x) * 4, b = (y * n + x) * 4; f(a, d, b); d[b + 3] = 255; } g.putImageData(im, 0, 0); return c.toDataURL('image/png'); };
  // where (alpha = is anything there: kept in blue)
  pass('vP');
  for (const [k, nm] of [[0, 'pos-x'], [1, 'pos-y'], [2, 'pos-z']]) extra[nm] = png((a, d, b) => { const v = Math.max(0, Math.min(65535, Math.round((buf[a + k] + 64) * 512))); d[b] = v >> 8; d[b + 1] = v & 255; d[b + 2] = buf[a + 3] > 0.5 ? 255 : 0; });
  const three = (a, d, b) => { for (let k = 0; k < 3; k++) d[b + k] = Math.round(Math.max(0, Math.min(1, buf[a + k])) * 255); };
  pass('nn * 0.5 + 0.5'); extra.nrm = png(three);
  // (the lamps are taken as the finished photographs always showed them: the kit's faceted hulls are open from above, and a strip
  // just under their skin shines through; here the skin is there, and the lamp lies on it)
  pass('base', THREE.FrontSide); const fb = buf.slice(); pass('kind', THREE.FrontSide); const fk = buf.slice(), lamp = (a) => Math.round(fk[a] * 255 / 16) === KIND.emit;
  pass('base'); for (let a = 0; a < buf.length; a += 4) if (lamp(a)) for (let k = 0; k < 3; k++) buf[a + k] = fb[a + k]; extra.base = png(three);
  pass('kind'); for (let a = 0; a < buf.length; a += 4) if (lamp(a)) for (let k = 0; k < 3; k++) buf[a + k] = fk[a + k]; extra.kind = png(three);
  // light: white all over, one light at a time, with its shadows
  scene.traverse((o) => { if (o.isLight) o.visible = false; });
  const white = new THREE.MeshLambertMaterial({ color: 0xffffff, side: THREE.DoubleSide }); for (const [o] of parts) o.material = white;
  const box = new THREE.Box3(); for (const [o] of parts) box.expandByObject(o); const c = box.getCenter(new THREE.Vector3()), r = box.getSize(new THREE.Vector3()).length() / 2 + 1;
  const li = new THREE.DirectionalLight(0xffffff, Math.PI); li.castShadow = true; scene.add(li, li.target); li.target.position.copy(c);
  const sc = li.shadow.camera; sc.left = sc.bottom = -r; sc.right = sc.top = r; sc.near = 1; sc.far = 4 * r + 2;
  gl.shadowMap.enabled = true; gl.shadowMap.type = THREE.PCFSoftShadowMap;
  const light = (dir, map, soft) => { if (li.shadow.map) { li.shadow.map.dispose(); li.shadow.map = null; } li.shadow.mapSize.set(map, map); li.shadow.radius = soft; li.shadow.bias = -Math.max(0.07, 5 * r / map) / (4 * r + 1); li.shadow.normalBias = 0; li.position.copy(c).addScaledVector(new THREE.Vector3(...dir).normalize(), 2 * r); li.updateMatrixWorld(); li.target.updateMatrixWorld(); sc.updateProjectionMatrix(); gl.shadowMap.needsUpdate = true; return shoot(); };
  const S = (params.get('sun') || '-0.62,0.53,-0.58').split(',').map(Number); light(S, 4096, 1.5); extra.sun = png(three);
  const acc = new Float32Array(n * n), M = +(params.get('rays') || 40); // (evenly over the half dome, more of them high up, as a flat roof would weigh them)
  for (let k = 0; k < M; k++) { const u = (k + 0.5) / M, h = Math.sqrt(1 - u), t = k * 2.39996, s = Math.sqrt(u); light([Math.cos(t) * s, h, Math.sin(t) * s], 1024, 2); for (let i = 0; i < n * n; i++) acc[i] += buf[i * 4] / h; }
  extra.sky = png((a, d, b) => { d[b] = d[b + 1] = d[b + 2] = Math.min(255, Math.round(acc[a / 4] / M * 200)); }); // (200 = the whole sky)
  return extra;
}
