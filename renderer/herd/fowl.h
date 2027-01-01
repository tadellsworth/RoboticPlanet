// The junglefowl: a rooster, or a hen. Units: the top of the head about 1 high, the ground at y = 0, facing +x.
// Feathers are strands like the herd's fur: long hanging hackles on the neck and over the rump, short ones on the body;
// the tail's sickles, the shut wings, the comb, the bill and the scaly legs are parts of their own.
#pragma once
#include "hoof.h"
enum { B_BODY, B_N1, B_N2, B_N3, B_HEAD, B_TAIL, B_LN, B_LF = B_LN + 3, B_NUM = B_LF + 3 }; // a leg: thigh, shank, toes
enum { Q_BODY, Q_NECK, Q_HEAD, Q_THIGH, Q_TAIL, Q_WING, Q_COMB, Q_BILL, Q_LEG, Q_EYE };
static const V2 FW_HIP{.030f, .455f}, FW_HOCK{-.035f, .262f}, FW_TOE{.030f, .018f}, FW_N1{.205f, .590f}, FW_N2{.262f, .720f}, FW_N3{.285f, .820f}, FW_HEAD{.288f, .900f}, FW_BILL{.432f, .905f}, FW_TAIL{-.270f, .630f};
static Kind makeFowl(bool hen) {
  Kind K; Species& S = K.S; Sculpt Sk; vector<Part> parts;
  Sk.L.push_back(sideLoft({ {-.345f, .655f, -.345f, .605f, .020f}, {-.290f, .692f, -.270f, .540f, .062f}, {-.190f, .692f, -.160f, .430f, .108f}, {-.060f, .674f, -.030f, .362f, .134f}, {.080f, .678f, .090f, .340f, .138f}, {.190f, .695f, .220f, .372f, .120f}, {.265f, .690f, .305f, .445f, .088f}, {.310f, .660f, .338f, .535f, .050f} }, Q_BODY, .05f, -1, {{B_BODY, 0, 0}}));
  Sk.L.push_back(sideLoft({ {.090f, .690f, .290f, .470f, .096f}, {.165f, .750f, .322f, .580f, .078f}, {.212f, .830f, .328f, .695f, .056f}, {.236f, .905f, .326f, .795f, .043f}, {.248f, .955f, .326f, .870f, .038f} }, Q_NECK, .08f, -1, {{B_BODY, 0, 0}, {B_N1, .7f, .5f}, {B_N2, 1.8f, .6f}, {B_N3, 2.9f, .6f}}));
  Sk.L.push_back(sideLoft({ {.232f, .948f, .232f, .898f, .026f}, {.262f, .978f, .262f, .876f, .038f}, {.302f, .980f, .298f, .876f, .038f}, {.342f, .958f, .338f, .892f, .027f}, {.364f, .940f, .360f, .908f, .016f} }, Q_HEAD, .02f, -1, {{B_N3, 0, 0}, {B_HEAD, .3f, .4f}}));
  for (bool f : {false, true}) Sk.L.push_back(tube({ {{.030f, .500f, .066f}, .085f, .050f}, {{.022f, .410f, .072f}, .058f, .042f}, {{-.008f, .325f, .070f}, .030f, .026f}, {{-.030f, .272f, .068f}, .0165f, .0155f} }, {1, 0, 0}, Q_THIGH, .03f, 1, {{f ? B_LF : B_LN, 0, 0}}, f));
  // the scaly shanks, a spur on the cock's, and the toes: three ahead, one behind
  for (int f = 0; f < 2; f++) { int b = f ? B_LF : B_LN; vector<Loft> L, T; L.push_back(tube({ {{-.034f, .285f, .068f}, .0150f, .0140f}, {{-.030f, .245f, .068f}, .0150f, .0145f}, {{-.006f, .140f, .068f}, .0120f, .0120f}, {{.026f, .030f, .068f}, .0145f, .0145f} }, {1, 0, 0}, Q_LEG, 0, 1, {}, f)); if (!hen) L.push_back(tube({ {{-.012f, .110f, .060f}, .007f, .007f}, {{-.046f, .118f, .052f}, .002f, .002f} }, {0, 1, 0}, Q_LEG, 0, 1, {}, f));
    for (auto& t : {V3{.155f, 0, .072f}, V3{.120f, 0, .130f}, V3{.125f, 0, .012f}, V3{-.045f, 0, .056f}}) { V3 a{.028f, .020f, .068f}, e{t.x, .004f, t.z}; T.push_back(tube({ {a, .0135f, .0135f}, {lerp(a, e, .5f) + V3{0, .005f, 0}, .0105f, .0100f}, {lerp(a, e, .85f) + V3{0, .003f, 0}, .0085f, .0080f}, {e, .002f, .002f} }, {0, 1, 0}, Q_LEG, 0, 1, {}, f)); }
    parts.push_back(mk(L, b + 1, 6, Q_LEG, .0040f)); parts.push_back(mk(T, b + 2, 6, Q_LEG, .0040f)); }
  // the bill, comb and wattles
  parts.push_back(mk({tube({ {{.348f, .930f, 0}, .0200f, .0160f}, {{.385f, .928f, 0}, .0155f, .0115f}, {{.418f, .916f, 0}, .0085f, .0065f}, {{.432f, .902f, 0}, .002f, .002f} }, {0, 1, 0}, Q_BILL, 0, 1, {}), tube({ {{.345f, .910f, 0}, .0110f, .0120f}, {{.385f, .906f, 0}, .0070f, .0080f}, {{.412f, .902f, 0}, .002f, .002f} }, {0, 1, 0}, Q_BILL, 0, 1, {})}, B_HEAD, 4, Q_BILL, .0030f));
  { vector<Loft> C; float h = hen ? .12f : 1.f; C.push_back(sideLoft({ {.352f, .965f, .352f, .935f, .008f}, {.320f, .972f + .036f * h, .322f, .955f, .011f}, {.280f, .976f + .052f * h, .285f, .960f, .011f}, {.235f, .970f + .050f * h, .245f, .945f, .009f}, {.205f, .965f + .020f * h, .212f, .950f + .010f * h, .005f} }, Q_COMB, .01f, 1, {}));
    for (int i = 0; i < 5; i++) { float x = .342f - i * .030f, len = (.030f + .030f * std::sin((i + .8f) / 5.2f * PI)) * h; C.push_back(tube({ {{x, .980f + .022f * h, 0}, .0165f, .0095f}, {{x - .008f, .992f + len * .6f, 0}, .0120f, .0075f}, {{x - .020f, .994f + len * 1.2f, 0}, .004f, .003f} }, {1, 0, 0}, Q_COMB, .01f, 1, {})); }
    for (bool f : {false, true}) C.push_back(tube({ {{.338f, .902f, .018f}, .0120f, .0070f}, {{.340f, .902f - .035f * (hen ? .6f : 1), .022f}, .0180f * (hen ? .6f : 1), .0075f}, {{.336f, .902f - .068f * (hen ? .6f : 1), .022f}, .0140f * (hen ? .6f : 1), .0065f}, {{.332f, .902f - .084f * (hen ? .6f : 1), .021f}, .004f, .003f} }, {1, 0, 0}, Q_COMB, .004f, 1, {}, f));
    parts.push_back(mk(C, B_HEAD, 5, Q_COMB, .0030f)); }
  { auto eye = [&](bool f) { return tube({ {{.311f, .940f, .0355f}, .0105f, .0070f}, {{.315f, .940f, .0350f}, .0105f, .0070f} }, {0, 1, 0}, Q_EYE, 0, 1, {}, f, 2); }; parts.push_back(mk({eye(false), eye(true)}, B_HEAD, 3, Q_EYE, .0022f)); }
  // the shut wings along the flanks
  for (bool f : {false, true}) parts.push_back(mk({sideLoft({ {.205f, .640f, .200f, .560f, .018f, .108f}, {.150f, .672f, .130f, .490f, .030f, .122f}, {.040f, .668f, .020f, .450f, .034f, .132f}, {-.080f, .646f, -.100f, .462f, .030f, .124f}, {-.200f, .618f, -.215f, .500f, .022f, .098f}, {-.310f, .588f, -.315f, .530f, .012f, .068f}, {-.365f, .562f, -.365f, .545f, .004f, .052f} }, Q_WING, 0, -1, {}, f)}, B_BODY, 0, Q_WING, .0050f));
  // the tail: the cock's long arching sickles over a fan of shorter ones; the hen's a plain fan held up
  { vector<Loft> T; auto plume = [&](vector<V3> c, float w, float z, bool f) { vector<Tc> t; int n = (int)c.size(); for (int i = 0; i < n; i++) { float u = i / float(n - 1), k = std::pow(std::sin(PI * clampf(.16f + .80f * u, 0, 1)), .6f); t.push_back({{c[i].x, c[i].y, z * (.35f + .65f * std::sin(u * PI * .8f)) + .004f}, max(.003f, w * k), .0050f}); } T.push_back(tube(t, {.5f, .8f, 0}, Q_TAIL, 0, 1, {}, f, 5)); };
    for (bool f : {false, true}) {
      if (hen) { for (int i = 0; i < 5; i++) { float a = 2.02f + i * .135f, l = .285f - i * .012f; V3 o{-.265f, .640f - i * .012f, 0}; V3 d{std::cos(a), std::sin(a), 0}; plume({o, o + d * (l * .5f), o + d * l + V3{-.012f, -.004f, 0}}, .032f, .014f + .010f * i, f); } }
      else { const float R[7][4] = {{.58f, .34f, .30f, .019f}, {.53f, .30f, .20f, .020f}, {.47f, .26f, .13f, .021f}, {.40f, .22f, .06f, .022f}, {.35f, .16f, .00f, .022f}, {.31f, .10f, -.05f, .021f}, {.27f, .05f, -.10f, .019f}}; // how far back, how high it arches, how far it falls again, half width
        for (int i = 0; i < 7; i++) { float bx = R[i][0] * (f ? .93f : 1), up = R[i][1] * (f ? 1.06f : 1), dn = R[i][2]; V3 o{-.270f, .655f - i * .008f, 0}; plume({o, o + V3{-bx * .22f, up * .72f, 0}, o + V3{-bx * .52f, up, 0}, o + V3{-bx * .82f, up * .86f - dn * .35f, 0}, o + V3{-bx, up * .62f - dn, 0}}, R[i][3] * 1.15f, .020f + .011f * i, f); } } }
    parts.push_back(mk(T, B_TAIL, 0, Q_TAIL, .0038f)); }
  S.m = skinLofts(Sk, parts, B_NUM, {-.5f, -.02f, -.22f}, {.5f, 1.1f, .22f}, .0050f); S.nb = B_NUM;
  struct Pal { V3 breast, belly, hackT, hackB, saddle, saddleT, shoulder, bay, bar, prim, tail, tailG, skin, leg; } P;
  if (!hen) P = {hex(0x1a2420), hex(0x1b1a18), hex(0xb8501c), hex(0xcf8a30), hex(0x8a2c16), hex(0xc07428), hex(0x6e1a12), hex(0x8e4a20), hex(0x12302c), hex(0x33201a), hex(0x0c1f1a), hex(0x1a5540), hex(0xa82018), hex(0x8f8468)};
  else P = {hex(0x784c32), hex(0x66503a), hex(0x80552e), hex(0x8a663c), hex(0x50372a), hex(0x755436), hex(0x4e3526), hex(0x5a3f2c), hex(0x453020), hex(0x33241a), hex(0x35271e), hex(0x54402e), hex(0xb0483a), hex(0x8a8070)};
  auto coat = [P, hen](V3 p, V3 n, int prim, float t, float r1) {
    float nz = fbm(p * 11.f), fine = vnoise(p * 46.f); V3 c = P.breast; (void)n;
    if (prim == Q_BODY) { float s = sst(.14f, -.10f, p.x + nz * .06f) * sst(.50f, .62f, p.y + nz * .04f); c = lerp(P.breast, P.belly, sst(.10f, -.15f, p.x)); c = lerp(c, lerp(P.shoulder, P.saddle, sst(.06f, -.10f, p.x)), sst(.52f, .62f, p.y + nz * .04f)); c = lerp(c, P.saddleT, s * (.25f + .6f * sst(.3f, .9f, r1))); if (!hen) c = lerp(c, hex(0x1f5a48), .35f * sst(.2f, .7f, fine) * sst(.55f, .45f, p.y)); }
    if (prim == Q_NECK || prim == Q_HEAD) { c = lerp(P.hackB, P.hackT, sst(.66f, .88f, p.y + nz * .05f)); c = lerp(c, P.breast, sst(.66f, .54f, p.y + nz * .05f) * sst(.17f, .27f, p.x)); if (r1 < .22f) c = lerp(c, hen ? P.prim : P.shoulder, .7f); }
    if (prim == Q_THIGH) c = lerp(P.belly, P.breast, .4f);
    if (prim == Q_TAIL) { float s = .5f + .5f * std::sin(p.x * 52 + p.y * 38 + 4 * nz); c = lerp(P.tail, P.tailG, clampf(.18f + .62f * s * sst(.0f, .8f, t) + .25f * fine, 0, 1)); if (!hen && t < .5f) c = lerp(c, P.saddle, .5f); }
    if (prim == Q_WING) { float u = p.x - (p.y - .56f) * .35f; c = lerp(P.bar, P.shoulder, sst(.505f, .545f, p.y + .10f * (p.x) + nz * .02f)); if (u < -.03f) c = lerp(c, lerp(P.bay, P.prim, sst(-.20f, -.34f, u)), sst(-.03f, -.06f, u + .01f * fine)); if (hen) c = lerp(c, P.saddleT, .5f * sst(.3f, .7f, .5f + .5f * std::sin(p.x * 95 + p.y * 30 + nz * 5))); }
    if (hen && prim <= Q_THIGH) c = lerp(c, P.prim, .45f * sst(.15f, .55f, vnoise({p.x * 34, p.y * 52, p.z * 34})));
    return c * (.86f + .22f * r1 + .12f * fine + .16f * nz); };
  auto bare = [hen](V3 p) { return sst(hen ? .306f : .282f, hen ? .318f : .296f, p.x) * sst(hen ? .972f : .982f, .955f, p.y); }; // the red skin of the face
  S.surf = [=](int mat, V3 p, V3 n, int prim, float t) { Surf s;
    if (mat == 3) { float d = len(V3{p.x - .3135f, p.y - .940f, 0}); s.col = d < .0062f ? hex(0x080605) : hex(0xc8741e); s.spec = .35f; s.gloss = 60; return s; }
    if (mat == 4) { s.col = lerp(hex(0x5a4a38), hex(0xb89a68), sst(.3f, 2.4f, t)); s.spec = .12f; s.gloss = 24; return s; }
    if (mat == 5) { s.col = P.skin * (.85f + .25f * vnoise(p * 90)); s.spec = .10f; s.gloss = 16; s.wrap = .3f; return s; }
    if (mat == 6) { s.col = P.leg * (.72f + .28f * sst(-.2f, .3f, std::sin(p.y * 420))); s.spec = .08f; s.gloss = 16; return s; }
    if (prim == Q_HEAD && bare(p) > .5f) { s.col = P.skin * (.85f + .25f * vnoise(p * 90)); s.spec = .08f; s.gloss = 14; s.wrap = .3f; return s; }
    s.col = coat(p, n, prim, t, .5f) * .6f; if (prim == Q_TAIL && !hen) { s.spec = .16f; s.gloss = 9; } return s; };
  S.fur = [=](V3 p, V3 n, int prim, float t) { Fur f; f.len = .034f; f.lift = .16f; f.curl = .16f; f.clump = .30f; f.width = 1.1f; f.droop = .3f; (void)n; (void)t;
    if (prim == Q_BODY) { float s = sst(.02f, -.16f, p.x) * sst(.56f, .64f, p.y); f.len = lerp(f.len, hen ? .05f : .125f, s); f.droop = lerp(.3f, 1.5f, s); f.lift = lerp(.16f, .22f, s); f.dens = 1 + 1.6f * s; f.width = 1.2f; }
    if (prim == Q_NECK) { float k = sst(.60f, .74f, p.y + .25f * (.25f - p.x)); f.len = lerp(.040f, hen ? .060f : .115f, k); f.droop = .7f * k; f.lift = .20f; f.dens = 1.6f + k; f.curl = .12f; }
    if (prim == Q_HEAD) { f.len = bare(p) > .4f ? 0 : .030f; f.lift = .14f; f.dens = 1.5f; }
    if (prim == Q_THIGH) { f.len = .030f; f.lift = .2f; } if (prim == Q_TAIL) { f.len = .026f; f.lift = .04f; f.clump = .12f; f.droop = 0; f.curl = .5f; f.dens = .8f; } if (prim == Q_WING) { f.len = .036f; f.lift = .05f; f.clump = .16f; f.droop = .05f; f.dens = 1.1f; }
    return f; };
  S.furCol = [coat](V3 p, V3 n, int prim, float t, float r1, float r2) { return coat(p, n, prim, t, r1) * (.90f + .20f * r2); };
  S.tipK = [hen](V3 p, float r) { return (hen ? 1.15f : p.y > .5f ? 1.35f : 1.1f) + .35f * r; }; S.strands = 60000; S.look.rootDark = .34f; S.look.sunK = 3.3f; S.look.sat = .94f;
  K.W = 1.56f; K.cx = -.14f; K.gy = .58f; return K;
}
static Pose fowlPose(const string& name) { // walk0..5, run0..5, stand, pick (the head coming down), peck, look
  Pose P; P.M.resize(B_NUM); int k = 0; string a = name; size_t i = a.find_first_of("0123456789"); if (i != string::npos) { k = atoi(a.c_str() + i); a = a.substr(0, i); } bool w = a == "walk", r = a == "run", dn = a == "peck" || a == "pick"; float p = k / 6.f; auto J = [](V2 v) { return V3{v.x, v.y, 0}; };
  float pitch = w ? -.03f : r ? -.26f : dn ? (a == "peck" ? -.50f : -.34f) : a == "look" ? .07f : 0, dy = w ? .008f * std::cos(2 * TAU * (p - .1f)) : r ? .020f * std::cos(2 * TAU * (p - .32f)) - .005f : dn ? -.015f : 0;
  P.M[B_BODY] = about(V3{FW_HIP.x, FW_HIP.y + dy, 0}, rotZ(pitch), J(FW_HIP)); auto ch = [&](int b, int par, V2 j, float an) { P.M[b] = mul(P.M[par], about(J(j), rotZ(an), J(j))); };
  auto neck = [&](float a1, float a2, float a3, float headW) { ch(B_N1, B_BODY, FW_N1, a1); ch(B_N2, B_N1, FW_N2, a2); ch(B_N3, B_N2, FW_N3, a3); P.M[B_HEAD] = mul(P.M[B_N3], about(J(FW_HEAD), rotZ(headW - a1 - a2 - a3 - pitch), J(FW_HEAD))); };
  if (w) { float u = 2 * p; u -= std::floor(u); float b = u < .5f ? sst(0, .5f, u) : 1 - (u - .5f) * 2; neck(-.16f - .22f * b, .10f + .26f * b, 0, -.02f); } // (the head thrown forward, then held while the body catches up)
  else if (r) neck(-.42f + .05f * std::sin(2 * TAU * p), .22f, .20f, .02f);
  else if (dn) { float lo = -2.6f, hi = 0, want = a == "peck" ? .012f : .20f; for (int it = 0; it < 30; it++) { float m = (lo + hi) / 2; neck(m * .50f, m * .28f, m * .22f, a == "peck" ? -1.10f : -.75f); if (xf(P.M[B_HEAD], FW_BILL).y > want) hi = m; else lo = m; } }
  else if (a == "look") neck(.10f, -.06f, -.02f, .06f); else neck(0, 0, 0, 0);
  ch(B_TAIL, B_BODY, FW_TAIL, r ? .30f : dn ? .22f : w ? .03f * std::sin(2 * TAU * p) : a == "look" ? -.08f : 0);
  for (int far = 0; far < 2; far++) { float S = r ? 1.10f : .46f, duty = r ? .40f : .60f, lift = r ? .10f : .065f, u = p + (far ? .5f : 0); u -= std::floor(u); float half = S * duty * .5f; V2 toe = FW_TOE; float tp = 0;
    if (w || r) { if (u < duty) { float s = u / duty; toe.x += half * (1 - 2 * s) + .01f; float h = max(0.f, (s - .7f) / .3f); toe.y += .035f * h * h; tp = -.55f * h * h; } else { float s = (u - duty) / (1 - duty), e = s * s * (3 - 2 * s); toe.x += -half + 2 * half * e + .01f; toe.y += lift * std::sin(PI * std::pow(s, .8f)); tp = -1.35f * std::sin(PI * min(1.f, s * 1.05f)); } }
    else { toe.x += far ? -.055f : .030f; }
    V2 hip = xf(P.M[B_BODY], FW_HIP); float l1 = dist(FW_HIP, FW_HOCK), l2 = dist(FW_HOCK, FW_TOE), D = dist(hip, toe); if (D > (l1 + l2) * .995f) { float q = (l1 + l2) * .995f / D; toe = {hip.x + (toe.x - hip.x) * q, hip.y + (toe.y - hip.y) * q}; D = dist(hip, toe); } D = max(D, std::fabs(l1 - l2) + .02f);
    float th = std::acos(clampf((l1 * l1 + D * D - l2 * l2) / (2 * l1 * D), -1, 1)); V2 hk = at(hip, ang(hip, toe) - th, l1); int b = far ? B_LF : B_LN; P.M[b] = seg(FW_HIP, FW_HOCK, hip, hk); P.M[b + 1] = seg(FW_HOCK, FW_TOE, hk, toe); P.M[b + 2] = about({toe.x, toe.y, 0}, rotZ(tp), {FW_TOE.x, FW_TOE.y, 0}); }
  return P;
}
