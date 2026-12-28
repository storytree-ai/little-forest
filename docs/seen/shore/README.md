# The water's shore: drawn only where the meadow holds water, 2026-12-29

For increment_e4752cd508be (ADR-0046 D5). The built game in headless Chrome on the box, by `seen-swamp.ts`, `seen-river.ts` and
`seen-flood.ts`, at 1280x800 on a desktop and at her tablet's 1.5 device pixel ratio. Every check they make passed in both. The
pictures of the same names in [swamp](../swamp), [river](../river) and [flood](../flood) are from before.

| what is seen | desktop 1280x800 | tablet's size |
|---|---|---|
| a slow bend, 11.5 minutes: the flowers that stood in pale water stand on the bank | [bend](swamp-2-first-lilies.jpg) | [bend](swamp-2-first-lilies-tablet.jpg) |
| the river full, seed 7 | [full](river-7-full.jpg) | [full](river-7-full-tablet.jpg) |
| the river full, seed 2 | [full](river-2-full.jpg) | [full](river-2-full-tablet.jpg) |
| the river nearly dry, still a thread | [drought](river-7-drought.jpg) | [drought](river-7-drought-tablet.jpg) |
| the rain's pools after three minutes | [pools](desktop-flood-03-cleared.jpg) | [pools](tablet-flood-03-cleared.jpg) |

All the water drawn over dry cells was a film 0.015 to 0.06 deep, by the river as in the pools. The film is drawn no more; which land
floods has not changed. Judged by the session that made it, not by Mick, and not on her tablet itself.

- The shore runs in soft curves, with a faint ripple left in places along a straight bank.
- A plant the water has only just reached still stands in it for a little while, drooping, before it goes (ADR-0046 D5).

The frame budget: painting the water takes 1.1 ms of a tick against 0.94 before, on the box. The box was too busy to measure the
budget itself, but main and this change run side by side at 4x throttling gave the same frames: 40.3 fps, p95 50 ms standing and 66.7 ms walking.
