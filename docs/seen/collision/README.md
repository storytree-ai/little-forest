# Rabbits go round things, and nothing grows inside anything else, 2026-12-19

For increment_7eb52b9cea8f, from Mick's voice note of 2026-12-17 (voice.note_5b62145be1fb): "I can see the rabbits
running into things and walking through things. And flowers sometimes growing in the middle of other items."
Captured on its branch, built and played on the box (RTX 2060 through ANGLE, Chrome headless), on seed 7 at 1280x800,
by `node packages/tablet/seen-collision.ts docs/seen/collision`. Every check it makes passed:

| what the increment asks | seen |
|---|---|
| where her tap lands on something, the plant goes to the nearest free ground | four taps through Chrome's touch input on the boulders and stone heap nearest the glade: each time the spirit ran to the free ground beside the rock and planted there, 0.8 to 1.4 cells from its middle, clear of it |
| nothing is planted in the water | a tap on her pond: the plant went in on its shore, 0.27 cells from the water's edge |
| a busy forest | three ponds and a river in the glade, and 50 plants (flowers, shrubs and trees) tapped all over it at random, all grown full |
| rabbits never walk through things | three minutes, checked after every tick: 10 rabbits came in by the gap and grazed among it all, hopping 1545 cells between them, and not one ever stood inside a rock, a log, a bush, a tree, a shrub or the water |
| nothing grows inside anything else | at the end, no footprint overlapped another: not her plants, the flowers spread from theirs, the forest's still things, or the water |

- the busy forest after [one minute](collision-busy-1min.png), [two](collision-busy-2min.png) and [three](collision-busy-3min.png), and [close](collision-close.png)

How it works:

- **Footprints** (`packages/meadow/src/meadow.ts`). Everything in the meadow has one, a disc round where it stands:
  each plant's is the size it grows to (a flower 0.25 cells, a shrub 0.45, a tree 0.8, so a sapling already holds the
  ground its tree will fill), each scenery piece's about half its picture's width at the ground
  (`packages/look-and-sound/src/scenery.ts`), the emblem tree's 0.8. Her plants, the flowers spread from another's
  seed, the scenery set out round the glade and the ponds and rivers she makes all keep clear of every other
  footprint. A tap that lands on something looks outward in rings for the nearest ground the plant fits, up to 4
  cells, and the spirit runs there to plant.
- **Ways round** (`packages/animals/src/ways.ts`). The ground the rabbits walk (the glade and out past the gap) is read
  onto a grid of a quarter cell, each point blocked within a quarter cell of anything solid: the rocks, logs, bushes
  and pines, the shrubs and trees she planted, and her water. Flowers and ferns are low and soft, and a rabbit passes
  among them. A rabbit makes for its grass along the straight line when that is clear, else by the shortest way round
  (A*, pulled straight), and only picks grass it can reach. If water or a tree appears where it sits, it steps straight
  out. The grid is worked out again only when a solid thing goes in or comes out.
- **The frame budget holds**: `node packages/tablet/perf.ts` at the target crowd (50 animals, 300 plants) gave p95
  16.7 ms with the CPU throttled 4x. On the box, in a forest crowded with 60 plants and three waters, the rabbits'
  tick took 0.05 ms at p99 and under 3 ms at its worst, when a new tree or pond meant working out the ways again.

Burrows are not in the game yet: when the rabbits dig them (increment_e985f9b0dd70), a burrow is a still thing with a
footprint like any other, and the rabbits go round it.

## Run again, 2026-12-22

Mended for the game as it is now (increment_86b2638a42b9): no tap plants (ADR-0039), so its taps green, and the spirit
greens standing beside each rock and log, 0.72 to 0.88 cells from its middle, and on a pond's shore, 0.37 cells from
the water; water comes as holes she digs and rain runs into (ADR-0038 D5), so its ponds are four holes dug in the
glade through the game's own state and a spell of rain, which pooled 321 cells of water in the low ground. Rabbits now
come only after many greenings and a minute or more apart, so it greens 24 times more through the game's state and
runs four minutes: three rabbits came and grazed among it all, and not one ever stood inside a solid thing, and no
footprint overlapped another. The pictures above are from 2026-12-19; a run now writes a fourth, `collision-busy-4min.png`.
