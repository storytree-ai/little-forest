# Grass with a hidden health, 2026-12-30

For increment_f853ba2f81f1 (ADR-0051 D7), made on Claude Opus 5.6.

`node packages/tablet/seen-grass-health.ts <out dir>` greens the land she sees, lets ordinary weather go over it (45 seconds of
rain every three minutes) and sets four rabbits grazing, at 1280x800 and at the tablet's 1.5 device pixel ratio. Beside it the same
forest runs with its rabbits eating nothing, to tell what the eating does from what the weather does.

| | 1280x800 | the tablet |
| --- | --- | --- |
| before they graze | [before](grass-before.jpg) | [before](grass-before-tablet.jpg) |
| after ten minutes of grazing | [grazed](grass-grazed.jpg) | [grazed](grass-grazed-tablet.jpg) |

- **Where they have eaten**, round her in the middle, the grass is short and still green: 18 of the glade's 100 cells stand under
  half their height, none in the forest where they eat nothing.
- **No dirt comes of it.** The one cell of the glade that browns, by the burrows, browns in both: a dry corner, by the drought's own rule.
- Grass goes to straw now only as its ground dries. The first try drew grass eaten down as straw, and it still looked like a bare patch.
