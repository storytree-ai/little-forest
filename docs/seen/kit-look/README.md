# The meadow's 0.2-look rocks and pieces, judged against the reuse-0.2 arc's end state, 2026-12-18

First captured on main at `da38c56` (Merge pull request #56), where point 4 failed on the stone heap. Re-captured for
increment_ec3aef93d84b on main at `89b7a6b` (Merge pull request #57) with its change, which sets the boulders and stone
heaps by hand beside the groves the camera sees and scatters the other low things over what the camera sees. Built and
played on the box (RTX 2060 through ANGLE, Chrome headless), on seed 7, by
`node packages/tablet/seen-kit-look.ts docs/seen/kit-look`, which exits 0: every kind has a piece standing on screen. Play scale is the whole 1280x800 screen, on a
desktop (1x) and at her tablet's 1.5 device pixel ratio. Close up is a 320x200 crop of the tablet's picture, as big as
it is drawn there, round the piece of each kind standing nearest the middle of the screen.

The pictures were set beside storytree 0.2's forest pictures, `island-pine-kit-*` (its
docs/research/chapter2-pine-kit-2026-08-22) and `island-kit-*` (chapter2-kit-island-2026-08-28). That side-by-side is
kept beside increment_34720a06ce96 in the library, not here: its pictures are renders of the bought kit and of 0.2's
own art.

## The judgement

**All 5 points PASS.** Point 4 failed at first on the stone heap, which stood off her screen;
increment_ec3aef93d84b set the rocks where the camera sees them, and the re-capture passes it.

| point | what | verdict | evidence |
|---|---|---|---|
| 1 | The reuse research landed: licence quoted, the 42 pieces and 0.2's art inventoried, a way per piece decided, one increment per asset parked | PASS: increment_99c8540307c8, ADR-0027, then ADR-0031 (flatten the kit to pictures on the game's own shapes) | [art factory's flattened pieces](../../../packages/look-and-sound/art/flattened/contact-sheet.png), [the reuse README](../../art-factory/reuse-0.2/README.md) |
| 2 | Each asset increment landed or was withdrawn with a note | PASS: the six rebuilds, the flattening, the five retunes and the two fixes landed; increment_8d5214618b37 (kit models from the bucket) withdrawn with its note | the arc's increment log |
| 3 | The other Superhive kits folded in, or Mick says there are none | PASS: he says there are none (increment_30f39eb4e63c withdrawn on his word); the pine kit is in the private bucket | the arc's increment log |
| 4 | The meadow on freshly merged main draws rocks and the chosen 0.2-look pieces, judged beside 0.2's pictures | PASS: boulders, stone heaps, pines, logs, ferns and bushes all stand on her screen (re-judged after increment_ec3aef93d84b) | [play, desktop](play-desktop-0.png), [a minute on](play-desktop-600.png), [play, tablet](play-tablet-0.png), [boulder](close-boulder.png), [stone heap](close-stone-heap.png), [pine](close-pine.png), [log](close-log.png), [fern](close-fern.png), [bush](close-bush.png) |
| 5 | `git ls-files` on main lists no bought kit's raw file | PASS: no .blend, .fbx, .obj, .gltf, .tga, .zip or kit-named file; the 29 GLBs are the factory's own | `pnpm test` (the art factory's kit guard) |

## Point 4, piece by piece

Seen through the game's fixed camera at 1280x800, out of what the scenery places (on screen: its foot, or a pine's
trunk, at least 40 px in from every edge, as seen-kit-look.ts counts it):

| piece | placed | on screen | beside 0.2's pictures |
|---|---|---|---|
| pine | 17 | 5, and more cut by the top and left edges | The kit's own pines, in groves behind the glade. Broader and a lighter teal than 0.2's dark, narrow pines, and each one's flared stump shows as a dark foot: it is in the kit's model, and 0.2's camera stood too far out to see it. |
| boulder | 5 | 5 | The kit's boulders, darker grey than 0.2's pale lilac-grey ones. Set, as 0.2 set its rocks, beside the groves: by the grove at the left, by the far groves at the top, and two along each near side. None under the tray (it was 1 of 8 seen, under the sun button, before). |
| stone heap | 5 | 5 | The kit's stone heaps, two or three stones together, beside the boulders and the groves (it was 0 of 5 seen before). |
| log | 3 | 1, and 1 cut by the top edge | The kit's logs, scattered as 0.2 scattered them. |
| fern | 14 | 9 | The kit's ferns, a little larger beside the grass tufts than 0.2's. |
| bush | 8, and the edge's hedge | 7, and the hedge | The kit's bushes. They also make the forest edge's hedge, which 0.2 did not have. |

Ground, light and shadow match Mick's two target pictures, as judged in increment_3d8aebaa47e4. They are more olive and
sandy than 0.2's bright research greens, which is what the targets show. The camera is closer than 0.2's (ADR-0033), so
the pieces are seen near enough to read as the kit's own. The boulders and stone heaps keep out of the glade, off the
way to the gap, out from under the emblem tree and clear of the tray's buttons and her wrists' strip
(`packages/tablet/src/rocks-seen.test.ts`, `packages/look-and-sound/src/scenery.test.ts`). A few ferns and bushes and
the right-hand grove's pines still stand behind the tray's buttons; they are low dressing, not something she needs.
Nothing here is carried by text.

![The meadow a minute on, with rabbits](play-desktop-600.png)
