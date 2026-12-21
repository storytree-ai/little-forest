# Terrain and water: what standard games do, and what Little Forest takes

The research record in storytree's library is `research_d7bf9e6fe83a` (2026-12-22), under ADR-0039. This page is a copy of
its findings, so the session that builds the terrain (increment_5922b2a331de) has it beside the code;
`pipes-bench.mjs` is the measure it cites (`node pipes-bench.mjs`; not part of the game or its tests).

What this is: the terrain and water research pass for arc_c528bc15b937 (Little Forest's fourth round, ADR-0039 D1 and D2), made on 2026-12-22 by a pool lane (increment_0946d44cbd04, Claude). It answers, by what standard games and existing open-source libraries do, (a) how games sculpt terrain up and down so a dug hole reads as a hole, (b) how they randomise a gentle natural starting map, (c) the cheapest water that runs downhill, pools and can flood, and (d) how they draw thin, clean rivers and banks. Each part ends with what the terrain build increment (increment_5922b2a331de) should do. How it was made: the lane read today's code (packages/meadow/src/water.ts, packages/look-and-sound/src/meadow-stage.ts and island.ts); three research subagents swept the web, one per topic; and the lane measured the recommended water model on the meadow's own 48 x 48 grid (docs/research/terrain-and-water/pipes-bench.mjs on the pull request's branch). Limits: web pages were read through a summarising fetcher, so short quotes may be lightly paraphrased; sources marked [snippet] were seen only in search results; the parameter suggestions are starting points to tune by eye, not sourced values; the timing is from the box's desktop CPU (Ryzen 5 5600X), not the tablet.

---

# The answer first

**Make the ground a real heightmap mesh she can dig and raise with a small soft brush. Open each new forest on seeded simplex noise, kept gentle. Run the water as "virtual pipes" shallow water on the CPU grid, the model Timberborn's water is built on, and draw it as one sheet over the ground. Draw the stream as a thin ribbon in a carved channel, with banks drawn per pixel, not per cell.**

**Nothing here needs a new dependency or costs money.** three.js (MIT, already in the game) has a seedable SimplexNoise and the curve classes. The game already has a seeded mulberry32 random number generator. The water model is about 40 lines written from the paper; no npm package fits better.

**Measured:** the water model takes about 75 µs a step on 48 x 48 cells on the box, so three steps a frame cost about 0.25 ms. Even at ten times slower on the tablet, that is under 3 ms of the 33 ms frame. Light rain pooled in the hollows and heavy rain flooded the map.

**Why the hole doesn't read as a hole today: the ground is flat.** `islandTopGeometry` (island.ts) lays every ground vertex at y = 0. `heightAt`'s heights only tint the ground a little lighter or darker (meadow-stage.ts, `landLight`, "drawn subtly so the forest still reads as flat ground"). A dug hole lowers a number the eye never sees as shape: no sides, no floor, no shadow. Everything in (a) follows from giving the ground real height.

---

# (a) Sculpting terrain up and down

## What standard games do

**The brush.** Every major engine raises and lowers land the same way: each tap adds to, or takes from, the heights under a round brush whose strength fades toward its edge.
- Unreal raises with left mouse and lowers with Shift. Its brush falloffs are Smooth ("a linear falloff that has been smoothed to round off the sharp edges", i.e. a smoothstep), Linear, Spherical and Tip, with a falloff fraction from 0 to 1 (S1, S2).
- Unity advises building shapes up slowly with large, low-opacity brushes (S3).
- Cities: Skylines has Shift, Level, Soften and Slope tools with a size and a strength [snippet] (S4).
- Populous's central power is exactly raise and lower land on grid points [snippet] (S5).

**Keeping slopes sane.** There are two standard ways:
- **A step rule** (Populous, Total War tiles): neighbours differ by at most one level, so a dig or raise spreads outward [snippet] (S5, S6).
- **Thermal erosion with a maximum slope**: wherever a cell is steeper than a talus limit against a neighbour, soil moves down until it isn't. A few passes suffice (S7). Unity exposes this as Resting Angle and Iterations (S8).

**How the games differ.**
- Timberborn digs whole blocks: dynamite removes a block, a terrain block adds one [snippet] (S9).
- From Dust simulated sand flowing under water [snippet] (S10).
- Terra Nil, Townscaper and Dorfromantik don't sculpt free height, so they are no reference here.

## How a dug hole reads as a hole

