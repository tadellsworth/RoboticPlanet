// The Pressure Dome (concept, the ocean floor map): the air a colony's factories stand in on the sea bed. Three looks,
//   v=a "Geodesic"     triangular panes in a steel lattice on a concrete ring with stubby buttresses,
//   v=b "Diving Bell"  eight massive riveted ribs meeting at a brass crown with a great lamp under it, lens-like glass between,
//   v=c "Membrane"     a clear blister held up by air under a net of steel cables, moored by ballast blocks and winches,
// each in three states: state=whole | cracked | flooded.
// Radius 32 (6.4 tiles) on a ring to about 37, the floor at y = 0, +z the south (nearer the camera).
// view=game (default): orthographic 57 degrees, 12.8 px a unit (128 px a tile) at ss=1, the origin at 0.5, 0.52 of the frame.
//   The passes: 'uk' / 'uw' the UNDER layer (ring, floor, gates, the far side of the shell) on black and on white, 'ok' /
//   'ow' the OVER layer (glass, lattice, ribs, net in front; the under layer cut out of it) on black and on white, so its
//   alpha can be solved for; 'ug' / 'og' their glowing parts alone; 'spill' the light the dome throws on the sea bed,
//   with the lattice's own shadows in it.
// view=hero: one perspective shot of the whole thing with the real buildings inside, on a modelled sea bed: 'hero', 'hglow'
//   and 'hdepth' (the distance packed in RGB) for the water laid on afterwards.
// game=ring | gate: the parts the game draws (tools/render_pdome.sh): the ring closed all round over a clear floor, with no
//   gates, roads or things inside; or the four gates alone, each on its own bearing. hits=n: only the first n cracks.
// Marks: gate0..3 (E, S, W, N), crack0.. (where the bubbles stream), crown, sill.
const Q = new URLSearchParams(location.search);
const PART = Q.get('part') || 'both', LOOK = Q.get('v') || 'a', STATE = Q.get('state') || 'whole', HERO = Q.get('view') === 'hero', SS = +(Q.get('ss') || 2);
const GAME = Q.get('game') || '', HITS = +(Q.get('hits') || 9), GW = 1280, GH = HERO ? 1124 : 1120, PPU = 12.8;
const CRACK = STATE === 'cracked', FLOOD = STATE === 'flooded';
export const config = { pad: false, lights: false, w: GW * SS, h: GH * SS };
const PI = Math.PI, cos = Math.cos, sin = Math.sin;

