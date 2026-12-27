'use strict';
/*
 * Ithaca I, the World map (SHAPE_PRESETS world): the whole planet as one battlefield, for the Global War. It is made from
 * Contingency's atlas (js/contingency-atlas.js) and the drawn planet (tools/atlas/make.py)
 * and nothing in it is placed by hand: PLANET_SHAPE (whose each tile is, how high it stands, the rivers, the landmarks) is what
 * tools/atlas/world_table.py makes of the atlas's data (tools/atlas/data/), and the masts, the homes, the passes and the fords follow by rule.
 * To give the planet a new shape: new data, run that script, run `node tools/world-map-test.js`, and put PLANET.ver up by one. A save or a replay of a game on the old shape still plays: each holds its whole map, and nothing asks
 * for the shape once a game has begun. (Keep the order of CONT_TERR: a game knows its territories' names by their place in it.)
 *
 * What the atlas decides (worldLayout, the same for every game): each tile's territory and region, land and sea, the
 * homes that make a fair pair, the mountains and the rivers. What the seed decides (worldMap): which of those pairs, who gets which end,
 * the lesser hills and crags, the lakes, where the passes and the fords are, and the deposits.
 *
 * In a game: S.region (a layer: each tile's biome, as its place in BIOME_ORDER, plus WORLD_SEA for the open sea; null in every
 * other game) and S.world = { v (PLANET.ver), home (each colony's home territory: its place in CONT_TERR) }. biomeAt(t), in
 * js/world.js, is what everything asks for a tile's biome.
 */

/**
 * The numbers.
 *   ver    the planet's shape (see above); w, h  the map's size in tiles (as many as a Planetary one)
 *   home   { apart: homes at least this many tiles apart; grow: the fewest territories a home can walk to, its own too; pairs: how many pairs of homes the seed picks from; shelf: the landing terrace;
 *            round, even: within `round` tiles of its Command Base neither colony has less of anything than `even` of what the other has }
 *   market how far (tiles of travel) each colony's own Trade Post is from its home
 *   ferries  when a computer colony wants its second and its third Ferry (seconds; js/ai.js)
 *   voyage what a sea crossing costs beside a walk, in tiles, when homes are compared (loading, landing)
 */
