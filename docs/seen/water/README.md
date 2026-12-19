# She can make a pond or a river, 2026-12-19

For increment_9f06167f97b2 (ADR-0032 D5): water she makes keeps the ground round it green and feeds the plants there,
and is where the rabbits will drink. Captured on its branch, built and played on the box (RTX 2060 through ANGLE,
Chrome headless), on seed 7 at 1280x800, by `node packages/tablet/seen-water.ts docs/seen/water`. Every check it makes
passed:

| what the increment asks | seen |
|---|---|
| a picture control beside the weather | a pond with a drop falling into it, beside rain and sun in the top-left corner; it sits out lit while it waits for her tap |
| her tap has the ghost make a pond | the water control, then a tap near the middle of the screen: the spirit runs there and a round pond opens, blue on screen (0.247 → 0.460 blue's share); nothing is planted |
| or a stretch of river | the water control again and a tap a few cells off: a river meanders from the pond to her tap, blue along its course |
| water keeps the ground round it green | eight minutes with no rain: the ground a cell off the pond's edge stays at 1.00 green |
| while a dry corner browns | the driest green ground in sight (water resting at 0.34), out of the water's reach: 0.57 at 4 minutes, 0.15 at 8; on screen it pales while the banks stay green |
| drawn from the water's shapes, not squares | the water, its thin muddy edge and the lush grass round it are drawn an eighth of a cell at a time from the ponds' and rivers' own shapes; no grass tuft stands in the water |

- [fresh](water-fresh.png), [a pond](water-pond.png), [a river from it](water-river.png), and [close](water-close.png)
- eight minutes with no rain: [4 minutes](water-dry-4min.png), [8](water-dry-8min.png), [close on the water at 8](water-close-8min.png), and [the dry corner at 8](water-dry-corner-8min.png)

How she makes each, with taps alone (drag is hard for her, voice.note_65434651dfe4): the water control, then a tap.
Away from any water the tap makes a pond there; within seven cells of water she made, a river runs from that water to
her tap. So a pond is one tap, a river is a pond and then a tap beside it, and each tap further on runs the river on.
The tap after a water tap plants again. Water never covers what she planted or the forest's trees, rocks and logs: a
pond shrinks clear of them, a river stops short. Up to 24 ponds and rivers, so the forest stays a forest.

How it is tuned (`packages/meadow/src/meadow.ts`): out to five cells from the water's edge, each cell's water is drawn
up toward 0.8 at the edge (inside the flowers' comfortable band, under the puddle line, so nothing drowns), falling to
the line under which ground fades at the reach; its ground greens at up to 1/60 a second. The open water grows no
grass, never puddles or cracks, and is gone when she starts over.

Not yet: the rabbits walk over the water as over grass, and do not yet drink. Drinking is the rabbits' increment
(increment_e985f9b0dd70), which reads the meadow's `nearestWater`; going round the water is collision and placement's
(increment_7eb52b9cea8f).