This is the standard cheap stack, best first.
1. **Real geometry, finer than the cells.** With one vertex per cell, a single dug cell is a dimple with no floor. The usual fix is 2 to 4 vertices across each cell, the heights smoothed between cell centres (S11). Timberborn takes the other route, stepped tiles with vertical walls.
2. **Colour by slope.** Use the surface normal's up-component, `normal.y`: 1 on flat ground, falling toward 0 on a wall. Grass where it is near 1, blending to earth on the hole's sides. Shaders test `normal.y` to keep the top material off steep sides (S12, S13).
3. **Darken the hollow.** A cavity value, the heights' Laplacian (how much lower a point is than its neighbours' average), is baked into a vertex attribute and darkens pits. It is a cheap stand-in for ambient occlusion [snippet] (S14). Give the floor a darker, wetter earth.
4. **A raised rim.** A crater reads by its cavity, inner wall and raised rim. Put part of the dug soil back as a low ring round the hole; a bowl alone reads less as dug [snippet] (S15).
5. **Real light and shadow.** The ground gets real normals, so the game's toon light and its low sun from the upper left shade the far wall light and the near wall dark. The ground mesh casts shadows as well as receiving them, so the hole's near lip throws a shadow into it.

## Recommended for this game

**The ground mesh.**
- Replace the flat island top, inside the land, with a grid mesh of 3 vertices per cell across the visible land, displaced by the meadow's heights with smooth interpolation between cell centres.
- That is about 145 x 145 ≈ 21,000 vertices for 48 cells: one draw call, no extra pixels, so ADR-0024's pixel budget is untouched.
- The rim and sand stay as today around it.
- Plants, rabbits and burrows sit at the interpolated height, one shared `heightAt(x, z)` reading the meadow's grid.

**The dig brush.**
- **Size:** kept small, as Mick asked earlier for holes ("make it a small radius. Something really small", voice.note_bdc3cb7e8dc9). The full depth is at the tapped cell, smoothstep falloff to zero by about 1.2 cells out.
- **Depth:** each tap lowers by one step (about 0.3 of the land's height range), down to a floor of about three steps below the land.
- **Rim:** about a quarter of the removed soil goes back as a ring at 1.2 to 1.8 cells.

**The raise brush.** The same shape mirrored, with no rim, capped a few steps above the land, so taps build a round hill.

**After each tap.** Run two or three thermal passes, so that no neighbour stands more than about one step from another, moving half the excess each pass. This rounds every shape into a natural slope and keeps a dug hole a bowl, not a well.

**Colour.**
- **Slope bands:** grass where `normal.y` is above about 0.9, earthier between 0.75 and 0.9, bare earth below.
- **Hollows:** the cavity darkens by up to about a third; the floor is darker, wetter earth.
- **Bands:** flat, to match the game's toon bands, not a gradient.

---

# (b) A randomised, gentle, natural starting map

## What standard games do

**The standard is fractal noise** (Red Blob Games, "Making maps with noise", S16).
- **Sampling:** `e = noise(f·nx, f·ny)`; the wavelength is the map size over the frequency f.
- **Octaves:** layer them with amplitudes 1, 1/2, 1/4 and divide by their sum (fractal Brownian motion, fBm).
- **Redistribution:** a power, `e^k`, pushes the middle heights down into wider valleys.
- **Edges:** an edge mask settles the borders.
- **Seeds:** a seed per layer. Red Blob recommends simplex noise.
- **Optional domain warping** gives more organic shapes, `fbm(p + w·q)` with q itself noise (Inigo Quilez, S17); kept gentle it is not needed here.

**Libraries, each licence read on its repository:**

| Library | Licence | Notes |
|---|---|---|
| three.js `examples/jsm/math/SimplexNoise.js` | MIT | Already installed (three 0.187). Seedable by passing it a `{ random }` source (S18). |
| `simplex-noise` (jwagner) | MIT | The one Red Blob uses; `createNoise2D(alea(seed))` (S19). |
| `alea` | MIT | A seedable random number generator (S20). |
| FastNoiseLite (`fastnoise-lite`) | MIT | Fractal layering and warp built in (S21). |
| `open-simplex-noise` | Unlicense | (S22) |
| `noisejs` | ISC | (S23) |
| three.js `ImprovedNoise` | MIT | **Not seedable**: the same map every game. |
| THREE.Terrain | MIT | A whole terrain engine, heavier than needed (S13). |

## Recommended for this game

**No new dependency.**
- Use three.js's `SimplexNoise`, seeded from the game's own `mulberry32` (packages/animals uses it already), with the seed drawn fresh for each new forest and kept with the game.
- Take 2 to 3 octaves (amplitudes 1, 0.5, 0.25) at a base frequency of about 1.5 to 2.5 across the visible land, so one or two hills and a hollow or two show. Raise to a power of about 1.3, so the lowland widens.
- Scale to the land's present gentle range (today's heights run about 0.1 to 0.8), then smooth once (a 3 x 3 average or one thermal pass).

