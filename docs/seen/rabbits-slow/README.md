# Rabbits come slowly and eat the grass, 2026-12-20

For increment_f918963570bd (ADR-0038 D4). Mick said: "I wouldn't mind having like one bunny ... just to get the game
going. But your second bunny should be relatively hard ... shouldn't be this fast to get like a whole horde of bunnies",
and "We should have the bunnies actually eat the grass. So when the bunnies eat the grass, the grass disappears."

Captured on its branch with main merged in, built and played on the box (Chrome headless through ANGLE), on seed 7 with
the meadow held and moved on by the picture check, by `node packages/tablet/seen-rabbits.ts <out>`, at 1280x800. All 32
of its checks passed.

| what the increment asks | picture |
|---|---|
| a fresh forest, mostly dirt, left a minute: no rabbit | [none](slow-1-none-at-start.jpg) |
| she greens once: one rabbit walks in from the edge, 4 s after (top middle) | [arriving](slow-2-arriving.jpg) |
| four minutes after her first greening: still only the one, never a second | [alone](slow-3-one-alone.jpg) |
| she greens much more of the glade (eight greenings in all) | [greened](slow-4-greened-much-more.jpg) |
| only a minute after that does a second come (top right) | [second](slow-5-second-arriving.jpg) |
| a patch of grass, close, before the rabbit grazes it | [grass](slow-6-patch-grass.png) |
| the same patch after: the grass it ate is dirt again (the cell's ground 0.99 to 0.17) | [dirt](slow-7-patch-dirt.png) |
