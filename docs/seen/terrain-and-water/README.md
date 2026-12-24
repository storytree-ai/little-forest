# Terrain raised, lowered and randomised; rain runs downhill, pools and floods; a thin, clean stream, 2026-12-22

For increment_5922b2a331de, from Mick's voice notes of 2026-12-21: "when you lower the topology to dig a hole ... it
doesn't really look like a hole ... we should be lowering and, and raising the topology. so that you can get natural
hills ... somewhat randomize the topology ... when we get rain ... you could flood the map and the water will naturally
go down into the lower bits of the map" (voice.note_84d6f4bddff4), and "rivers and water banks ... looked too wide ...
and blotchy" (voice.note_e51dcd4b2fd0). Built from the research pass (research_d7bf9e6fe83a; ADR-0039).

Captured on its branch, built and played on the box (Chrome headless through ANGLE), seed 7 at 1280x800 and at the
tablet's 1.5 device pixel ratio (touch), by `node packages/tablet/seen-water.ts <out dir>`. All 25 of its checks passed
(12 at each size, and one across two new games).

| shot | what it shows |
| --- | --- |
| [hole](land-02-hole.png), [tablet](land-02-hole-tablet.png) | dig chosen and three taps: a hole, its floor 0.47 cells down, its sides earthy and darker, the ground round it 0.4 to 0.5 cells above its floor |
| [hill](land-03-hill.png), [tablet](land-03-hill-tablet.png) | raise chosen and three taps: a round hill 0.75 cells up, its side away from the sun shaded (the spirit stands on it) |
| [both](land-04-dug-and-raised.jpg), [tablet](land-04-dug-and-raised-tablet.jpg) | the whole screen: the hole and the hill, the land's own soft natural rises and hollows, the panel walk, green, dig and raise |
| [rained](land-05-rained.jpg), [hole](land-05-rained-hole.png), [tablet](land-05-rained-tablet.jpg), [hole](land-05-rained-hole-tablet.png) | rain from the top-left: it ran down into the hole and the low ground and pooled there (322 of 2304 cells), most of the land dry |
| [flooded](land-06-flooded.jpg), [tablet](land-06-flooded-tablet.jpg) | rain kept up, spell after spell: the land floods (1981 of 2304 cells under water), the hill she raised an island |
| [seed 7](land-07-seed-7.jpg), [seed 8](land-07-seed-8.jpg) | two new games open on different natural heights (1851 of 2304 cells differ) |
| [stream](land-08-stream-close-tablet.png) | the stream close: a thin ribbon in its carved channel, a thin mud bank, short glints running down it |

How it works:

- **Real heights** (`packages/meadow/src/terrain.ts`). Each forest's land is seeded fractal simplex noise (three.js's
  `SimplexNoise`, MIT, already a dependency), its glade held nearly even and the stream's valley carved. Dig and raise
  are a small soft brush with a smoothstep falloff; a dig puts a quarter of its soil back as a rim; the land then
  settles to a talus limit, so a hole is a bowl. The ground mesh is shaped to the heights (`meadow-stage.ts`), dug
  earth shows bare, hollows darker and slopes softly hillshaded by the low sun; plants, animals and the spirit stand on
  the land.
- **Water** (`packages/meadow/src/flow.ts`). The "virtual pipes" shallow-water model (Mei, Decaudin and Hu 2007, the
  model Timberborn's water uses), on the meadow's 48x48 cells, three steps a tick: rain runs downhill and pools; rain
  kept up floods the land; it dries really slowly. The stream's bed is held as a source and a limited sink, so heavy
  rain overfills it. Standing water is one sheet over the land.
- **The stream** is a thin ribbon (0.2 cells either side of its course) in a carved groove, with a thin mud bank drawn
  per pixel: the wide green halo, the per-cell discs and the blue tint are gone.
- **Frame budget** (`node packages/tablet/perf.ts`, ADR-0024): at 50 animals and 300 plants under 4x CPU throttle, 60
  fps, p95 16.7 ms; at 100 and 600, p95 at or under 33.4 ms; every picture check passed.

## Retired, 2026-12-24

She no longer digs or raises the land (ADR-0043 D1, increment_8cba30363f91), so `packages/tablet/seen-water.ts`, which
made these, is retired, last at `5072b1f`. Rain pooling is checked by `seen-land.ts`, and each forest's
own heights by `packages/meadow/src/land.test.ts`.
