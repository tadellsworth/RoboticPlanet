'use strict';
/*
 * The Grey Sound's hiding kelp on screen (its rules: js/ocean-hide.js): the dark patches, the lanterns that flicker when
 * something moves in them, and who is shown there. Looks only: nothing here is part of the simulation. The kelp is drawn
 * in code until its art is in.
 */

const HIDE_LOOK = { dark: '#0f2622', stalk: '#1c4038', leaf: '#2b5b4d', lit: '#ffcf7a', bulb: '#33524a', n: 5 };

/** Is robot u kept off this screen: hidden in the kelp from the side that looks? (Not in a game being watched or over, where everything shows.) */
function seaUnseen(u) { return u.kh === 1 && foes(u.owner, ME) && !(typeof UI !== 'undefined' && UI.watch) && S.winner < 0; }

/** How much of your own hidden robot u is drawn (1: all of it, as of every other robot). */
function hideAlpha(u) { return u.kh === 1 ? 0.55 : 1; }

/** What robot u is doing there, for its panel and the mouse's card ('' if it isn't in a patch). */
function hideStatus(u) {
  if (u.khT === undefined) return '';
  if (u.kh === 1) return isArmy(u) ? 'Hidden in the kelp: it holds its fire until an enemy is right beside it' : 'Hidden in the kelp';
  return '';
}

/** The tiles of the patches where something moves now, and how strongly their lanterns flicker (0..1): kept a moment, so they go out slowly. */
function hideStir() {
  const H = R.hideStir && R.hideStir.of === S ? R.hideStir : (R.hideStir = { of: S, m: new Map(), at: R.time });
  const dt = clamp(R.time - H.at, 0, 0.2); H.at = R.time;
  for (const [t, v] of H.m) { const n = v - dt * 0.9; if (n > 0) H.m.set(t, n); else H.m.delete(t); }
  if (!(typeof UI !== 'undefined' && UI.paused)) for (const u of S.bots) {
    if (u.khT === undefined || u.dead || !(u.moved || (u.vel || 0) > 0.02)) continue;
    const t = tIdx(Math.floor(u.x), Math.floor(u.y));
    if (!H.m.has(t) && sfxReady()) at(u, 'lantern', 1);
    H.m.set(t, 1);
  }
  return H.m;
}