const PLANET = { ver: 1, w: 200, h: 100, home: { apart: 62, grow: 7, pairs: 6, shelf: 14, round: 30, even: 0.8 }, market: 46, ferries: [540, 1080], voyage: 26 };
const WORLD_SEA = 32;
/** The planet's shape (tools/atlas/world_table.py writes it: don't edit): each tile's territory (its index in CONT_TERR; '.' sea) and height (a tenth a letter), the rivers, the bars, the landmarks. */
// >>> world_table.py
const PLANET_SHAPE = {
  terr: ["o200","o200","o200","o104.o95","o28i6o7i6o54.8o38.7o46","o29i5o4i11o7i3of2o23f3o10.15o25.16o3.2o41","o16h4o9i29f3o2f5o7f3of14.20o17.36o34",".4o9h10o6i26f38.18o7.8o.40o22.11",".5h17o2h6i24f39.77o4.4o12.10",".6h24i24f37.88o21",".6h23i22g2f37.90o3.10o3.o3",".6h23i18g6f35.112",".5h24i17g6f36.112",".3h26i15g9f34.113",".5h2.3h2.h16i14g11f32.10k6.98",".13h16i11g14f31.10k6.9k4.86",".13h16i11g14f28.10k7.10k5.86",".12h5.h12i9g15f27.11k8.7k12.4k5.72",".11h5.5h8i10g15f26.11k8.6k24.71",".11h3.5h10i9g16f25.11k13.3k23.71",".10h3.5h12i7g18f24.9k16.4k22.45t.24",".10h3.4h13i7g18f25.5j4k17.2k16.4k2.45t2.23",".9h3.4h13b4i4g19ef20j4.3j5k34.52t3.22",".9h.6h6bh5b5ai2g19e3f19j10k35.53t5.20",".9h2.5b17a3g17e6f18j12k33.52t6.20",".9h2.4b18a4g14e10f17j11k33.51t7.20",".8h3.3b19a8g9e14f14j12k32.48t10.20",".7h3.3b19a11g6e17f9.3j13k31.45t8.25",".10b21a14g3e22f4.4j14k30.44t7.27",".7b23a14g3e24f.7j14k28.23u2.11t.6t6.30",".5b24a16e27.9j13k27.20u6.10t.t11.13y6.11",".3b25a17e27.8j15k25.20u10.6t14.8y10.8y.3",".3b22a20e27.7j17k24.12u20.4t18.3y13.2y5.3",".3b22a21e25.8j18k22.11u22.3t19.3y13.y6.3",".3b22a21e18.e5.9j19k17.15u22.3t19.2y21.3",".3b22a21e16.15j23k13.17u23.2t19.3y20.3",".3b22a22e19.10j24k14.16u23.3t18.2y21.3",".3b22a22e20.8j26k14.16u23.t19y.2y20.3",".3b21a23e19.9j26k13.20u20.t19y23.3",".3b20a25e17.10j27k11.21u21t19y23.3",".3b19a28e15.10j28k5.28u19t20y22.3",".3b5.b13a29ce13.11j27k5.28u19t19y23.3",".10b7a30c5e11.15j22l2k6.28u18t20y23.3",".11b4d6a24c7e10.5v3.v2.6j20l4k3l3.27u18t20y23.3",".10d15a18c10e8.4v7.9j14l15.24u20t19y23.4",".7d.d17a13c3a2c9e7.4v10.3j3.3j10l16.25u20t19y23.4",".4d22a12c16e6.3v12.3j12l18.25u21t19y23.4",".5d22a8c2ac17.7v13.4j7l22.25u21t19y22.5",".5d23a4c2ac20.7v14.4j4l23.26u22t20y19.6",".5d25c25.6v16.6l24.26u22t20x3y17.5",".5d25c25.6v16.7l22.28u22t17x6y16.5",".6d24c26.6v14.8l23.31u17.3t.4t10x7yx2y12.5",".6d24c26.6v15.6l25.33u9qu4.11t5x15y6.2y.5",".7d23c26.7v13.7l26.32u5q9.12t4x2.x16y2.8",".6d24c25.4w.4v12.8l25.32uq13.15tx.3x17.2x.5",".4d26c25.4w2.3v10.9l27.30q15.20x20.5",".6d25c23.4w4.3v9.8m2l26n.28q16.18x22.5",".5d25c25.3w4.6v5.8m4lm5l17nln.26q21.14x23.5",".5d24c27.3w4.6v4.4m16l14n4.26q21.13x24.5",".5d24c.c25.4w5.13m20l6n8.22q24.12x25.5",".4d25.3c25.4w6.12m20lnln13.19q24.3r.r2.3x27.5",".4d25.3c26.3w8.4w3.3m20n17.16q26.2r8x28.4",".5d25.2c27.3w14.3m19n19.14q27r10x28.4",".5d25.2c27.3w13.3m20n20.11q29r10x28.4",".6d24.2c27.3w13.3m20n21.11q27r11x28.4",".6d24.3c26.3w14.3m18n22.11q27r12x27.4",".5d25.4c25.4w13.3m18n22.10q28r13x25.5",".4d26.4c16.c8.4w13.3m18n22.9q29r13x23.7",".4d24.5c16.4c8.3w12.3m18n22.9q29r13x23.2x.4",".4d4.3d16.6c16.5c7.3w11.3m20n20.11q28r14x25.4",".4d3.3d3.4d9.7c4.c.3c6.7c6.4w8.5m20n18.13q27r15x26.3",".4d.5d.7d4.11c3.20c6.3w6.6m21n17.13s2q24r22x21.3",".3d2.13d2.38c5.3w5.4m23n16.14s4q23r22x19.4",".59c3.3w5.3m25n15.16s3q22r23x18.5",".59c3.3w5.3m24n16.17s5q19r22x17.7",".60c2.4w3.3m6.3m15n5.n12.17s6q17r22x11.13",".61c.10m8.2m15n2.3n12.16s12q11r19x5.x6.16",".73m4.m.3m14n2.3n14.12s17q8r19x4.3x4.18",".74m3.7m13n.3n13.12s21q4r23x.3x3.19",".74m3.8m12.4n9.14s24q3r23.4x2.20",".74m2.11m7.7n5.18s24q2r24.3x2.21",".88m2.11n4.19s25r10.2r13.2x2.22",".102n.21s24r11.3r12.2x2.22",".123s26r12.2r11.26",".122s28r11.4r9.26",".121s29r11.8r3.28",".119s31r12.38",".118s36r9.37",".118s29.2s3.s2r8.37",".118s28.8r8.38",".122s25.11r3.39",".121s27.52",".54p9.56p4s6p5s14.17p3.3p2.10p.16",".41p2.9p9.50p29s10.14p5.p7.4p6.13",".39p29.p7.34p46.7p14.3p11.9",".25p62.20p88.5",".13p76.p2.9p97.2",".5p194.","p200","p200"],
  high: ["a200","a200","a200","a104.a95","a29b5a7b6a54.8a38.7a46","a30b2cba5b2c6b2a6b3c2b2a23b2a11.15a25.16a3.2a41","a17b3a9b2cbcb2ab6cbc6b2de3dcb2ab5a15babab3a4.20a17.36a34",".4a12b3a12b3c3b4c7d4cdfdcb3a2b8a6ba4b3a9.18a7.8a.40a22.11",".5a6ba2b4a8ba6b11c4de2fgfedc2b3a4bab6a10ba9.77a4.4a12.10",".6a3b8a7b4a3b5a2b2ab4c2bc2def2d2c4bab2ab9a2b2a13.88a21",".6a4b3c3ba5b6a2bc2b5aba4b3ababcdedcb5ab6c3b7a12.90a3.10a3.a3",".6a6bc3b3a3bab2cba2bc2b5a2ba9b2c7b3c3b4cdc4b9a4.112",".5a8b3ab3a3b5a2b2c4b3ab2a6bc2babc2d3c2d2e3fed3f2ecdc6bcb2a2.112",".3a12b4a2b6a4bc2dc2b2a8b2cdcabcd2e7de2d3feg2edcdeded2c2ba.113",".5a2.3a2.a2b8c3b2a4b3cb3a6b3cdedbabdefec5bc2bc2de3f3efgedc2b2.10a6.98",".13ab4a2b7a7b5a5b4cdfedabcd2c3b5ab6cd2fg3fdcb2.10a6.9a4.86",".13b2cb3a3ba2ba5ba4ba5b7c2dca2b2c4b3ab2ab7c2de2d2.10ab2a2ba.10a2b2a.86",".12abcba.a4ba4ba3ba9b10cba2b7a7bab5c3db.11b2a3ba2.7bcb3c2ba4.4a5.72",".11a2ba2.5ab2a3ba3ba4ba7b3ab5a3b2a2ba10b9.11aba2b2a2.6abce2cdedc3b2a4b5a.71",".11a3.5a2b4a2ba2bcb3a5b3a5b5a8ba9bab6.11abab4a6.3b2df2egfe2cb2a2b3a2b2a.71",".10a2b.5ab3cb5a2decd2b2ab8a2b6a2b3ab4ab2a6b3a3.9a3bab5a3b2a.4bdghifdcb8a6.45a.24",".10a3.4abc5dbcb2cfhegfcabc2b14a2bc2b3c2b2a6b4a4.5aba3b10a2b3a.2bdfghgdc3b5a.4a2.45a2.23",".9a3.4bcde2cdedcd2fk2jkjfcb2c2b8c2b4a2bc2b4cb4a7ba5.3a6b15a3bcd2fhgedcb4a.52a3.22",".9b.6dgfg3h2f4jlg2j2gde2cbc2bcb3c2b3a4b2d2c2bc2ba13b6a4b16a2b3c2dg2dcb2a3.53a5.20",".9ba.5ejk2ljh2jklkjgefhlmkhfdcfd3c4b3a3b2cbdfe2dcb5a7b9a6b2ab8a5b4c2fgfdcba3.52a6.20",".9cb.4djkji2jf2hjhgfedehljlnif2gfe2dcdc2ba3b2c2d2eded2c2bcbaba6b4ab4a8b16cbcdfhecba3.51a3ba3.20",".8d2c.3cgh2fefg2fgheded2gklijm2lijif2ed2cba2b5c8d2c3b5a8b3aba8b10cb7cdgecb3a.48a2b2a6.20",".7db2.3dfeded2f2ef3d2eceklhegjljhk2jigfeba2b14cde3dcdcba.3a4b4a8b11cb7c2ef2cb2a.45a8.25",".10de2d5e2d2ed2c2dgjkgf2ghkghjkpomigdbab2cb6abab3cded3e2dc.4a4b4aba8b9cb8cd2ecba2.44a7.27",".7bc3d8ed2bc3fik2hfdefg3hgmpmkgdbcb2cb7abab2c2dcb2d2c.7a2b9a7b4a2b13d2c2b.23a2.11a.6a2ba3.30",".5b2c7d2c2dcb2c3filkiec3de2f2ijkiefhe2cb4a2b3a5bc3b3db.9bc2b3cb2a8b4ab13cbcba.20aba2ba.10a.a4b4a3.13a6.11",".3a2ced3c9bcbc2ejmjfc5d3efgf2ecejfdcb5a8b3cb4ca.8abc2bc2b2a9b4a2bab8ab3cb.20ab2a7.6a6b5aba.8a10.8b.3",".3ace4d2cdcb3cbcd2bdfihgec2dc2dcd2ed2edcghgecb2cb6a5b8a.7ab2c4b3a4ba5b3a6b3a2b2ab3a.12a8b4a2b5a.4a5b2c2b4aba3.3a5b2c2bab2.2a2bcb.3",".3bce2fedcd2cb3c3dcbdfhifd2b2c3bc7dehifcb9a13.8ab2cedcb2aba2b2a7ba2bab5a8.11a3b9cb4a2b2a.3a6b2cdc2b5cb.3a2ba2bc3b4.b3cdb.3",".3bdfgfec6dc2dedcbceihe2db9c5egigec2b2a3b2a6.a5.9abcdfecb5ab3a8b8a4.15ab5cd2bc3dcbabab2a.3a5b2c2d2c3dc2da.2ab4a2b2c3b4c2ecb.3",".3bd2fed4c2e2dcd2cb2cghfc2dcb7c4defhkiecb4a8.15a2b2defdcb5ab4a8b8a.17ab5cegdcd3cb4a4.2a4b3c2dcb2cdf2ed.3c2ba4b7cde2dc.3",".3cd2gfe2d4f2edecb3dehfdbcb7cb3c2defikgcb4a12.10a3bcdegec2b8a3ba3b7ab2a2.16a2b2abcfhfdc2d2c2b3a3.3a3b4c3b3cdfef.2ac2b2a3b8ceg2f.3",".3ceikgc4ef2edecb3cdfigdc4b3c4bc3eghkjfed2cb3a2ba2b4a2.8a3b3cefe2cb7a3b2a3b7a6.16a3bcdf2gfdbc5baba3.a7bc2b5cdfgd.2bdb2a4b2ab3cdefjh.3",".3c2gkhdcb2cefecdcb3dgh2fc3dcb3c2b2c3dfegilifgfdc2b9a2.9a4b3cdfecb7a2b3a3b4a2ba3ba.20bc3ef2cb4c2b3a3.a6b3cb6ceifcbd2cba2b4a2b2cdfhg2.3",".3bcejgdcb2cfec3b3ceihfgdcbc2b3cb4c2d3fjikijgfdcb2a4b2a2.10a2b6cfdcb7ab5a2bcb3aba4.21a3cegdc2b8a9babc2b6cfjhec2b3a3b2ab5cdhfe.3",".3bcdhdc4dedcbab2ceghgedbcb2c2b5c2bc4eg2jij2gedcb3a6.10a5b3dfdcb5a3b6abcdcba.28acfedc3b5a2ba5ba2b3c3b3c3fhicba2b3a5b5cegec.3",".3a2bdb.ab2cdcb2abcefgdcedb6c2b3cdc2d4eghfgjhecbcb3a5.11a3bab2cefdc2b4ab3c4b2dfdba.28bdfed2cb2cb2a3ba4b3ab2c3b3cd3fjfc2a2b5ab6cdfgeb.3",".10b4a6bdecbc2b5cdc2d3ecde2fhjifhgjfecb5a3.15ab5cfedcb10a3bf2dc2.28bcedc2dcbcb3a3ba3b5c3b4c3dijhebab3c2b8cde2b2.3",".11a7b2a2b6cbcd2c2deg2fegijhljedegkgec2b2aba2.5a3.a2.6a4bdf2e2cb3a7b2ef2e3c.27bdfdc6b3ab3a5b3c2b5c2d2ikfeb2ab12cdedcb.3",".10a2b5cegeba4bcede2d2edefji2hilkhfecehlkhfcb3a2.4a7.9a2bded2cb2a8b2cdc6a.24a2dfhdc2bc3dcba2bcba4b11cdhkhecb3cb3a4b4cefeb.4",".7a.a3cdcb3chgecb2a2bdfhfghgeghig2fhikfdcbcfikjhdb3a.4a10.3a3.3aedb5a6bab9a.25abcg2d2cb3cdcb3c2a4b3a7b3dgkhdb2abc2b2ab3ab4cfec.4",".4bcdb2ab2abc4deg2db4abdijkjkhjkjgdedi2gecbde2ghd2ba3.3a12.3ab2a2bcba8b10cb2a.25ab2cfhfcb4c2b5cbaba2b3a7bc2eghdcb3cb2a5b5cdca.4",".5dhd2b6c2dfedfec4babgjmljgjliecdcf2d2cbc2d2fb.7a13.4a3b3aba4b2a2b12a.25ab2cdfdb2ab7ab3a2bab3a2b8cfedc3b4a5b4cdcb.5",".5dhiec3b5cgfd6c3behijkhfgfecdc3bcb2c4de.7a14.4a6b2ab5a2b6ab2a2.26ab3e2dba2b2c2b7a3b2cba3b7cegcba3b3a5b2c3ec.6",".5dhjfdc2b5dfgdc3d3edcd2hgigd2c3b2cb5cdca2b.6a16.6aba2ba3b3a2b5a2b2a2.26a3bcb2a3b2d2c2b5a3b4a2b2c3b2cefgdba4b2a3bab4ce2b.5",".5bhjf2dc2bcdcdfgdc5dfeg2fgfe2dc2bc2b3cb4cdcec.6a16.7ba2b7ab6a5.28a3ba4b2cdecedb3a11b4c2efhiecb2a9b3c3ec.5",".6fkhgedc2d3efdc4d3hj2gefd3cdc4bc4b4d2edb.6a14.8ab15a7.31a2b3c2efe3c3b2.3a.4a3bcdgh3geb3a10b2cb2c2.5",".6ciljfe2cde2fdc2bcd2efgkihfedc2bcdcdc2dcdcb5cd2b.6a15.6a2bcb13a2b5a.33b2ce2g2h2fe2dc.11acfgihe2cbcbaba9b3.2b.5",".7gkiged2edcd3cbcdfghiljge2c2b3def2dcb9d2b.7a13.7bc3bcdcb4cb2ab2ab4aba.32abcfhide2d3ed.12ac2feb.ab8a2b2a5.8",".6egjlgdc2dcbc2dc2bdefegkjgfdedc2bcd2fdc2b2ab2a2bcb.4a.4a12.8dc3dec5db10ac2.32e2adigec2bc2dc.15ed.3b2cb3a6b4a.2b.5",".4abeiljfdc5b2d3c4dgijgfgfc2b2c2dec2b11.4a2.3a10.9b4efe3d2edcb2ab5cbd3.30dfdbegfd2b3cb2.20ab6a2ba3b2a5.5",".6dfijhfdb6ce2dcb2cehk2jifcb3cd2fdc2b3c2b3a.4a4.3a9.8a4cfgfgf4c3b7cd2fda.28befcdgec2b6a.18abab5a2b3ab3a5.5",".5b2cei2fdc3b4cedcbc2fjlkigedb3cdfedcb3c2dc2b2a.3a4.6a5.8aba3bdedfg2fecd2cb4c2dghgdc.26cf2gece5dcbaba2ba2.14ab6a3bcba2b5ac2.5",".5abcfk2gdc5b3c2b2cfhjgefcd2b3cdefdc2b3cd2cb2a2.3a4.6a4.4a5b3abcdcde2fd2e2c2b2cdfg2hgec.26cf3d3c5b4ab4.13ab2cbcb6cb4c2b2acd.5",".5abchklgdedfdcb5cdeghfc.bcec2bc2defecb3c2dedb2ab.4a5.13a4b3a2b3cedfed2cd3cdfefge2c2a.22ab2cededc2bcb5a2bcdcb.12a2b2cdcb4a2b3c4b3e2.5",".4abcegmkfef3dcb4cbc2d2b.3cdbcbd2efgfecb4ced2b2cb.4a6.12a3b8c3e2c2db2cdec2d2cb4a3.19ab3c2dc4b8c2dce.3a.cb.3c3b2c4b2a4b4c5dfd.5",".4abdgjnjg3edb5ab3c3b.3b2abc2de2fec2b3c2de2dcb2a.3a8.4a3.3a2b7ab3c2d2cba2c3b9a4.16a5b2cdcbcb7cdede3.2ac2d2cfged2b2c2b3a2ba3b3cb2c2fgda.4",".5deilnkhfdc2b9c3ba.2ab3c2bd2fec2bc2d4cd2cb2a.3a14.3a2bab4a4b2c2b2a2b3cb5a2b2a5.14a5bcdcecb7abcde2fe2dab2c3dfhf2ec2b5a2ba3b4c2bce2dc.4",".5bdgjnikgecb6ab2cd2b2a.2b3c3bc2dc3bcd3cb3cd2ca.3a13.3a6b3a4b4a5b9a2b2a5.11ab4a2bcdbcdbab6cd2ecdefecbcdbadgi2fdcb4ab2ab2a3b6cfe2d.4",".6d2hn2kgec2b8dedcb2.2a2b6cb4c2dcb3ab2cdba.3a13.3a6b2a5b3a6b10aba7.11cdcdc2d2cbcdcb8c2dcefifb3c3efjiedcb4ab5ab5a2bcd2cb.4",".6dg2lkjgd2cb6abcdcb2a.3bcb4cb6cdcba4bd2ba.3a14.3a5b2a4bab2a6bab5a12.11acdede2b3c3b3c6b2cdgifdb4c2fhigdcb4ab9cb2ab5a.4",".5begjklhgec4b6dcbcb2.4cdcb2c2b4c2dcba3b2cdba.4a13.3a5b2a7ba7b5aba5ba5.10ab2cdfecb3c2b4cde3dc2dghgfcbab2cde2gigdcb13c3baba3.5",".4abcde2i2gd2cb2cba2bc3bab2.4cecb2c3b5c2a.a2bcdeca.4a13.3a21b4aba13.9bc2dc2edc4b6c2df2ed2fhifdb5cdcdeigcb12c5ba3.7",".4acd2c2d2gdc2b6c2b3a.5cd2b3cbd2cb4c.4abcecb2a.3a12.3a23ba2ba13.9cdegdcdedcb4cb5cef2defikgdcbab3cbdgjhdc2b5cb3c2bcb3a3.2a.4",".4abc2.3dcab3ab9.6dedcab3c3ba2b2.5abd2b2a.3a11.3a40.11ehied2ed2cbc5b2c2dfgeim2khecba2b4cfkif2e3d2c3b3cb3a8.4",".4bca.3aba.4ab7a.7d3b.a.3bab2a2.7b2c2ba.4a8.5a8ba29.13cef2g2edc5b5c2efgikmigedb5c2degijhi3hgfed2c4b3a6ba2.3",".4c.5a.7ab3.11b2a.20abcb2a.3a6.6a8b2a28.13bdeghj2f2c5b2c2de3fhiligd2bcb3dcd2e2gf2j3hjh2fdc2b7a2b2a3.3",".3ba.13a2.38ab3a.3a5.4a39.14acfgkmlkgefd4cbc2dedfhkmlhfecb2cded4edcef2gfgjiefdcab3c2b3a4.4",".59ab2.3a5.3a12ba27.16achik2mj2igf2gdcded3efgljgfdc3d3cd2cdc2decegijgfdb2ab9a2.5",".59ab2.3a5.3a12ba23ba3.17beigik2nlkjkgfe2fe2deghkjifedb2c7b2c4egifeb2a2b4abcb2a.7",".60a2.4a3.3a6.3a20.a12.17ce2fgilom2lkigfigedfkmkjgfdcb3cb2c3dedg2e2fg2c2a2b4a.13",".61a.10a8.2a17.3a12.16abc2dghfighiklj3hfehnlgfdc2b2c2babcde3jifcba2.a2bc2b.16",".73a4.a.3a16.3a14.12babab3c2e2fd2hj2l2mligl2gec4bcdcabded3hkfcbc.3bcdb.18",".74a3.7a14.3a13.12bcb8cbc2de2ijgjlkhkgfdc2d2edb3cdc2bdh2fedc.3bcb.19",".74a3.8a12.4a9.14b3d2c4b7cdefegfkmljihdcdf2edcbc3b3dhef2c.4b2.20",".74a2.11a7.7a5.18bcbcdefedcb7d5egkifefece3db3cb5de2deb.3ca.21",".88a2.11a4.19b3cefijgfdc2b3cbc3bceijge2dcd3c.2ab3a2bc4ba.2ac.22",".102a.21abceg2jkhfd2cb2dcb5cgjgfdc4d2b.3aba2b3c3ba.2c2.22",".123cbc2dfehjifghed4c2b3cfgjhed2cdfcba2.2a4b3cdcb.26",".122c2b2c2degj4kjghfd3cb2cdfijf2edegecba.4a2bc3d2b.26",".121c3b2c2defefg2hl2jghfec3d2eglkjhgihecb2.8a2b.28",".119de3dc2de2d2e4fghk2i2hfdefdcgj2lnk2ifd2cb.38",".118cdefe2d3e2d2ede3dfgihgh3gfbcefehijhiedcb2a.37",".118bcd2c2e2f2d2c2e2cdef2gfdf3db.2cb2.dfegf2dc2b.37",".118ab5dfgec2dedc3d5c2edc.8d2cde2cb.38",".122abce2dc5b5c4dedcb.11b2a.39",".121abcd2e2d2c2b2ab5cd2cdcba.52",".54a9.56a4bc2bdca8b3cb3dc2a.17a3.3a2.10a.16",".41a2.9a9.50a18ba12b2c2b3a.14a5.a7.4a6.13",".39a29.a7.34a46.7a14.3a11.9",".25a62.20a88.5",".13a76.a2.9a97.2",".5a194.","a200","a200"],
  river: '199,5k,1g,1,3,1,1,3y,1h,1,1,1,2,1,3w,1,d,1,55,f,55,1,1,c,1,a,4v,1,1,1,a,1,b,4v,1,2,8,1,1,c,1,4s,1,1,1,2,1,1,6,e,1,4r,1,7,1,5,e,4s,1,8,1,2,1,1,1,1,1,b,9,1,1,1,1,1,1,1,4m,1,1,5,1,1,1,1,1,6,1,1,1,1,1,1,1,1,1,7,1,4w,1,7,1,f,4w,8,1,f,54,1,f,1,d,1,4p,h,1,1,c,1,1,4l,1,1,j,1,d,1,4i,1,1,m,1,d,1,4g,1,p,e,4f,1,14,1,4e,16,1,1,5k,1,4g,1,5,y,4h,1,1,1,1,1,y,1,1,2d,1,1,14,11,10,1,7,1,1,23,1,15,v,1,5,11,1,5,1,26,15,w,1,4,1,11,1,2,1,1,27,1,13,1,x,3,1,1,12,1,1,2a,12,1,y,1,1,1,3g,11,1,d,45,11,e,q,3f,4,v,1,1,e,p,1,1,2m,d,f,3,1,v,e,1,1,r,1,2f,6,d,f,1,1,1,v,1,b,1,1,1,u,2f,1,1,4,1,c,1d,9,1,1,1,x,1,2g,1,1,1,1,b,1,1,18,1,1,1,1,1,1,1,1,1,1,3,1,21,1v,1k,1,1,1,1x,1,1,1,1,1,1v,1,h,1,1,1,2w,1,1,1,1z,1,1,h,1,2,1,2q,1,1,1,1,1,1z,1,1,1,k,2s,1,24,n,2r,1,25,1,l,1,2r,26,1,e,1,1,4,1,3b,1,2,1k,h,1,2,1,1,3a,1,1,1,1,22,1,1,2,1,1,37,1,2a,2,1,1,1,5f,5,1,1,1,5c,1,7,5c,1,5i,1,4o,1,1,1,1,q,1,4o,1,t,1,12,1,3l,1,u,12,1,27,1,1e,v,12,1,2,25,1,1d,1,u,1,13,1,1,1u,a,1,1a,1,1,1,1,b,1,1,h,1,16,1u,a,d,x,1,h,g,1,17,1u,1,9,c,1,x,i,f,1,18,1,1u,8,1,c,y,i,1n,1,1,1u,1,7,d,1,x,i,1m,1,1x,7,e,x,1,h,1l,1,1y,1,1,5,1,c,1,y,1,1,f,1j,1,1,21,6,b,1,1f,1,3m,1,5,b,1g,3o,5,a,1,1g,3o,1,1,3,9,1,1g,1,3q,1,1,1,9,1h,3s,1,a,1h,3t,6,1,1,1,1,1h,1,3s,6,2,1,5b,x,1,4m,1,x,1,1,1,1,5k,1,1,5k,1',
  bar: '9mk,1,5i,1,1,5k',
  marks: {"hull": [0, 36, 33], "town": [4, 54, 30], "kestrel": [12, 85, 63], "survey": [17, 166, 72], "halvard": [7, 19, 12], "spire": [16, 144, 66], "falls": [5, 60, 13], "stone": [1, 19, 29], "lake": [14, 34, 1], "geyser": [19, 163, 39], "breach": [23, 182, 60]}, posts: [10, 20],
};
// <<< world_table.py
/** Which continent each region is on (LORE.md, The atlas); the caps go with the one they touch, the Shoals are islands. */
const WORLD_LAND = { rust: 0, green: 0, ember: 0, grass: 1, black: 1, cinder: 2, steam: 2, bloom: 2, shoals: 3 };
/**
 * The ground of each region: hill (added to the height noise: more, higher and steeper land), flat (the most levels), crag (added to the crag
 * noise), lake (the noise under which a lake lies; 0 none), wall (how much of its borders is a line of crags),
 * and its deposits for every 440 tiles: ore, crystal, stone, stalk, oil, soil.
 */
