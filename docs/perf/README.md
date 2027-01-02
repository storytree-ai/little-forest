# The frame budget, measured

The research pass set the count and the frame rate (arc end state 11). The count is about 50 animals (bees and rabbits) and
300 plants live on screen at once, with 2x headroom (100 and 600). The rate is at least 30 fps on her tablet, with the
95th-percentile frame at or under 33.4 ms, and 60 fps on a desktop. The meadow ticks at 10 Hz whatever the frame rate.

```
node packages/tablet/perf.ts docs/perf                       # the whole run on the box's GPU, about 4 minutes
node packages/tablet/perf.ts out --gpu swiftshader           # the same in software
```

The harness builds the real game and opens `?seed=7&crowd=A:P&perf&fps=0` in headless Chrome. The viewport is 1280x800
CSS px at a 1.5 device pixel ratio (the Galaxy Tab A9+'s panel); the game draws at a pixel ratio of 1 without MSAA.
`?crowd` fills the glade's round middle with that many wild flowers in bloom and that many animals at work, half bees
and half rabbits. It is never her play. Each run warms up for 2 s, then measures for 8 s through the game's own `?perf`
reading. CPU throttling is DevTools' `Emulation.setCPUThrottlingRate`: 4x stands for a Tab A9+ class CPU, 6x for a
Tab A8. "Work" is the main thread's time per frame, the meadow's ticks plus the drawing's submission.

## Her whole house in view, on the card (2027-01-03)

For increment_1ebd5a014884, main at `0e139d9`, drawn by the box's RTX 2060: **the budget holds with her whole house in view, by day and at night**, so the
roof keeps its leaves. A crowd has no home, so `?house` stands the whole house by it, she asleep in it at night with its lights on and her own light rising;
`?house=near` looks at it from as near as an event does. ([By day](house-day.jpg), [at night](house-night.jpg).)

```
node packages/tablet/perf-alone.ts --work 0 --stretches 1 --house 1              # by day; add --at 562 for night, --house near for near
```

50:300 at 4x, her work held, 8 s each. The box was never quiet, and other work on it only makes a frame longer, so a pass on it counts and a miss does not:

| | p95 / p99 ms | frames over 33.4 ms | work mean / p95 ms | cores busy, the page's own too | draw calls | triangles |
|---|---|---|---|---|---|---|
| house, day | 16.7 / 16.8 | 0 of 476 | 11.0 / 23.1 | 5.9 | 153 | 711,488 |
| house, day, again | 16.8 / 33.4 | 2 of 468 | 12.6 / 24.9 | 8.3 | | |
| house, night | 16.8 / 33.3 | 3 of 473 | 12.2 / 23.9 | 6.8 | 159 | 715,026 |
| house, night, again | 16.8 / 33.4 | 3 of 464 | 13.8 / 26.9 | 9.1 | | |
| house near, night | 16.8 / 33.3 | 2 of 472 | 12.2 / 23.6 | 6.8 | 158 | 714,444 |
| no house, day | 16.8 / 33.4 | 2 of 472 | 10.9 / 23.3 | 6.6 | 139 | 698,688 |
| no house, day, again | 33.3 / 33.4 | 9 of 444 | 13.8 / 28.1 | 9.5 | | |
| no house, night | 16.7 / 16.8 | 0 of 479 | 11.2 / 23.1 | 6.4 | 142 | 701,840 |

Counted over the whole frame, the sun's shadow in it, the house adds 14 draw calls and 12,800 triangles by day, 17 and 13,186 at night: under 2% of the
triangles. What it costs in time is less than the box's other work moves the readings.

Readings that missed, all on a full box: with 11.9 to 12.0 of its 12 cores busy, p95 was 50.1 to 83.3 ms with the house (four readings) and 50.1 and 66.6
without it. At twice the crowd, 100:600, the house by night read p95 33.3 ms with 7.5 cores busy; by day its one reading had 11.2 busy and p95 33.4 ms
rounded, a hair over, so that one is not settled. Not measured: 6x, her tablet itself, or the house while she walks (it soon leaves the screen).

## Her work left alone, on the card (2027-01-03)

For increment_678dde5b41fa, main at `b6e2598`, drawn by the box's RTX 2060: **the budget holds while she works by herself.** `?crowd` holds her work unless
`?work` is given too, so no reading of `perf.ts`, those below among them, had her strolling by herself. `perf-alone.ts` turns it on and leaves her be:

```
node packages/tablet/perf-alone.ts                           # about a minute; --work 0 --stretches 4 to set beside it
```

50:300 at 4x, in stretches of 8 s one after another, one run of each:

| her work, from | cells moved | p95 / p99 ms | frames over 33.4 ms | work mean / p95 ms | cores busy, the page's own too |
|---|---|---|---|---|---|
| on, 2 s | 0.0 | 16.7 / 16.8 | 0 of 479 | 10.1 / 21.3 | 5.0 |
| on, 10 s | 7.3 | 16.7 / 16.8 | 1 of 475 | 10.0 / 21.7 | 4.1 |
| on, 18 s | 0.0 | 16.7 / 16.8 | 0 of 480 | 9.7 / 20.6 | 4.7 |
| on, 26 s | 0.0 | 16.7 / 16.8 | 0 of 479 | 10.1 / 21.4 | 6.1 |
| on, 34 s | 0.6 | 16.7 / 16.8 | 0 of 480 | 8.9 / 18.9 | 4.9 |
| on, 42 s | 5.2 | 16.8 / 16.8 | 2 of 476 | 9.2 / 19.8 | 4.5 |
| held, 2 to 34 s, four stretches | 0.0 | 16.8 / 16.8 | 0 of 1919 | 6.8 to 8.5 / 16.0 to 20.0 | 2.6 to 3.8 |

The box was busier while her work was on, so the 1 to 3 ms between them is not all hers. The meadow ticked 10.0 times a second throughout. Not measured: 100:600,
6x, her tablet itself, or which stretch, if any, had her chasing a rabbit.

## The whole budget on the card again, at both counts (2027-01-02)

For increment_fd4aaf76af98, main at `292a048`, with the smaller pictures of increment_3250ec2a193d in, drawn by the box's RTX 2060 (driver
595.112.13): **the budget holds**, at 4x and unthrottled, at the target crowd and at twice it where that was read.

The box was never quiet for a whole `perf.ts` (other work used a median of 10 to 12 of its 12 cores), so its readings were taken one at a time by a
throwaway script: the same crowd, seed, taps, warm-up and Chrome flags, 8 s each (the sunshine shorter). Each began when other work was using
2.5 cores or fewer, and counts here only if that work averaged at most 3 through it: 13 of 23 did, one for each row.

| quiet | fps | p95 / p99 ms | frames over 33.4 ms | work mean / p95 ms |
|---|---|---|---|---|
| 4x, 50:300, standing | 59.8 | 16.8 / 16.8 | 0 of 477 | 7.6 / 16.6 |
| 4x, 50:300, walking, sun | 58.8 | 16.8 / 33.3 | 1 of 471 | 9.2 / 19.9 |
| 4x, 50:300, walking, rain | 59.0 | 16.8 / 33.3 | 1 of 474 | 8.3 / 19.0 |
| 4x, 50:300, walking, sunshine | 58.8 | 16.8 / 33.4 | 0 of 378 | 8.2 / 18.3 |
| 4x, 100:600, standing | 59.9 | 16.8 / 16.8 | 0 of 479 | 8.2 / 20.3 |
| 4x, 100:600, walking, sun | 58.5 | 16.8 / 33.3 | 1 of 472 | 10.3 / 24.2 |
| 4x, 100:600, walking, rain | 59.0 | 16.8 / 33.3 | 0 of 474 | 9.4 / 23.3 |
| 4x, 100:600, walking, sunshine | 58.0 | 16.8 / 33.4 | 4 of 372 | 10.4 / 22.7 |
| 1x, 50:300, standing | 60.0 | 16.7 / 16.8 | 0 of 479 | 1.8 / 4.0 |
| 1x, 50:300, walking, sun | 60.0 | 16.7 / 16.8 | 0 of 480 | 2.8 / 5.7 |
| 1x, 50:300, walking, rain | 60.0 | 16.8 / 16.8 | 0 of 480 | 2.6 / 5.4 |
| 1x, 50:300, walking, sunshine | 60.0 | 16.7 / 16.8 | 0 of 383 | 2.5 / 5.5 |
| 1x, 100:600, standing | 60.0 | 16.7 / 16.8 | 0 of 480 | 2.4 / 4.9 |

Both crowds kept their full count, and the meadow ticked 9.9 to 10.0 times a second, in every quiet run. The five 4x runs that were not quiet (3.9 to 10.3
cores) read p95 33.3 to 66.7.

`perf.ts --throttle 1,4 --measure 4` was also run once whole, at a load of 15 to 28, and **failed 10 checks**: every p95 at 4x (33.4, a hair over, to 83.3),
59.0 fps in one walk at 1x, and the four walks' distance. Its picture checks all passed: every bee, rabbit and plant is where the meadow puts it. The
distance fails on a quiet box too: she walks just under 20 cells in 8 s, not the 22 it asks (increment_be01c568d64e). Not measured: 6x on a quiet box
(one try, with other work on 9.6 cores, read 50.1 standing), foxes and a full swamp, or her tablet itself.

## The softer ground, and no clouds over the rabbits, on the card (2027-01-02)

For increment_c5f65e3b5948, main at `925dbab`, drawn by the box's RTX 2060 (its driver matches its library again): **the budget holds at 4x**, standing and
walking, with the softer desert and dry ground (increment_31055f148b16) and the rabbits' clouds gone (increment_cd16360781ec) both in.

`perf.ts --counts 50:300 --throttle 4` was run once whole, as the box's load rose from 5 to 14: standing p95 33.4 ms, walking in the sun 33.3, in the rain 50.0
and in the sunshine 49.9, the last two over. So its standing and its walks were run again one at a time by a throwaway script, same crowd, seed, taps, warm-up
and Chrome flags. Each began when other work was using 2.5 of the 12 cores or fewer, and counts as quiet only if that work averaged at most 3 through it:

| 4x, 50:300 | quiet: p95 / p99 ms | frames over 33.4 ms | work mean ms | not quiet (3.5 to 5.5 cores): p95 ms |
|---|---|---|---|---|
| standing | 16.7 / 16.8 | 0 of 481 | 8.3 | |
| walking, sun | 16.8 / 33.4 | 3 of 467 | 10.2 | |
| walking, rain | 16.8 / 33.4 | 5 of 468 | 10.6 | 33.3, 16.8 |
| walking, sunshine | 16.8 / 33.4 | 3 of 374 | 11.0 | 16.8, 16.8, 33.3 |

One quiet reading of each is all six minutes gave, but none of the nine was over. The misses are the busy box's. She walked about 20 cells in 8 s, so
`perf.ts`'s check that she passes a whole screen of new land (22) fails, as it did before this (increment_be01c568d64e). The crowd stands in the green
glade: a screen full of desert was not timed on the card. In software it drew faster than green ([softer ground](../seen/softer-ground/README.md)).

## Foxes and her safe space, main against its branch (2026-12-31)

