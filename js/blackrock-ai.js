'use strict';
/** A rival's think on Blackrock (simStep): the caves are its map, so S.H reaches to their last row while it thinks. */
function brockThink(p) {
  const h = S.H;
  S.H = S.ug.k + ugTop();
  try { if (S.fog) fogThink(p); else aiThink(p); } finally { S.H = h; }
}
