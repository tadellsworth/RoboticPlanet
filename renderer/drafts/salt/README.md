# Draft of the Salt Mirror (plan: IDEAS.md, *The Salt Mirror*)

Made for the plan page. Nothing here is loaded by the game.

- `salt.js` the map's layout, `hooks.patch` its hooks into a copy of the game, `ascii.js` prints it, `field.js` writes its ground as `field.bin`
- `paint.py` paints any piece of the ground in the three looks (a, b, c), with trails, cracks and holes
- `cut.py` cuts out the renders of `../../b/salt.js`; `draw.js`, `shot.js` and `s1.js` set up the page's scenes in the running game
- `traffic.js` records every step off a road in rival games, `wear.js` tries crust strengths on them (a spot that holds 20 and recovers 0.1 a second)
- `toy.js`, `mkpage.py` and `page.src.html` make the page

The paths are those of the folder it was made in (`wt` is the copy of the game, in a git worktree).