For increment_24fb9625cc7f. `perf.ts --counts 50:300 --throttle 1,4 --measure 4 --foxes 4`, main (`74f7583`) and the branch turn about, on a very
busy box (load 19 to 35 on 12 cores). At 1x every reading held 60 fps. At 4x **neither build held 33.4 ms throughout**, and the branch was no worse than main:

| 4x: p95 ms / mean work ms | standing | walking, sun | walking, rain | walking, sunshine |
|---|---|---|---|---|
| main, first | 50.0 / 22.1 | 33.4 / 16.9 | 83.3 / 39.3 | 99.9 / 35.9 |
| the branch, first | 49.9 / 21.1 | 33.3 / 14.6 | 50.0 / 19.5 | 50.0 / 21.9 |
| main, second | 33.4 / 16.8 | 83.4 / 34.9 | 66.7 / 29.8 | 83.4 / 43.0 |
| the branch, second | 33.3 / 15.8 | 66.6 / 28.8 | 66.7 / 29.5 | 66.7 / 24.7 |

So the misses are the box's load, by comparison and not by a quiet reading. Nothing more is drawn. The crowd's foxes stand still and are not ticked, so their
tick was timed apart: over twenty minutes of a forest with a family in it, 0.05 ms on average and 2.5 ms at the 99th percentile, unthrottled, ten times a second.

## Frogs, fish and herons fond of her, main against its branch (2026-12-31)

For increment_a70ffffcb89e. `perf.ts --counts 50:300 --throttle 1,4 --measure 4 --swamp 1` on the box's GPU, main (`2e5e232`) and the branch turn about,
with a full swamp's frogs and fish and a heron in the crowd. Both hold the budget:

| fps / p95 ms / mean work ms | 1x | 4x |
|---|---|---|
| main, first | 60.0 / 16.7 / 2.68 | 60.0 / 16.7 / 10.0 |
| the branch, first | 60.0 / 16.8 / 2.82 | 60.0 / 16.7 / 9.58 |
| main, second | 60.0 / 16.7 / 2.15 | 60.0 / 16.7 / 6.51 |
| the branch, second | 60.0 / 16.7 / 2.50 | 60.0 / 16.7 / 5.82 |

The box's other work fell off as they ran, which the work times follow. Set apart in node, the three kinds' own ticks at their fondest took a median of 0.003 to
0.007 ms (main 0.003 to 0.004) and a p95 of 0.03 to 0.04 ms (main 0.01), ten times a second.

## Bees and butterflies fond of her, main against its branch (2026-12-31)

For increment_46834d356ca7. The box was busy with other work (a load of 16 to 24 on 12 cores), so the budget's own readings swung with it, main's as
much as the branch's: `perf.ts` at 4x and 50:300, turn about, gave a p95 of 50.0 then 16.7 ms on main (`44add12`) and 50.0 then 16.8 ms on the
branch. The budget was therefore met only in the quieter pair. What it costs was set apart from the load: the same 360 frames in held pages of
each, unthrottled, on the card, every kind at its fondest, each frame's lowest time of four:

| work ms a frame | main, mean | branch, mean | main, p95 | branch, p95 |
|---|---|---|---|---|
| 50 animals, 300 plants | 3.93 | 3.87 | 8.6 | 7.8 |
| 100 animals, 600 plants | 4.62 | 4.51 | 9.6 | 9.1 |

So it adds nothing that can be measured.

## Her work left alone, its own cost only (2026-12-31)

For increment_abe0e9ca83d2. The box's NVIDIA driver and its library still did not match, so the frame budget itself was **not measured**. It draws
nothing new: she is the same picture in other poses. What it adds each frame is her deciding what to do and looking for an animal to
watch, timed in node over 20,000 frames with 50 bees and rabbits, 300 plants and four fox families: 0.004 ms a frame at the mean, 0.007 ms
at the 95th percentile, and 3 ms the once at most.

## The green at her feet, main against its branch, in software only (2026-12-31)

For increment_458b0497f6a4. The box's NVIDIA driver and its library no longer matched, so Chrome could draw on no card, and the budget itself
was **not measured**. Instead the same 40 frames of walking were run frame for frame in held pages of main (`b889eff`) and the branch, turn
about, unthrottled, drawn in software (llvmpipe), 50 animals and 300 plants, each frame's lowest time of four:

| ms a frame | main, mean | branch, mean | main, p95 | branch, p95 |
|---|---|---|---|---|
| the main thread's work | 4.28 | 4.32 | 10.4 | 10.3 |
| work and drawing, in software | 149.0 | 160.4 | 159.0 | 177.1 |

So it costs the main thread next to nothing. The drawing's 8% is one more texture read a ground pixel, only while there is any such green;
what that is on a card is still to be measured.

## The walk with foxes and a full swamp, on a quiet box (2026-12-29)

Measured for increment_b44528c07310, main at `7bda73e`: with everything in, the walk keeps to the budget at 4x, so nothing was cut. The
crowd of 50:300 with `--swamp 1 --foxes 4` and without either, turn about, by a throwaway script: `perf.ts`'s own walk, seed, taps, warm-up
and Chrome flags, 8 s of walking (5.6 in the sunshine). Each began when other work was using under 2.5 of the 12 cores, and counts here only if that
work averaged at most 3 through it: 24 of 48 did.

| 4x, 50:300, walking | p95 ms, without | p95 ms, with everything | work mean ms, without | work mean ms, with everything | frames over 33.4 ms, without; with |
|---|---|---|---|---|---|
| in the sun | 16.8, 16.8, 16.8, 16.8 | 16.8, 16.8, 16.8, 16.8 | 8.7, 10.4, 8.9, 8.6 | 11.6, 11.0, 11.2, 11.0 | 7 of 1893; 12 of 1869 |
| in the rain | 16.8, 16.8, 16.8, 33.3 | 16.8, 16.8, 16.8, 16.8 | 7.5, 10.7, 9.3, 11.2 | 11.6, 11.3, 10.8, 11.2 | 15 of 1868; 12 of 1873 |
| in the sunshine after it | 16.8, 16.8, 16.8, 16.8 | 16.8, 16.8, 33.3, 16.8 | 11.1, 11.7, 9.1, 9.7 | 11.7, 11.9, 14.2, 12.4 | 15 of 1501; 15 of 1475 |

Every walk went past a whole screen of new land (31 cells; 25 in the shorter sunshine). So the misses of 2026-12-28 were the busy box's.

What the extras cost was also set apart from the box's load: the same walk run frame for frame in a held page (`?ticks=0`), unthrottled, 480
frames, each frame's lowest time of four repeats. The box was busy, so these are for setting against each other, not the budget.

| work ms a frame | mean | p50 | p95 |
|---|---|---|---|
| neither | 3.63 | 2.40 | 10.90 |
| four families of foxes | 3.85 | 2.60 | 10.30 |
| a full swamp | 4.20 | 3.00 | 10.50 |
| both | 4.44 | 3.20 | 10.20 |

They cost about 0.8 ms a frame, most of it the swamp's, and do not raise the p95: the slowest frames are as slow without them. Not measured:
100:600 or 6x with them on a quiet box, or her tablet itself.

## Why `capture.ts` missed the budget: the busy box (2026-12-29)

Measured for increment_45258a698a5f. `capture.ts` had missed its frame budget (its point 11) on every run beside other work. Its two crowds
were opened as it opens them, by a throwaway script, and read in windows of 2 s, each with the cores other work was using through it. Vulkan
on the box's card, main at `c8cf781`, pages not filmed:

| cores other work used | 4x, 50:300 | 4x, 100:600 | 6x, 50:300 | 6x, 100:600 |
|---|---|---|---|---|
| 3 or fewer | none | 16.8; 0 of 239 (2) | 16.8; 0 of 707 (6) | 25.0; 1 of 455 (4) |
| 3 to 5 | 16.8; 6 of 575 (5) | 16.8; 0 of 956 (8) | 50.0; 19 of 176 (2) | 33.4; 42 of 450 (5) |
| 5 to 7 | 16.7; 3 of 465 (4) | 25.0; 27 of 1091 (10) | 33.4; 35 of 428 (5) | 50.0; 77 of 338 (5) |
| 7 to 9 | 33.3; 15 of 658 (6) | 33.4; 20 of 718 (7) | 50.1; 71 of 404 (6) | 50.1; 116 of 425 (7) |
| more than 9 | 50.0; 520 of 2677 (40) | 66.8; 1941 of 4829 (98) | 83.3; 811 of 1310 (36) | 116.6; 1336 of 1683 (64) |

Each cell is the median window's p95 in ms, the frames over 33.4 ms of all drawn, and how many windows. The misses are the box's, not the
game's: with other work on 3 cores or fewer every window held the budget, at 6x too (the worst p95 was 33.3). Quiet windows were few, and
at 4x with 50:300 there was none, but the same crowd held at 6x.

`capture.ts` had also been filming the 4x page as it read it. With other work on more than 9 cores, a filmed page drew 23.6 fps against 28.1
(100:600) and 31.8 against 35.1 (50:300); with less, no clear difference. It now reads pages it does not film, and says the box's load beside
each reading. Run so, with the load at 12 to 13, the 4x profile passed every check (p95 33.3 and 16.8). The 6x profile still missed
at load 16 to 19 (p95 83.3 and 50.0): believe a miss only when the box is quiet.

## The remade rain on a quiet box (2026-12-28)

Measured for increment_0cc528a8d421: the remade rain keeps to the budget. Three builds turn about: just before the rain was remade
(`cbb67fa`), just after (`299c5bc`, which adds nothing else), and main (`24c04c3`).

The box was never quiet for a whole `perf.ts`, so its walk was run alone, by a throwaway script: the same crowd, seed, taps, warm-up and
Chrome, 8 s a walk. Each began when other work was using under 2 of the 12 cores, and counts here only if that work averaged at most 3
through it: 41 of 69 did.

| p95 ms; work mean ms, of each walk | before the remake | after it | main |
|---|---|---|---|
| 4x, 50:300, rain | 16.8, 16.8, 16.8; 8.2, 10.0, 10.3 | 16.8, 16.7, 16.7; 9.1, 9.3, 7.1 | 16.8, 16.8, 16.8; 10.3, 9.6, 9.6 |
| 4x, 50:300, sun | 16.7; 9.7 | 16.8; 9.6 | 16.8; 9.0 |
| 4x, 100:600, rain | 16.8, 16.8, 16.8; 8.8, 11.0, 9.6 | 16.8, 16.7, 16.7; 9.6, 9.2, 9.3 | 33.3, 16.8, 16.8; 12.7, 8.8, 10.3 |
| 4x, 100:600, sun | 16.8; 10.7 | 16.8; 11.2 | 33.3; 12.5 |
| 6x, 50:300, rain | 33.4, 33.2; 15.4, 11.5 | 33.4, 16.8; 15.1, 11.6 | 33.4, 33.4; 13.6, 15.3 |
| 6x, 50:300, sun | 33.3; 11.9 | 33.3; 11.5 | 50.0; 18.6 |
| 6x, 100:600, rain | 33.4; 17.8 | 33.4, 33.4; 15.1, 18.1 | 50.0, 50.0; 18.6, 17.4 |
| 6x, 100:600, sun | 33.4; 15.2 | 33.3; 14.6 | 49.9; 16.6 |

