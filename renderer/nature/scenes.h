/* The shapes and stuff of each landmark (trace.c): its solid, its matter, what it lays on the ground. */

/* Beds of rock, one on another: which bed a height is in, and how far up it (0 to 1). Their thickness varies. */
static float bed(float z, float th, int s, int *k) { float u = z / th + 0.38f * sinf(z * 5.1f / th * 0.31f + s) + 100; int i = (int)floorf(u); *k = i; return u - i; }

/* ------------------------------------------------------------------ 0: the Long Falls */
#define FH 1.62f
static inline float fmid(float z) { return 0.03f + 0.045f * sinf(z * 2.6f + 0.6f); }                       /* the middle of the main fall at height z */
static inline float fhalf(float z) { float t = 1 - cl(z / FH, 0, 1); return 0.33f + 0.14f * t + 0.10f * sm(0.52f, 0.60f, t) + 0.05f * n3(z * 3, 2, 8); }
/* How much water is at (x, z) of the face: the broad mass, and the threads it breaks into */
static float fwater(float x, float z, float *broad) {
  float t = 1 - cl(z / FH, 0, 1), c = fmid(z), hw = fhalf(z), e = (x - c) / hw, w = 0.05f * n3(x * 6, z * 1.2f, 3);
  float m = 1 - sm(0.72f, 1.06f, fabsf(e + 0.16f * n3(x * 9, z * 2.2f, 1))), q = x + 0.03f * n3(x * 3, z * 2.5f, 7) + w;
  /* three side threads, thinner, off other notches of the lip */
  int kb; float ub = bed(z, 0.27f, 5, &kb), j1 = 0.055f * h3(kb, 1, 81), j2 = 0.05f * h3(kb, 2, 81), j3 = 0.03f * h3(kb, 3, 81), sp = 1 + 0.8f * sm(0.35f, 0.0f, ub), rag = 0.022f * n3(x * 20, z * 4, 82); /* (each bed of rock sends them a little aside, and they spread where they strike it) */
  float s1 = 1 - sm(0.02f, (0.055f + 0.05f * t) * sp, fabsf(x + 0.87f + j1 + rag)), s2 = (1 - sm(0.012f, (0.034f + 0.05f * t) * sp, fabsf(x - 0.81f - j2 + rag))) * sm(1.35f, 1.22f, z), s3 = (1 - sm(0.008f, (0.028f + 0.03f * t) * sp, fabsf(x + 0.60f - 0.04f * t + j3 + rag))) * sm(1.18f, 1.05f, z) * 0.85f;
  float side = fmaxf(s1, fmaxf(s2, s3)); *broad = fmaxf(m, side * 0.7f);
  float th = 0.55f * n3(q * 15, z * 1.5f, 11) + 0.42f * n3(q * 34, z * 2.6f, 12) + 0.28f * n3(q * 70, z * 5, 13), gap = 0.40f * n3(q * 7, z * 0.9f + 3, 14);
  float body = m * cl(0.66f + 1.25f * th + 1.05f * gap - 0.30f * e * e + 0.35f * sm(0.80f, 1.0f, t) + 0.45f * sm(0.10f, 0.0f, t), 0, 1), thr = side * cl(0.62f + 1.5f * th + 0.5f * n3(x * 5, z * 5, 83), 0, 1);
  return fmaxf(sm(0.10f, 0.85f, body), sm(0.15f, 0.8f, thr) * 0.92f);
}
static inline float fchan(float y) { return 0.03f + 0.17f * sinf((y + 0.25f) * 3.1f) + 0.05f * sinf(y * 9); }     /* the stream on top, how it winds */
static float ftop(float x, float y, float *ch) {
  float s = fabsf(x + 0.05f + 0.07f * n3(x * 2, y * 2, 21)), H = FH * (1 - 0.30f * sm(0.72f, 0.98f, s) - 0.34f * sm(1.10f, 1.24f, s) - 0.42f * sm(1.34f, 1.50f, s) - 0.3f * sm(1.5f, 1.62f, s)) + 0.09f * n3(x * 1.9f, y * 1.9f, 22) + 0.10f * cl(-y - 0.4f, 0, 1);
  float d = (x - fchan(y)) / (0.20f + 0.05f * n3(y * 4, 0, 23)); *ch = expf(-d * d * d * d); return H - 0.17f * expf(-d * d);
}
static float fface(float x, float z) {
  float s = fabsf(x), y = 0.03f + 0.09f * n3(x * 1.3f, 0.4f, 24) - 0.30f * (z / FH) - 0.20f * expf(-x * x / 0.24f) + 0.10f * expf(-(s - 0.95f) * (s - 0.95f) / 0.05f) - 0.30f * sm(1.05f, 1.6f, s);
  int k; float u = bed(z + 0.05f * n3(x * 1.4f, 0, 25), 0.23f, 3, &k); int b = (int)floorf(x * (1.6f + 0.8f * h01(k, 7, 1)) + 5 * h01(k, 8, 2)); y += 0.10f * h3(k, 1, 4) * 0.6f + 0.07f * h3(k, b, 5) - 0.05f * sm(0.86f, 1, u); /* beds and the blocks in them */
  float t = 1 - cl(z / FH, 0, 1); y += 0.13f * expf(-(t - 0.60f) * (t - 0.60f) / 0.006f) * expf(-(x - 0.12f) * (x - 0.12f) / 0.10f); /* the ledge the water breaks on */
  return y;
}
static const float FB[][4] = {{-0.62f, 0.17f, 0.17f, 1}, {-0.34f, 0.27f, 0.11f, 2}, {0.60f, 0.21f, 0.19f, 3}, {0.33f, 0.34f, 0.09f, 4}, {-1.02f, 0.16f, 0.20f, 5}, {1.02f, 0.18f, 0.22f, 6}, {-1.33f, 0.06f, 0.19f, 7}, {1.34f, 0.02f, 0.18f, 8}, {-0.86f, 0.36f, 0.10f, 9}, {0.84f, 0.42f, 0.10f, 10}, {-1.46f, -0.02f, 0.12f, 11}, {1.47f, 0.10f, 0.10f, 12}, {0.06f, 0.33f, 0.07f, 13}, {-1.20f, 0.30f, 0.08f, 14}, {1.26f, 0.32f, 0.10f, 15}};
static float falls_shape(V p) {
  V w = add(p, mul(v3(n3(p.x * 2.4f, p.y * 2.4f, p.z * 2.4f), n3(p.x * 2.4f + 9, p.y * 2.4f, p.z * 2.4f), n3(p.x * 2.4f, p.y * 2.4f + 9, p.z * 2.4f)), 0.06f));
  float ch, H = ftop(p.x, p.y, &ch), wt = 0, br = 0; if (p.y > -0.75f) wt = fwater(p.x, p.z, &br);
  float r = brk(v3(w.x, w.y, w.z * 1.3f), 2.1f, 0.34f, 0.16f, 0.10f, 31, 0) + brk(w, 5.2f, 0.36f, 0.14f, 0.09f, 32, 0) + brk(p, 13, 0.30f, 0.10f, 0.06f, 33, 0) + 0.012f * fbm(mul(p, 14), 3);
  float calm = 1 - 0.85f * fmaxf(ch * sm(0.2f, -0.1f, p.y - fface(p.x, FH)), br); r *= calm;
  float fy = fface(p.x, p.z), t = 1 - cl(p.z / FH, 0, 1); fy = mx(fy, -0.40f + 0.36f * sqrtf(t) + 0.02f, 0.75f * br * sm(0.03f, 0.2f, 1.2f * br)); fy += 0.035f * wt + 0.02f * br * n3(p.x * 14, p.z * 2, 34);
  float d = smax((p.y - fy) * 0.9f, (p.z - H) * 0.9f, 0.10f) - r;
  for (int i = 0; i < (int)(sizeof FB / sizeof FB[0]); i++) { const float *b = FB[i]; V q = v3(p.x - b[0], p.y - b[1], p.z - b[2] * 0.25f); if (dot(q, q) > 0.3f) { continue; } q.z *= 1.25f; float a = 2.1f * b[3], c = cosf(a), s = sinf(a); q = v3(q.x * c + q.y * s, (-q.x * s + q.y * c) * 1.25f, q.z); float o = len(q) - b[2] * 1.08f; V e = v3(fabsf(q.x), fabsf(q.y), fabsf(q.z)); o = fmaxf(o, fmaxf(e.x + 0.4f * e.y, fmaxf(e.y + 0.3f * e.z, e.z + 0.25f * e.x)) - b[2] * 0.90f); o -= brk(add(p, v3(b[3], 0, 0)), 4.6f, 0.42f, 0.16f, 0.06f, 35, 0) * 0.8f + brk(p, 12, 0.3f, 0.1f, 0.05f, 36, 0) * 0.7f + 0.006f * fbm(mul(p, 22), 2); d = fminf(d, o * 0.85f); }
  if (p.z < 0.35f && p.y < 0.6f && p.y > -0.2f) { float ex = fmaxf(0, fabsf(p.x - 0.04f) - 0.34f) / 0.16f, ey = (p.y - 0.10f) / 0.16f, b = 0.15f * expf(-ex * ex - ey * ey), b2 = 0.09f * expf(-(p.x + 0.88f) * (p.x + 0.88f) / 0.006f - (p.y - 0.10f) * (p.y - 0.10f) / 0.008f); b = fmaxf(b, b2); if (b > 0.004f) d = smin(d, (p.z - b * (1 + 0.8f * n3(p.x * 9, p.y * 9, 71) + 0.6f * n3(p.x * 21, p.y * 21, 72)) + 0.012f) * 0.6f, 0.04f); }
  return d * 0.8f;
}
static float froth(V p) { float ex = fmaxf(0, fabsf(p.x - 0.04f) - 0.40f) / 0.16f, ey = (p.y - 0.12f) / 0.20f; return cl(1.5f * expf(-ex * ex - ey * ey) * sm(0.30f, 0.12f, p.z) + 1.4f * expf(-(p.x + 0.88f) * (p.x + 0.88f) / 0.009f - (p.y - 0.10f) * (p.y - 0.10f) / 0.012f) * sm(0.2f, 0.08f, p.z), 0, 1); }
static void falls_mat(V p, V n, M *m) {
  float ch, H = ftop(p.x, p.y, &ch), br = 0, wt = p.y > -0.75f ? fwater(p.x, p.z, &br) : 0, cr = 0; int k; float lip = fface(p.x, p.z); int onface = p.y > fface(0, FH) - 0.12f && p.z < H - 0.06f && p.y < 0.12f; (void)lip;
  bed(p.z + 0.05f * n3(p.x * 1.4f, 0, 25), 0.23f, 3, &k); brk(p, 5.2f, 0.3f, 0.1f, 0.1f, 32, &cr);
  float a = fbm(mul(p, 3.1f), 4), g = fbm(mul(p, 26), 3); V c = mxv(hex(0x565a56), hex(0x86877d), sm(-0.35f, 0.4f, a + 0.35f * h3(k, 3, 9))); c = mul(c, 1 + 0.35f * g); c = mxv(c, hex(0x3c3f3b), 0.55f * cr); c = mxv(c, hex(0x8c7a5a), 0.25f * sm(0.1f, 0.5f, n3(p.x * 2.2f, p.y * 2, p.z * 4 + 3)));
  float lich = sm(0.30f, 0.42f, fbm(mul(p, 9), 3)); c = mxv(c, hex(0xa9ab98), 0.45f * lich);
  float near = fmaxf(expf(-fmaxf(0, fabsf(p.x - 0.03f) - fhalf(p.z)) * 5.5f), expf(-fabsf(p.x + 0.86f) * 9)), wet = cl(near * 0.95f + 0.35f * sm(0.4f, 0.05f, p.z) + ch * 0.6f, 0, 1); 
  float ms = sm(-0.05f, 0.35f, fbm(v3(p.x * 2.6f, p.y * 2.6f, p.z * 2.6f + 4), 4) + 0.55f * (n.z - 0.55f) + 0.22f * cr + 0.10f * near) * (1 - ch) * sm(0.10f, 0.30f, p.z); V moss = mul(mxv(hex(0x2f4220), hex(0x5d7637), sm(-0.4f, 0.4f, fbm(mul(p, 17), 3) + 0.2f * n.z)), 0.9f);
  c = mul(c, 1 - 0.58f * wet); c = mxv(c, moss, 0.88f * ms); m->f0 = 0.05f * wet * (1 - 0.7f * ms); m->rough = 0.28f;
  /* the water: white where it is broken, grey-green glass where it slides over the lip */
  float t = 1 - cl(p.z / FH, 0, 1), w = 0;
  if (onface || p.z < H - 0.02f) w = wt * sm(0.25f, 0.02f, p.y - fmaxf(lip, -0.40f + 0.36f * sqrtf(t))) ;
  if (p.y > 0.14f) w *= 0; m->aux = fmaxf(w, 0); w = fmaxf(w, froth(p) * (0.75f + 0.5f * n3(p.x * 12, p.y * 12, p.z * 12))); float s = ch * sm(-0.98f, -0.80f, p.y + 0.12f * n3(p.x * 5, p.y * 3, 6)) * (p.z > H - 0.30f && n.z > 0.2f ? 1 : 0);
  float rush = cl(0.42f + 0.9f * n3(p.x * 16, p.y * 3.4f, 41) + 0.7f * n3(p.x * 38, p.y * 8, 42), 0, 1); V deep = hex(0x3f5f5b), foam = hex(0xd3dedd), sw = mxv(deep, foam, rush * 0.9f);
  c = mxv(c, sw, 0.95f * sm(0.25f, 0.6f, s)); float st = 0.5f + 0.9f * n3(p.x * 24, p.z * 1.6f, 61) + 0.7f * n3(p.x * 52, p.z * 3.2f, 62) + 0.35f * n3(p.x * 9, p.z * 7, 63); { float fr = froth(p); st = mx(st, 0.72f + 0.7f * n3(p.x * 15, p.y * 15, p.z * 15) + 0.5f * n3(p.x * 36, p.y * 36, p.z * 36), fr); } V vw = mxv(hex(0x5f7b80), hex(0xdce6e6), sm(0.05f, 0.9f, w) * cl(0.18f + 0.80f * st, 0, 1)); c = mxv(c, vw, sm(0.04f, 0.55f, w)); if (s > 0.4f) { m->f0 = 0.03f; m->rough = 0.2f; } if (w > 0.2f) m->f0 = 0;
  m->alb = c;
  /* it runs out into the map's own rock at the back and the sides, along cracks */
  float bk = sm(-0.95f, -0.66f, p.y + 0.24f * fbm(mul(p, 2.7f), 3) - 0.25f * fmaxf(0, fabsf(p.x) - 0.9f)); if (s > 0.3f) bk = fmaxf(bk, sm(-1.10f, -0.86f, p.y + 0.1f * n3(p.x * 9, p.y * 3, 6))); m->a = bk; m->in = bk < 1 ? 1 : 0; m->lift = w;
}
static V falls_gnd(float x, float y, float *a, float *aux) {
  float hx = fmaxf(0, fabsf(x - 0.04f) - 0.46f), r = sqrtf(hx * hx + fmaxf(0, y - 0.06f) * fmaxf(0, y - 0.06f)), r2 = hypotf(x + 0.88f, y - 0.06f), r3 = hypotf(x - 0.84f, y - 0.06f), an = atan2f(x - 0.04f, y + 0.55f), rr = hypotf(x - 0.04f, y + 0.55f);
  float D = fmaxf(expf(-r * r / 0.10f), fmaxf(0.75f * expf(-r / 0.30f), 0.72f * expf(-fminf(r2, r3) / 0.12f))) * sm(-0.12f, 0.02f, y); float wx = 0.10f * n3(x * 5, y * 5, 2), wy = 0.10f * n3(x * 5, y * 5, 12);
  float rid = 1 - fabsf(1.9f * n3(an * 6.5f + wx * 6, rr * 4.2f + wy * 6, 51)), rid2 = 1 - fabsf(1.9f * n3(x * 13 + wx * 9, y * 13 + wy * 9, 52)), lace = 0.55f * rid + 0.35f * rid2 + 0.25f * n3(x * 34, y * 34, 53);
  float f = sm(0.95f - 1.15f * D, 1.35f - 1.15f * D, lace) * sm(0.06f, 0.30f, D), pale = 0.75f * sm(0.05f, 0.75f, D + 0.12f * fbm(v3(x * 4, y * 4, 3), 3));
  *a = 1 - (1 - f * 0.95f) * (1 - pale); *aux = 0; return mxv(hex(0x6fa3a4), hex(0xdfe9e9), cl(f / fmaxf(*a, 0.01f), 0, 1));
}

