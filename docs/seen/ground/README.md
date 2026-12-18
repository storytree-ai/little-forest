# The ground lives, 2026-12-18

For increment_882e6c062d9a (ADR-0032): her taps green brown ground, and without rain or water it fades to brown very,
very slowly. Captured on its branch, built and played on the box (RTX 2060 through ANGLE, Chrome headless), on seed 7
at 1280x800, by `node packages/tablet/seen-ground.ts docs/seen/ground`. Every check it makes passed:

| what the increment asks | seen |
|---|---|
| dirt and grass | a fresh forest opens green with its ragged dirt patches, as before; the meadow now holds them as brownish ground (0.80 of green), and their grass as browning ground's |
| her tap greens it | a tap on the dirt patch nearest the middle of the screen: the spirit runs there, plants, and greens a patch's width (its cell's ground 0.80 → 1.00); on screen the ground there goes from 0.378 to 0.410 green's share, the dirt gone and tufts standing |
| without rain it fades, very, very slowly | the driest green corner in sight (water resting at 0.40) left with no rain: its ground 0.93, then 0.86, 0.73, 0.59 and 0.46 at 2, 4, 6 and 8 minutes; on screen its grass yellows and dirt spreads in ragged blobs from the dirt patches, a little more each time |
| grass dies on brown ground | its tufts go and its grass pales to straw as the ground browns (the tests pin the grass dying, and greening again) |
| smooth, not squares | the ground's state is sampled smoothly between cells, and the dirt's edge is set an eighth of a cell at a time, broken up by the paint's strokes: no square shows, fresh or browning |

- [fresh](ground-fresh.png), [her tap greened the patch round the spirit](ground-greened.png), and
  close on it [at once](ground-greened-close.png) and [a minute on](ground-greened-close-a-minute-on.png)
- the dry corner, upper left, left with no rain: [2 minutes](ground-dry-2min.png), [4](ground-dry-4min.png),
  [8](ground-dry-8min.png), and [close at 8](ground-dry-close.png)

How it is tuned (`packages/meadow/src/meadow.ts`): ground with its water under 0.5 fades at 1/90 a second for each step
of water below that line, so a corner resting at 0.25 still reads green after half a minute, is browning at two minutes
and is brown by six; ground between 0.5 and 0.7 holds as it is; wetter ground greens again by itself, and a spell of
rain greens all of it a little (1/40 a second while it rains). Below 0.8 green, a cell's grass can hold less, down to
the floor at brown. Nothing she does browns anything.
