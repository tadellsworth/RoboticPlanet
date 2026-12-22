// The deer: a stag or a doe. Units: the withers stand 1 high, the ground at y = 0, facing +x.
// A the white-tailed deer, B the red deer (heavier, a shaggy neck, a tall branching rack), C the fallow deer (spotted, broad palms)
#pragma once
#include "hoof.h"
static Kind makeDeer(char opt, bool stag) {
  Kind K; Hoofed& D = K.D; Species& S = K.S; const bool A = opt == 'A', B = opt == 'B', C = opt == 'C';
  D.torso = { {-.515f, .895f, -.515f, .790f, .045f}, {-.475f, .940f, -.465f, .690f, .102f}, {-.395f, .972f, -.360f, .628f, .145f}, {-.275f, .982f, -.240f, .596f, .160f}, {-.130f, .978f, -.110f, .562f, .175f}, {.030f, .975f, .045f, .536f, .183f}, {.170f, .986f, .195f, .528f, .170f}, {.280f, 1.000f, .325f, .562f, .148f}, {.370f, .992f, .430f, .640f, .115f}, {.445f, .960f, .495f, .750f, .075f} };
  D.neck = { {.200f, .985f, .380f, .590f, .118f}, {.310f, 1.018f, .478f, .710f, .112f}, {.405f, 1.082f, .548f, .850f, .092f}, {.495f, 1.172f, .608f, .995f, .074f}, {.572f, 1.270f, .664f, 1.120f, .061f}, {.630f, 1.350f, .712f, 1.225f, .053f} };
  headAxis(D, {.655f, 1.375f}, -.56f, .335f, { {-.08f, .030f, .040f, .035f, 2}, {.08f, .046f, .060f, .052f, 2.1f}, {.26f, .050f, .072f, .058f, 2.2f}, {.44f, .043f, .060f, .046f, 2.2f}, {.64f, .035f, .043f, .034f, 2.3f}, {.82f, .030f, .035f, .030f, 2.4f}, {.94f, .026f, .029f, .029f, 2.4f}, {1.0f, .016f, .018f, .022f, 2.3f} });
  D.fore = { {.325f, .910f, .200f, .890f, .036f, .078f}, {.400f, .795f, .180f, .785f, .055f, .096f}, {.425f, .695f, .185f, .680f, .060f, .100f}, {.370f, .600f, .195f, .602f, .052f, .094f}, {.340f, .530f, .222f, .530f, .0400f, .088f}, {.320f, .455f, .244f, .455f, .0295f, .084f}, {.309f, .385f, .257f, .385f, .0220f, .081f},
    {.310f, .345f, .256f, .342f, .0235f, .080f}, {.299f, .300f, .261f, .300f, .0170f, .079f}, {.295f, .200f, .261f, .200f, .0142f, .078f}, {.301f, .105f, .258f, .097f, .0185f, .078f}, {.312f, .066f, .273f, .058f, .0155f, .079f}, {.330f, .036f, .280f, .032f, .0195f, .080f}, {.350f, -.004f, .286f, -.004f, .0215f, .081f} };
  D.hind = { {-.250f, .905f, -.430f, .895f, .050f, .070f}, {-.195f, .790f, -.530f, .785f, .076f, .092f}, {-.172f, .685f, -.530f, .690f, .070f, .098f}, {-.205f, .595f, -.502f, .605f, .049f, .095f}, {-.295f, .518f, -.488f, .530f, .0335f, .088f}, {-.374f, .450f, -.500f, .470f, .0240f, .083f}, {-.428f, .385f, -.526f, .427f, .0230f, .081f},
    {-.451f, .335f, -.509f, .345f, .0175f, .080f}, {-.445f, .215f, -.483f, .215f, .0145f, .079f}, {-.429f, .108f, -.474f, .100f, .0185f, .079f}, {-.414f, .068f, -.455f, .060f, .0155f, .080f}, {-.392f, .036f, -.447f, .032f, .0195f, .081f}, {-.370f, -.004f, -.440f, -.004f, .0215f, .082f} };
  D.tail = A ? vector<Tc>{ {{-.480f, .920f, 0}, .026f, .030f}, {{-.530f, .880f, 0}, .018f, .034f}, {{-.556f, .810f, 0}, .014f, .036f}, {{-.566f, .735f, 0}, .010f, .028f}, {{-.568f, .680f, 0}, .005f, .012f} } : vector<Tc>{ {{-.480f, .920f, 0}, .026f, .028f}, {{-.528f, .885f, 0}, .018f, .024f}, {{-.550f, .830f, 0}, .014f, .022f}, {{-.558f, .775f, 0}, .010f, .016f}, {{-.560f, .740f, 0}, .005f, .008f} };
  D.jLoinPel = {-.20f, .82f}; D.jLoinChest = {.05f, .82f}; D.jN1 = {.330f, .850f}; D.jN2 = {.435f, .950f}; D.jN3 = {.535f, 1.090f}; D.jHead = {.645f, 1.310f}; D.jT1 = {-.500f, .905f}; D.jT2 = {-.550f, .83f}; D.jT3 = {-.565f, .75f};
  { V2 f[6] = {{.260f, .890f}, {.365f, .700f}, {.235f, .588f}, {.284f, .345f}, {.281f, .100f}, {.344f, .0f}}; std::copy(f, f + 6, D.F); V2 h[5] = {{-.340f, .800f}, {-.215f, .635f}, {-.487f, .418f}, {-.452f, .104f}, {-.376f, .0f}}; std::copy(h, h + 5, D.H); }
  D.bT = {{PEL, 0, 0}, {LOIN, 3.0f, 1.0f}, {CHEST, 5.2f, 1.1f}}; D.bN = {{CHEST, 0, 0}, {N1, .9f, .7f}, {N2, 2.0f, .6f}, {N3, 3.1f, .6f}}; D.bH = {{N3, 0, 0}, {HEAD, .4f, .6f}};
  D.bF = {{0, 0, 0}, {1, 2.0f, .7f}, {2, 3.3f, .7f}, {3, 7.0f, .45f}, {4, 10.0f, .4f}}; D.bHi = {{0, 0, 0}, {1, 3.0f, .9f}, {2, 6.0f, .5f}, {3, 9.0f, .4f}};
  D.bumps = { {{.245f, .840f, .135f}, {.045f, .120f, .06f}, -.35f, .016f}, {{.300f, .790f, .135f}, {.013f, .12f, .06f}, -.35f, -.008f}, {{.220f, .680f, .155f}, {.070f, .070f, .06f}, .2f, .018f}, {{.390f, .710f, .11f}, {.040f, .05f, .05f}, 0, .012f}, {{.120f, .720f, .18f}, {.024f, .14f, .07f}, .15f, -.014f}, {{-.03f, .740f, .18f}, {.12f, .12f, .06f}, 0, .008f},
    {{-.180f, .730f, .18f}, {.036f, .10f, .08f}, .35f, -.022f}, {{-.31f, .800f, .16f}, {.08f, .10f, .06f}, .1f, .018f}, {{-.270f, .915f, .14f}, {.05f, .030f, .05f}, .1f, .007f}, {{-.440f, .690f, .12f}, {.020f, .12f, .05f}, .15f, -.012f}, {{-.215f, .640f, .12f}, {.04f, .04f, .05f}, 0, .010f}, {{.733f, 1.365f, .052f}, {.026f, .018f, .025f}, -.56f, .009f}, {{.735f, 1.275f, .045f}, {.04f, .03f, .03f}, -.56f, .007f}, {{.925f, 1.205f, .026f}, {.010f, .010f, .012f}, 0, -.008f} };
  for (auto& b : D.bumps) b.amp *= 1.3f;
  // the sexes and the kinds: a stag's thick neck, the red deer's heavier forequarters
  float nk = stag ? (B ? 1.30f : A ? 1.18f : 1.16f) : (B ? .98f : .92f); for (size_t i = 0; i < D.neck.size(); i++) { auto& c = D.neck[i]; float mx = (c.tx + c.bx) / 2, my = (c.ty + c.by) / 2, u = i == 0 ? 1.f : lerp(nk, 1.f + (nk - 1) * .45f, (i - 1) / 4.f); c.tx = mx + (c.tx - mx) * lerp(1.f, u, .7f); c.ty = my + (c.ty - my) * lerp(1.f, u, .7f); c.bx = mx + (c.bx - mx) * u; c.by = my + (c.by - my) * u; c.w *= u; }
  if (B) for (auto& c : D.torso) { float u = sst(-.2f, .3f, c.tx); c.by -= .022f * u; c.w *= 1.04f; c.ty += .012f * u; }
  if (C && !stag) for (auto& c : D.torso) c.w *= .97f;
  auto mir = [](vector<Loft>& L, const vector<Tc>& t, V3 ref) { L.push_back(tube(t, ref, P_HORN, .008f, 1, {})); L.push_back(tube(t, ref, P_HORN, .008f, 1, {}, true)); };
  if (stag) { vector<Loft> L; auto tine = [&](V3 a, V3 b, V3 c, float r) { mir(L, {{a, r, r}, {b, r * .8f, r * .8f}, {c, .003f, .003f}}, {0, 0, 1}); };
    if (A) { mir(L, {{{.668f, 1.415f, .032f}, .021f, .021f}, {{.632f, 1.462f, .066f}, .0175f, .0175f}, {{.605f, 1.530f, .125f}, .0165f, .0165f}, {{.635f, 1.600f, .180f}, .0155f, .0155f}, {{.715f, 1.640f, .200f}, .014f, .014f}, {{.800f, 1.655f, .180f}, .0110f, .0110f}, {{.865f, 1.665f, .135f}, .004f, .004f}}, {0, 0, 1});
      tine({.645f, 1.445f, .050f}, {.680f, 1.490f, .050f}, {.700f, 1.530f, .046f}, .0110f); tine({.610f, 1.545f, .135f}, {.622f, 1.640f, .140f}, {.645f, 1.715f, .130f}, .0130f); tine({.675f, 1.625f, .192f}, {.698f, 1.715f, .180f}, {.720f, 1.785f, .165f}, .0120f); tine({.755f, 1.650f, .192f}, {.780f, 1.715f, .180f}, {.800f, 1.762f, .165f}, .0105f); }
    if (B) { mir(L, {{{.668f, 1.415f, .032f}, .024f, .024f}, {{.635f, 1.490f, .070f}, .0195f, .0195f}, {{.585f, 1.600f, .135f}, .0180f, .0180f}, {{.555f, 1.730f, .195f}, .0165f, .0165f}, {{.565f, 1.860f, .225f}, .0150f, .0150f}, {{.600f, 1.970f, .215f}, .0110f, .0110f}, {{.620f, 2.050f, .190f}, .004f, .004f}}, {0, 0, 1});
      tine({.660f, 1.440f, .045f}, {.745f, 1.475f, .070f}, {.805f, 1.555f, .080f}, .0140f); tine({.630f, 1.500f, .075f}, {.700f, 1.555f, .105f}, {.752f, 1.640f, .115f}, .0125f); tine({.565f, 1.680f, .175f}, {.640f, 1.725f, .205f}, {.700f, 1.800f, .205f}, .0130f); tine({.563f, 1.850f, .223f}, {.520f, 1.930f, .235f}, {.500f, 2.010f, .225f}, .0115f); tine({.575f, 1.880f, .222f}, {.650f, 1.930f, .235f}, {.700f, 2.000f, .225f}, .0115f); }
    if (C) { mir(L, {{{.668f, 1.415f, .032f}, .021f, .021f}, {{.630f, 1.490f, .070f}, .0170f, .0170f}, {{.580f, 1.590f, .130f}, .0165f, .0165f}, {{.555f, 1.690f, .180f}, .022f, .012f}, {{.545f, 1.790f, .210f}, .052f, .010f}, {{.540f, 1.880f, .222f}, .066f, .009f}, {{.530f, 1.960f, .222f}, .040f, .006f}, {{.525f, 2.000f, .218f}, .010f, .004f}}, {1, 0, .2f});
      tine({.660f, 1.440f, .045f}, {.735f, 1.480f, .068f}, {.790f, 1.555f, .075f}, .0125f); tine({.575f, 1.610f, .140f}, {.640f, 1.655f, .165f}, {.690f, 1.725f, .165f}, .0115f); for (float k : {0.f, 1.f, 2.f}) tine({.505f - .004f * k, 1.800f + k * .06f, .214f}, {.462f, 1.812f + k * .066f, .222f}, {.430f, 1.835f + k * .078f, .224f}, .0105f); tine({.575f, 1.940f, .220f}, {.590f, 1.990f, .220f}, {.598f, 2.035f, .215f}, .0095f); }
    D.parts.push_back(mk(L, HEAD, 1, P_HORN, .0045f)); }
  { float e = B ? .95f : A ? 1.05f : 1.f; vector<Tc> er = {{{.640f, 1.395f, .036f}, .020f, .016f}, {{.622f, 1.422f, .070f}, .034f * e, .012f}, {{.592f, 1.452f, .115f}, .037f * e, .009f}, {{.562f, 1.474f, .155f}, .020f * e, .006f}, {{.546f, 1.484f, .176f}, .004f, .003f}};
    D.parts.push_back(mk({tube(er, {.9f, .7f, 0}, P_EAR, 0, 1, {}), tube(er, {.9f, .7f, 0}, P_EAR, 0, 1, {}, true)}, HEAD, 0, P_EAR, .0045f));
    auto eye = [&](bool f) { return tube({{{.737f, 1.342f, .052f}, .0135f, .012f}, {{.743f, 1.338f, .051f}, .0135f, .012f}}, {0, 1, 0}, P_EYE, 0, 1, {}, f, 2); }; D.parts.push_back(mk({eye(false), eye(true)}, HEAD, 3, P_EYE, .003f)); }
  D.walk = {.98f, .63f, .63f, .095f, .080f, 1.2f, .00f, .035f, .008f, .006f, 0}; D.run = {2.5f, .24f, .24f, .22f, .20f, 1.9f, .03f, .06f, .055f, .085f, .24f};
  D.walkNeck = -.16f; D.runNeck = -.34f; D.runHead = .02f; D.standNeck = 0; D.grazeHead = -.80f; D.noseR = .03f; D.alertNeck = .16f; D.alertHead = .04f; D.hunch = .05f; D.tailWalk = 0; D.tailRun = A ? -1.9f : -.6f;
  S.m = buildHoof(D); S.nb = NBONE;
  struct Pal { V3 back, side, low, belly, leg, face, dark, tail, antler; } P;
  if (A) P = {hex(0x5f412b), hex(0x8a6243), hex(0xa27a56), hex(0xe9dfd0), hex(0x86644a), hex(0x755440), hex(0x2a1e17), hex(0x5a3e2a), hex(0x937c60)};
  else if (B) P = {hex(0x5c4433), hex(0x70523c), hex(0x5e4636), hex(0xa68e72), hex(0x4c392d), hex(0x5f4838), hex(0x231a16), hex(0xb08a5a), hex(0x6a5440)};
  else P = {hex(0x5c3924), hex(0x8f5c36), hex(0xa57247), hex(0xe9decc), hex(0x9a7452), hex(0x845c3e), hex(0x1e1512), hex(0x231813), hex(0x8f7860)};
  auto face = [](V3 p) { return ((p.x - .655f) * std::cos(-.56f) + (p.y - 1.375f) * std::sin(-.56f)) / .335f; };
  auto jaw = [](V3 p) { return -(-(p.x - .655f) * std::sin(-.56f) + (p.y - 1.375f) * std::cos(-.56f)); }; // towards the jaw side
  auto coat = [P, face, jaw, A, B, C, stag](V3 p, V3 n, int prim, float t, float r1) {
    float nz = fbm(p * 7.f), fine = vnoise(p * 34.f); float sy = p.y; V3 c = lerp(P.side, P.back, sst(.84f, .97f, sy + nz * .06f)); c = lerp(c, P.low, sst(.74f, .62f, sy + nz * .05f) * .8f);
    bool leg = prim >= P_FN && prim <= P_HF; float body = leg ? 0.f : 1.f;
    // the pale belly, inside of the legs, throat, rump
    if (prim == P_TORSO) c = lerp(c, P.belly, sst(-.35f, -.80f, n.y + .10f * nz) * sst(.36f, .22f, p.x));
    if (leg) { c = lerp(c, P.leg, sst(.62f, .48f, p.y)); float in = p.z > 0 ? -n.z : n.z; c = lerp(c, P.belly, sst(.35f, .8f, in) * sst(.34f, .55f, p.y) * .85f); if (B) c = lerp(c, P.dark, sst(.5f, .3f, p.y) * .35f); }
    if (prim == P_NECK) { if (A) { float f = sst(1.10f, 1.18f, p.y) * sst(.25f, .6f, n.x - n.y * .5f); c = lerp(c, P.belly, f * .9f); } if (C) c = lerp(c, P.belly, sst(.55f, .95f, n.x - n.y * .5f) * .5f); if (B) c = lerp(c, P.dark, (stag ? .55f : .2f) * sst(.95f, .75f, p.y + nz * .05f)); }
    if (prim != P_HEAD && prim != P_TAIL && prim != P_NECK) { // the rump patch round the tail: small on the white-tail, buff on the red deer, black-edged on the fallow
      float ex = (p.x + .535f) / (A ? .042f : .105f), ey = (p.y - (A ? .775f : .800f)) / (A ? .12f : .135f), e = std::sqrt(ex * ex + ey * ey) + .22f * nz + .06f * fine; V3 rc = B ? hex(0xb8986c) : P.belly; if (C) c = lerp(c, P.dark, gauss(e - 1.02f, .14f) * sst(.66f, .76f, p.y) * .8f); c = lerp(c, rc, sst(1.06f, .86f, e)); }
    if (C && prim != P_NECK && prim != P_HEAD && prim != P_EAR && prim != P_TAIL) { // rows of white spots, a pale line low on the flank, a dark line down the spine
      float u = p.x * 16.f + .5f * vnoise(p * 9.f), v = p.y * 17.f + .5f * vnoise(p * 9.f + V3{5, 5, 5}); int iu = (int)std::floor(u), iv = (int)std::floor(v); float s = 0; for (int a = -1; a <= 1; a++) for (int b = -1; b <= 1; b++) { float cx = iu + a + .5f + .55f * (hash3(iu + a, iv + b, 3) - .5f) + .5f * ((iv + b) & 1), cy = iv + b + .5f + .4f * (hash3(iu + a, iv + b, 9) - .5f), rr = .13f + .15f * hash3(iu + a, iv + b, 5); float d = std::hypot(u - cx, (v - cy) * .9f); s = max(s, sst(rr + .12f, rr - .06f, d)); }
      float w = sst(.655f, .70f, p.y) * sst(.985f, .95f, p.y) * sst(-.44f, -.38f, p.x) * sst(.34f, .24f, p.x) * (leg ? sst(.66f, .72f, p.y) : 1); c = lerp(c, P.belly, s * w * .80f); c = lerp(c, P.belly, gauss(p.y - (.645f + .02f * std::sin(p.x * 5)), .011f) * sst(-.25f, -.18f, p.x) * sst(.20f, .1f, p.x) * (leg ? 0.f : .8f)); }
    if (prim == P_TORSO && !A) c = lerp(c, P.dark, std::exp(-p.z * p.z / (.020f * .020f)) * sst(.90f, .95f, p.y) * (C ? .85f : .5f)); if (prim == P_TAIL) { c = A ? (n.x < .25f ? lerp(P.tail, P.belly, sst(.55f, .9f, std::fabs(n.z))) : P.belly) : C ? lerp(P.dark, P.belly, sst(.6f, .95f, std::fabs(n.z)) * .8f) : P.tail; }
    if (prim == P_HEAD) { float f = face(p), j = jaw(p); c = lerp(c, P.face, sst(-.05f, .15f, f)); c = lerp(c, P.dark, sst(.0f, -.045f, j) * sst(.95f, .4f, f) * (A ? .30f : .35f)); c = lerp(c, P.belly, sst(.028f, .050f, j) * (B ? .4f : .9f)); // chin and throat
      if (A) { c = lerp(c, P.belly, gauss(f - .86f, .035f) * .75f); float ex = p.x - .740f, ey = p.y - 1.340f, er = std::sqrt(ex * ex + ey * ey); c = lerp(c, P.belly, gauss(er - .018f, .005f) * .15f); } }
    if (prim == P_EAR) { c = n.x > .2f ? lerp(P.belly, P.face, .3f) : P.side * .8f; c = lerp(c, P.dark, sst(3.0f, 3.9f, t) * .8f); }
    return c * (.93f + .10f * r1 + .06f * fine + .14f * nz); };
  S.surf = [coat, P, face](int mat, V3 p, V3 n, int prim, float t) { Surf s;
    if (mat == 1) { s.col = P.antler * (.72f + .35f * vnoise(p * 60) + .35f * sst(1.60f, 1.9f, p.y)); s.spec = .10f; s.gloss = 18; return s; }
    if (mat == 3) { s.col = hex(0x0e0a08); s.spec = .35f; s.gloss = 60; return s; }
    if (p.y < .036f && prim >= P_FN && prim <= P_HF) { s.col = hex(0x1b1512); s.spec = .10f; s.gloss = 20; return s; }
    if (prim == P_HEAD && face(p) > .925f) { s.col = hex(0x171213); s.spec = .12f; s.gloss = 18; return s; }
    s.col = coat(p, n, prim, t, .5f) * .6f; return s; };
  S.fur = [face, A, B, stag](V3 p, V3 n, int prim, float t) { Fur f; f.len = .0110f; f.lift = .18f; f.curl = .18f; f.clump = .14f; f.width = .8f; bool leg = prim >= P_FN && prim <= P_HF; if (B) { f.len = .015f; f.clump = .22f; }
    if (leg) { f.len = lerp(.007f, f.len, sst(.45f, .68f, p.y)); f.lift = .12f; if (p.y < .038f) f.len = 0; }
    if (prim == P_HEAD) { f.len = face(p) > .925f ? 0 : .007f; f.lift = .12f; } if (prim == P_EAR) { f.len = .010f; f.lift = .1f; }
    if (B && (prim == P_NECK || prim == P_TORSO) && p.x > .28f) { float m = (stag ? 1.f : .35f) * sst(.28f, .42f, p.x) * sst(1.32f, 1.18f, p.y) * sst(.55f, .90f, p.y) * lerp(.45f, 1.f, sst(-.2f, .5f, n.x - n.y * .4f)); f.len = lerp(f.len, .085f, m); f.lift = lerp(f.lift, .40f, m); f.droop = 1.2f * m; f.curl = lerp(f.curl, .45f, m); f.clump = lerp(f.clump, .5f, m); f.dens = 1 + m; f.width = lerp(.8f, 1.05f, m); }
    if (prim == P_TAIL) { f.len = A ? .055f : .035f; f.lift = .16f; f.dens = 3; }
    { float dx = p.x - .740f, dy = p.y - 1.340f; if (prim == P_HEAD && dx * dx + dy * dy < .00035f) f.len = 0; }
    return f; };
  S.furCol = [coat](V3 p, V3 n, int prim, float t, float r1, float r2) { return coat(p, n, prim, t, r1) * (.95f + .10f * r2); };
  S.tipK = [](V3, float r) { return 1.05f + .30f * r; }; S.strands = 120000;
  K.W = 2.30f; K.cx = .17f; K.gy = .92f; return K;
}
