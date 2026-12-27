# How the plants move, remade, 2026-12-27

For increment_8a1ecaccb0ec (ADR-0045 D1, D2), made on Claude Opus 5.6. "Before" is main at 8690a08. No plant is remodelled.

`node packages/tablet/seen-plant-moves.ts <out dir>` stands a flower, a shrub, a tree and a clump of long grass in the game on
seed 7, a row to each, and runs it on moment by moment.

| | before | after |
| --- | --- | --- |
| growing: each stage giving way to the next, over 1.7 seconds | [1280x800](before/grow.jpg), [tablet](before/grow-tablet.jpg), [close](before/grow-close.jpg) | [1280x800](after/grow.jpg), [tablet](after/grow-tablet.jpg), [close](after/grow-close.jpg) |
| tapped, every tenth of a second from when she reaches it | [1280x800](before/tap.jpg), [tablet](before/tap-tablet.jpg), [close](before/tap-close.jpg) | [1280x800](after/tap.jpg), [tablet](after/tap-tablet.jpg), [close](after/tap-close.jpg) |
| drying on cracked ground, every 2.6 seconds | [1280x800](before/dry.jpg), [tablet](before/dry-tablet.jpg), [close](before/dry-close.jpg) | [1280x800](after/dry.jpg), [tablet](after/dry-tablet.jpg), [close](after/dry-close.jpg) |
| and getting well | [1280x800](before/dry-mends.jpg), [tablet](before/dry-mends-tablet.jpg), [close](before/dry-mends-close.jpg) | [1280x800](after/dry-mends.jpg), [tablet](after/dry-mends-tablet.jpg), [close](after/dry-mends-close.jpg) |
| seedlings drowning in a puddle, every 2.6 seconds | [1280x800](before/drown.jpg), [tablet](before/drown-tablet.jpg), [close](before/drown-close.jpg) | [1280x800](after/drown.jpg), [tablet](after/drown-tablet.jpg), [close](after/drown-close.jpg) |
| and getting well | [1280x800](before/drown-mends.jpg), [tablet](before/drown-mends-tablet.jpg), [close](before/drown-mends-close.jpg) | [1280x800](after/drown-mends.jpg), [tablet](after/drown-mends-tablet.jpg), [close](after/drown-mends-close.jpg) |

- **Drying**, a plant curls in and pales to straw, keeping its own lights and darks. It used to go nearly black.
- **Drowning**, it slumps low and its leaves splay, a pale watery blue. Only seedlings drown, as before, so only they are shown.
- **Getting well** is the same road back, then a glad little spring once it is quite well.
- **Growing**, the next stage opens out of the last as that draws in: petals open round the bud, a shrub fills out.
- **Tapped**, it bends from its foot up, its tip a little behind, and springs to and fro across the screen till it is still. It used
  to rock whole, toward her and away.
- **Nearly gone**, in the last of its health, it sinks small, so its going is no jump.
- When they droop, die and get well is the meadow's own, unchanged. Its puddle and cracks are held under them here by the script, so
  the ground does not show the water a real puddle would.
