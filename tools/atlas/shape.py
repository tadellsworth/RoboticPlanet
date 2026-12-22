# Ithaca I's shape: what is drawn by hand (the owner's pick, Dec 22 2026). Coordinates are longitude, latitude, radius, in degrees.
# The land starts from the atlas's first map (first_shape.py: the territories' hearts and the old rounded coasts), then:
#   carve: water cut into it (gulfs, bays, inland seas), as chains of discs. add: capes and peninsulas. isles: islands and arcs.
#   own, bias: ground given to a territory so its borders are the rules' own. neck: the isthmus that joins two of them.
#   keys: the Shoals' reefs. ranges: mountain chains besides those along the borders (longitude, latitude, height).
#   basin: Ringfall Basin's great crater. rift: the Cinder Rift.
# BORDERS must stay Contingency's land borders exactly (js/contingency-atlas.js, CONT_LAND): make.py check looks.
TERR = ["Pathfinder's Landing", 'Redwash Flats', 'Dustgate', 'Ironbluff', 'Passenger Town', 'Tallpine', 'Stillwater',
  'Goldleaf', 'Foxford', 'Herdway', 'Ledger Post', 'Windsweep', 'the Delta', 'Heron Reach', 'Northcap', 'Southcap',
  'Ringfall Basin', 'Ashfield', 'Cinder Rift', 'the Terraces', 'Geyser Field', 'Palm Keys', 'Lantern Reef', 'Violet Reach', 'Bloom Edge']
IDS = ['pathfinder', 'redwash', 'dustgate', 'ironbluff', 'passenger', 'tallpine', 'stillwater', 'goldleaf', 'foxford', 'herdway',
  'ledger', 'windsweep', 'delta', 'heron', 'northcap', 'southcap', 'ringfall', 'ashfield', 'cinderrift', 'terraces', 'geyser',
  'palmkeys', 'lantern', 'violet', 'bloomedge']
REG = ['rust'] * 4 + ['green'] * 3 + ['ember'] * 2 + ['grass'] * 3 + ['black'] * 2 + ['polar'] * 2 + ['cinder'] * 3 + ['steam'] * 2 + ['shoals'] * 2 + ['bloom'] * 2
REGIONS = ['rust', 'green', 'ember', 'grass', 'black', 'polar', 'cinder', 'steam', 'shoals', 'bloom']
REGNAME = {'rust': 'THE RUST', 'green': 'GREENREACH', 'ember': 'EMBERWOOD', 'grass': 'THE LONG GRASS', 'black': 'BLACKWATER',
  'polar': 'THE POLAR CAPS', 'cinder': 'CINDERLANDS', 'steam': 'STEAMWELLS', 'shoals': 'THE SHOALS', 'bloom': 'THE BLOOM'}
IX = {n: i for i, n in enumerate(IDS)}
# Contingency's land borders (js/contingency-atlas.js, CONT_LAND without Argos): every shape must have exactly these.
# What runs along each: m a mountain range (height), r a river, - open ground.
BORDERS = {
 ('pathfinder', 'redwash'): ('m', .45), ('ironbluff', 'pathfinder'): ('r', 0), ('dustgate', 'pathfinder'): ('m', .4), ('dustgate', 'ironbluff'): ('m', .35),
 ('ironbluff', 'redwash'): ('r', 0), ('passenger', 'pathfinder'): ('m', 1.0), ('dustgate', 'passenger'): ('m', .8), ('pathfinder', 'stillwater'): ('m', .95),
 ('foxford', 'pathfinder'): ('m', .9), ('foxford', 'redwash'): ('m', .8), ('goldleaf', 'redwash'): ('m', .7), ('foxford', 'goldleaf'): ('r', 0),
 ('foxford', 'stillwater'): ('r', 0), ('foxford', 'tallpine'): ('m', .6), ('stillwater', 'tallpine'): ('r', 0), ('passenger', 'stillwater'): ('r', 0),
 ('passenger', 'tallpine'): ('m', .4), ('herdway', 'tallpine'): ('-', 0), ('herdway', 'ledger'): ('r', 0), ('herdway', 'windsweep'): ('r', 0),
 ('ledger', 'windsweep'): ('m', .45), ('delta', 'windsweep'): ('m', .5), ('heron', 'windsweep'): ('m', .5), ('delta', 'heron'): ('r', 0),
 ('ashfield', 'ringfall'): ('m', .7), ('cinderrift', 'ringfall'): ('m', .6), ('ashfield', 'cinderrift'): ('m', .8), ('geyser', 'ringfall'): ('m', .5),
 ('geyser', 'terraces'): ('r', 0), ('bloomedge', 'terraces'): ('m', .9), ('terraces', 'violet'): ('m', .9), ('bloomedge', 'violet'): ('r', 0),
 ('ashfield', 'violet'): ('m', .7), ('delta', 'lantern'): ('-', 0),
 ('foxford', 'northcap'): ('-', 0), ('goldleaf', 'northcap'): ('-', 0), ('northcap', 'tallpine'): ('-', 0), ('cinderrift', 'southcap'): ('-', 0)}
