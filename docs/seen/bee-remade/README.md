# The bee remade, beating its wings, 2026-12-26

For increment_ff9bf1591f5a (ADR-0045 D1, D2), made on Claude Opus 5.6. "Before" is main at 651cc5c.

`node packages/tablet/seen-bee-moves.ts <out dir>` puts one bee to each thing a bee does, over grass and over bare dirt, at
1280x800 and at the tablet's 1.5 device pixel ratio, cuts the bees out three times as big, and lays each out close up,
moment by moment, in a strip.

| | before | after |
| --- | --- | --- |
| close up, Blender's left and Sculta's right | [close](before/bee-close.png) | [close](after/bee-close.png) |
| each thing it does, moment by moment | [moves](before/bee-moves.jpg) | [moves](after/bee-moves.jpg) |
| in the game, over grass | [game](before/bee-game-grass.jpg), [tablet](before/bee-game-grass-tablet.jpg) | [game](after/bee-game-grass.jpg), [tablet](after/bee-game-grass-tablet.jpg) |
| in the game, over dirt | [game](before/bee-game-dirt.jpg), [tablet](before/bee-game-dirt-tablet.jpg) | [game](after/bee-game-dirt.jpg), [tablet](after/bee-game-dirt-tablet.jpg) |
| the same bees, three times as big | [grass](before/bee-near-grass.jpg), [tablet](before/bee-near-grass-tablet.jpg), [dirt](before/bee-near-dirt.jpg), [tablet](before/bee-near-dirt-tablet.jpg) | [grass](after/bee-near-grass.jpg), [tablet](after/bee-near-grass-tablet.jpg), [dirt](after/bee-near-dirt.jpg), [tablet](after/bee-near-dirt-tablet.jpg) |

- **It is the same length**, 0.18 cells, about 11 pixels. What makes it a bee there is brighter yellow, a pale ruff, fewer
  dark bands and broad pale wings held out to its sides, not on top of it.
- **It moves by its joints** (`packages/look-and-sound/src/bee-moves.ts`): two wings and a tail end.
- **Hovering**, it sways round its bloom and dips its face to it. **Flying**, it leans into its turns. **Hungry**, it sinks
  low, nose and tail end hanging, its wings slow and sagging; its grey is a little lighter, so it is not a dark dot.
