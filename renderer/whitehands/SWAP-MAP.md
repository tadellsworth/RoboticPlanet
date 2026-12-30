# The White Hands: swapping them in

**In the game since Dec 30 2026** (`apply.py` has been run: don't run it again on the game). This is everything the swap
touched. The Deep's look is the Ring (the owner's pick), on the Lore page
and the three largest nests (`renderer/tools/render_deep.sh`).

## One command

```
python3 renderer/whitehands/render.py                      # makes the art (only the frames that are missing)
python3 renderer/whitehands/apply.py . --dry               # says whether every edit still fits the game's code
python3 renderer/whitehands/apply.py .                     # does it
node tools/build-single.js                                 # the one-file build and dist/murmur.js
```

`apply.py` names the exact text of every edit it makes. If the game's code has changed under one, it stops and writes
nothing. It changes `js/render.js`, `js/audio.js`, `art/art-manifest.js`, `art/tod/tod-keys.js` and `index.html` (two script
tags), and adds `js/murmur-voices.js` and `js/murmur-voices-game.js`. It does not change `js/sim.js`, `js/ai.js` or
`js/world.js`: health, speed, damage, timing and saved games stay as they are.

## The pictures: same names, more frames

Staged in `renderer/whitehands/art/`, laid out as the game's `art/`: `bots/<name>.webp`, the same in `tod/morning`,
`tod/evening` and `tod/night`, and `bots/<name>-glow.webp`. Frame counts and timings are in `suite.py`, the one list that both
`render.py` and `apply.py` read.

| Creature | Walk | Stand and look | Strike | Fall and die | Its own |
| --- | --- | --- | --- | --- | --- |
| Scuttler | 8 (was 4) | 8 (new) | 7 (new) | 5 (new) | |
| Brute | 8 (was 4) | 8 (new) | 8 (new) | 5 (new) | |
| Leech | 8 (was 4) | 8 (new) | 7 (new) | 5 (new) | drink 8 (was 4) |
| Spitter | 8 (was 4) | 8 (new) | 7 (new) | 5 (new) | spit 7 (was 4) |
| Sapper | 8 (was 4) | 8 (new) | 7 (new) | 5 (new) | dig 8, under 6, up 10 |
| Harrow | 24 (was 8) | 12 (new) | bite 8 (was 1) | 15 (was 2) | slam 25 (was 2), staggered 4 (was 1), up 23 (was 3) |

Kept as they are: `harrow-crater`, `harrow-cracks`, `fx-spit*`, `maw-mound`. A dead Leech, Spitter and Sapper each leave their
own body now (they left a Scuttler's).

**Size:** 14 MB of pictures against 2 MB now; in the one-file build `dist/murmur.js` goes from 5 MB to 19 MB. It loads only in a
game with the Murmur in it, after the map is up. To make it smaller: the qualities in `render.py` (`save`), fewer Harrow frames, or
morning and evening from the day pictures.

## What behaves differently on screen

- They stand, look up at you, strike and fall over. Before, they only walked.
- The Harrow's slow moves fade from frame to frame, and its fall is one movement over 1.9 seconds.
- The Harrow has no crystal spires, so the shards that flew off it when it died are gone. The dust, the ground jump and the
  violet burst stay.
- The Scuttlers on the Harrow's back are part of its body.

## The noises

`voices.js` makes them; `game.js` puts them in the old voices' slots (`MURMUR_VOICES`, `mvHum`, and `harrow`, `harrowslam`,
`harrowdown` in `sfx`). New ones: `look` (it looks at you, at most every 5 seconds) and `harrowcry` (as it rears to slam).
The old voices were far quieter than these for the small creatures: `node renderer/whitehands/levels.js` prints both.
`WH_GAIN` in `voices.js` is the one place to turn any of them up or down.

## Words to change the same day

- **LORE.md**: "The animals know first", "Native life: the Murmur", "Art brief: the Murmur", The Hollow (look, sound). Text ready
  in `LORE-DRAFT.md`.
- **js/defs.js**: the six flavor lines (`scuttler:` to `harrow:`). Text ready in `LORE-DRAFT.md`.
- **index.html**: the Lore page's Murmur section, its five pictures' captions and `alt` texts, the Deep's drawing (a star of
  feelers: becomes a ring of fingers), the open question; How to play's Harrow entry ("a giant burrowing animal", "crystal
  plates", "Scuttlers ride on its back").
- **tools/guide/template.html** (then `python3 tools/guide/build.py`), **README.md**, **ART_GUIDE.md** (batches 17 and 31),
  **CAMPAIGN.md**: search for mole, burrow, fur, tendril, star, animal, crystal plates.
- **js/audio.js**: the note over `MURMUR_VOICES` ("never a human sound") no longer holds.
- **js/news.js**: a line for the day it goes live.

## Other pictures

- **Done, staged, copied by `apply.py`:** the six medals and their player-card sizes (`art/medals/`, `art/card/`; drawn by
  `medals/murmur-masks.js`, which then replaces `tools/medals/murmur-masks.js`), and the five Lore pictures (`art/lore/`).
- **Can stay:** the `murmur` medal (an eye), the `maw` medal (a ring), and the Deep's mound (roots and earth).
- **Still to draw:** the Deep's small drawing on the Lore page (a star of feelers: a ring of fingers).

## Tests that have to pass after the swap

`murmur-voices-e2e`, `deep-e2e`, `horde-test`, `medals-test`, `help-coverage-test`, `american-test`, `unit-pick-e2e`, and a look at a
night raid and a Harrow's fall in the running game.
