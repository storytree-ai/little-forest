# The growing tree remade, 2026-12-26

For increment_e50757c36ea0 (ADR-0045 D1, D2), made on Claude Opus 5.6. "Before" is main at 8ddab13.

`node packages/tablet/seen-tree.ts <out dir>` stands a row of trees from first sapling to full grown over grass, another over
bare dirt, and full grown ones by the painted pines, at 1280x800 and at the tablet's 1.5 device pixel ratio, and cuts them
out three times as big.

| | before | after |
| --- | --- | --- |
| close up, Blender's above and Sculta's below | [close](before/tree-close.png) | [close](after/tree-close.png) |
| in the game, 1280x800 | [game](before/tree-game.jpg) | [game](after/tree-game.jpg) |
| in the game, the tablet | [tablet](before/tree-game-tablet.jpg) | [tablet](after/tree-game-tablet.jpg) |
| the same trees, three times as big | [near](before/tree-near.jpg), [tablet](before/tree-near-tablet.jpg) | [near](after/tree-near.jpg), [tablet](after/tree-near-tablet.jpg) |

- **Full grown** its trunk flares at the foot and forks into limbs, each holding up its own soft cloud of broad round leaves,
  with the biggest and lightest over them. It is as tall as before, clearly under the pines.
- **Young** it is slender, with two small clouds and one over them. **The sapling** is a stem with its first leaves in pairs.
- **Each stands turned its own way** (`packages/look-and-sound/src/meadow-plants.ts`), and keeps that turn as it grows.
