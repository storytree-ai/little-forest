# Planting: the spirit plants, and a random flower, shrub or sapling grows slowly in sight, 2026-12-19

For increment_1985d4d6f726 (ADR-0032 D3, voice.note_65434651dfe4 and voice.note_8f4ad0f2e12e). Captured on its branch,
built and played on the box (Chrome headless through ANGLE), on seed 7 at 1280x800, by
`node packages/tablet/seen-planting.ts docs/seen/planting`. Every check it makes passed.

| what the increment asks | seen |
|---|---|
| a tap has the ghost play a planting gesture | the spirit runs to her tap ([running](planting-1-running.png)), then kneels: it bows toward the ground and crouches, patting the seed in with three quick dips, for 0.9 s ([kneeling](planting-2-kneeling.png), [close](planting-2-kneeling-close.png)). Nothing is in the ground until the gesture ends; then the first sprout stands in its mound of dug soil ([sprout](planting-3-sprout.png), [close](planting-3-sprout-close.png)) |
| what grows is chosen at random; she does not pick | four taps brought up a tree, a shrub, a tree and a flower (`planting-kinds.json`). The meadow chooses, about a third each, from its seed; there is no picker |
| each grows slowly in sight through a few stages | in the strips below, the seconds since planting under each picture: a [flower](planting-grow-flower.png) (seedling, bud, then a bloom in white, pink or violet) is full grown in 25 s, a [shrub](planting-grow-shrub.png) (sprout, a young clump, then a flowering shrub) in 45 s, a [tree](planting-grow-tree.png) (sapling, young, then grown, 2.5 cells tall) in 90 s. It grows a little every tick, and each stage takes over at the height the last reached, so it never jumps |
| each looks much better than the small flower | the flower, shrub and tree are the art factory's own (the flower and round tree already accepted, the shrub made in its own session for this increment, both tools, Sculta drawn). The flower is drawn at twice its asset's size, as tall as the old code daisy; [halfway](planting-4-growing.png) and [all grown](planting-5-grown.png) |
| her plants stay protected from her taps | a tap within a grown shrub's or tree's spread, or on a tree's crown high over its root on the screen, makes it wiggle and plants nothing (ADR-0013) |

The rabbits gather because the held meadow's grass is lush at this seed; they are not this increment's. The ground
yellows a little across the strips because the meadow is moved on minutes with no rain (the living ground, ADR-0032 D4).
