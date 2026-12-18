# The forest spirit becomes a running shadow-girl, 2026-12-18

For increment_b0c10a9d8caf (ADR-0032 D7, its shade ADR-0035, amending ADR-0028): the round lavender ghost becomes a
thin, almost-2D cartoon shadow of a little girl that runs about. Captured on its branch, built and played on the box
(RTX 2060 through ANGLE, Chrome headless), on seed 7 with the glade grown lush until rabbits came, by
`node packages/tablet/seen-spirit.ts <out>`, at 1280x800 on a desktop (1x); the close-ups are as big as her tablet
draws them (1.5 device pixel ratio).

| what the increment asks | seen |
|---|---|
| a thin, almost-2D shadow of a little girl | a flat cut-out, 0.056 cells thick, in a dusky violet of its own (`spirit-shadow`, #4b4378): a big round head with pigtails (a ponytail side on), an A-line dress, thin arms and legs, white cartoon eyes and a leaf sprout |
| cartoony, not Play-Doh | standing, it faces the camera and leans back 25 degrees so it reads flat, like a drawing; no round, soft body |
| it runs about | on its way to her tap it plays three run frames (stride, pass, flight) at ten a second, side on, facing the way it runs, bouncing higher in flight; it runs along the ground (the hover and floating arc are gone) |
| found at a glance | the only dark violet thing in the forest: darker than every green and ground colour, its hue far from the greens and the trees' shade, its white eyes the brightest marks on it |
| beside the old one | [before and now](spirit-beside-old.png): the old ghost cropped from [docs/seen/forest](../forest/play-desktop-600.png) |

- [standing among the rabbits and her flowers](spirit-standing.png) and [mid-run](spirit-running.png)
- [the run's frames as the tablet draws them](spirit-run-frames.png)
- the factory's renders, both tools: `packages/look-and-sound/art/assets/forest-spirit/renders/` (`forest-spirit-states-close.png` shows the four poses; the factory's renderer turns each asset a quarter turn, so the standing cut-out is seen edge-on there)

The frame budget, measured on the tablet's count with the new spirit (`node packages/tablet/perf.ts`): every contract
holds (p95 16.7 ms at 50:300 and 100:600, CPU 1x and 4x; 59.3 to 60 fps at 6x). The spirit draws about 476
triangles, half the old ghost's 978, one of its four poses at a time.
