# usage: python3 tools/install_crude.py <stage folder> <the game's art folder> [--q 82] [--dry]
# Installs the last crude code-drawn objects' art (ART_GUIDE.md, Batch 65: the owner's picks), as the game loads it
# (art/art-manifest.js, the Batch 65 block; js/render.js drawMaw, drawCrossing, drawRailTunnel, railTunnelGlow,
# roadTunnelGlow, drawRunway, drawMissiles, drawCrate, drawMurmurBody, drawTruckCargo, drawFeedLink, drawBridge,
# drawTrainArmor). The stage folder holds the finished renders (renderer/post/crude_fin.py, from
# tools/render_crude.sh: renderer/b/maw.js, crude.js, bridgej.js, dead.js) as <key>.png, and the Murmur pieces' re-lit
# versions as tod/<morning|evening|night>/<key>.png. Writes WebP:
#   buildings/maw-mound(-glow), tod/<t>/buildings/maw-mound      768 x 768 (the Maw's mound, spires and stain; its light)
#   bots/murmur-dead-<swarmer|brute>, tod/<t>/bots/...          256 x 256
#   roads/tunnel-road-*, rail/tunnel-rail-*                     128 x 128 (tile pieces, baked with the ground); their
#                                                               -glow layers 64 x 64 for the night glow map (16 px a
#                                                               tile), brightened and given a halo so the lamps show
#   buildings/runway-<end|aim|mid>                              256 x 256 (drawn each frame, sharp up close)
#   effects/missile@T, missile-flame-glow, bomb@T, bomb-napalm, shell@T     128 x 128
#   effects/loot-crate, loot-crate-team (the lid's mask, white)  256 x 256
#   bots/load-<good>                                            128 x 128 (14 goods)
#   buildings/feed-belt-f<0-3>, feed-pipe                        256 x 128
#   bridges/<bridge|skybridge|railbridge>-j-<arms>               128 x 128 (as the straight pieces)
#   bots/armor-loco@T, armor-wagon@T, armor-gun-base@T, armor-gun-pulse@T(-glow), armor-gun-flak   256 x 256
import os
import sys
import numpy as np
from PIL import Image, ImageFilter

a = sys.argv[1:]
src, dst = a[0], a[1]
q = int(a[a.index('--q') + 1]) if '--q' in a else 82
dry = '--dry' in a
GOODS = 'fiber stone ore crystal alloy chip crude fuel cement asphalt ammo warhead uranium fissile'.split()
ARMS = ['ne', 'es', 'sw', 'nw', 'nes', 'esw', 'nsw', 'new', 'nesw']
total = {}


def put(key, rel, px=None, glow_boost=False, mask=False):
    S = os.path.join(src, key + '.png')
    if not os.path.exists(S): sys.exit(f'missing {S}')
    im = Image.open(S)
    if mask:  # (an L mask: white, its strength in alpha, as the scrap's -team masks)
        L = im.convert('L')
        im = Image.merge('RGBA', (Image.new('L', L.size, 255),) * 3 + (L,))
    im = im.convert('RGBA')
    if glow_boost:
        # The tunnels' lamps: a small hard dot each, lost in the 16 px-a-tile night glow map. Twice as strong, and a soft
        # halo round each (the same light blurred) so they read at night.
        g = np.asarray(im).astype(np.float32) / 255
        col = g[..., :3] * g[..., 3:4]
        blur = np.asarray(Image.fromarray((col * 255).astype(np.uint8)).filter(ImageFilter.GaussianBlur(im.width / 40))).astype(np.float32) / 255
        L = np.clip(col * 2.0 + blur * 3.0, 0, 1)
        mx = L.max(-1, keepdims=True)
        im = Image.fromarray((np.concatenate([np.where(mx > 1e-4, L / np.maximum(mx, 1e-4), 0), mx], -1) * 255 + 0.5).astype(np.uint8), 'RGBA')
    if px and im.size[0] != px:
        im = im.resize((px, round(im.size[1] * px / im.size[0])), Image.LANCZOS)
    D = os.path.join(dst, rel)
    kind = rel.split('/')[0] if not rel.startswith('tod/') else 'tod'
    if not dry:
        os.makedirs(os.path.dirname(D), exist_ok=True)
        im.save(D, 'WEBP', quality=q, method=6, lossless=mask)
        total[kind] = total.get(kind, 0) + os.path.getsize(D)
    print(f'{rel:52s} {im.size[0]}x{im.size[1]} {os.path.getsize(D) if not dry else 0:8d}')


