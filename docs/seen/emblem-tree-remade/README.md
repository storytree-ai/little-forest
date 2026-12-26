# The emblem tree remade, 2026-12-27

For increment_c02b71c8e685 (ADR-0045 D1, D2), made on Claude Opus 5.6. "Before" is main at 787a0ca.

`node packages/tablet/seen-emblem-tree.ts <out dir>` holds the game on seed 7, has its health read what is asked, and shoots the
tree where she starts, at 1280x800 and at the tablet's 1.5 device pixel ratio.

| | before | after |
| --- | --- | --- |
| close up, three times as big, at health 1, 0.75, 0.66, 0.57, 0.48 and 0.3 | [change](before/tree-change.jpg), [tablet](before/tree-change-tablet.jpg) | [change](after/tree-change.jpg), [tablet](after/tree-change-tablet.jpg) |
| in the game, balanced | [1280x800](before/tree-balanced.jpg), [tablet](before/tree-balanced-tablet.jpg) | [1280x800](after/tree-balanced.jpg), [tablet](after/tree-balanced-tablet.jpg) |
| in the game, wobbling | [1280x800](before/tree-wobbling.jpg), [tablet](before/tree-wobbling-tablet.jpg) | [1280x800](after/tree-wobbling.jpg), [tablet](after/tree-wobbling-tablet.jpg) |
| the factory's asset, Blender's left and Sculta's right | none: it was drawn in code | [close](after/tree-close.png), [beside the line-up](after/tree-lineup.png) |

- **Balanced**, it is a broad old tree on spread roots: five boughs, each with its cloud of leaves, under a high lit crown. The
  boughs sway one after another.
- **As the forest wobbles**, its leaves dry to straw a few at a time and hang, and half of them draw in to nothing until the twigs
  show. The boughs bow, the crown hangs its head, and dry leaves drift down and lie a while on the ground.
- **It never jumps.** All of it follows from the health alone. Down and up again in 120 steps with the clock held, no step changed
  the picture by more than 9% of the whole change, and well again it was the same picture. The old tree's clumps vanished whole.
- The corner's round picture shows the same tree ([docs/seen/emblem](../emblem/README.md)).
