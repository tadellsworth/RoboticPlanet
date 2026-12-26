/* The light on the realistic native plants (plants_real_native.py): a small path tracer, built by plants_real_studio.py with cc.
 *
 * Light goes the way it does outdoors: a sun with a small disc, a sky all round, the ground's own colour thrown back up, and light
 * passed from one leaf to the next. Three kinds of stuff: 0 opaque, 1 a thin leaf that lets some of the light through, 2 flesh, which
 * light goes into, wanders about in and comes out of again somewhere near by (closed shapes only, their faces turned outward).
 * What a plant gives off itself is added up apart from the daylight, in the same pass: its light at night.
 * Units: 1 is a pixel of the finished picture. x right, y away from the eye along the ground, z up. */
#include <math.h>
#include <stdint.h>
#include <stdlib.h>
#include <string.h>
typedef struct { float x, y, z; } V;
static inline V v(float x, float y, float z) { V r = { x, y, z }; return r; }
static inline V add(V a, V b) { return v(a.x + b.x, a.y + b.y, a.z + b.z); }
static inline V sub(V a, V b) { return v(a.x - b.x, a.y - b.y, a.z - b.z); }
static inline V mul(V a, float k) { return v(a.x * k, a.y * k, a.z * k); }
static inline V had(V a, V b) { return v(a.x * b.x, a.y * b.y, a.z * b.z); }
static inline V mad(V a, V d, float t) { return v(a.x + d.x * t, a.y + d.y * t, a.z + d.z * t); }
static inline float dot(V a, V b) { return a.x * b.x + a.y * b.y + a.z * b.z; }
static inline V cross(V a, V b) { return v(a.y * b.z - a.z * b.y, a.z * b.x - a.x * b.z, a.x * b.y - a.y * b.x); }
static inline V unit(V a) { return mul(a, 1.0f / sqrtf(dot(a, a) + 1e-20f)); }
static inline float lum(V a) { return 0.3f * a.x + 0.55f * a.y + 0.15f * a.z; }
static inline float top(V a) { return a.x > a.y ? (a.x > a.z ? a.x : a.z) : (a.y > a.z ? a.y : a.z); }

typedef struct { uint64_t s; } Rng;
static inline float rnd(Rng *r) { uint64_t o = r->s; r->s = o * 6364136223846793005ULL + 1442695040888963407ULL; uint32_t x = (uint32_t)(((o >> 18u) ^ o) >> 27u), k = (uint32_t)(o >> 59u); x = (x >> k) | (x << ((-k) & 31)); return (x >> 8) * (1.0f / 16777216.0f); }

typedef struct { V lo, hi; int a, n; } Node; /* n > 0: a leaf with triangles a .. a+n-1; else its children are a and a+1 */
typedef struct {
  int nv, nf; const float *P, *N, *COL, *THRU, *EMIT, *SPEC, *ROUGH; const int *F, *PART; const uint8_t *MAT; const float *MFP, *DEEP; /* the last two by part: how far light gets in flesh between turns, and how much of it goes in */
  int *ix; Node *nd; int nn; V *A, *E1, *E2; /* triangles in the tree's order */
  V sun, sunE, sky, low, gnd, halo; float disc;
} S;
static S g;
static inline V at3(const float *a, int i) { return v(a[3 * i], a[3 * i + 1], a[3 * i + 2]); }
static inline float comp(V a, int k) { return k == 0 ? a.x : k == 1 ? a.y : a.z; }
static V minv(V a, V b) { return v(fminf(a.x, b.x), fminf(a.y, b.y), fminf(a.z, b.z)); }
static V maxv(V a, V b) { return v(fmaxf(a.x, b.x), fmaxf(a.y, b.y), fmaxf(a.z, b.z)); }
static float area(V lo, V hi) { V d = sub(hi, lo); if (d.x < 0) return 0; return d.x * d.y + d.y * d.z + d.z * d.x; }