SEA = [('dustgate', 'palmkeys'), ('passenger', 'palmkeys'), ('windsweep', 'geyser'), ('windsweep', 'ringfall'), ('ledger', 'geyser'), ('ledger', 'ringfall'),
  ('heron', 'cinderrift'), ('bloomedge', 'goldleaf'), ('bloomedge', 'redwash'), ('bloomedge', 'ironbluff'), ('violet', 'goldleaf'), ('violet', 'redwash'),
  ('violet', 'ironbluff'), ('palmkeys', 'lantern')]
SEAS = [('THE WARM SEA', -88, -52), ('THE NARROWS', 37, 0), ('THE LONG SEA', -157, -59), ('THE COLD SEA', 78, 60), ('THE GREY SOUND', -8, -62)]

# The atlas's landmarks (LORE.md: The atlas): kind, name, longitude, latitude, the territory each stands in.
LANDMARKS = [
  ('uplink', 'Northcap Uplink', -80, 79, 'northcap'), ('uplink', 'Lantern Reef Uplink', -56, -18, 'lantern'), ('uplink', 'Stillwater Uplink', -104, 54, 'stillwater'),
  ('hull', "the Pathfinder's hull", -116, 29, 'pathfinder'), ('town', 'Passenger Town', -84, 34, 'passenger'),
  ('post', 'Ledger Post', 0, 38, 'ledger'), ('post', 'Spring Market', 76, 14, 'geyser'),
  ('wreck', 'wreck of the Kestrel', -30, -20, 'delta'), ('wreck', 'wreck of the Ninth Survey', 118, -36, 'ashfield'), ('wreck', 'wreck of the Halvard', -166, 64, 'goldleaf'),
  ('spire', 'the Ring Shard Spire', 78, -25, 'ringfall'), ('place', 'the Long Falls', -74, 61, 'tallpine'), ('place', 'the Stone Forest', -156, 35, 'redwash'),
  ('place', 'Glass Lake', -130, 82, 'northcap'), ('place', 'the Clock Geyser', 110, 19, 'terraces'), ('breach', 'the Breach Fields', 144, -15, 'violet')]