/* ------------------------------------------------------------------ 1: the Clock Geyser */
/* its cone of sinter, the terraces it has laid round itself, and the ways its water runs off */
static float gout(float x, float y) { float a = atan2f(y, x), c = cosf(a), s = sinf(a); return 1.40f + 0.16f * s + 0.10f * c + 0.24f * n3(c * 1.5f + 3, s * 1.5f, 1) + 0.12f * n3(c * 3.6f, s * 3.6f + 5, 2) + 0.05f * n3(c * 9, s * 9, 3); }
static float grun(float x, float y, float *age) { /* the run-off: four streams, each winding and splitting as it goes */
  static const float A[4] = {0.62f, 2.35f, 3.55f, -0.95f}, W[4] = {1, 0.85f, 0.6f, 0.55f}; float r = hypotf(x, y), a = atan2f(y, x), best = 0; *age = r / 1.9f;
  for (int i = 0; i < 4; i++) { float d = a - A[i] - 0.34f * n3(r * 1.9f, i * 5.f, 4) - 0.10f * n3(r * 6, i * 5.f, 5); d = atan2f(sinf(d), cosf(d)); float w = (0.085f + 0.10f * r) * W[i], off = d * r; float fork = (0.11f + 0.10f * r) * sm(0.7f, 1.5f, r) * (0.7f + 0.5f * n3(i, r * 2, 9)); float e = fminf(fabsf(off - fork), fabsf(off + fork * 0.8f)); best = fmaxf(best, (1 - sm(w * 0.25f, w * 1.05f, e + 0.05f * n3(x * 7, y * 7, 6))) * sm(0.20f, 0.42f, r) * W[i]); }
  return best;
}
static float gterr(float x, float y, float *f, int *lv) {
  float r = hypotf(x, y), R = gout(x, y), u = 1 - r / R, a = atan2f(y, x), lobe = 0.35f - fabsf(n3(x * 3.1f + 7, y * 3.1f, 7)) * 0.9f, lobe2 = 0.3f - fabsf(n3(x * 7.5f, y * 7.5f + 3, 8)) * 0.9f; (void)a;
  u += 0.12f * n3(x * 1.3f, y * 1.3f, 9) * sm(0, 0.3f, u) + 0.075f * lobe * sm(-0.02f, 0.2f, u) + 0.022f * lobe2; float q = powf(fmaxf(u, 0), 0.85f) * 6.2f; int i = (int)floorf(q); *lv = u <= 0 ? -1 : i; *f = q - i; float hold = 0.6f + 0.8f * h01(i, 3, 9);
  if (u <= 0) return u * 0.2f; float st = i + sm(0.0f, 0.20f, *f) - 1 + 0.18f * expf(-(*f - 0.24f) * (*f - 0.24f) / 0.006f); return 0.006f + 0.060f * st * (i > 0 ? 1 : 0.5f) + 0.012f * hold * (*f > 0.2f ? 1 : *f / 0.2f)
    + 0.017f * sm(-0.05f, 0.3f, n3(x * 1.6f + 3, y * 1.6f, 17)) * ({ float e = q * 4.3f + 1.1f * n3(x * 5, y * 5, 18); e -= floorf(e); sm(0, 0.3f, e) - e * 0.9f; });   /* (little steps on the steps) */
}
static float gpool(float x, float y, float f, int lv) { /* (a lens behind the rim, its ends running out to nothing; 1 where deep) */
  if (lv < 1 || lv > 4) return 0; float a = atan2f(y, x), r = hypotf(x, y), h = 1.5f * n3(cosf(a) * 1.25f + lv * 3.7f, sinf(a) * 1.25f + 2, 24) + 0.10f * n3(x * 5, y * 5, 26) - 0.10f, w = (f - 0.66f) / 0.36f + 0.22f * n3(x * 7, y * 7, 27);
  return cl((h * 2.6f - w * w) * 1.6f, 0, 1) * sm(0.52f, 0.64f, r);
}
static float gheight(float x, float y) {
  float f; int lv; float h = gterr(x, y, &f, &lv), r = hypotf(x * 1.02f, y), k = 0.42f + 0.09f * n3(x / (r + 0.1f) * 1.4f, y / (r + 0.1f) * 1.4f, 10), age, run = grun(x, y, &age), pl = gpool(x, y, f, lv);
  float cone = 0.50f * expf(-powf(r / k, 2.2f)) * (1 + 0.24f * n3(x * 5, y * 5, 11) + 0.12f * n3(x * 11, y * 11, 16)), bead = (1 - sm(0, 0.15f, pl)) * (0.026f * fabsf(n3(x * 17, y * 17, 12)) + 0.014f * fabsf(n3(x * 38, y * 38, 13))) * (0.35f + sm(0.9f, 0.3f, r)) * sm(1.5f, 1.2f, r);
  h += cone + bead - 0.022f * run * sm(0.3f, 0.6f, r) + (0.004f * fbm(v3(x * 30, y * 30, 1), 3) + 0.010f * fbm(v3(x * 8, y * 8, 1), 3)) * (1 - sm(0, 0.15f, pl)) - 0.010f * sm(0, 0.2f, pl);
  float vx = x + 0.025f * n3(y * 9, 1, 14), vy = y * 1.12f + 0.025f * n3(x * 9, 5, 14), v = hypotf(vx, vy); h -= 0.42f * (1 - sm(0.075f, 0.150f, v)) - 0.035f * expf(-(v - 0.175f) * (v - 0.175f) / 0.0016f); return h;
}
static float geyser_shape(V p) {
  float d = (p.z - gheight(p.x, p.y)) * 0.55f;
  /* lumps of old sinter broken off, round its foot */
  static const float B[][3] = {{1.16f, 0.86f, 0.075f}, {1.31f, 0.71f, 0.05f}, {-1.18f, 0.80f, 0.06f}, {-1.36f, -0.42f, 0.07f}, {0.42f, 1.32f, 0.055f}, {1.44f, -0.30f, 0.06f}, {-0.36f, 1.38f, 0.045f}, {0.93f, -1.06f, 0.05f}};
  for (int i = 0; i < 8; i++) { V q = v3(p.x - B[i][0], p.y - B[i][1], (p.z - B[i][2] * 0.3f) * 1.3f); if (dot(q, q) > 0.05f) continue; d = fminf(d, (len(q) - B[i][2] - brk(add(p, v3(i, 0, 0)), 11, 0.5f, 0.2f, 0.05f, 15, 0)) * 0.7f); }
  return d;
}
static void geyser_mat(V p, V n, M *m) {
  float x = p.x, y = p.y, f, age, r = hypotf(x, y); int lv; gterr(x, y, &f, &lv); float run = grun(x, y, &age), v = hypotf(x, y * 1.12f), a = fbm(v3(x * 3, y * 3, 2), 4), g = fbm(v3(x * 22, y * 22, 3), 3), ed = 1 - r / gout(x, y);
  V c = mxv(hex(0x857b69), hex(0xb9ad95), sm(-0.4f, 0.45f, a)); c = mxv(c, hex(0xc9bea8), 0.50f * sm(0.60f, 0.25f, r)); c = mxv(c, hex(0x6f6556), 0.6f * sm(0.05f, 0.5f, -g + 0.4f * a)); c = mul(c, 1 + 0.22f * g);
  c = mxv(c, hex(0x8f6c42), 0.50f * sm(0.0f, 0.5f, n3(x * 1.7f, y * 1.7f, 20) + 0.4f * g) * sm(0.3f, 0.7f, r));      /* old iron stain */
  c = mul(c, 1 - 0.38f * (1 - sm(0.0f, 0.2f, f)) * (lv > 0 ? 1 : 0) * (0.6f + 0.8f * fabsf(n3(atan2f(y, x) * 14, r * 2, 29))));  /* the risers, darker and streaked */
  /* mats of living colour where the warm water runs: pale by the vent, then ochre, rust, brown, drawn out along the flow */
  float an = atan2f(y, x), st = 0.55f + 0.9f * n3(an * 13, r * 2.4f, 21) + 0.6f * n3(an * 30, r * 5, 22) + 0.4f * g, t = cl(age * 1.25f + 0.30f * n3(x * 3, y * 3, 23), 0, 1);
  V mt = mxv(mxv(hex(0xa88a4c), hex(0x7d481f), sm(0.22f, 0.50f, t)), hex(0x3f2a1b), sm(0.50f, 0.90f, t)); float ma = cl(run * 1.6f * st + 0.45f * run, 0, 1) * sm(0.24f, 0.48f, r); c = mxv(c, mt, 0.90f * ma); m->f0 = 0.035f * sm(0.2f, 0.7f, run); m->rough = 0.25f;
  /* pools held behind the rims: clear and blue-green, darker where deep, a stained edge */
  float pool = gpool(x, y, f, lv);
  if (pool > 0.01f) { float dp = sm(0.15f, 1.0f, pool); V w = mxv(hex(0x8f9778), hex(0x24606a), dp * (0.85f + 0.35f * a)); w = mxv(w, hex(0x8b6330), 0.70f * (1 - sm(0.05f, 0.40f, pool))); c = mxv(c, w, 0.95f * sm(0.0f, 0.22f, pool)); if (pool > 0.2f) { m->f0 = 0.03f; m->rough = 0.10f; } }
  float vt = 1 - sm(0.095f, 0.165f, v + 0.02f * n3(x * 14, y * 14, 25)); c = mxv(c, hex(0x14181a), vt * 0.94f); c = mxv(c, hex(0x54616a), 0.35f * vt * sm(0.0f, -0.12f, p.z)); if (vt > 0.5f) { m->f0 = 0.03f; m->rough = 0.2f; }
  if (n.z < 0.97f && r > gout(x, y) * 0.98f) c = mxv(c, hex(0x9a8f7c), 0.6f);
  m->alb = c; m->a = lv < 0 && p.z < 0.02f ? 0 : sm(-0.01f, 0.05f, ed + 0.035f * g) ; if (r > gout(x, y) && p.z > 0.012f) m->a = 1; m->in = 0;
}
static V geyser_gnd(float x, float y, float *a, float *aux) { /* the crust and the stain it leaves on the ground about it */
  float age, run = grun(x, y, &age), r = hypotf(x, y), o = r - gout(x, y), g = fbm(v3(x * 7, y * 7, 31), 4), k = fbm(v3(x * 2.2f, y * 2.2f, 32), 3); *aux = 0;
  float pale = 0.62f * sm(0.34f, -0.04f, o + 0.50f * g + 0.25f * k + 0.18f * n3(x * 24, y * 24, 33)), t = cl(age * 1.15f + 0.22f * n3(x * 3, y * 3, 23), 0, 1), ma = 0.80f * run * cl(0.7f + 0.9f * g, 0, 1) * sm(0.50f, 0.02f, o); V mt = mxv(hex(0x80502a), hex(0x46301f), sm(0.55f, 0.95f, t));
  *a = 1 - (1 - pale) * (1 - ma); return mxv(mul(hex(0xa39680), 1 + 0.30f * g), mt, *a > 0.01f ? cl(ma / *a, 0, 1) : 0);
}

/* ------------------------------------------------------------------ which */
static float shape(V p) { switch (SC) { case 0: return falls_shape(p); case 1: return geyser_shape(p); } return 9; }
static void mat(V p, V n, M *m) { switch (SC) { case 0: falls_mat(p, n, m); break; case 1: geyser_mat(p, n, m); break; } }
static V gnd(float x, float y, float *a, float *aux) { *a = 0; *aux = 0; switch (SC) { case 0: return falls_gnd(x, y, a, aux); case 1: return geyser_gnd(x, y, a, aux); } return GCOL; }