static void grow(int me, int a, int n, V *lo, V *hi, V *c) {
  V L = v(1e9f, 1e9f, 1e9f), H = v(-1e9f, -1e9f, -1e9f), cl = L, ch = H;
  for (int i = a; i < a + n; i++) { int t = g.ix[i]; L = minv(L, lo[t]); H = maxv(H, hi[t]); cl = minv(cl, c[t]); ch = maxv(ch, c[t]); }
  g.nd[me].lo = L; g.nd[me].hi = H; g.nd[me].a = a; g.nd[me].n = n;
  if (n <= 3) return;
  float best = 1e30f; int ax = -1, cut = 0; enum { B = 16 };
  for (int k = 0; k < 3; k++) {
    float c0 = comp(cl, k), c1 = comp(ch, k); if (c1 - c0 < 1e-6f) continue;
    V bl[B], bh[B]; int bn[B]; for (int i = 0; i < B; i++) { bl[i] = v(1e9f, 1e9f, 1e9f); bh[i] = v(-1e9f, -1e9f, -1e9f); bn[i] = 0; }
    float s = B * 0.9999f / (c1 - c0);
    for (int i = a; i < a + n; i++) { int t = g.ix[i], b = (int)((comp(c[t], k) - c0) * s); bn[b]++; bl[b] = minv(bl[b], lo[t]); bh[b] = maxv(bh[b], hi[t]); }
    float ra[B]; int rn[B]; V l = v(1e9f, 1e9f, 1e9f), h = v(-1e9f, -1e9f, -1e9f); int m = 0;
    for (int i = B - 1; i > 0; i--) { l = minv(l, bl[i]); h = maxv(h, bh[i]); m += bn[i]; ra[i] = area(l, h); rn[i] = m; }
    l = v(1e9f, 1e9f, 1e9f); h = v(-1e9f, -1e9f, -1e9f); m = 0;
    for (int i = 0; i < B - 1; i++) { l = minv(l, bl[i]); h = maxv(h, bh[i]); m += bn[i]; if (!m || !rn[i + 1]) continue; float q = area(l, h) * m + ra[i + 1] * rn[i + 1]; if (q < best) { best = q; ax = k; cut = i; } }
  }
  if (ax < 0) { if (n <= 8) return; }
  int m = a;
  if (ax >= 0) { float c0 = comp(cl, ax), s = B * 0.9999f / (comp(ch, ax) - c0); for (int i = a; i < a + n; i++) { int t = g.ix[i]; if ((int)((comp(c[t], ax) - c0) * s) <= cut) { g.ix[i] = g.ix[m]; g.ix[m++] = t; } } }
  if (m == a || m == a + n) m = a + n / 2;
  int kid = g.nn; g.nn += 2; g.nd[me].a = kid; g.nd[me].n = 0;
  grow(kid, a, m - a, lo, hi, c); grow(kid + 1, m, a + n - m, lo, hi, c);
}

typedef struct { float t, u, w; int f; } Hit;
/* The nearest thing along the way. in < 0: in the open air, where the inner side of flesh doesn't count (shapes may overlap). in >= 0: inside
 * the flesh of that part, where only its own skin from within, and things that aren't flesh, are met. any: the first one will do. */
