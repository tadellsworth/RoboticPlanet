// Skinned mesh + hair strands -> RGBA (see engine.h)
#pragma once
#include "engine.h"
struct Cam { V3 R, U, F; float cx, cy, s; int W, H; // orthographic: s px a unit, (cx, cy) the view-plane point at the centre
  V3 proj(V3 p) const { return {(dot(p, R) - cx) * s + W * .5f, H * .5f - (dot(p, U) - cy) * s, dot(p, F)}; } };
static Cam lookCam(V3 fwd, V3 up, float cx, float cy, float s, int W, int H) { Cam c; c.F = norm(fwd); c.R = norm(cross(c.F, up)); c.U = cross(c.R, c.F); c.cx = cx; c.cy = cy; c.s = s; c.W = W; c.H = H; return c; }
struct Look { V3 sun{1.08f, 1.0f, .89f}, sky{.80f, .90f, 1.05f}, bounce{.62f, .50f, .36f}; float sunK = 3.0f, ambK = .62f, contrast = 1.12f, sat = .92f, rootDark = .38f, rim = .12f; V3 sunDir{-7, 15, 6}; };
struct Surf { V3 col; float spec = .04f, gloss = 12, wrap = .12f; };
struct Fur { float dens = 1, len = .015f, lift = .28f, droop = 0, curl = .2f, width = 1, clump = .25f; V3 dir; float dirK = 0; };
struct Species {
  Mesh m; int nb = 0; // bones
  std::function<Surf(int mat, V3 p, V3 n, int prim, float t)> surf;
  std::function<Fur(V3 p, V3 n, int prim, float t)> fur;
  std::function<V3(V3 p, V3 n, int prim, float t, float r1, float r2)> furCol; // root colour, r1 r2 the strand's own chance
  std::function<float(V3 p)> bump; // fine relief of bare skin (height), or empty
  std::function<float(V3 p, float)> tipK; // tip brightness against the middle
  std::function<float(V3 p)> level; // swimming: the water's height over that spot of the body (bind pose); under it the picture goes dark and thin
  Look look; int strands = 90000;
  struct Root { int f; float a, b; Fur F; V3 col; float r1, r2; float tip; }; vector<Root> roots;
};
struct Pose { vector<M34> M; };
struct Img { int W, H; vector<V3> c; vector<float> a, d; }; // d: how deep under water (level only)