const WORLD_GROUND = {
  rust: { hill: 0.03, top: 2, crag: 0.01, lake: 0, wall: 0.42, ore: 1.9, crystal: 0.9, stone: 1.9, stalk: 1.4, oil: 0.55, soil: 0.4 },
  green: { hill: 0, top: 2, crag: -0.01, lake: 0.29, wall: 0.34, ore: 1.2, crystal: 0.9, stone: 1.5, stalk: 2.6, oil: 0.4, soil: 1 },
  ember: { hill: 0.01, top: 2, crag: 0, lake: 0.28, wall: 0.36, ore: 1.3, crystal: 1, stone: 1.6, stalk: 2.2, oil: 0.45, soil: 0.8 },
  grass: { hill: -0.05, top: 1, crag: -0.03, lake: 0.25, wall: 0.24, ore: 1.4, crystal: 1.1, stone: 1.4, stalk: 1.8, oil: 0.5, soil: 1.3 },
  black: { hill: -0.1, top: 1, crag: -0.03, lake: 0.33, wall: 0.2, ore: 1.2, crystal: 1, stone: 1.3, stalk: 2.4, oil: 0.75, soil: 1 },
  polar: { hill: 0, top: 1, crag: 0.02, lake: 0.26, wall: 0.3, ore: 1.6, crystal: 1.1, stone: 1.2, stalk: 0.6, oil: 0.5, soil: 0.1 },
  cinder: { hill: 0.04, top: 2, crag: 0.02, lake: 0.28, wall: 0.42, ore: 1.8, crystal: 1.2, stone: 1.9, stalk: 1.3, oil: 0.6, soil: 0.5 },
  steam: { hill: 0.01, top: 2, crag: -0.01, lake: 0.3, wall: 0.32, ore: 1.3, crystal: 1, stone: 1.6, stalk: 1.8, oil: 0.55, soil: 1 },
  shoals: { hill: -1, top: 0, crag: -1, lake: 0, wall: 0, ore: 3, crystal: 3, stone: 2, stalk: 3, oil: 2, soil: 1 },
  bloom: { hill: 0.02, top: 2, crag: 0, lake: 0.28, wall: 0.36, ore: 1.1, crystal: 1.8, stone: 1.6, stalk: 1.8, oil: 0.5, soil: 0.7 },
};

/** Is this map type (or this game's) the World map? */
function worldShape(shape) { const P = SHAPE_PRESETS[shape === undefined ? (typeof S !== 'undefined' && S && S.settings && S.settings.shape) || 0 : shape || 0]; return !!(P && P.world); }

/* ------------------------------------------------------------------ the atlas as tiles */

let _wl = null;
/**
 * The planet as tiles, from PLANET_SHAPE (worked out once): { W, H, N, terr (each tile's territory: an index
 * into `list`, sea tiles the nearest one's), land (1 land), high (tenths), river, bar (shallows from an island to a shore), list: [{ id, name, k (its place in CONT_TERR), reg, cont, n (land tiles),
 * x, y (the middle of its land) }], pairs: [{ a, b, off }] (homes, by territory, the fairest first) }.
 */