static int meet(V o, V d, float tmax, int in, int any, Hit *h) {
  V id = v(1.0f / (fabsf(d.x) < 1e-9f ? 1e-9f : d.x), 1.0f / (fabsf(d.y) < 1e-9f ? 1e-9f : d.y), 1.0f / (fabsf(d.z) < 1e-9f ? 1e-9f : d.z));
  int st[64], sp = 0, got = 0; st[sp++] = 0; float best = tmax;
  while (sp) {
    const Node *q = &g.nd[st[--sp]];
    float x0 = (q->lo.x - o.x) * id.x, x1 = (q->hi.x - o.x) * id.x, y0 = (q->lo.y - o.y) * id.y, y1 = (q->hi.y - o.y) * id.y, z0 = (q->lo.z - o.z) * id.z, z1 = (q->hi.z - o.z) * id.z;
    float a = fmaxf(fmaxf(fminf(x0, x1), fminf(y0, y1)), fmaxf(fminf(z0, z1), 0)), b = fminf(fminf(fmaxf(x0, x1), fmaxf(y0, y1)), fminf(fmaxf(z0, z1), best));
    if (a > b) continue;
    if (!q->n) { const Node *l = &g.nd[q->a], *r = l + 1; /* (the nearer child last on the heap) */
      float dl = dot(sub(mul(add(l->lo, l->hi), 0.5f), o), d), dr = dot(sub(mul(add(r->lo, r->hi), 0.5f), o), d);
      if (dl < dr) { st[sp++] = q->a + 1; st[sp++] = q->a; } else { st[sp++] = q->a; st[sp++] = q->a + 1; } continue; }
    for (int i = q->a; i < q->a + q->n; i++) {
      V e1 = g.E1[i], e2 = g.E2[i], p = cross(d, e2); float det = dot(e1, p); if (fabsf(det) < 1e-12f) continue;
      float inv = 1.0f / det; V s = sub(o, g.A[i]); float u = dot(s, p) * inv; if (u < -1e-6f || u > 1.000001f) continue;
      V k = cross(s, e1); float w = dot(d, k) * inv; if (w < -1e-6f || u + w > 1.000001f) continue;
      float t = dot(e2, k) * inv; if (t <= 1e-4f || t >= best) continue;
      int f = g.ix[i]; if (g.MAT[f] == 2) { int back = det < 0; if (in < 0 ? back : (!back || g.PART[f] != in)) continue; }
      best = t; got = 1; h->t = t; h->u = u; h->w = w; h->f = f; if (any) return 1;
    }
  }
  return got;
}

static V sky(V d) {
  float z = d.z < 0 ? 0 : d.z, s = dot(d, g.sun); V c = add(mul(g.sky, sqrtf(z)), mul(g.low, 1 - sqrtf(z)));
  if (s > 0) { float a = s * s; a *= a; a *= a; c = add(c, mul(g.halo, a)); } return c;
}
static void frame(V n, V *a, V *b) { *a = unit(fabsf(n.x) > 0.7f ? cross(n, v(0, 1, 0)) : cross(n, v(1, 0, 0))); *b = cross(n, *a); }
static V cosdir(V n, Rng *r) { float p = 6.2831853f * rnd(r), q = rnd(r), s = sqrtf(q); V a, b; frame(n, &a, &b); return unit(add(add(mul(a, s * cosf(p)), mul(b, s * sinf(p))), mul(n, sqrtf(1 - q)))); }
static V anydir(Rng *r) { float p = 6.2831853f * rnd(r), z = 1 - 2 * rnd(r), s = sqrtf(1 - z * z); return v(s * cosf(p), s * sinf(p), z); }
static V sundir(Rng *r) { float p = 6.2831853f * rnd(r), s = g.disc * sqrtf(rnd(r)); V a, b; frame(g.sun, &a, &b); return unit(add(g.sun, add(mul(a, s * cosf(p)), mul(b, s * sinf(p))))); }
static int dark(V p, V l) { Hit h; return meet(p, l, 1e9f, -1, 1, &h); }
static V inverse(V A) { /* how much is kept at each turn inside flesh for its skin to look like A */
  float c[3] = { A.x, A.y, A.z }; for (int i = 0; i < 3; i++) { float a = c[i] > 0.985f ? 0.985f : c[i]; c[i] = 1 - expf(-5.09406f * a + 2.61188f * a * a - 4.31805f * a * a * a); } return v(c[0], c[1], c[2]);
}
static const float EPS = 0.004f;

