# Movements ease together, and the growing dance skips slowly, 2026-12-30

From `increment_183dd47c5cc5` (ADR-0051 D3, ADR-0054 D3). Run
`node packages/tablet/seen-easing.ts docs/seen/easing` to take these pictures again. It builds and plays the real game on a
fixed seed, holds its clock, and advances it in 0.02-second steps at 1280x800 CSS pixels. Every capture check passed in
headless Chrome on the development box.

- [Desktop movement transitions](easing.png) and [tablet movement transitions](easing-tablet.png): standing into walking,
  walking into the growing dance, an interrupted dance into walking, each dance back into standing, and standing into rain.
  Each row shows the old pose and 0.08, 0.16, 0.24 and 0.32 seconds of the new blend. The tablet page uses touch and a
  1.5 device pixel ratio; its cells retain those native pixels.
- [The desktop growing dance](growing-dance.png) and [the tablet growing dance](growing-dance-tablet.png): eight frames,
  0.6 seconds apart. She opens her arms, sways, alternates lifted feet and makes four small skips while turning twice slowly
  in 4.8 seconds. The four power beats remain at the heights of the skips. Her posture, head, arms, feet and pace carry the
  movement; no new expression depends on her eyes or mouth.

## Old and new movement

Distances and animal speeds are in meadow cells; all times are seconds. A rabbit's bolt and a fox's dash stay urgent.

| Movement | Before | Now |
| --- | ---: | ---: |
| Spirit tap trip, fixed part | 0.50 s | 0.70 s |
| Spirit tap trip, per cell | 0.12 s/cell | 0.16 s/cell |
| Spirit tap trip, longest | 2.60 s | 3.20 s |
| Spirit pose blend | 0.14 s | 0.32 s |
| Green dance | 2.0 s, four fast turns | 4.8 s, two slow turns and four skips |
| Rain dance | 2.0 s | 3.2 s |
| Rabbit homeward walk | 1.0 cells/s | 0.8 cells/s |
| Rabbit ordinary hop | 1.5 cells/s | 1.2 cells/s |
| Rabbit frightened bolt | 3.0 cells/s | **unchanged: 3.0 cells/s** |
| Fox stalk | 1.5 cells/s | 1.2 cells/s |
| Fox ordinary trot | 2.2 cells/s | 1.75 cells/s |
| Fox chasing dash | 5.6 cells/s | **unchanged: 5.6 cells/s** |
| Bee ordinary flight | 1.6 cells/s | 1.3 cells/s |

The old pose blend interpolated linearly within one art view, snapped between front and side views, and excluded the turn.
The new blend smoothsteps every numeric joint, including between views, and turns by the shortest angular path. An
interruption starts at the currently shown blended pose. Travel and dancing keep their existing simulation callbacks and
beats. No meshes, textures or additional per-frame scene objects were added.