SHAPE = dict(
  # corners settled by hand, so the land borders are the rules' own: from, to, (west, east, south, north)
  give=[('stillwater', 'foxford', (-134.5, -129.7, 44, 48)), ('redwash', 'pathfinder', (-134.3, -128, 37.5, 48)), ('lantern', 'palmkeys', (-60, -50, -12.3, -5))],
  basin=(77, -24, 6.8), rift=[(40, -52), (58, -53), (78, -58)],
  own={'herdway': [[(-36, 43, 7), (-40, 47, 5)]], 'tallpine': [[(-58, 52, 10)]]}, bias={'stillwater': 3, 'ledger': -2, 'windsweep': 2, 'dustgate': -1.5, 'pathfinder': 2.5}, neck=[[(-50, 48, 3), (-36, 42, 3)]],
  keys=[[(-64, 0, 6.6), (-60, 3, 4.7)], [(-54, -7, 5.0)], [(-60, -20, 6.2), (-55, -23, 4.7)], [(-49, -27, 3.4), (-44, -28, 3.0)]],
  carve=[
    [(-126, -48, 6), (-127, -28, 4.5), (-125, -13, 2)], [(178, 4, 5), (-170, 9, 4), (-160, 9, 1.5)], [(-72, 0, 4), (-84, 5, 1.5)],
    [(-56, 24, 5), (-68, 23, 3), (-76, 21, 1.2)], [(-8, 66, 6), (-26, 55, 3), (-37, 50, 1.6)], [(-58, 26, 4), (-52, 36, 2.6), (-51, 41, 1.2)],
    [(18, 68, 5), (11, 58, 3), (6, 49, 1.5)], [(44, 24, 6), (28, 24, 3.4), (17, 21, 1.4)], [(-56, 12, 5), (-40, 11, 2.6), (-33, 9, 1)],
    [(26, -9, 6), (13, -7, 2.4)], [(-8, -60, 6), (-9, -46, 3.2), (-9, -38, 1.4)], [(40, -30, 5), (24, -33, 2.4)],
    [(98, -74, 5), (96, -63, 3), (93, -56, 1.2)], [(38, -40, 6), (52, -41, 2.6)], [(142, -66, 6), (129, -56, 3), (121, -51, 1.2)],
    [(90, 42, 6), (94, 29, 3.4), (95, 20, 1.4)], [(98, -5, 4.5), (109, -6, 7), (118, -11, 5)], [(133, 44, 6), (132, 31, 2.6), (134, 23, 1)],
    [(180, 0, 6), (166, -3, 3), (158, -4, 1.2)], [(178, -30, 6), (164, -30, 2.6)], [(-177, 46, 4), (-168, 51, 1.6)], [(162, 56, 5), (170, 60, 2)],
    [(-146, -46, 5), (-148, -32, 2)]],
  add=[
    [(-88, -22, 6), (-80, -32, 3.6), (-75, -39, 1.6)], [(-158, -22, 6), (-168, -32, 3.6), (-175, -40, 1.4)], [(-166, 30, 6), (-178, 27, 3), (174, 23, 1.2)],
    [(26, 46, 6), (40, 51, 3.4), (52, 50, 1.4)], [(24, -40, 5), (36, -47, 2.6), (43, -48, 1)], [(38, -58, 6), (24, -61, 3), (14, -60, 1.2)],
    [(66, 22, 5), (54, 29, 3), (47, 35, 1.3)], [(112, 28, 5), (117, 41, 2.8), (113, 49, 1.2)], [(158, 28, 5), (168, 40, 3), (171, 48, 1.2)],
    [(160, -34, 5), (168, -48, 2.8), (164, -56, 1.2)], [(-46, 18, 5), (-55, 5, 2.4)], [(-34, -32, 5), (-46, -40, 2.6), (-50, -46, 1)],
    [(-44, 60, 5), (-28, 64, 2.6)], [(-20, 50, 4), (-32, 44, 3.4), (-47, 45, 3.4)]],
  isles=[
    [(176, 14, 1.3)], [(-179, 6, 1)], [(179, -12, 1.5)], [(-177, -20, 1.2)], [(173, -24, 1)], [(58, -36, 1.1)], [(30, -52, 1.2)],
    [(56, 56, 2)], [(66, 52, 1.3)], [(76, 50, 1.6)], [(88, 54, 1.1)], [(100, 58, 1.7)], [(-140, -52, 1.7)], [(-128, -56, 1.2)], [(-112, -50, 1.5)], [(-100, -46, 1)],
    [(140, -62, 1.2)], [(150, -60, 1.6)], [(38, 8, 1.2)], [(46, 14, 1)], [(-28, -58, 1.4)], [(148, 52, 1.6)], [(134, 56, 1.1)]],
  ranges=[[(-170, 20, .5), (-168, -8, .7), (-158, -26, .4)], [(-34, 26, .3), (-30, 8, .4)], [(8, 56, .5), (24, 40, .6)], [(164, 26, .6), (166, 10, .5), (164, -20, .6)],
    [(52, -52, .7), (80, -62, .8), (110, -58, .7)], [(-92, 60, .5), (-60, 64, .7), (-40, 58, .5)], [(68, 24, .5), (66, 6, .5)]])