template <class Fn> static void rasterTri(const V3& a, const V3& b, const V3& c, int W, int H, Fn fn) {
  float ar = (b.x - a.x) * (c.y - a.y) - (b.y - a.y) * (c.x - a.x); if (std::fabs(ar) < 1e-9f) return; float inv = 1 / ar;
  int x0 = max(0, (int)std::ceil(min(a.x, min(b.x, c.x)) - .5f)), x1 = min(W - 1, (int)std::floor(max(a.x, max(b.x, c.x)) - .5f)), y0 = max(0, (int)std::ceil(min(a.y, min(b.y, c.y)) - .5f)), y1 = min(H - 1, (int)std::floor(max(a.y, max(b.y, c.y)) - .5f));
  for (int y = y0; y <= y1; y++) for (int x = x0; x <= x1; x++) { float px = x + .5f, py = y + .5f; float w1 = ((px - a.x) * (c.y - a.y) - (py - a.y) * (c.x - a.x)) * inv, w2 = ((b.x - a.x) * (py - a.y) - (b.y - a.y) * (px - a.x)) * inv, w0 = 1 - w1 - w2; if (w0 < 0 || w1 < 0 || w2 < 0) continue; fn(x, y, w0, w1, w2); }
}
static void plant(Species& S) { // the hair roots, fixed on the bind pose so the coat keeps still from frame to frame
  Mesh& m = S.m; Rng r(7); int nt = (int)m.f.size() / 3; vector<float> cum(nt); float A = 0; S.roots.clear();
  for (int i = 0; i < nt; i++) { int a = m.f[i * 3]; float ar = 0; if (m.mat[a] == 0) { ar = .5f * len(cross(m.v[m.f[i * 3 + 1]] - m.v[a], m.v[m.f[i * 3 + 2]] - m.v[a])); Fur F = S.fur(m.v[a], m.n[a], m.prim[a], m.tpar[a]); ar *= F.dens; } A += ar; cum[i] = A; }
  for (int k = 0; k < S.strands; k++) { float u = (k + r.u()) / S.strands * A; int i = (int)(std::lower_bound(cum.begin(), cum.end(), u) - cum.begin()); if (i >= nt) continue; float a = r.u(), b = r.u(); if (a + b > 1) { a = 1 - a; b = 1 - b; }
    int q0 = m.f[i * 3], q1 = m.f[i * 3 + 1], q2 = m.f[i * 3 + 2]; V3 p = m.v[q0] * (1 - a - b) + m.v[q1] * a + m.v[q2] * b, n = norm(m.n[q0] * (1 - a - b) + m.n[q1] * a + m.n[q2] * b);
    Species::Root R; R.f = i; R.a = a; R.b = b; R.r1 = r.u(); R.r2 = r.u(); R.F = S.fur(p, n, m.prim[q0], m.tpar[q0]); if (R.F.len <= 0) continue; R.col = S.furCol(p, n, m.prim[q0], m.tpar[q0], R.r1, R.r2); R.tip = S.tipK ? S.tipK(p, R.r1) : 1.15f; S.roots.push_back(R); }
  // near to far doesn't matter (z-buffer), shuffled by construction
}
struct Strand { V3 p[7]; int n; };
static Img render(const Species& S, const Pose& P, Cam cam, float furW, bool strands = true) {
  const Mesh& m = S.m; size_t N = m.v.size(); vector<V3> v(N), nr; vector<M34> K(N);
  for (size_t i = 0; i < N; i++) { M34 k; for (float& x : k.r) x = 0; for (int j = 0; j < 4; j++) if (m.w[i][j] > 0) { const M34& B = P.M[m.b[i][j]]; for (int q = 0; q < 9; q++) k.r[q] += B.r[q] * m.w[i][j]; k.t += B.t * m.w[i][j]; } K[i] = k; v[i] = apply(k, m.v[i]); }
  normals(v, m.f, nr); const Look& Lk = S.look; V3 sd = norm(Lk.sunDir);
  // --- ambient: how much of the sky and the ground each vertex sees, from 72 depth maps
  vector<V3> amb(N); vector<float> occ(N, 0.f); { const int ND = 72, R = 240; V3 c{0, .55f, 0}; float s = R / 3.4f; float norml = 0;
    for (int d = 0; d < ND; d++) { float y = 1 - 2 * (d + .5f) / ND, ph = d * 2.39996f, rr = std::sqrt(max(0.f, 1 - y * y)); V3 w{rr * std::cos(ph), y, rr * std::sin(ph)}; Cam q = lookCam(w * -1, std::fabs(y) > .95f ? V3{1, 0, 0} : V3{0, 1, 0}, 0, 0, s, R, R); q.cx = dot(c, q.R); q.cy = dot(c, q.U);
      vector<float> z(R * R, 1e9f); vector<V3> pv(N); for (size_t i = 0; i < N; i++) pv[i] = q.proj(v[i]);
      for (size_t i = 0; i < m.f.size(); i += 3) rasterTri(pv[m.f[i]], pv[m.f[i + 1]], pv[m.f[i + 2]], R, R, [&](int x, int yy, float a, float b, float c2) { float zz = pv[m.f[i]].z * a + pv[m.f[i + 1]].z * b + pv[m.f[i + 2]].z * c2; float& o = z[yy * R + x]; if (zz < o) o = zz; });
      V3 rad = y > 0 ? Lk.sky * (.55f + .75f * y) : Lk.bounce * (.75f * (1 + .6f * y)); norml += max(0.f, w.y);
      for (size_t i = 0; i < N; i++) { float c0 = dot(nr[i], w); if (c0 <= 0) continue; int x = (int)pv[i].x, yy = (int)pv[i].y; float vis = 1; if (x >= 0 && yy >= 0 && x < R && yy < R) { float dz = pv[i].z - z[yy * R + x] - .02f / max(.25f, c0); vis = dz <= 0 ? 1 : std::exp(-dz * 40); } if (y < 0 && v[i].y < .15f) vis *= .4f + 4 * v[i].y; amb[i] += rad * (c0 * vis); occ[i] += c0 * vis; } }
    for (size_t i = 0; i < N; i++) { amb[i] = amb[i] * (1 / norml); occ[i] /= norml; } }
  // --- the strands in this pose
  vector<Strand> st; if (strands) { st.resize(S.roots.size()); auto build = [&](size_t a, size_t b) { for (size_t i = a; i < b; i++) { const auto& R = S.roots[i]; int q0 = m.f[R.f * 3], q1 = m.f[R.f * 3 + 1], q2 = m.f[R.f * 3 + 2]; float w0 = 1 - R.a - R.b; V3 p = v[q0] * w0 + v[q1] * R.a + v[q2] * R.b, n = norm(nr[q0] * w0 + nr[q1] * R.a + nr[q2] * R.b), bp = m.v[q0] * w0 + m.v[q1] * R.a + m.v[q2] * R.b;
      V3 cb = m.comb[q0]; if (R.F.dirK > 0) cb = norm(lerp(cb, norm(R.F.dir), R.F.dirK)); V3 d = rot(K[q0], cb); { float dn = dot(d, n); if (dn < 0) d = d - n * dn; d = norm(d); } V3 side = norm(cross(std::fabs(dot(n, d)) > .9f ? V3{0, 0, 1} : n, d));
      float cl1 = vnoise(bp * 38), cl2 = vnoise(bp * 38 + V3{31, 7, 3}), cl3 = vnoise(bp * 15 + V3{9, 1, 4}); float ang = R.F.curl * ((R.r1 - .5f) * 1.2f + cl1 * R.F.clump * 3 + cl3 * R.F.clump * 2), lf = R.F.lift * (.6f + .8f * R.r2 + cl2 * R.F.clump);
      d = norm(d * std::cos(ang) + side * std::sin(ang)); V3 dir = norm(d + n * lf); float L = R.F.len * (.65f + .6f * R.r2) * (1 + cl3 * R.F.clump * .8f); int ns = R.F.len > .05f ? 6 : 3; Strand s; s.n = ns + 1; V3 q = p - n * .002f; s.p[0] = q; for (int k = 1; k <= ns; k++) { q += dir * (L / ns); if (q.y < .004f) q.y = .004f; s.p[k] = q; dir = norm(dir + V3{0, -1, 0} * (R.F.droop / ns) + (side * std::sin(k * 1.7f + R.r1 * 6) + n * std::cos(k * 1.3f + R.r2 * 6)) * (R.F.curl * .35f)); if (R.F.len <= .05f) dir = norm(dir - n * (lf * .5f / ns)); } st[i] = s; } };
    build(0, st.size()); }
  // --- sun depth
  const int SR = 1500; Cam sc = lookCam(sd * -1, {0, 1, 0}, 0, 0, SR / 3.0f, SR, SR); { V3 c{0, .6f, 0}; sc.cx = dot(c, sc.R); sc.cy = dot(c, sc.U); }
  vector<float> sz(SR * SR, 1e9f); { vector<V3> pv(N); for (size_t i = 0; i < N; i++) pv[i] = sc.proj(v[i]); for (size_t i = 0; i < m.f.size(); i += 3) rasterTri(pv[m.f[i]], pv[m.f[i + 1]], pv[m.f[i + 2]], SR, SR, [&](int x, int y, float a, float b, float c) { float zz = pv[m.f[i]].z * a + pv[m.f[i + 1]].z * b + pv[m.f[i + 2]].z * c; float& o = sz[y * SR + x]; if (zz < o) o = zz; }); }
  vector<float> szSkin = sz;
  for (auto& s : st) for (int k = 0; k + 1 < s.n; k++) { V3 a = sc.proj(s.p[k]), b = sc.proj(s.p[k + 1]); int n = 1 + (int)max(std::fabs(a.x - b.x), std::fabs(a.y - b.y)); for (int j = 0; j < n; j++) { V3 q = lerp(a, b, (j + .5f) / n); int x = (int)q.x, y = (int)q.y; if (x < 0 || y < 0 || x >= SR || y >= SR) continue; float& o = sz[y * SR + x]; if (q.z < o) o = q.z; } }
  auto shadow = [&](V3 p, float bias, float soft) { V3 q = sc.proj(p); float s = 0; static const float O[5][2] = {{0, 0}, {1.6f, .7f}, {-1.4f, 1.1f}, {.6f, -1.7f}, {-1, -1}}; for (auto& o : O) { int x = (int)(q.x + o[0]), y = (int)(q.y + o[1]); if (x < 0 || y < 0 || x >= SR || y >= SR) { s++; continue; } float d = q.z - sz[y * SR + x] - bias; s += d <= 0 ? 1 : std::exp(-d / soft); } return s / 5; };
  // --- camera pass
  int W = cam.W, H = cam.H; vector<float> z(W * H, 1e9f); Img I; I.W = W; I.H = H; I.c.assign(W * H, {}); if (S.level) I.d.assign(W * H, 0); I.a.assign(W * H, 0); vector<int> tri(W * H, -1); vector<V3> ba(W * H); vector<V3> pv(N); for (size_t i = 0; i < N; i++) pv[i] = cam.proj(v[i]);
  for (size_t i = 0; i < m.f.size(); i += 3) rasterTri(pv[m.f[i]], pv[m.f[i + 1]], pv[m.f[i + 2]], W, H, [&](int x, int y, float a, float b, float c) { float zz = pv[m.f[i]].z * a + pv[m.f[i + 1]].z * b + pv[m.f[i + 2]].z * c; int o = y * W + x; if (zz < z[o]) { z[o] = zz; tri[o] = (int)i; ba[o] = {a, b, c}; } });
  V3 view = cam.F * -1; V3 hv = norm(sd + view);
  for (int o = 0; o < W * H; o++) if (tri[o] >= 0) { int i = tri[o], a = m.f[i], b = m.f[i + 1], c = m.f[i + 2]; V3 w = ba[o]; auto mixv = [&](const vector<V3>& q) { return q[a] * w.x + q[b] * w.y + q[c] * w.z; }; V3 p = mixv(v), n = norm(mixv(nr)), bp = mixv(m.v), bn = norm(mixv(m.n)), am = mixv(amb); int mt = m.mat[a]; float oc = occ[a] * w.x + occ[b] * w.y + occ[c] * w.z;
    Surf sf = S.surf(mt, bp, bn, m.prim[a], m.tpar[a] * w.x + m.tpar[b] * w.y + m.tpar[c] * w.z);
    if (S.bump && mt == 0) { float e = .0025f, h0 = S.bump(bp); V3 g{S.bump(bp + V3{e, 0, 0}) - h0, S.bump(bp + V3{0, e, 0}) - h0, S.bump(bp + V3{0, 0, e}) - h0}; g = rot(K[a], g * (1 / e)); g = g - n * dot(g, n); n = norm(n - g); }
    float nl = dot(n, sd), sh = nl > -.3f ? shadow(p + n * .006f, .008f, .012f) : 0, df = clampf((nl + sf.wrap) / (1 + sf.wrap), 0, 1); V3 li = Lk.sun * (Lk.sunK * df * sh * .5f) + am * Lk.ambK; float nh = max(0.f, dot(n, hv)); float fr = std::pow(1 - max(0.f, dot(n, view)), 4.f);
    I.c[o] = sf.col * li + Lk.sun * (sf.spec * std::pow(nh, sf.gloss) * sh * Lk.sunK * (nl > 0 ? 1 : 0)) + am * (min(sf.spec, .05f) * (.25f + 1.6f * fr)); I.a[o] = 1; (void)oc; if (S.level) I.d[o] = S.level(bp) - p.y; }
  // strands over it
  for (size_t i = 0; i < st.size(); i++) { const Strand& s = st[i]; const auto& R = S.roots[i]; int q0 = m.f[R.f * 3], q1 = m.f[R.f * 3 + 1], q2 = m.f[R.f * 3 + 2]; float w0 = 1 - R.a - R.b; V3 n = norm(nr[q0] * w0 + nr[q1] * R.a + nr[q2] * R.b), am = amb[q0] * w0 + amb[q1] * R.a + amb[q2] * R.b;
    if (dot(n, view) < -.55f && R.F.len < .03f) continue; float lng = clampf(R.F.len / .12f, 0, 1);
    V3 pr = cam.proj(s.p[0]); for (int k = 0; k + 1 < s.n; k++) { V3 b = cam.proj(s.p[k + 1]); V3 T = norm(s.p[k + 1] - s.p[k]); float t = (k + .5f) / (s.n - 1); V3 nn = norm(n + (T - n * dot(T, n)) * (.15f) + V3{0, .0f, 0});
      // round hanging locks: the normal leans to the light's own plane as the hair gets longer
      float nl = dot(nn, sd), tl = dot(T, sd), kaj = std::sqrt(max(0.f, 1 - tl * tl)); float df = lerp(clampf((nl + .18f) / 1.18f, 0, 1), kaj * clampf(nl * .6f + .5f, 0, 1), .25f + .35f * lng);
      V3 mid = lerp(s.p[k], s.p[k + 1], .5f); float sh = shadow(mid, .006f, .016f + .03f * lng); float root = lerp(Lk.rootDark, 1.f, sst(0, .75f, t)); V3 li = Lk.sun * (Lk.sunK * .5f * df * sh * lerp(root, 1, .35f)) + am * (Lk.ambK * root);
      float th = dot(T, hv), sp = std::pow(max(0.f, 1 - th * th), 24.f) * .030f; float fr = std::pow(1 - std::fabs(dot(n, view)), 3.f) * Lk.rim * max(0.f, n.y + .3f); V3 col = R.col * lerp(1.f, R.tip, t) * li + Lk.sun * (sp * sh * max(0.f, nl) * Lk.sunK) + Lk.sky * (fr * .25f) * (R.col + V3{.05f, .05f, .05f});
      float dx = b.x - pr.x, dy = b.y - pr.y; int ns = 1 + min(400, (int)max(std::fabs(dx), std::fabs(dy))); float wd = furW * R.F.width * (t > .6f && s.n > 5 ? .8f : 1); int hw = max(1, (int)std::lround(wd + (R.r1 - .5f) * .8f)); bool vert = std::fabs(dy) > std::fabs(dx);
      for (int j = 0; j < ns; j++) { V3 q = lerp(pr, b, (j + .5f) / ns); for (int e = 0; e < hw; e++) { int x = (int)(q.x + (vert ? e - hw * .5f + .5f : 0)), y = (int)(q.y + (vert ? 0 : e - hw * .5f + .5f)); if (x < 0 || y < 0 || x >= W || y >= H) continue; int o = y * W + x; float zz = q.z - .004f; if (zz < z[o]) { z[o] = zz; I.c[o] = col; I.a[o] = 1; } } }
      pr = b; } }
  return I;
}
// tone and shrink: averaged in display space so thin legs keep their weight
static void writeRGBA(const Img& I, int ss, const Look& L, const string& path) {
  // under water: the water's own dark green takes over with depth, and the body thins out until the deepest parts are a hint; a pale line where the skin breaks the surface
  auto wet = [&](V3& d, float dp) { if (dp <= 0) { float e = gauss(dp + .004f, .0045f) * .10f; d = d * .86f + V3{e, e * 1.05f, e}; return 1.f; } float k = 1 - std::exp(-dp / .045f); d = lerp(d * V3{.58f, .70f, .58f}, V3{.055f, .095f, .075f}, k); return .38f + .56f * std::exp(-dp / .050f); };
  int w = I.W / ss, h = I.H / ss; vector<unsigned char> o(w * h * 4); for (int y = 0; y < h; y++) for (int x = 0; x < w; x++) { V3 c; float a = 0; for (int j = 0; j < ss; j++) for (int i = 0; i < ss; i++) { int q = (y * ss + j) * I.W + x * ss + i; if (I.a[q] <= 0) continue; V3 k = I.c[q]; auto T = [&](float v) { v = max(0.f, v); v = v * (1 + v * .12f) / (1 + v * .32f); return l2s(clampf(v, 0, 1)); }; V3 d{T(k.x), T(k.y), T(k.z)}; float al = I.d.empty() ? 1.f : wet(d, I.d[q]); c += d * al; a += al; }
      unsigned char* q = &o[(y * w + x) * 4]; if (a > 0) { c = c * (1 / a); float l = .3f * c.x + .59f * c.y + .11f * c.z; auto F = [&](float v) { v = l + (v - l) * L.sat; v = (v - .42f) * L.contrast + .42f; return (unsigned char)std::lround(clampf(v, 0, 1) * 255); }; q[0] = F(c.x); q[1] = F(c.y); q[2] = F(c.z); q[3] = (unsigned char)std::lround(255 * a / (ss * ss)); } }
  FILE* f = fopen(path.c_str(), "wb"); int hd[2] = {w, h}; fwrite(hd, 4, 2, f); fwrite(o.data(), 1, o.size(), f); fclose(f);
}
