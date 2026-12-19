# Trees grow smaller than the pines, and shrubs smaller than they were, 2026-12-20

For increment_17f4c320ba5f (ADR-0038 D3): Mick said "make the trees smaller ... at the moment, the trees seem to grow
bigger than the pine trees", and "the bushes also can be smaller", because "when I clicked around and planted a whole
bunch of trees, it just looked messy".

Captured on its branch (after) and on main before it (before), built and played on the box (Chrome headless through
ANGLE), on seed 7 with the meadow held, by `node packages/tablet/seen-sizes.ts <dir>`, at 1280x800 on a desktop (1x)
and at her tablet's size (1920x1200 pixels, 1.5 device pixel ratio). It grows a tree to full size a step to the right
of the pine nearest the glade's middle, and seven shrubs full grown in a patch farther right; every check it makes
(each grew, nothing inside anything) passed in both, before and after.

A full-grown tree now stands 1.4 cells tall (was 2.5), where the standing pines are 2.0 to 3.0; a full-grown shrub
0.84 (was 1.04). Their first sprouts are as they were; their footprints shrink with them (a tree's 0.45 cells round
its root, was 0.8; a shrub's 0.36, was 0.45).

| | desktop 1280x800 | tablet's size |
|---|---|---|
| a grown tree beside a pine, close | [before](sizes-tree-and-pine-before.png), [after](sizes-tree-and-pine-after.png) | [before](sizes-tree-and-pine-tablet-before.png), [after](sizes-tree-and-pine-tablet-after.png) |
| the whole screen: the tree, its pine and the shrubs' patch | [before](sizes-before.jpg), [after](sizes-after.jpg) | [before](sizes-tablet-before.jpg), [after](sizes-tablet-after.jpg) |