At 4x, the budget's own throttle, every walk held it, at twice the crowd too. Before and after read alike at every count and throttle, so
the slow runs of 2026-12-27 were the busy box's: with other work on 11 of the 12 cores, before and after alike went to 50.0 and 66.7 in the
rain. `DROPS` and `RING_LASTS` stay as they are. At 6x, which has no budget of its own, main read 50 with 100:600, in the sun as in the
rain (and once with 50:300, in the sun), where neither earlier build did: that is something landed since, not the rain. Most sun and 6x cells are one or two walks. Not
measured: standing in the rain, foxes and a full swamp (increment_b44528c07310), or her tablet itself.

## With a napping rabbit's eyelids (2026-12-29, the same box, loaded by other work)

Measured for increment_06c6ee8f15a5. A rabbit gains a ninth part, its eyelids, but its mesh is drawn only while a rabbit in
sight naps: awake, a rabbit draws the eight of "A jointed crowd" below, of 1496 triangles in all with the lids (1500 before).
The harness's crowd never naps, so it draws no more than before.

The box was too busy to hold the budget with or without the change. 50:300 at 4x, 6 s a run, main and this branch in turn, p95 ms:

| build, load average | standing | walking in the sun | in the rain | in the sunshine after it |
|---|---|---|---|---|
| main, 15 | 50.0 | 66.7 | 66.6 | 66.6 |
| this branch, 25 | 50.0 | 83.4 | 49.9 | 50.0 |
| main, 18 | 16.7 | 33.4 | 83.3 | 66.6 |
| this branch, 23 | 50.0 | 66.7 | 83.3 | 83.3 |
| main, 25 | 16.8 | 100.0 | 100.0 | 133.4 |

A run of this branch before them, as the load rose from 4 to 13, read 16.8, 33.4, 33.3 and 50.1. These say nothing of the change, so
its own cost was set apart: the CPU time of `place()` for 12 rabbits in Node, unthrottled, 4000 frames, main and this branch
in turn, four times each:

| us a frame | main | this branch |
|---|---|---|
| all awake | 86, 90, 94, 93 | 79, 100, 103, 77 |
| all napping | 82, 84, 94, 88 | 86, 117, 82, 82 |

The two cannot be told apart. Not measured: drawing the lids while one naps, one more small mesh and its shadow (a part added about
0.35 ms at 4x in "A jointed crowd"), a quiet box, or her tablet itself.

## With the first rabbit to trust her (2026-12-28, the same box, loaded by other work)

Measured for increment_84c5c5ddcfd2 (ADR-0047 D3), this branch and main (`942a1e5`) in the order run, `--throttle 4 --measure 4`:

| p95 ms | load average at the end | 50:300 | 100:600 | walking in the sun | walking in the rain | walking in the sunshine |
|---|---|---|---|---|---|---|
| branch | 15 | 16.7 | 33.4 | **50.1** | **50.0** | **33.4** |
| main | 11 | 16.8 | 16.8 | **50.0** | 33.4 | **49.9** |
| branch | 9 | 16.8 | 16.7 | **33.4** | 16.8 | 33.4 |

Bold failed the check (a reading of 33.4 falls either side of it by a hair). Standing, the branch held the budget both times; walking misses it on main
too, which is queued already (increment_b44528c07310). In every run she walked about 19 cells, short of the check's whole screen, on main too.

The crowd never sees the event, so it was timed apart: seed 7 with five rabbits at 4x, each frame's whole work (its share of the ticks and the
drawing), twice.

| ms a frame | frames | p50 | p95 | most |
|---|---|---|---|---|
| just before | 118 | 14.2, 8.8 | 24.5, 19.1 | 31.0, 28.3 |
| in the event | 235 | 12.1, 8.5 | 22.9, 19.5 | 40.1, 31.3 |
| just after | 200 | 10.3, 11.5 | 22.2, 18.2 | 31.3, 23.2 |

So the event is no dearer than play. Not measured: a quiet box, 6x, or her tablet itself.

## With her home tree (2026-12-28, the same box, loaded by other work)

Measured for increment_768336189c2c (ADR-0048), this branch and main (`a19395d`) in the order run, `--throttle 4 --measure 4`:

| p95 ms | load average at the end | 50:300 | 100:600 | walking in the sun | walking in the rain | walking in the sunshine |
|---|---|---|---|---|---|---|
| branch | 24 | 33.3 | 33.3 | **66.6** | **83.3** | **66.7** |
| main | 18 | **49.9** | **33.4** | **50.0** | **49.9** | **50.0** |
| branch | 14 | 16.8 | 16.8 | **66.7** | 33.3 | 16.8 |