export default async function (L) {
  const { THREE, M, TEAM } = L;
  const V3 = (x, y, z) => new THREE.Vector3(x, y, z);
  const scene = L.getScene(), root = L.getRoot(), R3 = L.getRenderer();
  L.seed(LOOK === 'a' ? 411 : LOOK === 'b' ? 522 : 633);
  const rnd = L.rnd, RR = (a, b) => a + (b - a) * rnd();
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v)), mix = (a, b, t) => a + (b - a) * t;
  const hash = (i, j = 0, k = 0) => { const s = sin(i * 127.1 + j * 311.7 + k * 74.7) * 43758.5453; return s - Math.floor(s); };
  const nc = { dirt: 0, cast: false };

  // ---- the layers
  const U = new THREE.Group(), UG = new THREE.Group(), O = new THREE.Group(), OG = new THREE.Group(), SEA = new THREE.Group(), BLD = new THREE.Group();
  root.add(U, UG, O, OG, SEA, BLD);
  const CAMDIR = V3(0, -sin(57 * PI / 180), -cos(57 * PI / 180));

  // ================================================================ camera
  let cam;
  if (HERO) {
    cam = new THREE.PerspectiveCamera(27, GW / GH, 5, 900);
    const az = +(Q.get('az') || (LOOK === 'b' ? 42 : 27)) * PI / 180, el = +(Q.get('el') || 30) * PI / 180, D = +(Q.get('dist') || 188);
    const at = V3(0, 3.5, 0); cam.position.set(at.x + D * cos(el) * sin(az), at.y + D * sin(el), at.z + D * cos(el) * cos(az)); cam.lookAt(at);
  } else {
    const W = GW / PPU, H = GH / PPU, cy = 0.52;
    cam = new THREE.OrthographicCamera(-W / 2, W / 2, H * cy, -H * (1 - cy), 1, 600);
    cam.position.copy(CAMDIR.clone().multiplyScalar(-260)); cam.up.set(0, 1, 0); cam.lookAt(0, 0, 0);
  }
  cam.updateMatrixWorld(); cam.updateProjectionMatrix(); L.useCamera(cam);

  // ================================================================ the dark water round it: what metal and glass reflect
  {
    const es = new THREE.Scene();
    const sky = new THREE.Mesh(new THREE.SphereGeometry(50, 32, 16), new THREE.ShaderMaterial({ side: THREE.BackSide, vertexShader: 'varying vec3 p; void main(){ p=normalize(position); gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }',
      fragmentShader: 'varying vec3 p; void main(){ float h=p.y; vec3 c=mix(vec3(.02,.05,.06), vec3(.10,.26,.32), smoothstep(-.4,.9,h)); c+=vec3(.5,.30,.14)*smoothstep(.0,-.8,h)*.35; gl_FragColor=vec4(c,1.); }' }));
    es.add(sky);
    const card = (x, y, z, w, h, c, k) => { const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ color: new THREE.Color(c).multiplyScalar(k), side: THREE.DoubleSide })); m.position.set(x, y, z); m.lookAt(0, 0, 0); es.add(m); };
    card(-22, 26, -8, 26, 9, '#bfeaf2', 6); card(24, 20, 12, 8, 20, '#7fc4d6', 3); card(2, 30, 20, 14, 5, '#cfeef4', 3.5); card(-26, 6, 18, 6, 14, '#ffcf90', 1.6);
    scene.environment = new THREE.PMREMGenerator(R3).fromScene(es, 0.03).texture;
  }
  R3.toneMappingExposure = 0.95;

  // ================================================================ materials
  const patina = (base, blot, k, rough, metal, seedN) => {
    L.seed(seedN);
    const map = L.canvasTex(512, (g, n) => {
      g.fillStyle = base; g.fillRect(0, 0, n, n);
      L.blotches(g, n, 80, 14, 90, 0.14); L.blotches(g, n, 40, 10, 60, 0.10, '255,235,190');
      for (const c of blot) L.blotches(g, n, 34, 8, 60, k, c);
      for (let i = 0; i < 40; i++) { const x = RR(0, n), y = RR(0, n), l = RR(30, 160), gr = g.createLinearGradient(0, y, 0, y + l); gr.addColorStop(0, `rgba(${blot[0]},0.4)`); gr.addColorStop(1, `rgba(${blot[0]},0)`); g.fillStyle = gr; g.fillRect(x, y, RR(2, 8), l); }
      L.speckle(g, n, 6000, 0.16);
    });
    const m = new THREE.MeshStandardMaterial({ map, roughness: rough, metalness: metal, vertexColors: true }); m.envMapIntensity = 1.0; return m;
  };
  const T = {
    conc: M.rough('#b3aca0'), concD: M.rough('#8a8479'), steel: M.paint('#8d979d', { metal: 0.35, rough: 0.48, rivets: false }), steelD: M.paint('#555d64', { metal: 0.4, rough: 0.5, rivets: false }),
    plate: M.paint('#717a80', { metal: 0.35, rough: 0.55 }), dark: M.plain('#17191c', 0.7, 0.3), rubber: M.plain('#121518', 0.8, 0.1), grate: M.grating, haz: M.hazard, chrome: M.chrome,
    white: M.paint('#d6d8d4', { rivets: false, rough: 0.45, metal: 0.1 }), whiteD: M.paint('#a7aeb0', { rivets: false, rough: 0.5, metal: 0.15 }), yellow: M.paint('#c49a2c', { rivets: false }),
    brass: patina('#d08a50', ['78,40,22', '70,112,100'], 0.18, 0.5, 0.62, 91), brassD: patina('#96603a', ['40,24,14', '56,100,90'], 0.28, 0.58, 0.55, 92), iron: patina('#5a5c5b', ['104,58,30', '40,66,64'], 0.26, 0.6, 0.45, 93), copper: patina('#8a4f2c', ['66,128,112', '40,22,14'], 0.4, 0.42, 0.8, 94),
    cable: M.plain('#aab6bb', 0.32, 0.85), sand: M.rough('#6f685c'),
  };
  L.seed(77);
  const AMB = '#ffa928', RED = '#ff3a20';
  const live = !FLOOD;
  const emits = new Map(), EM = (hex, k) => { const q = hex + k; if (!emits.has(q)) { const m = new THREE.MeshStandardMaterial({ color: '#000000', emissive: hex, emissiveIntensity: k, roughness: 0.6 }); m.envMapIntensity = 0; m.userData.glow = hex; emits.set(q, m); } return emits.get(q); };
  const E = {
    team: CRACK ? EM(AMB, 1.15) : FLOOD ? M.plain('#20323a', 0.35, 0.2) : EM(TEAM, 0.95),        // the ring's strips: they warn when it's cracked, die when it floods
    gate: FLOOD ? EM(TEAM, 0.8) : EM(TEAM, 1.05),                                                 // the gates' own (sealed, on their own cells)
    warm: live ? EM('#ffd9a0', CRACK ? 1.2 : 1.6) : M.plain('#2c2a26', 0.4, 0.1),
    hot: live ? EM('#ffe6bf', CRACK ? 1.6 : 2.4) : M.plain('#3a3833', 0.3, 0.2),
    white: EM('#dff6ff', 1.8), red: EM(RED, 1.7), amber: EM('#ffb347', 1.6), green: EM('#7dff9a', 2.0),
  };
  if (FLOOD) E.gate = EM(TEAM, 0.9);

  // ================================================================ modelling helpers
  // a section swept along frames: frames [{ p, u, v }] (the section's own axes in space), sec [[a, b] ...] counter-clockwise
  function loft(frames, sec, mat, o = {}) {
    const n = sec.length, m = frames.length, UVT = o.T ?? 4, pos = [], nor = [], uv = [], col = [], idx = [];
    const P = frames.map((f) => { const k = f.k ?? 1; return sec.map(([a, b]) => f.p.clone().addScaledVector(f.u, a * k).addScaledVector(f.v, b * k)); });
    const cum = [0]; for (let j = 1; j < m; j++) cum.push(cum[j - 1] + P[j][0].distanceTo(P[j - 1][0]));
    let per = 0; const loops = o.closed ? m : m - 1;
    const cen = frames.map((f, j) => P[j].reduce((s, q) => s.add(q), V3(0, 0, 0)).multiplyScalar(1 / n));
    for (let i = 0; i < n; i++) {
      const i2 = (i + 1) % n, da = sec[i2][0] - sec[i][0], db = sec[i2][1] - sec[i][1], ln = Math.hypot(da, db) || 1, base = pos.length / 3;
      for (let j = 0; j < m; j++) {
        const f = frames[j];
        for (const [q, w] of [[i, 0], [i2, 1]]) {
          const pt = P[j][q]; pos.push(pt.x, pt.y, pt.z);
          let nn; if (o.round) nn = pt.clone().sub(cen[j]).normalize(); else nn = f.u.clone().multiplyScalar(db / ln).addScaledVector(f.v, -da / ln).normalize();
          nor.push(nn.x, nn.y, nn.z); uv.push((per + w * ln) / UVT, cum[j] / UVT);
          const c = o.col ? o.col(pt, nn, j / (m - 1)) : 1; const cc = Array.isArray(c) ? c : [c, c, c]; col.push(...cc);
        }
      }
      for (let j = 0; j < loops; j++) {
        const j2 = (j + 1) % m, a = base + j * 2, b = a + 1, c = base + j2 * 2, d = c + 1;
        const A = V3().fromArray(pos, a * 3), B = V3().fromArray(pos, b * 3), C = V3().fromArray(pos, c * 3), N = V3().fromArray(nor, a * 3);
        if (B.clone().sub(A).cross(C.clone().sub(A)).dot(N) > 0) idx.push(a, b, c, b, d, c); else idx.push(a, c, b, b, c, d);
      }
      per += ln;
    }
    if (o.caps !== false && !o.closed) {
      const tri = THREE.ShapeUtils.triangulateShape(sec.map(([a, b]) => new THREE.Vector2(a, b)), []);
      for (const [j, dir] of [[0, -1], [m - 1, 1]]) {
        const base = pos.length / 3, t = P[Math.min(m - 1, j + 1)][0].clone().sub(P[Math.max(0, j - 1)][0]).normalize().multiplyScalar(dir);
        for (let i = 0; i < n; i++) { const q = P[j][i]; pos.push(q.x, q.y, q.z); nor.push(t.x, t.y, t.z); uv.push(sec[i][0] / UVT, sec[i][1] / UVT); const c = o.col ? o.col(q, t, j ? 1 : 0) : 1; col.push(...(Array.isArray(c) ? c : [c, c, c])); }
        for (const [a, b, c] of tri) { const A = P[j][a], B = P[j][b], C = P[j][c]; if (B.clone().sub(A).cross(C.clone().sub(A)).dot(t) > 0) idx.push(base + a, base + b, base + c); else idx.push(base + a, base + c, base + b); }
      }
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3)); g.setIndex(idx);
    const me = new THREE.Mesh(g, mat); me.castShadow = o.cast ?? true; me.receiveShadow = true; (o.parent || U).add(me); return me;
  }
  // frames round a circle (a ring's section is then in [radius, height]); poly = straight-sided between them
  const ringFrames = (a0, a1, n, poly = false) => Array.from({ length: n + 1 }, (_, i) => { const a = mix(a0, a1, i / n), k = poly ? 1 / cos((a1 - a0) / n / 2) : 1; return { p: V3(0, 0, 0), u: V3(cos(a) * k, 0, sin(a) * k), v: V3(0, 1, 0) }; });
  const circle = (r, n = 8) => Array.from({ length: n }, (_, i) => [cos(i / n * 2 * PI) * r, sin(i / n * 2 * PI) * r]);
  // a straight member from a to b, its outer face turned to `up`
  function strut(a, b, up, sec, mat, o = {}) {
    const z = b.clone().sub(a).normalize(), v = up.clone().addScaledVector(z, -up.dot(z)).normalize(), u = v.clone().cross(z).normalize();
    const n = o.n || 1, fr = Array.from({ length: n + 1 }, (_, i) => ({ p: a.clone().lerp(b, i / n), u, v })); return loft(fr, sec, mat, o);
  }
  // a tube through points
  function tube(pts, r, mat, o = {}) {
    const c = o.straight ? null : new THREE.CatmullRomCurve3(pts), n = o.n || (c ? pts.length * 4 : pts.length - 1), P = c ? c.getPoints(n) : pts, fr = [];
    let ref = V3(0, 1, 0);
    for (let i = 0; i < P.length; i++) { const t = P[Math.min(P.length - 1, i + 1)].clone().sub(P[Math.max(0, i - 1)]).normalize(); if (Math.abs(t.dot(ref)) > 0.96) ref = V3(1, 0, 0.2).normalize(); const u = ref.clone().cross(t).normalize(), v = t.clone().cross(u).normalize(); fr.push({ p: P[i], u, v, k: o.taper ? 1 - o.taper * i / (P.length - 1) : 1 }); }
    return loft(fr, circle(r, o.seg || 7), mat, { round: true, ...o });
  }
  // bolts and rivets, gathered and instanced
  const bolts = new Map();
  const bolt = (p, n, r = 0.16, h = 0.14, mat = T.chrome, parent = U, dome = false) => { const k = mat.uuid + parent.uuid + dome; if (!bolts.has(k)) bolts.set(k, { mat, parent, dome, list: [] }); bolts.get(k).list.push([p.clone(), n.clone().normalize(), r, h]); };
  function flushBolts() {
    for (const { mat, parent, dome, list } of bolts.values()) {
      const g = dome ? new THREE.SphereGeometry(1, 8, 4, 0, PI * 2, 0, PI / 2) : new THREE.CylinderGeometry(0.85, 1, 1, 6).translate(0, 0.5, 0);
      g.setAttribute('color', new THREE.Float32BufferAttribute(new Float32Array(g.attributes.position.count * 3).fill(1), 3));
      const im = new THREE.InstancedMesh(g, mat, list.length), Y = V3(0, 1, 0), q = new THREE.Quaternion(), m = new THREE.Matrix4();
      list.forEach(([p, n, r, h], i) => { q.setFromUnitVectors(Y, n); m.compose(p, q, V3(r, h, r)); im.setMatrixAt(i, m); }); im.castShadow = false; im.receiveShadow = true; im.frustumCulled = false; parent.add(im);
    }
    bolts.clear();
  }
  // a group turned so its own +x points outward at angle a
  const radial = (a, parent = U) => { const g = new THREE.Group(); g.rotation.y = -a; parent.add(g); return g; };
  // a side-on shape (x outward, y up) given a thickness, centred, edges bevelled
  const slab = (pts, th, mat, parent, z = 0, bev = 0.1) => { const s = new THREE.Shape(pts.map(([a, b]) => new THREE.Vector2(a, b))); const g = new THREE.ExtrudeGeometry(s, { depth: th - 2 * bev, bevelEnabled: bev > 0, bevelThickness: bev, bevelSize: bev, bevelSegments: 1 }); g.translate(0, 0, -(th - 2 * bev) / 2); const uv = g.attributes.uv; for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) / 4, uv.getY(i) / 4); return L.mesh(g, mat, 0, 0, z, { parent, dirtH: 2.2, dirt: 0.7 }); };
  const chamf = (w, h, c, y0 = 0) => [[-w / 2, y0], [w / 2, y0], [w / 2, y0 + h - c], [w / 2 - c, y0 + h], [-w / 2 + c, y0 + h], [-w / 2, y0 + h - c]];

  // ================================================================ glass
  const glassMat = (o) => {
    const m = new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, side: o.back ? THREE.BackSide : THREE.FrontSide, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor, blendEquation: THREE.AddEquation,
      uniforms: { rag: { value: o.rag ? 1 : 0 }, ortho: { value: HERO ? 0 : 1 }, vdir: { value: CAMDIR.clone().negate() }, back: { value: o.back ? 1 : 0 }, flood: { value: FLOOD ? 1 : 0 }, crack: { value: CRACK ? 1 : 0 }, kind: { value: { a: 0, b: 1, c: 2 }[LOOK] }, warmK: { value: live ? (CRACK ? 0.6 : 1) : 0 } },
      vertexShader: `attribute vec3 aB; attribute float aR; varying vec3 vN, vP, vB; varying float vR; void main(){ vN=normalize(normal); vP=position; vB=aB; vR=aR; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }`,
      fragmentShader: `varying vec3 vN, vP, vB; varying float vR; uniform float rag; uniform float ortho, back, flood, crack, kind, warmK; uniform vec3 vdir;
        float h3(vec3 p){ return fract(sin(dot(p,vec3(127.1,311.7,74.7)))*43758.5453); }
        float n3(vec3 p){ vec3 i=floor(p), f=fract(p); f=f*f*(3.-2.*f); return mix(mix(mix(h3(i),h3(i+vec3(1,0,0)),f.x),mix(h3(i+vec3(0,1,0)),h3(i+vec3(1,1,0)),f.x),f.y),mix(mix(h3(i+vec3(0,0,1)),h3(i+vec3(1,0,1)),f.x),mix(h3(i+vec3(0,1,1)),h3(i+vec3(1,1,1)),f.x),f.y),f.z); }
        float fb(vec3 p){ return n3(p)*.5+n3(p*2.1)*.3+n3(p*4.3)*.2; }
        float lobe(vec3 n, vec3 d, float k){ return exp(-k*(1.-dot(n,normalize(d)))); }
        void main(){
          vec3 N=normalize(vN), V=ortho>.5?vdir:normalize(cameraPosition-vP); float nv=abs(dot(N,V)); float fr=pow(1.-nv, kind>1.5?2.6:3.0);
          float edge=vB.x, gr=fb(vP*.35), fine=fb(vP*1.4);
          // the glass itself: a cool, faintly green body, thicker at the edge of each pane and where it turns away
          float a=.09+.05*vR+.50*fr; vec3 body=mix(vec3(.05,.115,.13), vec3(.11,.245,.275), fr);
          vec3 add=vec3(0.);
          if(back>.5){ a=.20+.30*fr; body=vec3(.05,.12,.14); add+=warmK*vec3(.34,.21,.10)*(.25+.75*fr)*(.7+.6*gr); }
          else {
            // reflections of the water's few lights: a broad soft one high on the left, a tight one in it, a low one on the right
            float g1=lobe(N,vec3(-.62,.74,.10), kind>1.5?9.:kind>.5?12.:10.), g2=lobe(N,vec3(-.50,.80,.26), kind>1.5?120.:kind>.5?90.:70.), g3=lobe(N,vec3(.86,.34,.42),16.);
            float st=.5+.5*sin(dot(vP,vec3(.62,.35,-.55))*(kind>.5?.55:.9)+vR*6.3); st=smoothstep(.35,.9,st);
            add+=vec3(.42,.66,.70)*g1*(kind<.5?(.22+.66*vR*vR+.25*st):kind<1.5?(.20+.22*st):(.10+.10*st)); add+=vec3(.75,.95,.97)*g2*(kind<.5?.22*(.4+vR):kind<1.5?.42:.22); add+=vec3(.16,.38,.44)*g3*(.5+.5*st);
            add+=vec3(.11,.225,.255)*fr*(.8+.5*gr);
            // the warm light inside caught on the glass, low down and toward us
            float low=smoothstep(17.,3.,vP.y); add+=warmK*vec3(.30,.175,.075)*low*(.35+.65*fr)*(.6+.8*gr);
          }
          // the edge of a pane: a dark seal, then the bright bevel
          if(kind>1.5){ // the membrane: welded seams beside each cable; torn away when it's flooded
            if(rag<.5){ float se=smoothstep(.42,.5,edge)*(1.-smoothstep(.72,.8,edge)); a=max(a,se*.42); se*=smoothstep(.02,.3,N.y); add+=se*vec3(.10,.17,.18)*(1.-flood*.5); float pil=1.-smoothstep(0.,3.6,edge); vec3 Nb=normalize(vec3(vP.x/1063.,max(vP.y-6.3,.1)/213.,vP.z/1063.)); float ti=dot(N-Nb,normalize(vec3(-.72,.25,-.45))); if(back<.5&&flood<.5){ add+=vec3(.085,.135,.14)*smoothstep(.03,.24,ti)*(.55+.45*vR); add+=vec3(.42,.50,.50)*smoothstep(.22,.36,ti)*.20; a+=.12*smoothstep(.03,.25,-ti); } a+=.13*pil; add+=back>.5?vec3(0.):pil*vec3(.05,.11,.125)*smoothstep(-.3,.7,dot(N,vec3(-.75,.45,-.35)));
              if(flood>.5){ float c=vR, keep=(c>.60?9.:.5+c*1.5)+3.6*(fb(vP*.33+c*9.)-.42)+.7*(fb(vP*1.3)-.5); if(edge>keep) discard; float fo=.5+.5*sin(dot(vP,vec3(1.1,.4,.7))+5.*fb(vP*.25)); add+=vec3(.10,.17,.17)*fo*fo; add+=vec3(.27,.35,.34)*(1.-smoothstep(.06,.30,abs(edge-keep))); } }
            else { float ho=fb(vP*.9+vR*7.); if(edge<.9*ho+.15) discard; a=.55+.3*ho; body=mix(vec3(.17,.29,.31),vec3(.42,.54,.53),ho); add+=vec3(.20,.30,.30)*pow(abs(N.x),2.)+vec3(.15,.20,.20)*(1.-smoothstep(0.,.25,edge-.9*ho-.15)); }
          }
          else if(kind>.5){ // a lens: dark where it beds in the bezel, bright where the thick rim bends the light, clear in the middle
            float sl=1.-smoothstep(.42,.75,edge), rm=smoothstep(.5,1.3,edge)*(1.-smoothstep(1.7,3.4,edge)); body=mix(body,vec3(.02,.035,.035),sl*.9); a=mix(a,.8,sl); add*=1.-sl; a+=rm*.12; add+=rm*mix(vec3(.11,.185,.185),vec3(.34,.22,.10),back)*(.35+.65*smoothstep(-.6,.8,dot(N,vec3(-.6,.6,-.2))));
          }
          float w=kind<.5?1.:0.; if(w>.5){ float sl=1.-smoothstep(.56,.66,edge), bv=smoothstep(.62,.72,edge)*(1.-smoothstep(.80,1.05,edge)); body=mix(body,vec3(.02,.035,.04),sl*.9); a=mix(a,.86,sl); add*=1.-sl; add+=bv*mix(vec3(.18,.34,.37),vec3(.42,.30,.16),back*.8)*(.4+.6*vR); }
          // silt and weed on it, in the corners and along the lower edges
          float sil=smoothstep(.46,.72,gr*.7+.34*exp(-edge*.55)+.12*fine)*(back>.5?.4:1.); a=mix(a,max(a,.34),sil*.75*(1.-back)); body=mix(body,vec3(.17,.23,.20),sil*.55);
          if(flood>.5&&rag<.5){ a=max(a,.40+.30*gr); body=mix(body,vec3(.115,.235,.25),.75); body=mix(body,vec3(.30,.36,.31),smoothstep(.38,.72,gr*.8+.2*fine)*.6); add*=.7; }
          if(edge<-.5){ a=.50+.22*vR; body=mix(vec3(.20,.36,.38),vec3(.46,.62,.62),vR*.8+.3*gr-.1); add=vec3(.05,.08,.08)+vec3(.35,.45,.45)*step(.86,vR)*fine; }
          gl_FragColor=vec4(body*a+add, clamp(a+max(max(add.r,add.g),add.b)*.35,0.,1.)); }`,
    });
    m.toneMapped = false; return m;
  };
  const GF = glassMat({}), GB = glassMat({ back: true });
  function addGlass(pos, nor, bar, ran, idx) {
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3)); g.setAttribute('aB', new THREE.Float32BufferAttribute(bar, 3)); g.setAttribute('aR', new THREE.Float32BufferAttribute(ran, 1)); if (idx) g.setIndex(idx);
    const f = new THREE.Mesh(g, GF), b = new THREE.Mesh(g, GB); f.renderOrder = 10; b.renderOrder = 2; f.castShadow = b.castShadow = false; f.frustumCulled = b.frustumCulled = false; OG.add(f); UG.add(b);
  }

  // ---- fracture stars: a drawn star of cracks (jagged radials, chords between them, a crushed white heart), laid on the glass
  function starTexture(sd, heavy = 1) {
    L.seed(sd);
    const c = document.createElement('canvas'); c.width = c.height = 1024; const g = c.getContext('2d'); g.translate(512, 512); g.lineCap = 'round'; g.lineJoin = 'round';
    // straight cracks out from the hit, chords between them at five distances: the pane is broken into wedges, some frosted
    const n = 13 + Math.floor(rnd() * 4), RS = [0, 46, 104, 178, 268, 372, 486], ray = [];
    for (let i = 0; i < n; i++) { const a0 = (i + RR(-0.32, 0.32)) / n * 2 * PI, len = RR(3.2, 6.2), k = RR(-0.02, 0.02); ray.push({ len, pts: RS.map((r, j) => { const a = a0 + k * j + RR(-0.018, 0.018), q = r * RR(0.86, 1.14); return [cos(a) * q, sin(a) * q]; }) }); }
    const fog = g.createRadialGradient(0, 0, 0, 0, 0, 400); fog.addColorStop(0, 'rgba(214,240,246,0.50)'); fog.addColorStop(0.3, 'rgba(196,232,240,0.26)'); fog.addColorStop(1, 'rgba(180,226,238,0)'); g.fillStyle = fog; g.beginPath(); g.arc(0, 0, 400, 0, 7); g.fill();
    const poly = (p, f) => { g.fillStyle = f; g.beginPath(); p.forEach((q, i) => (i ? g.lineTo(...q) : g.moveTo(...q))); g.closePath(); g.fill(); };
    for (let i = 0; i < n; i++) for (let j = 0; j < 5; j++) { const A = ray[i], B = ray[(i + 1) % n]; if (j + 1 > Math.min(A.len, B.len)) continue; const h = rnd(); if (h < 0.62 - j * 0.07) poly([A.pts[j], A.pts[j + 1], B.pts[j + 1], B.pts[j]], `rgba(${h < 0.12 ? '20,44,52' : '222,244,248'},${h < 0.12 ? 0.28 : RR(0.05, 0.42 - j * 0.05)})`); if (h > 0.5 && j > 0) { const m = [(A.pts[j + 1][0] + B.pts[j + 1][0]) / 2, (A.pts[j + 1][1] + B.pts[j + 1][1]) / 2]; poly([A.pts[j], m, A.pts[j + 1]], `rgba(232,250,252,${RR(0.08, 0.34)})`); } }
    const seg = (p, q, w, al) => { g.strokeStyle = `rgba(8,26,32,${al * 0.55})`; g.lineWidth = w + 2; g.beginPath(); g.moveTo(p[0] + 4, p[1] + 5); g.lineTo(q[0] + 4, q[1] + 5); g.stroke(); g.strokeStyle = `rgba(240,253,255,${al})`; g.lineWidth = w; g.beginPath(); g.moveTo(...p); g.lineTo(...q); g.stroke(); };
    for (const y of ray) for (let j = 0; j < 6 && j < y.len; j++) { const e = y.pts[j + 1], f = Math.min(1, y.len - j), q = [mix(y.pts[j][0], e[0], f), mix(y.pts[j][1], e[1], f)]; seg(y.pts[j], q, mix(12, 3.5, j / 5) * heavy, mix(1, 0.72, j / 6)); if (j > 1 && rnd() < 0.4) { const a = Math.atan2(e[1], e[0]) + (rnd() < 0.5 ? -1 : 1) * RR(0.22, 0.42), l = RR(50, 120); seg(y.pts[j], [y.pts[j][0] + cos(a) * l, y.pts[j][1] + sin(a) * l], 4, 0.75); } }
    for (let j = 1; j <= 5; j++) for (let i = 0; i < n; i++) { const A = ray[i], B = ray[(i + 1) % n]; if (j > Math.min(A.len, B.len) || rnd() < 0.10 + j * 0.05) continue; seg(A.pts[j], B.pts[j], mix(8, 3.5, j / 5), mix(0.95, 0.6, j / 5)); }
    for (let k = 0; k < 46; k++) { const a = rnd() * 7, r = RR(0, 40), s = RR(6, 18); poly([[cos(a) * r, sin(a) * r], [cos(a) * r + RR(-s, s), sin(a) * r + RR(-s, s)], [cos(a) * r + RR(-s, s), sin(a) * r + RR(-s, s)]], `rgba(245,254,255,${RR(0.4, 0.95)})`); }
    const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; return t;
  }
  const starMats = [];
  const starMat = (i) => starMats[i] || (starMats[i] = new THREE.MeshBasicMaterial({ map: starTexture(900 + i * 17), transparent: true, depthWrite: false, side: THREE.DoubleSide, toneMapped: false }));
  // tris: world triangles; the star centred at c with radius rad, in the plane of n
  function star(tris, c, n, rad, i, off = 0.12) {
    const u = V3(1, 0, 0).addScaledVector(n, -n.x).normalize(), v = n.clone().cross(u), pos = [], uv = [];
    for (const t of tris) for (const p of t) { const d = p.clone().sub(c), q = p.clone().addScaledVector(n, off); pos.push(q.x, q.y, q.z); uv.push(0.5 + d.dot(u) / (2 * rad), 0.5 + d.dot(v) / (2 * rad)); }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
    const m = new THREE.Mesh(g, starMat(i)); m.renderOrder = 12; m.castShadow = false; OG.add(m);
  }

  // ================================================================ shared: the floor inside, its lamps, the shadow it stands in
  const Rg = 32, FR = LOOK === 'c' ? 31.6 : 30.8;
  {
    L.seed(300 + LOOK.charCodeAt(0));
    const S = 2048, k = S / (2 * FR), X = (x) => S / 2 + x * k;
    const tx = L.canvasTex(S, (g, n) => {
      const base = { a: '#8a8072', b: '#75624a', c: '#8b8273' }[LOOK]; g.fillStyle = base; g.fillRect(0, 0, n, n);
      L.blotches(g, n, 420, 20, 170, 0.07); L.blotches(g, n, 160, 20, 140, 0.07, '255,244,225'); L.speckle(g, n, 60000, 0.16);
      const ln = (x1, y1, x2, y2) => { g.beginPath(); g.moveTo(X(x1), X(y1)); g.lineTo(X(x2), X(y2)); g.stroke(); };
      const arc = (r, a0 = 0, a1 = 7) => { g.beginPath(); g.arc(S / 2, S / 2, r * k, a0, a1); g.stroke(); };
      if (LOOK === 'b') { // riveted iron and brass plates in rings
        for (let ri = 0; ri < 7; ri++) { const r0 = 4.4 * ri, r1 = r0 + 4.4, m = Math.max(8, ri * 8); for (let i = 0; i < m; i++) { const a0 = i / m * 2 * PI, a1 = (i + 1) / m * 2 * PI; g.fillStyle = `rgba(${rnd() < 0.5 ? '20,12,6' : '255,210,150'},${RR(0.02, 0.12)})`; g.beginPath(); g.arc(S / 2, S / 2, r1 * k, a0, a1); g.arc(S / 2, S / 2, r0 * k, a1, a0, true); g.fill();
            g.strokeStyle = 'rgba(20,14,8,0.6)'; g.lineWidth = 4; ln(cos(a0) * r0, sin(a0) * r0, cos(a0) * r1, sin(a0) * r1); for (let s = 0; s < 5; s++) for (const d of [-0.28, 0.28]) { const r = r0 + 0.5 + s * 0.85, x = cos(a0) * r - sin(a0) * d, y = sin(a0) * r + cos(a0) * d; g.fillStyle = 'rgba(255,222,160,0.35)'; g.beginPath(); g.arc(X(x), X(y), 3.4, 0, 7); g.fill(); g.fillStyle = 'rgba(20,12,6,0.4)'; g.beginPath(); g.arc(X(x) + 1.4, X(y) + 1.8, 3, 0, 7); g.fill(); } }
          g.strokeStyle = 'rgba(20,14,8,0.6)'; g.lineWidth = 5; arc(r1); }
      } else {
        const st = LOOK === 'a' ? 5.2 : 6.4; g.strokeStyle = LOOK === 'a' ? 'rgba(40,34,28,0.5)' : 'rgba(60,66,70,0.45)'; g.lineWidth = LOOK === 'a' ? 3.5 : 3;
        for (let x = -FR; x < FR; x += st) for (let y = -FR; y < FR; y += st) { g.fillStyle = `rgba(${rnd() < 0.5 ? '0,0,0' : '255,248,235'},${RR(0, 0.075)})`; g.fillRect(X(x), X(y), st * k, st * k); g.strokeRect(X(x), X(y), st * k, st * k); if (LOOK === 'c') { g.fillStyle = 'rgba(40,46,50,0.4)'; for (const [a, b] of [[0.4, 0.4], [st - 0.4, 0.4], [0.4, st - 0.4], [st - 0.4, st - 0.4]]) { g.beginPath(); g.arc(X(x + a), X(y + b), 3, 0, 7); g.fill(); } } }
      }
      if (!GAME) {
      // the two crossing roads from the four gates, and the round road by the wall
      const road = (w, c) => { g.fillStyle = c; g.fillRect(X(-w / 2), 0, w * k, n); g.fillRect(0, X(-w / 2), n, w * k); };
      road(6.6, 'rgba(34,33,33,0.62)'); g.strokeStyle = 'rgba(30,29,29,0.5)'; g.lineWidth = 3.4 * k; arc(27.6);
      g.setLineDash([]); g.strokeStyle = 'rgba(224,190,96,0.75)'; g.lineWidth = 5; for (const s of [-3.0, 3.0]) { ln(s, -FR, s, -11); ln(s, 11, s, FR); ln(-FR, s, -11, s); ln(11, s, FR, s); }
      g.setLineDash([26, 26]); g.strokeStyle = 'rgba(240,236,220,0.6)'; g.lineWidth = 5; ln(0, -FR, 0, -10); ln(0, 10, 0, FR); ln(-FR, 0, -10, 0); ln(10, 0, FR, 0); g.setLineDash([]);
      }
      // the hazard band at the wall's foot
      const hw = 1.0; for (let i = 0; i < 180; i++) { const a0 = i / 180 * 2 * PI, a1 = (i + 1) / 180 * 2 * PI; g.fillStyle = i % 2 ? 'rgba(205,160,40,0.85)' : 'rgba(26,25,23,0.85)'; g.beginPath(); g.arc(S / 2, S / 2, (FR - 0.4) * k, a0, a1); g.arc(S / 2, S / 2, (FR - 0.4 - hw) * k, a1 + 0.02, a0 + 0.02, true); g.fill(); }
      if (!GAME) {
      // plots marked out on the floor (corner ticks)
      g.strokeStyle = 'rgba(240,236,220,0.55)'; g.lineWidth = 6; for (const [px, py] of [[-18.5, -9.5], [18.5, -9.5], [-18.5, 9.5], [18.5, 9.5]]) for (const [sx, sy] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) { const x = px + sx * 6, y = py + sy * 6; ln(x, y, x - sx * 1.8, y); ln(x, y, x, y - sy * 1.8); }
      }
      // tyre marks, oil
      for (let i = 0; i < 50; i++) { const x = RR(-20, 20), y = RR(-20, 20), r = RR(0.5, 2.2), gg = g.createRadialGradient(X(x), X(y), 0, X(x), X(y), r * k); gg.addColorStop(0, 'rgba(16,12,10,0.4)'); gg.addColorStop(1, 'rgba(16,12,10,0)'); g.fillStyle = gg; g.beginPath(); g.arc(X(x), X(y), r * k, 0, 7); g.fill(); }
      g.strokeStyle = 'rgba(18,16,15,0.16)'; for (let i = 0; i < (GAME ? 0 : 26); i++) { g.lineWidth = RR(8, 14); const d = RR(-2.2, 2.2); if (i % 2) ln(d, -FR, d + RR(-0.5, 0.5), FR); else ln(-FR, d, FR, d + RR(-0.5, 0.5)); }
      // darker toward the wall
      const v = g.createRadialGradient(S / 2, S / 2, S * 0.30, S / 2, S / 2, S * 0.5); v.addColorStop(0, 'rgba(10,8,6,0)'); v.addColorStop(1, 'rgba(10,8,6,0.45)'); g.fillStyle = v; g.fillRect(0, 0, n, n);
      if (FLOOD) { L.blotches(g, n, 260, 30, 220, 0.16, '96,100,84'); L.blotches(g, n, 80, 30, 160, 0.22, '20,26,24'); }
      if (CRACK) { // water lying on the floor: blobs run together, dark and wet, a paler rim
        const c2 = document.createElement('canvas'); c2.width = c2.height = 1024; const h = c2.getContext('2d'), q2 = 1024 / (2 * FR);
        for (const [px, py, pr] of [[-12, 2, 5.6], [-9, 16, 5.4], [13, 0, 5.0], [9, 20, 4.4], [-22, 2, 3.8], [23, 14, 3.6], [2, -15, 4.2]]) for (let i = 0; i < 20; i++) { const a = rnd() * 7, d = pr * Math.pow(rnd(), 0.7), x = (px + cos(a) * d * 1.3 + FR) * q2, y = (py + sin(a) * d * 0.7 + FR) * q2, q = pr * RR(0.25, 0.62) * q2, gg = h.createRadialGradient(x, y, 0, x, y, q); gg.addColorStop(0, 'rgba(0,0,0,0.5)'); gg.addColorStop(1, 'rgba(0,0,0,0)'); h.fillStyle = gg; h.fillRect(x - q, y - q, 2 * q, 2 * q); }
        const D = h.getImageData(0, 0, 1024, 1024), A = D.data; for (let i = 0; i < A.length; i += 4) { const v = A[i + 3] / 255 + (hash(i % 4096 >> 5, i >> 17) - 0.5) * 0.02, t = clamp((v - 0.44) / 0.07, 0, 1), e = clamp(1 - Math.abs(v - 0.475) / 0.035, 0, 1); A[i] = 34 + 90 * e; A[i + 1] = 50 + 110 * e; A[i + 2] = 55 + 112 * e; A[i + 3] = 255 * t * (0.62 + 0.0 * e); }
        h.putImageData(D, 0, 0); g.drawImage(c2, 0, 0, n, n); }
    });
    const g = new THREE.CircleGeometry(FR, 96); g.rotateX(-PI / 2); L.mesh(g, new THREE.MeshStandardMaterial({ map: tx, roughness: LOOK === 'c' ? 0.55 : 0.75, metalness: LOOK === 'b' ? 0.35 : 0.08 }), 0, 0.0, 0, { parent: U, cast: false, dirt: 0 });
    // the soft shadow it stands in on the sea bed
    const ag = new THREE.RingGeometry(30, 47, 96, 12), ap = ag.attributes.position, ac = new Float32Array(ap.count * 4); for (let i = 0; i < ap.count; i++) { const r = Math.hypot(ap.getX(i), ap.getY(i)); ac[i * 4 + 3] = 0.62 * Math.pow(clamp((43.5 - r) / 7, 0, 1), 1.5); }
    ag.setAttribute('color', new THREE.BufferAttribute(ac, 4)); ag.rotateX(-PI / 2); const am = new THREE.Mesh(ag, new THREE.MeshBasicMaterial({ color: 0xffffff, vertexColors: true, transparent: true, depthWrite: false })); am.position.y = -0.03; am.userData.decal = true; U.add(am);
  }
  const GATES = [0, PI / 2, PI, 3 * PI / 2];
  GATES.forEach((a, i) => { L.mark('gate' + i, cos(a) * 41, 1.5, sin(a) * 41); L.mark('gatein' + i, cos(a) * 24, 0.5, sin(a) * 24); });
  const nearGate = (a, w) => GAME !== 'ring' && GATES.some((g) => Math.abs(Math.atan2(sin(a - g), cos(a - g))) < w);
  const groundTint = (p) => { const t = clamp(p.y / 2.2, 0, 1), k = 0.5 + 0.5 * t; return [k, k * (0.96 + 0.04 * t), k * (0.9 + 0.1 * t)]; };

  // things that stand by the wall inside: air handlers, pumps, tanks, crates and the lamp standards of the round road
  function insides() {
    const bodyM = { a: T.plate, b: T.brassD, c: T.white }[LOOK], pipeM = { a: T.steel, b: T.copper, c: T.whiteD }[LOOK];
    for (let i = 0; i < 24; i++) {
      const a = (i + 0.5) / 24 * 2 * PI; if (nearGate(a, 0.2)) continue; const g = radial(a), kind = i % 4, r = FR - 2.2;
      if (kind === 0) { L.box(1.8, 2.4, 3.4, bodyM, r, 0, 0, { parent: g, dirtH: 1 }); L.box(1.5, 0.12, 3.0, T.dark, r, 2.4, 0, { parent: g, ...nc }); for (const z of [-0.85, 0.85]) { L.cyl(0.62, 0.14, T.steelD, r, 2.5, z, { parent: g, seg: 14, ...nc }); L.cyl(0.18, 0.2, T.chrome, r, 2.5, z, { parent: g, seg: 8, ...nc }); } L.box(0.05, 0.3, 2.4, live ? E.warm : T.dark, r - 0.93, 1.5, 0, { parent: g, ...nc }); }
      else if (kind === 1) { for (const z of [-1.2, 0.2, 1.6]) { L.cyl(0.62, 2.8, LOOK === 'b' ? T.copper : T.whiteD, r, 0.2, z, { parent: g, seg: 16, dirtH: 1 }); L.sphere(0.62, LOOK === 'b' ? T.copper : T.whiteD, r, 3.0, z, { parent: g, dome: true }); L.hoop(0.64, 0.06, T.steelD, r, 1.0, z, { parent: g }); L.hoop(0.64, 0.06, T.steelD, r, 2.4, z, { parent: g }); } }
      else if (kind === 2) { L.box(1.3, 1.1, 1.3, T.yellow, r, 0, -0.9, { parent: g, ry: 0.2 }); L.box(1.3, 1.1, 1.3, T.concD, r + 0.1, 0, 0.7, { parent: g, ry: -0.1 }); L.box(1.1, 0.9, 1.1, T.plate, r, 1.1, -0.2, { parent: g, ry: 0.4 }); }
      else { L.box(1.5, 1.6, 2.2, T.steelD, r, 0, 0, { parent: g }); L.cyl(0.5, 1.2, pipeM, r, 1.6, 0.4, { parent: g, seg: 12 }); L.box(0.06, 0.5, 0.9, live ? E.green : T.dark, r - 0.76, 0.8, -0.4, { parent: g, ...nc }); }
    }
    // a service pipe right round the wall's foot
    for (let q = 0; q < 4; q++) { const a0 = q * PI / 2 + 0.2, a1 = (q + 1) * PI / 2 - 0.2, P = Array.from({ length: 22 }, (_, i) => { const a = mix(a0, a1, i / 21); return V3(cos(a) * (FR - 0.5), 1.9, sin(a) * (FR - 0.5)); }); tube(P, 0.22, pipeM, { straight: true, cast: false }); }
    for (let i = 0; i < 16; i++) { const a = (i + 0.5) / 16 * 2 * PI, x = cos(a) * 25.4, z = sin(a) * 25.4; if (Math.abs(x) > 12 && Math.abs(z) < 15.5) continue; L.cyl(0.13, 3.4, T.steelD, x, 0, z, { parent: U, seg: 8 }); L.sphere(0.34, E.hot, x, 3.6, z, { parent: U, cast: false }); L.cyl(0.42, 0.1, T.steelD, x, 3.85, z, { parent: U, seg: 12, ...nc }); }
  }

  // ================================================================ LOOK A: the Geodesic
  const jets = []; // where cracks stream: [point, normal]
  function lookA() {
    const Y0 = 3.7, H = 17.6, RD = 32.2;
    // rings of nodes evenly along the profile, 6k to the k-th
    const prof = (phi) => [RD * sin(phi), Y0 + H * cos(phi)];
    const NR = 3, NB = 6 * NR, phis = [0]; { const M0 = 400, L0 = [0]; for (let i = 1; i <= M0; i++) { const a = prof((i - 1) / M0 * PI / 2), b = prof(i / M0 * PI / 2); L0.push(L0[i - 1] + Math.hypot(a[0] - b[0], a[1] - b[1])); } for (let k = 1; k <= NR; k++) { const t = L0[M0] * (k / NR); let i = L0.findIndex((q) => q >= t - 1e-6); phis.push(i / M0 * PI / 2); } }
    const N0 = [], key = (k, j) => k + '_' + ((j % (6 * k || 1)) + (6 * k || 1)) % (6 * k || 1), nodes = {};
    // where it was hit (flooded: it caves in there)
    const hits = [[-12, 14.5, 13.5, 13, 10.5], [17, 13, -3, 11, 7.6]];
    const dent = (p) => { let d = 0; for (const [x, y, z, w, k] of hits) d += k * Math.exp(-p.distanceToSquared(V3(x, y, z)) / (w * w)); return d; };
    const normAt = (p) => V3(p.x / (RD * RD), (p.y - Y0) / (H * H), p.z / (RD * RD)).normalize();
    for (let k = 0; k <= NR; k++) for (let j = 0; j < Math.max(1, 6 * k); j++) {
      const a = k ? j / (6 * k) * 2 * PI : 0, [r, y] = prof(phis[k]), p = V3(cos(a) * r, y, sin(a) * r), n = k === NR ? V3(cos(a), 0.12, sin(a)).normalize() : normAt(p), q = p.clone();
      if (FLOOD && k < NR) { const d = dent(p); q.addScaledVector(n, -d * 0.55); q.y -= d * 0.75; q.x += (hash(k, j, 1) - 0.5) * d * 0.35; q.z += (hash(k, j, 2) - 0.5) * d * 0.35; }
      nodes[key(k, j)] = { p: q, p0: p, n, k, a, j };
    }
    const faces = [];
    for (let s = 0; s < 6; s++) for (let k = 0; k < NR; k++) for (let i = 0; i <= k; i++) {
      const A = key(k, s * k + i), B = key(k + 1, s * (k + 1) + i), C = key(k + 1, s * (k + 1) + i + 1); faces.push([A, B, C, k, 0]); if (i < k) faces.push([A, C, key(k, s * k + i + 1), k, 1]);
    }
    const edges = new Map(); for (const [a, b, c] of faces) for (const [p, q] of [[a, b], [b, c], [c, a]]) { const kk = p < q ? p + '|' + q : q + '|' + p; edges.set(kk, [p, q]); }
    // what each pane is: glass, a steel panel, broken or gone
    const pane = { pos: [], nor: [], bar: [], ran: [] };
    const impacts = CRACK ? [[-13.5, 14, 13.5, 9.6], [13, 17, 6, 8.4], [-3, 12, 26, 7.6], [25, 11, 13, 7.6], [-25, 12, -4, 7.4], [6, 17.5, -14, 6.6]].slice(0, HITS) : [];
    const tri2 = (P, n) => { // inner distances to the three edges
      const ab = P[1].clone().sub(P[0]).cross(P[2].clone().sub(P[0])).length() / 2; return [0, 1, 2].map((i) => 2 * ab / P[(i + 1) % 3].distanceTo(P[(i + 2) % 3])); };
    // glass triangles need the distance to the nearest edge: cut each about its middle into three, each with one edge at 0
    const push = (P, n, r, edgeOf) => { const g = P[0].clone().add(P[1]).add(P[2]).multiplyScalar(1 / 3), h = tri2(P, n); for (let i = 0; i < 3; i++) { const a = P[i], b = P[(i + 1) % 3], opp = h[(i + 2) % 3] / 3; for (const [q, e] of [[a, 0], [b, 0], [g, opp]]) { pane.pos.push(q.x, q.y, q.z); pane.nor.push(n.x, n.y, n.z); pane.bar.push(edgeOf ? -1 : e, 0, 0); pane.ran.push(r); } } };
    faces.forEach(([a, b, c, k, dn], fi) => {
      const A = nodes[a], B = nodes[b], C = nodes[c], P = [A.p, B.p, C.p], g = P[0].clone().add(P[1]).add(P[2]).multiplyScalar(1 / 3);
      let n = P[1].clone().sub(P[0]).cross(P[2].clone().sub(P[0])).normalize(); if (n.dot(V3(g.x, g.y, g.z)) < 0) { n.negate(); P.reverse(); }
      const r = hash(fi, 3), over = n.dot(CAMDIR) < 0.02, grp = over ? O : U, ang = Math.atan2(g.z, g.x);
      const isPanel = k === NR - 1 && dn === 1 && sin(ang) < -0.35 && Math.abs(cos(ang)) > 0.35;   // a few steel panels low on the diagonals
      if (isPanel) {
        const o = P.map((p) => p.clone().addScaledVector(n, 0.12)), gg = new THREE.BufferGeometry(); gg.setAttribute('position', new THREE.Float32BufferAttribute(o.flatMap((p) => [p.x, p.y, p.z]), 3)); gg.setAttribute('normal', new THREE.Float32BufferAttribute([n, n, n].flatMap((p) => [p.x, p.y, p.z]), 3)); const u = P[1].clone().sub(P[0]).normalize(), v = n.clone().cross(u); gg.setAttribute('uv', new THREE.Float32BufferAttribute(o.flatMap((p) => [p.dot(u) / 4, p.dot(v) / 4]), 2)); gg.setAttribute('color', new THREE.Float32BufferAttribute(new Array(9).fill(0.9), 3));
        const pm = T.plate.clone(); pm.side = THREE.DoubleSide; const m = new THREE.Mesh(gg, pm); m.castShadow = true; m.receiveShadow = true; grp.add(m);
        const c0 = g.clone().addScaledVector(n, 0.12), bas = new THREE.Matrix4().makeBasis(u, v, n), vent = new THREE.Group(); vent.applyMatrix4(bas); vent.position.copy(c0); grp.add(vent); L.mesh(new THREE.BoxGeometry(2.8, 1.8, 0.3), M.grille('#3d4247'), 0, 0, 0.1, { parent: vent, dirt: 0 });
        for (let i = 0; i < 3; i++) for (let s = 1; s < 6; s++) { const q = P[i].clone().lerp(P[(i + 1) % 3], s / 6).lerp(g, 0.24).addScaledVector(n, 0.14); bolt(q, n, 0.13, 0.12, T.chrome, grp); }
        return;
      }
      if (FLOOD) {
        const d = dent(g), gone = d > 1.3 || hash(fi, 9) < 0.34, broken = !gone && hash(fi, 11) < 0.42;
        if (gone || broken) { // what's left of it in the frame: shards along the edges, their points inward
          for (let i = 0; i < 3; i++) { const e0 = P[i], e1 = P[(i + 1) % 3], m0 = gone ? (d > 2.5 ? 1 : 2) : 3; let t = hash(fi, i, 2) * 0.12; for (let s = 0; s < m0; s++) { const w = RR(0.14, gone ? 0.30 : 0.36), t1 = Math.min(1, t + w); if (hash(fi, i, s + 20) < (gone ? 0.55 : 0.85)) { const q0 = e0.clone().lerp(e1, t), q1 = e0.clone().lerp(e1, t1), fw = e1.clone().sub(e0).normalize(), inw = g.clone().sub(e0).addScaledVector(fw, -g.clone().sub(e0).dot(fw)), tip = q0.clone().lerp(q1, RR(-0.15, 1.15)).addScaledVector(inw, gone ? RR(0.25, 0.6) : (i === fi % 3 ? RR(0.95, 1.5) : RR(0.2, 0.75))); push([q0, q1, tip].map((p) => p.clone().addScaledVector(n, 0.02)), n, RR(0.3, 1), true); } t = t1 + RR(0.0, 0.12); if (t > 0.92) break; } }
          return;
        }
      }
      push(P, n, r, false);
      // cracked panes: the star of the nearest hit, and its smaller echoes in the panes beside it
      impacts.forEach(([x, y, z, rad], ii) => { const d = g.distanceTo(V3(x, y, z)); if (d < 3.6 && !nodes['c' + ii]) { nodes['c' + ii] = 1; star([P], g.clone().lerp(V3(x, y, z).addScaledVector(n, -V3(x, y, z).sub(g).dot(n)), 0.3), n, rad, ii % 4); jets.push([g.clone(), n.clone()]); } else if (d < 10.6) star([P], g.clone().lerp(V3(x, y, z).addScaledVector(n, -V3(x, y, z).sub(g).dot(n)), 0.4), n, rad * RR(0.6, 0.95), (ii + fi) % 4); });
    });
    addGlass(pane.pos, pane.nor, pane.bar, pane.ran);
    // the lattice: box struts, heavier on the six spines and the rings, a paler cap plate along their backs
    const sec = (w, h) => [[-w / 2, -h * 0.55], [w / 2, -h * 0.55], [w / 2, h * 0.18], [w * 0.28, h * 0.45], [-w * 0.28, h * 0.45], [-w / 2, h * 0.18]];
    for (const [ka, kb] of edges.values()) {
      const A = nodes[ka], B = nodes[kb]; if (A.k === NR && B.k === NR) continue;
      const mid = A.p.clone().add(B.p).multiplyScalar(0.5), n = A.n.clone().add(B.n).normalize(), grp = n.dot(CAMDIR) < 0.04 ? O : U;
      const spine = Math.abs(sin(3 * A.a)) < 0.01 && Math.abs(sin(3 * B.a)) < 0.01 && A.k !== B.k || A.k === 0, ringM = A.k === B.k && A.k > 0, w = spine ? 1.12 : ringM ? 0.96 : 0.8, h = spine ? 1.2 : 1.0;
      const d = FLOOD ? dent(A.p0.clone().add(B.p0).multiplyScalar(0.5)) : 0;
      if (FLOOD && d > 5.4) { // torn: a stub left on each node, bent inward
        for (const [p, q] of [[A.p, B.p], [B.p, A.p]]) { const l = RR(0.28, 0.46), e = p.clone().lerp(q, l), t = e.clone().add(V3(RR(-0.6, 0.6), -RR(0.8, 2.6), RR(-0.6, 0.6))); tube([p, p.clone().lerp(e, 0.6), t], w * 0.42, T.steelD, { parent: grp, n: 6, seg: 5 }); } continue; }
      const tint = 0.86 + 0.2 * hash(ka.length * 7 + A.j, B.j, A.k);
      if (FLOOD && d > 1.2) { const m = mid.clone().addScaledVector(n, -RR(0.2, 0.9)); m.y -= RR(0, 0.8); const c = new THREE.QuadraticBezierCurve3(A.p, m, B.p).getPoints(6), z = B.p.clone().sub(A.p).normalize(), v = n.clone().addScaledVector(z, -n.dot(z)).normalize(), u = v.clone().cross(z); loft(c.map((p) => ({ p, u, v })), sec(w, h), T.steel, { parent: grp, col: () => tint * 0.8 }); }
      else { strut(A.p, B.p, n, sec(w, h), T.steel, { parent: grp, col: () => tint, T: 6 }); const a2 = A.p.clone().lerp(B.p, 0.12).addScaledVector(n, h * 0.45), b2 = B.p.clone().lerp(A.p, 0.12).addScaledVector(n, h * 0.45); strut(a2, b2, n, [[-w * 0.17, -0.02], [w * 0.17, -0.02], [w * 0.17, 0.1], [-w * 0.17, 0.1]], T.steelD, { parent: grp, cast: false }); }
    }
    // the hubs: a forged disc, a cap, six bolts
    for (const k in nodes) { const q = nodes[k]; if (!q.p || q.k === NR) continue; const grp = q.n.dot(CAMDIR) < 0.04 ? O : U, g = new THREE.Group(); g.quaternion.setFromUnitVectors(V3(0, 1, 0), q.n); g.position.copy(q.p); grp.add(g); const s = q.k === 0 ? 1.7 : Math.abs(sin(3 * q.a)) < 0.01 ? 1.12 : 0.94;
      L.cyl(1.12 * s, 0.34, T.steelD, 0, 0.28, 0, { parent: g, seg: 12, dirt: 0 }); L.cyl(0.62 * s, 0.26, T.steel, 0, 0.62, 0, { parent: g, seg: 12, rTop: 0.5 * s, dirt: 0 }); for (let i = 0; i < 6; i++) { const a = i / 6 * 2 * PI, v = V3(cos(a) * 0.86 * s, 0.62, sin(a) * 0.86 * s).applyQuaternion(g.quaternion).add(q.p); bolt(v, q.n, 0.13 * s, 0.12, T.chrome, grp); }
    }
    { const c = nodes[key(0, 0)].p, g = new THREE.Group(); g.position.copy(c); O.add(g); L.cyl(0.5, 0.9, T.steel, 0, 0.8, 0, { parent: g, seg: 12 }); L.sphere(0.42, FLOOD ? E.red : CRACK ? E.red : E.white, 0, 1.95, 0, { parent: g, cast: false }); L.cyl(0.18, 0.5, T.steelD, 0, 1.4, 0, { parent: g, seg: 8 }); L.mark('crown', c.x, c.y, c.z); }
    // ---- the ring: poured concrete in 24 straight bays, a steel sill, buttresses at the lattice's feet
    const gw = 5.6 / 33.5;
    for (let q = 0; q < NB; q++) {
      const a0 = q / NB * 2 * PI, a1 = (q + 1) / NB * 2 * PI, am = (a0 + a1) / 2; if (nearGate(am, 0.02)) continue; const cut0 = nearGate(a0, 0.01), cut1 = nearGate(a1, 0.01), f0 = cut0 ? a0 + gw : a0, f1 = cut1 ? a1 - gw : a1;
      const flat = (a) => { const kk = 1 / cos(a - am); return { p: V3(0, 0, 0), u: V3(cos(a) * kk, 0, sin(a) * kk), v: V3(0, 1, 0) }; }, fr = [flat(f0), flat(f1)];
      loft(fr, [[30.1, 0], [36.6, 0], [36.6, 0.8], [35.9, 1.3], [34.3, 3.2], [30.1, 3.2]], T.conc, { col: (p) => { const t = groundTint(p), s = 0.9 + 0.16 * hash(q, 5); return t.map((v) => v * s); }, T: 6 });
      loft(fr, [[30.9, 3.2], [33.4, 3.2], [33.4, 3.75], [32.9, 4.05], [31.4, 4.05], [30.9, 3.75]], T.steel, { T: 5 });
      // the team strip, let into the slope, and the lamps under the sill inside
      const s0 = mix(f0, f1, 0.2), s1 = mix(f0, f1, 0.8), fs = [flat(s0), flat(s1)];
      loft([flat(mix(f0, f1, 0.15)), flat(mix(f0, f1, 0.85))], [[34.62, 2.86], [35.62, 1.68], [35.86, 1.88], [34.86, 3.06]], T.dark, { cast: false });
      loft(fs, [[34.86, 2.72], [35.36, 2.13], [35.68, 2.38], [35.18, 2.97]], q % 6 === 2 && STATE !== 'whole' ? (CRACK ? E.red : E.red) : E.team, { cast: false });
      loft([flat(mix(f0, f1, 0.25)), flat(mix(f0, f1, 0.75))], [[29.86, 2.5], [30.12, 2.5], [30.12, 2.95], [29.86, 2.95]], E.warm, { cast: false });
      for (let s = 0; s < 7; s++) { const a = mix(f0, f1, (s + 0.5) / 7), kk = 33.15 / cos(a - am); bolt(V3(cos(a) * kk, 3.9, sin(a) * kk), V3(0, 1, 0), 0.15, 0.22, T.chrome); }
    }
    for (let j = 0; j < NB; j++) {
      const a = j / NB * 2 * PI; if (nearGate(a, 0.05)) continue; const g = radial(a), big = j % 3 === 0;
      const x1 = big ? 39.4 : 38.4, w = big ? 3.4 : 2.7, h = big ? 5.0 : 4.5;
      slab([[32.6, 0], [x1, 0], [x1, 0.9], [35.2, h], [32.6, h]], w, T.conc, g, 0, 0.16);
      slab([[33.0, h - 0.05], [35.0, h - 0.05], [x1 - 0.2, 1.25], [x1 - 0.2, 1.6], [35.1, h + 0.28], [33.0, h + 0.28]], w * 0.46, T.steelD, g, 0, 0.06);
      L.box(1.9, 0.5, w * 0.8, T.steel, 32.7, h - 0.3, 0, { parent: g, dirt: 0 });
      for (const z of [-w * 0.3, w * 0.3]) for (const x of [33.5, 34.6]) bolt(V3(cos(a) * x - sin(a) * z, h, sin(a) * x + cos(a) * z), V3(0, 1, 0), 0.17, 0.3, T.chrome);
      L.box(0.7, 0.4, w + 0.5, T.concD, x1 + 0.1, 0, 0, { parent: g });
      if (big) { L.box(0.3, 0.34, 1.0, E.white, x1 + 0.08, 0.62, 0, { parent: g, ...nc }); }
    }
    if (GAME !== 'ring') gatesA();
    // broken things on the floor
    if (FLOOD) debris(T.steel);
    impacts.length = 0;
  }
  function gatesA() {
    for (const [gi, a] of GATES.entries()) {
      const g = radial(a), W = 11.2, x0 = 29.2, x1 = 39.6, xm = (x0 + x1) / 2, ln = x1 - x0;
      for (const s of [-1, 1]) { const zz = s * (W / 2 - 1.05); L.box(ln, 5.2, 2.1, T.conc, xm, 0, zz, { parent: g, dirtH: 2 }); L.box(ln - 1.6, 1.3, 0.24, T.steelD, xm - 0.2, 2.6, s * (W / 2 + 0.06), { parent: g, dirt: 0 }); L.box(ln - 3.2, 0.24, 0.16, E.gate, xm - 0.2, 3.12, s * (W / 2 + 0.2), { parent: g, ...nc }); for (let k = 0; k < 4; k++) L.box(0.5, 4.6, 0.5, T.steelD, x0 + 1.6 + k * 2.5, 0, s * (W / 2 + 0.12), { parent: g, dirtH: 1.5 }); }
      // the roof: a chamfered steel deck, plant on it
      const fr = [x0 + 0.2, x1 - 0.1].map((x) => ({ p: V3(x, 0, 0), u: V3(0, 0, 1), v: V3(0, 1, 0) })); loft(fr, [[-W / 2 - 0.1, 5.0], [W / 2 + 0.1, 5.0], [W / 2 + 0.1, 5.6], [W / 2 - 1.1, 6.6], [-W / 2 + 1.1, 6.6], [-W / 2 - 0.1, 5.6]], T.plate, { parent: g, T: 5 });
      for (const s of [-1, 1]) L.box(ln - 1.4, 0.16, 0.22, E.gate, xm, 6.5, s * (W / 2 - 1.25), { parent: g, ...nc });
      L.box(ln - 2.8, 0.36, 5.4, T.steelD, xm - 0.2, 6.6, 0, { parent: g, dirt: 0 }); L.box(1.1, 0.06, 6.6, T.haz, x1 - 1.0, 6.62, 0, { parent: g, ...nc }); L.box(0.8, 0.06, 6.6, T.haz, x0 + 1.0, 6.62, 0, { parent: g, ...nc });
      for (const z of [-1.5, 1.5]) { L.hcyl(0.72, 4.6, T.whiteD, xm - 0.6, 7.6, z, { parent: g, axis: 'x', seg: 18, dirt: 0.2 }); for (const x of [-1.8, 0, 1.8]) L.box(0.24, 1.0, 1.7, T.steelD, xm - 0.6 + x, 6.9, z, { parent: g, dirt: 0 }); }
      L.cyl(0.5, 0.7, T.steel, xm + 2.9, 6.96, 0, { parent: g, seg: 14, dirt: 0 }); L.hoop(0.5, 0.09, T.yellow, xm + 2.9, 7.8, 0, { parent: g }); L.box(0.5, 0.4, 0.5, STATE === 'whole' ? E.amber : E.red, xm + 3.4, 6.96, -2.2, { parent: g, ...nc }); L.box(0.5, 0.4, 0.5, STATE === 'whole' ? E.amber : E.red, xm + 3.4, 6.96, 2.2, { parent: g, ...nc });
      // the portal: a heavy steel frame round the mouth, hazard lips, light round the opening
      const s = new THREE.Shape(chamf(W + 0.9, 6.9, 1.3).map((p) => new THREE.Vector2(...p))), hole = new THREE.Path(chamf(6.9, 4.7, 0.9, 0.25).map((p) => new THREE.Vector2(...p)).reverse()); s.holes.push(hole); const pg = new THREE.ExtrudeGeometry(s, { depth: 0.9, bevelEnabled: true, bevelSize: 0.12, bevelThickness: 0.12, bevelSegments: 1 }); pg.rotateY(PI / 2); { const uv = pg.attributes.uv; for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) / 4, uv.getY(i) / 4); } L.mesh(pg, T.steel, x1 - 0.2, 0, 0, { parent: g, dirt: 0.5, dirtH: 2 });
      for (const z of [-1, 1]) { L.box(0.1, 3.9, 0.7, T.haz, x1 + 0.86, 0.3, z * 4.1, { parent: g, ...nc }); L.box(0.16, 3.7, 0.24, E.gate, x1 + 0.86, 0.4, z * 3.58, { parent: g, ...nc }); L.box(0.5, 0.5, 0.9, T.steelD, x1 + 1.1, 5.9, z * 3.6, { parent: g, dirt: 0 }); L.box(0.1, 0.36, 0.7, E.white, x1 + 1.36, 5.94, z * 3.6, { parent: g, ...nc }); }
      L.box(0.16, 0.26, 6.2, E.gate, x1 + 0.86, 5.12, 0, { parent: g, ...nc }); for (let k = 0; k < 7; k++) bolt(V3(x1 + 0.85, 6.3, (k - 3) * 1.4).applyAxisAngle(V3(0, 1, 0), -a), V3(cos(a), 0, sin(a)), 0.2, 0.16, T.chrome);
      // inside the lock: a grated floor, lit ribs, the inner door
      L.box(ln, 0.28, 6.9, T.grate, xm, 0, 0, { parent: g, dirt: 0 }); L.box(ln - 0.4, 0.3, 7.0, T.dark, xm, 4.9, 0, { parent: g, ...nc }); for (const x of [33, 36]) for (const z of [-1, 1]) L.box(0.3, 4.2, 0.2, E.warm === T.dark ? T.dark : E.warm, x, 0.4, z * 3.4, { parent: g, ...nc });
      L.box(0.7, 4.7, 7, T.steelD, 31.4, 0.2, 0, { parent: g, dirt: 0.3 }); L.box(0.1, 0.9, 6.6, T.haz, 31.8, 0.5, 0, { parent: g, ...nc }); L.box(0.1, 0.2, 6, E.gate, 31.82, 2.6, 0, { parent: g, ...nc });
      // the ramp down to the sea bed
      ramp(g, x1 + 0.9, x1 + 4.8, 7.4, 0.3, T.grate, T.steelD);
      // a collar where the lock goes through the glass
      L.box(0.8, 1.2, W + 1.4, T.steelD, 31.9, 6.2, 0, { parent: g, dirt: 0 }); for (const s2 of [-1, 1]) L.box(0.9, 7.4, 0.9, T.steelD, 31.9, 0, s2 * (W / 2 + 0.3), { parent: g });
    }
  }
  function ramp(g, xa, xb, w, y0, mat, edge) {
    const fr = [{ p: V3(xa, y0, 0), u: V3(0, 0, 1), v: V3(0, 1, 0) }, { p: V3(xb, -0.05, 0), u: V3(0, 0, 1), v: V3(0, 1, 0) }];
    loft(fr, [[-w / 2, -0.6], [w / 2, -0.6], [w / 2, 0], [-w / 2, 0]], mat, { parent: g, T: 2 });
    for (const s of [-1, 1]) { loft(fr, [[s * (w / 2 + 0.2) - 0.25, -0.6], [s * (w / 2 + 0.2) + 0.25, -0.6], [s * (w / 2 + 0.2) + 0.25, 0.22], [s * (w / 2 + 0.2) - 0.25, 0.22]], edge, { parent: g }); for (let k = 0; k < 4; k++) { const t = (k + 0.5) / 4; L.box(0.34, 0.14, 0.34, E.gate, mix(xa, xb, t), mix(y0, -0.05, t) + 0.2, s * (w / 2 + 0.2), { parent: g, ...nc }); } }
  }
  function debris(mat) {
    L.seed(1234);
    const gm = new THREE.MeshStandardMaterial({ color: '#9fc4c6', roughness: 0.15, metalness: 0.1, transparent: true, opacity: 0.62, side: THREE.DoubleSide, flatShading: true });
    for (let i = 0; i < 130; i++) { const hit = i % 3 ? [-13, 14] : [15, -3], x = hit[0] + RR(-11, 11), z = hit[1] + RR(-9, 9); if (Math.hypot(x, z) > 29) continue; const s = RR(0.35, 1.5), g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute([-s * RR(0.4, 1), 0, -s * 0.4, s * RR(0.4, 1), 0.05, -s * RR(0.1, 0.5), RR(-0.3, 0.3) * s, 0.1, s * RR(0.4, 1)], 3)); g.computeVertexNormals(); const m = new THREE.Mesh(g, gm); m.position.set(x, 0.12 + rnd() * 0.3, z); m.rotation.set(RR(-0.5, 0.5), rnd() * 7, RR(-0.5, 0.5)); m.renderOrder = 3; UG.add(m); }
    if (LOOK !== 'c') for (let i = 0; i < 9; i++) { const x = RR(-20, -4), z = RR(8, 24), a = rnd() * 7, l = RR(3, 7); if (Math.hypot(x, z) > 27) continue; strut(V3(x, 0.5, z), V3(x + cos(a) * l, RR(0.4, 1.8), z + sin(a) * l), V3(0, 1, 0), [[-0.4, -0.4], [0.4, -0.4], [0.4, 0.4], [-0.4, 0.4]], mat, { col: () => 0.7 }); }
  }

  // a fracture star drawn onto a curved shell: the glass's own surface again, the star thrown on it along its normal
  function starOn(geo, c, n, rad, i) {
    const u = V3(1, 0, 0).addScaledVector(n, -n.x).normalize(), v = n.clone().cross(u), t = starTexture(900 + i * 17); t.colorSpace = THREE.NoColorSpace; t.needsUpdate = true;
    const m = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, side: THREE.FrontSide, uniforms: { map: { value: t }, c: { value: c }, u: { value: u }, v: { value: v }, n: { value: n }, rad: { value: rad } },
      vertexShader: 'varying vec3 vP, vN; void main(){ vP=position; vN=normal; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }',
      fragmentShader: 'uniform sampler2D map; uniform vec3 c,u,v,n; uniform float rad; varying vec3 vP,vN; void main(){ vec3 d=vP-c; vec2 q=vec2(dot(d,u),dot(d,v))/(2.*rad)+.5; if(q.x<0.||q.y<0.||q.x>1.||q.y>1.||abs(dot(d,n))>rad*.8||dot(vN,n)<.2) discard; vec4 t=texture2D(map,q); if(t.a<.004) discard; gl_FragColor=vec4(t.rgb,t.a); }' });
    m.toneMapped = false; const me = new THREE.Mesh(geo, m); me.renderOrder = 12; me.castShadow = false; me.frustumCulled = false; OG.add(me); jets.push([c.clone(), n.clone()]);
  }

  // ================================================================ LOOK B: the Diving Bell
  function lookB() {
    const Y0 = 4.4, H = 17.2, RD = 31.8, EX = 0.80, NE = 2 / EX, PC = 0.115 * PI / 2; // (a squarer shoulder than a ball's: a bell)
    const S = (phi, a) => { const r = RD * Math.pow(Math.max(0, sin(phi)), EX), y = Y0 + H * Math.pow(Math.max(0, cos(phi)), EX); return V3(cos(a) * r, y, sin(a) * r); };
    const NM = (phi, a) => { const rr = Math.pow(Math.max(1e-4, sin(phi)), EX), yy = Math.pow(Math.max(1e-4, cos(phi)), EX), nr = Math.pow(rr, NE - 1) / RD, ny = Math.pow(yy, NE - 1) / H; return V3(cos(a) * nr, ny, sin(a) * nr).normalize(); };
    // even steps along the profile
    const LEN = [0], MM = 600; for (let i = 1; i <= MM; i++) LEN.push(LEN[i - 1] + S((i - 1) / MM * PI / 2, 0).distanceTo(S(i / MM * PI / 2, 0)));
    const phiAt = (f) => { const t = LEN[MM] * f; let lo = 0, hi = MM; while (hi - lo > 1) { const m = (lo + hi) >> 1; if (LEN[m] < t) lo = m; else hi = m; } return (lo + (t - LEN[lo]) / Math.max(1e-6, LEN[hi] - LEN[lo])) / MM * PI / 2; };
    const side = (n) => (n.dot(CAMDIR) < 0.05 ? O : U), F0 = 0.112;                         // (F0: where the crown's edge is, as a share of the way down)
    const ribA = Array.from({ length: 8 }, (_, i) => PI / 8 + i * PI / 4);
    // ---- the ribs
    for (const [ri, a] of ribA.entries()) {
      const tan = V3(-sin(a), 0, cos(a)), NS = 26, fr = Array.from({ length: NS + 1 }, (_, i) => { const f = mix(1.0, F0, i / NS), ph = phiAt(f); return { p: S(ph, a), u: tan.clone(), v: NM(ph, a), k: mix(1, 0.66, i / NS), f }; });
      const shade = (p) => { const k = 0.82 + 0.2 * clamp((p.y - 4) / 12, 0, 1); return [k, k, k]; };
      for (let q = 0; q < NS; q += 2) { const part = fr.slice(q, q + 3), g = side(part[1].v), O1 = { parent: g, col: shade, T: 5, caps: false };
        loft(part, [[-0.95, -1.2], [0.95, -1.2], [0.95, 1.1], [-0.95, 1.1]], T.iron, O1);
        loft(part, [[-1.5, 1.05], [1.5, 1.05], [1.5, 1.42], [1.25, 1.6], [-1.25, 1.6], [-1.5, 1.42]], T.iron, O1);
        loft(part, [[-0.62, 1.58], [0.62, 1.58], [0.5, 1.95], [-0.5, 1.95]], T.brass, O1);
        loft(part, [[-1.2, -1.5], [1.2, -1.5], [1.2, -1.15], [-1.2, -1.15]], T.brassD, O1); }
      for (let q = 0; q < NS * 1.5; q++) { const f = mix(0.985, F0 + 0.03, q / (NS * 1.5)), ph = phiAt(f), n = NM(ph, a), k = mix(1, 0.66, (1 - f) / (1 - F0)), p = S(ph, a).addScaledVector(n, 1.58 * k); for (const s of [-1, 1]) bolt(p.clone().addScaledVector(tan, s * 0.95 * k), n, 0.19, 0.16, T.brass, side(n), true); }
      // bolted flange joints across it
      for (const f of [0.80, 0.56, 0.33]) { const ph = phiAt(f), n = NM(ph, a), k = mix(1, 0.66, (1 - f) / (1 - F0)), c = S(ph, a), z = n.clone().cross(tan).normalize(), g = side(n);
        for (const s of [-0.42, 0.42]) loft([-0.3, 0.3].map((d) => ({ p: c.clone().addScaledVector(z, s + d), u: tan, v: n, k })), [[-2.0, -1.6], [2.0, -1.6], [2.0, 1.5], [1.5, 2.2], [-1.5, 2.2], [-2.0, 1.5]], s < 0 ? T.brass : T.brassD, { parent: g, T: 5 });
        for (const x of [-1.65, -0.6, 0.6, 1.65]) bolt(c.clone().addScaledVector(n, (Math.abs(x) > 1.5 ? 1.75 : 2.2) * k).addScaledVector(tan, x * k).addScaledVector(z, 0), n, 0.3, 0.3, T.chrome, g); }
    }
    // ---- the lenses: two to a bay, thick bulged glass in riveted brass bezels, brass plate in the corners
    const G = { pos: [], nor: [], bar: [], ran: [], idx: [] }, lens = [];
    const LV = [[0.985, F0 - 0.004]], GONE = FLOOD ? { '2_0': 1, '7_0': 1 } : {};
    for (let b = 0; b < 8; b++) for (let lv = 0; lv < 1; lv++) {
      const am = b * PI / 4 + PI / 4, [fa, fb] = LV[lv], halfA = PI / 8, m = 3.6;
      const at = (t, w, lift = 0) => { const f = mix(fa, fb, (w + 1) / 2), ph = phiAt(f), r = Math.max(2, RD * Math.pow(sin(ph), EX)), mar = 1.15 * mix(1, 0.7, (1 - f) / (1 - F0)) / r, a = am + t * (halfA - mar), n = NM(ph, a), p = S(ph, a); return { p: p.addScaledVector(n, lift), n }; };
      const sup = (th) => { const c = cos(th), s = sin(th), k = Math.pow(Math.pow(Math.abs(c), m) + Math.pow(Math.abs(s), m), -1 / m); return [c * k * 0.965, s * k * 0.955]; };
      const key = b + '_' + lv, NT = 72, NRr = 16, hw = lv ? 5 : 8.5, base = G.pos.length / 3, broken = GONE[key];
      const bul = (rho) => 2.3 * Math.pow(Math.max(0, 1 - rho * rho), 0.7) + 0.05;
      if (!broken) {
        const P = []; for (let i = 0; i <= NRr; i++) for (let j = 0; j < NT; j++) { const rho = i / NRr, [x, y] = sup(j / NT * 2 * PI), q = at(x * rho, y * rho, bul(rho)); P.push(q.p); G.pos.push(q.p.x, q.p.y, q.p.z); G.bar.push((1 - rho) * hw, 0, 0); G.ran.push(hash(b, lv, 4)); }
        const pt = (i, j) => P[i * NT + ((j % NT) + NT) % NT];
        for (let i = 0; i <= NRr; i++) for (let j = 0; j < NT; j++) { const i0 = Math.max(1, i - 1), i1 = Math.min(NRr, i + 1); let n; if (i === 0) n = at(0, 0).n; else { const dr = pt(i1 === i0 ? i1 : i1, j).clone().sub(pt(i - 1, j)), dt = pt(i, j + 1).clone().sub(pt(i, j - 1)); n = dr.cross(dt).normalize(); if (n.dot(pt(i, j)) < 0) n.negate(); } G.nor.push(n.x, n.y, n.z); }
        for (let i = 0; i < NRr; i++) for (let j = 0; j < NT; j++) { const a = base + i * NT + j, a2 = base + i * NT + (j + 1) % NT, c = a + NT, d = a2 + NT, A = P[a - base], C = P[c - base], D = P[d - base]; const o = A.clone().sub(D).cross(C.clone().sub(D)).dot(A) > 0; if (i > 0) G.idx.push(...(P[a - base].clone().sub(P[c - base]).cross(P[a2 - base].clone().sub(P[c - base])).dot(A) > 0 ? [a, a2, c] : [a, c, a2])); G.idx.push(...(P[a2 - base].clone().sub(P[c - base]).cross(P[d - base].clone().sub(P[c - base])).dot(A) > 0 ? [c, a2, d] : [c, d, a2])); }
      } else { // teeth of thick glass left round the bezel
        L.seed(60 + b); let j = 0; while (j < NT) { const w = 2 + Math.floor(rnd() * 5), dp = RR(0.12, 0.5) * (rnd() < 0.3 ? 1.5 : 1), b0 = G.pos.length / 3, sk = RR(-0.8, 0.8); const q = []; for (const [jj, rho] of [[j, 1], [j + w, 1], [j + w / 2 + sk, 1 - dp]]) { const [x, y] = sup(jj / NT * 2 * PI), z = at(x * rho, y * rho, bul(rho)); q.push(z); G.pos.push(z.p.x, z.p.y, z.p.z); G.nor.push(z.n.x, z.n.y, z.n.z); G.bar.push(-1, 0, 0); G.ran.push(rnd()); } const fl = q[1].p.clone().sub(q[0].p).cross(q[2].p.clone().sub(q[0].p)).dot(q[0].n) > 0; G.idx.push(...(fl ? [b0, b0 + 1, b0 + 2] : [b0, b0 + 2, b0 + 1])); j += w; } }
      // the plate in the corners, the bezel, its bolts
      { const pos = [], nor = [], uv = [], idx = [], NP = 96; for (let j = 0; j <= NP; j++) { const th = j / NP * 2 * PI, [x, y] = sup(th), k = 1.0 / Math.max(Math.abs(cos(th)), Math.abs(sin(th))); for (const [X, Y] of [[x, y], [cos(th) * k * 1.12, sin(th) * k * 1.04]]) { const q = at(clamp(X, -1.12, 1.12), clamp(Y, -1.04, 1.04), 0.05); pos.push(q.p.x, q.p.y, q.p.z); nor.push(q.n.x, q.n.y, q.n.z); uv.push(X * 2, Y * 2); } if (j < NP) { const a = j * 2; idx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2); } }
        const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setAttribute('color', new THREE.Float32BufferAttribute(new Array(pos.length).fill(0.95), 3)); g.setIndex(idx); const pm = T.brassDS || (T.brassDS = Object.assign(T.brass.clone(), { side: THREE.DoubleSide })); const me = new THREE.Mesh(g, pm); me.castShadow = me.receiveShadow = true; side(at(0, 0).n).add(me);
        const loop = Array.from({ length: 64 }, (_, j) => { const th = j / 64 * 2 * PI, [x, y] = sup(th), q = at(x, y), q2 = at(sup(th + 0.05)[0], sup(th + 0.05)[1]), z = q2.p.clone().sub(q.p).normalize(), v = q.n, u = v.clone().cross(z).normalize(); return { p: q.p, u, v }; });
        for (let s = 0; s < 64; s += 8) { const part = Array.from({ length: 9 }, (_, i) => loop[(s + i) % 64]); loft(part, [[-0.42, -0.35], [0.42, -0.35], [0.42, 0.30], [0.2, 0.52], [-0.2, 0.52], [-0.42, 0.30]], T.brass, { parent: side(part[4].v), caps: false, T: 3 }); }
        const nb = lv ? 18 : 30; for (let j = 0; j < nb; j++) { const th = (j + 0.5) / nb * 2 * PI, [x, y] = sup(th), q = at(x, y, 0.5); bolt(q.p, q.n, 0.17, 0.14, T.brassD, side(q.n), true); } }
      lens.push({ b, lv, am, at, bul, broken });
    }
    addGlass(G.pos, G.nor, G.bar, G.ran, G.idx);
    // hoops of brass between the two tiers of lenses
    for (const [f, w] of [[0.995, 0.8]]) { const ph = phiAt(f); for (let b = 0; b < 8; b++) { const a0 = PI / 8 + b * PI / 4 + 0.03, a1 = a0 + PI / 4 - 0.06, n = NM(ph, (a0 + a1) / 2), fr = Array.from({ length: 13 }, (_, i) => { const a = mix(a0, a1, i / 12), v = NM(ph, a); return { p: S(ph, a), u: v.clone().cross(V3(-sin(a), 0, cos(a))).normalize(), v }; }); loft(fr, [[-w * 0.62, -0.5], [w * 0.62, -0.5], [w * 0.62, 0.55], [w * 0.4, 0.8], [-w * 0.4, 0.8], [-w * 0.62, 0.55]], T.iron, { parent: side(n), T: 5 }); for (let i = 0; i < 12; i++) { const a = mix(a0, a1, (i + 0.5) / 12), v = NM(ph, a); bolt(S(ph, a).addScaledVector(v, 0.78), v, 0.2, 0.15, T.brass, side(v), true); } } }
    // ---- the crown: a flanged brass cap, its hatch and lifting eye, the great lamp hung under it
    { const y = S(phiAt(F0), 0).y - 0.2, rc = RD * Math.pow(sin(phiAt(F0)), EX), g = new THREE.Group(); g.position.y = y; O.add(g);
      L.cyl(rc + 1.15, 0.8, T.iron, 0, 0, 0, { parent: g, seg: 48, dirt: 0 }); L.cyl(rc + 0.75, 0.7, T.brassD, 0, 0.8, 0, { parent: g, seg: 48, dirt: 0 });
      for (let i = 0; i < 24; i++) { const a = i / 24 * 2 * PI; bolt(V3(cos(a) * (rc + 0.8), y + 0.8 + 0.0, sin(a) * (rc + 0.8)).add(V3(0, 0.0, 0)), V3(0, 1, 0), 0.26, 0.9, T.chrome, O); }
      const prof = [[rc + 0.2, 1.5], [rc + 0.1, 2.1], [rc - 0.5, 2.9], [rc - 1.6, 3.6], [rc - 2.7, 3.9], [0, 3.95]].map(([a, b]) => new THREE.Vector2(a, b)); L.mesh(new THREE.LatheGeometry(prof, 48), T.brass, 0, 0, 0, { parent: g, dirt: 0 });
      for (const r of [rc - 0.45]) L.hoop(r, 0.16, T.copper, 0, 2.95, 0, { parent: g });
      for (let i = 0; i < 8; i++) { const a = i / 8 * 2 * PI, q = radial(a, g); L.cyl(0.62, 0.3, T.brassD, rc - 0.98, 3.05, 0, { parent: q, seg: 16, dirt: 0 }).rotation.z = -0.62; L.cyl(0.42, 0.12, live ? E.hot : T.dark, rc - 0.80, 3.28, 0, { parent: q, seg: 14, ...nc }).rotation.z = -0.62; }
      L.cyl(1.7, 0.55, T.iron, 0, 3.9, 0, { parent: g, seg: 24, dirt: 0 }); L.cyl(1.35, 0.3, T.brassD, 0, 4.45, 0, { parent: g, seg: 24, dirt: 0 }); L.hoop(1.15, 0.13, T.chrome, 0, 5.2, 0, { parent: g }); for (let k = 0; k < 3; k++) L.box(2.2, 0.14, 0.18, T.chrome, 0, 5.12, 0, { parent: g, ry: k * PI / 3, dirt: 0 }); L.cyl(0.24, 0.8, T.chrome, 0, 4.6, 0, { parent: g, seg: 10, dirt: 0 });
      // the lamp: a caged drum of glass
      const lg = new THREE.Group(); lg.position.y = -7.4; lg.scale.set(1.22, 1.12, 1.22); g.add(lg); L.cyl(0.5, 3, T.iron, 0, 4.2, 0, { parent: lg, seg: 12, ...nc }); L.cyl(2.5, 3.6, live ? (CRACK ? EM('#ffc98a', 1.3) : EM('#ffd9a0', 2.2)) : M.plain('#34413f', 0.2, 0.2), 0, 0.5, 0, { parent: lg, seg: 28, ...nc }); L.cyl(2.9, 0.5, T.brass, 0, 0, 0, { parent: lg, seg: 28, rTop: 2.9, ...nc }); L.cyl(3.0, 0.5, T.brass, 0, 3.9, 0, { parent: lg, seg: 28, ...nc }); for (let i = 0; i < 10; i++) { const a = i / 10 * 2 * PI; L.cyl(0.11, 3.6, T.brassD, cos(a) * 2.75, 0.4, sin(a) * 2.75, { parent: lg, seg: 6, ...nc }); } for (const yy of [1.6, 2.8]) L.hoop(2.75, 0.09, T.brassD, 0, yy, 0, { parent: lg, cast: false }); L.cyl(1.2, 0.5, T.brass, 0, -0.45, 0, { parent: lg, seg: 20, rTop: 2.4, ...nc });
      g.traverse((o) => { if (o.isMesh) o.castShadow = false; }); L.mark('crown', 0, y, 0); L.mark('lamp', 0, y - 2, 0); }
    // ---- the ring: riveted iron, stepped, a brass rail, eight cast shoes under the ribs
    for (let q = 0; q < 4; q++) {
      const a0 = q * PI / 2 + 0.155, a1 = (q + 1) * PI / 2 - 0.155, fr = ringFrames(a0, a1, 40);
      loft(fr, [[30.0, 0], [37.6, 0], [37.6, 1.5], [37.2, 1.8], [36.2, 1.8], [35.2, 3.6], [34.6, 3.8], [30.0, 3.8]], T.iron, { T: 6, col: (p) => groundTint(p) });
      loft(fr, [[31.0, 3.8], [33.6, 3.8], [33.6, 4.4], [33.2, 4.7], [31.0, 4.7]], T.brass, { T: 5 });
      loft(fr, circle(0.27, 8).map(([x, y]) => [37.3 + x, 2.2 + y]), T.brass, { round: true });
      for (let i = 0; i < 48; i++) { const a = mix(a0, a1, (i + 0.5) / 48); bolt(V3(cos(a) * 36.75, 1.8, sin(a) * 36.75), V3(0, 1, 0), 0.2, 0.16, T.brass, U, true); if (i % 2) bolt(V3(cos(a) * 34.1, 3.8, sin(a) * 34.1), V3(0, 1, 0), 0.2, 0.2, T.chrome); if (i % 6 === 0) L.cyl(0.16, 0.5, T.brassD, cos(a) * 37.3, 1.75, sin(a) * 37.3, { parent: U, seg: 8, dirt: 0 }); }
      const NL = 10; for (let i = 0; i < NL; i++) { const b0 = mix(a0, a1, (i + 0.12) / NL), b1 = mix(a0, a1, (i + 0.88) / NL), bm = (b0 + b1) / 2; if (ribA.some((r) => Math.abs(Math.atan2(sin(bm - r), cos(bm - r))) < 0.10)) continue; const f2 = ringFrames(b0, b1, 5);
        loft(f2, [[35.12, 3.30], [35.98, 1.86], [36.34, 2.06], [35.48, 3.50]], T.brass, { cast: false }); loft(ringFrames(mix(b0, b1, 0.07), mix(b0, b1, 0.93), 5), [[35.42, 3.18], [35.92, 2.32], [36.22, 2.5], [35.72, 3.34]], FLOOD && (i * 7 + q) % 9 === 0 || CRACK && i % 5 === 2 ? E.red : E.team, { cast: false });
        loft(ringFrames(b0, b1, 4), [[29.76, 2.7], [30.02, 2.7], [30.02, 3.2], [29.76, 3.2]], E.warm, { cast: false }); }
    }
    for (const a of ribA) { const g = radial(a), W = 6.0; slab([[30.6, 0], [40.6, 0], [40.6, 1.3], [38.6, 3.2], [36.4, 6.4], [34.4, 7.2], [31.0, 7.2]], W, T.iron, g, 0, 0.25); slab([[31.2, 7.0], [34.5, 7.0], [36.5, 6.2], [38.7, 3.05], [40.2, 1.6], [40.4, 1.9], [38.9, 3.55], [36.7, 6.75], [34.6, 7.6], [31.2, 7.6]], W * 0.62, T.brassD, g, 0, 0.08);
      for (const z of [-1, 1]) { slab([[34.5, 0], [39.8, 0], [39.8, 1.0], [37.4, 3.0], [35.4, 5.6], [34.5, 5.8]], 0.7, T.brassD, g, z * (W / 2 + 0.35), 0.1); for (const [x, y] of [[33, 7.55], [35.6, 6.95], [37.7, 5.0], [39.2, 2.9]]) { const n = V3(x < 34 ? 0 : 0.8, 1, 0).normalize().applyAxisAngle(V3(0, 1, 0), -a); bolt(V3(x, y - 0.25, z * 1.25).applyAxisAngle(V3(0, 1, 0), -a), n, 0.42, 0.5, T.chrome); } }
      L.cyl(0.6, 0.5, T.brass, 40.0, 1.4, 0, { parent: g, seg: 14 }); L.cyl(0.42, 0.2, E.white, 40.0, 1.9, 0, { parent: g, seg: 12, ...nc }); }
    gatesB();
    if (FLOOD) debris(T.iron);
    if (CRACK) { const g = OG.children.find((o) => o.renderOrder === 10).geometry; for (const [b, lv, t, w, rad, i] of [[2, 0, -0.05, -0.15, 9.4, 0], [1, 0, 0.1, -0.5, 7.4, 1], [0, 0, -0.1, -0.35, 8.0, 2], [3, 0, 0.1, 0.1, 6.6, 3], [6, 0, 0.1, 0.0, 6.2, 1], [7, 0, -0.1, -0.3, 6.8, 2]]) { const q = lens.find((l) => l.b === b && l.lv === lv), z = q.at(t, w, q.bul(Math.max(Math.abs(t), Math.abs(w)))); starOn(g, z.p, z.n, rad, i); } }
  }
  function gatesB() {
    for (const a of GATES) {
      const g = radial(a), cy = 2.7, r = 4.9, x0 = 29.4, x1 = 38.8, ln = x1 - x0, xm = (x0 + x1) / 2;
      L.hcyl(r, ln, T.iron, xm, cy, 0, { parent: g, axis: 'x', seg: 48, dirt: 0.5 }); for (const x of [30.2, 32.9, 35.6]) { const t = new THREE.TorusGeometry(r + 0.05, 0.42, 6, 56); t.rotateY(PI / 2); L.mesh(t, T.brass, x, cy, 0, { parent: g, dirt: 0.4, dirtH: 3 }); }
      for (const x of [31.5, 34.2, 37]) for (let k = 0; k < 15; k++) { const t = mix(-0.15, PI + 0.15, k / 14), n = V3(0, sin(t), cos(t)); bolt(V3(x, cy + n.y * r, n.z * r).applyAxisAngle(V3(0, 1, 0), -a), n.applyAxisAngle(V3(0, 1, 0), -a), 0.22, 0.16, T.brass, U, true); }
      for (const s of [-1, 1]) { const fr = [x0 + 1.2, x1 - 0.8].map((x) => ({ p: V3(x, cy + r * 0.80, s * r * 0.62), u: V3(0, -s * 0.62 * s * s, 1 * s * 0.80 * 0 + 0.8), v: V3(0, 0.8, s * 0.62) })); L.box(ln - 2.6, 0.26, 0.42, E.gate, xm, cy + r * 0.79, s * r * 0.64, { parent: g, ...nc }); L.box(ln - 2.2, 0.2, 0.8, T.brassD, xm, cy + r * 0.75, s * r * 0.655, { parent: g, ...nc }); }
      // on its back: a relief valve, gauges, a walk
      L.box(ln - 2, 0.2, 2.6, T.grate, xm, cy + r - 0.02, 0, { parent: g, dirt: 0 }); L.cyl(0.9, 1.1, T.brass, xm + 0.4, cy + r + 0.2, 0, { parent: g, seg: 18, dirt: 0 }); L.sphere(0.9, T.brass, xm + 0.4, cy + r + 1.3, 0, { parent: g, dome: true, dirt: 0 }); L.hoop(0.7, 0.12, T.chrome, xm + 0.4, cy + r + 2.5, 0, { parent: g }); L.box(0.6, 0.5, 0.6, STATE === 'whole' ? E.amber : E.red, xm + 3.0, cy + r + 0.15, 0, { parent: g, ...nc }); L.cyl(0.55, 0.5, T.copper, xm - 2.4, cy + r + 0.2, 0, { parent: g, seg: 14, dirt: 0 });
      // the mouth: a bolted brass flange, light round the opening
      const s = new THREE.Shape(); s.absarc(0, cy, r + 1.1, 0, 2 * PI); const h = new THREE.Path(); h.absarc(0, cy + 0.1, 3.55, 0, 2 * PI, true); s.holes.push(h); const fg = new THREE.ExtrudeGeometry(s, { depth: 1.0, bevelEnabled: true, bevelSize: 0.16, bevelThickness: 0.16, bevelSegments: 2, curveSegments: 40 }); fg.rotateY(PI / 2); { const uv = fg.attributes.uv; for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) / 4, uv.getY(i) / 4); } L.mesh(fg, T.brass, x1 - 0.2, 0, 0, { parent: g, dirt: 0.5, dirtH: 3 });
      for (let k = 0; k < 20; k++) { const t = (k + 0.5) / 20 * 2 * PI; if (cy + sin(t) * 5.2 < 0.4) continue; bolt(V3(x1 + 0.9, cy + sin(t) * 5.25, cos(t) * 5.25).applyAxisAngle(V3(0, 1, 0), -a), V3(cos(a), 0, sin(a)), 0.34, 0.4, T.chrome); }
      { const t = new THREE.TorusGeometry(3.95, 0.2, 8, 48); t.rotateY(PI / 2); L.mesh(t, E.gate, x1 + 1.0, cy + 0.1, 0, { parent: g, ...nc }); }
      for (const z of [-3.4, 3.4]) { L.cyl(0.5, 0.8, T.brassD, x1 + 0.7, cy + 4.9, z, { parent: g, seg: 12, dirt: 0 }); L.sphere(0.42, E.white, x1 + 1.1, cy + 5.2, z, { parent: g, cast: false }); }
      // the round door, swung wide on its hinge, its handwheel and dogs
      const d = new THREE.Group(); d.position.set(x1 + 1.0, cy + 0.1, 5.6); d.rotation.y = -1.25; g.add(d); { const q = new THREE.CylinderGeometry(3.6, 3.6, 0.7, 40); q.rotateX(PI / 2); L.mesh(q, T.iron, 0, 0, 3.6, { parent: d, dirt: 0.3, dirtH: 3, rx: 0 }).rotation.y = PI / 2 * 0; const m = d.children[0]; m.rotation.y = PI / 2; const t = new THREE.TorusGeometry(3.4, 0.3, 8, 40); t.rotateY(PI / 2); L.mesh(t, T.brass, 0.3, 0, 3.6, { parent: d, dirt: 0 }); const w = new THREE.TorusGeometry(1.4, 0.16, 8, 30); w.rotateY(PI / 2); L.mesh(w, T.chrome, 0.9, 0, 3.6, { parent: d, dirt: 0 }); for (let k = 0; k < 3; k++) { const bx = L.box(0.16, 2.8, 0.2, T.chrome, 0.9, 0, 3.6, { parent: d, dirt: 0 }); bx.geometry.translate(0, -1.4, 0); bx.rotation.x = k * PI / 3; } for (let k = 0; k < 6; k++) { const bx = L.box(0.3, 1.2, 0.5, T.brassD, 0.5, 0, 3.6, { parent: d, dirt: 0 }); bx.geometry.translate(0, 1.9, 0); bx.rotation.x = k * PI / 3 + 0.5; } }
      L.box(0.9, 2.2, 0.9, T.brassD, x1 + 0.8, cy - 1, 5.5, { parent: g, dirt: 0 });
      // in the lock
      L.box(ln, 0.3, 6.4, T.grate, xm, 0.0, 0, { parent: g, dirt: 0 }); { const q = new THREE.CylinderGeometry(3.6, 3.6, 7.2, 36, 1, true); q.rotateZ(PI / 2); L.mesh(q, new THREE.MeshStandardMaterial({ color: '#4a4237', roughness: 0.6, metalness: 0.5, side: THREE.BackSide }), x1 - 3.6, cy + 0.1, 0, { parent: g, ...nc }); const dg = new THREE.CircleGeometry(3.6, 36); dg.rotateY(PI / 2); L.mesh(dg, T.brassD, x1 - 6.6, cy + 0.1, 0, { parent: g, ...nc }); for (const x of [-1.6, -4.2]) { const t = new THREE.TorusGeometry(3.45, 0.14, 6, 40); t.rotateY(PI / 2); L.mesh(t, live ? E.warm : T.dark, x1 + x, cy + 0.1, 0, { parent: g, ...nc }); } }
      ramp(g, x1 + 1.2, x1 + 5.0, 6.6, 0.3, T.grate, T.brassD);
      L.box(ln - 2, 2.0, 11.2, T.iron, xm - 0.4, 0, 0, { parent: g, dirt: 0.8, dirtH: 2 });
    }
  }

  // ================================================================ LOOK C: the Membrane
  function lookC() {
    const Y0 = 2.5, RM = 32.6, H = 14.6, PMAX = 1.83, YC = Y0 - H * cos(PMAX), CB = [-27.9, -16.74, -5.58, 5.58, 16.74, 27.9], SP = 11.16, C45 = Math.SQRT1_2;
    const eP = V3(C45, 0, C45), eQ = V3(-C45, 0, C45), pq = (x, z) => [x * C45 + z * C45, -x * C45 + z * C45];
    const near = (v) => { let d = 99; for (const c of CB) d = Math.min(d, Math.abs(v - c)); return d; };
    // slack when the air is gone: it sags between its moorings, worst where it was torn
    const sag = (x, z) => { if (!FLOOD) return 0; const r2 = (x * x + z * z) / (RM * RM), k = clamp(1 - r2, 0, 1); return Math.pow(k, 0.8) * (5.2 + 3.4 * Math.exp(-((x + 12) ** 2 + (z - 10) ** 2) / 190) + 2.4 * Math.exp(-((x - 15) ** 2 + (z + 2) ** 2) / 150)) + 0.5 * sin(x * 0.5) * cos(z * 0.45) * Math.sqrt(k); };
    const base = (phi, a) => { const r = RM * sin(phi), x = cos(a) * r, z = sin(a) * r, n = V3(cos(a) * sin(phi) / RM, cos(phi) / H, sin(a) * sin(phi) / RM).normalize(); return { p: V3(x, YC + H * cos(phi) - sag(x, z), z), n }; };
    const top = (x, z) => base(Math.asin(clamp(Math.hypot(x, z) / RM, 0, 1)), Math.atan2(z, x));
    const NPH = 190, NA = 480, pos = [], bar = [], ran = [], idx = [];
    for (let i = 0; i <= NPH; i++) for (let j = 0; j < NA; j++) {
      const phi = Math.max(0.0008, PMAX * Math.pow(i / NPH, 0.92)), a = j / NA * 2 * PI, { p, n } = base(phi, a), [u, v] = pq(p.x, p.z), cu = near(u), cv = near(v), e = Math.min(cu, cv);
      const bump = Math.pow(clamp(cu / (SP / 2), 0, 1), 0.55) * Math.pow(clamp(cv / (SP / 2), 0, 1), 0.55), fade = clamp((PMAX - phi) / 0.12, 0, 1), A = FLOOD ? -0.9 : 1.75; p.addScaledVector(n, A * Math.min(1, bump * 1.02) * fade + (FLOOD ? 0.25 * sin(u * 2.1 + v) * sin(v * 1.7) * fade : 0));
      pos.push(p.x, p.y, p.z); const cell = Math.floor((u + SP * 5.5) / SP) * 13 + Math.floor((v + SP * 5.5) / SP); bar.push(e, cell, 1 - fade); ran.push(FLOOD && (cell === 81 || cell === 82) ? 0.02 : hash(cell, 3));
    }
    for (let i = 0; i < NPH; i++) for (let j = 0; j < NA; j++) { const a = i * NA + j, b = i * NA + (j + 1) % NA, c = a + NA, d = b + NA; idx.push(a, b, c, b, d, c); }
    const g0 = new THREE.BufferGeometry(); g0.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g0.setIndex(idx); g0.computeVertexNormals(); const nn = g0.attributes.normal; let flip = nn.getY(NA * 20) < 0; if (flip) { for (let i = 0; i < idx.length; i += 3) { const t = idx[i]; idx[i] = idx[i + 1]; idx[i + 1] = t; } g0.setIndex(idx); g0.computeVertexNormals(); }
    addGlass(pos, Array.from(g0.attributes.normal.array), bar, ran, idx);
    const side = (n) => (n.dot(CAMDIR) < 0.05 ? O : U);
    // ---- the net: twelve steel cables in two crossing sets, clamped where they meet, each down to its winch
    const ends = [], CR = 0.27;
    for (const fam of [0, 1]) for (const c of CB) {
      const e1 = fam ? eQ : eP, e2 = fam ? eP : eQ, qm = Math.sqrt(RM * RM - c * c), N = 40, up = [], lift = 0.3 + fam * 0.42;
      for (let i = 0; i <= N; i++) { const q = -qm * cos(i / N * PI) * 0.9985, x = e1.x * c + e2.x * q, z = e1.z * c + e2.z * q, t = top(x, z); up.push([t.p.addScaledVector(t.n, lift), t.n]); }
      const snapped = FLOOD && ((fam === 0 && c === 5.58) || (fam === 1 && c === -16.74));
      for (let i = 0; i < N; i += 2) { if (snapped && i >= 12 && i < 20) continue; const pt = up.slice(i, i + 3); tube(pt.map((p) => p[0]), CR, T.cable, { parent: side(pt[1][1]), straight: true, seg: 7, caps: false }); }
      if (snapped) for (const [i, d] of [[12, 1], [20, -1]]) { const p = up[i][0], P = [p.clone()]; let q = p.clone(), dir = up[i][0].clone().sub(up[i - d][0]).normalize(); for (let s = 0; s < 6; s++) { dir.y -= 0.35; dir.x += RR(-0.3, 0.3); dir.normalize(); q = q.clone().addScaledVector(dir, 1.5); P.push(q); } tube(P, CR, T.cable, { parent: O, seg: 6 }); }
      for (const p of [up[0][0], up[N][0]]) ends.push({ p, a: Math.atan2(p.z, p.x) });
    }
    for (const u of CB) for (const v of CB) { const x = eP.x * u + eQ.x * v, z = eP.z * u + eQ.z * v; if (Math.hypot(x, z) > RM - 1.2) continue; const t = top(x, z), g = new THREE.Group(); g.position.copy(t.p).addScaledVector(t.n, 0.2); g.quaternion.setFromUnitVectors(V3(0, 1, 0), t.n); side(t.n).add(g); L.cyl(0.78, 0.42, T.steelD, 0, 0, 0, { parent: g, seg: 16, dirt: 0 }); L.cyl(0.6, 0.5, T.white, 0, 0.42, 0, { parent: g, seg: 16, rTop: 0.42, dirt: 0 }); L.cyl(0.26, 0.14, FLOOD ? T.dark : E.team, 0, 0.9, 0, { parent: g, seg: 12, ...nc }); }
    // ---- rags of the skin hanging from the net
    if (FLOOD) {
      L.seed(808); const P = [], Nn = [], B = [], Rr = [], I = [];
      for (let k = 0; k < 90; k++) { const fam = k % 2, c = CB[Math.floor(rnd() * 6)], e1 = fam ? eQ : eP, e2 = fam ? eP : eQ, qm = Math.sqrt(RM * RM - c * c) * 0.92, q0 = RR(-qm, qm), w = RR(2.2, 6.0), len = RR(3.5, 9.5), NU = 6, NV = 10, b0 = P.length / 3, dr = V3(RR(0.1, 0.7), -0.9, RR(0.2, 0.9)).normalize(), ph = rnd() * 6; let bad = false;
        for (let j = 0; j <= NV; j++) for (let i = 0; i <= NU; i++) { const s = i / NU - 0.5, tt = j / NV, q = q0 + s * w * (1 - tt * 0.7 * hash(k, 1)), x = e1.x * c + e2.x * q, z = e1.z * c + e2.z * q, t = top(x, z); if (Math.hypot(x, z) > RM * 0.97 || (x > 11 && x < 27 && z > -17 && z < 3)) bad = true; const p = t.p.clone().addScaledVector(dr, len * tt * (0.6 + 0.4 * hash(k, i, 7))); p.y += 0.5 * sin(s * 7 + tt * 5 + ph) * tt; p.addScaledVector(e1, 0.9 * sin(tt * 4 + s * 5 + ph) * tt + tt * RR(0, 0.02)); if (p.y < 0.4) p.y = 0.4 + rnd() * 0.2; P.push(p.x, p.y, p.z); const nv = V3(sin(s * 9 + ph + tt * 4), 1.1, cos(tt * 7 + ph)).normalize(); Nn.push(nv.x, nv.y, nv.z); B.push(Math.min((0.5 - Math.abs(s)) * w, (1 - tt) * len) + 0.2, 0, 0); Rr.push(hash(k, 5)); }
        if (bad) { P.length = b0 * 3; Nn.length = b0 * 3; B.length = b0 * 3; Rr.length = b0; continue; }
        for (let j = 0; j < NV; j++) for (let i = 0; i < NU; i++) { const a = b0 + j * (NU + 1) + i; I.push(a, a + 1, a + NU + 1, a + 1, a + NU + 2, a + NU + 1); } }
      const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(Nn, 3)); g.setAttribute('aB', new THREE.Float32BufferAttribute(B, 3)); g.setAttribute('aR', new THREE.Float32BufferAttribute(Rr, 1)); g.setIndex(I); const mm = glassMat({ rag: true }); mm.side = THREE.DoubleSide; const me = new THREE.Mesh(g, mm); me.renderOrder = 11; me.castShadow = false; OG.add(me);
    }
    // ---- the clamp ring: a low concrete footing, a smooth white collar, an unbroken line of light
    for (let q = 0; q < 4; q++) {
      const a0 = q * PI / 2 + 0.135, a1 = (q + 1) * PI / 2 - 0.135, fr = ringFrames(a0, a1, 44);
      loft(fr, [[30.6, 0], [36.2, 0], [36.2, 0.7], [35.6, 1.1], [30.6, 1.1]], T.conc, { T: 6, col: (p) => groundTint(p) });
      loft(fr, [[30.9, 1.1], [34.9, 1.1], [35.0, 1.6], [34.5, 2.5], [33.6, 2.95], [32.4, 3.0], [31.6, 2.7], [30.9, 2.5]], T.white, { T: 6 });
      loft(fr, [[34.62, 2.05], [34.98, 1.42], [35.24, 1.56], [34.86, 2.2]], E.team, { cast: false }); loft(fr, [[34.40, 2.62], [34.66, 2.16], [34.84, 2.26], [34.58, 2.72]], T.dark, { cast: false });
      loft(ringFrames(a0, a1, 44), [[30.5, 1.5], [30.92, 1.5], [30.92, 1.95], [30.5, 1.95]], E.warm, { cast: false });
      for (let i = 0; i < 26; i++) { const a = mix(a0, a1, (i + 0.5) / 26), g = radial(a); L.box(1.7, 0.34, 0.7, T.steelD, 33.2, 2.78, 0, { parent: g, dirt: 0 }).rotation.z = -0.12; bolt(V3(cos(a) * 33.7, 3.05, sin(a) * 33.7), V3(0, 1, 0), 0.17, 0.2, T.chrome); }
    }
    // ---- ballast: great blocks sunk in the sand, a winch on each for every cable
    ends.sort((a, b) => a.a - b.a); const groups = []; for (const e of ends) { const l = groups[groups.length - 1]; if (l && e.a - l[l.length - 1].a < 0.06) l.push(e); else groups.push([e]); }
    for (const gr of groups) { const a = gr.reduce((s, e) => s + e.a, 0) / gr.length, g = radial(a), two = gr.length > 1, W = two ? 6.6 : 4.8, x0 = 36.4, x1 = 42.0;
      slab([[x0, -0.3], [x1, -0.3], [x1, 1.9], [x1 - 0.8, 2.6], [x0 + 0.6, 2.6], [x0, 2.0]], W, T.conc, g, 0, 0.28); L.box(x1 - x0 - 1.4, 0.16, W - 1.2, T.steelD, (x0 + x1) / 2 - 0.1, 2.6, 0, { parent: g, dirt: 0 }); for (const s of [-1, 1]) L.box(x1 - x0 - 1.6, 0.05, 0.42, T.haz, (x0 + x1) / 2 - 0.1, 2.77, s * (W / 2 - 0.85), { parent: g, ...nc });
      for (const [ei, e] of gr.entries()) { const z = (ei - (gr.length - 1) / 2) * 2.7; tube([e.p, V3(cos(a) * 37.9 - sin(a) * z, 3.9, sin(a) * 37.9 + cos(a) * z)], CR, T.cable, { straight: true, seg: 7, parent: U }); L.hcyl(0.78, 1.5, T.cable, 38.5, 3.5, z, { parent: g, axis: 'z', seg: 20, dirt: 0 }); for (const s of [-1, 1]) L.hcyl(1.05, 0.2, T.white, 38.5, 3.5, z + s * 0.8, { parent: g, axis: 'z', seg: 24, dirt: 0 }); L.box(1.5, 1.2, 1.5, T.steelD, 40.2, 2.75, z, { parent: g, dirt: 0 }); L.box(0.6, 0.16, 0.6, E.gate, 40.2, 3.95, z, { parent: g, ...nc }); for (const s of [-1, 1]) L.box(1.4, 1.0, 0.18, T.steelD, 38.5, 2.7, z + s * 1.0, { parent: g, dirt: 0 }); }
      for (const s of [-1, 1]) { L.hoop(0.42, 0.12, T.steelD, x1 - 0.5, 2.7, s * (W / 2 - 0.9), { parent: g }); }
    }
    // ---- the blowers that hold it up: four fans on the diagonals, a fat ribbed hose from each through the collar
    for (let q = 0; q < 4; q++) { const a = PI / 4 + q * PI / 2, g = radial(a); L.cyl(2.5, 2.4, T.white, 39.6, 0.2, 0, { parent: g, seg: 30, dirtH: 1.2 }); L.cyl(2.7, 0.4, T.steelD, 39.6, 0, 0, { parent: g, seg: 30 }); L.cyl(2.2, 0.12, T.dark, 39.6, 2.6, 0, { parent: g, seg: 30, ...nc }); L.hoop(2.35, 0.2, T.whiteD, 39.6, 2.7, 0, { parent: g }); for (let k = 0; k < 7; k++) { const b = L.box(1.9, 0.08, 0.62, T.steel, 0, 0, 0, { parent: g, dirt: 0 }); b.geometry.translate(1.1, 0, 0); b.position.set(39.6, 2.76, 0); b.rotation.set(0.35, k / 7 * 2 * PI, 0, 'YXZ'); } L.cyl(0.5, 0.3, FLOOD ? T.dark : E.team, 39.6, 2.74, 0, { parent: g, seg: 14, ...nc });
      for (let k = 0; k < 9; k++) { const t = k / 8, x = mix(37.4, 32.6, t), y = 1.3 + 1.9 * sin(t * PI * 0.7); const h = new THREE.TorusGeometry(0.95, 0.36, 8, 20); h.rotateY(PI / 2); L.mesh(h, T.whiteD, x, y, 0, { parent: g, dirt: 0 }).rotation.z = 0.5 - t; } }
    gatesC();
    if (FLOOD) debris(T.cable);
    if (CRACK) { const g = OG.children.find((o) => o.renderOrder === 10).geometry; for (const [x, z, rad, i] of [[-13, 15, 9.6, 0], [10.5, 10, 8.0, 1], [-2, 24, 7.8, 2], [22, 1, 7.6, 3], [-22, -4, 7.4, 1], [3, -11, 6.4, 2]]) { const t = top(x, z); starOn(g, t.p.addScaledVector(t.n, 1.2), t.n, rad, i); } }
  }
  function gatesC() {
    const arch = (hw, h, n = 18, y0 = 0) => { const P = [[-hw, y0], [hw, y0]], rr = hw; for (let i = 0; i <= n; i++) { const t = i / n * PI; P.push([Math.sign(cos(t)) * Math.pow(Math.abs(cos(t)), 0.72) * rr, h - rr * 0.78 + Math.pow(sin(t), 0.8) * rr * 0.78]); } return P; };
    const EB = E.gate.clone(); EB.side = THREE.BackSide; EB.userData = { glow: E.gate.userData.glow };
    for (const a of GATES) {
      const g = radial(a), x0 = 29.6, x1 = 39.4, NF = 60, fr = Array.from({ length: NF + 1 }, (_, i) => { const x = mix(x0, x1, i / NF), w = Math.abs(sin((x - x0) / 1.96 * PI)); return { p: V3(x, 0, 0), u: V3(0, 0, 1), v: V3(0, 1, 0), k: 0.955 + 0.055 * Math.pow(w, 0.5) }; });
      { const inn = new THREE.MeshStandardMaterial({ color: '#4c5659', roughness: 0.7, side: THREE.BackSide }); loft([x0, x1 + 0.4].map((q) => ({ p: V3(q, 0, 0), u: V3(0, 0, 1), v: V3(0, 1, 0) })), arch(3.75, 5.15, 18, 0.2), inn, { parent: g, caps: false, cast: false }); }
      loft(fr, arch(5.0, 6.3), T.white, { parent: g, caps: false, T: 5, col: (p) => { const k = 0.72 + 0.28 * clamp(p.y / 3, 0, 1); return [k, k, k]; } });
      for (const x of [x0 + 1.96, x0 + 5.88]) loft([x - 0.12, x + 0.12].map((q) => ({ p: V3(q, 0, 0), u: V3(0, 0, 1), v: V3(0, 1, 0) })), arch(5.02, 6.32), E.gate, { parent: g, caps: false, cast: false }); for (const x of [x0 + 3.92, x0 + 7.84]) loft([x - 0.16, x + 0.16].map((q) => ({ p: V3(q, 0, 0), u: V3(0, 0, 1), v: V3(0, 1, 0) })), arch(5.02, 6.34), T.steelD, { parent: g, caps: false, cast: false });
      L.box(x1 - x0 - 1, 0.34, 2.3, T.steelD, (x0 + x1) / 2, 6.1, 0, { parent: g, dirt: 0 }); for (const x of [32, 34.4]) { L.cyl(0.8, 0.5, T.whiteD, x, 6.44, 0, { parent: g, seg: 20, dirt: 0 }); L.cyl(0.6, 0.1, T.dark, x, 6.94, 0, { parent: g, seg: 20, ...nc }); } L.box(0.55, 0.4, 0.55, STATE === 'whole' ? E.amber : E.red, 37.0, 6.44, 0, { parent: g, ...nc });
      const s = new THREE.Shape(arch(5.7, 7.0).map((p) => new THREE.Vector2(...p))), h = new THREE.Path(arch(3.7, 5.1, 18, 0.25).map((p) => new THREE.Vector2(...p)).reverse()); s.holes.push(h); const pg = new THREE.ExtrudeGeometry(s, { depth: 0.9, bevelEnabled: true, bevelSize: 0.16, bevelThickness: 0.16, bevelSegments: 2 }); pg.rotateY(PI / 2); { const uv = pg.attributes.uv; for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) / 4, uv.getY(i) / 4); } L.mesh(pg, T.whiteD, x1 - 0.1, 0, 0, { parent: g, dirt: 0.5, dirtH: 2 });
      { const s2 = new THREE.Shape(arch(4.25, 5.65, 18, 0.25).map((p) => new THREE.Vector2(...p))), h2 = new THREE.Path(arch(3.85, 5.25, 18, 0.25).map((p) => new THREE.Vector2(...p)).reverse()); s2.holes.push(h2); const lg = new THREE.ExtrudeGeometry(s2, { depth: 0.12, bevelEnabled: false }); lg.rotateY(PI / 2); L.mesh(lg, E.gate, x1 + 0.98, 0, 0, { parent: g, ...nc }); L.mesh(lg.clone(), E.gate, x0 - 0.42, 0, 0, { parent: g, ...nc }); const s3 = new THREE.Shape(arch(5.0, 6.3).map((p) => new THREE.Vector2(...p))); s3.holes.push(new THREE.Path(arch(3.7, 5.1, 18, 0.25).map((p) => new THREE.Vector2(...p)).reverse())); const eg = new THREE.ExtrudeGeometry(s3, { depth: 0.5, bevelEnabled: false }); eg.rotateY(PI / 2); { const uv = eg.attributes.uv; for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) / 4, uv.getY(i) / 4); } L.mesh(eg, T.white, x0 - 0.3, 0, 0, { parent: g, dirt: 0.3, dirtH: 2 }); }
      L.box(x1 - x0, 0.3, 7.2, T.grate, (x0 + x1) / 2 + 0.4, 0, 0, { parent: g, dirt: 0 }); for (const s of [-1, 1]) { L.box(0.3, 3.6, 2.7, live ? EM('#ffc98a', 0.55) : T.dark, x1 - 6.0, 0.5, s * 1.6, { parent: g, ...nc }); L.box(0.36, 4.2, 0.22, T.steelD, x1 - 5.9, 0.2, s * 0.18, { parent: g, ...nc }); L.box(0.36, 4.2, 0.3, T.steelD, x1 - 5.9, 0.2, s * 3.05, { parent: g, ...nc }); } L.box(0.4, 0.5, 6.4, T.haz, x1 - 5.8, 0.4, 0, { parent: g, ...nc }); L.box(0.4, 0.4, 6.4, T.steelD, x1 - 5.8, 2.2, 0, { parent: g, ...nc }); { for (const x of [x1 - 1.2, x1 - 3.6]) loft([x - 0.1, x + 0.1].map((q) => ({ p: V3(q, 0, 0), u: V3(0, 0, 1), v: V3(0, 1, 0) })), arch(3.7, 5.08, 18, 0.25), EB, { parent: g, caps: false, cast: false }); }
      for (const z of [-4.6, 4.6]) { L.box(0.7, 0.6, 0.9, T.steelD, x1 + 1.1, 5.0, z, { parent: g, dirt: 0 }); L.box(0.12, 0.4, 0.7, E.white, x1 + 1.5, 5.1, z, { parent: g, ...nc }); }
      ramp(g, x1 + 0.9, x1 + 4.6, 7.6, 0.3, T.grate, T.whiteD);
    }
  }

  // ================================================================ build, light, shoot
  if (GAME === 'gate') { for (const o of [...U.children]) U.remove(o); gatesA(); } else await (LOOK === 'a' ? lookA() : LOOK === 'b' ? lookB() : lookC());
  if (!GAME) insides();
  flushBolts();
  jets.forEach(([p, n], i) => { L.mark('crack' + i, p.x, p.y, p.z); L.mark('crackn' + i, p.x + n.x * 6, p.y + n.y * 6, p.z + n.z * 6); L.mark('crackf' + i, p.x * 0.72, 0, p.z * 0.72); });


  // ---- the lights: a cold breath of light from above so shapes read, the warm lamps inside, the gates' own
  const hemi = new THREE.HemisphereLight('#7fadb9', '#1a2a2d', FLOOD ? 0.7 : 0.95); scene.add(hemi);
  const key = new THREE.DirectionalLight('#c3dde3', FLOOD ? 1.35 : 1.9); key.position.set(-60, 95, -30); key.castShadow = true; key.shadow.mapSize.set(4096, 4096); { const c = key.shadow.camera; c.left = c.bottom = -52; c.right = c.top = 52; c.near = 10; c.far = 220; c.updateProjectionMatrix(); } key.shadow.bias = -0.0006; key.shadow.normalBias = 0.06; key.shadow.radius = 4; scene.add(key, key.target);
  const rim = new THREE.DirectionalLight('#4aa0b8', 0.5); rim.position.set(50, 30, 60); scene.add(rim);
  const WK = live ? (CRACK ? 0.62 : 1) : 0;
  const main = new THREE.PointLight('#ffbd78', 1250 * WK, 0, 2); main.position.set(0, 13.5, 1); main.castShadow = true; main.shadow.mapSize.set(2048, 2048); main.shadow.bias = -0.002; main.shadow.normalBias = 0.12; main.shadow.radius = 3; if (WK) scene.add(main);
  if (WK) for (const [x, z] of [[-19, -17], [19, -17], [-19, 17], [19, 17]]) L.pointLight('#ffb468', 150 * WK, x, 6.5, z, 30);
  const TC = FLOOD ? 0.5 : 1; for (const a of GATES) L.pointLight(TEAM, 45 * TC, cos(a) * 43.5, 5, sin(a) * 43.5, 18);
  if (CRACK) for (const a of [0.8, 2.4, 3.9, 5.5]) L.pointLight('#ff8a20', 60, cos(a) * 36.5, 5, sin(a) * 36.5, 18);
  if (FLOOD) { L.pointLight(TEAM, 260, 0, 9, 4, 30); L.pointLight('#ff4a26', 40, 34, 5, 20, 14); }

  // ================================================================ the hero shot: the real buildings in it, on a modelled sea bed
  async function hero() {
    // ---- the Command Base and three kinds of factory, each from its own scene, moved under the dome
    const ACC = L.ACCENT;
    const bring = async (name, x, z, k, acc, ry = 0, pad = true) => {
      const r0 = new Set(root.children), s0 = new Set(scene.children), em = new Map(); root.traverse((o) => { for (const m of [].concat(o.material || [])) if (m.envMapIntensity !== undefined) em.set(m, m.envMapIntensity); }); L.seed(301); if (pad) L.longPad(10, 10);
      (await import('./' + name + '.js')).default(L);
      for (const [m, k2] of em) m.envMapIntensity = k2; // (the robots' kit dims every reflection in the scene)
      for (const o of [...scene.children]) if (!s0.has(o)) scene.remove(o);
      const g = new THREE.Group(); for (const o of [...root.children]) if (!r0.has(o)) g.add(o);
      g.scale.setScalar(k); g.position.set(x, 0.6 * k * (pad ? 1 : 0) + 0.02, z); g.rotation.y = ry; BLD.add(g);
      const map = new Map(); g.traverse((o) => { if (!o.isMesh) return; const f = (m) => { if (m.userData && m.userData.glow === ACC && acc !== ACC) { if (!map.has(m)) { const c = m.clone(); c.color.set(acc); c.emissive.set(acc); c.userData = { glow: acc }; map.set(m, c); } return map.get(m); } return m; }; o.material = Array.isArray(o.material) ? o.material.map(f) : f(o.material); });
      return g;
    };
    await bring('hq', 0, 0, 1.8, TEAM); await bring('smelter', -18.5, -9.5, 1.05, '#ff8a1e'); await bring('fab', 18.5, -9.5, 1.05, '#b4ff3c'); await bring('foundry', -18.5, 9.5, 1.05, '#8fdcff'); await bring('smelter', 18.5, 9.5, 1.05, '#ff8a1e');
    for (const [x, z, a] of (LOOK === 'b' ? [[0.1, 50, 1.57], [10.5, 53.5, 2.3], [20.5, 57, 2.55]] : [[0.2, 53.5, 1.57], [-0.6, 63.5, 1.5], [12.5, 55.5, 2.5]])) { const g = await bring('rob_warbot', x, z, 0.62, TEAM, a, false); g.position.y = 0.05; }
    L.useCamera(cam);
    // ---- the sea bed: rippled silt, heaped against the ring, falling away into the dark; stones, cables, marker posts
    L.seed(4242);
    const nz = (x, z) => { const i = Math.floor(x), j = Math.floor(z), f = x - i, g = z - j, u = f * f * (3 - 2 * f), v = g * g * (3 - 2 * g); return mix(mix(hash(i, j, 9), hash(i + 1, j, 9), u), mix(hash(i, j + 1, 9), hash(i + 1, j + 1, 9), u), v); };
    const fb2 = (x, z) => nz(x, z) * 0.55 + nz(x * 2.1 + 7, z * 2.1) * 0.3 + nz(x * 4.3, z * 4.3 + 3) * 0.15;
    const hgt = (x, z) => { const r = Math.hypot(x, z), far = clamp((r - 46) / 70, 0, 1), lane = GATES.some((a) => { const u = x * cos(a) + z * sin(a), w = -x * sin(a) + z * cos(a); return u > 0 && Math.abs(w) < 7; }) ? 0.25 : 1; return -0.12 + (fb2(x * 0.045, z * 0.045) - 0.42) * (1.2 + 13 * far * far) * clamp((r - 36) / 14, 0, 1) * mix(lane, 1, far) + 0.55 * lane * Math.exp(-(((r - 38.5) / 2.2) ** 2)) * fb2(x * 0.2, z * 0.2) * 1.6; };
    { const pg = new THREE.PlaneGeometry(620, 620, 420, 420); pg.rotateX(-PI / 2); pg.translate(20, 0, -90); const p = pg.attributes.position; for (let i = 0; i < p.count; i++) p.setY(i, hgt(p.getX(i), p.getZ(i))); pg.computeVertexNormals();
      const img = await new THREE.TextureLoader().loadAsync('/art/tiles/ground.webp'), c = L.canvasTex(1024, (g, n) => { g.filter = 'saturate(0.35) brightness(1.02)'; g.drawImage(img.image, 0, 0, n, n); g.filter = 'none'; }); c.repeat.set(620 / 40, 620 / 40); c.anisotropy = 16;
      const bump = L.canvasTex(1024, (g, n) => { const d = g.createImageData(n, n); const per = (v) => ((v % n) + n) % n; const W = (x, y, k, s) => sin((x * k + s) / n * 2 * PI) + sin((y * k + s * 2) / n * 2 * PI); for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) { const w = 1.6 * W(x, y, 2, 40) + 0.9 * W(y, x, 5, 300) + 0.4 * W(x, y, 9, 90), r = sin((y * 26 + x * 6) / n * 2 * PI + w * 1.5), amp = 0.5 + 0.25 * W(x, y, 3, 500) * 0.5, v = 128 + 70 * Math.sign(r) * Math.pow(Math.abs(r), 0.8) * clamp(amp, 0.1, 1) + (hash(x, y) - 0.5) * 30, i = (y * n + x) * 4; d.data[i] = d.data[i + 1] = d.data[i + 2] = v; d.data[i + 3] = 255; } g.putImageData(d, 0, 0); }, false); bump.repeat.set(620 / 62, 620 / 62);
      const m = new THREE.Mesh(pg, new THREE.MeshStandardMaterial({ map: c, bumpMap: bump, bumpScale: 5, roughness: 0.96, metalness: 0, color: '#c9c3b6' })); m.receiveShadow = true; m.material.envMapIntensity = 0.3; SEA.add(m); }
    const rockM = M.rough('#6d6a60'), rock = (x, z, s, k) => { const g = new THREE.SphereGeometry(1, 40, 24), p = g.attributes.position; for (let i = 0; i < p.count; i++) { const v = V3().fromBufferAttribute(p, i), d = 0.72 + 0.5 * nz(v.x * 1.6 + k * 9, v.z * 1.6 + v.y * 1.3) + 0.24 * nz(v.x * 4 + k, v.z * 4 + v.y * 3.1) + 0.1 * nz(v.x * 9 + k, v.z * 9 + v.y * 7); p.setXYZ(i, v.x * d, v.y * d * 0.62, v.z * d); } g.computeVertexNormals(); const uv = g.attributes.uv; for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * 2, uv.getY(i) * 2); const m = L.mesh(g, rockM, x, hgt(x, z) - s * 0.12, z, { parent: SEA, dirtH: 0.6 }); m.scale.set(s, s * RR(0.7, 1.2), s * RR(0.7, 1.1)); m.rotation.y = rnd() * 6; };
    for (let i = 0; i < 90; i++) { const a = rnd() * 2 * PI, r = 46 + 90 * Math.pow(rnd(), 1.3); if (nearGate(a, 0.17)) continue; rock(cos(a) * r, sin(a) * r, 0.5 + 2.0 * Math.pow(rnd(), 3), i); }
    for (const [x, z, s] of [[-58, 52, 5.2], [-64, 45, 3.4], [66, 38, 4.6], [72, 30, 3], [52, 62, 3.8], [-70, -40, 9], [-82, -30, 6], [60, -70, 11], [76, -62, 8], [-30, -92, 12], [-48, -100, 9], [12, -120, 14], [100, -20, 7]]) { rock(x, z, s, x); rock(x + s * 0.9, z + s * 0.7, s * 0.45, z); rock(x - s * 0.8, z + s * 0.5, s * 0.3, z + 5); }
    // a power line over the bed to somewhere off in the dark, and the lit posts along the road to the south gate
    for (const P of [[[29, 22], [38, 29], [50, 36], [64, 33], [84, 44], [120, 52]], [[-29, 22], [-38, 28], [-50, 30], [-64, 22], [-90, 30], [-130, 20]]]) for (const o of [0, 1.1]) tube(P.map(([x, z], i) => V3(x + (i ? o : 0), (i ? hgt(x, z) : 0.8) + 0.25, z + o)), 0.36, o ? T.rubber : T.steelD, { parent: SEA, n: 60 });
    for (let k = 0; k < 4; k++) for (const s of [-1, 1]) { const x = s * 7.2, z = 48 + k * 9.5, y = hgt(x, z); L.cyl(0.55, 0.5, T.concD, x, y - 0.1, z, { parent: SEA, seg: 10 }); L.cyl(0.16, 2.6, T.steelD, x, y, z, { parent: SEA, seg: 8 }); L.sphere(0.36, E.gate, x, y + 2.8, z, { parent: SEA, cast: false }); }
    // ---- light for this shot: less of the cold wash, more from the lamps
    hemi.intensity = 0.5; key.intensity = 1.35; key.position.set(-70, 95, -10); rim.intensity = 0.3; main.intensity = 2300 * WK; main.position.set(0, 15, 6);
    for (const a of [PI / 2, 0]) L.pointLight('#cfefff', 190, cos(a) * 48, 8, sin(a) * 48, 40);
    L.pointLight('#ffb468', 420, 3, 9, 23, 32); L.pointLight('#ffb468', 300, 24, 9, 0, 28); L.pointLight('#ffb468', 260, -24, 9, 2, 28);
    vis([U, UG, O, OG, SEA, BLD]); clr(0x000000); snap('hero');
    swap([U, UG, O, OG, SEA, BLD], glowOf); R3.toneMapping = THREE.NoToneMapping; snap('hglow'); unswap(); R3.toneMapping = THREE.ACESFilmicToneMapping;
    const dm = new THREE.ShaderMaterial({ side: THREE.DoubleSide, vertexShader: 'varying vec3 v; void main(){ vec4 p=modelViewMatrix*vec4(position,1.);\n#ifdef USE_INSTANCING\n p=modelViewMatrix*instanceMatrix*vec4(position,1.);\n#endif\n v=p.xyz; gl_Position=projectionMatrix*p; }', fragmentShader: 'varying vec3 v; void main(){ float d=clamp(length(v)/900.,0.,.99999); vec3 e=fract(d*vec3(1.,255.,65025.)); e-=e.yzz*vec3(1./255.,1./255.,0.); gl_FragColor=vec4(e,1.); }' }); dm.toneMapped = false;
    swap([U, UG, O, OG, SEA, BLD], (o) => (isT(o) ? null : dm)); clr(0xffffff); snap('hdepth'); unswap(); clr(0x000000);
    // the glass alone on black: where the shell is, so the water between us and it can be laid on it too
    swap([U, O, SEA, BLD], (o) => (isT(o) ? null : hold)); vis([U, UG, O, OG, SEA, BLD]); snap('hglass'); unswap();
    // the light through the lattice on the bed, with its shadows
    hemi.visible = key.visible = rim.visible = false; for (const o of scene.children) if (o.isPointLight && o !== main) o.visible = false; main.intensity = 9000; main.position.set(0, 25, 1); scene.environment = null;
    vis([U, O, SEA]); swap([U, O], (o) => (isT(o) ? null : hold)); snap('hspill'); unswap();
  }

  // ---- the passes
  const snap = (name) => { R3.render(scene, cam); L.extra[name] = R3.domElement.toDataURL('image/png'); };
  const vis = (on) => { for (const g of [U, UG, O, OG, SEA, BLD]) g.visible = on.includes(g); };
  const swapped = []; const hold = new THREE.MeshBasicMaterial({ colorWrite: false, side: THREE.DoubleSide });
  const swap = (grps, fn) => { for (const g of grps) g.traverse((o) => { if (!o.isMesh) return; swapped.push([o, o.material, o.visible]); const m = fn(o); if (m) o.material = m; else o.visible = false; }); };
  const unswap = () => { for (const [o, m, v] of swapped) { o.material = m; o.visible = v; } swapped.length = 0; };
  const clr = (hex, a = 1) => R3.setClearColor(hex, a);
  const black = new THREE.MeshBasicMaterial({ color: 0, side: THREE.DoubleSide }), glowM = new Map();
  const glowOf = (o) => { const ms = [].concat(o.material); if (o.userData.decal || ms.some((m) => m.transparent)) return null; const gm = ms.find((m) => m.userData && m.userData.glow); if (!gm) return black; if (!glowM.has(gm)) glowM.set(gm, new THREE.MeshBasicMaterial({ color: new THREE.Color(gm.userData.glow).multiplyScalar(Math.min(1, 0.45 + gm.emissiveIntensity * 0.25)), toneMapped: false })); return glowM.get(gm); };
  const isT = (o) => o.userData.decal || [].concat(o.material).some((m) => m.transparent);

  if (HERO) await hero(); else {
    // everything casts shadows in the first pass, so the maps are made with the whole dome standing
    if (PART !== 'over') { vis([U, UG]); clr(0x000000); snap('uk'); clr(0xffffff); snap('uw'); }
    if (PART !== 'under') { vis([U, O, OG]); swap([U], (o) => (isT(o) ? null : hold)); clr(0x000000); snap('ok'); clr(0xffffff); snap('ow'); unswap(); }
    if (PART !== 'over') { vis([U]); swap([U], glowOf); clr(0x000000); snap('ug'); unswap(); }
    if (PART !== 'under') { clr(0x000000); vis([U, O]); swap([O], glowOf); swap([U], (o) => (isT(o) ? null : hold)); snap('og'); unswap(); }
    if (WK) { // the light it throws on the sea bed, the lattice's shadows in it
      const pg = new THREE.PlaneGeometry(240, 240); pg.rotateX(-PI / 2); const pl = new THREE.Mesh(pg, new THREE.MeshLambertMaterial({ color: '#ffffff' })); pl.position.y = -0.05; pl.receiveShadow = true; SEA.add(pl);
      hemi.visible = key.visible = rim.visible = false; for (const o of scene.children) if (o.isPointLight && o !== main) o.visible = false; main.intensity = 11000; main.position.set(0, 27, 1);
      vis([U, O, SEA]); swap([U, O], (o) => (isT(o) ? null : hold)); snap('spill'); unswap();
    }
  }
  R3.shadowMap.enabled = false; clr(0, 0);
  for (const g of [U, UG, O, OG, SEA, BLD]) root.remove(g);
}
