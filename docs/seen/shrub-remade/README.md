# The flowering shrub remade, 2026-12-26

For increment_7a1e0f09dd13 (ADR-0045 D1, D2), made on Claude Opus 5.6. "Before" is main at 9508164.

`node packages/tablet/seen-shrub.ts <out dir>` stands a row of shrubs from first sprout to full grown over grass, another over
bare dirt, and full grown ones beside a painted bush, at 1280x800 and at the tablet's 1.5 device pixel ratio, and cuts them
out three times as big.

| | before | after |
| --- | --- | --- |
| close up, Blender's above and Sculta's below | [close](before/shrub-close.png) | [close](after/shrub-close.png) |
| in the game, 1280x800 | [game](before/shrub-game.jpg) | [game](after/shrub-game.jpg) |
| in the game, the tablet | [tablet](before/shrub-game-tablet.jpg) | [tablet](after/shrub-game-tablet.jpg) |
| the same shrubs, three times as big | [near](before/shrub-near.jpg), [tablet](before/shrub-near-tablet.jpg) | [near](after/shrub-near.jpg), [tablet](after/shrub-near-tablet.jpg) |

- **Full grown** it is one low, round cushion of broad leaves in three tiers, with five open pink blossoms. The painted
  bushes are a fuzz of small leaves with no flowers, so the clean scalloped edge and the blossoms tell hers from them.
- **Young** it is the same cushion, smaller, with closed pink buds. **The sprout** is its first four leaves.
- **Each stands turned its own way** (`packages/look-and-sound/src/meadow-plants.ts`), and keeps that turn as it grows.