function worldLayout() {
  if (_wl) return _wl;
  const W = PLANET.w, H = PLANET.h, N = W * H, C = PLANET_SHAPE, id = (i, j) => j * W + i;
  const list = CONT_TERR.map((t, k) => ({ id: t[0], name: t[1], k, reg: t[2] })).filter((t) => WORLD_GROUND[t.reg]), idx = new Map(list.map((t, n) => [t.id, n])), by = CONT_TERR.map((t) => idx.get(t[0]) ?? -1);
  // The continents: each region's own; the ice with whoever's border it shares.
  for (const t of list) { t.cont = WORLD_LAND[t.reg] ?? -1; t.ice = t.reg === 'polar'; }
  for (const t of list) if (t.cont < 0) for (const [a, b] of CONT_LAND) { const o = a === t.id ? b : b === t.id ? a : null, q = o && list[idx.get(o)]; if (q && WORLD_LAND[q.reg] !== undefined) { t.cont = WORLD_LAND[q.reg]; break; } }
  const terr = new Int16Array(N).fill(-1), land = new Uint8Array(N), high = new Uint8Array(N), river = new Uint8Array(N), bar = new Uint8Array(N);
  const read = (rows, fn) => rows.forEach((r, y) => { let x = 0; for (const m of r.matchAll(/([a-z.])(\d*)/g)) for (let n = +(m[2] || 1); n > 0; n--, x++) if (m[1] !== '.') fn(y * W + x, m[1].charCodeAt(0) - 97); });
  read(C.terr, (t, v) => { land[t] = 1; terr[t] = by[v]; });
  read(C.high, (t, v) => { high[t] = v; });
  for (const [s, l] of [[C.river, river], [C.bar, bar]]) if (s) { let t = 0; for (const d of s.split(',')) { t += parseInt(d, 36); l[t] = 1; } }
  const nb = (t, fn) => { const i = t % W; if (i > 0) fn(t - 1); if (i < W - 1) fn(t + 1); if (t >= W) fn(t - W); if (t < N - W) fn(t + W); };
  /** Tiles from the nearest with on(t), in thirds of a tile (a two-pass chamfer). */
  const far = (on) => {
    const d = new Int32Array(N).fill(1 << 20);
    for (let t = 0; t < N; t++) if (on(t)) d[t] = 0;
    for (let j = 0; j < H; j++) for (let i = 0; i < W; i++) { const t = id(i, j); let m = d[t]; if (i > 0) m = Math.min(m, d[t - 1] + 3); if (j > 0) { m = Math.min(m, d[t - W] + 3); if (i > 0) m = Math.min(m, d[t - W - 1] + 4); if (i < W - 1) m = Math.min(m, d[t - W + 1] + 4); } d[t] = m; }
    for (let j = H - 1; j >= 0; j--) for (let i = W - 1; i >= 0; i--) { const t = id(i, j); let m = d[t]; if (i < W - 1) m = Math.min(m, d[t + 1] + 3); if (j < H - 1) { m = Math.min(m, d[t + W] + 3); if (i > 0) m = Math.min(m, d[t + W - 1] + 4); if (i < W - 1) m = Math.min(m, d[t + W + 1] + 4); } d[t] = m; }
    return d;
  };
  // (The sea: the nearest land's.)
  const q = [];
  for (let t = 0; t < N; t++) if (land[t]) q.push(t);
  for (let h = 0; h < q.length; h++) nb(q[h], (u) => { if (terr[u] < 0) { terr[u] = terr[q[h]]; q.push(u); } });
  for (const t of list) { t.n = 0; t.x = 0; t.y = 0; }
  for (let t = 0; t < N; t++) if (land[t]) { const L = list[terr[t]]; L.n++; L.x += t % W; L.y += (t / W) | 0; }
  for (const t of list) { t.x /= t.n; t.y /= t.n; }
  const shore = far((t) => !land[t]);
  // Each territory's middle: the inland tile nearest the middle of its land.
  for (const [n, t] of list.entries()) { let b = 0, bs = Infinity; for (let u = 0; u < N; u++) if (land[u] && terr[u] === n) { const s = dist(u % W, (u / W) | 0, t.x, t.y) - Math.min(4, shore[u] / 3) * 2; if (s < bs) { bs = s; b = u; } } t.x = b % W; t.y = (b / W) | 0; t.c = b; }
  _wl = { W, H, N, terr, land, high, river, bar, list, shore, idx, nb, far };
  _wl.pairs = worldPairs(_wl);
  return _wl;
}

/** Tiles of travel from tile `from` to every tile: a tile of land counts one, a sea tile less, and each time ashore from the sea PLANET.voyage. */
function worldTravel(A, from) {
  const D = new Float64Array(A.N).fill(Infinity), B = [];
  const put = (t, d) => { D[t] = d; const k = Math.floor(d); (B[k] || (B[k] = [])).push(t); };
  put(from, 0);
  for (let k = 0; k < B.length; k++) for (let h = 0; B[k] && h < B[k].length; h++) {
    const a = B[k][h], d = D[a];
    if (Math.floor(d) !== k) continue;
    A.nb(a, (u) => { const n = d + (A.land[u] ? 1 : 0.7) + (A.land[a] && !A.land[u] ? PLANET.voyage : 0) + (!A.land[a] && A.land[u] ? 0.01 : 0); if (n < D[u] - 1e-9) put(u, n); });
  }
  return D;
}

/** Where a Command Base goes in territory n of the layout: inland enough for its fields (`shore` thirds of a tile at least), not so far that a Port is a trek, off the ranges and the rivers. -1: nowhere. */
function worldBase(A, n, shore) {
  const wet = A.wet || (A.wet = A.far((t) => A.river[t] === 1)), rough = A.rough || (A.rough = A.far((t) => A.high[t] >= 6)), t = A.list[n];
  let b = -1, bs = Infinity;
  for (let u = 0; u < A.N; u++) { const i = u % A.W, j = (u / A.W) | 0; if (!A.land[u] || A.terr[u] !== n || i < 14 || j < 15 || i > A.W - 15 || j > A.H - 15 || A.shore[u] < shore) continue; const s = Math.abs(A.shore[u] / 3 - 11) + dist(i, j, t.x, t.y) * 0.8 + Math.max(0, 10 - wet[u] / 3) * 1.5 + Math.max(0, 11 - rough[u] / 3) * 1.5; if (s < bs) { bs = s; b = u; } }
  return b;
}
/**
 * The starts a player can pick on Ithaca I (the owner, Dec 23 2026: "a way to switch up starting positions on global war so it isnt the
 * same every time"): settings.landing is a start's place here, counted from 1, less than 0 with colony 0 at its second end. A game without
 * it (a save, a replay, a room from before) has the seed's own pair, as ever. a, b: [territory, its Command Base's x, y]: the tile moved from
 * worldBase's own choice where that left one side better off. Even: tools/world-starts.js measures them. Move the coasts and they want measuring again.
 */
const WORLD_STARTS = [
  { id: 'longsea', name: 'The Long Sea', a: ['ironbluff'], b: ['terraces'], say: 'One colony on the western continent, one on the eastern. The first to land on the middle continent has the advantage.' },
  { id: 'corners', name: 'Corner to corner', a: ['goldleaf'], b: ['ringfall'], say: 'One colony in the cold northwest, one in the volcanic southeast. The sea separates them.' },
  { id: 'neck', name: 'The neck of land', a: ['tallpine', 62, 15], b: ['delta', 86, 66], say: 'One narrow strip of land joins the colonies, at Tallpine. Hold it, or go around by sea.' },
  { id: 'middle', name: 'The middle ground', a: ['ledger', 104, 27], b: ['delta', 85, 67], say: 'One colony in the north of the middle continent, one in the south. The sea is on every side.' },
  { id: 'ashsteam', name: 'Ash and steam', a: ['cinderrift'], b: ['terraces'], say: 'One colony in the south of the eastern continent, one in the north. The other continents are across the sea.' },
  { id: 'rustember', name: 'Rust and ember', a: ['ironbluff', 20, 54], b: ['goldleaf', 25, 15], say: 'One colony in the south of the western continent, one in the north. They are close together and joined by land.' },
];
/** Is v a landing a game can have (0 or none: the seed's own)? */
function worldLandingOk(v) { return Number.isInteger(v) && v !== 0 && Math.abs(v) <= WORLD_STARTS.length; }
/** The pair of homes landing v stands for, as in worldLayout().pairs: { a, b, ta, tb }; null for none. */
function worldStart(v) {
  if (!worldLandingOk(v)) return null;
  const A = worldLayout(), D = WORLD_STARTS[Math.abs(v) - 1], P = D.p || (D.p = [D.a, D.b].map(([id, x, y]) => {
    const n = A.idx.get(id), t = x === undefined ? -1 : y * A.W + x;
    if (t >= 0 && A.land[t] && A.terr[t] === n) return [n, t];
    const b = worldBase(A, n, 24);
    return [n, b >= 0 ? b : worldBase(A, n, 18)];
  }));
  return { a: P[0][0], b: P[1][0], ta: P[0][1], tb: P[1][1] };
}
/** The two tiles this game's Command Bases came down on, or would have (Colony: the other site stays empty), as worldMap picked them. In a new game only. */
function worldSeats() {
  const A = worldLayout(), P = worldStart(S.settings.landing) || A.pairs.find((q) => [q.a, q.b].every((n) => S.world.home.includes(A.list[n].k)));
  return P ? [P.ta, P.tb] : [];
}
/**
 * The homes: pairs of territories on different continents with nothing between them by land, by how even they are: as many territories nearer
 * to one as to the other, as far to the free ones each takes first, as far to the coast and to the middle ground both want. The fairest PLANET.home.pairs of them.
 */
function worldPairs(A) {
  const H = [], joined = (a, b) => { const seen = new Uint8Array(A.N), q = [a]; seen[a] = 1; for (let h = 0; h < q.length; h++) A.nb(q[h], (u) => { if (A.land[u] && !seen[u]) { seen[u] = 1; q.push(u); } }); return !!seen[b]; };
  for (const [n, t] of A.list.entries()) {
    if (t.ice || t.cont > 2 || t.n < 170) continue;
    const b = worldBase(A, n, 24);
    if (b < 0) continue;
    const D = worldTravel(A, b);
    // (The ground it grows over before it needs a ship: its own continent's territories, its own too.)
    const grow = A.list.filter((q) => q.cont === t.cont).length;
    if (grow < PLANET.home.grow) continue;
    H.push({ n, grow, t: b, coast: A.shore[b] / 3, D, to: A.list.map((q, k) => (k === n ? 0 : D[q.c])) });
  }
  const out = [];
  for (let x = 0; x < H.length; x++) for (let y = x + 1; y < H.length; y++) {
    const p = H[x], q = H[y];
    if (A.list[p.n].cont === A.list[q.n].cont || dist(p.t % A.W, (p.t / A.W) | 0, q.t % A.W, (q.t / A.W) | 0) < PLANET.home.apart || joined(p.t, q.t)) continue;
    let near = 0;
    p.to.forEach((d, k) => { near += clamp((q.to[k] - d) / 12, -1, 1); });
    const first = (h, o, m) => h.to.filter((d, k) => k !== h.n && k !== o.n).sort((a, b) => a - b).slice(0, m).reduce((a, b) => a + b, 0) / m;
    // (The middle ground: the territories on neither's continent.)
    const want = (h, o) => { const l = h.to.filter((d, k) => A.list[k].cont !== A.list[h.n].cont && A.list[k].cont !== A.list[o.n].cont).sort((a, b) => a - b).slice(0, 5); return l.length ? l.reduce((a, b) => a + b, 0) / l.length : 0; };
    const off = Math.abs(near) * 6 + Math.abs(p.grow - q.grow) * 3 + Math.abs(first(p, q, 3) - first(q, p, 3)) * 1.5 + Math.abs(first(p, q, 7) - first(q, p, 7)) + Math.abs(p.coast - q.coast) * 1.5 + Math.abs(want(p, q) - want(q, p)) * 0.6;
    out.push({ a: p.n, b: q.n, ta: p.t, tb: q.t, off, near, grow: [p.grow, q.grow], first: [first(p, q, 3), first(q, p, 3)], coast: [p.coast, q.coast], mid: [want(p, q), want(q, p)] });
  }
  out.sort((p, q) => p.off - q.off || p.ta - q.ta);
  return out.slice(0, PLANET.home.pairs);
}

