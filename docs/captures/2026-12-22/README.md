# The fourth round's capture, 2026-12-22: the game on freshly merged main, judged against Mick's feedback

Main at `770a48b` (Merge pull request #99), built and played on the box (Chrome headless, ANGLE). The end state of
arc_c528bc15b937 has points 1 to 9. This capture judges points 1 to 8, which carry Mick's eight voice notes of
2026-12-21; point 9 is Mick's own look. Every increment queued on the arc at its making has landed (pull requests 93
to 99). Two browsers:
- **Desktop**: 1280x800, a mouse, no throttling.
- **Tablet size, emulated**: 1280x800 CSS at a 1.5 device pixel ratio (1920x1200 device pixels, a Galaxy Tab A9+'s
  panel), touch input, the main thread CPU-throttled 4x.
- **Her tablet**: the real one is Mick's look, point 9 (increment_ba8e3d95fbdf). It is not judged here.

Two kinds of evidence. Every picture was saved as a PNG by its script and turned into a JPEG here, to keep the
repository small.
- `session/`, made by `node packages/tablet/capture-round-four.ts`: two seeded sessions (seed 7) in each browser.
  The lived one: a fresh forest on its natural heights; green chosen and five taps near the glade's middle; one spell
  of rain; flowers opening by themselves and the bees and butterflies coming; a rabbit coming, digging its burrow,
  going down into it to sleep and coming back up, three times; then rain kept up spell after spell, the land flooding
  and the rabbit running. The sun one: a green patch, then sun kept up spell after spell until the grass dies, then
  green again. Its checks are in [`session/checks.txt`](session/checks.txt). **All 24 checks pass in both browsers**,
  with no page errors.
- The round's own harnesses, re-run on the same commit: `seen-water` (dig, raise, rain, flood, two seeds),
  `seen-flowers`, `seen-burrows`, `seen-land` and `perf`; each one's checks are in its folder's `checks.txt`.
  `seen-water` (25 checks), `seen-burrows` (6) and `perf` pass. `seen-flowers` passes all but its panel check, which
  still expects walk, green and dig and finds raise there too. `seen-land` passes all but the third round's "the water
  stays thin": two taps of rain now pool 23% of the land, as the fourth round's water is meant to. Both are stale
  checks in the harnesses, not faults in the game: increment_8b2c732063b6 mends them.

## The judgement

**Points 1 to 7 PASS on the desktop and at the tablet's size. Point 8 FALLS SHORT** in one way: on her own forest a
rabbit does dig on the highest ground it can reach, but that ground is level, so the burrow does not show on a hill
unless she raises one. That is now its own increment on the arc (increment_d1f69972fc8d). Mick's look, point 9, waits
on it.

**Followed up** by increment_d1f69972fc8d: each forest now opens with a gentle rise on the glade's far side, and the
burrow goes into its slope. See [burrows-on-a-rise](burrows-on-a-rise/README.md).

