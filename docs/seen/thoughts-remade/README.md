# The thought bubbles remade, 2026-12-27

For increment_52b30a0321b6 (ADR-0045 D1, D2), made on Claude Opus 5.6. "Before" is main at 16c5f78.

`node packages/tablet/seen-thoughts.ts <out dir>` holds the game on seed 7 and stands a hungry rabbit, a thirsty one and a hungry
baby on grass, and the same on bare dirt. The cubs are `seen-foxes.ts`'s "asking" picture.

| | before | after |
| --- | --- | --- |
| in the game | [1280x800](before/thoughts-game.jpg), [tablet](before/thoughts-game-tablet.jpg) | [1280x800](after/thoughts-game.jpg), [tablet](after/thoughts-game-tablet.jpg) |
| close up | [close](before/thoughts-close.jpg) | [close](after/thoughts-close.jpg) |
| popping up, over 0.8 seconds | [none: it was just there](before/thoughts-pop.jpg) | [pop](after/thoughts-pop.jpg) |
| the hungry cubs | [1280x800](before/cubs.jpg), [tablet](before/cubs-tablet.jpg) | [1280x800](after/cubs.jpg), [tablet](after/cubs-tablet.jpg) |
| the factory's asset, Blender's above and Sculta's below | none: it was drawn in code | [close](after/thoughts-asset-close.png) |

- **Hungry is now grass.** It is what a rabbit eats and what she can grow, so the picture says what to do, as the drop does.
- **The fox cubs keep an empty bowl**, for they do not eat grass. It is a new bowl, with a pale rim and a dark inside. So the asset
  has three pictures, not two.
- **It is bigger**, about as wide as a rabbit is long (1.3 times its asset), and most of the cloud is the picture.
- **It pops up** from its lowest puff in half a second, goes a tenth past its size and settles. A change of want pops up anew.

Since then (ADR-0052 D7, increment_cd16360781ec) no rabbit has a cloud, and the script that shot these is gone: see
[what a rabbit wants, seen in what it does](../wants/README.md). The cubs keep their bowl.
