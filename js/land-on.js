'use strict';
/*
 * The one place that says whether the land wears its natural look (window.NEWLAND: js/land-look.js, js/land-water.js, js/landres.js,
 * js/landmetal.js and js/land-ready.js read it, and the list of pictures, art/art-manifest.js, which is why this is the first of the
 * scripts). It is on for everyone; with window.NEWLAND = false set before the page's scripts, or ?oldland in the page's address, it is
 * off, and the land is drawn exactly as it was before. (A check that runs in Node has no window: nothing is set there, and none of the
 * natural land's pictures are listed.)
 */
if (typeof window !== 'undefined') window.NEWLAND = window.NEWLAND !== false && !/[?&]oldland\b/.test((window.location && window.location.search) || '');