| point | Mick's feedback | desktop | tablet, emulated | her tablet | evidence |
|---|---|---|---|---|---|
| 1 | A research record says how standard games sculpt and randomise terrain and draw cheap pooling water and thin rivers, naming the technique chosen | PASS | PASS | NOT RUN: Mick's look, point 9 | research_d7bf9e6fe83a, [its copy](../../research/terrain-and-water/README.md) |
| 2 | She can lower and raise the land, a dug hole reads as a hole and a raise as a hill, and each new forest opens on gently randomised natural heights | PASS | PASS | NOT RUN: Mick's look, point 9 | [hole](water/desktop-land-02-hole.jpg), [hill](water/tablet-land-03-hill.jpg), [both](water/tablet-land-04-dug-and-raised.jpg), [seed 7](water/desktop-land-07-seed-7.jpg), [seed 8](water/desktop-land-07-seed-8.jpg), [checks](water/checks.txt) |
| 3 | Rain runs downhill and pools in the low ground, enough rain floods the map, and rabbits run from rising water | PASS | PASS | NOT RUN: Mick's look, point 9 | [pooled](session/tablet-04-rain-pooled.jpg), [hole filled](water/tablet-land-05-rained-hole.jpg), [running](session/tablet-12-rabbits-fleeing.jpg), [running, close](session/tablet-13-rabbit-fleeing-close.jpg), [flooded](session/tablet-15-flooded.jpg), [checks](session/checks.txt) |
| 4 | Rivers and banks are thin and clean, not wide or blotchy | PASS | PASS | NOT RUN: Mick's look, point 9 | [stream](session/desktop-02-stream-close.jpg), [tablet](session/tablet-02-stream-close.jpg), [whole](session/tablet-00-open.jpg) |
| 5 | No flower action: flowers open by themselves where grass has grown lush, and bees and butterflies come to them | PASS | PASS | NOT RUN: Mick's look, point 9 | [panel](session/tablet-01-panel-close.jpg), [flowering](session/tablet-05-flowers-and-bees.jpg), [a flower](session/tablet-06-flower-close.jpg), [bees, close](flowers/flowers-3-bees-close-tablet.jpg), [checks](flowers/checks.txt) |
| 6 | Too much sun dries grass and, kept up, kills it back to dirt, which she can green again | PASS | PASS | NOT RUN: Mick's look, point 9 | [green](session/tablet-sun-01-green-patch-close.jpg), [parching](session/tablet-sun-02-parching.jpg), [dead](session/tablet-sun-04-dried-to-dirt.jpg), [green again](session/tablet-sun-07-greened-again-close.jpg) |
| 7 | Rabbits have a sleep need and a rhythm of sleep, and go down into their burrows out of sight to sleep and come back up | PASS | PASS | NOT RUN: Mick's look, point 9 | [at its burrow](session/tablet-08-burrow-close.jpg), [down, out of sight](session/tablet-09-asleep-in-burrow.jpg), [back up](session/tablet-10-up-again.jpg), [checks](session/checks.txt) |
| 8 | Rabbits dig their burrows on higher ground, and a burrow reads as dug into the hill | FAIL: increment_d1f69972fc8d | FAIL: increment_d1f69972fc8d | NOT RUN: Mick's look, point 9 | [on her forest](session/desktop-08-burrow-close.jpg), [on a hill she raised](burrows/burrows-close-tablet.jpg), [checks](burrows/checks.txt) |
| 9 | Mick was put an owner action to come and play it and has looked | NOT RUN | NOT RUN | NOT RUN: increment_ba8e3d95fbdf, once increment_d1f69972fc8d lands | increment_ba8e3d95fbdf |

## Each point

### 1. The research record: PASS

research_d7bf9e6fe83a (pull request 93 puts a copy beside the code) answers all four questions from what standard
games do: a soft round brush to raise and lower, as in Unreal, Unity and Cities: Skylines; gentle seeded simplex
noise for each new forest; the "virtual pipes" shallow-water model (Mei, Decaudin and Hu 2007), which Timberborn's
water is built on; and a thin ribbon in a carved channel for the stream, its banks drawn per pixel. The noise is
three.js's `SimplexNoise` (MIT, already a dependency). The record measured the water at about 0.25 ms a frame on the
48x48 grid. No new library, nothing paid.

### 2. Lower and raise the land, on natural heights: PASS

Three taps with dig chosen make a bowl whose floor is 0.47 cells down, with a darker earthy floor and a rim. It
plainly reads as a hole. Three taps with raise chosen lift a round hill 0.75 cells, and the land falls away all round
it. Seed 7 opens on heights 1.12 cells from lowest to highest, the glade held gentler (0.34). Seeds 7 and 8 differ in
1851 of 2304 cells.

Observation for Mick's look: from the game's high camera a three-tap hill shows mostly by the shade on its far side
([close](water/tablet-land-03-hill.jpg)). It reads as a soft rise, not a strong hump. The hole is the clearer of the
two.

