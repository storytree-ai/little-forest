# The frame budget, measured

The research pass set the count and the frame rate (arc end state 11). The count is about 50 animals (bees and rabbits) and
300 plants live on screen at once, with 2x headroom (100 and 600). The rate is at least 30 fps on her tablet, with the
95th-percentile frame at or under 33.4 ms, and 60 fps on a desktop. The meadow ticks at 10 Hz whatever the frame rate.

```
node packages/tablet/perf.ts docs/perf                       # the whole run on the box's GPU, about 2 minutes
node packages/tablet/perf.ts out --gpu swiftshader           # the same in software
```

The harness builds the real game and opens `?seed=7&crowd=A:P&perf&fps=0` in headless Chrome. The viewport is 1280x800
CSS px at a 1.5 device pixel ratio (the Galaxy Tab A9+'s panel); the game draws at a pixel ratio of 1 without MSAA.
`?crowd` fills the glade's round middle with that many wild flowers in bloom and that many animals at work, half bees
and half rabbits. It is never her play. Each run warms up for 2 s, then measures for 8 s through the game's own `?perf`
reading. CPU throttling is DevTools' `Emulation.setCPUThrottlingRate`: 4x stands for a Tab A9+ class CPU, 6x for a
Tab A8. "Work" is the main thread's time per frame, the meadow's ticks plus the drawing's submission.

## On the box (2026-12-16, Ryzen 5 5600X, RTX 2060 through ANGLE/EGL, Chrome headless)

| animals:plants | CPU throttle | fps | frame p50 / p95 / p99 ms | frames over 33.4 ms | work mean / p95 ms | ticks/s | animals and plants after |
|---|---|---|---|---|---|---|---|
| 50:300 | 1x | 60.0 | 16.7 / 16.7 / 16.8 | 0 of 479 | 0.7 / 1.2 | 10.0 | 50:300 |
| 100:600 | 1x | 60.0 | 16.7 / 16.8 / 16.8 | 0 of 480 | 0.7 / 1.3 | 10.0 | 100:600 |
| 50:300 | 4x | 60.0 | 16.7 / 16.8 / 16.8 | 0 of 479 | 2.5 / 4.9 | 10.0 | 50:300 |
| 100:600 | 4x | 60.0 | 16.7 / 16.8 / 16.8 | 0 of 480 | 2.3 / 4.8 | 10.0 | 100:600 |
| 50:300 | 6x | 60.0 | 16.7 / 16.8 / 16.8 | 0 of 480 | 1.9 / 4.2 | 10.0 | 50:300 |
| 100:600 | 6x | 60.0 | 16.7 / 16.7 / 16.8 | 0 of 480 | 2.8 / 6.1 | 10.0 | 100:600 |

Every contract holds:
- The p95 frame is at or under 33.4 ms for 50:300 and for 100:600 under 4x throttling: 16.8 ms for both.
- The box holds 60 fps unthrottled.
- The meadow ticks 10.0 times a second in every run.
- Both crowds held their full count from the start of each measurement to its end.

The worst frame of the main thread's work (6.1 ms at p95, 100:600 at 6x) still leaves most of a 33.4 ms frame free.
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

## On a software GPU (SwiftShader), for a bound

| animals:plants | CPU throttle | fps | frame p50 / p95 ms | work mean / p95 ms |
|---|---|---|---|---|
| 0:0 (the game as it opens) | 1x | 27.4 | 34.9 / 68.8 | 0.8 / 1.3 |
| 10:50 | 1x | 22.5 | 44.3 / 90.1 | 1.1 / 2.6 |
| 50:300 | 1x | 16.4 | 57.3 / 129.7 | 1.3 / 2.6 |
| 100:600 | 1x | 14.8 | 66.3 / 126.5 | 2.3 / 3.3 |
| 50:300 | 4x | 14.0 | 68.6 / 148.1 | 5.3 / 11.5 |
| 100:600 | 4x | 14.3 | 67.8 / 136.2 | 6.0 / 10.8 |

SwiftShader is far slower than the tablet's Adreno 619, so these numbers are no contract. The pattern is still worth
knowing. The main thread's work stays small, so the frame time goes to the GPU: the pixels and triangles drawn. Even the
empty game (the ground, the forest edge's trees and a grass tuft in every cell) misses 30 fps here. The spike's simpler
scene held 52-59 fps in the same software setup. If the tablet reading falls short, look first at what the scene fills,
not at the count.

## On her tablet

Only a reading on the real tablet settles the frame rate. Open the published page with `?perf` on the Samsung tablet:
- https://storytree-ai.github.io/little-forest/?perf&crowd for the target count
- https://storytree-ai.github.io/little-forest/?perf&crowd=100:600 for the headroom

Read the panel in the top-left corner after about 10 seconds:
- **fps** and **p95**. The panel keeps the last 600 frames, so give it a few seconds after opening.
- **work**: the main thread's time per frame.
- **ticks/s**: should read 10.

Her play page is capped at 30 fps on a coarse-pointer device, for the tablet's battery and warmth. A `?perf` page
draws uncapped, so the panel reads what the tablet can hold. The contract needs at least 30 fps and a p95 at or under
33.4 ms. Under the cap, an on-time frame lands at 33.3 ms give or take the screen's 0.2 ms jitter, so it reads either
side of the line by noise alone. (On the box, emulating a touch tablet, the capped page drew 29.9 fps with p50 33.3 ms
and p95 33.4 ms.) To see the capped page, add `&fps=30`. A remote-debugging trace (chrome://inspect over USB) is the
deeper reading.