**Two places stay held, not left to the noise:**
- **The glade** at the land's middle, where she starts, is flattened toward a middling height, so the forest opens on even ground.
- **The stream's valley** is still carved, along its course, after the noise.

Two seeds give two different forests (the build increment's "two new games open on different natural heights").

---

# (c) The cheapest water that runs downhill, pools and floods

## What standard games do

**1. Virtual pipes shallow water** (O'Brien and Hodgins 1995; Mei, Decaudin and Hu 2007, S24).
- **The model:** each cell holds a water depth d and four outflows, one to each neighbour. Each step:
  1. rain adds to d;
  2. each outflow grows by g·dt times the difference in water surface (ground plus water) to that neighbour, never below zero;
  3. the outflows are scaled down if they would drain more than the cell holds;
  4. d changes by inflow minus outflow;
  5. evaporation takes a little.
- **How it behaves:** water conserves itself, runs downhill, sloshes a little, settles level in hollows and spills over when a hollow fills, so pooling and flooding come for free. A friction factor on the outflows damps the sloshing (S25).
- **Cost:** linear in cells (S24).
- **Timberborn uses it:** "Each tile connects to its four neighbors via virtual pipes and has a value representing the depth of water covering it" (S26). Lisyarus's tutorial says Timberborn uses "exactly the same model" (S25).

**2. Cellular automata** (Dwarf Fortress [snippet], DwarfCorp, Terraria, Minecraft; S27 to S30).
- **How they work:** level counts per tile that spread to neighbours.
- **Cost:** as cheap as pipes.
- **Look:** with no momentum the water looks stepwise and blocky. Minecraft's doesn't conserve water, so it can't meaningfully fill a map.
- **Verdict:** on a one-height-per-cell grid they are a cruder virtual pipes; no reason to choose them.

**3. Priority-Flood** (Barnes, Lehman and Mulla 2014, S31) and D8 drainage (Red Blob, S32).
- **What it gives:** a static "where water would stand" map in microseconds, about 20 lines of code.
- **Limit:** it can't animate rain arriving or a flood spreading.
- **Verdict:** a helper at most.

**Libraries.**
- No npm package implements virtual pipes or Priority-Flood for this; both are short and are written from the papers.
- MIT references to check parameters against: skunami.js (a three.js pipe model, 2013) and LanLou123/Webgl-Erosion (S33, S34).
- three.js's `webgl_gpgpu_water` and evanw/webgl-water (MIT) are ripple effects on flat water, not flow over land.
- richdem's Priority-Flood is GPL-3.0: don't copy it.

## Measured on the meadow's grid

`pipes-bench.mjs` runs virtual pipes on 48 x 48 cells over today's `heightAt` waves, in plain JS with Float32Arrays: dt 0.03 s, outflow friction 0.98 a step, evaporation 0.002 a second. Rain falls for 20 s, then the water settles for 60 s:
- **Light rain** (0.04 deep over the land): 418 of 2,304 cells end under water, **359 of them in the lowest quarter of the ground**. It ran down and pooled in the hollows.
- **Heavy rain** (0.2 deep): **1,954 of 2,304 cells under water**. The map flooded.
- **Cost:** about 75 µs a step on the box's desktop CPU, so three steps a frame cost about 0.25 ms. The tablet is unmeasured; ten times slower would still be under 3 ms of a 33 ms frame.

**A trap found on the way:** Terraria's "too thin, remove it" cutoff must stay below what one step's rain adds. With a cutoff of 0.002 against 0.0003 of rain a step, the rain was wiped as it fell and nothing ever pooled.

## Recommended for this game

**Virtual pipes, written from Mei 2007, on the meadow's own grid, on the CPU.**

**What it replaces.** Water depth becomes a meadow column beside height. It replaces:
- `hollowsOf`, `poolCells` and `POOL_MOST`'s cap (the model pools by itself; a flood is just enough rain);
- the hole's own fill-and-dry bookkeeping. A hole is lowered ground, and the water fills it.

**How it runs.**
- **Steps:** fixed, about 0.03 s each, two or three per frame from the meadow's clock, so it stays deterministic under test.
- **Boundary:** closed at the land's edge.
- **Evaporation:** very slow, so a spell's pools last the quarter hour Mick asked for (voice.note_07a3646ccda7), and faster under her sun as `SUN_DRYING` does today.
- **Below about 0.01 deep:** a cell counts as dry ground for the grass.
- **Above about 0.3:** a flooded cell, which is what increment_c3ca02999427's rabbits flee.

**The stream.**
- It becomes a source: cells at its head held at a set depth.
- A sink at its mouth takes the same back out, so the stream runs without flooding the forest by itself.
- A hole dug beside it fills from it because the water flows in, not by a rule.

**Drawing it.** One water sheet over the ground mesh, its vertices at ground plus water depth, hidden where dry (S24, S26):
- colour from shallow to deep blue by depth, in the game's flat bands;
- a light shore band where it is shallow;
- the shoreline rounded by the depth buffer where the sheet meets the ground.

It replaces the per-cell puddle tint (see (d)).

**Priority-Flood** is optional. It is worth it only if a later session wants a cheap "where will the water stand" map, for example for rabbits choosing high ground for burrows (increment_c4fd60293d1b), which can simply read the heights.

---

# (d) Thin, clean rivers and banks

## Why today's look too wide and blotchy

From the code, in meadow-stage.ts and water.ts:
1. **The bank is wider than the water.** The stream is 0.84 cells wide (radius 0.42). Around every water edge the ground shader then paints a lush-green halo out to about 1.4 cells and a muddy band, plus a stroke jitter. What reads as "the river" is three or four cells across.
2. **Pools are a heap of discs.** Each pooled cell is drawn as its own disc of radius 0.7, 1.4 cells across. Neighbouring discs overlap into scalloped blobs, not one outline.
3. **Wet ground is tinted per cell.** Every puddle cell is tinted 88% water-blue through the 48 x 48 `field` texture, linearly filtered. That smears blue over whole cells wherever rain stood: blotches with soft square edges.
4. **The edge is sampled coarsely.** It is held at 8 texels a cell and then broken up by the paint strokes, so it wavers rather than running clean.

## What standard games do

**A spline ribbon in a carved channel.** This is the standard in engines and tools.
- **The ribbon:** sample a smooth curve along the river. At each point put two vertices at plus and minus half the width, giving a thin strip with texture coordinates along it and across it. A flow texture scrolls along the strip, and foam sits where the across-coordinate nears the edge.
- **The channel:** the terrain is carved under the strip with a falloff.
- **Who does it:**
  - Godot's Waterways addon (MIT, S35);
  - Unreal's Water plugin, where rivers "carve out the landscape beneath them along the path of the spline" with falloff settings [snippet] (S36);
  - R.A.M, Unity's River Auto Material (paid; reference only) [snippet] (S37).
- **Red Blob's mapgen4 (2025)** moved rivers from baked textures to a curve computed per pixel inside each triangle: "The rivers look sharper" (S38).

**Edges by distance, per pixel.**
- Inigo Quilez's segment distance gives every pixel its exact distance to a polyline (S39). A smoothstep over `fwidth(d)` makes a one-pixel anti-aliased edge, free of the cell grid.
- Valve's distance-field method stores a distance in a small texture and thresholds it for crisp, vector-like edges from low resolution (S40).
- Depth-buffer foam, Roystan's toon water (Unlicense, S41), needs an extra depth pass. That is skipped on the tablet (ADR-0024), since the stream's shape is known.

**Pools from a smoothed mask.** Blur the wet mask and cut it at one half: neighbouring wet cells merge into one rounded pool instead of a chain of discs. d3-contour with d3-array's `blur` does this with marching squares, ISC (S42). Avoid the npm `marching-squares` and `marchingsquares` packages: both AGPL-3.0. With the water sheet of (c), the depth buffer does this rounding for free.

**Timberborn's own water** draws per cell, and players report "linear or blocky artefacts" [snippet] (S43). That is the warning against drawing water from cells.

## Recommended for this game

**1. The stream as a ribbon in a channel.**
- **Curve:** a three.js `CatmullRomCurve3` (centripetal; MIT) through `STREAM_COURSE`.
- **Strip:** a flat strip 0.3 to 0.5 cells wide, laid just above a channel carved into the new heightmap with about half a cell of falloff.
- **Material:** toon water, two or three flat bands of blue, a slow scrolling ripple along the flow (so a child sees which way it runs) and a thin pale edge line.
- **Width:** the meadow's own stream radius narrows to match, so the grass and rabbits keep agreeing with what is drawn.

**2. Banks drawn per pixel, thin.**
- **Distance:** in the ground shader, the distance to the stream's course is computed from its points passed as a small uniform array. If the course is long, bake it once into a distance texture at 32 or more texels a cell.
- **Bands:** a wet-mud band about 0.15 cells wide and one thin darker line, then grass, each edge anti-aliased with `fwidth`.
- **Drop:** the 1.4-cell lush halo and the stroke jitter on the water's edge go.
- **Green:** the grass beside water still grows lush in the simulation; it just isn't painted as a band.

**3. Pools and floods from the water sheet of (c).**
- Not discs and not a per-cell tint.
- Drop `POOL_CELL`'s discs, and drop the `field` texture's puddle tint for water. The puddle state can stay for the plants' rules without being drawn as blue.
- If a still-water edge needs to be crisper than the sheet gives, threshold a blurred wet mask in the ground shader, as for the banks.

---

# What the terrain build increment (increment_5922b2a331de) should do

It is big; it would be cleaner as three pull requests in this order, each with its contracts and tests, the frame budget measured after each (ADR-0024):

1. **Ground with real height.**
   - The meadow's heights come from seeded simplex noise (three.js SimplexNoise, MIT) with the glade flattened and the stream's valley carved.
   - A subdivided, displaced ground mesh (3 vertices a cell) with real normals that casts and receives shadows.
   - Slope and cavity colouring in flat bands.
   - Dig and raise as small smoothstep brushes, a rim round a dug hole, and two or three thermal passes after each tap.
   - Things sit at the ground's height.
   - Tests: two seeds give different heights and one seed gives the same; a dig lowers the tapped cell most and raises a rim; a raise makes a hill; no neighbour step exceeds the talus limit.
2. **Water that flows.**
   - Virtual pipes (Mei 2007) on the meadow grid, in fixed steps from its clock: rain adds water, the stream is a source with a sink, evaporation is very slow and faster under sun.
   - Pools and holes fill by flow; a flooded cell is deeper than a set depth.
   - Drawn as one water sheet.
   - Retires `hollowsOf`, `poolCells`, `POOL_MOST`, the holes' fill-and-dry and the per-cell water tint.
   - Tests:
     - water on a slope ends in the hollow below;
     - water is conserved apart from evaporation and the stream's sink;
     - light rain leaves most of the land dry, and sustained rain floods most cells;
     - a hole dug beside the stream fills.
   - Keep the rain-cutoff trap above in mind.
3. **A thin, clean stream and banks.**
   - The stream as a ribbon in a carved channel.
   - Banks as a thin per-pixel band, with the lush halo, discs and jitter removed.
   - Judged by a capture at 1280x800 and at the tablet's size next to today's.

**No dependency is needed.** If the build prefers a library for noise, `simplex-noise` with `alea` (both MIT) are the named alternatives, their licences to be named in the pull request.

---

# Sources

- S1 Unreal Engine, Landscape Sculpt Mode — https://dev.epicgames.com/documentation/en-us/unreal-engine/landscape-sculpt-mode-in-unreal-engine
- S2 Unreal Engine, Landscape Brushes — https://dev.epicgames.com/documentation/en-us/unreal-engine/landscape-brushes-in-unreal-engine
- S3 Unity, Raise or lower terrain — https://docs.unity.com/en-us/engine/current/manual/creating-environments/script-terrain/terrain-height/terrain-basic-sculpting/terrain-raise-lower-terrain
- S4 Cities: Skylines 2 landscaping tools [snippet] — https://segmentnext.com/cities-skylines-2-landscaping-tools/
- S5 Populous, Hardcore Gaming 101 [snippet] — https://www.hardcoregaming101.net/populous/
- S6 Total War developers' blog 5 [snippet] — https://wiki.totalwar.com/w/Developers_Blog_5
- S7 Erosion models (thermal erosion, talus) — https://github.com/vrum/fractalterraingeneration/blob/master/wiki/Erosion_Models.wiki
- S8 Unity Terrain Tools, Thermal Erosion — https://docs.unity3d.com/Packages/com.unity.terrain-tools@5.1/manual/erosion-thermal.html
- S9 Timberborn wiki, Terraforming [snippet] — https://timberborn.wiki.gg/wiki/Terraforming
- S10 From Dust, SIGGRAPH talk [snippet] — https://history.siggraph.org/learning/developing-the-interactive-dynamic-natural-world-of-from-dust-by-bel-and-vimont/
- S11 Red Blob Games, terrain shader experiments — https://www.redblobgames.com/x/1730-terrain-shader-experiments/
- S12 Catlike Coding, Triplanar mapping — https://catlikecoding.com/unity/tutorials/advanced-rendering/triplanar-mapping/
- S13 THREE.Terrain (MIT) — https://github.com/IceCreamYou/THREE.Terrain
- S14 Panda3D forum, ambient occlusion for terrain [snippet] — https://discourse.panda3d.org/t/ambient-occlusion-for-terrain/11257
- S15 SBGames crater paper [snippet] — https://sol.sbc.org.br/index.php/sbgames/article/download/32332/32129
- S16 Red Blob Games, Making maps with noise — https://www.redblobgames.com/maps/terrain-from-noise/
- S17 Inigo Quilez, Domain warping — https://iquilezles.org/articles/warp/
- S18 three.js SimplexNoise (MIT) — https://github.com/mrdoob/three.js/blob/dev/examples/jsm/math/SimplexNoise.js
- S19 simplex-noise (MIT) — https://github.com/jwagner/simplex-noise.js
- S20 alea (MIT) — https://github.com/coverslide/node-alea
- S21 FastNoiseLite (MIT) — https://github.com/Auburn/FastNoiseLite
- S22 open-simplex-noise (Unlicense) — https://github.com/joshforisha/open-simplex-noise-js
- S23 noisejs (ISC) — https://github.com/josephg/noisejs
- S24 Mei, Decaudin and Hu 2007, Fast Hydraulic Erosion Simulation and Visualization on GPU — https://evasion.inrialpes.fr/Publications/2007/MDH07/FastErosion_PG07.pdf
- S25 lisyarus, Simulating water over terrain — https://lisyarus.github.io/blog/posts/simulating-water-over-terrain.html
- S26 Game Developer, Deep dive: Timberborn's water mechanics — https://www.gamedeveloper.com/design/deep-dive-timberborn-s-water-mechanics
- S27 Dwarf Fortress wiki, Water [snippet] — https://dwarffortresswiki.org/index.php/DF2014:Water
- S28 Game Developer, How water works in DwarfCorp — https://www.gamedeveloper.com/programming/how-water-works-in-dwarfcorp
- S29 Terraria wiki, Liquids — https://terraria.wiki.gg/wiki/Liquids
- S30 Minecraft wiki, Water — https://minecraft.wiki/w/Water
- S31 Barnes, Lehman and Mulla 2014, Priority-Flood — https://ar5iv.labs.arxiv.org/html/1511.04463
- S32 Red Blob Games, Polygon map generation (drainage) — https://www.redblobgames.com/maps/polygon-map-generation/
- S33 skunami.js (MIT) — https://github.com/gijs/skunami.js
- S34 LanLou123/Webgl-Erosion (MIT) — https://github.com/LanLou123/Webgl-Erosion
- S35 Godot Waterways (MIT) — https://github.com/Arnklit/Waterways
- S36 Unreal Engine, Water body actors [snippet] — https://dev.epicgames.com/documentation/unreal-engine/water-body-actors-in-unreal-engine
- S37 80.lv, R.A.M River Auto Material [snippet] — https://80.lv/articles/naturemanufacture-r-a-m-river-auto-material
- S38 Red Blob Games, mapgen4 river shader (2025) — https://www.redblobgames.com/blog/2025-09-30-mapgen4-river-shader/
- S39 Inigo Quilez, 2D distance functions — https://iquilezles.org/articles/distfunctions2d/
- S40 Chris Green (Valve) 2007, Improved Alpha-Tested Magnification — https://steamcdn-a.akamaihd.net/apps/valve/2007/SIGGRAPH2007_AlphaTestedMagnification.pdf
- S41 Roystan, Toon Water (Unlicense source) — https://roystan.net/articles/toon-water/ ; https://github.com/IronWarrior/ToonWaterShader
- S42 d3-contour (ISC) — https://d3js.org/d3-contour/contour
- S43 Timberborn feature requests, blocky water [snippet] — https://timberborn.featureupvote.com/suggestions/562954/comment/628908