![A hole and a hill, at the tablet's size](water/tablet-land-04-dug-and-raised.jpg)

### 3. Rain runs downhill, floods, and rabbits run: PASS

One spell of rain (one tap, run on for 16 s) pooled water in 320 cells off the stream. Their land stands at 0.19
on average against the dry land's 0.44, so the water went to the low ground. Most of it gathered in the hollows round
the forest's edges, and her dug hole fills. Rain kept up, sixteen taps, floods 2063 of 2304 cells, leaving only
the high ground. When the water near it began to rise, the rabbit stopped what it was doing and ran (1 of 1 ran, the
first at 622 s). By the end of the flood it had left the forest by an edge, unharmed.

![Flooded, at the tablet's size](session/tablet-15-flooded.jpg)

Observations for Mick's look: in the flood, flowers, bushes and long grass stand on the water's surface. They are
not drowned or hidden, so they look as if they float. The spirit shows dimmed under it. The pools have straight-edged,
faceted shores where they meet the land ([pooled](session/desktop-04-rain-pooled.jpg)).

### 4. A thin, clean stream: PASS

The stream is a narrow blue ribbon in a carved channel, with a thin mud bank and short glints running down it. The
wide green halo, the per-cell discs and the blotchy blue tint of the third round are gone.

![The stream, close, at the tablet's size](session/tablet-02-stream-close.jpg)

### 5. Flowers from lush grass, and the bees and butterflies: PASS

The right-hand panel holds walk, green, dig and raise. There is no flowers picture, and no tap plants anything.
Once grass had grown lush, the first flower opened by itself at 46 s. Sixty were open by the time the first butterfly came, at 111 s, and none
was sown by a tap. A bee came at 108 s and a butterfly at 111 s, and they work the flowers (`seen-flowers` shows the same from a
patch of dirt she greens).

![Flowers opened by themselves, and a bee, at the tablet's size](flowers/flowers-3-bees-close-tablet.jpg)

### 6. Too much sun dries grass to dirt, and she greens it again: PASS

On a green patch (grass 0.93 to 0.95), sun kept up spell after spell first cracks the ground. From the sixth spell the
grass parches: it dries to straw while it still stands, which is the warning stage. Rain then would save it. After
fourteen spells (about two minutes of sun) four of the five cells had died back to dirt, their grass gone below its
floor. With green chosen again, her five taps turned them all green again.

Observation for Mick's look: at whole-screen size the warning (parched straw on cracked ground) and the dead dirt
look much alike: [parching](session/tablet-sun-02-parching.jpg) against [dead](session/tablet-sun-04-dried-to-dirt.jpg).
What tells them apart is that the tufts thin out.

### 7. Rabbits sleep in their burrows: PASS

The rabbit came at 16 s and dug its burrow by 145 s. It went down into it out of sight at 212 s, 337 s and 474 s,
and came back up at 231 s, 356 s and 493 s: about 20 s down, then about two minutes awake, a rhythm. While it is down
the drawing shows no rabbit at all (0 of 1 drawn), only the burrow's mouth.

![Down in its burrow, at the tablet's size](session/tablet-09-asleep-in-burrow.jpg)

### 8. Burrows on higher ground, dug into the hill: FAIL (increment_d1f69972fc8d)

What holds: a rabbit digs on the highest ground it can reach, and on a hill she raises it digs on the hill
(`seen-burrows`: the chosen ground 1.32 high against the glade's middle at 0.40). In the session the rabbit dug at
height 0.40, against a best of 0.43 within its reach. A burrow is a dark mouth in a low bank of earth, with the dug
soil in front.

What falls short: rabbits keep to the glade, and the glade is held nearly even (0.14 to 0.49 on seed 7). So on her
own forest, with no hill raised, the highest ground a rabbit can reach is barely higher than the rest. The burrow
stood above only 24% of the glade's cells: to the eye, on level ground. There it reads as a small dome with a hole,
more a molehill than a burrow into a hill. Mick: "they naturally pick higher topology places to put their burrow."
The increment makes that show on a forest she has not reshaped.

![A burrow on her own forest, on level ground](session/desktop-08-burrow-close.jpg)

### The frame budget (an arc rule, ADR-0024)

`perf` at the tablet's size with 50 animals and 300 plants, and with 100 and 600: 60 fps unthrottled, p95 16.7 to
16.8 ms under 4x throttling (the budget is 33.4 ms), the meadow ticking 10 times a second in every run, and every
animal and plant on screen where the meadow puts it. Its readings are in [`perf/checks.txt`](perf/checks.txt).

## Observations for Mick's look (not shortfalls)

- **A three-tap hill is soft**: it shows mostly by its shaded side from the high camera.
- **One spell of rain pools a lot of water** (320 cells), mostly in the hollows round the forest's edges. The pools'
  shores are faceted.
- **In a flood the flowers and bushes stand on the water**, as if floating.
- **The sun's warning and dead grass look alike** at whole-screen size.
- **Only one rabbit came** in the 11-minute lived session. Its sleeps, its burrow and its flight are all one rabbit's.