/* ------------------------------------------------------------------ the map of one game */

/** The World map (generateMap): what generateMap returns, with `region` and `world`. */
function worldMap(seed, W, H, cfg) {
  const A = worldLayout(), N = A.N, id = (i, j) => j * W + i, nb = A.nb, RPR = RESOURCE_PRESETS[cfg.rich ?? DEFAULT_RICH], TPR = TERRAIN_PRESETS[cfg.rough ?? DEFAULT_ROUGH];
  const terrain = new Uint8Array(N), res = new Uint8Array(N), amt = new Uint8Array(N), elev = new Uint8Array(N), ramp = new Uint8Array(N), fert = new Uint8Array(N);
  const rng = makeRng((seed ^ 0x17aca1) >>> 0), sE = seed * 19 + 23, sH = seed * 7 + 11, sL = seed * 3 + 5, sW = seed * 11 + 17, X = (t) => t % W, Y = (t) => (t / W) | 0, G = (t) => WORLD_GROUND[A.list[A.terr[t]].reg];
  // 1) The homes: one of the fair pairs, either way round.
  // (Or the one picked in the setup: WORLD_STARTS. The seed is asked either way, so the rest of its planet is the same.)
  const usual = A.pairs[Math.floor(rng() * A.pairs.length)] || A.pairs[0], flip = rng() < 0.5, pick = worldStart(cfg.landing), P = pick || usual, turn = pick ? cfg.landing < 0 : flip, home = turn ? [P.b, P.a] : [P.a, P.b], bases = (turn ? [P.tb, P.ta] : [P.ta, P.tb]).map((t) => ({ x: X(t), y: Y(t) }));
  const dHome = new Float32Array(N).fill(999);
  for (let t = 0; t < N; t++) for (const b of bases) dHome[t] = Math.min(dHome[t], dist(X(t), Y(t), b.x, b.y));
  // Tiles from the nearest border between two territories (thirds of a tile).
  const rivers = new Uint8Array(N), edge = A.far((t) => { let e = false; if (A.land[t]) nb(t, (u) => { if (A.land[u] && A.terr[u] !== A.terr[t]) e = true; }); return e; }), SHELF = PLANET.home.shelf;
  // 2) Land, hills, crags and lakes. Hills stand back from the shore, so there is level ground for Ports all along it.
  { const w = A.far((t) => A.river[t] === 1); for (let t = 0; t < N; t++) if (w[t] < 10) rivers[t] = 1; } // (no lake beside a river)
  for (let t = 0; t < N; t++) {
    if (!A.land[t]) { terrain[t] = T_WATER; continue; }
    const i = X(t), j = Y(t), g = G(t), s = A.shore[t] / 3, m = A.high[t] / 10, e = m * 0.9 + (fbm(i / TPR.scale, j / TPR.scale, sE, 3) - 0.5) * 0.7 + g.hill, top = Math.min(m > 0.45 ? 2 : g.top, TPR.levels - 1);
    elev[t] = Math.min(top, (e > 0.2 ? 1 : 0) + (e > 0.42 ? 1 : 0), Math.floor(Math.max(0, s - 1.5) / 2.2));
    if (A.river[t] && dHome[t] > 8) { terrain[t] = T_WATER; elev[t] = 0; continue; }
    if (dHome[t] < SHELF) { elev[t] = 0; continue; }
    // (A range: its ridge crags, broken here and there; the foothills are the levels above.)
    if (m + (fbm(i / 4.5, j / 4.5, sH + 5, 3) - 0.5) * 0.55 > 0.62) { terrain[t] = T_ROCK; continue; }
    const crag = fbm(i / 8.5, j / 8.5, sH, 4) + g.crag - 0.02 > TPR.rock, wall = edge[t] < 4 && s > 2.5 && fbm(i / 6, j / 6, sW, 2) > 1.03 - g.wall, pool = g.lake && !rivers[t] && s > 4 && edge[t] > 6 && dHome[t] > SHELF + 3 && fbm(i / 7, j / 7, sL, 3) < g.lake;
    if (crag || wall) terrain[t] = T_ROCK; else if (pool) terrain[t] = T_WATER; // (in the Cinderlands it is lava: lavaWater)
    if ((j < 1 || j > H - 2) && fbm(i / 4, j / 4, sW + 1, 2) > 0.42) terrain[t] = T_ROCK; // (the ice piles up at the poles)
  }
  // The banks of a river are level with it.
  for (let t = 0; t < N; t++) if (A.river[t] && terrain[t] === T_WATER) nb(t, (u) => { elev[u] = 0; });
  // Fords (in the Cinderlands, where a river is lava, a tongue of cold crust), every dozen tiles or so, two tiles wide; and the bars.
  const ford = new Uint8Array(N), wade = (t) => { if (G(t) === WORLD_GROUND.cinder) terrain[t] = T_GROUND; else ford[t] = 1; }, dry = (t) => A.land[t] && terrain[t] === T_GROUND;
  {
    const c = [], got = [];
    for (let t = W; t < N - W; t++) if (A.river[t] && terrain[t] === T_WATER && ((dry(t - 1) && dry(t + 1)) || (dry(t - W) && dry(t + W)))) c.push([hash2(X(t), Y(t), seed + 41), t]);
    c.sort((a, b) => a[0] - b[0] || a[1] - b[1]);
    for (const [, t] of c) { if (got.some((q) => dist2(X(q), Y(q), X(t), Y(t)) < 81)) continue; got.push(t); const across = dry(t - 1) && dry(t + 1), two = [t + (across ? W : 1), t - (across ? W : 1)].find((u) => A.river[u] && (across ? dry(u - 1) && dry(u + 1) : dry(u - W) && dry(u + W))); wade(t); if (two !== undefined) wade(two); }
    for (let t = 0; t < N; t++) if (A.bar[t]) ford[t] = 1;
  }
  const ground = (t) => terrain[t] === T_GROUND || ford[t] === 1;
  // Every border the atlas has by land has a way through on foot, from the one territory straight into the other: a pass where there is none, a ford over a river.
  {
    const T = A.terr, pairs = new Set();
    for (let t = 0; t < N; t++) if (A.land[t]) nb(t, (u) => { if (A.land[u] && T[u] > T[t]) pairs.add(T[t] * 99 + T[u]); });
    for (const k of [...pairs].sort((a, b) => a - b)) {
      const a = Math.floor(k / 99), b = k % 99, D = new Float64Array(N).fill(Infinity), prev = new Int32Array(N).fill(-1), Q = [];
      const put = (t, d, p) => { D[t] = d; prev[t] = p; const n = Math.floor(d); (Q[n] || (Q[n] = [])).push(t); };
      // (From the largest ground of the one to the largest of the other, crags and water dear, a shorter way cheaper; a little different each game.)
      const body = (n) => { const seen = new Uint8Array(N); let best = []; for (let s = 0; s < N; s++) { if (T[s] !== n || seen[s] || !A.land[s] || !ground(s)) continue; const q = [s]; seen[s] = 1; for (let h = 0; h < q.length; h++) nb(q[h], (u) => { if (!seen[u] && T[u] === n && A.land[u] && ground(u)) { seen[u] = 1; q.push(u); } }); if (q.length > best.length) best = q; } return best; };
      const from = body(a), to = new Set(body(b));
      if (!from.length || !to.size) continue;
      for (const t of from) put(t, 0, -1);
      let hit = -1;
      for (let n = 0; n < Q.length && hit < 0; n++) for (let h = 0; Q[n] && h < Q[n].length; h++) { const t = Q[n][h]; if (Math.floor(D[t]) !== n) continue; if (to.has(t)) { hit = t; break; } nb(t, (u) => { if (!A.land[u] || (T[u] !== a && T[u] !== b)) return; const d = D[t] + (ground(u) ? 0 : 1 + 2 * hash2(X(u), Y(u), seed + 17)); if (d < D[u]) put(u, d, t); }); }
      const open = (t) => { if (A.river[t] && terrain[t] === T_WATER) wade(t); else if (!ground(t)) { terrain[t] = T_GROUND; elev[t] = Math.min(elev[t], 1); } };
      for (let t = hit; t >= 0; t = prev[t]) { if (ground(t)) continue; open(t); for (const u of [t + 1, t + W]) if (u < N && X(u) >= X(t) && A.land[u] && terrain[u] === T_ROCK) open(u); }
    }
  }
  // (Specks of rock and puddles go; a lake is level with its shore.)
  for (const kind of [T_ROCK, T_WATER]) {
    const seen = new Uint8Array(N);
    for (let t = 0; t < N; t++) {
      if (terrain[t] !== kind || !A.land[t] || seen[t] || (A.river[t] && kind === T_WATER)) continue;
      const q = [t]; seen[t] = 1;
      for (let h = 0; h < q.length; h++) nb(q[h], (u) => { if (terrain[u] === kind && A.land[u] && !seen[u]) { seen[u] = 1; q.push(u); } });
      if (q.length < (kind === T_ROCK ? 2 : 5)) for (const u of q) terrain[u] = T_GROUND;
    }
  }
  // Every tile of a continent can be walked to: ground shut in by crags or a lake is opened to the rest by the shortest way, or, if it is tiny, becomes crag.
  const parts = () => { const c = new Int32Array(N).fill(-1), l = []; for (let t = 0; t < N; t++) { if (!ground(t) || c[t] >= 0) continue; const q = [t]; c[t] = l.length; for (let h = 0; h < q.length; h++) nb(q[h], (u) => { if (ground(u) && c[u] < 0) { c[u] = l.length; q.push(u); } }); l.push(q); } return { c, l }; };
  for (let pass = 0; pass < 6; pass++) {
    const { c, l } = parts();
    let more = false;
    for (const q of l.slice().sort((a, b) => a.length - b.length)) {
      const own = c[q[0]], prev = new Map(q.map((t) => [t, -1])), f = q.slice();
      let hit = -1;
      for (let h = 0; h < f.length && hit < 0; h++) nb(f[h], (u) => { if (hit >= 0 || prev.has(u) || !A.land[u]) return; prev.set(u, f[h]); if (ground(u) && c[u] !== own) hit = u; else f.push(u); });
      if (hit < 0) continue; // (the largest part of its island: nothing left to join)
      if (q.length < 14) { for (const t of q) terrain[t] = T_ROCK; more = true; continue; }
      if (l.some((o) => o !== q && o.length === q.length && c[o[0]] < own)) continue;
      for (let t = prev.get(hit); t >= 0 && c[t] !== own; t = prev.get(t)) { if (A.river[t] && terrain[t] === T_WATER) wade(t); else terrain[t] = T_GROUND; more = true; nb(t, (u) => { if (A.land[u] && terrain[u] === T_ROCK && hash2(X(u), Y(u), sW) < 0.6) terrain[u] = T_GROUND; }); }
      break; // (one at a time: the parts have changed)
    }
    if (!more) break;
  }
  // 3) Levels: specks absorbed, a level a step, then the ramps: enough to join every shelf, and more along the long cliffs.
  const shelves = () => { const c = new Int32Array(N).fill(-1), l = []; for (let t = 0; t < N; t++) { if (!ground(t) || c[t] >= 0) continue; const q = [t]; c[t] = l.length; for (let h = 0; h < q.length; h++) nb(q[h], (u) => { if (ground(u) && c[u] < 0 && elev[u] === elev[t]) { c[u] = l.length; q.push(u); } }); l.push(q); } return { c, l }; };
  for (let pass = 0; pass < 2; pass++) for (const q of shelves().l) if (q.length < 12) { const n = {}; for (const t of q) nb(t, (u) => { if (ground(u) && elev[u] !== elev[t]) n[elev[u]] = (n[elev[u]] || 0) + 1; }); const b = Object.keys(n).sort((x, y) => n[y] - n[x] || x - y)[0]; if (b !== undefined) for (const t of q) elev[t] = +b; }
  for (let on = true; on;) { on = false; for (let t = 0; t < N; t++) if (ground(t)) nb(t, (u) => { if (ground(u) && elev[u] + 1 < elev[t]) { elev[t] = elev[u] + 1; on = true; } }); }
  {
    const { c } = shelves(), up = Array.from({ length: N }, (_, k) => k), find = (k) => { while (up[k] !== k) k = up[k] = up[up[k]]; return k; }, cand = [];
    for (let t = 0; t < N; t++) if (ground(t)) nb(t, (u) => { if (ground(u) && elev[u] === elev[t] + 1) cand.push([hash2(t, u - t + 3 * W, seed), t, u]); });
    cand.sort((a, b) => a[0] - b[0] || a[1] - b[1]);
    const lay = (t, u) => {
      ramp[t] = 1; up[find(c[t])] = find(c[u]);
      const s = Math.abs(u - t) === 1 ? W : 1;
      for (const d of [s, -s]) { const a = t + d, b = u + d; if (a >= 0 && b >= 0 && a < N && b < N && Math.abs(X(a) - X(t)) < 2 && ground(a) && ground(b) && !ramp[a] && elev[a] === elev[t] && elev[b] === elev[u]) { ramp[a] = 1; break; } }
    };
    for (const [, t, u] of cand) if (find(c[t]) !== find(c[u])) lay(t, u);
    const close = (t, r) => { for (let y = Math.max(0, Y(t) - r); y <= Math.min(H - 1, Y(t) + r); y++) for (let x = Math.max(0, X(t) - r); x <= Math.min(W - 1, X(t) + r); x++) if (ramp[id(x, y)]) return true; return false; };
    for (const [, t, u] of cand) if (!close(t, Math.max(6, TPR.gap - 1)) && hash2(t, u, seed + 7) < 0.6) lay(t, u);
  }
  // 4) Deposits. Each home the same: the standard colony's starter fields and the first ones past its border.
  const dens = RPR.density, sD = clamp(dens, 0.7, 1.15), taken = [];
  const free = (t) => terrain[t] === T_GROUND && !res[t] && !fert[t] && !ramp[t];
  /** A field of `want` tiles about (x, y): the free ones nearest it, a little ragged, on its level. Returns how many. */
  const lay = (x, y, type, want, room, any) => {
    const l = [], c = [];
    for (let j = Math.max(1, Math.floor(y - room)); j <= Math.min(H - 2, y + room); j++) for (let i = Math.max(1, Math.floor(x - room)); i <= Math.min(W - 2, x + room); i++) { const d = dist2(i, j, x, y); if (d <= room * room && free(id(i, j)) && dHome[id(i, j)] > 3.9) l.push([d + hash2(i, j, seed + type) * 1.6, id(i, j)]); }
    l.sort((a, b) => a[0] - b[0] || a[1] - b[1]);
    const e = l.length ? elev[l[0][1]] : 0;
    for (const [, t] of l) { if (c.length >= want) break; if (any || elev[t] === e) c.push(t); }
    for (const t of c) { if (type < 0) fert[t] = 1; else res[t] = type; }
    taken.push([x, y]);
    return c.length;
  };
  const start = [[-6, -2, R_STALK, 13, 3.6], [-4, 4, R_STALK, 5, 2.6], [6, 0, R_BOULDER, 8, 3], [2, 5, R_BOULDER, 3, 2.4], [-4, -5, R_ORE, 5, 3], [4, -5, R_CRYSTAL, 5, 3], [0, -7.5, -1, 11, 3],
    [8, -11, R_ORE, 7, 4], [-9, -10, R_CRYSTAL, 6, 4], [1, -13, R_OIL, 4, 4]];
  // (Turned and mirrored the way that puts the most of them on land: the coast is a dozen tiles off.)
  for (const [k, b] of bases.entries()) {
    let best = null, bs = -1;
    for (let q = 0; q < 8; q++) {
      const at = (dx, dy) => { const [x, y] = q & 4 ? [dy, dx] : [dx, dy]; return [b.x + (q & 1 ? -x : x), b.y + (q & 2 ? -y : y)]; };
      let n = hash2(q, k, seed) * 0.9;
      for (const [dx, dy, , , room] of start) { const [x, y] = at(dx, dy), r = Math.ceil(room); for (let v = -r; v <= r; v++) for (let u = -r; u <= r; u++) { const i = Math.round(x + u), j2 = Math.round(y + v); if (i > 0 && j2 > 0 && i < W - 1 && j2 < H - 1 && ground(id(i, j2))) n++; } }
      if (n > bs) { bs = n; best = at; }
    }
    for (const [dx, dy, type, want, room] of start) {
      const m = Math.max(3, Math.round(want * (want > 4 ? sD / 0.88 : 1)));
      for (let r = room, left = m; left > m / 2 && r < room + 9; r += 2) left -= lay(...best(dx, dy), type, left, r, true); // (on the water: the nearest dry ground)
    }
  }
  // Every territory its own fields (WORLD_GROUND, by its size), spread out; the home ones fewer, since they have the starter fields.
  const kinds = [['oil', R_OIL, 4], ['ore', R_ORE, 6], ['crystal', R_CRYSTAL, 5], ['soil', -1, 11], ['stone', R_BOULDER, 7], ['stalk', R_STALK, 14]];
  const own = A.list.map(() => []);
  for (let t = 0; t < N; t++) if (free(t) && dHome[t] > 18 && A.shore[t] > 4) own[A.terr[t]].push(t);
  A.list.forEach((T, n) => {
    const g = WORLD_GROUND[T.reg], k = Math.max(0.45, T.n / 440) * Math.sqrt(dens / 0.78) * (home.includes(n) ? 0.55 : 1);
    for (const [key, type, size] of kinds) {
      let m = g[key] * k; m = Math.max(home.includes(n) ? 0 : key === 'soil' ? 0 : key === 'oil' && T.n < 300 ? 0 : 1, Math.floor(m) + (rng() < m - Math.floor(m) ? 1 : 0));
      for (; m > 0; m--) for (let tries = 0, gap = 5; tries < 60; tries++, gap = tries > 20 ? (tries > 40 ? 2.2 : 3.4) : 5) {
        const t = own[n][Math.floor(rng() * own[n].length)];
        if (t === undefined) break;
        if (!free(t) || taken.some(([x, y]) => dist2(x, y, X(t), Y(t)) < gap * gap)) continue;
        lay(X(t), Y(t), type, Math.round(size * (0.8 + rng() * 0.5)), 3.4);
        break;
      }
    }
  });
  // Uranium (the Nuclear race): as many near each home, at the same distances, and the rest out where neither is.
  if (cfg.nuke) {
    const spot = (f) => { let b = -1, bs = Infinity; for (let t = 0; t < N; t++) { if (!free(t) || A.shore[t] < 6) continue; const s = f(t); if (s < bs) { bs = s; b = t; } } if (b >= 0) res[b] = R_URANIUM; return b; };
    for (const [k, b] of bases.entries()) { const T = worldTravel(A, id(b.x, b.y)); for (const d of [15, 24, 33]) spot((t) => Math.abs(T[t] - d) + hash2(X(t), Y(t), seed + d + k) * 4); }
    const got = [];
    for (let k = 0; k < 6; k++) { const t = spot((u) => (A.list[A.terr[u]].cont === A.list[home[0]].cont || A.list[A.terr[u]].cont === A.list[home[1]].cont ? 60 : 0) + (dHome[u] < 47 ? 90 : 0) + hash2(X(u), Y(u), seed + 90 + k) * 30 + got.reduce((s, g) => s + Math.max(0, 14 - dist(X(g), Y(g), X(u), Y(u))) * 5, 0)); if (t >= 0) got.push(t); }
  }
  // How much each holds: more the further from both homes (as on every map).
  for (let t = 0; t < N; t++) if (res[t]) amt[t] = clamp(Math.round(RES[res[t]].amount * (res[t] === R_URANIUM ? 1 : RPR.amount) * (RICH_TYPES.includes(res[t]) ? 1 + FRONTIER_RICH * clamp((dHome[t] - RICH_FROM) / 40, 0, 1) : 1)), 1, 255);
  // The biome of every tile (the open sea has its nearest land's, and says it is sea).
  const region = new Uint8Array(N);
  for (let t = 0; t < N; t++) region[t] = BIOME_ORDER.indexOf(CONT_REGIONS[A.list[A.terr[t]].reg][1]) + (A.land[t] ? 0 : WORLD_SEA);
  return { terrain, res, amt, grow: new Float32Array(N).fill(1), elev, ramp, fert, bases, spare: null, choke: null, lava: null, ford, tidal: null, fault: null, volcano: null, region, world: { v: PLANET.ver, home: home.map((n) => A.list[n].k) } };
}

