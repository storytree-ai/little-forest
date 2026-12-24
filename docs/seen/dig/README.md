# Dig: a very small hole that rain fills, and channels dug from the stream, 2026-12-20

For increment_2e9829567ffd (ADR-0038 D5). Mick said: "the ability to dig a hole, and then ... another ability to make
it rain ... rain will also fill the holes with water", "you can pull the water um, from the stream, the natural stream,
and expand that", and "make it a small radius. Something really small ... our rivers and streams are thin, and watering
holes are thin."

Captured on its branch with main merged in, built and played on the box (Chrome headless through ANGLE), on seed 7 with
the meadow held and moved on by the picture check, by `node packages/tablet/seen-water.ts <out>`, on a desktop
(1280x800, a mouse) and at her tablet's size (1280x800 CSS at a 1.5 device pixel ratio, touch). All 18 of its checks
passed at each size.

| what the increment asks | desktop | tablet |
|---|---|---|
| the right-hand panel: walk, green, dig (a spade), flowers; no pond-and-river control left | [panel](desktop-01-panel.jpg), [close](desktop-01-panel-close.png) | [panel](tablet-01-panel.jpg), [close](tablet-01-panel-close.png) |
| dig chosen, a tap: one cell's ground lowered, a small muddy dip, dry; the spirit steps clear of it | [dry](desktop-03-hole-dry.png) | [dry](tablet-03-hole-dry.png) |
| rain from the top-left: the hole holds water | [filled](desktop-04-hole-filled.png), [whole](desktop-05-after-rain.jpg) | [filled](tablet-04-hole-filled.png), [whole](tablet-05-after-rain.jpg) |
| four taps on out from the stream's end: each fills from the stream at once, a thin channel off it | [channel](desktop-06-channel.png), [whole](desktop-07-whole.jpg) | [channel](tablet-06-channel.png), [whole](tablet-07-whole.jpg) |

## Retired, 2026-12-24

She no longer digs or raises the land (ADR-0043 D1, increment_8cba30363f91), so `packages/tablet/seen-water.ts`, which
made these, is retired. It is in the repository's history, last at `5072b1f`.
