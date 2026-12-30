# A forest opens, seen

`node packages/tablet/seen-opening.ts docs/seen/opening` (ADR-0051 D6), forests 7 and 2, at 1280x800 and, named `-tablet`, at
the same size at the tablet's 1.5 device pixel ratio. Every check passed.

| picture | what it shows |
|---|---|
| `1-desert` | the whole land desert, the river nearly dry in its bed; the camera comes down it |
| `2-walks-in` | a second after she has walked in over the screen's edge |
| `3-stands` | she has slowed, stopped and planted her feet |
| `4-skips`, `5-green-follows` | her slow dance: she skips round where she stopped, and the green comes up where she has been |
| `6-arms-up` | back where she stopped, her arms lifted, the patch whole |
| `dance` | the dance close up, ten moments of it |
| `7-river-rises`, `8-river-fills` | the river fills its bed, with no rain; the camera eases over to it |
| `9-hers` | the bars are gone and the switch is there: play has begun |

It is over in 23 to 24 seconds: she sets out at 3.2, as the camera comes to rest, and walks some four to six seconds; she stands
for one; the dance is eight. She is off the screen until she crosses its edge. A tap in it does nothing, and none is kept. Most of the desert beyond
her patch is still sand after it. The tree at the lower left is the emblem tree, which shows a parent how the forest does, so it
is green from the start.

## How soon life comes

Measured for the opening as it was first made, with rain (ADR-0046 D6); not taken again. `opening.test.ts` holds the limits.

A headless game on seeds 1, 2, 5 and 7: she stands about the glade every nine seconds and lets it rain 40 seconds in every 150.
Seconds from when play begins, from the green start as it was and from the desert:

| | first flower opens | first bloom | first rabbit | second rabbit | first bee |
|---|---|---|---|---|---|
| green start | 15 to 16 | 36 to 37 | 9 | 81 | 57 to 94 |
| desert, after the opening | 5 to 17 | 27 to 38 | 9 | 81 | 155 to 213 |

Bees come later, for there are fewer flowers: only where she has been is green.

## The frame budget

As first made, at 4x CPU throttling, 1280x800 at a 1.5 pixel ratio, the opening on `?perf` held 16.7 to 16.8 ms p95 throughout (the
budget is 33.4). The opening as it is now could only be measured on a machine busy with other work (load 37 to 40 on 12 cores), beside the one before
it under the same load, once each at 4x: the frame's own work was 22.0 ms on average and 42.4 at p95, against 41.6 and 101.0
before; frames were p95 183 ms against 167, both far over the budget from the load. So it does no more work than before, but its
budget is not shown held by this run. It draws nothing new.
