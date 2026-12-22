Ithaca I as data (shape 1, look A; the owner's pick, Dec 22 2026): the same land the Contingency globe, the main menu's planet
and the atlas are drawn from (tools/atlas/shape.py, land.py). Made by: python3 tools/atlas/make.py data. For tools that draw
the planet at other scales, such as the Global War map; the game itself doesn't load these.
Projection of both pictures: equirectangular, 2048 x 1024, longitude -180 at the left edge, north up; pixel (i, j) has its
middle at lon = -180 + (i + .5) * 360 / 2048, lat = 90 - (j + .5) * 180 / 1024 (0.176 degrees a pixel). Wraps left to right.
territory.png  8 bit grey: 255 sea, else the territory's index = its index in CONT_TERR (js/contingency-atlas.js) and in
               places.json "territories". The coast, the ice caps (14 Northcap, 15 Southcap) and the borders are the globe's.
height.png     8 bit grey: 128..255 land, (v - 128) / 127 * 1.6 = height (plains under .15, hills .3 to .5, mountains over .6);
               0..127 sea, (127 - v) / 8 = roughly how many degrees from the coast (deeper = darker; 15.9 at most). Ice is 128.
rivers.json    the bigger rivers, biggest first: [[lon, lat, size], ...] from spring to mouth (size grows; a river on a 200 x 100
               map wants size over about 12). Longitudes are -180..180, so a river may jump across the 180th meridian.
places.json    territories (id, name, region, at = where its marker stands [lon, lat], share of the globe), regions, landmarks (with the
               territory each stands in), seas (the names in the lore; the new gulfs and bays have no names, leave them so),
               borders (all 38 land borders: what runs along each: mountains with their height, a river, or open ground),
               crossings (the sea links), ranges (the other mountain chains, [lon, lat, height] points), basin (the Ringfall
               Basin's great crater), rift (the Cinder Rift's line).
