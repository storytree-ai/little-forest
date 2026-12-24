# Walk and green alone, and a flower never in the way of a tap, 2026-12-24

For increment_8cba30363f91 (ADR-0043 D1 and D5). Mick said: "Can we remove the topology controls I don't think digging
and raising land is fun", and of the flowers, "when you click on them it does the animation rather then being able to
change the terrain" (voice.note_6bff9137f4b4).

Captured on its branch, the built game played on the box (Chrome headless through ANGLE) on seed 7, by
`node packages/tablet/seen-actions.ts <out>`, at 1280x800 on a desktop (the mouse) and at her tablet's size (1920x1200
pixels, 1.5 device pixel ratio, touch). Every check it makes passed in both.

| what the increment asks | desktop 1280x800 | tablet's size |
|---|---|---|
| the panel holds walk and green, no dig and no raise | [start](actions-1-start.jpg) | [start](actions-1-start-tablet.jpg) |
| a flower on ground set bare round it for the picture | [bare](actions-7-flower-bare.png) | [bare](actions-7-flower-bare-tablet.png) |
| green chosen, a tap on that flower: the ground there greens, and the flower stands | [greened](actions-8-flower-greened.png) | [greened](actions-8-flower-greened-tablet.png) |
| walk chosen, a tap on it from seven cells off: she comes to it, and only walks | [walked](actions-9-flower-walked.jpg) | [walked](actions-9-flower-walked-tablet.jpg) |

[Her two dances](dances-frames.png), green and rain, from `seen-dances.ts`. The wiggle that goes with each tap on a plant
is checked by `packages/hands/src/play.test.ts`, which also sets the same taps on a flower, a shrub and a tree against
the same taps on bare ground: she stands in the same place and the same cells green.

The frame budget (`perf.ts`, 1x and 4x CPU throttle, a loaded box): p95 at or under 16.8 ms in every run, at 50 animals
and 300 plants, at 100 and 600, and walking, against a budget of 33.4 ms.
