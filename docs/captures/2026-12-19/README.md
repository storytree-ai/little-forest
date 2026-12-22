# The second round's capture, 2026-12-19: the game on freshly merged main, judged against Mick's feedback

Main at `ca38fb8` (Merge pull request #69), built and played on the box (Chrome headless, ANGLE). The end state of
arc_c0cb01684f3a has points 1 to 10. This capture judges points 1 to 9, which carry Mick's voice notes of 2026-12-17
and 2026-12-19; point 10 is Mick's own look. Two browsers:
- **Desktop**: 1280x800, a mouse, no throttling.
- **Tablet size, emulated**: 1280x800 CSS at a 1.5 device pixel ratio (1920x1200 device pixels, a Galaxy Tab A9+'s
  panel), touch input, the main thread CPU-throttled 4x.
- **Her tablet**: the real one is Mick's look, point 10 (increment_8a60de5c7144). It is not judged here.

Two kinds of evidence. Every picture was saved as a PNG by its script and turned into a JPEG here, to keep the
repository small.
- `session/`, made by `node packages/tablet/capture-round-two.ts`: one seeded session through the whole round in each
  browser. It starts on a fresh forest. She taps, and the spirit runs, kneels and plants; twelve taps round the glade;
  rain and sun from the top-left controls, with a tap in the rain; a pond and a river; growth; rabbits arriving,
  drinking and resting in a burrow; bees and the wild spread; eight minutes with no rain; then a hard drought. Its
  checks are in [`session/checks.txt`](session/checks.txt). **All 18 checks pass in both browsers**, with no page errors.
- The round's own harnesses, re-run on the same commit at 1280x800 with touch input: `seen-scenery`, `seen-spirit`,
  `seen-weather`, `seen-planting`, `seen-ground`, `seen-water`, `seen-rabbits`, `seen-bees` and `seen-collision`. Each
  one's checks are in its folder's `checks.txt`. **All pass except one check in `seen-weather`.** That check is a fault
  in the harness, not in the game (see point 3).

## The judgement

**Points 1 to 9 PASS on the desktop and at the tablet's size. Point 10, Mick's look on her tablet, comes next.** No point falls short, so no new increment blocks this
capture. Two small things are queued on the arc without blocking it, and three observations are noted below for Mick's
look.

| point | Mick's feedback | desktop | tablet, emulated | her tablet | evidence |
|---|---|---|---|---|---|
| 1 | It opens on a forest: trees standing, dirt patches among the grass, no garden border, the land running past the screen's edges, room for the loop | PASS | PASS | NOT RUN: Mick's look, point 10 | [open](session/desktop-00-open.jpg), [tablet](session/tablet-00-open.jpg), [scenery](scenery/scenery-0.jpg) |
| 2 | The ghost is a thin, almost-2D cartoony shadow of a little girl that runs about, not a Play-Doh blob | PASS | PASS | NOT RUN: Mick's look, point 10 | [beside the old ghost](spirit/spirit-beside-old.jpg), [run frames](spirit/spirit-run-frames.jpg), [tablet](spirit/spirit-running-tablet.jpg) |
| 3 | Rain and sun are weather for the whole forest, from controls in the top-left corner, and a tap still plants | PASS | PASS | NOT RUN: Mick's look, point 10 | [rain](session/desktop-05-rain.jpg), [sun](session/tablet-06-sun.jpg), [seen-weather](weather/checks.txt) |
| 4 | A tap has the ghost plant, and a flower, shrub or sapling (at random) grows slowly in sight, turning brown ground green | PASS | PASS | NOT RUN: Mick's look, point 10 | [running](session/desktop-01-running.jpg), [kneeling](planting/planting-2-kneeling-close.jpg), [tree growing](planting/planting-grow-tree.jpg), [shrub](planting/planting-grow-shrub.jpg), [flower](planting/planting-grow-flower.jpg), [dirt greened](ground/ground-greened-close.jpg) |
| 5 | Without enough rain or water, green fades to brown very, very slowly | PASS | PASS | NOT RUN: Mick's look, point 10 | [no rain 2 min](session/desktop-16-no-rain-2min.jpg), [8 min](session/desktop-18-no-rain-8min.jpg), [dry corner](ground/ground-dry-close.jpg) |
| 6 | She can make a pond or a river, which feeds plants and where rabbits drink | PASS | PASS | NOT RUN: Mick's look, point 10 | [pond and river](session/tablet-07-pond-and-river.jpg), [banks stay green](water/water-close-8min.jpg), [drinking](rabbits/rabbits-drinking-close.jpg) |
| 7 | Rabbits come only after she has planted, eat and drink with no bars, wander off rather than die when it dries, and dig a burrow when happy | PASS | PASS | NOT RUN: Mick's look, point 10 | [none at start](rabbits/rabbits-none-at-start.jpg), [arriving](session/desktop-10-rabbit-arriving.jpg), [burrow](rabbits/rabbits-burrow-close.jpg), [tablet burrow](session/tablet-13-burrow.jpg), [wandering off](rabbits/rabbits-wandering-off.jpg) |
| 8 | Bees and butterflies stay background, and with enough water flowers and greenery spread by themselves | PASS | PASS | NOT RUN: Mick's look, point 10 | [spread](bees/bees-spread.jpg), [session](session/desktop-15-spread.jpg), [seen-bees](bees/checks.txt) |
| 9 | Rabbits never walk through things, and nothing grows inside another thing | PASS | PASS | NOT RUN: Mick's look, point 10 | [busy forest](collision/collision-busy-3min.jpg), [close](collision/collision-close.jpg), [checks](collision/checks.txt) |
| 10 | Mick was put an owner action, "Little Forest is ready: come take a look", and has looked | NOT RUN | NOT RUN | NOT RUN: increment_8a60de5c7144 invites him once this capture lands | increment_8a60de5c7144 |

## Each point

### 1. A forest to start in: PASS

The fresh forest has pine groves, rocks, logs, ferns and bushes all round, and an oak by the glade. There are 554 cells
of dirt patches among the grass. The land runs on past every edge of the screen, and nothing fences it in. No arch
or gateway is left: Mick's note of 2026-12-19 was handled by PR #64. The open glade in the middle has room for a dozen
plants, a pond and a river with space to spare.

![The fresh forest](session/desktop-00-open.jpg)

### 2. The spirit: PASS

The spirit is one flat dark-purple shade with no shading or volume: a little girl's silhouette with pigtails, square to
the camera. It runs with a run cycle, kneels to plant and stands. Set beside the old round lavender ghost, it no longer
reads as Play-Doh. At play scale it is small: about 30 px tall at 1280x800. Mick's eye decides whether that reads as
"a shadow of a little girl that runs around" (observation A).

![Before and now](spirit/spirit-beside-old.jpg)

### 3. Weather for the whole forest, from the top-left: PASS

The controls are three pictures flush in the top-left corner: rain, sun and water. Nothing on the page is text, and
there is nothing else to steer by. Rain falls over the whole screen, and a spell of it wets every corner in sight;
sun dries every corner. Taps on the controls never plant. A tap on the forest in the rain plants: the session checks
this in both browsers. Rain kept up floods the forest, which soaks away slowly once it stops.

`seen-weather` fails one check, "a tap on the forest, in the rain, still plants (0 to 1)". Its two forest taps are a
fixed 2.2 s apart. Since planting landed (PR #65), a tap takes a run of up to 1.8 s plus a 0.9 s kneel, and on the
box's slow headless frame rate a little longer. So the second tap arrives while the first is still under way, and by
design only the newest tap acts. The game is right; the harness needs to wait for the spirit, as `capture-round-two.ts`
does. That fix is increment_521194aa1b92. It does not block this capture.

![Rain over the forest](session/desktop-05-rain.jpg)

### 4. Planting, and slow growth: PASS

A tap sends the spirit running there. It kneels, a mound is dug, and a sprout comes up. Twelve taps in each browser
brought up 5 flowers, 4 shrubs and 4 saplings, chosen at random. A flower is full grown in about 25 s, a shrub in about
45 s, and a sapling becomes a full tree in about 90 s, each through stages in sight (the growth strips). Her tap greens
the dirt it lands on.

![A sapling becoming a tree](planting/planting-grow-tree.jpg)

### 5. Fading slowly without water: PASS

With no rain at all, the forest's mean ground goes 0.836 → 0.791 → 0.757 → 0.708 over 2, 4 and 8 minutes (1 green,
0 brown). The driest corner in sight takes 8 minutes to go from 0.93 to 0.46 (`seen-ground`). Browning starts at the
dry edges of the forest and creeps in, while the ground round her pond stays green. It is reversible: rain or water
greens it again.

![Eight minutes without rain](session/desktop-18-no-rain-8min.jpg)

### 6. Ponds and rivers: PASS

The water control, then a tap, has the spirit make a pond. The water control again, and a tap a few cells off, runs a
river from it. The banks stay green through eight dry minutes while the corner browns. Rabbits drink at the shore,
facing the water, not standing in it.

![A pond and a river](session/tablet-07-pond-and-river.jpg)

### 7. Rabbits: PASS

A fresh forest, lush as it opens, draws no rabbit for a minute. Once she has planted, rabbits walk in from the forest's
edge. In the session they had come while she was still making her pond. They graze and go to drink at her water.
Well fed and watered a while, a rabbit digs a burrow and rests in it. In a drought they go hungry and wander off by the
nearest edge, and none dies. The burrow stays for rabbits that come again. No bar is drawn. A thirsty rabbit does show
a small picture bubble with a water drop (observation B).

![A rabbit at home in its burrow](rabbits/rabbits-burrow-close.jpg)

### 8. Bees and butterflies, and the forest greening itself: PASS

Bees and butterflies are small specks drifting over the flowers, background rather than characters. They come once
enough flowers bloom. With water, wild flowers (no mound under them) spread among hers and green the dirt round them,
with no tap from her.

![Wild flowers spreading among hers](bees/bees-spread.jpg)

### 9. Collision and placement: PASS

A tap on a boulder, a stone heap, a log or the pond plants on the free ground beside it. In a busy forest of 50 plants
and three ponds and rivers, ten rabbits grazed for three minutes, checked every tick: no rabbit ever stood inside a
solid thing, and no footprint overlaps another. Grown trees' crowns do overlap one another overhead, as a forest's do,
while their trunks stand apart (observation C).

![The busy forest, close](collision/collision-close.jpg)

## Observations for Mick's look (not shortfalls)

- **A. The spirit is small at play scale.** It is flat and girl-shaped close up, but about 30 px tall in the whole
  view.
- **B. A hungry or thirsty rabbit shows a thought bubble** with an empty bowl or a drop of water in it. It is a
  picture, not a bar, but it is the one piece of "status" drawn over an animal.
- **C. Tree crowns overlap overhead** in a densely planted glade, though nothing stands inside anything else.
- **The spirit stands in the water** at the end of the river it made, until her next tap (seen in every session
  picture from the pond on). This is queued as increment_c79f499c9aaa, not blocking.
- **Rabbits come quickly and many.** Ten in under three minutes after twelve plantings, and the grass they graze yellows
  round them.

## Retired, 2026-12-22

`packages/tablet/capture-round-two.ts` is retired (increment_86b2638a42b9). Its round is past: since ADR-0038 and
ADR-0039 there are no plant or water buttons for it to tap (her panel is walk, green, dig and raise, and water is rain
run into holes she digs), and the fourth round's capture, `capture-round-four.ts`, plays the game as it is now. The
script as it ran for this capture is in the repository's history, last at `ff4501e`.