Bold is over the budget (main's 33.4 passed by a hair). Standing, the branch held it twice; walking it did not hold on either, which is queued already
(increment_b44528c07310). In every run she walked about 19 cells, short of the check's whole screen, on main too.

The crowd never sees a night, so her home was timed apart: seed 7 at 4x, each frame's whole work (its share of the ticks and the drawing), run one after another in one page.

| ms a frame | frames | p50 | p95 | most |
|---|---|---|---|---|
| dusk, just before | 45 | 23.7 | 62.7 | 69.9 |
| going home, the first night, to the morning after | 900 | 9.6 | 27.2 | 80.3 |
| by day, the door there | 200, twice | 14.9, 14.0 | 26.1, 24.4 | 36.4, 32.0 |
| by day, the same place, no home | 200, twice | 12.1, 12.2 | 18.8, 19.8 | 26.0, 24.5 |

So the night itself is no dearer than play, and the door by day costs up to about 2 ms a frame at 4x (it is eight more draws), within the budget;
the order may be part of that, for the home was always timed first. Not measured: a quiet box, 6x, or her tablet itself.

## With the rabbits warming to her slowly (2026-12-31, the same box, loaded by other work)

Measured for increment_1e1de832e60b (ADR-0052 D3), `--counts 50:300 --throttle 1,4 --measure 6`, once each, p95 ms:

| | load average at the end | 1x, standing | 1x, walking (sun, rain, sunshine) | 4x, standing | 4x, walking (sun, rain, sunshine) |
|---|---|---|---|---|---|
| branch | 9 | 16.7 | 16.7, 16.7, 16.7 | 33.4 | 16.8, 16.8, 33.3 |
| main (`521d72e`) | 27 | 16.8 | 16.7, 16.7, 16.8 | 33.4 | **50.0**, **66.8**, **50.0** |

The branch held the budget in every reading. Main's misses are the busier box's, so the two are no comparison. Nothing more is drawn. The
steps' times, and a limit on how far a chase takes her, were set after this reading; neither adds work to a frame. Not measured: a quiet
box, 6x, 100:600, or her tablet itself.

## With the rabbits' trust in their bodies (2026-12-28, the same box, loaded by other work)

Measured for increment_ab8cb47f9c52 (ADR-0047 D4), this branch and main (`9b93ec0`) in the order run, `--throttle 4 --measure 5`:

| p95 ms | load average at the end | 50:300 | 100:600 | walking in the sun | walking in the rain | walking in the sunshine |
|---|---|---|---|---|---|---|
| branch | 33 | **66.7** | **66.6** | **83.3** | **66.7** | **66.7** |
| main | 21 | 33.4 | **66.6** | **66.7** | 33.3 | 33.4 |
| branch | 16 | 16.8 | **33.4** | **66.6** | 33.3 | **33.4** |
| main | 16 | 16.8 | 16.8 | 33.4 | 33.4 | **50.0** |
| main | 15 | 16.8 | 33.3 | 33.4 | **33.4** | **50.0** |
| branch | 16 | 16.8 | 33.4 | **50.0** | **33.4** | **50.0** |

Bold is over the budget (a bold 33.4 was a hair over it). In the last, evenest pair both held it standing, and neither did walking, which is
queued already (increment_b44528c07310). The load fell as the first four ran, so they say little of the change. Its own cost was therefore set apart: `place()` for 50
rabbits, every one of them in the pose at once, in Node, unthrottled, 2500 frames, twice:

| ms a frame, p50 | main, sitting | sitting | standing up | sniffing | rubbing | flopped | leaping |
|---|---|---|---|---|---|---|---|
| first | 0.49 | 0.50 | 0.48 | 0.50 | 0.50 | 0.54 | 0.55 |
| again | 0.46 | 0.53 | 0.52 | 0.50 | 0.51 | 0.53 | 0.55 |

So under 0.1 ms a frame with 50 posed, where in play three at most are by her. No more is drawn than before: the same meshes, the same
number of them. Not measured: a quiet box, 6x, or her tablet itself.

## With rabbits that mind her (2026-12-28, the same box, loaded by other work)

Measured for increment_0537938a586f (ADR-0047 D4). The crowd's rabbits are told where she is, as in the game, so they run from her, watch
her and come to her as she stands and walks. This branch and main in turn, 5 s a run at 4x:

| p95 ms | load average at the start | 50:300 | 100:600 | walking in the sun | walking in the rain | walking in the sunshine |
|---|---|---|---|---|---|---|
| branch | 13 | 16.7 | **66.7** | **66.7** | **66.7** | **66.7** |
| main | 19 | **33.4** | 33.4 | **66.6** | **50.1** | **66.6** |
| branch | 24 | 33.4 | **50.0** | **50.0** | **33.4** | 33.3 |
| main | 16 | 16.8 | 16.8 | 33.4 | 33.4 | 33.4 |
| branch | 13 | 16.8 | 33.4 | **50.0** | **33.4** | **50.0** |
| main | 11 | 16.7 | 16.8 | 16.8 | 16.8 | **66.7** |

Bold is over the budget (a bold 33.4 was a hair over it). No pair was clean, and main's quieter runs were the better ones, so these alone
do not show that the budget holds. What the change itself costs was therefore set apart from the box's load: the same crowd told where she is and not, tick by
tick in turn, in one Node process, unthrottled, timing the rabbits' tick and the land's following her. Nothing else in a frame changes: no more is drawn than before.

| ms a tick, mean (p95) | 25 rabbits: told | not told | 50 rabbits: told | not told |
|---|---|---|---|---|
| she walks off over new land | 1.10 (4.97) | 1.26 (4.84) | 0.64 (2.64) | 0.84 (3.31) |
| she walks about among them | 0.76 (3.24) | 0.72 (3.19) | 0.75 (3.19) | 1.28 (3.70) |
| she stands still | 0.54 (1.00) | 0.29 (0.68) | 1.11 (1.97) | 0.79 (1.38) |

So at most about 0.3 ms more a tick, ten ticks a second, and less where they stop to watch her. Not measured: a quiet box, 6x, or her
tablet itself.

## With all the remade art, foxes and a full swamp (2026-12-28, the same box, loaded by other work)

Measured for increment_93c394ebb05e, main at `bcc068a`: `--swamp 1 --foxes 4`, at 4x, in the order run, and once without either.

| p95 ms | load average at the start | 50:300 | 100:600 | walking in the sun | walking in the rain | walking in the sunshine |
|---|---|---|---|---|---|---|
| everything, 8 s a run | 4, rising to 44 | 33.3 | 16.8 | **99.9** | **83.4** | **133.4** |
| everything, 5 s | 18 | **50.0** | 33.4 | **50.0** | **49.9** | 33.3 |
| everything, 5 s | 14 | 33.3 | 16.8 | **50.0** | 33.3 | **33.4** |
| no foxes, no swamp, 4 s | 14 | 16.8 | - | 16.8 | 33.3 | 33.4 |
| everything, 4 s | 14 | **49.9** | - | 33.4 | 33.3 | **50.0** |

Bold failed its check, or is over the budget. So the budget is not shown to hold with everything in. The one run without the foxes and the
swamp was within it, which points at them, but one pair on a busy box does not prove it (increment_b44528c07310). The first run also measured
unthrottled, 58.9 to 60 fps, and 6x: p95 66.7 at 50:300, 133.3 at 100:600, and 150 to 217 walking. The 4 s walks went 19 cells, short of
the whole screen of new land the check wants, so theirs are the kinder readings. Not measured: her tablet itself.

## With her long loose hair (2026-12-28, the same box, loaded by other work)

Measured for increment_e226081e20d5: her hair bends along its length, and her face turns, each frame. Setting her in a pose took a median
of 0.06 to 0.10 ms unthrottled in Node, against 0.04 to 0.07 before. She is drawn in one call as before, with 1,340 triangles as she faces us (1,116 before).
The new look and the old one in turn, 4 s a run at 4x:

| p95 ms | load average at the start | 50:300 | 100:600 | walking in the sun | walking in the rain | walking in the sunshine |
|---|---|---|---|---|---|---|
| new | 24 | **66.6** | **50.0** | 33.4 | 16.8 | 33.3 |
| old | 17 | 16.7 | 33.4 | **50.0** | 33.4 | **49.9** |
| new | 17 | 16.8 | 16.8 | 33.3 | 33.4 | 33.4 |
| old | 15 | 33.3 | 33.3 | **50.0** | **50.0** | **50.1** |

Bold is over the budget (the third row's walk in the rain, 33.4 as printed, was a hair over it too). No run was clean: the box's other work
moves these far more than she does. In the quieter pair the new look was no slower than the old. Not measured: 6x, or her tablet itself.

## With the fish and the heron (2026-12-27, the same box, loaded by other work)

Measured for increment_57501cd71d2c (ADR-0040 D7). `--swamp 1` now also puts the most fish there are near her, 8, and a heron in the crowd.

What they cost, set apart from the box's load: the target crowd with its full swamp in one page at 4x, the fish and the heron put in and
taken out again by turns, 40 times each, and the main thread's work timed for 18 frames each time. Two runs:

| work ms a frame | with them: lowest tenth, lowest quarter, median | without |
|---|---|---|
| first run | 4.90, 4.95, 5.11 | 4.77, 4.83, 5.25 |
| second run | 4.92, 4.96, 5.33 | 4.67, 4.78, 5.05 |

So about 0.1 to 0.2 ms a frame. Their ticks, living by a river with 7 fish in it, take 0.02 ms of the forest's 0.60 on average, unthrottled.

Against the budget: main and this branch in turn, both with `--swamp 1`, 4 s a run at 4x, three pairs, p95 ms:

| p95 ms | processor idle during | 50:300 standing | 100:600 standing | walking in the sun | walking in the rain | as the rain stops |
|---|---|---|---|---|---|---|
| branch | 7% | 33.4 | 50.0 | 16.8 | 50.1 | 50.1 |
| main | 7% | 33.4 | 50.0 | 66.7 | 50.0 | 50.0 |
| branch | 10% | 50.1 | 50.1 | 33.3 | 16.8 | 66.6 |
| main | 41% | 33.2 | 16.8 | 50.0 | 49.9 | 50.0 |
| branch | 49% | 16.8 | 16.7 | 16.8 | 49.9 | 33.3 |
| main | 57% | 16.7 | 16.7 | 16.8 | 33.4 | 33.4 |

The box was busy with other work, and that decides these far more than the branch does: either misses the budget when the processor is
taken. In the quietest pair both hold it standing at both counts, and the branch's walk in the rain misses it (49.9) where main's just holds
(33.4). The fish's shadows were taken out after these pairs, which only lessens the drawing. The 6x runs were not made, and none of this is her
tablet itself.

## With the swamp, its lilies and frogs (2026-12-27, the same box, loaded by other work)

Measured for increment_1bee12497a5d (ADR-0040 D7). `--swamp 1` (`?crowd&swamp`) floats the most lilies there are near her, 90, all in
flower, and the most frogs, 5, amid the crowd. Main and this branch's swamp in turn, 5 s a run at 4x, each begun once the processor was
at least 60% idle:

| p95 ms, work mean ms | processor idle during, mean (least) | 50:300 standing | 100:600 standing | walking in the sun | walking in the rain | as the rain stops |
|---|---|---|---|---|---|---|
| swamp | 62% (38%) | 16.8, 10.2 | 16.8, 10.2 | 33.2, 11.7 | 16.8, 10.4 | 16.8, 10.6 |
| main | 61% (39%) | 16.8, 7.4 | 16.8, 9.0 | 16.8, 11.0 | 16.8, 10.2 | 16.8, 10.5 |
| swamp | 45% (9%) | 16.7, 9.5 | 16.8, 11.2 | 50.0, 21.4 | 16.8, 11.1 | 16.8, 12.1 |
| main | 50% (7%) | 16.7, 8.2 | 16.7, 9.4 | 33.3, 12.6 | 16.8, 11.9 | 33.3, 14.4 |

So a full swamp costs about 1 to 3 ms of the main thread's work a frame at 4x, standing, and in the quieter pair every frame time is
within the budget. In the second swamp run the walk in the sun missed it (50.0), while other work took up to nine tenths of the
processor. Five earlier pairs under a load average of 11 to 38 say little: the target crowd standing held 33.4 in every run of both,
and the walk in the sun missed in every swamp run and in four of main's five. The walk is the tightest of these, and worth
measuring again on a quiet box. The 6x runs were not made, and none of this is her tablet itself.

## With the river (2026-12-27, the same box, loaded by other work)

Measured for increment_ec29eee170ba (ADR-0046 D1). The land lies on a slope, the river's channel is held at its level as the water near her
runs, and the ground's shader draws its bed and the mountains' rock. The measured walk crosses the river some 10 cells out, and has it in
sight for most of the way. At 4x, 5 s a run, in the order they were run:

| p95 ms, work mean ms | 50:300 | 100:600 | walking in the sun | walking in the rain | walking in the sunshine | load average at the start |
|---|---|---|---|---|---|---|
| this branch | 16.7, 8.6 | **33.4**, 18.2 | **66.7**, 23.6 | **33.4**, 15.2 | **50.0**, 20.8 | 13 |
| main | 16.7, 9.7 | 16.8, 11.5 | 33.3, 13.2 | 16.8, 10.2 | 16.8, 12.0 | 14, falling to 9 |
| this branch | 16.7, 8.2 | 16.8, 8.9 | 16.8, 9.8 | 16.8, 9.7 | 16.8, 9.2 | 9 |
| main | 16.8, 7.8 | 16.8, 8.1 | 16.8, 8.7 | 16.8, 9.8 | 16.8, 9.5 | 5 |
| this branch | 16.8, 7.0 | 16.8, 7.8 | 16.8, 10.4 | 16.8, 8.9 | 16.8, 9.5 | 4 |

The first run failed its checks under the box's other work; the two after it, of the same code, were within the budget throughout, level
with main. Without a browser, unthrottled, a tick took 0.4 ms in the sun and 0.8 to 1.2 in the rain (main 0.3, and 0.8 to 0.9), and a step of
her walk 0.4 to 0.6 ms on average (main 0.2 to 0.4). Not measured: unthrottled frames, 6x, or her tablet itself.

## With floods that clear plants (2026-12-27, the same box, loaded by other work)

Measured for increment_40c360f0ffa2 (ADR-0046 D5): each fern and bush of the scenery carries one number more, how far gone in a flood
it is, and the tufts are no longer looked up against the water. At 4x, 5 s a run:

| p95 ms, work mean ms | 50:300 | 100:600 | walking in the sun | walking in the rain | walking in the sunshine | load average at the start |
|---|---|---|---|---|---|---|
| this branch | 33.4, 15.9 | **49.9**, 20.3 | **50.1**, 25.0 | **50.0**, 21.8 | **66.7**, 28.1 | over 20 |
| this branch | 16.8, 11.5 | 16.8, 12.0 | 33.4, 14.6 | 33.3, 14.2 | 33.3, 13.6 | 36, falling to 18 |
| main | 16.8, 10.3 | 16.8, 12.1 | 33.4, 14.7 | 16.8, 12.1 | 16.7, 11.3 | 18, falling to 11 |

The first run failed its checks at 4x under the box's other work; the second, unchanged but for how a drowning bush is drawn, was within
the budget throughout, as main was after it. Unthrottled, the first run held 60 fps. Not measured: 6x, her tablet itself, or a flood
under way in a crowd.

## With the plants' moves remade (2026-12-27, the same box, loaded by other work)

Measured for increment_8a1ecaccb0ec (ADR-0045 D1). Each plant's bending, withering and colour are worked out in its own shader, and its
shadow's, from eight numbers more an instance; as one stage opens out of the last, for up to 1.4 seconds, that plant is drawn twice.
Between the meadow's ticks, while a plant springs or opens, only the plants are drawn anew, no longer the ground and the tufts too. At 4x:

| p95 ms, work mean ms | 50:300 | 100:600 | walking in the sun | walking in the rain | walking in the sunshine | load average at the start |
|---|---|---|---|---|---|---|
| this branch | 16.8, 10.1 | 16.8, 10.9 | 33.4, 14.6 | 33.3, 14.0 | 33.3, 12.3 | 19 |
| main | 16.8, 7.2 | **33.4**, 20.9 | **50.0**, 22.5 | **50.0**, 22.1 | **50.0**, 22.1 | 11 |
| main | 16.8, 13.2 | - | 33.3, 13.5 | 16.8, 9.6 | 16.7, 8.9 | 15 |
| this branch | 16.7, 5.4 | - | 16.8, 8.4 | 16.7, 8.8 | 33.4, 15.8 | 10 |

This branch passed every check in both runs. The box's other work moves these numbers more than the change does, so they say it holds the
budget, not that it is faster or slower than main. The crowd is well and full grown: many plants opening at once was not measured, nor were
6x and her tablet itself.

## With the cracked ground remade (2026-12-27, the same box, loaded by other work)

Measured for increment_65eb472ddaaf (ADR-0045 D1). The cracks are read by the ground's own shader from one more texture (384 texels a
side, drawn in code as the game opens: some 95 ms of the box's CPU, unthrottled), whether or not any ground is cracked; the mesh that laid a stamp of lines in
every cracked cell is gone. At 4x, 50:300, 6 s a run, one run each:

| p95 ms, work mean ms | standing | walking in the sun | walking in the rain | walking in the sunshine | load average near the start |
|---|---|---|---|---|---|
| this branch | 16.8, 6.1 | 16.8, 11.0 | 16.8, 8.9 | 16.8, 10.8 | 7 |
| main | 16.7, 8.2 | 16.8, 11.3 | 16.8, 8.7 | 16.8, 9.3 | not read |

Every check passed on both. 6x, 100:600 and her tablet itself were not measured.

## With the sun remade (2026-12-27, the same box)

Measured for increment_ea80e9b2aa23 (ADR-0045 D1). The sun is 860 triangles in two meshes, and its light seven soft shafts of 96
triangles in one, drawn over the forest for some six seconds after each rain. None casts a shadow, and nothing of it is drawn at any
other time. `perf.ts` now walks through that burst of sunshine too: from the tap that stops the rain, for some six seconds, while the
clouds clear and the rabbits come out again.

At 4x, 50:300, this branch and main turn about:

| p95 ms, work mean ms | standing | walking in the sun | walking in the rain | walking in the sunshine | load average at the start |
|---|---|---|---|---|---|
| main | 16.8, 9.8 | 16.8, 11.1 | 16.8, 12.1 | 16.8, 12.7 | 14 |
| this branch | 16.7, 9.5 | 16.8, 12.2 | 16.8, 11.4 | 33.4, 15.8 | 10 |
| main | 16.8, 8.0 | 16.8, 8.7 | 16.8, 8.5 | **33.4**, 16.2 | 8 |
| this branch | 16.8, 7.8 | 16.8, 9.5 | 16.7, 8.3 | 33.3, 14.2 | 7 |

This branch passed every check in both. An earlier run of it at a load average of 22 to 25 missed walking in the rain (50.0) and in the
sunshine (66.6). Standing still in the sunshine, three rounds each turn about at a load of 16 to 24, both kept to 33.4 throughout.
Main is itself with the remade rain, which is within the budget here in all four runs. 6x and 100:600 were not measured, nor was her
tablet itself, whose own chip draws the shafts' see-through light over the whole screen.

## With the rain clouds and the rain remade (2026-12-27, the same box, loaded by other work)

Measured for increment_5019b9fd9bb1 (ADR-0045 D1). There are six clouds of 869 triangles, a mesh each as before, 1,100 drops of 8, and
the rings where they land: about 440 at once, of 40, in one mesh more. That is some 32,000 triangles while it rains (it was 11,200),
none casting a shadow, and nothing in the sun. Placing it all took 0.1 ms a frame, unthrottled (it was 0.04).

At 4x, 50:300, runs of 5 s, this branch and main turn about:

| p95 ms, work mean ms | standing | walking in the sun | walking in the rain | load average at the start |
|---|---|---|---|---|
| main | 16.7, 9.6 | **33.4**, 17.0 | 33.4, 12.8 | 22 |
| this branch | **50.0**, 20.6 | **66.7**, 29.4 | **66.7**, 29.5 | 16 |
| this branch | 16.8, 10.4 | **66.6**, 25.4 | **50.0**, 20.0 | 24 |
| main | **49.9**, 19.1 | **33.4**, 16.2 | 33.3, 13.8 | 18 |
| this branch | 16.7, 11.2 | 33.3, 14.1 | 33.3, 14.8 | 14 |
| main | 16.7, 9.5 | 33.4, 15.0 | 33.4, 16.2 | 11 |
| main | 16.7, 10.7 | 33.3, 13.1 | 33.4, 15.4 | 10 |
| this branch | 33.4, 19.0 | **66.7**, 29.1 | **83.2**, 34.9 | 12 |
| this branch | 16.8, 12.6 | **50.0**, 19.6 | **83.3**, 33.8 | 26 |
| main | 33.4, 18.6 | **66.6**, 27.4 | **66.7**, 28.9 | 28 |

This branch kept to the budget in one run of its five. Main read up to 66.7 too, and this branch's slow runs were as slow in the sun,
where nothing of this is drawn, so they look to be the busy box's; but it had more of them than main, and only a quiet box would settle
it. 6x and 100:600 were not measured, nor was her tablet itself.

A quiet box has since settled it: the rain is within the budget ("The remade rain on a quiet box", above).

## With the thought bubbles remade (2026-12-27, the same box, loaded by other work)

Measured for increment_52b30a0321b6 (ADR-0045 D1). A bubble is now 782 triangles with grass in it, 893 with a drop and 897 with the
cubs' bowl (in code it was 192 with a bowl, 332 with a drop). There is one mesh for each picture, as before, casting no shadow. Only
an animal that wants something has one, and the harness's crowd wants nothing, so its worst case was made by hand: every one of
the 25 rabbits hungry, each under its bubble.

At 4x, 50:300, runs of 7 s in this order:

| p95 ms, work mean ms | standing | walking in the sun | walking in the rain | load average |
|---|---|---|---|---|
| this branch | 16.7, 10.5 | **33.4**, 15.2 | 16.8, 10.7 | 12 |
| this branch, all 25 rabbits hungry | 16.8, 9.6 | 16.7, 10.0 | 16.8, 11.9 | 9 |
| this branch | 16.8, 6.0 | 16.8, 9.2 | **33.4**, 18.7 | 8 |
| this branch | 33.3, 15.0 | 16.8, 11.6 | **50.0**, 20.7 | 26 |
| this branch | 16.7, 10.1 | 33.3, 12.8 | 33.3, 12.9 | 14 |

The last run passed every check. Those over the budget (bold; 33.4 is over by a hair) drew no bubbles, and the run that drew 25 kept
within it, so they are the busy box's. A first run of 4 s, too short for the walk, read 50.0 in the rain too. Main was not measured
beside it. 6x and 100:600 were not measured, nor was her tablet itself.

## With the emblem tree remade (2026-12-27, the same box, loaded by other work)

Measured for increment_c02b71c8e685 (ADR-0045 D1). There is one tree, now 874 triangles in seven meshes and its falling leaves in an
eighth (eight meshes and its falling leaves before), and the same again in the corner's picture while that shows. Its leaves are
bent on the main thread only when the health has moved enough to see: timed alone in Node, unthrottled, a frame's update took
0.17 ms at the median while the health changed (0.20 at p95) and 0.006 ms while it held.

At 4x, runs of 4 s in this order, load average 19 to 25:

| p95 ms, work mean ms | 50:300 standing | 100:600 standing | walking in the sun | walking in the rain |
|---|---|---|---|---|
| this branch | 33.4, 13.6 | 33.3, 15.4 | 33.3, 15.2 | 33.3, 14.0 |
| main | 33.3, 12.7 | 33.4, 17.7 | **66.6**, 22.3 | **49.9**, 19.9 |
| main | 16.8, 13.1 | 33.4, 16.3 | **50.0**, 19.1 | 33.4, 14.4 |
| this branch | 16.7, 10.1 | 16.8, 12.5 | 33.3, 13.6 | **50.0**, 21.6 |

The runs over the budget (bold) are main's as often as this branch's, or more: the box was too busy for frames to tell the two
apart. Then this branch alone at 50:300, 7 s a run, load average about 16. The first run failed by a hair standing (p95 a little over
33.4); the second passed every check: standing 59.9 fps, p95 16.8 ms; walking in the sun and in the rain, p95 33.3 ms. 6x was not
measured, nor was her tablet itself.

## With the short grass remade (2026-12-27, the same box, loaded by other work)

Measured for increment_42f0d03722cf (ADR-0045 D1). A tuft stands in each of the 2,304 cells live round her, all one instanced
mesh, casting no shadow. It is now 100 triangles (6 before), swaying: 230,400 a frame, 13,824 before.

First, before its shape was settled, tufts of plain blades at 4x with 50:300, standing, one run of 3.5 s each in this order:

| triangles a tuft | 6 | 60 | 120 | 240 | 6 again |
|---|---|---|---|---|---|
| fps, p95 ms | 54.5, 33.3 | 59.7, 16.7 | 60.0, 16.8 | 54.0, 33.3 | 54.0, 33.3 |

So this box cannot tell even 240 from 6. Its GPU is far stronger than a tablet's, so the tuft was held to about 100 all the same
(`grass-tuft.test.ts` keeps it at 108 or under).

Then the finished tuft against main, at 4x with 50:300, runs of 6 s in this order:

| fps, p95 ms, work mean ms | load average, start to end | standing | walking in the sun | walking in the rain |
|---|---|---|---|---|
| this branch | 31 to 24 | 52.8, 33.4, 15.3 | 41.7, **50.0**, 19.7 | 48.0, 33.4, 17.5 |
| main | 24 to 18 | 60.0, 16.7, 11.2 | 47.4, **33.4**, 17.3 | 57.2, 16.8, 13.0 |
| main | 18 to 11 | 59.3, 16.8, 10.8 | 57.2, 16.8, 11.6 | 57.2, 16.8, 12.2 |
| this branch | 11 to 9 | 60.0, 16.8, 10.4 | 56.8, 16.8, 11.9 | 56.8, 33.2, 13.2 |
| this branch | 9 | 60.0, 16.7, 9.8 | 57.8, 16.8, 11.2 | 57.1, 16.8, 10.9 |
| main | 9 | 60.0, 16.8, 9.1 | 56.1, 33.2, 12.9 | 57.7, 16.8, 12.0 |

The first two runs, on the busiest box, went over the budget walking in the sun, this branch and main alike (main by a hair). The
four after it are all within the budget, and the two cannot be told apart. At 100:600, one run of 4 s of this branch, load
about 9: standing 60.0 fps, p95 16.7 ms; walking in the sun, which has no contract at that count, p95 was a hair over 33.4.

What the grass costs a tablet's own GPU is not measured here: only a reading on her tablet settles it. If it falls short, fewer
blades in `make.py` is the first thing to try.

## With foxes (2026-12-27, the same box)

Measured for increment_6ed071776438 (ADR-0046). `--foxes N` (`?crowd&foxes=N`) stands N families by the crowd, each a mother and three
cubs out before their den: 4 families, the most a forest has, are 16 foxes, one instanced mesh a part. The whole run at 4x and
6x, 8 s each, load average 14 falling to 4, passed every check:

| p95 ms, work mean ms | 50:300 standing | 100:600 standing | walking in the sun | walking in the rain |
|---|---|---|---|---|
| 4 families, 4x | 16.7, 8.4 | 16.7, 7.9 | 16.7, 8.6 | 16.8, 10.9 |
| 4 families, 6x | 16.7, 10.3 | 16.8, 12.8 | 33.3, 12.5 | 33.3, 12.9 |

And with and without them in turn, twice, 4 s each at 4x, load average 30 falling to 4:

| p95 ms, work mean ms, of the two runs | 50:300 standing | 100:600 standing | walking in the sun | walking in the rain |
|---|---|---|---|---|
| 4 families | 16.8 and 16.8, 9.5 and 8.3 | 16.8 and 16.7, 9.8 and 10.1 | 16.8 and 16.8, 8.8 and 9.0 | 16.7 and 16.8, 9.2 and 8.6 |
| none | 16.7 and 16.8, 6.4 and 7.2 | 16.8 and 16.8, 8.1 and 7.9 | 16.8 and 16.8, 10.8 and 8.4 | 16.8 and 16.7, 8.9 and 8.2 |

So four families cost about 2 ms of the main thread's work a frame at 4x, and every frame time is within the budget. These foxes stand;
one hunting was not measured. The harness's own check that she walks past a whole screen of new land fails at 4 s a run, being too short a
walk, with foxes or without. None of this is her tablet itself.

## With the ground greening where she stands (2026-12-27, the same box, loaded by other work)

Measured for increment_52573c7134f6 (ADR-0046 D4), at 4x with 50:300. One run of 6 s each, in turn, load average 6 to 12:

| fps, p95 ms | standing | walking in the sun | walking in the rain |
|---|---|---|---|
| this branch | 60.0, 16.7 | 58.5, 16.8 | 59.1, 16.8 |
| main | 60.0, 16.8 | 57.7, 16.8 | 58.3, 16.8 |
| this branch again | 60.0, 16.8 | 57.4, 16.8 | 59.2, 16.8 |

All are within the budget, and the two cannot be told apart. Earlier runs at load averages of 27 to 56 went over the budget, main
as much as this branch. The spirit here never stands long after a walk, so the greening itself is not in these figures. Timed alone
in Node, unthrottled, a tick of the meadow took 0.6 to 0.8 ms with nobody standing and 0.9 to 1.0 ms while she stood and greened,
ten times a second.

Then with the 2x headroom too, eight runs of 4 s at 4x, in the order branch, main, main, branch, twice, load average 21 falling
to 5:

| p95 ms of the four runs | 50:300 standing | 100:600 standing | walking in the sun | walking in the rain |
|---|---|---|---|---|
| this branch | 16.8, 16.8, 16.8, 16.8 | 16.8, 16.8, 16.8, 16.7 | 33.3, 16.8, 33.3, 16.8 | 33.3, 16.7, 16.7, 16.8 |
| main | 16.7, 16.8, 16.8, 16.7 | 16.8, 16.7, 16.7, 16.7 | 16.8, 16.8, 16.8, 16.8 | 16.8, 16.8, 16.8, 16.8 |

Every run is within the budget. Work at 100:600 averaged 10.7 ms on this branch (9.9 to 12.1) and 9.4 on main (7.5 to 11.2): a
small cost cannot be ruled out, but it is less than the spread. In `capture.ts`, run as the box grew busier (load average 8
rising to 21), this branch went over at 4x with 100:600 and at 6x, where main, run just before, was over only at 6x with 100:600.

So 6x (a Tab A8's stand-in) was read in turn as well, three runs each at load averages of 30 falling to 8. Walking, main went over
in each of its three runs and this branch in two; standing, this branch went over in two (load 30 and 11) and main in none. The box
was too busy for frames to settle it, so the forest's tick was timed alone in Node, four runs each in turn, 100 flowers and nobody
standing: medians of 0.48 to 0.50 ms on this branch and 0.49 to 0.50 on main. Whether 6x holds on a quiet box was not measured.

## With long grass remade (2026-12-26, the same box, loaded by other work)

Measured for increment_5807ed55b053 (ADR-0045 D1), at 4x with 50:300. Long grass is still one instanced mesh a stage, of 390
triangles full grown. One run of 6 s of this branch, load average about 7:

| fps, p95 ms, work mean ms | standing | walking in the sun | walking in the rain |
|---|---|---|---|
| this branch | 60.0, 16.8, 9.5 | 58.1, 16.8, 10.4 | 55.8, 33.2, 11.9 |

That crowd's plants are all flowers, so it draws no long grass. With all 300 made full grown long grass instead, by a change
to `crowd.ts` that was not kept, standing, against the same branch drawing the old code-made clump. First, load average 4 to 6,
two readings of 6 s a run, in the order new, old, old, new:

| 300 long grass, standing | fps | p95 ms | work mean ms |
|---|---|---|---|
| remade | 59.3, 59.8, 59.8, 51.6 | 16.8 three times, 33.4 | 9.5, 9.1, 9.1, 13.6 |
| old | 59.3, 59.7, 59.8, 59.7 | 16.8, 16.8, 16.7, 16.7 | 10.1, 8.9, 8.5, 9.3 |

The remade one's last reading was slower, so it was run again, but the box was then far busier (load average 7 to 23) and both
went over the budget at times. Eight runs of 4 s, turn about, at load averages of 16 to 23:

| 300 long grass, standing, busy box | fps | mean | p95 ms | work mean ms |
|---|---|---|---|---|
| remade | 39.9, 45.3, 54.5, 51.5 | 47.8 | 50.1, 49.9, 33.3, 33.4 | 17.0 |
| old | 40.6, 50.7, 48.7, 56.5 | 49.1 | 50.0, 33.4, 33.4, 16.8 | 16.4 |

On the quieter box all are within the budget. On the busy one the two slow down alike, their gap far smaller than the spread of
either, so no cost of the remade clump can be told from the noise.

## With the growing tree remade (2026-12-26, the same box, loaded by other work)

Measured for increment_e50757c36ea0 (ADR-0045 D1), at 4x with 50:300. A tree is still one instanced mesh a stage, of 879
triangles full grown (896 before). One run of 6 s of this branch, load average about 17:

| fps, p95 ms, work mean ms | standing | walking in the sun | walking in the rain |
|---|---|---|---|
| this branch | 60.0, 16.8, 10.5 | 57.4, 16.8, 12.0 | 58.3, 16.8, 11.3 |

That crowd's plants are all flowers, so it draws no tree. With all 300 made full grown trees instead, by a change to
`crowd.ts` that was not kept, three runs each of this branch and main at load averages of 10 to 18 were too noisy to compare
(standing, 49 to 59 fps against 43 to 57), some of both going over the budget; and this branch was the slower walking in the
sun in all three. So that walk alone was run again, both games built first, five times each, alternating, load average 11
falling to 6:

| 300 trees, walking in the sun | fps, each run | mean fps | p95 ms | work mean ms |
|---|---|---|---|---|
| this branch | 56.0, 56.9, 57.5, 57.2, 55.5 | 56.6 | 16.8, once 33.3 | 11.6 |
| main | 57.7, 55.8, 56.4, 56.9, 58.6 | 57.1 | 16.8, once 33.3 | 11.5 |

All are within the budget, the remade tree no dearer than the old: the slower walks were the box's other work.

## With the flowering shrub remade (2026-12-26, the same box, loaded by other work)

Measured for increment_7a1e0f09dd13 (ADR-0045 D1), at 4x with 50:300. A shrub is still one instanced mesh a stage, of 876
triangles full grown (898 before). One run of 6 s of this branch, load average 14 falling to 11:

| fps, p95 ms, work mean ms | standing | walking in the sun | walking in the rain |
|---|---|---|---|
| this branch | 59.8, 16.8, 10.0 | 57.8, 16.8, 11.6 | 58.6, 16.8, 11.0 |

That crowd's plants are all flowers, so it draws no shrub. With all 300 made full grown shrubs instead, by a change to
`crowd.ts` that was not kept, standing, runs of 6 s in this order, load average 9 to 10:

| 300 shrubs, standing | fps | p95 ms | work mean ms |
|---|---|---|---|
| this branch | 57.3 | 16.8 | 11.9 |
| main | 56.8 | 33.2 | 12.4 |
| main | 56.2 | 33.3 | 12.8 |
| this branch | 59.2 | 16.8 | 10.5 |

All are within the budget, the remade shrub no dearer than the old.

## With the flower remade, bending at its neck and head (2026-12-26, the same box, loaded by other work)

Measured for increment_7a33d175d97c (ADR-0045 D1), runs of 6 s in the order this branch, this branch, main, main, at 4x with
50:300, all 300 plants flowers in bloom. What is new is each bloom's neck and head, their own instanced meshes: nine meshes
for the three blooms, where there were three, and nine in the shadows.

| fps, p95 ms, work mean ms | load average, start to end | standing | walking in the sun | walking in the rain |
|---|---|---|---|---|
| this branch | 23 to 16 | 57.7, 16.8, 13.0 | 53.0, 33.3, 14.2 | 58.5, 16.8, 11.3 |
| this branch | 16 to 13 | 60.0, 16.8, 7.4 | 55.2, 33.3, 12.8 | 56.3, 33.3, 12.9 |
| main | 13 to 11 | 59.8, 16.7, 10.1 | 55.1, 33.3, 11.5 | 58.1, 16.8, 10.2 |
| main | 11 to 9 | 59.8, 16.7, 9.8 | 58.3, 16.8, 9.1 | 58.4, 16.8, 11.1 |

All four are within the budget. This branch's two ran under the heavier load, so what the new meshes cost walking, one or two
milliseconds of work a frame here, is no more than a bound. A fifth run, of this branch, is left out: other picture checks
were running beside it, and it missed by a hair in the rain.

The crowd's flowers are well, so none is posed. With all 300 drooping at once, updating the plants takes 1.0 ms of the box's
own time, 0.5 with all of them well, and it is done ten times a second, not every frame.

## With the butterfly remade in four wings (2026-12-26, the same box, loaded by other work)

Measured for increment_98f734e0b138 (ADR-0045 D1), runs of 6 s in the order this branch, main, main, this branch, at 4x with
50:300, 25 of the 50 bees and butterflies (the game has eight at most, half of them butterflies). What is new is each
butterfly's four wings, their own instanced meshes, posed every frame; a butterfly is 1,300 triangles (about 100 before). To
make room for them, a kind and state with none there is now left out of the drawing.

| fps, p95 ms, work mean ms | load average, start to end | standing | walking in the sun | walking in the rain |
|---|---|---|---|---|
| this branch | 9 to 7 | 59.8, 16.7, 9.8 | 58.2, 16.8, 10.9 | 55.5, 33.3, 12.9 |
| main | 7 to 8 | 60.0, 16.7, 9.5 | 57.5, 16.8, 11.6 | 58.4, 16.8, 10.4 |
| main | 8 to 13 | 58.8, 16.8, 11.6 | 51.5, 33.4, 14.4 | 57.8, 16.8, 11.6 |
| this branch | 13 to 25 | 49.9, 33.4, 15.8 | 32.7, 66.6, 25.2 | 34.4, 50.1, 24.4 |

The first two, at a like load, are within the budget and alike. The last ran as other work took the box's load from 13 to 25,
and missed the budget walking, as runs of both this branch and main did at such loads for the bee, below. Before the empty
ones were left out, this branch's work standing was about 1.5 ms a frame over main's at a like load (9.7 to 8.2).

## With the bee remade in three moving parts (2026-12-26, the same box, loaded by other work)

Measured for increment_ff9bf1591f5a (ADR-0045 D1), runs of 6 s in the order this branch, main, main, this branch, at 4x with
50:300, 25 of the 50 bees (the game has eight at most, half of them butterflies). What is new is each bee's two wings and tail
end, their own instanced meshes, posed every frame; a bee is 1,376 triangles (392 before).

| fps, p95 ms, work mean ms | load average | standing | walking in the sun | walking in the rain |
|---|---|---|---|---|
| this branch | 8 | 59.8, 16.7, 7.3 | 54.2, 33.3, 12.8 | 58.3, 16.8, 10.9 |
| main | 8 | 60.0, 16.7, 9.2 | 55.1, 33.3, 13.1 | 57.2, 16.8, 11.9 |
| main | 7 | 60.0, 16.7, 9.1 | 57.8, 16.8, 11.2 | 58.0, 16.8, 10.7 |
| this branch | 7 | 56.5, 33.3, 11.5 | 55.3, 33.3, 11.8 | 58.6, 16.8, 10.7 |

Every run is within the budget, and the two differ by no more than a run differs from its own repeat. An earlier pair, at a
load average of 20 to 25, missed the budget walking on both: 50.0 ms in the sun on each, and in the rain 50.0 on this branch
and 16.8 on main.

## With the burrow remade (2026-12-26, the same box, loaded by other work)

Measured for increment_32dbeaaeebd1 (ADR-0045 D1), one run of 6 s, this branch only, at 4x with 50:300. A burrow is still one
instanced mesh, now of 896 triangles (540 before), and at most 16 are drawn.

| fps, p95 ms, work mean ms | load average | standing | walking in the sun | walking in the rain |
|---|---|---|---|---|
| this branch | 14 | 58.8, 16.8, 12.0 | 55.6, 16.8, 10.8 | 57.8, 16.8, 10.2 |

## With the rabbit remade in eight moving parts (2026-12-25, the same box, loaded by other work)

Measured for increment_8d7bf2a35748 (ADR-0045 D1), one run each of 6 s, this branch then main, at 4x with 50:300. What is new
is each rabbit's head, ears, legs and tail, their own instanced meshes, posed every frame.

| fps, p95 ms, work mean ms | load average | standing | walking in the sun | walking in the rain |
|---|---|---|---|---|
| this branch | 14 | 60.0, 16.8, 6.6 | 58.6, 16.8, 9.1 | 59.4, 16.8, 9.1 |
| main | 9 | 60.0, 16.7, 7.1 | 58.5, 16.8, 8.4 | 59.2, 16.8, 7.9 |

An earlier run of this branch, with the whole test suite running beside it (load average 20), had a p95 of 16.8 ms standing
and 33.4 ms walking, a hair over the budget in the sun.

## A jointed crowd: eight parts to a rabbit (2026-12-25, the same box, loaded by other work)

Measured for increment_f282414f54b8 (ADR-0045 D1). `--joints N` (`?crowd&joints=N`) shares each rabbit's own triangles out
among its body and N moving parts, and turns every part of every rabbit about its joint each frame, so it costs what a
jointed rabbit of that size would. `node packages/tablet/perf.ts out --counts 50:300,100:600 --throttle 4 --joints 8`:

| 4x, eight parts, load average 21 falling to 10 | fps | frame p95 ms | work mean / p95 ms |
|---|---|---|---|
| 50:300, standing | 59.0 | 16.8 | 10.9 / 20.3 |
| 100:600, standing | 58.2 | 16.8 | 11.8 / 21.3 |
| 50:300, walking in the sun | 56.6 | 16.8 | 11.8 / 23.1 |
| 50:300, walking in the rain | 58.3 | 16.8 | 11.1 / 21.0 |

What each part adds, at 100:600 (50 rabbits) and 4x, standing: short runs of 3.5 s each, taken in the order 0, 8, 16, 32, 32,
16, 8, 0 so the box's load falls on all alike, the whole round twice. Each cell gives a round's two runs.

| parts a rabbit | round 1: work mean ms | round 1: p95 ms | round 2: work mean ms | round 2: p95 ms |
|---|---|---|---|---|
| none | 12.2, 10.1 | 33.3, 16.8 | 14.0, 14.1 | 33.4, 33.4 |
| 8 | 12.9, 10.3 | 16.7, 16.7 | 18.7, 23.3 | 33.4, 50.1 |
| 16 | 16.8, 15.6 | 33.4, 33.3 | 21.8, 20.2 | 50.0, 50.0 |
| 32 | 23.8, 22.8 | 49.9, 50.0 | 27.1, 22.6 | 50.1, 50.0 |

- **A rabbit can afford eight moving parts**: a head, two ears, four legs and a tail. That held the budget in the harness's
  own run above; in the busier second round one of its two runs missed it.
- Sixteen is on the line in the quieter round and over it in the busier, and leaves nothing for the other creatures' parts.
  Thirty-two missed every time.
- A part adds about 0.35 ms of work a frame at 4x. Each is one more instanced mesh to draw, and one more in the shadows, for
  the well rabbits and again for the hungry ones; the posing itself goes up with the number of rabbits too.
- Bees, butterflies and those still to come draw on the same budget: measure again as each gains its parts.

At 100:600 the harness's last check, that the picture shows every rabbit, fails with or without joints: 600 flowers hide
some of them. It passes at 50:300, the count it is made for.

## With rabbits home by night (2026-12-25, the same box, loaded by other work)

Measured for increment_05849d2561ec (ADR-0044 D1), one run each, this branch then main, at 4x with 50:300. What is new is
each rabbit's look at the time of day each tick.

| fps, p95 ms, work mean ms | load average | standing | walking in the sun | walking in the rain |
|---|---|---|---|---|
| this branch | 16 to 23 | 60.0, 16.8, 7.1 | 58.0, 16.8, 9.3 | 56.3, 33.3, 11.1 |
| main | 23 to 27 | 58.8, 16.8, 10.8 | 54.6, 33.3, 12.8 | 53.1, 33.4, 14.0 |

## With a slow day and night (2026-12-25, the same box, loaded by other work)

Measured for increment_04859be820b8 (ADR-0048 D1), this branch by day and at full night (`--at 565`: the moon and stars out),
at 4x with 50:300. What is new is the light worked out each frame and, by night only, three small meshes.

| fps, p95 ms, work mean ms | load average | standing | walking, dry | walking in the rain |
|---|---|---|---|---|
| night | 35 | 53.5, 33.4, 13.5 | 47.2, 33.4, 15.9 | 49.5, 33.4, 15.4 |
| day | 13 to 35 | 60.0, 16.7, 7.8 | 57.2, 16.8, 10.1 | 57.4, 16.8, 10.6 |
| night again | 8 to 11 | 60.0, 16.8, 6.8 | 58.0, 16.8, 9.3 | 59.1, 16.8, 7.3 |

p95 held at or under 33.4 ms in all three; the first night's slower frames are the box's load.

## With rabbits bolting from the rain (2026-12-24, the same box, loaded by other work)

Measured for increment_33ba892ecc69 (ADR-0044 D1), one run each, this branch then main, at 4x with 50:300. In the rain the
harness's 25 rabbits bolt for a bush or tree as it starts, each looking for the nearest once.

| fps, p95 ms, work mean ms | load average | standing | walking in the sun | walking in the rain |
|---|---|---|---|---|
| this branch | 31 | 60.0, 16.8, 8.9 | 56.9, 16.8, 11.1 | 52.3, 33.4, 14.1 |
| main | 34 | 49.4, 33.4, 14.8 | 43.7, 50.0, 17.9 | 50.5, 33.4, 14.9 |

This branch held the budget throughout. Main's miss in the sun is the box's load: it held there in the quieter runs below.

## With rabbits going in at the burrow's mouth (2026-12-24, the same box, loaded by other work)

Measured for increment_f6f65fa3f386, this branch and main in turn, at 4x with 50:300. What is new is one more mesh, drawn
only while a rabbit goes in or out, and each rabbit's way round its burrow, worked out each frame.

| fps, p95 ms, work mean ms | load average | standing | walking in the sun | walking in the rain |
|---|---|---|---|---|
| 1, this branch | 8 | 60.0, 16.8, 5.8 | 58.8, 16.8, 8.2 | 59.6, 16.7, 8.3 |
| 1, main | 30 | 59.1, 16.8, 11.1 | 50.7, 33.4, 14.6 | 51.6, 33.4, 15.0 |
| 2, this branch | 21 | 60.0, 16.8, 6.4 | 59.0, 16.7, 8.0 | 55.4, 33.3, 11.8 |
| 2, main | 8 | 60.0, 16.7, 5.0 | 57.3, 16.8, 9.6 | 53.3, 33.3, 12.4 |

## With fewer flowers, which droop (2026-12-24, the same box, loaded by other work)

Measured for increment_201affa27b94 (ADR-0043 D5), one whole run each, at 4x with 50:300. The crowd is the harness's own, so
its 300 plants are the same on both; what is new is a flower's thirst each tick and one more mesh, drawn only while one is
wilted.

| fps, p95 ms, work mean ms | load average | standing | walking in the sun | walking in the rain |
|---|---|---|---|---|
| this branch | 15 | 60.0, 16.8, 7.0 | 58.5, 16.8, 8.8 | 58.8, 16.8, 8.3 |
| main | 9 | 58.4, 16.8, 9.9 | 52.0, 33.3, 12.9 | 57.9, 16.8, 9.3 |

## With the stream removed (2026-12-24, the same box, loaded by other work)

Measured for increment_77f047d896be (ADR-0043 D2), this branch and main in turn, three times each, at 4x with 50:300:

| run | load average | standing: fps, p95 ms, work mean ms | walking: fps, p95 ms, work mean ms |
|---|---|---|---|
| 1, this branch | 16 | 60.0, 16.7, 7.0 | 58.4, 16.8, 8.7 |
| 1, main | 7 | 60.0, 16.7, 6.4 | 58.0, 16.8, 8.3 |
| 2, this branch | 6 | 60.0, 16.7, 6.1 | 59.3, 16.8, 7.2 |
| 2, main | 5 | 60.0, 16.8, 7.0 | 58.6, 16.8, 7.9 |
| 3, this branch | 13 | 59.0, 16.7, 11.0 | 50.8, 33.4, 14.0 |
| 3, main | 23 | 56.6, 33.2, 12.1 | 53.4, 33.3, 12.7 |

- p95 stayed at or under 33.4 ms in all six, and the two cost the same within the box's noise.
- One earlier run of 1x and 4x at both counts, at a load average near 25, missed once: 50:300 standing at 4x had a p95 of
  50.0 ms, while 100:600 in the same run held 33.3 ms. The six runs above did not repeat it.

## Walking the bigger map (2026-12-24, the same box, loaded by other work: load average 15 to 23)

Measured with the map 240 cells a side and the camera following her (ADR-0040 D5, increment_e4b813d66e31): water, plants
and animals live on the 48 by 48 cells round her. The walking runs start from the 50:300 crowd and tap toward the
screen's right again and again for 8 s, so new land is made, shaped and drawn all the while.

| animals:plants | CPU throttle | fps | frame p50 / p95 / p99 ms | frames over 33.4 ms | work mean / p95 ms | ticks/s | animals and plants after |
|---|---|---|---|---|---|---|---|
| 50:300 | 1x | 60.0 | 16.7 / 16.7 / 16.8 | 0 of 480 | 2.8 / 5.7 | 10.0 | 50:300 |
| 100:600 | 1x | 60.0 | 16.7 / 16.7 / 16.8 | 0 of 480 | 2.6 / 5.3 | 9.9 | 100:600 |
| 50:300 | 4x | 59.4 | 16.7 / 16.7 / 33.3 | 0 of 474 | 10.5 / 18.5 | 9.9 | 50:300 |
| 100:600 | 4x | 59.6 | 16.7 / 16.7 / 16.8 | 0 of 477 | 10.5 / 20.5 | 10.0 | 100:600 |
| 50:300 | 6x | 59.3 | 16.7 / 16.8 / 33.3 | 0 of 474 | 11.5 / 20.7 | 10.0 | 50:300 |
| 100:600 | 6x | 58.8 | 16.7 / 16.8 / 33.3 | 1 of 470 | 11.5 / 22.2 | 10.0 | 100:600 |

| walking, CPU throttle | cells walked | fps | frame p50 / p95 / p99 ms | frames over 33.4 ms | work mean / p95 ms | ticks/s |
|---|---|---|---|---|---|---|
| 1x | 31.3 | 59.9 | 16.7 / 16.7 / 16.8 | 0 of 481 | 2.2 / 5.2 | 10.0 |
| 4x | 31.3 | 57.3 | 16.7 / 16.8 / 50.0 | 8 of 461 | 8.6 / 19.4 | 10.1 |
| 6x | 31.2 | 45.7 | 16.7 / 50.0 / 100.1 | 25 of 369 | 14.9 / 44.6 | 10.0 |

- Every contract holds: p95 at or under 33.4 ms at 4x, standing and walking; 60 fps unthrottled; 10 ticks a second.
- Standing still costs what it did before the bigger map: back to back at 4x with 50:300, a work mean of 6.7 ms here and
  7.1 ms on main.
- Walking at 4x still has a few long frames (8 of 461), mostly where new land is set out, every four cells. That work is
  spread over three frames.
- Walking at 6x (a Tab A8 class CPU) has a p95 of 50 ms, over the budget on this loaded box. No contract covers 6x, but
  watch it on an older tablet.

`perf-results.json` and the pictures below are from this run.

## On the box (2026-12-18, Ryzen 5 5600X, RTX 2060 through ANGLE/EGL, Chrome headless)

Measured with her patch opened onto a wider forest (ADR-0032 D1, increment_e06261b5e8c5): the camera pulled out to 22
cells across, the painted ground running past every edge with its dirt patches, 64 pines in 20 groves round the glade
(more of them past the screen's edges), the other flattened kit pieces on their cards with their proxy shapes, and one
sun casting soft shadows from a 1024-texel shadow map now spread over 36 cells.

| animals:plants | CPU throttle | fps | frame p50 / p95 / p99 ms | frames over 33.4 ms | work mean / p95 ms | ticks/s | animals and plants after |
|---|---|---|---|---|---|---|---|
| 50:300 | 1x | 60.0 | 16.7 / 16.7 / 16.8 | 0 of 480 | 1.0 / 1.5 | 9.9 | 50:300 |
| 100:600 | 1x | 60.0 | 16.7 / 16.7 / 16.8 | 0 of 480 | 1.0 / 1.7 | 10.0 | 100:600 |
| 50:300 | 4x | 60.0 | 16.7 / 16.7 / 16.8 | 0 of 479 | 3.3 / 5.2 | 9.9 | 50:300 |
| 100:600 | 4x | 60.0 | 16.7 / 16.7 / 16.8 | 0 of 479 | 3.6 / 6.3 | 10.0 | 100:600 |
| 50:300 | 6x | 60.0 | 16.7 / 16.7 / 16.8 | 0 of 480 | 5.4 / 8.7 | 10.0 | 50:300 |
| 100:600 | 6x | 60.0 | 16.7 / 16.7 / 16.8 | 0 of 480 | 5.8 / 9.8 | 10.0 | 100:600 |

Every contract holds:
- The p95 frame is at or under 33.4 ms for 50:300 and for 100:600 under 4x throttling: 16.7 and 16.7 ms.
- The box holds 60 fps unthrottled.
- The meadow ticks 10.0 times a second in every run.
- Both crowds held their full count from the start of each measurement to its end.

With the living ground (increment_882e6c062d9a, 2026-12-18): each cell's ground in the meadow's tick, the ground's
shader reading it with a second bare-ground texture, and the tufts hidden on brown ground. Measured back to back
with main on a box loaded by other work (load average about 20), at 4x and 6x: every contract held on both. Main read a
work mean of 8.3 to 13.9 ms, this branch 3.5 to 11.6 ms; the load, not the change, sets these numbers, so the table
above stands as the quiet box's reading.

With the water she makes (increment_9f06167f97b2, 2026-12-19): the ground's shader reads the water's distance from
the bare-ground texture it already samples, and the tufts in the water are worked out only when water is made. At 4x
and 6x on a loaded box (load average about 20), every contract held: 59.9 to 60.0 fps, p95 16.7 to 16.8 ms, work mean
4.3 to 6.9 ms.

The worst frame of the main thread's work (9.8 ms at p95, 100:600 at 6x; 9.6 before the wider forest, 6.1 before the
shadow pass) still leaves most of a 33.4 ms frame free.
Frame times come from each animation frame's own timestamp. An earlier run timed them with `performance.now()` at the
start of each draw, which adds the draw's scheduling jitter. That run read p95 17.6 and 21.2 ms at 4x, 19.4 and 20.9 ms
at 6x, all well inside the budget too.

Full numbers are in `perf-results.json`.

`perf-target.png` shows the target crowd held still. The harness checks it against the game's state:
- The drawing's instance counts match the meadow's: 25 bees, 25 rabbits and 300 plants.
- Every one of them stands on the screen.
- Every one shows in the picture where the meadow puts it. Each kind is set against the same frozen frame with that
  kind hidden.

`perf-overlay.png` is the live crowd with the `?perf` panel in its corner.

![The target crowd](perf-target.png)

![The ?perf overlay](perf-overlay.png)

## The river and her streams wearing the land (ADR-0046 D2, 2026-12-28)

`--counts 50:300 --throttle 1,4 --measure 5`, twice each for main before it and with it, turn about, on a quiet box. Every check passed in
all four. p95 frame, and the main thread's work mean / p95, in ms, the worse of each two:

| | before | with it |
|---|---|---|
| 50:300 at 4x | 16.8, 7.1 / 13.9 | 16.8, 8.0 / 16.8 |
| walking in the sun at 4x | 16.8, 10.1 / 22.5 | 33.3, 11.4 / 26.6 |
| walking in the rain at 4x | 16.8, 10.8 / 24.8 | 16.8, 9.9 / 24.5 |
| walking in the sunshine at 4x | 16.8, 10.7 / 22.5 | 33.3, 12.7 / 28.1 |

A tick of the whole forest in rain takes 0.62 ms, 0.49 before. The land wears once every two seconds, so its shape is drawn again no
oftener. While a bare bank by her was wearing (forest 3 just after its opening, the rain on), a page before it and one with it read alike at
1x, 4x and 6x, on a busy box: 59.7 and 60.0, 39.3 and 44.7, and 34.0 and 35.7 fps.

## What she does left alone (ADR-0047 D2, on a quiet box 2026-12-29)

Measured for increment_7ab3881c5d91: her idles keep to the budget. Two builds turn about: just before her idles (`d532e4c`) and with them
(`b4d9924`, PR #170, which adds nothing else). These numbers replace those of 2026-12-28, taken at a load of 23 to 48.

The box was never quiet for a whole `perf.ts`, so its readings were taken one at a time by a throwaway script: the same crowd of 50:300,
seed, taps, warm-up and Chrome, 8 s each (5.6 s in the sunshine). Each began when other work was using under 3 of the 12 cores, and counts
here only if that work averaged at most 3 through it: 32 of 76 did. The load average as they began was 4 to 18, for it lags; the cores in
use are the better measure.

| p95 ms; work mean ms, of each reading | before her idles | with them |
|---|---|---|
| 4x, standing (she idles from 2.5 s) | 16.7, 16.8; 7.4, 7.9 | 16.8, 16.7; 8.3, 7.0 |
| 4x, walking in the sun | 16.8, 16.8; 10.9, 11.4 | 16.8, 16.8; 8.6, 10.7 |
| 4x, walking in the rain | 16.8, 16.8; 8.9, 9.1 | 16.8, 16.8; 9.5, 9.1 |
| 4x, walking in the sunshine | 33.2, 16.8; 11.6, 10.3 | 16.8, 16.8; 10.2, 10.0 |
| 1x, standing | 16.8, 16.8; 1.8, 2.4 | 16.8, 16.7; 2.0, 2.2 |
| 1x, walking in the sun | 16.7, 16.7; 2.8, 2.7 | 16.7, 16.8; 2.9, 2.9 |
| 1x, walking in the rain | 16.8, 16.7; 2.6, 2.6 | 16.8, 16.8; 2.9, 3.0 |
| 1x, walking in the sunshine | 16.7, 16.8; 2.6, 3.0 | 16.7, 16.7; 2.6, 2.8 |

Every reading held 33.4 ms at 4x and 60 fps at 1x, and the two builds cannot be told apart. Standing at 4x, no frame of either went over
33.4 ms. The misses of 2026-12-28 were the busy box's. Choosing her idle and posing her takes some 7 microseconds of processor time a frame
more than her only standing (82 to 94 against 75 to 86, unthrottled). Nothing more is drawn: the butterfly at her hand is one already in the
forest. Walking, she does not idle. Not measured: the idles that come after the first 10 s she is left alone, 6x, 100:600, what has landed
since PR #170, or her tablet itself.

## On a software GPU (SwiftShader), for a bound

With the meadow in the 0.2 look (2026-12-18):

| animals:plants | CPU throttle | fps | frame p50 / p95 ms | work mean / p95 ms |
|---|---|---|---|---|
| 0:0 (the game as it opens) | 1x | 11.8 | 83.3 / 100.1 | 1.8 / 2.3 |
| 10:50 | 1x | 10.8 | 83.4 / 116.7 | 1.9 / 2.8 |
| 50:300 | 1x | 8.8 | 116.6 / 133.4 | 2.1 / 2.7 |
| 100:600 | 1x | 7.4 | 133.3 / 166.7 | 9.3 / 3.2 |

Before it (2026-12-16, the banded ground and toon-drawn scenery, no shadows): 27.4 fps for the game as it opens, 16.4
for 50:300 and 14.8 for 100:600, unthrottled.

SwiftShader is far slower than the tablet's Adreno 619, so these numbers are no contract. The pattern is still worth
knowing. The main thread's work stays small, so the frame time goes to the GPU: the pixels drawn. The new look costs
pixels, not count: hiding the painted ground alone took the empty game from 12 to 25 fps here, and turning the shadows
off from 9 to 12. A real GPU samples the ground's four pictures and the shadow map far faster than software does, but if
her tablet's reading falls short, those are the first two things to lighten (a cheaper ground shader, a smaller or less
often drawn shadow map), not the count.

## On her tablet

Only a reading on the real tablet settles the frame rate. Open the published page with `?perf` on the Samsung tablet:
- https://storytree-ai.github.io/little-forest/?perf&crowd for the target count
- https://storytree-ai.github.io/little-forest/?perf&crowd=100:600 for the headroom

Read the panel in the top-right corner after about 10 seconds:
- **fps** and **p95**. The panel keeps the last 600 frames, so give it a few seconds after opening.
- **work**: the main thread's time per frame.
- **ticks/s**: should read 10.

Her play page is capped at 30 fps on a coarse-pointer device, for the tablet's battery and warmth. A `?perf` page
draws uncapped, so the panel reads what the tablet can hold. The contract needs at least 30 fps and a p95 at or under
33.4 ms. Under the cap, an on-time frame lands at 33.3 ms give or take the screen's 0.2 ms jitter, so it reads either
side of the line by noise alone. (On the box, emulating a touch tablet, the capped page drew 29.9 fps with p50 33.3 ms
and p95 33.4 ms.) To see the capped page, add `&fps=30`. A remote-debugging trace (chrome://inspect over USB) is the
deeper reading.