/* ------------------------------------------------------------------ what newGame puts on it */

/** The biome whose plants tile (i, j) has: its region's, mixed with its neighbour's for a few tiles either side of a border. */
function worldPlants(i, j) {
  const sd = S.seed % 100000, x = clamp(i + Math.round((hash2(i, j, sd + 311) - 0.5) * 6), 0, S.W - 1), y = clamp(j + Math.round((hash2(j, i, sd + 313) - 0.5) * 6), 0, S.H - 1), u = y * S.W + x;
  return biomeAt(S.region[u] & WORLD_SEA ? j * S.W + i : u);
}
/** Open ground with nothing on it, level for two tiles round (at least `room` of the 25), where a mast, a relay or a Trade Post can stand. */
function worldOpen(t, room) {
  const i = t % S.W, j = (t / S.W) | 0;
  if (i < 3 || j < 3 || i > S.W - 4 || j > S.H - 4 || S.terrain[t] !== T_GROUND || S.res[t] || S.fert[t] || S.ramp[t] || S.road[t] || S.bAt[t] || lmWhy(t)) return false;
  let n = 0;
  for (let y = -2; y <= 2; y++) for (let x = -2; x <= 2; x++) { const u = t + y * S.W + x; if (S.terrain[u] === T_GROUND && !S.ramp[u] && !S.bAt[u] && S.elev[u] === S.elev[t] && !lmWhy(u)) n++; }
  return n >= room;
}
/** The best open tile of territory n for `score` (the lowest), away from the bases and what `off` lists ([x, y, tiles]); -1 none. */
function worldSpot(n, score, off) {
  const A = worldLayout();
  for (const room of [21, 15, 9]) {
    let b = -1, bs = Infinity;
    for (let t = 0; t < A.N; t++) {
      if (A.terr[t] !== n || !A.land[t]) continue;
      const s = score(t);
      if (s >= bs || !worldOpen(t, room) || off.some(([x, y, r]) => dist2(x, y, t % A.W, (t / A.W) | 0) < r * r)) continue;
      bs = s; b = t;
    }
    if (b >= 0) return b;
  }
  return -1;
}
/** The ground a colony walks on: the tiles reached on foot from each Command Base and from the middle of every other land. */
function worldWalk() {
  const A = worldLayout(), w = new Uint8Array(A.N), start = [...S.players.filter((P) => !P.absent).map((P) => getE(P.lander)), ...A.list].filter(Boolean);
  for (const b of start) { let t = b.y * A.W + b.x; if (S.terrain[t] !== T_GROUND) continue; if (w[t]) continue; const m = walkFrom({ x: b.x, y: b.y }, true); let n = 0; for (let u = 0; u < A.N; u++) n += m[u]; if (n >= 60) for (let u = 0; u < A.N; u++) if (m[u]) w[u] = 1; }
  return w;
}
/** Each colony's travel to every tile (worldTravel), from its Command Base. */
function worldFrom() { const A = worldLayout(); return S.players.filter((P) => !P.absent && !P.wild).map((P) => getE(P.lander)).map((L) => worldTravel(A, tIdx(L.x, L.y))); }

