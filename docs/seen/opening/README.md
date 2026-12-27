# A forest opens, seen

`node packages/tablet/seen-opening.ts docs/seen/opening` (ADR-0046 D6), forests 7 and 2, at 1280x800 and, named `-tablet`, at
the same size at the tablet's 1.5 device pixel ratio. Every check passed.

| picture | what it shows |
|---|---|
| `1-desert` | the whole land desert, the river nearly dry in its bed; the camera comes down it |
| `2-walks-on` | she walks on from the side |
| `3-dance-low`, `4-dance-up` | her opening dance: down to the ground, then up with her arms open, the green spreading from her feet |
| `dance` | the dance close up, eight moments of it |
| `5-rain`, `6-river-fills` | it rains, and the river fills its bed |
| `7-hers` | the sun is out, the bars are gone and the switch is there: play has begun |

It is over in 16 to 17 seconds. A tap in it does nothing, and none is kept. Most of the desert beyond her patch is still sand
after it. The tree at the lower left is the emblem tree, which shows a parent how the forest does, so it is green from the start.

## How soon life comes

A headless game on seeds 1, 2, 5 and 7: she stands about the glade every nine seconds and lets it rain 40 seconds in every 150.
Seconds from when play begins, from the green start as it was and from the desert:

| | first flower opens | first bloom | first rabbit | second rabbit | first bee |
|---|---|---|---|---|---|
| green start | 15 to 16 | 36 to 37 | 9 | 81 | 57 to 94 |
| desert, after the opening | 5 to 17 | 27 to 38 | 9 | 81 | 155 to 213 |

Bees come later, for there are fewer flowers: only where she has been is green.

## The frame budget

At 4x CPU throttling, 1280x800 at a 1.5 pixel ratio, the opening on `?perf`, twice (p95 ms; the budget is 33.4): walking on 16.8
and 16.8, the dance 16.7 and 16.8, the rain 16.7 and 16.8, the sun 16.8 and 16.7. The target crowd (`perf.ts --counts 50:300
--throttle 4`): standing 16.8, walking in the sun 33.3, in the rain 33.3, as the rain stops 33.3. Not her tablet itself.
