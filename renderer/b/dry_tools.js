// The working arm of a robot in the Dry Suit and what it holds, for the game to put together (js/ocean-robots-ui.js: suitArm, suitTool): one
// picture, four cells across, each 64 px of the kit's; every part points along +x, as the plain ones drawn in code do (workTool, js/render.js).
//   upper (two cells) | fore (two cells) || blade | drill | hammer | gripper || torch | wrench | screed | joint || finger (one of a gripper's two, bending to +y)
export const CX = { tools: 0 };

export function suits(K) {
  const { L, M, THREE, k, O, rr, poly, ext, disc, rect, strip, E, rubber, orange, dark, black, steel, gun, bright, brass, seam, xturn, xring, boot, lay } = K;
  const cell = (i, j, w = 1) => { const x = (i + w / 2) * 64 - 128, y = (j + 0.5) * 64 - 128, g = lay(x, y, 0); return { parent: g }; };
  const D = (o, q = {}) => ({ ...o, dirt: 0, ...q });

  function tools() {
    K.light('#f4fff8', 2.6, [5, 12, -4]); // (they work in the light of its own lamps)
    { const o = cell(0, 0, 2); xturn([[-60, 0.1], [-60, 4.6], [60, 4.6], [60, 0.1]], 1.2, 0, steel, o); boot(-46, 46, 9.6, 7.8, 1.2, 0, { n: 11, amp: 2.8, w: 5.5, ...o }); }
    { const o = cell(2, 0, 2); xturn([[-60, 0.1], [-60, 5.2], [60, 4.2], [60, 0.1]], 1.2, 0, bright, o); boot(-52, -14, 7.6, 6.4, 1.2, 0, { n: 5, amp: 2.2, w: 4.5, ...o }); xring(34, 5, 5.8, 1.2, 0, orange, o);
      xturn([[-8, 0.1], [-8, 2.6], [22, 2.6], [22, 1.4], [44, 1.4], [44, 0.1]], 1.2, 8.4, steel, o); }
    { const o = cell(0, 1), p = []; for (let i = 0; i <= 20; i++) { const a = -1.25 + 2.5 * i / 20; p.push([-6 + 24 * Math.cos(a), 24 * Math.sin(a)]); } for (let i = 0; i <= 20; i++) { const a = 1.05 - 2.1 * i / 20; p.push([-13 + 18 * Math.cos(a), 18 * Math.sin(a)]); }
      ext(poly(p), 1.1, 0.24, bright, D(o, { bevel: 0.07 })); rect(-14, -3.4, 24, 6.8, 1.0, 0.24, steel, o); rect(6, -7, 7, 14, 1.12, 0.3, gun, o); disc(-14, 0, 9, 1.0, 0.36, rubber, o); disc(-14, 0, 7, 1.36, 0.08, gun, o); L.hoop(7.6 * k, 0.045, orange, -14 * k, 1.42, 0, O(o)); disc(-14, 0, 2.6, 1.44, 0.06, bright, o); }
    { const o = cell(1, 1); xturn([[-26, 5], [-24, 10], [-2, 11], [1, 9], [2, 6]], 1.2, 0, gun, o); xring(-20, 5, 11.6, 1.2, 0, orange, o); xring(-6, 5, 12, 1.2, 0, rubber, o);
      const p = []; for (let i = 0; i <= 36; i++) { const t = i / 36; p.push([2 + 27 * t, (7 - 6 * t) * (0.86 + 0.22 * Math.abs(Math.sin(t * 15.7)))]); } p.push([30, 0]); xturn(p, 1.2, 0, bright, o); }
    { const o = cell(2, 1); rect(-30, -3.4, 26, 6.8, 1.0, 0.3, steel, o); xturn([[-22, 4.4], [-10, 4.4]], 1.15, 0, rubber, o); ext(rr(-6, -17, 20, 34, 3), 0.9, 0.62, gun, D(o, { bevel: 0.08 })); ext(rr(11, -16, 7, 32, 2), 0.94, 0.54, bright, D(o, { bevel: 0.06 })); for (const y of [-13.5, 8.5]) rect(-6.4, y, 17, 5, 1.5, 0.05, orange, o); }
    { const o = cell(3, 1); boot(-29, -13, 7, 8, 1.15, 0, { n: 3, amp: 1.8, w: 4, ...o }); ext(rr(-13, -11, 18, 22, 5), 0.95, 0.5, gun, D(o, { bevel: 0.08 })); disc(-4, 0, 5.4, 1.45, 0.08, bright, o); for (const s of [-1, 1]) disc(3, s * 7, 3, 1.3, 0.16, steel, o); }
    { const o = cell(0, 2); xturn([[-26, 4], [-25, 7], [-8, 7], [-7, 4]], 1.2, 0, gun, o); xring(-21, 4.5, 7.8, 1.2, 0, orange, o); boot(-8, 5, 5.4, 4.4, 1.2, 0, { n: 3, amp: 1.5, w: 0, ...o }); xturn([[4, 3.2], [13, 3.4], [13, 5.4], [23, 4.2], [23, 2.6]], 1.2, 0, brass, o); xturn([[22, 2.6], [23.4, 0]], 1.2, 0, M.emit('#bfe8ff', 1.6), D(o, { cast: false })); }
    { const o = cell(1, 2); xturn([[-26, 4], [-25, 7.4], [-3, 7.4], [-2, 4]], 1.2, 0, gun, o); xring(-18, 5, 8.2, 1.2, 0, orange, o); disc(8, 0, 12, 0.9, 0.5, bright, o); disc(8, 0, 8, 1.4, 0.05, dark, o); L.hoop(11 * k, 0.05, steel, 8 * k, 1.42, 0, O(o)); L.cyl(5.4 * k, 0.06, black, 8 * k, 1.44, 0, O(D(o, { seg: 6 }))); }
    { const o = cell(2, 2); ext(rr(-6, -29, 11, 58, 2), 0.9, 0.44, bright, D(o, { bevel: 0.06 })); rect(4.4, -29, 2.8, 58, 0.8, 0.3, rubber, o); disc(0, 0, 8, 1.3, 0.1, rubber, o); disc(0, 0, 6, 1.4, 0.1, gun, o); L.hoop(6.4 * k, 0.045, orange, 0, 1.5, 0, O(o)); for (const y of [-29.4, -14, 9.4, 24.8]) rect(-6.6, y, 11.6, 4.6, 1.33, 0.05, orange, o); }
    { const o = cell(3, 2); disc(0, 0, 14, 0.9, 0.3, rubber, o); disc(0, 0, 11, 1.2, 0.14, gun, o); L.hoop(11.6 * k, 0.06, orange, 0, 1.3, 0, O(o)); disc(0, 0, 5, 1.34, 0.1, bright, o); }
    { const o = cell(0, 3); strip(-24, 0, 4, -2, 8, 1.1, 0.22, bright, { cast: true, ...o }); strip(3, -2.4, 21, 7, 6.4, 1.1, 0.22, bright, { cast: true, ...o }); disc(3, -2, 4, 1.1, 0.26, steel, o); disc(-24, 0, 5.4, 1.05, 0.34, gun, o); disc(-24, 0, 2.6, 1.39, 0.05, orange, o); }
  }
  return { tools };
}
