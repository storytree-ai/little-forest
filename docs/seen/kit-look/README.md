# The meadow's 0.2-look rocks and pieces, judged against the reuse-0.2 arc's end state, 2026-12-18

Main at `da38c56` (Merge pull request #56), built and played on the box (RTX 2060 through ANGLE, Chrome headless), on
seed 7, by `node packages/tablet/seen-kit-look.ts docs/seen/kit-look`. Play scale is the whole 1280x800 screen, on a
desktop (1x) and at her tablet's 1.5 device pixel ratio. Close up is a 320x200 crop of the tablet's picture, as big as
it is drawn there, round the piece of each kind standing nearest the middle of the screen.

The pictures were set beside storytree 0.2's forest pictures, `island-pine-kit-*` (its
docs/research/chapter2-pine-kit-2026-08-22) and `island-kit-*` (chapter2-kit-island-2026-08-28). That side-by-side is
kept beside increment_34720a06ce96 in the library, not here: its pictures are renders of the bought kit and of 0.2's
own art.

## The judgement

**4 of 5 points PASS. Point 4 FAILs on one piece: no stone heap stands where the game's camera sees it.** The parked
increment_ec3aef93d84b takes it.

| point | what | verdict | evidence |
|---|---|---|---|
| 1 | The reuse research landed: licence quoted, the 42 pieces and 0.2's art inventoried, a way per piece decided, one increment per asset parked | PASS: increment_99c8540307c8, ADR-0027, then ADR-0031 (flatten the kit to pictures on the game's own shapes) | [art factory's flattened pieces](../../../packages/look-and-sound/art/flattened/contact-sheet.png), [the reuse README](../../art-factory/reuse-0.2/README.md) |
| 2 | Each asset increment landed or was withdrawn with a note | PASS: the six rebuilds, the flattening, the five retunes and the two fixes landed; increment_8d5214618b37 (kit models from the bucket) withdrawn with its note | the arc's increment log |
| 3 | The other Superhive kits folded in, or Mick says there are none | PASS: he says there are none (increment_30f39eb4e63c withdrawn on his word); the pine kit is in the private bucket | the arc's increment log |
| 4 | The meadow on freshly merged main draws rocks and the chosen 0.2-look pieces, judged beside 0.2's pictures | **FAIL** on the stone heap only: boulders, pines, logs, ferns and bushes all PASS; increment_ec3aef93d84b | [play, desktop](play-desktop-0.png), [a minute on](play-desktop-600.png), [play, tablet](play-tablet-0.png), [boulder](close-boulder.png), [pine](close-pine.png), [log](close-log.png), [fern](close-fern.png), [bush](close-bush.png) |
| 5 | `git ls-files` on main lists no bought kit's raw file | PASS: no .blend, .fbx, .obj, .gltf, .tga, .zip or kit-named file; the 29 GLBs are the factory's own | `pnpm test` (the art factory's kit guard) |

## Point 4, piece by piece

Seen through the game's fixed camera at 1280x800, out of what the scenery places:

| piece | placed | on screen | beside 0.2's pictures |
|---|---|---|---|
| pine | 17 | 9 | The kit's own pines, in groves behind the glade. Broader and a lighter teal than 0.2's dark, narrow pines, and each one's flared stump shows as a dark foot: it is in the kit's model, and 0.2's camera stood too far out to see it. |
| boulder | 8 | 4 | The kit's boulders, darker grey than 0.2's pale lilac-grey ones, which 0.2 set beside its groves. One stands under the tray's sun button. |
| stone heap | 5 | **0** | Drawn, but every one stands off the left or top edge of her screen: she never sees one. |
| log | 3 | 3 | The kit's logs, as 0.2 scattered them. |
| fern | 14 | 7 | The kit's ferns, a little larger beside the grass tufts than 0.2's. |
| bush | 8, and the edge's hedge | 5, and the hedge | The kit's bushes. They also make the forest edge's hedge, which 0.2 did not have. |

Ground, light and shadow match Mick's two target pictures, as judged in increment_3d8aebaa47e4. They are more olive and
sandy than 0.2's bright research greens, which is what the targets show. The camera is closer than 0.2's (ADR-0033), so
the pieces are seen near enough to read as the kit's own. Nothing here is carried by text.

![The meadow a minute on, with rabbits](play-desktop-600.png)