/** The landmarks, each in the territory the atlas gives it (PLANET_SHAPE.marks), as near its place there as there is room. Before the Trade Posts, which keep off them. */
function worldLandmarks(seed) {
  const A = worldLayout();
  // (Where each continent is walked from: its colony's Command Base, or open ground in the middle of a territory of its own.)
  const from = [0, 1, 2].map((c) => { const L = S.players.filter((P) => !P.absent).map((P) => getE(P.lander)).find((q) => q && A.list[A.terr[tIdx(q.x, q.y)]].cont === c); return L ? tIdx(L.x, L.y) : (A.list.filter((t) => t.cont === c && !t.ice).sort((a, b) => b.n - a.n).find((t) => S.terrain[t.c] === T_GROUND) || {}).c; });
  const Ls = S.world.home.map((k) => A.list.find((t) => t.k === k)).map((t, q) => getE(S.players[q].lander) || t), away = PLANET.home.round, was = S.res.slice();
  for (const [lm, [k, mx, my]] of Object.entries(PLANET_SHAPE.marks)) {
    const n = A.list.findIndex((q) => q.k === k), t = A.list[n];
    if (!LANDMARKS[lm] || !t || S.world.home.includes(k)) continue;
    // (Out of a home's own country, if its territory has room: the Spire's Crystal is nobody's start.)
    let x = mx, y = my, bs = Infinity;
    if (Ls.some((L) => dist2(L.x, L.y, x, y) < away * away)) for (let u = 0; u < A.N; u++) { if (A.terr[u] !== n || A.shore[u] < 15) continue; const i = u % A.W, j = (u / A.W) | 0, s = dist(i, j, mx, my) + Ls.reduce((q, L) => q + Math.max(0, away - dist(i, j, L.x, L.y)) * 2, 0); if (s < bs) { bs = s; x = i; y = j; } }
    const at = { x, y, n, terr: A.terr, from: [from[t.cont]].filter((q) => q !== undefined) };
    // (Passenger Town has all its streets: with no room for them as the land lies, a little of it is cleared; the compact one only where that would be a lot.)
    if (lm === 'town') { for (const size of [0, 1]) if (lmSetup(lm, seed + n, false, { ...at, size }) || worldTownRoom(seed, { ...at, size })) break; continue; }
    lmSetup(lm, seed + n, false, at);
  }
  // (Where there is no room for that, Geyser Field beside Ringfall: none of what it brings on a home's own ground.)
  for (const L of Ls) for (let t = 0; t < A.N; t++) if (S.res[t] && !was[t] && dist2(t % A.W, (t / A.W) | 0, L.x, L.y) <= 225) { S.res[t] = 0; S.amt[t] = 0; }
  worldEven(seed);
}
/**
 * Room for Passenger Town (`at.size`: the whole of it, 0, or the compact one, 1) where the land leaves none (the owner's call, Dec 23 2026): the spot in its territory (`at`: lmSetup's)
 * that wants the least cleared, near its mark. Rock under it goes, a terrace that runs across it is evened to the level most of it has, and
 * both leave a ragged edge, not a square one. Never a river, a lake, the shore, a ford, another landmark, a nest, a Command Base's
 * ground or where the territory's mast will stand (`mast` tiles clear of it; only where nothing else will do, it moves aside), and nothing that could be walked before is shut off (WORLD_TOWN; within `by` tiles, not even
 * the short way). Returns the town, or null: more than `most` tiles to move.
 */
