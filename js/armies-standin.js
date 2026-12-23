/*
 * STAND-IN, TO GO AT THE JOIN (delete this file and its line in index.html). The lines that read the ground (cmdFit,
 * cmdFrontAt) and the goals 'front' and 'adv' belong to js/sim.js and are built apart from the cards (js/armies.js).
 * Until both are in one tree this gives the cards something of the same shape to show; each part steps aside by itself
 * when the real one is there.
 */
if (typeof cmdFit === 'undefined') globalThis.cmdFit = function (owner, pts, n) {
  const all = [], gates = [], parts = [];
  for (let k = 0; k + 1 < pts.length; k++) {
    const [ax, ay] = pts[k], [bx, by] = pts[k + 1], l = Math.max(1, Math.round(Math.hypot(bx - ax, by - ay)));
    for (let s = k ? 1 : 0; s <= l; s++) all.push([Math.round(ax + ((bx - ax) * s) / l), Math.round(ay + ((by - ay) * s) / l)]);
  }
  for (const p of all) {
    const open = inMap(p[0], p[1]) && walkable(tIdx(p[0], p[1])), q = parts[parts.length - 1];
    if (q && q.open === open) q.pts.push(p); else parts.push({ pts: q ? [q.pts[q.pts.length - 1], p] : [p], open, w: open ? 0.6 : 0 });
  }
  const len = (P) => P.reduce((a, p, k) => (k ? a + Math.hypot(p[0] - P[k - 1][0], p[1] - P[k - 1][1]) : 0), 0);
  parts.forEach((q, k) => { const l = len(q.pts); if (q.open && l <= 7 && parts.length > 1) { q.w = 1; const m = q.pts[q.pts.length >> 1]; gates.push([m[0], m[1], Math.max(1, Math.round(l))]); } });
  const open = parts.filter((q) => q.open).reduce((a, q) => a + len(q.pts), 0), total = len(all);
  return { pts, parts, gates, all: total, open, why: total > 60 ? 'That line is too long: 60 tiles at most.' : open < 1 ? 'There is no open ground on that line to stand on.' : '' };
};
if (typeof cmdFrontAt === 'undefined') globalThis.cmdFrontAt = function (owner, x, y, n) {
  const B = getE(S.players[owner].lander); let E = null, bd = Infinity;
  for (const Q of S.players) if (Q.id !== owner && !Q.out && !Q.absent && foes(Q.id, owner)) { const b = getE(Q.lander); if (b && !b.dead) { const d = Math.hypot(b.x - x, b.y - y); if (d < bd) { bd = d; E = b; } } }
  if (!E || !B) return null;
  const edge = [];
  for (let j = Math.max(1, y - 22); j < Math.min(S.H - 1, y + 23); j++) for (let i = Math.max(1, x - 22); i < Math.min(S.W - 1, x + 23); i++) {
    if (S.owner[tIdx(i, j)] !== owner) continue;
    const l = Math.hypot(E.x - i, E.y - j) || 1, a = Math.round(i + ((E.x - i) / l) * 1.6), b = Math.round(j + ((E.y - j) / l) * 1.6);
    if (inMap(a, b) && S.owner[tIdx(a, b)] !== owner) edge.push([i, j, Math.hypot(i - x, j - y)]);
  }
  edge.sort((p, q) => p[2] - q[2] || p[0] - q[0] || p[1] - q[1]);
  if (!edge.length || edge[0][2] > 9) return null;
  const c = edge[0], l = Math.hypot(E.x - c[0], E.y - c[1]) || 1, tx = -(E.y - c[1]) / l, ty = (E.x - c[0]) / l, half = Math.max(5, Math.min(17, n * 0.9)), bins = new Map();
  for (const p of edge) { const s = (p[0] - c[0]) * tx + (p[1] - c[1]) * ty, f = (p[0] - c[0]) * -ty * -1 + (p[1] - c[1]) * tx * -1; if (Math.abs(s) > half || Math.hypot(p[0] - c[0], p[1] - c[1]) > half * 1.5) continue; const k = Math.round((s / half) * 2), was = bins.get(k); if (!was || Math.abs(s - (k * half) / 2) < was[2]) bins.set(k, [p[0], p[1], Math.abs(s - (k * half) / 2), f]); }
  const pts = [...bins.keys()].sort((a, b) => a - b).map((k) => bins.get(k).slice(0, 2));
  return pts.length < 2 ? null : cmdFit(owner, pts, n);
};
// (rules that hold a line already but don't push to one yet: it goes and holds it)
if (typeof CMD_GOALS !== 'undefined' && CMD_GOALS.front && !CMD_GOALS.adv && typeof cmdTakeUp === 'function') CMD_GOALS.adv = { ...CMD_GOALS.line, name: 'Push to a line' };
if (typeof CMD_GOALS !== 'undefined' && !CMD_GOALS.front) {
  const asLine = (g, r, us) => { const o = g.ord, keep = o.pts; o.pts = o.lp || keep; try { return cmdLine(g, r, us); } finally { o.pts = keep; } };
  const ends = (g, F) => { g.ord.lp = F.pts.map((p) => p.slice()); g.ord.fit = { parts: F.parts, gates: F.gates }; };
  CMD_GOALS.front = { name: 'Defend a front', pts: [1, 1], phs: ['', 'line', 'back'], think: asLine, check: (g, pts) => (pts.length && cmdFrontAt(g.owner, pts[0][0], pts[0][1], agMembers(g).length) ? '' : 'There is no front of yours there.'), set: (g) => ends(g, cmdFrontAt(g.owner, g.ord.pts[0][0], g.ord.pts[0][1], agMembers(g).length)) };
  CMD_GOALS.adv = { name: 'Push to a line', pts: [2, 5], phs: ['', 'gather', 'adv', 'back', 'line'], think: asLine, check: (g, pts) => (pts.length < 2 ? 'The line needs 2 points at least.' : cmdFit(g.owner, pts, agMembers(g).length).why), set: (g) => { const F = cmdFit(g.owner, g.ord.pts, agMembers(g).length); ends(g, F); g.ord.to = g.ord.fit; g.ord.lanes = []; } };
  const line = CMD_GOALS.line, set = line.set; line.set = (g, b) => { if (set) set(g, b); const F = cmdFit(g.owner, g.ord.pts, agMembers(g).length); g.ord.fit = { parts: F.parts, gates: F.gates }; };
  if (typeof drawCmdPlan === 'function') { const was = drawCmdPlan; drawCmdPlan = function (ctx, g, pick, ...rest) { const o = g && !pick && g.ord; if (!o || !o.lp) return was(ctx, g, pick, ...rest); g.ord = { ...o, goal: 'line', pts: o.lp }; try { return was(ctx, g, pick, ...rest); } finally { g.ord = o; } }; } // eslint-disable-line no-func-assign
}
