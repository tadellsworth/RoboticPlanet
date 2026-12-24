// The robots of the ocean floor in the Dry Suit (the owner's pick, look B of rob_deep.js), as the game shows them: straight down, nose to
// +x, robkit's frame. ?r=<kind> (dry_army.js, dry_work.js, dry_big.js, dry_crawler.js, dry_train.js)  ?f=0..3 driving frame (the Crawler: 0..7, and ?d=0..9)  ?part=brake its brake lights alone  ?wreck=1.. broken (dry_wreck.js)  ?at=sea|dome the
// deep's light or a dome's (drykit.js: finish). Render with tod=night. Marks: lamp0, lamp1, seal0.. (where bubbles leave).
import { kit } from './robkit.js';
import { dryKit } from './drykit.js';
import * as army from './dry_army.js';
import * as workers from './dry_work.js';
import * as big from './dry_big.js';
import * as crawl from './dry_crawler.js';
import * as train from './dry_train.js';
import * as tools from './dry_tools.js';
import { wreck } from './dry_wreck.js';
export const config = { pad: false, size: new URLSearchParams(location.search).get('r') === 'tools' ? 1024 : 512 }; // (r=tools: the arm and its tools, dry_tools.js)
export default function (L) {
  const Q = new URLSearchParams(location.search), who = Q.get('r') || 'warbot', set = [army, workers, big, crawl, train, tools].find(s => who in s.CX);
  L.seed(4177);
  const R = kit(L, set.CX[who], 0);
  if (who === 'crawler') R.f /= 2; // (it has eight driving frames, not four)
  const K = dryKit(L, R);
  set.suits(K)[who]();
  if (Q.get('wreck')) { K.lamps.length = 0; wreck(K, +Q.get('wreck')); } // (what's left of it: dry_wreck.js)
  K.finish(Q.get('at') || 'sea');
}