const WORLD_TOWN = { most: [26, 14], tries: 40, by: 7, base: 7, mast: 2 };
function worldTownRoom(seed, at) { return worldTownAt(seed, at, WORLD_TOWN.mast) || worldTownAt(seed, at, -9); }
function worldTownAt(seed, at, clear) {
  const A = worldLayout(), W = A.W, H = A.H, C = WORLD_TOWN, up = 3, down = at.size ? 0 : 3, T = A.list[at.n], bases = S.players.filter((P) => !P.absent).map((P) => getE(P.lander)).filter(Boolean);
  const taken = new Set(S.landmarks.flatMap((L) => [...L.area, ...L.water, ...L.rock])), nests = S.buildings.filter((b) => !b.dead && BDEFS[b.type].wild), walk = worldWalk();
  const fixed = (t) => !A.land[t] || A.river[t] || S.terrain[t] === T_WATER || (S.ford && S.ford[t]) || (S.lava && S.lava[t]) || S.road[t] || S.bAt[t] || taken.has(t);
  const area = []; for (let y = -up; y <= down; y++) for (let x = -4; x <= 4; x++) area.push([x, y]); // (its own ground, and the ring of open ground round what blocks the way)
  const mast = worldSpot(at.n, (u) => (walk[u] ? dist(u % W, (u / W) | 0, T.x, T.y) : 999), []), l = [];
  for (let j = 8; j < H - 8; j++) for (let i = 9; i < W - 9; i++) {
    if (A.terr[tIdx(i, j)] !== at.n || nests.some((b) => Math.max(Math.abs(b.x - i), Math.abs(b.y - j)) <= 6)) continue;
    if (mast >= 0 && Math.abs((mast % W) - i) <= 4 + clear && ((mast / W) | 0) - j <= down + clear && j - ((mast / W) | 0) <= up + clear) continue;
    const lv = [0, 0, 0, 0, 0, 0, 0, 0]; let rock = 0, ramps = 0, field = 0, ok = true;
    for (const [x, y] of area) {
      const t = tIdx(i + x, j + y);
      if (fixed(t) || bases.some((b) => Math.max(Math.abs(b.x - i - x), Math.abs(b.y - j - y)) < C.base)) { ok = false; break; }
      if (S.terrain[t] === T_ROCK) rock++; else lv[S.elev[t]]++;
      if (S.ramp[t]) ramps++;
      if (S.res[t] || S.fert[t]) field++;
    }
    if (!ok) continue;
    const e = lv.indexOf(Math.max(...lv)), off = area.length - rock - lv[e];
    if (rock + off + ramps <= C.most[at.size]) l.push([rock + off * 1.2 + ramps * 1.5 + field * 0.15 + dist(i, j, at.x, at.y) * 0.4, i, j, e]);
  }
  l.sort((a, b) => a[0] - b[0] || a[2] - b[2] || a[1] - b[1]);
  for (const [, i, j, e] of l.slice(0, C.tries)) {
    const was = new Map(), field = area.map(([x, y]) => tIdx(i + x, j + y)).map((t) => [t, S.res[t], S.amt[t], S.fert[t]]), put = (t, g, v, r) => { if (!was.has(t)) was.set(t, [S.terrain[t], S.elev[t], S.ramp[t]]); S.terrain[t] = g; S.elev[t] = v; S.ramp[t] = r; };
    const undo = () => { for (const [t, [g, v, r]] of was) { S.terrain[t] = g; S.elev[t] = v; S.ramp[t] = r; } }, inn = new Set(area.map(([x, y]) => tIdx(i + x, j + y)));
    const before = lmReach(at.from), parts = worldParts(i, j, C.by);
    for (const t of inn) if (S.terrain[t] !== T_GROUND || S.elev[t] !== e || S.ramp[t]) put(t, T_GROUND, e, 0);
    // (The edge, ragged: what touches a tile that was moved goes too, here and there, and now and then one more behind it.)
    let ring = [...was.keys()];
    for (const share of [0.6, 0.3]) {
      const next = [];
      for (const t of ring) A.nb(t, (u) => {
        if (inn.has(u) || was.has(u) || fixed(u) || S.ramp[u] || S.res[u] || S.fert[u] || (S.terrain[u] === T_GROUND && S.elev[u] === e) || hash2(u % W, (u / W) | 0, seed + 977) >= share) return;
        let level = true; A.nb(u, (q) => { if (S.terrain[q] === T_GROUND && (Math.abs(S.elev[q] - e) > 1 || (S.ramp[q] && !inn.has(q)))) level = false; });
        if (level) { put(u, T_GROUND, e, 0); next.push(u); }
      });
      ring = next;
    }
    // (A level a step, as everywhere: what stands two over it, or under, comes a level nearer.)
    let fine = true;
    const steps = [...was.keys()];
    for (let h = 0; h < steps.length && fine; h++) if (S.terrain[steps[h]] === T_GROUND) A.nb(steps[h], (u) => {
      const v = S.elev[steps[h]], d = S.elev[u] - v;
      if (S.terrain[u] !== T_GROUND || Math.abs(d) < 2) return;
      if (inn.has(u) || fixed(u) || was.size > area.length) fine = false; else { put(u, T_GROUND, v + Math.sign(d), S.ramp[u]); steps.push(u); }
    });
    // (A lone rock left over goes with the rest; a ramp that leads nowhere now is level ground.)
    const round = new Set(); for (const t of was.keys()) A.nb(t, (u) => { if (!was.has(u)) round.add(u); });
    for (const t of round) {
      if (S.terrain[t] === T_ROCK && !fixed(t)) { let alone = true; A.nb(t, (u) => { if (S.terrain[u] === T_ROCK) alone = false; }); if (alone) put(t, T_GROUND, e, 0); }
      if (S.ramp[t]) { let up = false; A.nb(t, (u) => { if (S.terrain[u] === T_GROUND && S.elev[u] === S.elev[t] + 1) up = true; }); if (!up) put(t, S.terrain[t], S.elev[t], 0); }
    }
    if (fine) { const after = lmReach(at.from); fine = before.every((b, k) => b.seen.every((v, t) => !v || after[k].seen[t])); }
    if (fine) { const now = worldParts(i, j, C.by); fine = parts.every((q) => q.filter((t) => !inn.has(t)).every((t, k, a) => now.of.get(t) === now.of.get(a[0]))); }
    const L = fine && lmSetup('town', seed + at.n, false, { ...at, x: i, y: j });
    if (L && L.x === i && L.y === j) return L; // (there, not beside it)
    if (L) { lmUnlay(L); S.landmarks.pop(); _lm.of = null; for (const [t, r, a, f] of field) { S.res[t] = r; S.amt[t] = a; S.fert[t] = f; } }
    undo();
  }
  computeZones();
  return null;
}
/** The ground within r tiles of (i, j)'s town by what can be walked without leaving it: lists of tiles, and `of`: each tile's. */
function worldParts(i, j, r) {
  const A = worldLayout(), out = [], of = new Map(), on = (t) => Math.abs((t % A.W) - i) <= 4 + r && Math.abs(((t / A.W) | 0) - j) <= 3 + r && groundLike(t);
  for (let y = Math.max(0, j - 3 - r); y <= Math.min(A.H - 1, j + 3 + r); y++) for (let x = Math.max(0, i - 4 - r); x <= Math.min(A.W - 1, i + 4 + r); x++) {
    const s = tIdx(x, y); if (of.has(s) || !on(s)) continue;
    const q = [s]; of.set(s, out.length);
    for (let h = 0; h < q.length; h++) A.nb(q[h], (u) => { if (!of.has(u) && on(u) && canStep(q[h], u)) { of.set(u, out.length); q.push(u); } });
    out.push(q);
  }
  out.of = of;
  return out;
}
/** The country round the two homes evened out, once the landmarks are down (the Ring Shard Spire brings Crystal): more fields for the one that has less of a thing. */
function worldEven(seed) {
  const A = worldLayout(), H = PLANET.home, N = A.N, W = A.W, rng = makeRng((seed ^ 0x5eed17) >>> 0), Ls = S.players.filter((P) => !P.absent && !isWild(P.id)).map((P) => getE(P.lander));
  if (Ls.length !== 2) return;
  const d2 = (t, x, y) => dist2(t % W, (t / W) | 0, x, y), cont = (t) => A.list[A.terr[t]].cont, free = (t) => S.terrain[t] === T_GROUND && !S.res[t] && !S.fert[t] && !S.ramp[t] && !S.bAt[t] && !lmWhy(t);
  const about = Ls.map((L) => { const l = []; for (let t = 0; t < N; t++) if (A.land[t] && d2(t, L.x, L.y) <= H.round * H.round && cont(t) === cont(tIdx(L.x, L.y))) l.push(t); return l; }), RPR = RESOURCE_PRESETS[S.settings.rich ?? DEFAULT_RICH];
  const count = (type) => about.map((l) => l.reduce((s, t) => s + (type < 0 ? S.fert[t] : S.res[t] === type ? 1 : 0), 0));
  // (A landmark laid over one of the starting fields: another, as near.)
  for (const [type, size] of [[R_ORE, 5], [R_CRYSTAL, 5], [R_OIL, 4], [R_BOULDER, 6], [R_STALK, 8]]) {
    const n = Ls.map((L, k) => about[k].reduce((q, t) => q + (S.res[t] === type && d2(t, L.x, L.y) <= 225 ? 1 : 0), 0)), k = n[0] <= n[1] ? 0 : 1, L = Ls[k];
    if (n[k] >= n[1 - k] * 0.5) continue;
    const off = (t) => Math.abs(Math.sqrt(d2(t, L.x, L.y)) - 11), open = about[k].filter((t) => free(t) && d2(t, L.x, L.y) >= 49 && d2(t, L.x, L.y) <= 256), at = open.sort((a, b) => off(a) - off(b) || a - b)[0];
    if (at === undefined) continue;
    for (const t of open.sort((a, b) => d2(a, at % W, (at / W) | 0) - d2(b, at % W, (at / W) | 0) || a - b).slice(0, size - n[k])) { S.res[t] = type; S.amt[t] = clamp(Math.round(RES[type].amount * RPR.amount), 1, 250); S.grow[t] = 1; }
  }
  for (const [type, size] of [[R_ORE, 6], [R_CRYSTAL, 5], [R_OIL, 4], [R_BOULDER, 7], [R_STALK, 12], [-1, 9]]) for (let tries = 0; tries < 400; tries++) {
    const n = count(type), lo = n[0] <= n[1] ? 0 : 1, l = about[lo], L = Ls[lo];
    if (n[lo] >= n[1 - lo] * H.even) break;
    const t = l[Math.floor(rng() * l.length)];
    if (!free(t) || A.shore[t] < 5 || d2(t, L.x, L.y) < 256) continue;
    // (A clear field of its own: nothing else within two tiles, or one once room is short.)
    const x = t % W, y = (t / W) | 0, gap = tries < 250 ? 2 : 1, c = [];
    let ok = true;
    for (let v = -gap - 1; v <= gap + 1; v++) for (let u = -gap - 1; u <= gap + 1; u++) { if (!inMap(x + u, y + v)) { ok = false; continue; } const q = tIdx(x + u, y + v), r = u * u + v * v; if (r <= gap * gap && (S.res[q] || S.fert[q])) ok = false; if (r <= (gap + 0.5) * (gap + 0.5) + 0.5 && free(q) && S.elev[q] === S.elev[t]) c.push([r + rng() * 1.5, q]); }
    if (!ok || c.length < Math.min(size, 4)) continue;
    c.sort((a, b) => a[0] - b[0] || a[1] - b[1]);
    for (const [, q] of c.slice(0, Math.min(size, Math.max(2, n[1 - lo] - n[lo])))) { if (type < 0) S.fert[q] = 1; else { S.res[q] = type; S.amt[q] = clamp(Math.round(RES[type].amount * RPR.amount), 1, 250); S.grow[q] = 1; } }
  }
  // (No room for more, by a coast: the other's outlying ones thinned instead.)
  for (const type of [R_ORE, R_CRYSTAL, R_OIL, R_BOULDER, R_STALK]) {
    const n = count(type), hi = n[0] <= n[1] ? 1 : 0, L = Ls[hi];
    let over = Math.floor(n[hi] - n[1 - hi] / H.even);
    for (const t of about[hi].filter((q) => S.res[q] === type && d2(q, L.x, L.y) >= 256).sort((a, b) => d2(b, L.x, L.y) - d2(a, L.x, L.y) || a - b)) { if (over-- <= 0) break; S.res[t] = 0; S.amt[t] = 0; }
  }
}
/** The Trade Posts: the atlas's market on the ground between the colonies, and one on each colony's own continent, as far from the one as from the other. */
function worldPosts() {
  const A = worldLayout(), D = worldFrom(), walk = worldWalk(), out = [], homes = S.world.home.map((k) => A.list.findIndex((t) => t.k === k)), off = S.players.filter((P) => !P.absent).map((P) => getE(P.lander)).map((L) => [L.x, L.y, 14]);
  const add = (t) => { if (t >= 0) { out.push({ id: out.length + 1, x: t % A.W, y: (t / A.W) | 0 }); off.push([t % A.W, (t / A.W) | 0, 12]); } };
  const mid = A.list.map((t, n) => n).filter((n) => !homes.some((h) => A.list[h].cont === A.list[n].cont) && A.list[n].cont < 3), named = mid.filter((n) => PLANET_SHAPE.posts.includes(A.list[n].k));
  const even = (n) => Math.abs(D[0][A.list[n].c] - (D[1] || D[0])[A.list[n].c]), m = (named.length ? named : mid).sort((a, b) => even(a) - even(b))[0];
  if (m !== undefined) add(worldSpot(m, (t) => (walk[t] ? dist(t % A.W, (t / A.W) | 0, A.list[m].x, A.list[m].y) : 999), off));
  homes.forEach((h, k) => {
    if (!D[k]) return; // (Colony: no one there)
    const l = A.list.map((t, n) => n).filter((n) => n !== h && A.list[n].cont === A.list[h].cont && !A.list[n].ice).sort((a, b) => Math.abs(D[k][A.list[a].c] - PLANET.market) - Math.abs(D[k][A.list[b].c] - PLANET.market));
    for (const n of l) { const t = worldSpot(n, (u) => (walk[u] ? Math.abs(D[k][u] - PLANET.market) + dist(u % A.W, (u / A.W) | 0, A.list[n].x, A.list[n].y) * 0.3 : 999), off); if (t >= 0) { add(t); break; } }
  });
  return out;
}
/** The Uplinks (that Victory): in the three territories that are the most even for both colonies taken together, well apart. */
function worldUplinks() {
  const A = worldLayout(), D = worldFrom(), walk = worldWalk(), lean = A.list.map((t) => D[0][t.c] - D[1][t.c]), c = A.list.map((t, n) => n).filter((n) => !S.world.home.includes(A.list[n].k));
  let best = null, bs = Infinity;
  for (let a = 0; a < c.length; a++) for (let b = a + 1; b < c.length; b++) for (let d = b + 1; d < c.length; d++) {
    const P = [c[a], c[b], c[d]].map((n) => A.list[n]), gap = Math.min(dist(P[0].x, P[0].y, P[1].x, P[1].y), dist(P[0].x, P[0].y, P[2].x, P[2].y), dist(P[1].x, P[1].y, P[2].x, P[2].y));
    const s = Math.abs(lean[c[a]] + lean[c[b]] + lean[c[d]]) + Math.min(...[c[a], c[b], c[d]].map((n) => Math.abs(lean[n]))) * 2 + Math.max(0, 40 - gap) * 3;
    if (s < bs) { bs = s; best = [c[a], c[b], c[d]]; }
  }
  const off = (S.posts || []).map((p) => [p.x, p.y, 6]);
  S.uplinks = [];
  for (const n of best || []) { const t = worldSpot(n, (u) => (walk[u] ? dist(u % A.W, (u / A.W) | 0, A.list[n].x, A.list[n].y) : 999), off); if (t >= 0) S.uplinks.push({ id: S.uplinks.length + 1, x: t % A.W, y: (t / A.W) | 0, owner: -1, jam: 0 }); }
  return S.uplinks;
}
/** The territories (ttyPlace: js/territories.js): the atlas's own, names, borders and all, a relay mast by the middle of each on ground its land walks to. */
function worldTerritories() {
  const A = worldLayout(), N = A.N, walk = worldWalk(), m = [], map = [];
  const off = [...(S.posts || []).map((p) => [p.x, p.y, 6]), ...(S.uplinks || []).map((u) => [u.x, u.y, 5])], Ls = S.players.filter((P) => !P.absent && !isWild(P.id)).map((P) => getE(P.lander));
  // (A mast by a home stands TERR.home tiles from its Command Base; anywhere else, by the middle of the land.)
  for (const [n, t] of A.list.entries()) {
    const k = S.world.home.indexOf(t.k), L = k >= 0 ? Ls[k] : null;
    const at = worldSpot(n, (u) => { const x = u % A.W, y = (u / A.W) | 0; if (!walk[u]) return 999; return L ? Math.abs(dist(x, y, L.x, L.y) - TERR.home) + dist(x, y, t.x, t.y) * 0.1 : dist(x, y, t.x, t.y); }, [...off, ...Ls.map((b) => [b.x, b.y, TERR.homeMin])]);
    if (at < 0) return null;
    m.push({ id: n + 1, n: 100 + t.k, x: at % A.W, y: (at / A.W) | 0, o: L ? L.owner : -1, by: -1, c: 0, t: 0, h: L ? L.owner : -1 });
  }
  for (let t = 0; t < N; t++) { const k = map.length; if (k && map[k - 1] === A.terr[t]) map[k - 2]++; else map.push(1, A.terr[t]); }
  S.terr = { m, map, clk: S.players.map(() => 0), lead: -1, wn: 999, pay: 0, post: 1 };
  return S.terr;
}

/* ------------------------------------------------------------------ saves and replays */

/** A save's planet (checkSave): the layer of biomes and the shape it was made with. An older shape plays on, as a replay does: both hold the whole map, and nothing asks for the shape (worldLayout) once a game has begun. */
function worldCheckSave(o, bad) {
  const N = o.W * o.H, w = o.world, sh = SHAPE_PRESETS[(o.settings && o.settings.shape) || 0];
  if (!sh || !sh.world || !Array.isArray(o.region) || o.region.length !== N || !o.region.every((v) => Number.isInteger(v) && v >= 0 && v < 64 && (v & 31) < BIOME_ORDER.length)) bad();
  if (o.settings && o.settings.landing !== undefined && !worldLandingOk(o.settings.landing)) bad();
  if (!w || typeof w !== 'object' || !Number.isInteger(w.v) || w.v < 1 || !Array.isArray(w.home) || w.home.length !== 2 || !w.home.every((k) => Number.isInteger(k) && CONT_TERR[k])) bad();
}
