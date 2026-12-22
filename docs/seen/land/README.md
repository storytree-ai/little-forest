# Light water and terrain, 2026-12-20

For increment_ffea10505602 (ADR-0038 D5, first half). Mick said: "a small space of the map ... already has like a water
on one of the edges flowing in ... and that area already has green around it", "when it rains ... the water drips down
into you know natural topology", "we make the drying up really really slow", and "Keep it light ... our rivers and
streams are thin, and watering holes are thin".

Captured on its branch, built and played on the box (Chrome headless through ANGLE), on seed 7 with the meadow held and
moved on by the picture check, by `node packages/tablet/seen-land.ts docs/seen/land`, at 1280x800 on a desktop (1x, the
mouse) and at her tablet's size (1920x1200 pixels, 1.5 device pixel ratio, touch). Every check it makes passed in both.

| what the increment asks | desktop 1280x800 | tablet's size |
|---|---|---|
| a fresh forest: the thin stream flows in from past the left edge of her screen, green all round it | [fresh](land-1-fresh.jpg) | [fresh](land-1-fresh-tablet.jpg) |
| two taps of the rain control: the rain runs down to the land's low ground and pools there as thin water, 50 cells over the whole land (3.7% of it), five in view | [pooled](land-2-rain-pooled.jpg) | [pooled](land-2-rain-pooled-tablet.jpg) |
| three minutes with no rain: the pools dry very slowly, smaller (50 cells down to 30) but still there | [later](land-3-three-minutes-later.jpg) | [later](land-3-three-minutes-later-tablet.jpg) |
| a pool close up, three minutes on | [close](land-4-pool-close.png) | [close](land-4-pool-close-tablet.png) |

The land's heights are drawn very lightly, so the forest still reads as flat ground: its hollows are a few percent
darker, and slopes facing the low sun are a few percent lighter.

## Run again, 2026-12-22

Mended for the fourth round's water (increment_8b2c732063b6; ADR-0039): rain now pools and floods, so the third round's
"the water stays thin" (under 8% of the land) is replaced by two checks of the fourth round's intent: the water lies in
the low ground (its cells' ground 0.186 high on average, the dry land's 0.453) and most of the land stays dry (23.5% of
it under water after two taps of rain, 535 cells, drying to 441 three minutes on). All 22 checks passed, 11 at each size.
The pictures above are from 2026-12-20.