# 1. Horde's Maw: B "Geode cage"
put('maw-mound', 'buildings/maw-mound.webp')
put('maw-mound-glow', 'buildings/maw-mound-glow.webp')
for t in ('morning', 'evening', 'night'):
    put(f'tod/{t}/maw-mound', f'tod/{t}/buildings/maw-mound.webp')
# 6. Murmur bodies: A "Fallen"
for c in ('swarmer', 'brute'):
    put(f'murmur-dead-{c}', f'bots/murmur-dead-{c}.webp')
    for t in ('morning', 'evening', 'night'):
        put(f'tod/{t}/murmur-dead-{c}', f'tod/{t}/bots/murmur-dead-{c}.webp')
# 2. Road and rail tunnels: A "Cut-and-cover lid"
for p in ['ew', 'es', 'esw', 'x', 'e'] + [f'portal-{d}' for d in 'nesw']:
    put(f'tunnel-road-{p}', f'roads/tunnel-road-{p}.webp', 128)
    put(f'tunnel-road-{p}-glow', f'roads/tunnel-road-{p}-glow.webp', 64, glow_boost=True)
for p in ['vent'] + [f'portal-{d}' for d in 'nesw']:
    put(f'tunnel-rail-{p}', f'rail/tunnel-rail-{p}.webp', 128)
    put(f'tunnel-rail-{p}-glow', f'rail/tunnel-rail-{p}-glow.webp', 64, glow_boost=True)
# 3. Airfield runway: A "Asphalt airstrip"
for p in ('end', 'aim', 'mid'): put(f'runway-{p}', f'buildings/runway-{p}.webp')
# 4. Missiles, bombs, napalm, shells: A "Strike missile / iron bomb"
for k in ['missile@0', 'missile@1', 'missile-flame-glow', 'bomb@0', 'bomb@1', 'bomb-napalm', 'shell@0', 'shell@1']:
    put(k, f'effects/{k}.webp', 128)
# 5. Loot crates: A "Salvage crate"
put('loot-crate', 'effects/loot-crate.webp')
put('loot-crate-team', 'effects/loot-crate-team.webp', mask=True)
# 7. Cargo: A "Loose bulk"
for g in GOODS: put(f'load-{g}', f'bots/load-{g}.webp', 128)
# 8. Feed conveyors: A "Troughed belt"
for f in range(4): put(f'feed-belt-f{f}', f'buildings/feed-belt-f{f}.webp')
put('feed-pipe', 'buildings/feed-pipe.webp')
# 9. Bridge bends and junctions: C "Curved deck"
for b in ('bridge', 'skybridge', 'railbridge'):
    for arms in ARMS: put(f'{b}-j-{arms}', f'bridges/{b}-j-{arms}.webp', 128)
# 10. Armoured trains: A "Riveted skirts"
for k in ['armor-loco@0', 'armor-loco@1', 'armor-wagon@0', 'armor-wagon@1', 'armor-gun-base@0', 'armor-gun-base@1', 'armor-gun-pulse@0', 'armor-gun-pulse@1', 'armor-gun-pulse@0-glow', 'armor-gun-pulse@1-glow', 'armor-gun-flak']:
    put(k, f'bots/{k}.webp')
print(' '.join(f'{k} {v // 1024} KB' for k, v in total.items()), f'total {sum(total.values()) // 1024} KB')
