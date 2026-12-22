// Animal sprite engine: sculpts one continuous skin from smooth-blended lofts (cross-section pairs drawn on the side
// profile), skins it to a skeleton, grows a combed coat of hair strands on it and renders it orthographically with a sun
// (shadow map, soft through hair) and a sky/ground ambient (occlusion from many depth maps). No dependencies.
#pragma once
#include <cmath>
#include <cstdio>
#include <cstdlib>
#include <cstring>
#include <vector>
#include <string>
#include <algorithm>
#include <functional>
#include <thread>
#include <atomic>
#include <map>
using std::vector; using std::min; using std::max; using std::string;
struct V3 { float x = 0, y = 0, z = 0; };
static inline V3 operator+(V3 a, V3 b) { return {a.x + b.x, a.y + b.y, a.z + b.z}; }
static inline V3 operator-(V3 a, V3 b) { return {a.x - b.x, a.y - b.y, a.z - b.z}; }
static inline V3 operator*(V3 a, float s) { return {a.x * s, a.y * s, a.z * s}; }
static inline V3 operator*(V3 a, V3 b) { return {a.x * b.x, a.y * b.y, a.z * b.z}; }
static inline V3& operator+=(V3& a, V3 b) { a = a + b; return a; }
static inline float dot(V3 a, V3 b) { return a.x * b.x + a.y * b.y + a.z * b.z; }
static inline V3 cross(V3 a, V3 b) { return {a.y * b.z - a.z * b.y, a.z * b.x - a.x * b.z, a.x * b.y - a.y * b.x}; }
static inline float len(V3 a) { return std::sqrt(dot(a, a)); }
static inline V3 norm(V3 a) { float l = len(a); return l > 1e-12f ? a * (1 / l) : V3{0, 1, 0}; }
static inline float lerp(float a, float b, float t) { return a + (b - a) * t; }
static inline V3 lerp(V3 a, V3 b, float t) { return a + (b - a) * t; }
static inline float clampf(float v, float a, float b) { return v < a ? a : v > b ? b : v; }
static inline float sst(float a, float b, float x) { float t = clampf((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); }
static inline float gauss(float d, float r) { return std::exp(-(d * d) / (r * r)); }
const float PI = 3.14159265f, TAU = 6.2831853f;

// ---------- noise ----------
static inline uint32_t h32(uint32_t x) { x ^= x >> 16; x *= 0x7feb352d; x ^= x >> 15; x *= 0x846ca68b; x ^= x >> 16; return x; }
static inline float hash3(int x, int y, int z) { return (h32((uint32_t)x * 73856093u ^ (uint32_t)y * 19349663u ^ (uint32_t)z * 83492791u) & 0xffffff) / 16777216.f; }
static inline float vnoise(V3 p) { // -1..1
  int xi = (int)std::floor(p.x), yi = (int)std::floor(p.y), zi = (int)std::floor(p.z); float fx = p.x - xi, fy = p.y - yi, fz = p.z - zi;
  fx = fx * fx * (3 - 2 * fx); fy = fy * fy * (3 - 2 * fy); fz = fz * fz * (3 - 2 * fz); float r[2][2];
  for (int j = 0; j < 2; j++) for (int k = 0; k < 2; k++) r[j][k] = lerp(hash3(xi, yi + j, zi + k), hash3(xi + 1, yi + j, zi + k), fx);
  return 2 * lerp(lerp(r[0][0], r[1][0], fy), lerp(r[0][1], r[1][1], fy), fz) - 1;
}
static inline float fbm(V3 p, int o = 4) { float a = .5f, s = 0; for (int i = 0; i < o; i++) { s += a * vnoise(p); p = p * 2.03f + V3{7.1f, 3.3f, 5.7f}; a *= .5f; } return s; }
struct Rng { uint32_t s; Rng(uint32_t k) : s(k * 2654435761u + 1) {} float u() { s ^= s << 13; s ^= s >> 17; s ^= s << 5; return (s & 0xffffff) / 16777216.f; } float n() { return (u() + u() + u() + u() - 2) * 1.0f; } };

// ---------- colour ----------
static inline float s2l(float c) { return c <= .04045f ? c / 12.92f : std::pow((c + .055f) / 1.055f, 2.4f); }
static inline float l2s(float c) { return c <= .0031308f ? c * 12.92f : 1.055f * std::pow(c, 1 / 2.4f) - .055f; }
static inline V3 hex(unsigned h) { return {s2l(((h >> 16) & 255) / 255.f), s2l(((h >> 8) & 255) / 255.f), s2l((h & 255) / 255.f)}; }

// ---------- transforms ----------
struct M34 { float r[9] = {1, 0, 0, 0, 1, 0, 0, 0, 1}; V3 t; };
static inline V3 rot(const M34& m, V3 p) { return {m.r[0] * p.x + m.r[1] * p.y + m.r[2] * p.z, m.r[3] * p.x + m.r[4] * p.y + m.r[5] * p.z, m.r[6] * p.x + m.r[7] * p.y + m.r[8] * p.z}; }
static inline V3 apply(const M34& m, V3 p) { return rot(m, p) + m.t; }
static inline M34 mul(const M34& a, const M34& b) { M34 o; for (int i = 0; i < 3; i++) for (int j = 0; j < 3; j++) o.r[i * 3 + j] = a.r[i * 3] * b.r[j] + a.r[i * 3 + 1] * b.r[3 + j] + a.r[i * 3 + 2] * b.r[6 + j]; o.t = apply(a, b.t); return o; }
static inline M34 rotZ(float a) { M34 m; float c = std::cos(a), s = std::sin(a); m.r[0] = c; m.r[1] = -s; m.r[3] = s; m.r[4] = c; return m; }
static inline M34 rotY(float a) { M34 m; float c = std::cos(a), s = std::sin(a); m.r[0] = c; m.r[2] = s; m.r[6] = -s; m.r[8] = c; return m; }
static inline M34 rotX(float a) { M34 m; float c = std::cos(a), s = std::sin(a); m.r[4] = c; m.r[5] = -s; m.r[7] = s; m.r[8] = c; return m; }
static inline M34 about(V3 to, const M34& R, V3 from) { M34 m = R; m.t = to - rot(R, from); return m; } // rotate about `from`, moved to `to`

// ---------- lofts ----------
struct St { V3 c, n, m, ax; float rn, rm, p, t, cap; };
struct BoneSpan { int bone; float from; float blend; }; // the bone from control index `from` on, blended over +-blend round it
struct Loft {
  vector<St> s; vector<BoneSpan> bones; float k = .03f, comb = -1; int id = 0; V3 lo, hi; float rmax = 0; bool cut = false;
  void finish() { lo = {1e9, 1e9, 1e9}; hi = {-1e9, -1e9, -1e9}; for (auto& a : s) { float r = max(a.rn, a.rm); lo = {min(lo.x, a.c.x - r), min(lo.y, a.c.y - r), min(lo.z, a.c.z - r)}; hi = {max(hi.x, a.c.x + r), max(hi.y, a.c.y + r), max(hi.z, a.c.z + r)}; rmax = max(rmax, r); }
    for (size_t i = 0; i < s.size(); i++) s[i].ax = norm(s[min(i + 1, s.size() - 1)].c - s[i ? i - 1 : 0].c); }
  float boxDist(V3 p) const { float dx = max(max(lo.x - p.x, p.x - hi.x), 0.f), dy = max(max(lo.y - p.y, p.y - hi.y), 0.f), dz = max(max(lo.z - p.z, p.z - hi.z), 0.f); return std::sqrt(dx * dx + dy * dy + dz * dz); }
  // distance-like field; t (control index units) of the closest section and its axis
  float eval(V3 p, float* tOut = nullptr, V3* axOut = nullptr) const {
    float best = 1e9; int bi = 0; float bt = 0;
    // nearest dense sections by centre distance normalised by the radii
    for (size_t i = 0; i + 1 < s.size(); i++) {
      const St &a = s[i], &b = s[i + 1]; V3 d = b.c - a.c; float l2 = dot(d, d); float t = l2 > 0 ? dot(p - a.c, d) / l2 : 0; bool e0 = i == 0, e1 = i + 2 == s.size();
      float tc = clampf(t, 0, 1); V3 c = lerp(a.c, b.c, tc), n = lerp(a.n, b.n, tc), m = lerp(a.m, b.m, tc); float rn = lerp(a.rn, b.rn, tc), rm = lerp(a.rm, b.rm, tc);
      V3 q = p - c; if (best < 1e8 && len(q) - max(rn, rm) * 1.35f > max(best, 0.f) + .004f) continue; float u = dot(q, n), v = dot(q, m); V3 rs = q - n * u - m * v; float w = len(rs); (void)e0; (void)e1;
      float mr = min(rn, rm) * lerp(a.cap, b.cap, tc), U = std::fabs(u) / rn, V = std::fabs(v) / rm, W = w / mr, pw = lerp(a.p, b.p, tc), k0, gx, gy, gz;
      if (pw == 2.f) { k0 = std::sqrt(U * U + V * V + W * W); if (k0 < 1e-5f) { best = min(best, -min(rn, rm)); continue; } gx = U / (rn * k0); gy = V / (rm * k0); gz = W / (mr * k0); }
      else { float up = std::pow(U, pw), vp = std::pow(V, pw), wp = std::pow(W, pw); k0 = std::pow(up + vp + wp, 1 / pw); if (k0 < 1e-4f) { best = min(best, -min(rn, rm)); continue; } float kk = std::pow(k0, 1 - pw); gx = kk * (U > 0 ? up / U : 0) / rn; gy = kk * (V > 0 ? vp / V : 0) / rm; gz = kk * (W > 0 ? wp / W : 0) / mr; }
      float dd = (k0 - 1) / max(1e-6f, std::sqrt(gx * gx + gy * gy + gz * gz)); dd = max(dd, -min(rn, rm)); // f / |grad f|
      if (dd < best) { best = dd; bi = (int)i; bt = tc; }
    }
    if (tOut) *tOut = lerp(s[bi].t, s[bi + 1].t, bt); if (axOut) *axOut = s[bi].ax;
    return best;
  }
  void boneW(float t, float* w) const { // adds this loft's bone weights at t into w (sum 1)
    float left = 1; for (size_t i = bones.size(); i-- > 0;) { if (i == 0) { w[bones[0].bone] += left; break; } float a = sst(bones[i].from - bones[i].blend, bones[i].from + bones[i].blend, t) * left; w[bones[i].bone] += a; left -= a; }
  }
};
static inline float cr(float a, float b, float c, float d, float t) { return .5f * ((2 * b) + (-a + c) * t + (2 * a - 5 * b + 4 * c - d) * t * t + (-a + 3 * b - 3 * c + d) * t * t * t); }
struct Ctl { float tx, ty, bx, by, w, z = 0, p = 2; }; // a section: its top/front edge point, its bottom/back edge point, half width, side offset, squareness
static Loft sideLoft(const vector<Ctl>& c, int id, float k, float comb, vector<BoneSpan> bones, bool far = false, int sub = 7, float cap = 1) {
  Loft L; L.id = id; L.k = k; L.comb = comb; L.bones = bones; int n = (int)c.size();
  for (int i = 0; i < n - 1; i++) for (int j = 0; j < sub + (i == n - 2); j++) {
    float t = (float)j / sub; const Ctl &a = c[max(0, i - 1)], &b = c[i], &d = c[i + 1], &e = c[min(n - 1, i + 2)];
    auto C = [&](float Ctl::*f) { return cr(a.*f, b.*f, d.*f, e.*f, t); };
    V3 T{C(&Ctl::tx), C(&Ctl::ty), 0}, B{C(&Ctl::bx), C(&Ctl::by), 0}; St s; s.c = (T + B) * .5f; s.c.z = C(&Ctl::z) * (far ? -1 : 1); V3 h = (T - B) * .5f; s.rn = max(1e-4f, len(h)); s.n = norm(h); s.m = {0, 0, 1};
    s.rm = max(1e-4f, C(&Ctl::w)); s.p = max(1.6f, C(&Ctl::p)); s.t = i + t; s.cap = cap; L.s.push_back(s);
  }
  L.finish(); return L;
}
struct Tc { V3 c; float a, b; }; // a tube section: centre, radii along ref and across it
static Loft tube(const vector<Tc>& c, V3 ref, int id, float k, float comb, vector<BoneSpan> bones, bool far = false, int sub = 6, float cap = 1) {
  Loft L; L.id = id; L.k = k; L.comb = comb; L.bones = bones; int n = (int)c.size(); vector<St> S;
  for (int i = 0; i < n - 1; i++) for (int j = 0; j < sub + (i == n - 2); j++) {
    float t = (float)j / sub; const Tc &a = c[max(0, i - 1)], &b = c[i], &d = c[i + 1], &e = c[min(n - 1, i + 2)]; St s;
    s.c = {cr(a.c.x, b.c.x, d.c.x, e.c.x, t), cr(a.c.y, b.c.y, d.c.y, e.c.y, t), cr(a.c.z, b.c.z, d.c.z, e.c.z, t) }; s.rn = max(1e-4f, cr(a.a, b.a, d.a, e.a, t)); s.rm = max(1e-4f, cr(a.b, b.b, d.b, e.b, t)); s.p = 2; s.t = i + t; s.cap = cap; S.push_back(s);
  }
  for (size_t i = 0; i < S.size(); i++) { V3 ax = norm(S[min(i + 1, S.size() - 1)].c - S[i ? i - 1 : 0].c); V3 n = ref - ax * dot(ref, ax); if (len(n) < 1e-3f) n = cross(ax, {0, 0, 1}); S[i].n = norm(n); S[i].m = cross(ax, S[i].n); }
  if (far) for (auto& s : S) { s.c.z = -s.c.z; s.n.z = -s.n.z; s.m.z = -s.m.z; }
  L.s = S; L.finish(); return L;
}
static inline float smin(float a, float b, float k) { if (k <= 0) return min(a, b); float h = max(k - std::fabs(a - b), 0.f) / k; return min(a, b) - h * h * k * .25f; }

struct Bump { V3 c, r; float ang, amp; }; // a swelling (or, negative, a hollow) of the skin: centre (z = |z|), radii, turn in the side plane
struct Sculpt {
  vector<Loft> L; vector<Bump> B; std::function<float(V3)> disp; bool ground = true;
  float eval(V3 p) const {
    float d = 1e9; for (auto& l : L) { float bd = l.boxDist(p); if (bd > .12f + l.k && d < bd) continue; float e = bd > .3f ? bd + .02f : l.eval(p); d = d > 1e8 ? e : smin(d, e, l.k); }
    if (d < .12f) { V3 q{p.x, p.y, std::fabs(p.z)}; for (auto& b : B) { V3 v = q - b.c; float c = std::cos(b.ang), s = std::sin(b.ang), u = (v.x * c + v.y * s) / b.r.x, w = (-v.x * s + v.y * c) / b.r.y, z = v.z / b.r.z, e = u * u + w * w + z * z; if (e < 7) d -= b.amp * std::exp(-e); } if (disp) d -= disp(p); }
    if (ground) d = max(d, -p.y);
    return d;
  }
};

// ---------- mesh ----------
struct Mesh {
  vector<V3> v, n; vector<int> f; vector<int> mat; vector<float> tpar; vector<int> prim; vector<std::array<float, 4>> w; vector<std::array<int, 4>> b; vector<V3> comb;
};
// naive surface nets on a sparse grid, then a couple of Newton steps onto the surface
static void nets(const std::function<float(V3)>& F, V3 lo, V3 hi, float h, vector<V3>& V, vector<int>& T) {
  const int B = 6; int nx = (int)((hi.x - lo.x) / h) + 2, ny = (int)((hi.y - lo.y) / h) + 2, nz = (int)((hi.z - lo.z) / h) + 2; nx = (nx / B + 1) * B + 1; ny = (ny / B + 1) * B + 1; nz = (nz / B + 1) * B + 1;
  vector<float> g((size_t)nx * ny * nz, 1.f); auto I = [&](int x, int y, int z) { return ((size_t)z * ny + y) * nx + x; }; auto P = [&](int x, int y, int z) { return V3{lo.x + x * h, lo.y + y * h, lo.z + z * h}; };
  int bx = nx / B, by = ny / B, bz = nz / B; vector<char> on((size_t)bx * by * bz, 0); float R = B * h * .87f * 1.7f + h;
  std::atomic<int> job{0}; auto run = [&](auto fn, int N) { job = 0; vector<std::thread> t; for (int k = 0; k < 2; k++) t.emplace_back([&] { int i; while ((i = job++) < N) fn(i); }); for (auto& x : t) x.join(); };
  run([&](int z) { for (int y = 0; y < by; y++) for (int x = 0; x < bx; x++) { float d = F(P(x * B, y * B, z * B) + V3{1, 1, 1} * (B * h * .5f)); on[((size_t)z * by + y) * bx + x] = std::fabs(d) < R; if (!(std::fabs(d) < R) && d < 0) for (int c = 0; c <= B; c++) for (int b = 0; b <= B; b++) for (int a = 0; a <= B; a++) g[I(x * B + a, y * B + b, z * B + c)] = -1; } }, bz);
  run([&](int z) { for (int y = 0; y < ny; y++) for (int x = 0; x < nx; x++) { bool o = false; for (int c = max(0, (z - 1) / B); c <= min(bz - 1, z / B) && !o; c++) for (int b = max(0, (y - 1) / B); b <= min(by - 1, y / B) && !o; b++) for (int a = max(0, (x - 1) / B); a <= min(bx - 1, x / B) && !o; a++) o = on[((size_t)c * by + b) * bx + a]; if (o) g[I(x, y, z)] = F(P(x, y, z)); } }, nz);
  std::map<size_t, int> dummy; vector<int> id((size_t)nx * ny * nz, -1);
  for (int z = 0; z < nz - 1; z++) for (int y = 0; y < ny - 1; y++) for (int x = 0; x < nx - 1; x++) {
    float c[8]; int m = 0; for (int k = 0; k < 8; k++) { c[k] = g[I(x + (k & 1), y + ((k >> 1) & 1), z + (k >> 2))]; if (c[k] < 0) m |= 1 << k; } if (m == 0 || m == 255) continue;
    V3 s; int n = 0; static const int E[12][2] = {{0, 1}, {2, 3}, {4, 5}, {6, 7}, {0, 2}, {1, 3}, {4, 6}, {5, 7}, {0, 4}, {1, 5}, {2, 6}, {3, 7}};
    for (auto& e : E) { float a = c[e[0]], b = c[e[1]]; if ((a < 0) == (b < 0)) continue; float t = a / (a - b); V3 pa{(float)(e[0] & 1), (float)((e[0] >> 1) & 1), (float)(e[0] >> 2)}, pb{(float)(e[1] & 1), (float)((e[1] >> 1) & 1), (float)(e[1] >> 2)}; s += lerp(pa, pb, t); n++; }
    id[I(x, y, z)] = (int)V.size(); V.push_back(P(x, y, z) + s * (h / n));
  }
  auto quad = [&](int a, int b, int c, int d, bool fl) { if (a < 0 || b < 0 || c < 0 || d < 0) return; if (fl) std::swap(b, d); T.insert(T.end(), {a, b, c, a, c, d}); };
  for (int z = 1; z < nz - 1; z++) for (int y = 1; y < ny - 1; y++) for (int x = 1; x < nx - 1; x++) {
    bool s = g[I(x, y, z)] < 0;
    if (s != (g[I(x + 1, y, z)] < 0)) quad(id[I(x, y - 1, z - 1)], id[I(x, y, z - 1)], id[I(x, y, z)], id[I(x, y - 1, z)], !s);
    if (s != (g[I(x, y + 1, z)] < 0)) quad(id[I(x - 1, y, z - 1)], id[I(x - 1, y, z)], id[I(x, y, z)], id[I(x, y, z - 1)], !s);
    if (s != (g[I(x, y, z + 1)] < 0)) quad(id[I(x - 1, y - 1, z)], id[I(x, y - 1, z)], id[I(x, y, z)], id[I(x - 1, y, z)], !s);
  }
  run([&](int k) { size_t a = V.size() * k / 16, b = V.size() * (k + 1) / 16; for (size_t i = a; i < b; i++) for (int it = 0; it < 2; it++) { V3 p = V[i]; float e = h * .4f, d = F(p); V3 gr{F(p + V3{e, 0, 0}) - F(p - V3{e, 0, 0}), F(p + V3{0, e, 0}) - F(p - V3{0, e, 0}), F(p + V3{0, 0, e}) - F(p - V3{0, 0, e})}; float gl = len(gr) / (2 * e); if (gl < .2f) break; V[i] = p - norm(gr) * clampf(d / gl, -h * .5f, h * .5f); } }, 16);
}
static void normals(const vector<V3>& v, const vector<int>& f, vector<V3>& n) { n.assign(v.size(), V3{0, 0, 0}); for (size_t i = 0; i < f.size(); i += 3) { V3 c = cross(v[f[i + 1]] - v[f[i]], v[f[i + 2]] - v[f[i]]); n[f[i]] += c; n[f[i + 1]] += c; n[f[i + 2]] += c; } for (auto& a : n) a = norm(a); }