/** The patches: `over` false what stands behind the robots (and the dark floor), true the fronds in front of them. v0, v1: the tiles in view. */
function drawHideKelp(ctx, ox, oy, z, v0, v1, over) {
  if (!S.ocean || z < 5) return;
  const L = HIDE_LOOK, T = R.time || 0, stir = over ? hideStir() : null;
  ctx.save();
  ctx.lineCap = 'round';
  for (const l of S.ocean.hide) for (const t of l) {
    const i = t % S.W, j = (t / S.W) | 0;
    if (i < v0.x - 2 || i > v1.x + 2 || j < v0.y - 2 || j > v1.y + 3) continue;
    if (!over) {
      ctx.globalAlpha = 0.75; ctx.fillStyle = L.dark;
      ctx.beginPath(); ctx.ellipse(ox + (i + 0.5) * z, oy + (j + 0.55) * z, z * 0.66, z * 0.58, 0, 0, Math.PI * 2); ctx.fill();
    }
    if (z < 9) continue; // (far off: the dark shape alone)
    for (let k = 0; k < L.n; k++) {
      const h = hash2(t, k, 5501), y = hash2(t, k, 5502);
      if ((y > 0.55) !== over) continue; // (the back of the tile, then the front)
      const x0 = ox + (i + 0.08 + 0.84 * h) * z, y0 = oy + (j + 0.25 + 0.75 * y) * z, tall = (0.95 + 0.6 * hash2(t, k, 5503)) * z;
      const sway = Math.sin(T * 0.7 + h * 9 + j * 0.6) * z * 0.12, lean = (hash2(t, k, 5504) - 0.5) * z * 0.35, tx = x0 + lean + sway, ty = y0 - tall;
      ctx.globalAlpha = over ? 0.72 : 0.95;
      ctx.strokeStyle = L.stalk; ctx.lineWidth = Math.max(1, z * 0.07);
      ctx.beginPath(); ctx.moveTo(x0, y0); ctx.quadraticCurveTo(x0 + lean * 0.2 - sway * 0.6, y0 - tall * 0.55, tx, ty); ctx.stroke();
      // its blades, and the lantern near the top, dark until something stirs it
      ctx.fillStyle = L.leaf;
      for (let q = 1; q <= 4; q++) {
        const f = q / 4.6, px = x0 + (tx - x0) * f * f - sway * 0.4 * f * (1 - f), py = y0 - tall * f, s = q % 2 ? 1 : -1, w = z * (0.26 - 0.03 * q);
        ctx.beginPath(); ctx.moveTo(px, py); ctx.quadraticCurveTo(px + s * w * 0.7, py - w * 0.75, px + s * w, py - w * 0.1); ctx.quadraticCurveTo(px + s * w * 0.55, py + w * 0.12, px, py); ctx.fill();
      }
      const g = stir && stir.get(t) || 0, on = g && hash2(t, k + Math.floor(T * 7) * 13, 5505) < 0.55 ? g : 0;
      ctx.fillStyle = L.bulb; ctx.beginPath(); ctx.arc(tx, ty, z * 0.07, 0, Math.PI * 2); ctx.fill();
      if (on) {
        const r = z * 0.5, gr = ctx.createRadialGradient(tx, ty, 0, tx, ty, r);
        gr.addColorStop(0, 'rgba(255,214,130,0.8)'); gr.addColorStop(0.35, 'rgba(255,190,90,0.28)'); gr.addColorStop(1, 'rgba(255,170,70,0)');
        ctx.globalAlpha = on; ctx.fillStyle = gr; ctx.beginPath(); ctx.arc(tx, ty, r, 0, Math.PI * 2); ctx.fill();
        ctx.fillStyle = L.lit; ctx.beginPath(); ctx.arc(tx, ty, z * 0.075, 0, Math.PI * 2); ctx.fill();
      }
    }
  }
  if (over && z >= 20 && !R.clean) { // (your own hidden robots say so; in a game being watched, everyone's)
    ctx.textAlign = 'center'; ctx.font = `600 ${Math.max(9, Math.round(z * 0.2))}px ${typeof FONT === 'string' ? FONT : 'sans-serif'}`;
    for (const u of S.bots) {
      if (u.kh !== 1 || u.dead || seaUnseen(u) || u.x < v0.x - 1 || u.x > v1.x + 1 || u.y < v0.y - 1 || u.y > v1.y + 1) continue;
      ctx.globalAlpha = 0.85; ctx.fillStyle = 'rgba(8,16,20,0.6)'; const w = ctx.measureText('hidden').width;
      ctx.fillRect(ox + u.x * z - w / 2 - 3, oy + (u.y + 0.34) * z, w + 6, Math.max(11, z * 0.25));
      ctx.fillStyle = '#a9e4d2'; ctx.fillText('hidden', ox + u.x * z, oy + (u.y + 0.34) * z + Math.max(9, z * 0.2));
    }
  }
  ctx.restore();
  if (over) hideLetGo();
}

/** An enemy's robot that goes out of sight takes its panel, and the camera following it, with it. */
function hideLetGo() {
  if (typeof UI === 'undefined' || !UI.inGame) return;
  const u = UI.selBot ? getE(UI.selBot) : null, f = typeof FOLLOW !== 'undefined' && FOLLOW.id ? getE(FOLLOW.id) : null;
  if (f && f.ent !== 'b' && seaUnseen(f)) followStop();
  if (u && seaUnseen(u)) { if (UI.sheetKind === 'bot') closeSheet(); UI.selBot = 0; }
}
