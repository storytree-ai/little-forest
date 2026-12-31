# Left alone she works the forest, and a tap is a nudge, 2026-12-31

For increment_abe0e9ca83d2 (ADR-0051 D1 and D2, ADR-0052 D4, ADR-0054 D3, ADR-0055). Mick said: "it's not really idling, it's more
like she's doing her work to grow the forest" (voice.note_f9206145fbfc), and "she just sat there and there wasn't any much
interaction animations where she chases the rabbits or watches them or looks at them" (voice.note_08d0ed91acdf).

The built game on seed 7, its clock run by `node packages/tablet/seen-work.ts docs/seen/work`, at 1280x800 with the mouse and at her
tablet's size (1.5 device pixel ratio, touch). `PARTS=tap,chase` runs only those.

| what the increment asks | desktop 1280x800 | tablet's size |
|---|---|---|
| ten hands-off minutes from the end of the opening | [begins](work-alone-begins.jpg), [ends](work-alone-ends.jpg) | [begins](work-alone-begins-tablet.jpg), [ends](work-alone-ends-tablet.jpg) |
| a tap as she stands: she lights up and hops at once, then goes | [standing](work-tap-standing.jpg) | [standing](work-tap-standing-tablet.jpg) |
| a tap as she dances: she lights up at once, ends her skip, then goes | [dancing](work-tap-dancing.jpg) | [dancing](work-tap-dancing-tablet.jpg) |
| she points a rabbit out, bows to it, and turns round as it passes | [watching](work-watches-a-rabbit.jpg) | [watching](work-watches-a-rabbit-tablet.jpg) |
| she runs after a rabbit, and it gets away | [chasing](work-chases-a-rabbit.jpg), [the whole screen](work-chase-screen.jpg) | [chasing](work-chases-a-rabbit-tablet.jpg), [the whole screen](work-chase-screen-tablet.jpg) |

**How much of the growth is hers.** Most of the green after ten minutes comes with the rain, which falls whether or not she works. In the
same simulated forests without her strolls and chases, green ended at 643 and 659 cells, against 689 and 715 with them (seeds 1 and 2),
and plants at 182 and 150, against 183 and 176. What changed most is what there is to watch. Over thirty minutes she used to sit or lie
for about 1,500 seconds; now it is about 220 to 260, with some 33 strolls, 7 chases and 500 seconds of watching animals. No forest
collapsed in those runs.

The numbers to tune:

- `packages/hands/src/work.ts`: how long she stays in one place (22 to 32 seconds, and every fourth time 62, to sit and lie down), her
  strolling pace (1.3 cells a second), and a chase at most every 35 seconds or so, 5 seconds long.
- `NOTICES` in `packages/hands/src/play.ts`: 0.6 seconds from a tap to her setting off. Dancing, she first ends the skip she is in, so at
  most 1.2 seconds.
- `RARER` and `WATCHES` in `packages/tablet/src/around-her.ts`: which animal she turns to first, and how near it must be.
