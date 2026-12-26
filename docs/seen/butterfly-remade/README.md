# The butterfly remade, flying on its wings, 2026-12-26

For increment_98f734e0b138 (ADR-0045 D1, D2), made on Claude Opus 5.6. "Before" is main at 88de6bb, where it was a few
circles made in code.

`node packages/tablet/seen-bee-moves.ts <out dir> --butterfly` puts one butterfly to each thing it does, over grass and over
bare dirt, at 1280x800 and at the tablet's 1.5 device pixel ratio, cuts them out three times as big, and lays each out close
up, moment by moment, in a strip.

| | before | after |
| --- | --- | --- |
| close up, Blender's left and Sculta's right | (drawn in code) | [close](after/butterfly-close.png) |
| each thing it does, moment by moment | [moves](before/butterfly-moves.jpg) | [moves](after/butterfly-moves.jpg) |
| in the game, over grass | [game](before/butterfly-game-grass.jpg), [tablet](before/butterfly-game-grass-tablet.jpg) | [game](after/butterfly-game-grass.jpg), [tablet](after/butterfly-game-grass-tablet.jpg) |
| in the game, over dirt | [game](before/butterfly-game-dirt.jpg), [tablet](before/butterfly-game-dirt-tablet.jpg) | [game](after/butterfly-game-dirt.jpg), [tablet](after/butterfly-game-dirt-tablet.jpg) |
| the same butterflies, three times as big | [grass](before/butterfly-near-grass.jpg), [tablet](before/butterfly-near-grass-tablet.jpg), [dirt](before/butterfly-near-dirt.jpg), [tablet](before/butterfly-near-dirt-tablet.jpg) | [grass](after/butterfly-near-grass.jpg), [tablet](after/butterfly-near-grass-tablet.jpg), [dirt](after/butterfly-near-dirt.jpg), [tablet](after/butterfly-near-dirt-tablet.jpg) |

- **It is the same size**, 0.33 cells across, about 20 pixels. Soft blue, where it was orange, so it is told at a glance from
  the yellow bee, the flowers and the brown dirt.
- **It moves by its joints** (`packages/look-and-sound/src/butterfly-moves.ts`): four wings that fold up over its back and
  open at the body, the hind pair a moment behind the fore. The body is never squeezed.
- **Flying**, it drifts: some flutters, then a glide, wandering off its line and back. **At a bloom**, it sinks toward it,
  slowly folding and opening its wings. **Hungry**, it flies low, nose down, its wings slow and sagging, its blue gone grey.
