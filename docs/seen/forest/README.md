# A fresh game opens on a forest, 2026-12-18

For increment_e06261b5e8c5 (ADR-0032 D1, its numbers ADR-0034): her patch is a section of a wider forest, not a garden. Captured on its
branch, built and played on the box (RTX 2060 through ANGLE, Chrome headless), on seed 7, by
`node packages/tablet/seen-kit-look.ts <out>` (the play pictures) and `node packages/tablet/seen-look.ts <out>` (the
rabbit), at 1280x800 on a desktop (1x) and at her tablet's 1.5 device pixel ratio.

| what the increment asks | seen |
|---|---|
| trees standing | 64 pines in 20 small groves on every side of the glade, beside the emblem tree; 37 of them stand in view at 1280x800 |
| dirt patches among grass | ragged brown patches of bare ground in the glade and through the forest, no grass tufts on them |
| no border | the stone-sided island edge and the hedge round the glade are gone; only the gap's leafy arch stays, over the worn way in |
| ground running past the edges | the ground, the groves and the scattered pieces run on past all four edges of the screen, at every screen shape the tests try |
| room for the loop | the camera shows 22 cells across, up from 18: half as much land again, the whole glade with about four cells of forest beyond its side corners |
| a rabbit's face readable | a rabbit spans about 44 CSS px, 65 of the tablet's own pixels: ears, eyes and nose still show |

- [fresh, desktop](play-desktop-0.png) and [a minute on](play-desktop-600.png)
- [fresh, tablet](play-tablet-0.png) and [a minute on](play-tablet-600.png)
- [a rabbit, as big as the tablet draws it](look-rabbit.png)

The frame budget, measured on the tablet's count with this forest, is in [docs/perf](../../perf/README.md): every
contract holds.
