// The wild boar. Units: the withers stand about 1 high (in the bristles), the ground at y = 0, facing +x.
// A high narrow shoulder over light quarters, a long wedge of a head carried low, short thin legs, a crest of bristles.
#pragma once
#include "hoof.h"
static Kind makeBoar(char) {
  Kind K; Hoofed& D = K.D; Species& S = K.S; const V2 HO{.655f, .735f}; const float HA = -.54f, HL = .455f; // the head: crown, angle, length
  D.torso = { {-.690f, .700f, -.690f, .610f, .050f}, {-.650f, .775f, -.640f, .525f, .115f}, {-.550f, .830f, -.520f, .462f, .158f}, {-.400f, .862f, -.360f, .420f, .176f}, {-.220f, .890f, -.190f, .388f, .190f}, {-.040f, .922f, -.020f, .368f, .198f},
    {.100f, .948f, .130f, .366f, .196f}, {.220f, .955f, .270f, .385f, .186f}, {.340f, .935f, .400f, .430f, .168f}, {.440f, .895f, .500f, .500f, .138f}, {.530f, .840f, .580f, .575f, .095f} };
  D.neck = { {.260f, .935f, .390f, .430f, .160f}, {.400f, .910f, .510f, .470f, .148f}, {.520f, .870f, .610f, .510f, .130f}, {.620f, .830f, .680f, .545f, .112f} };
  headAxis(D, HO, HA, HL, { {-.10f, .080f, .110f, .085f, 2}, {.06f, .096f, .142f, .108f, 2.1f}, {.22f, .088f, .146f, .108f, 2.2f}, {.38f, .074f, .130f, .088f, 2.2f}, {.55f, .063f, .100f, .066f, 2.3f}, {.72f, .057f, .079f, .055f, 2.4f}, {.87f, .054f, .064f, .050f, 2.5f}, {.955f, .057f, .056f, .052f, 2.8f}, {1.0f, .050f, .042f, .046f, 3.0f} });
  D.fore = { {.280f, .860f, .110f, .840f, .048f, .085f}, {.390f, .700f, .085f, .680f, .072f, .112f}, {.400f, .570f, .095f, .555f, .072f, .116f}, {.345f, .465f, .130f, .465f, .060f, .110f}, {.315f, .390f, .168f, .390f, .046f, .104f}, {.297f, .328f, .190f, .328f, .0350f, .100f}, {.287f, .286f, .203f, .286f, .0295f, .098f},
    {.288f, .254f, .204f, .250f, .0300f, .097f}, {.277f, .210f, .212f, .210f, .0235f, .096f}, {.274f, .145f, .216f, .145f, .0210f, .096f}, {.280f, .088f, .212f, .080f, .0250f, .096f}, {.290f, .056f, .224f, .050f, .0225f, .097f}, {.308f, .032f, .226f, .028f, .0270f, .098f}, {.326f, -.004f, .230f, -.004f, .0300f, .099f} };
  D.hind = { {-.390f, .740f, -.590f, .710f, .055f, .078f}, {-.340f, .640f, -.668f, .630f, .082f, .096f}, {-.318f, .530f, -.665f, .530f, .076f, .106f}, {-.350f, .445f, -.630f, .452f, .056f, .104f}, {-.424f, .385f, -.606f, .396f, .0400f, .099f}, {-.486f, .334f, -.606f, .354f, .0300f, .096f}, {-.522f, .288f, -.622f, .318f, .0290f, .096f},
    {-.540f, .238f, -.602f, .244f, .0225f, .096f}, {-.535f, .155f, -.580f, .155f, .0200f, .096f}, {-.522f, .086f, -.574f, .079f, .0250f, .096f}, {-.507f, .054f, -.554f, .048f, .0225f, .097f}, {-.486f, .032f, -.550f, .028f, .0270f, .098f}, {-.464f, -.004f, -.546f, -.004f, .0295f, .099f} };
  D.tail = { {{-.665f, .740f, 0}, .026f, .026f}, {{-.712f, .690f, 0}, .016f, .017f}, {{-.735f, .610f, 0}, .012f, .013f}, {{-.742f, .525f, 0}, .010f, .011f}, {{-.742f, .450f, 0}, .008f, .009f} };
  D.jLoinPel = {-.32f, .66f}; D.jLoinChest = {-.03f, .66f}; D.jN1 = {.38f, .68f}; D.jN2 = {.49f, .695f}; D.jN3 = {.58f, .695f}; D.jHead = {.645f, .695f}; D.jT1 = {-.680f, .720f}; D.jT2 = {-.728f, .63f}; D.jT3 = {-.742f, .53f};
  { V2 f[6] = {{.195f, .850f}, {.325f, .575f}, {.180f, .452f}, {.249f, .252f}, {.248f, .084f}, {.318f, .0f}}; std::copy(f, f + 6, D.F); V2 h[5] = {{-.490f, .665f}, {-.372f, .488f}, {-.582f, .306f}, {-.549f, .082f}, {-.472f, .0f}}; std::copy(h, h + 5, D.H); }
  D.bT = {{PEL, 0, 0}, {LOIN, 3.0f, 1.0f}, {CHEST, 5.2f, 1.1f}}; D.bN = {{CHEST, 0, 0}, {N1, .8f, .6f}, {N2, 1.7f, .5f}, {N3, 2.4f, .5f}}; D.bH = {{N3, 0, 0}, {HEAD, .5f, .6f}};
  D.bF = {{0, 0, 0}, {1, 2.0f, .7f}, {2, 3.3f, .7f}, {3, 7.0f, .45f}, {4, 10.0f, .4f}}; D.bHi = {{0, 0, 0}, {1, 3.0f, .9f}, {2, 6.0f, .5f}, {3, 9.0f, .4f}};
  auto hp = [=](float t, float n) { return V2{HO.x + std::cos(HA) * HL * t - std::sin(HA) * n, HO.y + std::sin(HA) * HL * t + std::cos(HA) * n}; }; // along the head, and up from its axis
  const V2 ey = hp(.37f, .036f), ck = hp(.24f, -.060f), mo = hp(.72f, -.034f);
  D.bumps = { {{.215f, .700f, .175f}, {.10f, .16f, .06f}, -.3f, .020f}, {{.030f, .610f, .19f}, {.03f, .16f, .08f}, .15f, -.014f}, {{-.16f, .580f, .19f}, {.13f, .13f, .06f}, 0, .010f}, {{-.315f, .580f, .19f}, {.055f, .11f, .08f}, .35f, -.020f}, {{-.470f, .630f, .17f}, {.09f, .11f, .06f}, .1f, .020f},
    {{ck.x, ck.y, .095f}, {.060f, .055f, .04f}, 0, .014f}, {{ey.x, ey.y + .012f, .080f}, {.036f, .018f, .03f}, HA, .010f}, {{ey.x + .035f, ey.y - .05f, .075f}, {.05f, .022f, .03f}, HA, -.008f}, {{mo.x, mo.y + .01f, .050f}, {.030f, .020f, .02f}, 0, .009f} };
  { vector<Tc> tk = {{{mo.x - .012f, mo.y - .012f, .044f}, .0125f, .0110f}, {{mo.x + .002f, mo.y + .014f, .066f}, .0115f, .0100f}, {{mo.x + .006f, mo.y + .048f, .078f}, .0085f, .0075f}, {{mo.x - .006f, mo.y + .078f, .076f}, .0025f, .0025f}};
    D.parts.push_back(mk({tube(tk, {1, 0, 0}, P_HORN, 0, 1, {}), tube(tk, {1, 0, 0}, P_HORN, 0, 1, {}, true)}, HEAD, 1, P_HORN, .0032f));
    vector<Tc> er = {{{.655f, .805f, .062f}, .034f, .016f}, {{.648f, .850f, .088f}, .046f, .012f}, {{.630f, .905f, .112f}, .036f, .009f}, {{.606f, .958f, .124f}, .005f, .003f}};
    D.parts.push_back(mk({tube(er, {1, .1f, 0}, P_EAR, 0, 1, {}), tube(er, {1, .1f, 0}, P_EAR, 0, 1, {}, true)}, HEAD, 0, P_EAR, .005f));
    auto eye = [&](bool f) { return tube({{{ey.x - .004f, ey.y, .083f}, .0125f, .012f}, {{ey.x + .004f, ey.y - .002f, .082f}, .0125f, .012f}}, {0, 1, 0}, P_EYE, 0, 1, {}, f, 2); }; D.parts.push_back(mk({eye(false), eye(true)}, HEAD, 3, P_EYE, .0032f)); }
  D.walk = {.78f, .65f, .65f, .065f, .055f, 1.0f, .00f, .035f, .007f, .006f, 0}; D.run = {1.90f, .28f, .28f, .14f, .14f, 1.6f, .02f, .05f, .038f, .085f, .18f};
  D.walkNeck = -.10f; D.standNeck = -.05f; D.standHead = .02f; D.runNeck = .02f; D.runHead = .14f; D.grazeHead = -.52f; D.noseR = .030f; D.hunch = .03f; D.alertNeck = .16f; D.alertHead = .14f; D.tailWalk = .02f; D.tailRun = -.55f;
  S.m = buildHoof(D); S.nb = NBONE;
  const V3 back = hex(0x2f2722), side = hex(0x43372d), low = hex(0x2e2621), dark = hex(0x191412), face = hex(0x3d332b), grizzle = hex(0x7c6b57);
  auto along = [=](V3 p) { return ((p.x - HO.x) * std::cos(HA) + (p.y - HO.y) * std::sin(HA)) / HL; };
  auto over = [=](V3 p) { return -(p.x - HO.x) * std::sin(HA) + (p.y - HO.y) * std::cos(HA); };
  vector<V2> ridge; for (auto& c : D.torso) if (c.tx < .30f) ridge.push_back({c.tx, c.ty}); for (auto& c : D.neck) if (c.tx > .30f) ridge.push_back({c.tx, c.ty});
  auto crest = [ridge](V3 p) { size_t i = 1; while (i + 1 < ridge.size() && ridge[i].x < p.x) i++; float top = lerp(ridge[i - 1].y, ridge[i].y, clampf((p.x - ridge[i - 1].x) / (ridge[i].x - ridge[i - 1].x), 0, 1)); return std::exp(-p.z * p.z / (.050f * .050f)) * sst(top - .11f, top - .05f, p.y) * sst(-.68f, .12f, p.x) * lerp(1.f, .55f, sst(.40f, .60f, p.x)); }; // the bristles down the spine
  auto coat = [=](V3 p, V3 n, int prim, float t, float r1) {
    float nz = fbm(p * 7.f), fine = vnoise(p * 34.f); V3 c = lerp(side, back, sst(.66f, .86f, p.y + nz * .10f)); c = lerp(c, low, sst(.54f, .42f, p.y + nz * .05f));
    c = lerp(c, dark, crest(p) * .75f); if (prim >= P_FN && prim <= P_HF) c = lerp(c, dark, sst(.50f, .28f, p.y + nz * .05f) * .92f);
    if (prim == P_TAIL) c = lerp(c, dark, sst(1.0f, 3.f, t)); if (prim == P_EAR) c = lerp(dark, face, .35f);
    if (prim == P_HEAD) { float a = along(p), o = over(p); c = lerp(c, face, sst(-.05f, .15f, a)); c = lerp(c, dark, sst(.52f, .86f, a) * .80f); c = lerp(c, grizzle, gauss(a - .34f, .17f) * sst(.0f, -.07f, o) * .38f); c = lerp(c, dark, gauss(len(V3{p.x - ey.x, p.y - ey.y, 0}), .034f) * .6f); }
    if (r1 > .86f && prim <= P_HEAD) c = lerp(c, grizzle, .55f * sst(.35f, .55f, p.y)); // (pale-tipped bristles through the dark coat)
    return c * (.88f + .18f * r1 + .10f * fine + .22f * nz); };
  S.surf = [=](int mat, V3 p, V3 n, int prim, float t) { Surf s;
    if (mat == 1) { s.col = lerp(hex(0xb8a98c), hex(0xe8dfc8), sst(.5f, 2.2f, t)); s.spec = .18f; s.gloss = 30; return s; }
    if (mat == 3) { s.col = hex(0x0f0a07); s.spec = .35f; s.gloss = 60; return s; }
    if (p.y < .034f && prim >= P_FN && prim <= P_HF) { s.col = hex(0x15110f); s.spec = .10f; s.gloss = 20; return s; }
    if (prim == P_HEAD && along(p) > .935f) { float ns = gauss(len(V3{0, over(p) - .006f, std::fabs(p.z) - .020f}), .013f); s.col = hex(0x382a28) * (1 - .88f * ns); s.spec = .09f; s.gloss = 16; return s; }
    s.col = coat(p, n, prim, t, .5f) * .5f; return s; };
  S.fur = [=](V3 p, V3 n, int prim, float t) { Fur f; f.len = .038f; f.lift = .24f; f.curl = .22f; f.clump = .36f; f.width = .95f; f.droop = .25f; bool leg = prim >= P_FN && prim <= P_HF; float k = crest(p);
    if (prim <= P_NECK) { f.len = lerp(f.len, .105f, k); f.lift = lerp(f.lift, 1.0f, k); f.dens = 1 + 1.6f * k; f.clump = lerp(f.clump, .24f, k); f.droop = lerp(.25f, .1f, k); if (n.y < -.3f) { f.len = .045f; f.droop = 1.f; } }
    if (leg) { f.len = lerp(.011f, f.len, sst(.30f, .58f, p.y)); f.lift = .16f; if (p.y < .035f) f.len = 0; }
    if (prim == P_HEAD) { float a = along(p), o = over(p); f.len = a > .93f ? 0 : lerp(.034f, .008f, sst(.20f, .68f, a)); f.lift = lerp(.40f, .14f, sst(.1f, .6f, a)); f.droop = .3f; if (a > .05f && a < .46f && o < -.02f) { f.len = .046f; f.droop = .6f; f.lift = .34f; } if (a < .18f && o > .05f) { f.len = .07f; f.lift = .8f; f.dens = 2; } } // (the bristly jowls and brow)
    if (prim == P_EAR) { f.len = .030f; f.lift = .25f; f.dens = 1.6f; }
    if (prim == P_TAIL) { f.len = lerp(.014f, .085f, sst(2.f, 3.8f, t)); f.lift = .05f; f.droop = .5f; f.dens = 1 + 7 * sst(2.f, 3.6f, t); f.curl = .1f; }
    { float dx = p.x - ey.x, dy = p.y - ey.y; if (prim == P_HEAD && dx * dx + dy * dy < .00032f) f.len = 0; }
    return f; };
  S.furCol = [coat](V3 p, V3 n, int prim, float t, float r1, float r2) { return coat(p, n, prim, t, r1) * (.90f + .20f * r2); };
  S.tipK = [](V3, float r) { return 1.15f + .75f * r; }; S.strands = 115000; S.look.rootDark = .30f; S.look.sunK = 3.3f;
  K.W = 2.16f; K.cx = .13f; K.gy = .44f; return K;
}
