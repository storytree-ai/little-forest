# Engine spike: how many animated things a tablet browser holds

A throwaway measurement for the research pass of arc_a3fc496ba62d (increment_30b21b324e21), kept so the
performance increment can re-run it. Not the game: the art is placeholder, drawn in code.

One simulation (`sim.js`: typed arrays, a fixed 20 Hz tick with interpolation, a spatial grid rebuilt
each tick, grass that regrows, bees that visit flowers, rabbits that graze and keep apart) drawn three ways
(`renderers.js`), every item every frame:

- **canvas**: Canvas 2D, isometric sprites from an atlas, depth-sorted each frame.
- **pixi**: PixiJS 8.23, one Sprite per item in a sorted container.
- **three**: three.js 0.187, low-poly meshes, one InstancedMesh per kind, under a perspective camera.

The counts are `animals:plants`. The target from the research is about 50 animals and 300 swaying plants
(a cozy builder or toddler game shows tens of animals, not thousands). `100:600` is 2x headroom; the larger
counts are stress.

## Run it

```
cd spike
pnpm install
node run.mjs                                  # the whole matrix on the box's GPU (about 30 minutes)
node run.mjs --engines three --counts 50:300 --throttle 1,4,6
node run.mjs --gpu swiftshader --dpr 1.5,1 --aa 0    # software GPU, render resolution, no MSAA
node shot.mjs 50 300 results                  # a screenshot per engine
```

Each run opens a 1280x800 CSS viewport at 1.5x (1920x1200 backing, the Galaxy Tab A9+'s panel) in headless
Chrome 159, warms up 2 s, measures 8 s, and reports frame intervals (from requestAnimationFrame) and the
main-thread work per frame (simulation plus draw submission). CPU throttling is DevTools'
`Emulation.setCPUThrottlingRate`.

## What it measured (2026-12-15, Ryzen 5 5600X, RTX 2060 through ANGLE/EGL)

Frames per second, and in brackets the main-thread work per frame at p95 in ms. 60 fps is the headless
vsync cap. Full tables: `results/`.

| animals:plants | throttle | canvas | pixi | three |
|---|---|---|---|---|
| 50:300 (target) | 1x | 60 (1.3) | 60 (2.5) | 60 (0.4) |
| 50:300 | 4x | 60 (5.1) | 60 (10.7) | 60 (3.3) |
| 50:300 | 6x | 59.6 (10.3) | 50.1 (23.9) | 60 (4.5) |
| 100:600 (2x) | 4x | 60 (8.5) | 60 (12.0) | 60 (3.6) |
| 100:600 | 6x | 47.5 (14.9) | 46.8 (26.1) | 60 (4.6) |
| 200:1200 | 6x | 36.5 (20.9) | 46.8 (26.5) | 60 (6.5) |
| 400:2400 | 6x | 15.5 (33.7) | 22.0 (57.6) | 60 (6.0) |

Software GPU (SwiftShader), three at 50:300, 1x, ranges over two runs each: 17-21 fps at 1920x1200 with
MSAA, 27-30 without; 22-44 at 1280x800 with MSAA, **52-59 without**; at 100:600 without MSAA, 59 (45 at
4x). three.js there is bound by pixels filled, not by item count: render resolution and MSAA decide it.
Canvas 2D held 55-60 (its raster is not on SwiftShader's GL path, so this does not stress it the same way).

## Where the stand-in breaks

- CPU throttling slows only the page's main thread. The GPU process, the compositor and Canvas 2D
  rasterisation run at desktop speed, so the sprite engines' raster cost and three.js's fill cost are
  not throttled at all. The software-GPU runs bound that from the other side, far slower than an
  Adreno 619 (the Tab A9+'s GPU).
- 4x stands for a Tab A9+ class CPU (Snapdragon 695, Geekbench 6 single core about 894 against the
  5600X's about 2086, 2.3x; a browser's JavaScript tends to lag more than that), 6x for a Tab A8 class
  (Unisoc T618, about 445, 4.7x). Estimates, not calibration.
- No thermal throttling, memory bandwidth, real touch input or the tablet's own browser. Only a run on
  the tablet settles it; the performance increment asks for one.