/* The light coming back along -d to o: of the day, and of the plants' own. */
static void look(V o, V d, Rng *r, V *day, V *own) {
  V k = v(1, 1, 1); V D = v(0, 0, 0), G = v(0, 0, 0);
  for (int dep = 0; dep < 12; dep++) {
    Hit h; int hit = meet(o, d, 1e9f, -1, 0, &h); float tg = d.z < -1e-6f ? -o.z / d.z : 1e9f;
    if (tg > 0 && tg < 1e8f && (!hit || tg < h.t)) { /* the ground */
      V p = mad(o, d, tg); p.z = EPS; k = had(k, g.gnd); V l = sundir(r); if (!dark(p, l)) D = add(D, mul(had(k, g.sunE), l.z)); d = cosdir(v(0, 0, 1), r); o = p; if (dep > 6) break; continue;
    }
    if (!hit) { D = add(D, had(k, sky(d))); break; }
    int f = h.f, a = g.F[3 * f], b = g.F[3 * f + 1], c = g.F[3 * f + 2]; float w1 = h.u, w2 = h.w, w0 = 1 - w1 - w2;
#define MIX(T) add(add(mul(at3(g.T, a), w0), mul(at3(g.T, b), w1)), mul(at3(g.T, c), w2))
#define MIX1(T) (g.T[a] * w0 + g.T[b] * w1 + g.T[c] * w2)
    V A = at3(g.P, a), ng = unit(cross(sub(at3(g.P, b), A), sub(at3(g.P, c), A))), n = unit(MIX(N)), col = MIX(COL), p = mad(o, d, h.t); float spec = MIX1(SPEC), rough = MIX1(ROUGH);
    if (dot(ng, d) > 0) { ng = mul(ng, -1); } if (dot(n, ng) < 0) n = mul(n, -1); { float e = dot(n, d); if (e > -0.02f) n = unit(mad(n, d, -(e + 0.02f))); }
    G = add(G, had(k, MIX(EMIT)));
    int mat = g.MAT[f]; V l = sundir(r); float cl = dot(n, l), gl = dot(ng, l), cv = -dot(n, d); V up = mad(p, ng, EPS), dn = mad(p, ng, -EPS); int seen = -1; /* (the sun, seen from this side: not looked up yet) */
    float F = 0;
    if (spec > 0) {
      float q = 1 - cv; q = q * q * (q * q) * q; F = spec * (0.04f + 0.96f * q * (1 - rough)); if (F > 1) F = 1;
      float al = rough * rough + 1e-3f, a2 = al * al;
      if (cl > 0 && gl > 0) { V hv = unit(sub(l, d)); float nh = dot(n, hv), vh = -dot(d, hv), den = nh * nh * (a2 - 1) + 1, Dg = a2 / (den * den), kk = al * 0.5f, gg = 1.0f / ((cv * (1 - kk) + kk) * (cl * (1 - kk) + kk) * 4), fr = spec * (0.04f + 0.96f * powf(1 - vh, 5));
        float s = Dg * gg * fr * cl; if (s > 6) s = 6; if (s > 1e-3f) { seen = !dark(up, l); if (seen) D = add(D, mul(had(k, g.sunE), s)); } }
      float pf = 0.08f + 0.6f * F; if (dep > 2) pf = F * 0.5f;
      if (rnd(r) < pf) { /* off the skin */
        float u1 = rnd(r), u2 = rnd(r), ct = sqrtf((1 - u1) / (1 + (a2 - 1) * u1)), sn = sqrtf(1 - ct * ct); V x, y; frame(n, &x, &y); V hv = add(add(mul(x, sn * cosf(6.2831853f * u2)), mul(y, sn * sinf(6.2831853f * u2))), mul(n, ct));
        d = unit(mad(d, hv, -2 * dot(d, hv))); if (dot(d, ng) <= 0) break; k = mul(k, F / pf); o = up; continue;
      }
      k = mul(k, (1 - F) / (1 - pf));
    }
    if (mat == 1) {
      V thru = MIX(THRU);
      if (cl * gl > 0) { if (gl > 0) { if (seen < 0) seen = !dark(up, l); if (seen) D = add(D, mul(had(had(k, col), g.sunE), cl)); } else if (!dark(dn, l)) D = add(D, mul(had(had(k, thru), g.sunE), -cl)); }
      float pr = lum(col) + 1e-4f, pt = lum(thru) + 1e-5f, q = pr / (pr + pt);
      if (rnd(r) < q) { k = mul(had(k, col), 1 / q); d = cosdir(n, r); if (dot(d, ng) <= 0) d = mad(d, ng, -2 * dot(d, ng)); o = up; }
      else { k = mul(had(k, thru), 1 / (1 - q)); d = cosdir(mul(n, -1), r); if (dot(d, ng) >= 0) d = mad(d, ng, -2 * dot(d, ng)); o = dn; }
    } else if (mat == 2 && rnd(r) < g.DEEP[g.PART[f]]) {
      int me = g.PART[f], out = 0; float mfp = g.MFP[me]; V keep = inverse(col); d = cosdir(mul(n, -1), r); if (dot(d, ng) >= 0) d = mad(d, ng, -2 * dot(d, ng)); o = dn;
      for (int s = 0; s < 160; s++) {
        float dist = -mfp * logf(1 - rnd(r) * 0.99999f);
        if (!meet(o, d, dist, me, 0, &h)) { o = mad(o, d, dist); k = had(k, keep); d = anydir(r); if (s > 12) { float q = top(k); if (q < 0.25f) { q = q / 0.25f + 0.02f; if (rnd(r) > q) break; k = mul(k, 1 / q); } } continue; }
        f = h.f; a = g.F[3 * f]; b = g.F[3 * f + 1]; c = g.F[3 * f + 2]; w1 = h.u; w2 = h.w; w0 = 1 - w1 - w2; A = at3(g.P, a); ng = unit(cross(sub(at3(g.P, b), A), sub(at3(g.P, c), A))); p = mad(o, d, h.t);
        G = add(G, had(k, MIX(EMIT)));
        if (g.MAT[f] == 2) { out = 1; break; }
        if (dot(ng, d) > 0) ng = mul(ng, -1); k = had(k, MIX(COL)); d = cosdir(ng, r); o = mad(p, ng, EPS); /* (a seed or a rib in the flesh) */
      }
      if (!out) break;
      n = unit(MIX(N)); if (dot(n, ng) < 0) n = ng; up = mad(p, ng, EPS); l = sundir(r); cl = dot(n, l);
      if (cl > 0 && dot(ng, l) > 0 && !dark(up, l)) D = add(D, mul(had(k, g.sunE), cl));
      d = cosdir(n, r); if (dot(d, ng) <= 0) d = mad(d, ng, -2 * dot(d, ng)); o = up;
    } else {
      k = had(k, col); if (cl > 0 && gl > 0) { if (seen < 0) seen = !dark(up, l); if (seen) D = add(D, mul(had(k, g.sunE), cl)); }
      d = cosdir(n, r); if (dot(d, ng) <= 0) d = mad(d, ng, -2 * dot(d, ng)); o = up;
    }
    if (dep > 2) { float q = top(k); if (q < 0.5f) { q += 0.05f; if (rnd(r) > q) break; k = mul(k, 1 / q); } }
  }
  float m = top(D); if (m > 6) D = mul(D, 6 / m); m = top(G); if (m > 12) G = mul(G, 12 / m); *day = D; *own = G;
}

