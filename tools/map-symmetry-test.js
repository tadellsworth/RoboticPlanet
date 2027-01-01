'use strict';

const assert = require('node:assert/strict');
const { readFileSync } = require('node:fs');
const path = require('node:path');

const files = ['util', 'defs', 'ocean', 'ocean-subs', 'ocean-squid', 'ocean-hide', 'ocean-ice', 'ocean-reef', 'ocean-ai', 'forest', 'forest-ai', 'geode', 'geode-ai', 'salt', 'salt-ai', 'caldera', 'stormhold', 'stormhold-ai', 'world', 'path', 'sim', 'ai', 'missions', 'orders'];
const source = files.map((name) => readFileSync(path.join(__dirname, '..', 'js', name + '.js'), 'utf8')).join('\n');
const check = new Function('assert', 'sfx', source + `

  const fields = ['terrain', 'elev', 'ramp', 'ford', 'tidal', 'fault', 'lava', 'res', 'amt', 'fert', 'cave'];
  const failures = [];
  let exact = 0, rounded = 0, lopsided = 0, shared = 0, drizzle = 0;
  const nestCounts = [];

  function coordinates(tile, width) { return [tile % width, Math.floor(tile / width)]; }

  // Independent of the production orbit helper, including the two distinct four-colony transforms.
  function symmetry(shape, players, teams, width, height) {
    const half = (x, y) => [width - 1 - x, height - 1 - y];
    if (shape.caves) return [(x, y) => [width - 1 - x, y]]; // (Hollowgate: mirrored west to east; an inside colony and an outside one differ by design)
    if (shape.fort) return players === 4 ? [] : [half]; // (The Redoubt: the edge sites' symmetry; the hill is player 0's alone)
    if (shape.haul4) return [(x, y) => [width - 1 - x, y], half, (x, y) => [x, height - 1 - y]];
    if (shape.stilts && players > 2) return [(x, y) => [width - 1 - x, y], half, (x, y) => [x, height - 1 - y]]; // (Stormhold: four corners, each a mirror of the next; with three, one stays empty)
    if (players === 2 || shape.twin || shape.pair4 || (shape.isles4 && teams)) return [half]; // (pair4: The Narrows and The Vale with four, two side by side at each end)
    if (shape.cross || shape.quad4 || ((shape.city || shape.walker || shape.dam || shape.std4 || shape.summit) && players === 4)) return [(x, y) => [width - 1 - y, x], half, (x, y) => [y, height - 1 - x]];
    return [];
  }

  function startsOf(game) {
    return game.players.filter((p) => !p.absent).map((p) => {
      const b = game.byId.get(p.lander);
      return [b.x, b.y];
    });
  }

  function roundedStarts(starts, width, height) {
    const cx = (width - 1) / 2, cy = (height - 1) / 2;
    const [x, y] = starts[0], dx = x - cx, dy = y - cy;
    for (let k = 1; k < 3; k++) {
      const a = k * 2 * Math.PI / 3, c = Math.cos(a), s = Math.sin(a);
      assert.deepEqual(starts[k], [Math.round(cx + dx * c - dy * s), Math.round(cy + dx * s + dy * c)], 'rounded 120° start');
    }
  }

  // Long haul 1 vs 2 (v12, see vs12Map) is no 120° turn: you alone at the south end, the two allies side by side at the
  // far end, the far end split from the 1 vs 1 map (generateMap: 'sheared'), so no tile has a twin to compare. Fair there
  // means each colony lands with the same starter Ore and Crystal (within 8 of its landing site) as the lone one at the
  // south end; where the two at the far end stand closer than that twice over (Small: the right-hand one further down
  // the map, on the left one's ground), each still has at least as much, the overlap theirs to share.
  function oneVsTwo(game, starts) {
    const { W: width, H: height } = game, R = 8;
    assert.equal(starts.length, 3, '1 vs 2: three colonies');
    const [[, sy], a, b] = starts;
    assert.ok(sy > height * 0.8 && a[1] < height * 0.3 && b[1] < height * 0.3, '1 vs 2: you at the south end, the two at the far end');
    const fields = starts.map(([x, y]) => {
      let ore = 0, crystal = 0;
      for (let j = Math.max(0, y - R); j <= Math.min(height - 1, y + R); j++) {
        for (let i = Math.max(0, x - R); i <= Math.min(width - 1, x + R); i++) {
          if (Math.hypot(i - x, j - y) > R) continue;
          const t = j * width + i;
          if (game.res[t] === R_ORE) ore += game.amt[t];
          if (game.res[t] === R_CRYSTAL) crystal += game.amt[t];
        }
      }
      return [ore, crystal];
    });
    const apart = Math.hypot(a[0] - b[0], a[1] - b[1]) >= 2 * R, [lone] = fields;
    assert.ok(fields.every(([o, c]) => apart ? o === lone[0] && c === lone[1] : o >= lone[0] && c >= lone[1]),
      '1 vs 2: starter Ore/Crystal ' + (apart ? 'the same' : 'at least as for the lone one') + ' (' + fields.map((f) => f.join('/')).join(', ') + ')');
  }

  // The Redoubt: the hill and its terrace (player 0's own fields, its oil seep) have no twin. Its radius, from the first edge
  // site's distance to the middle as generateMap has it, with a margin.
  function hillZone(game, shape) {
    if (!shape.fort) return () => false;
    const L = game.byId.get(game.players[1].lander), cx = (game.W - 1) / 2, cy = (game.H - 1) / 2;
    const r = Math.min(17, Math.max(10, Math.hypot(L.x - cx, L.y - cy) * 0.31)) * 1.1 + 4;
    return (x, y) => Math.hypot(x - cx, y - cy) <= r;
  }

  function compareMap(game, shape, transforms, teams) {
    const { W: width, H: height } = game;
    const index = (x, y) => y * width + x;
    // Three-player quarter maps have an unoccupied, intentionally richer northwest corner.
    const hill = hillZone(game, shape);
    const spare = (x, y) => (game.spare && x < width / 2 && y < height / 2) || hill(x, y);
    for (const turn of transforms) {
      for (let t = 0; t < width * height; t++) {
        const [x, y] = coordinates(t, width);
        const [a, b] = turn(x, y), u = index(a, b);
        for (const field of fields) {
          if ((field === 'res' || field === 'amt' || field === 'fert') && (spare(x, y) || spare(a, b))) continue;
          const values = game[field];
          if (!values || (field === 'amt' && !game.res[t] && !game.res[u])) continue;
          if (values[t] !== values[u]) throw new Error(field + ' (' + x + ',' + y + ')=' + values[t] +
            ' vs (' + a + ',' + b + ')=' + values[u]);
        }
      }
    }
    // (The Redoubt: the edge sites only, the hill being its own; with two colonies the far edge site is free.)
    const all = startsOf(game), starts = shape.fort ? all.slice(1) : all;
    if (shape.stilts && starts.length === 3) starts.push([starts[0][0], height - 1 - starts[0][1]]); // (Stormhold with three: the empty corner)
    const seats = game.spare ? [...starts, [game.spare.x, game.spare.y]] : shape.fort && all.length === 2 ? [...starts, [width - 1 - starts[0][0], height - 1 - starts[0][1]]] : starts;
    if (shape.fort) assert.ok(hill(...all[0]) && game.elev[index(...all[0])] > Math.max(...starts.map(([x, y]) => game.elev[index(x, y)])), 'The Redoubt: player 0 on the hill, above the edge sites');
    assert.equal(new Set(seats.map(([x, y]) => index(x, y))).size, seats.length, 'distinct start spots');
    for (const [x, y] of seats) {
      assert.equal(game.terrain[index(x, y)], T_GROUND, 'start on ground');
      for (const turn of transforms) {
        const [a, b] = turn(x, y);
        assert.ok(seats.some(([i, j]) => i === a && j === b), 'start (' + x + ',' + y + ') missing twin (' + a + ',' + b + ')');
      }
    }
    if (shape.v12 && starts.length === 3) oneVsTwo(game, starts);
    else if (!transforms.length) roundedStarts(starts, width, height);
    for (const field of ['posts', 'uplinks']) {
      const sites = game[field] || [], tiles = new Set(sites.map(({ x, y }) => index(x, y)));
      assert.equal(tiles.size, sites.length, 'duplicate ' + field);
      for (const { x, y } of sites) {
        assert.equal(game.terrain[index(x, y)], T_GROUND, field + ' on ground');
        assert.equal(game.res[index(x, y)], R_NONE, field + ' site cleared');
      }
    }
    // The sites keep their own layouts (placePosts, placeUplinks): the Trade Post, one to a map, is placed fair by
    // distance (as near each colony); a map with no shared spot gets a set, in half-turn pairs in Teams; the Uplinks
    // come in complete sets of twins, but for one shared relay in the middle.
    const half = (x, y) => [width - 1 - x, height - 1 - y];
    const posts = game.posts || [], postTiles = new Set(posts.map(({ x, y }) => index(x, y)));
    const paired = (shape.haul4 && starts.length === 4) || (teams && !shape.haul4);
    if (paired && posts.length > 1) {
      posts.forEach(({ x, y }, k) => {
        const [a, b] = half(x, y);
        if (postTiles.has(index(a, b))) return;
        if (shape.haul4 && k === 0 && Math.hypot(x - (width - 1) / 2, y - (height - 1) / 2) <= 2.5) { shared++; return; }
        throw new Error('posts (' + x + ',' + y + ') missing half-turn twin (' + a + ',' + b + ')');
      });
    }
    const ups = game.uplinks || [], upTiles = new Set(ups.map(({ x, y }) => index(x, y)));
    let middle = 0;
    for (const { x, y } of ups) {
      const lone = transforms.some((turn) => { const [a, b] = turn(x, y); return !upTiles.has(index(a, b)); });
      if (!lone) continue;
      if (Math.hypot(x - (width - 1) / 2, y - (height - 1) / 2) <= 7.5 && !middle++) { shared++; continue; }
      throw new Error('uplinks (' + x + ',' + y + ') missing twin');
    }
    for (let t = 0; t < game.res.length; t++) {
      const [x, y] = coordinates(t, width);
      if (game.res[t] && padAt(x + 0.5, y + 0.5)) throw new Error('deposit left on a Trade Post at (' + x + ',' + y + ')');
    }
    if (teams) assert.equal(game.uplinks, undefined, 'Teams use Capture');
    // Hollowgate with the Murmur on: every nest has its twin west to east, and there are nests in the caves and on the surface alike.
    if (shape.caves && game.wildlife) {
      const nests = game.buildings.filter((b) => !b.dead && isNestB(b)), at = new Set(nests.map((b) => b.y * width + b.x));
      let inside = 0, outside = 0;
      for (const b of nests) {
        assert.ok(at.has(b.y * width + (width - 1 - b.x)), 'nest (' + b.x + ',' + b.y + ') missing its twin');
        if (game.cave[b.y * width + b.x] === 1) inside++; else outside++;
      }
      assert.ok(inside > 0 && outside > 0, 'nests inside and outside (' + inside + ', ' + outside + ')');
      nestCounts.push(SIZE_PRESETS[game.settings.size].name + ' ' + game.players.filter((q) => !q.absent).length + 'p: ' + inside + ' in, ' + outside + ' out');
    }
  }

  function snapshot(game) {
    return [...fields.map((f) => game[f]), startsOf(game), game.spare, game.posts, game.uplinks];
  }

  for (const [shape, preset] of SHAPE_PRESETS.entries()) {
    if (preset.rock) continue; // (Blackrock has no surface to compare: tools/blackrock-test.js checks its caves)
    if (preset.world) continue; // (Ithaca I: no symmetry, by design: tools/world-map-test.js has its fairness)
    if (preset.removed) continue; // (a removed map type: a new game gets its stand-in, tested as itself)
    for (let players = minPlayers(shape); players <= maxPlayers(shape); players++) {
      if (!playersFit(shape, players)) continue; // (Hollowgate: two or four colonies, never three)
      for (let size = 0; size < SIZE_PRESETS.length; size++) {
        if (mapSizeForPlayers(size, players) !== size) continue;
        for (const teams of players === 4 && !preset.noTeams ? [false, true] : [false]) {
          for (const seed of [11, 21, 37]) {
            const mixed = size >= IMMENSE_SIZE && seed === 37 && !preset.hollow && !preset.asteroids && !preset.orbital && !preset.graveyard && !preset.vfleet && !preset.caves && !preset.ocean && !preset.forest && !preset.geode && !preset.salt && !preset.stilts && !preset.caldera; // (The Ring is always on Argos: no second biome; the Giant Forest is always in Greenreach; nor Hollowgate, whose caves are the second region)
            const opts = { seed, shape, players, size, teams, mode: 'versus', victory: 'uplinks',
              murmur: preset.hollow || preset.caves || seed === 37 ? 'active' : 'off', biome: 'desert', biome2: mixed ? 'jungle' : undefined };
            const label = [preset.name, SIZE_PRESETS[size].name, players, teams ? 'Teams' : 'Versus', 'seed ' + seed].join(' / ');
            try {
              const game = newGame(opts);
              const transforms = symmetry(preset, players, teams, game.W, game.H);
              compareMap(game, preset, transforms, teams);
              const repeat = newGame(opts);
              assert.deepEqual(snapshot(repeat), snapshot(game), 'same settings and seed');
              if (mixed) {
                assert.equal(repeat.settings.biome2, 'jungle', 'mixed biome enabled');
                assert.deepEqual(snapshot(newGame({ ...opts, biome2: undefined })), snapshot(game), 'biomes leave competitive tiles unchanged');
              }
              if (transforms.length) exact++;
              else if (preset.v12 && players === 3) lopsided++; // (Long haul 1 vs 2: checked by oneVsTwo)
              else rounded++; // The 120° layouts cannot be compared tile for tile after rounding.
              if ((preset.cross && players !== 3) || preset.haul4) {
                const fall = drizzlePlan(makeRng(seed));
                if (fall) { drizzleLand({ fall, spots: [] }); compareMap(S, preset, transforms, teams); drizzle++; }
              }
            } catch (error) {
              failures.push(label + ' — ' + error.message.split('\\n')[0]);
            }
          }
        }
      }
    }
  }

  if (failures.length) {
    throw new Error(failures.length + ' layouts failed. First mismatches:\\n' + failures.slice(0, 20).join('\\n'));
  }
  assert.ok(drizzle > 0, 'drizzle check exercised');
  console.log(exact + ' exact, ' + rounded + ' rounded and ' + lopsided + ' Long haul 1 vs 2 layouts repeat from seed. ' + drizzle +
    ' drizzle landings stayed symmetric. ' + shared + ' shared-site comparisons used the central-site exception.');
`);
check(assert, () => {});
