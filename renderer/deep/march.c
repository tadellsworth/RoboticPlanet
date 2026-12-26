/* The deep's objects (mound, pillars, floating Crystal, robot parts): a small ray marcher over distance fields.
 *
 * World: x right, y down the map, z up, 1 = one tile. A point at height z shows k = cot 57 degrees of it further up the
 * screen (the same slant as the game's buildings), and the ground plane is the map itself, so a piece stands exactly on
 * its tiles. Key light from the top left, high, as the buildings' sun. Two passes: the lit piece, and its own light.
 *
 * gcc -O3 -march=native -ffast-math -shared -fPIC -fopenmp march.c -o march.so -lm   (driven by pieces.py) */
#include <math.h>
#include <stdlib.h>
#include <string.h>
#define NF 32
typedef struct { float x, y, z; } V;
static inline V v3(float a, float b, float c) { V r = {a, b, c}; return r; }
static inline V add(V a, V b) { return v3(a.x + b.x, a.y + b.y, a.z + b.z); }
static inline V sub(V a, V b) { return v3(a.x - b.x, a.y - b.y, a.z - b.z); }
static inline V mul(V a, float s) { return v3(a.x * s, a.y * s, a.z * s); }
static inline V had(V a, V b) { return v3(a.x * b.x, a.y * b.y, a.z * b.z); }
static inline float dot(V a, V b) { return a.x * b.x + a.y * b.y + a.z * b.z; }
static inline float len(V a) { return sqrtf(dot(a, a)); }
static inline V nrm(V a) { float l = len(a); return mul(a, 1.f / (l > 1e-9f ? l : 1e-9f)); }
static inline V cross(V a, V b) { return v3(a.y * b.z - a.z * b.y, a.z * b.x - a.x * b.z, a.x * b.y - a.y * b.x); }
static inline float cl(float x, float a, float b) { return x < a ? a : x > b ? b : x; }
static inline float sm(float a, float b, float x) { float t = cl((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); }
static inline float mixf(float a, float b, float t) { return a + (b - a) * t; }
static inline V mixv(V a, V b, float t) { return add(mul(a, 1 - t), mul(b, t)); }

static inline float h3(int x, int y, int z) { unsigned h = (unsigned)x * 374761393u + (unsigned)y * 668265263u + (unsigned)z * 2147483647u; h = (h ^ (h >> 13)) * 1274126177u; h ^= h >> 16; return (h & 0xffffff) / 8388607.5f - 1.f; }
static float vn(V p) {
  int i = (int)floorf(p.x), j = (int)floorf(p.y), k = (int)floorf(p.z); float x = p.x - i, y = p.y - j, z = p.z - k;
  x = x * x * x * (x * (x * 6 - 15) + 10); y = y * y * y * (y * (y * 6 - 15) + 10); z = z * z * z * (z * (z * 6 - 15) + 10);
#define H(a, b, c) h3(i + a, j + b, k + c)
  float a = mixf(mixf(H(0, 0, 0), H(1, 0, 0), x), mixf(H(0, 1, 0), H(1, 1, 0), x), y), b = mixf(mixf(H(0, 0, 1), H(1, 0, 1), x), mixf(H(0, 1, 1), H(1, 1, 1), x), y);
  return mixf(a, b, z);
}
static float fbm(V p, int o) { float s = 0, a = 0.55f; for (int i = 0; i < o; i++) { s += a * vn(p); p = v3(p.x * 2.03f + 7.1f, p.y * 2.01f - 3.7f, p.z * 2.05f + 1.3f); a *= 0.5f; } return s; }
static void wor(V p, float *f1, float *f2) { int i = (int)floorf(p.x), j = (int)floorf(p.y), k = (int)floorf(p.z); float a = 9, b = 9; for (int c = -1; c < 2; c++) for (int d = -1; d < 2; d++) for (int e = -1; e < 2; e++) { int x = i + c, y = j + d, z = k + e; V q = v3(x + 0.5f + 0.42f * h3(x, y, z), y + 0.5f + 0.42f * h3(x + 91, y, z), z + 0.5f + 0.42f * h3(x, y + 57, z)); float l = len(sub(p, q)); if (l < a) { b = a; a = l; } else if (l < b) b = l; } *f1 = a; *f2 = b; }

static float worid(V p, float *id) { int i = (int)floorf(p.x), j = (int)floorf(p.y), k = (int)floorf(p.z); float a = 9; for (int c = -1; c < 2; c++) for (int d = -1; d < 2; d++) for (int e = -1; e < 2; e++) { int x = i + c, y = j + d, z = k + e; V q = v3(x + 0.5f + 0.42f * h3(x, y, z), y + 0.5f + 0.42f * h3(x + 91, y, z), z + 0.5f + 0.42f * h3(x, y + 57, z)); float l = len(sub(p, q)); if (l < a) { a = l; *id = h3(x + 13, y - 7, z + 31); } } return a; }
/* packed earth, churned and dried: clods on clods, stones stuck in it, crevices. Returns how far it stands out; st: 1 on a stone; cr: 1 in a crevice */
static float earth(V p, float s, float *st, float *cr) {
  V w = add(p, mul(v3(vn(v3(p.x * 1.7f + s, p.y * 1.7f, p.z * 1.7f)), vn(v3(p.x * 1.7f, p.y * 1.7f + s, p.z * 1.7f + 5)), vn(v3(p.x * 1.7f + 9, p.y * 1.7f, p.z * 1.7f + s))), 0.22f)); float id1, id2, id3;
  float a = worid(mul(w, 1.55f), &id1), b = worid(add(mul(w, 3.9f), v3(s, 0, 0)), &id2), c = worid(add(mul(p, 9.0f), v3(0, s, 0)), &id3), f = fbm(mul(p, 6.0f), 4), big = fbm(v3(p.x * 0.8f + s, p.y * 0.8f, p.z * 0.8f), 3);
  float stone = id2 > 0.42f ? 1 - sm(0.30f, 0.46f, b) : 0, st2 = id1 > 0.66f ? 1 - sm(0.36f, 0.50f, a) : 0; stone = fmaxf(stone, st2);
  float z = fbm(v3(p.x * 0.95f + 0.25f * f + 3 + s, p.y * 0.95f - 2, p.z * 1.15f + 0.2f * f), 3), gate = sm(-0.02f, 0.30f, vn(v3(p.x * 0.62f - s, p.y * 0.62f + 8, p.z * 0.62f))), wd = 0.012f + 0.030f * gate, k = (1 - sm(wd * 0.35f, wd, fabsf(z))) * gate * (1 - stone);
  *st = stone; *cr = k;
  return 0.13f * (0.62f - a) * (id1 > 0.1f ? 1 : 0.4f) + 0.055f * (0.62f - b) + 0.022f * (0.6f - c) * (1 - stone) + 0.040f * f * (1 - 0.75f * stone) + 0.12f * big + 0.055f * stone - 0.10f * k - 0.17f;
}

/* prims: float[NF]: 0 type, 1 mat, 2-4 colour, 5 glow, 6 seed, 7 group; then by type from 8
 *  0 tube     a(8-10) ra(11) b(12-14) rb(15) ref(16-18) s0(19) s1(20)
 *  1 ellipsoid c(8-10) r(11-13)
 *  2 prism    base(8-10) axis(11-13) r(14) length(15) tip share(16) roll(17) foot share(18) cos and sin of roll(19-20)
 *  3 box      c(8-10) half(11-13) round(14) turn(15) lean(16)
 *  4 cylinder c(8-10) axis(11-13) r(14) half height(15) round(16) bore(17)
 *  5 pillar   c(8-10) r(11) height(12) grooves(13) twist a tile(14) worn(15): a round shaft with a groove wound round it
 * materials: 0 rock  1 root  2 Crystal  3 resin (unused now)  4 metal  5 the pillars' stone  6 the floating masses' rock  7 packed earth and stones */
static const float *P; static int NP; static const int *GI, *GL; static V g0; static float gs; static int gx, gy, gz; static float MG;
static float kr = 0.05f, kd = 0.5f; static int hasGround;
static float LK = 1, LF = 1, LV = 1, LB = 0; static V LD; /* key, fill, violet out of the cracks, violet up from the floor; where the key stands */
static V domeC, domeR; static int hasDome;

typedef struct { float d; int id; float a, b, e, s; } Hit;   /* a, b: the surface's own coordinates; e: distance to an edge; s: how far the nearest root is */

static float dEll(V p, const float *q) { V c = sub(p, v3(q[8], q[9], q[10])), r = v3(q[11], q[12], q[13]); V a = v3(c.x / r.x, c.y / r.y, c.z / r.z), b = v3(a.x / r.x, a.y / r.y, a.z / r.z); float k0 = len(a), k1 = len(b); return k1 < 1e-6f ? -fminf(r.x, fminf(r.y, r.z)) : k0 * (k0 - 1) / k1; }

static float dPrim(V p, const float *q, Hit *h) {
  int t = (int)q[0];
  if (t == 0) {
    V a = v3(q[8], q[9], q[10]), b = v3(q[12], q[13], q[14]), ab = sub(b, a), ap = sub(p, a); float u = cl(dot(ap, ab) / dot(ab, ab), 0, 1); V c = add(a, mul(ab, u)); V d = sub(p, c); float r = mixf(q[11], q[15], u), l = len(d);
    if (h) { V n = nrm(ab), rf = v3(q[16], q[17], q[18]); rf = nrm(sub(rf, mul(n, dot(rf, n)))); V bn = cross(n, rf); h->a = atan2f(dot(d, bn), dot(d, rf)); h->b = mixf(q[19], q[20], u); h->e = r; }
    return l - r;
  }
  if (t == 1) { if (h) { h->a = 0; h->b = 0; h->e = 1; } return dEll(p, q); }
  if (t == 2) {
    V b = v3(q[8], q[9], q[10]), n = v3(q[11], q[12], q[13]), d = sub(p, b); float s = dot(d, n), L = q[15], tip = L * q[16], R = q[14]; V r = sub(d, mul(n, s)); V u = fabsf(n.z) < 0.9f ? nrm(cross(n, v3(0, 0, 1))) : nrm(cross(n, v3(1, 0, 0))), w = cross(n, u);
    float x = dot(r, u), y = dot(r, w), m1 = -9, m2 = -9; int f = 0; float slope = R / tip, cs = 1.f / sqrtf(1 + slope * slope);
    float ca = q[19], sa = q[20]; for (int k = 0; k < 6; k++) { float irr = R * (1 + 0.3f * h3((int)(q[6] * 7) + k, k, 3)), e = x * ca + y * sa, cn = ca * 0.5f - sa * 0.8660254f; sa = sa * 0.5f + ca * 0.8660254f; ca = cn; float  side = e - irr * mixf(q[18], 1.f, cl(s / (L * 0.45f), 0, 1)), tp = (e - irr * (L * (1 - 0.1f * (h3(k, (int)(q[6] * 5), 1) + 1) * 0.5f) - s) / tip) * cs; float m = side; int id = k; if (tp > m) { m2 = fmaxf(m2, m); m = tp; id = k + 6; } else m2 = fmaxf(m2, tp); if (m > m1) { m2 = fmaxf(m2, m1); m1 = m; f = id; } else m2 = fmaxf(m2, m); }
    float cap = -s; if (cap > m1) { m2 = m1; m1 = cap; f = 12; }
    if (h) { h->a = f; h->b = cl(s / L, 0, 1); h->e = m1 - m2; }
    return m1;
  }
  if (t == 3) {
    V d = sub(p, v3(q[8], q[9], q[10])); float c = cosf(q[15]), s = sinf(q[15]); d = v3(d.x * c + d.y * s, -d.x * s + d.y * c, d.z); c = cosf(q[16]); s = sinf(q[16]); d = v3(d.x * c + d.z * s, d.y, -d.x * s + d.z * c);
    V e = v3(fabsf(d.x) - q[11] + q[14], fabsf(d.y) - q[12] + q[14], fabsf(d.z) - q[13] + q[14]); V o = v3(fmaxf(e.x, 0), fmaxf(e.y, 0), fmaxf(e.z, 0)); if (h) { h->a = d.x; h->b = d.y; h->e = d.z; } return len(o) + fminf(fmaxf(e.x, fmaxf(e.y, e.z)), 0) - q[14];
  }
  if (t == 4) {
    V d = sub(p, v3(q[8], q[9], q[10])), n = v3(q[11], q[12], q[13]); float s = dot(d, n), r = len(sub(d, mul(n, s))); if (h) { h->a = r; h->b = s; h->e = 0; } float ro = q[16], a = r - q[14] + ro, b = fabsf(s) - q[15] + ro; if (q[17] > 0) a = fmaxf(a, q[17] - r + ro); return sqrtf(fmaxf(a, 0) * fmaxf(a, 0) + fmaxf(b, 0) * fmaxf(b, 0)) + fminf(fmaxf(a, b), 0) - ro;
  }
  if (t == 5) {
    float x = p.x - q[8], y = p.y - q[9], z = p.z - q[10], r = sqrtf(x * x + y * y), a = atan2f(y, x), foot = expf(-fmaxf(z, 0) * 3.4f), R = q[11] * (1 + 0.20f * foot), w = a + z * q[14] + 0.05f * sinf(z * 1.9f + q[6]), u = w * q[13] * 0.1591549f; u -= floorf(u); float g = fabsf(u - 0.5f) * 2; /* 0: the middle of the groove, 1: the crown of the rib */
    if (h) { h->a = a; h->b = z; h->e = g; }
    float rib = sqrtf(cl(1 - (1 - g) * (1 - g) * 0.92f, 0, 1)), cut = 1 - sm(0.10f, 0.34f, g);
    return (r - R * (1 + 0.085f * (rib - 1) - 0.115f * cut)) * 0.62f;
  }
  return 9;
}
static inline float smin(float a, float b, float k) { float h = fmaxf(k - fabsf(a - b), 0) / k; return fminf(a, b) - h * h * k * 0.25f; }

static float bump(V p, const float *q, const Hit *h) {
  int m = (int)q[1]; float s = q[6] * 13.7f;
  if (m == 1) { /* root bark: thick fibres that split and close again along it, plates between them, knots */
    float r = h->e, c = cosf(h->a), n = sinf(h->a), l = h->b / fmaxf(r, 0.02f); float bend = 0.55f * vn(v3(c * 0.9f + s, n * 0.9f, l * 0.16f)); V u = v3(c * 1.9f + s + bend, n * 1.9f + bend, l * 0.20f);
    float w1 = fabsf(vn(u)), w2 = fabsf(vn(v3(u.x * 2.1f + 4, u.y * 2.1f, u.z * 2.3f))), w3 = fabsf(vn(v3(u.x * 4.6f, u.y * 4.6f + 7, u.z * 5.0f))), knot = vn(v3(s, l * 0.33f, 3)), plate = vn(v3(c * 1.6f + s, n * 1.6f, l * 0.9f)), g = vn(v3(c * 1.3f + s, n * 1.3f + 4, h->b * 0.8f));
    float split = 1 - sm(0.f, 0.07f, fabsf(g)); return r * (0.34f * sm(0, 0.34f, w1) + 0.17f * sm(0, 0.34f, w2) + 0.075f * w3 - 0.40f + 0.24f * knot * fabsf(knot) + 0.07f * plate - 0.16f * split * sm(0.03f, 0.1f, r));
  }
  if (m == 0) return 0.055f * fbm(v3(p.x * 3.1f + s, p.y * 3.1f, p.z * 3.1f), 4) * q[5];
  if (m == 6) { float a, b; V z = v3(p.x * 3.4f + 0.35f * vn(mul(p, 4)) + s, p.y * 3.4f, p.z * 2.6f + 0.35f * vn(add(mul(p, 4), v3(5, 0, 0)))); wor(z, &a, &b); float c, d; wor(mul(z, 2.6f), &c, &d); return q[5] * (0.17f * (0.75f - a) + 0.055f * sm(0, 0.12f, b - a) + 0.05f * (0.7f - c) + 0.03f * fbm(mul(p, 9), 3)); }
  if (m == 5) { float a = fbm(v3(p.x * 5 + s, p.y * 5, p.z * 4.0f), 4), big = vn(v3(p.x * 1.7f + s, p.y * 1.7f, p.z * 1.1f)), id, w = worid(v3(p.x * 2.1f + s, p.y * 2.1f, p.z * 1.7f), &id), chip = id > 0.45f ? 1 - sm(0.22f, 0.44f, w + 0.10f * a) : 0, z = fbm(v3(p.x * 1.3f + s, p.y * 1.3f + 4, p.z * 1.9f), 3), cr = (1 - sm(0.006f, 0.022f, fabsf(z))) * sm(-0.1f, 0.3f, vn(v3(p.x + s, p.y, p.z * 0.7f))), pit = sm(0.35f, 0.62f, vn(mul(p, 13))); return 0.016f * a + 0.020f * big - 0.050f * chip * sm(0.2f, 0.7f, h->e) - 0.035f * cr - 0.010f * pit; }
  if (m == 7) { float a, b; return earth(p, s, &a, &b); }
  if (m == 3) { float a, b; V z = v3(p.x * 2.6f + 0.5f * vn(mul(p, 2)), p.y * 2.6f + 0.5f * vn(add(mul(p, 2), v3(9, 0, 0))), p.z * 2.6f); wor(z, &a, &b); return 0.06f * sm(0, 0.35f, b - a) + 0.02f * vn(mul(p, 6)); }
  return 0;
}

static float map(V p, Hit *hit, int fine) {
  int i = (int)floorf((p.x - g0.x) / gs), j = (int)floorf((p.y - g0.y) / gs), k = (int)floorf((p.z - g0.z) / gs);
  float best = MG; int id = -1; Hit bh = {MG, -1, 0, 0, 0};
  if (i < 0 || j < 0 || k < 0 || i >= gx || j >= gy || k >= gz) {
    float dx = fmaxf(fmaxf(g0.x - p.x, p.x - g0.x - gx * gs), 0), dy = fmaxf(fmaxf(g0.y - p.y, p.y - g0.y - gy * gs), 0), dz = fmaxf(fmaxf(g0.z - p.z, p.z - g0.z - gz * gs), 0); best = sqrtf(dx * dx + dy * dy + dz * dz) + 0.4f;
  } else {
    int c = (k * gy + j) * gx + i; float dr = 99, dd = 99, hard = 99; int ir = -1, idd = -1, ih = -1; Hit hr = {0}, hd = {0}, hh = {0};
    for (int q = GI[c]; q < GI[c + 1]; q++) {
      const float *f = P + (size_t)GL[q] * NF; Hit h = {0}; int m = (int)f[1]; float d = dPrim(p, f, m == 1 || m == 0 || m == 3 || m == 6 || m == 7 ? 0 : &h);
      if (m == 1) { float near = d - kr; if (near > hr.d && ir >= 0) continue; if (fine && d < 0.13f) { d = dPrim(p, f, &h); d -= bump(p, f, &h); } }
      else if (fine && d < (m == 7 ? 0.34f : 0.15f)) d -= bump(p, f, &h);
      if (m == 1) { if (d < (ir < 0 ? 99 : hr.d)) { hr = h; hr.d = d; ir = GL[q]; } dr = dr > 50 ? d : smin(dr, d, kr * cl(f[11] * 6, 0.15f, 1)); }
      else if (m == 3 || m == 6 || m == 7) { if (idd < 0 || d < hd.d) { hd = h; hd.d = d; idd = GL[q]; } dd = dd > 50 ? d : smin(dd, d, kd); }
      else if (d < hard) { hard = d; hh = h; ih = GL[q]; }
    }
    if (dr < best) { best = dr; id = ir; bh = hr; } if (dd < best) { best = dd; id = idd; bh = hd; bh.s = dr; } if (hard < best) { best = hard; id = ih; bh = hh; }
  }
  if (hasGround && p.z < best) { best = p.z; id = -2; }
  if (hit) { *hit = bh; hit->d = best; hit->id = id; }
  return best;
}
static V normal(V p, float e) { V n = v3(0, 0, 0); static const float K[4][3] = {{1, -1, -1}, {-1, -1, 1}, {-1, 1, -1}, {1, 1, 1}}; for (int i = 0; i < 4; i++) { V k = v3(K[i][0], K[i][1], K[i][2]); n = add(n, mul(k, map(add(p, mul(k, e)), 0, 1))); } return nrm(n); }
static inline float near(V p) { float d = map(p, 0, 0); return hasGround && d < 0.32f ? map(p, 0, 1) : d; }   /* (with its bark and clods, close to) */
static float shadow(V p, V l, float mx) { float r = 1, t = 0.025f; for (int i = 0; i < 46 && t < mx; i++) { float d = near(add(p, mul(l, t))); if (d < 0.003f) return 0; if (d < MG - 0.002f) r = fminf(r, 10 * d / t); t += cl(d * 0.8f, 0.025f, 0.35f); } return sm(0, 1, r); }
static float occ(V p, V n) { float o = 0, s = 1; for (int i = 1; i <= 5; i++) { float h = 0.035f * i * i * 0.55f + 0.02f, d = near(add(p, mul(n, h))); o += d > MG - 0.002f ? 0 : (h - fminf(d, h)) * s; s *= 0.72f; } return cl(1 - 2.6f * o, 0, 1); }

/* what shines at p with normal n: its own light, linear */
static V shine(V p, V n, V v, const Hit *h, const float *q, float ao) {
  int m = (int)q[1]; float g = q[5], s = q[6] * 13.7f;
  if (m == 1) { /* the light in a root's one long split, here and there */
    float c = cosf(h->a), e = sinf(h->a), l = h->b, w = vn(v3(c * 1.3f + s, e * 1.3f + 4, l * 0.8f)), gate = sm(0.02f, 0.5f, vn(v3(l * 0.45f + s, s, 2))), k = (1 - sm(0.012f, 0.045f, fabsf(w))) * gate, k2 = (1 - sm(0.f, 0.15f, fabsf(w))) * gate;
    return add(mul(v3(0.80f, 0.46f, 1.f), k * 1.1f * g), mul(v3(0.26f, 0.05f, 0.66f), k2 * 0.22f * g));
  }
  if (m == 7) { /* what little of the light gets out: down in the crevices, and along a root where the earth has shrunk from it */
    float st, cr; earth(p, s, &st, &cr); float gate = sm(0.02f, 0.40f, vn(v3(p.x * 0.8f + 3, p.y * 0.8f - s, p.z * 0.8f))), rs = h->s, k = (1 - sm(0.006f, 0.030f, rs)) * gate, k2 = (1 - sm(0.f, 0.10f, rs)) * gate; k = fmaxf(k, cr * cr); k2 = fmaxf(k2, cr);
    return add(mul(v3(0.74f, 0.40f, 1.f), k * 1.0f * g), mul(v3(0.24f, 0.04f, 0.62f), k2 * 0.30f * g));
  }
  if (m == 3) { /* resin: light under a skin, brighter where it is thin and deep between the roots */
    float a, b; V z = v3(p.x * 2.6f + 0.5f * vn(mul(p, 2)), p.y * 2.6f + 0.5f * vn(add(mul(p, 2), v3(9, 0, 0))), p.z * 2.6f); wor(z, &a, &b); float cell = sm(0.02f, 0.5f, b - a), big = sm(-0.5f, 0.6f, fbm(v3(p.x * 0.55f + s, p.y * 0.55f, p.z * 0.55f), 2)), fc = cl(dot(n, v), 0, 1); float k = (0.25f + 0.75f * cell) * (0.35f + 0.65f * big) * (0.35f + 0.65f * fc * fc);
    float hot = k * (1.3f - 0.55f * a); V lo = v3(0.15f, 0.008f, 0.42f), mi = v3(0.62f, 0.07f, 0.82f), hi = v3(1.0f, 0.66f, 0.95f); V c = hot < 0.42f ? mixv(lo, mi, sm(0.05f, 0.42f, hot)) : mixv(mi, hi, sm(0.42f, 0.95f, hot)); return mul(c, g * (0.10f + 1.25f * k));
  }
  if (m == 2) { /* Crystal: it burns from inside; the facets split the light */
    float t = h->b, f = h3((int)h->a, (int)(q[6] * 11), 5), fr = 1 - cl(dot(n, v), 0, 1), e = 1 - sm(0.0015f, 0.010f, fabsf(h->e)), fl = cl(dot(n, nrm(v3(-0.42f, -0.46f, 0.78f))), 0, 1), sd = cl(dot(n, nrm(v3(0.5f, 0.5f, 0.35f))), 0, 1);
    float in = fbm(v3(p.x * 9 + s, p.y * 9 + p.z * 4, p.z * 3.4f), 3), veil = 1 - sm(0, 0.10f, fabsf(vn(v3(p.x * 6.1f + p.z * 5 + s, p.y * 5 - p.z * 3, p.z * 2.1f + f)))), root = expf(-t * 2.3f), k = 0.02f + 0.62f * fl * fl + 0.05f * sd + 0.10f * f + 0.16f * in + 0.10f * veil + 0.40f * root + 0.12f * sm(0.82f, 1, t);
    k = cl(k, 0.02f, 1.25f); V lo = v3(0.050f, 0.010f, 0.20f), mi = v3(0.34f, 0.13f, 0.74f), hi = v3(0.94f, 0.76f, 1.0f); V c = k < 0.5f ? mixv(lo, mi, sm(0, 0.5f, k)) : mixv(mi, hi, sm(0.5f, 1.10f, k)); return mul(add(mul(c, 0.20f + 0.85f * k), mul(v3(0.55f, 0.40f, 0.9f), 0.045f * e + 0.05f * fr * fr)), g);
  }
  if (m == 5) return v3(0, 0, 0);
  if (m == 4 && g > 0) return mul(v3(q[2], q[3], q[4]), g);
  return v3(0, 0, 0);
}
/* the violet that falls on p from the roots' cracks and the resin near it */
static V spill(V p, V n) {
  float a = 0, w = 0; for (int i = 0; i < 5; i++) { V d = nrm(add(n, v3(0.9f * h3(i, 1, 1), 0.9f * h3(i, 2, 2), 0.9f * h3(i, 3, 3)))); float r = 0.09f + 0.1f * i; Hit h; V q = add(p, mul(d, r)); float z = map(q, &h, 0); if (h.id >= 0) { const float *f = P + (size_t)h.id * NF; int m = (int)f[1]; float k = m == 3 ? 1.f : m == 2 ? 1.3f : m == 1 ? 0.05f : m == 7 ? 0.03f : 0; a += k * f[5] * (1 - sm(0, r, z)); } w += 1; }
  return mul(v3(0.42f, 0.09f, 0.9f), a / w);
}

/* W x H pixels, the top left at (x0, y0), px a tile. col: rgba lit, straight alpha, linear; glo: rgb; pos: x, y, z of what shows (z < -5: nothing) */
void render(const float *prims, int np, const int *gi, const int *gl, const float *go, const int *gn, float cell, float margin, int W, int H, float x0, float y0, float px, float ztop, int ground, float ksm, float kdm, const float *lights, float *col, float *glo, float *pos) {
  P = prims; NP = np; GI = gi; GL = gl; g0 = v3(go[0], go[1], go[2]); gx = gn[0]; gy = gn[1]; gz = gn[2]; gs = cell; MG = margin; hasGround = ground; kr = ksm; kd = kdm; LK = lights[0]; LF = lights[1]; LV = lights[2]; LB = lights[3]; LD = nrm(v3(lights[4], lights[5], lights[6]));
  const float S = 0.6494f, Q = 1 / sqrtf(1 + S * S); const V view = v3(0, S * Q, Q), L = LD, L2 = nrm(v3(0.45f, 0.75f, 0.5f)), HH = nrm(add(L, view));
#pragma omp parallel for schedule(dynamic, 4)
  for (int y = 0; y < H; y++) for (int x = 0; x < W; x++) {
    float sx = x0 + (x + 0.5f) / px, sy = y0 + (y + 0.5f) / px; float t = 0, T = (ztop) / Q; V o = v3(sx, sy + S * ztop, ztop), d = mul(view, -1); int ok = 0; Hit h; float *c = col + 4 * ((size_t)y * W + x), *g = glo + 3 * ((size_t)y * W + x), *w = pos + 4 * ((size_t)y * W + x); w[2] = -9; w[3] = 0;
    float zlow = ground ? -0.02f : -ztop;
    for (int i = 0; i < 380; i++) { V p = add(o, mul(d, t)); if (p.z < zlow) break; float q = map(p, &h, 0); float st = 0.8f; if (q < 0.14f) { q = map(p, &h, 1); st = 0.52f; } if (q < 0.0016f) { ok = 1; break; } t += q * st; if (t > T * 2.2f) break; }
    if (!ok) continue;
    V p = add(o, mul(d, t)); if (h.id >= 0 && (int)P[(size_t)h.id * NF + 1] == 1) dPrim(p, P + (size_t)h.id * NF, &h); w[0] = p.x; w[1] = p.y; w[2] = p.z; if (h.id >= 0) w[3] = (int)P[(size_t)h.id * NF + 1] == 4 ? 0 : P[(size_t)h.id * NF + 7]; /* (its group) */
    if (h.id == -2) { float s = shadow(add(p, v3(0, 0, 0.01f)), L, 5), a = occ(add(p, v3(0, 0, 0.01f)), v3(0, 0, 1)); V v = spill(add(p, v3(0, 0, 0.02f)), v3(0, 0, 1)); c[3] = -1; c[0] = s; c[1] = a; c[2] = 0; g[0] = v.x; g[1] = v.y; g[2] = v.z; continue; }
    const float *q = P + (size_t)h.id * NF; int m = (int)q[1]; V n = normal(p, 0.6f / px), pn = add(p, mul(n, 0.012f)); float ao = occ(pn, n), nl = cl(dot(n, L), 0, 1), sh = nl > 0 ? shadow(pn, L, 6) : 0; V alb = v3(q[2], q[3], q[4]); float sp = 0, pw = 40; float s13 = q[6] * 13.7f;
    if (m == 1) { float r = h.e, ca = cosf(h.a), sa = sinf(h.a); float f = fbm(v3(ca * 2.2f + s13, sa * 2.2f, h.b * 2.2f), 4); alb = mul(alb, 1 + 0.55f * f); float fb = vn(v3(ca * 7 + s13, sa * 7, h.b * 1.6f / fmaxf(r, 0.05f) * 0.3f)); alb = mul(alb, 1 + 0.28f * fb); alb = mixv(alb, v3(0.060f, 0.046f, 0.052f), 0.55f * sm(0.25f, 0.95f, n.z) * sm(-0.1f, 0.5f, fbm(mul(p, 1.9f), 3))); /* (earth lying on it) */ sp = 0.05f; pw = 12; }
    if (m == 7) { float st, cr, f = fbm(v3(p.x * 2.4f + s13, p.y * 2.4f, p.z * 2.4f), 4), g = vn(mul(p, 21)), dry = sm(-0.2f, 0.5f, fbm(v3(p.x * 0.9f, p.y * 0.9f + s13, p.z * 0.9f), 3)); earth(p, s13, &st, &cr); alb = mul(alb, (0.72f + 0.62f * dry) * (1 + 0.55f * f + 0.22f * g)); V so = mul(v3(0.128f, 0.122f, 0.150f), 1 + 0.45f * f + 0.10f * g); alb = mixv(alb, so, 0.85f * st); alb = mul(alb, 1 - 0.8f * cr); sp = 0.03f + 0.10f * st; pw = 14; }
    if (m == 0 || m == 6) { float f = fbm(v3(p.x * 2.2f + s13, p.y * 2.2f, p.z * 2.2f), 4); alb = mul(alb, 1 + 0.6f * f); sp = 0.10f; pw = 22; }
    if (m == 5) { float f = fbm(v3(p.x * 2.6f + s13, p.y * 2.6f, p.z * 1.4f), 4), bed = fbm(v3(s13, 0.3f * p.x, p.z * 2.6f), 3), g = vn(mul(p, 26)); alb = mul(alb, 1 + 0.42f * f + 0.22f * bed + 0.12f * g); alb = mul(alb, mixf(0.40f, 1.0f, sm(0.10f, 0.42f, h.e))); /* (the dirt of ages in the groove) */ sp = 0.10f; pw = 16; }
    if (m == 3) { sp = 1.1f; pw = 70; }
    if (m == 2) { sp = 1.4f; pw = 90; }
    if (m == 4) { float f = vn(mul(p, 30)); alb = mul(alb, 1 + 0.08f * f + 0.18f * vn(v3(p.x * 9 + s13, p.y * 9, p.z * 9))); sp = q[7]; pw = 40; }
    float fill = cl(0.35f + 0.65f * dot(n, L2), 0, 1), sky = 0.5f + 0.5f * n.z, hv = powf(cl(dot(n, HH), 0, 1), pw) * sp * sh, fr = powf(1 - cl(dot(n, view), 0, 1), 3);
    V k = mul(v3(0.92f, 0.95f, 1.12f), 1.75f * LK * nl * sh), f2 = mul(v3(0.62f, 0.5f, 1.f), 0.42f * LF * fill * ao), am = mul(v3(0.4f, 0.4f, 0.6f), 0.42f * sky * ao); V lit = add(add(k, f2), am); V r = had(alb, lit); r = add(r, mul(v3(0.8f, 0.82f, 1.f), hv * 0.9f * LK)); r = add(r, mul(v3(0.35f, 0.22f, 0.7f), fr * ao * (m == 2 ? 0.09f : 0.02f) * LF)); r = add(r, mul(had(alb, v3(0.60f, 0.26f, 1.0f)), LB * (0.25f + 0.75f * cl(0.5f - 0.5f * n.z + 0.35f * n.y, 0, 1)) * expf(-fmaxf(p.z, 0) * 0.85f) * (0.3f + 0.7f * ao)));
    V e = shine(p, n, view, &h, q, ao); if (m != 2 && m != 3) { V sl = spill(pn, n); e = add(e, mul(had(add(alb, v3(0.03f, 0.03f, 0.03f)), sl), 4.2f * LV)); }
    c[0] = r.x; c[1] = r.y; c[2] = r.z; c[3] = 1; g[0] = e.x; g[1] = e.y; g[2] = e.z;
  }
}
/* distance to one group of ellipsoids, blended (for laying roots on the mound) */
float dome(const float *prims, int np, float k, float x, float y, float z) { float d = 99; for (int i = 0; i < np; i++) { const float *f = prims + (size_t)i * NF; float q = dEll(v3(x, y, z), f); d = d > 50 ? q : smin(d, q, k); } return d; }
/* the cells' lists: prims within reach of each cell. Returns how many; call with gl NULL to count. */
int cells(const float *prims, int np, const float *go, const int *gn, float cell, float margin, int *gi, int *gl) {
  int n = 0, c = 0; float hd = cell * 0.8661f; kr = 0.05f;
  for (int k = 0; k < gn[2]; k++) for (int j = 0; j < gn[1]; j++) for (int i = 0; i < gn[0]; i++) { gi[c++] = n; V p = v3(go[0] + (i + 0.5f) * cell, go[1] + (j + 0.5f) * cell, go[2] + (k + 0.5f) * cell); for (int q = 0; q < np; q++) { const float *f = prims + (size_t)q * NF; float d = dPrim(p, f, 0); if ((int)f[0] == 1) d *= 0.6f; if (d < hd + margin + 0.1f) { if (gl) gl[n] = q; n++; } } }
  gi[c] = n; return n;
}