/* out: 13 numbers a pixel: how much of it is plant; the plant's day and own light (each times that); over the ground, the day's light as a share of the open ground's, and the own light that falls there (times 1 - that). */
void plants_trace(int nv, int nf, const float *P, const float *N, const float *COL, const float *THRU, const float *EMIT, const float *SPEC, const float *ROUGH, const int *F, const int *PART, const uint8_t *MAT, const float *MFP, const float *DEEP,
                  const float *env, int size, float scale, float ox, float oy, float elev, int spp, int gspp, uint64_t seed, float *out) {
  memset(&g, 0, sizeof g); g.nv = nv; g.nf = nf; g.P = P; g.N = N; g.COL = COL; g.THRU = THRU; g.EMIT = EMIT; g.SPEC = SPEC; g.ROUGH = ROUGH; g.F = F; g.PART = PART; g.MAT = MAT; g.MFP = MFP; g.DEEP = DEEP;
  g.sun = unit(at3(env, 0)); g.sunE = at3(env, 1); g.sky = at3(env, 2); g.low = at3(env, 3); g.gnd = at3(env, 4); g.halo = at3(env, 5); g.disc = env[18];
  V *lo = malloc(nf * sizeof(V)), *hi = malloc(nf * sizeof(V)), *c = malloc(nf * sizeof(V)); g.ix = malloc(nf * sizeof(int)); g.nd = malloc((2 * nf + 2) * sizeof(Node));
  for (int i = 0; i < nf; i++) { V a = at3(P, F[3 * i]), b = at3(P, F[3 * i + 1]), q = at3(P, F[3 * i + 2]); lo[i] = minv(a, minv(b, q)); hi[i] = maxv(a, maxv(b, q)); c[i] = mul(add(lo[i], hi[i]), 0.5f); g.ix[i] = i; }
  g.nn = 1; grow(0, 0, nf, lo, hi, c); free(lo); free(hi); free(c);
  g.A = malloc(nf * sizeof(V)); g.E1 = malloc(nf * sizeof(V)); g.E2 = malloc(nf * sizeof(V));
  for (int i = 0; i < nf; i++) { int t = g.ix[i]; g.A[i] = at3(P, F[3 * t]); g.E1[i] = sub(at3(P, F[3 * t + 1]), g.A[i]); g.E2[i] = sub(at3(P, F[3 * t + 2]), g.A[i]); }
  float SE = sinf(elev), CE = cosf(elev); V D = v(0, CE, -SE), U = v(0, SE, CE);
  Rng r0 = { seed * 7919 + 17 }; V open = v(0, 0, 0); for (int i = 0; i < 40000; i++) open = add(open, sky(cosdir(v(0, 0, 1), &r0))); open = mul(open, 1.0f / 40000); open = add(open, mul(g.sunE, g.sun.z));
  for (int j = 0; j < size; j++) for (int i = 0; i < size; i++) {
    float *q = out + 13 * (j * size + i); Rng r = { seed * 1000003ULL + (uint64_t)(j * size + i) * 9781ULL + 1 }; rnd(&r); rnd(&r); int m = (int)sqrtf((float)spp), over = 0, bare = 0; V pd = v(0, 0, 0), po = pd, gd = pd, go = pd;
    for (int s = 0; s < m * m; s++) {
      float sx = (i + ((s % m) + rnd(&r)) / m - ox) / scale, sy = (j + ((s / m) + rnd(&r)) / m - oy) / scale; V o = add(mad(v(sx, 0, 0), U, -sy), mul(D, -600)); Hit h; float tg = o.z / SE; int hit = meet(o, D, tg, -1, 0, &h);
      if (hit && !g.MAT[h.f]) { const int *t = F + 3 * h.f; if (rnd(&r) < THRU[3 * t[0]] * (1 - h.u - h.w) + THRU[3 * t[1]] * h.u + THRU[3 * t[2]] * h.w) { hit = 0; tg = h.t; } } /* (opaque stuff may thin out into the ground: mud) */
      if (hit) { V a, b; look(o, D, &r, &a, &b); pd = add(pd, a); po = add(po, b); over++; }
      else { if (bare++ * (m * m) <= gspp * (s + 1)) { V p = mad(o, D, tg); p.z += EPS; V l = sundir(&r), a, b, e = v(0, 0, 0); if (!dark(p, l)) e = mul(g.sunE, l.z); look(p, cosdir(v(0, 0, 1), &r), &r, &a, &b); e = add(e, a); gd = add(gd, v(e.x / open.x, e.y / open.y, e.z / open.z)); go = add(go, had(b, g.gnd)); q[12] += 1; } }
    }
    float k = 1.0f / (m * m), kg = 1.0f / fmaxf(q[12], 1); q[0] = over * k; q[1] = pd.x * k; q[2] = pd.y * k; q[3] = pd.z * k; q[4] = po.x * k; q[5] = po.y * k; q[6] = po.z * k;
    q[7] = gd.x * kg; q[8] = gd.y * kg; q[9] = gd.z * kg; q[10] = go.x * kg; q[11] = go.y * kg; q[12] = go.z * kg; if (!bare) q[7] = q[8] = q[9] = -1;
  }
  free(g.ix); free(g.nd); free(g.A); free(g.E1); free(g.E2);
}
