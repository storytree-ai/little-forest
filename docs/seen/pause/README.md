# She stands when she stops, and dances after a pause, 2026-12-31

For increment_458b0497f6a4 (ADR-0055). Mick said: "the fact that she spins as soon as you move her is annoying, she should be
idle and the after a pause if she's still idle she dances and plays like a child and that's what adds growth, I wouldn't mind
greening to happen at her feet as she walks but I would have it fade quickly" (voice.note_f9318af447db).

The built game on seed 7, its land turned to desert so any green is hers, its clock run by
`node packages/tablet/seen-pause.ts docs/seen/pause`, at 1280x800 on a desktop (the mouse) and at her tablet's size (1.5 device
pixel ratio, touch). Every check it makes passed in both.

| what the increment asks | desktop 1280x800 | tablet's size |
|---|---|---|
| tapped about, she walks and stands, and never dances | [tapped about](pause-walking.png), [the whole screen](pause-screen.jpg) | [tapped about](pause-walking-tablet.png), [the whole screen](pause-screen-tablet.jpg) |
| green at her feet, fading behind her and gone | [fading](pause-fading.png) | [fading](pause-fading-tablet.png) |
| left alone she stands, then dances, and the ground greens | [the pause and the dance](pause-dances.png) | [the pause and the dance](pause-dances-tablet.png) |

The numbers to tune:

- `SETTLE_SECONDS` in `packages/hands/src/play.ts`: she stands 4 seconds before she dances (it was 0.6). From 2.5 seconds she looks
  about her, as she does when left alone.
- `FOOT_GREEN_SECONDS`, `REACH` and `COMES_UP` in `packages/look-and-sound/src/foot-green.ts`: her walking green fades over
  1.4 seconds, reaches 0.7 of a cell from her feet and comes up in 0.15 seconds. At 1.8 seconds and 0.85 of a cell it read as a
  painted band behind her.
