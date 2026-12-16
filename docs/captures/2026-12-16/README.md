# The arc's capture, 2026-12-16: the game on freshly merged main, judged against its end state

Main at `f973564` (Merge pull request #33), built and played on the box (Ryzen 5 5600X, RTX 2060 through ANGLE/EGL,
Chrome headless). Three browsers:
- **Desktop**: 1280x800, a mouse, no throttling.
- **Tablet, emulated**: 1280x800 CSS at a 1.5 device pixel ratio, touch input, the main thread CPU-throttled 4x (a
  Galaxy Tab A9+ class CPU) and, separately, 6x (a Tab A8). The research record names these as the stand-ins.
- **Her tablet**: the real Samsung tablet. No reading has been made on it yet.

Each point was checked against the game's own state, not only by eye. Two kinds of evidence:
- `session/`, made by `node packages/tablet/capture.ts`: one seeded session through every point in each browser, with
  its checks (`session/checks.txt`), its readings (`session/capture-results.json`) and a recording of the desktop and
  4x sessions. The 6x session ran the same checks to the same state, tick for tick. Only its crowd pictures are kept, to
  keep the repository small.
- The harnesses already in the repository, re-run on the same commit: `seen-meadow`, `seen-hands`, `seen-weather`,
  `seen-bees`, `seen-rabbits`, `seen-health`, `seen-sound` and `perf`. Each one's checks are in its folder's
  `checks.txt`. They check the pictures pixel by pixel against the state, at 1280x800 with touch input.

Recordings: [desktop session](session/desktop-session.webm), [tablet 4x session](session/tablet-4x-session.webm).
The held meadow jumps where the session moves it on minutes at a time. Taps, the spirit's float and the animals move in
real time.

## The judgement

**10 of 11 points PASS in the desktop and the emulated tablet. Point 2 FAILs: her first rain freezes the game.** No
point has been run on her real tablet.

| point | what | desktop | tablet, emulated | her tablet | evidence |
|---|---|---|---|---|---|
| 1 | Tap to plant: the spirit floats to the tap and plants there, with no movement controls | PASS | PASS (4x and 6x) | NOT RUN | [floating](session/desktop-01-floating.png), [planted](session/tablet-4x-01-planted.png), [hands](hands/hands-after.png) |
| 2 | Rain and sun, and too much of either shows (puddles drowning seedlings; drought) | **FAIL**: the first rain freezes the game; increment_de0f1d86be10 takes it | **FAIL** (4x and 6x), the same; increment_de0f1d86be10 | NOT RUN | [rain, then frozen](session/desktop-02-rain.png), [tablet](session/tablet-4x-02-flood-and-drought.png), [seen-weather](weather/checks.txt) |
| 3 | Grass and the flowers she plants grow | PASS | PASS (4x and 6x) | NOT RUN | [grown](session/tablet-4x-03-grown.png), [meadow 0](living-meadow/meadow-0.png), [600](living-meadow/meadow-600.png) |
| 4 | Bees arrive through the gap once enough flowers bloom, and flowers spread faster where they are | PASS | PASS (4x and 6x) | NOT RUN | [bee arriving](session/desktop-04-bee-arriving.png), [seen-bees](bees/bees-arriving.png) |
| 5 | Rabbits arrive through the same gap once the meadow is lush, and eat grass | PASS | PASS (4x and 6x) | NOT RUN | [rabbit arriving](session/tablet-4x-05-rabbit-arriving.png), [grazing](session/desktop-05-grazing.png), [seen-rabbits](rabbits/rabbits-grazing.png) |
| 6 | An unhappy animal shows why and leaves through the same gap | PASS | PASS (4x and 6x) | NOT RUN | [hungry](session/desktop-06-hungry.png), [leaving](session/tablet-4x-06-leaving.png), [hungry bee](bees/bees-hungry.png) |
| 7 | What she placed is protected from stray taps | PASS | PASS (4x and 6x) | NOT RUN | [barrage](session/tablet-4x-07-barrage.png) |
| 8 | The forest pauses when the page is hidden | PASS | PASS (4x and 6x) | NOT RUN | [shown again](session/desktop-08-shown-again.png), [checks](session/checks.txt) |
| 9 | Animal sounds and ambience play | PASS | PASS (4x and 6x) | NOT RUN | [stable mix](sound/sound-stable.webm), [overgrazed](sound/sound-overgrazed.webm), [checks](sound/checks.txt) |
| 10 | Stable versus wobbling is readable without words | PASS | PASS (4x and 6x) | NOT RUN | [side by side](session/desktop-10-stable-beside-wobbling.png), [tablet](session/tablet-4x-10-stable-beside-wobbling.png), [stable](health/health-stable.png), [overgrazed](health/health-overgrazed.png) |
| 11 | The city-builder count holds at the tablet's frame rate, measured | PASS | PASS (4x and 6x) | NOT RUN: waits on Mick's reading | [target crowd](session/tablet-4x-11-crowd-50-300.png), [headroom](session/tablet-6x-11-crowd-100-600.png), [perf](perf/perf-results.json) |

## Each point, and what it was checked against

### 1. Tap to plant: PASS (desktop, tablet 4x and 6x)

The spirit was caught between taps, on its way and with nothing planted yet:
- desktop: 2.38 of 3.54 cells still to go
- 4x: 0.61 cells to go
- 6x: 0.13 cells to go

Eight taps planted eight seedlings, each in the cell its tap landed in (worked out from the game's own camera). The
spirit then stood at the last tap. Arrow keys, WASD and space moved nothing. The only controls on the page are the
tray's three pictures. `seen-hands` passes all 15 of its checks: the spirit drawn where it stands, a seedling drawn in
every planted cell, and a held tap, a double tap and a second finger each read as one tap.

![The spirit floating to her tap](session/desktop-01-floating.png)

### 2. Rain and sun, flood and drought: FAIL (desktop, tablet 4x and 6x)

Once the sound is on, her first rain freezes the game. Her first tap's release always turns the sound on.

What was seen, in all three browsers:
- She chose rain and tapped. One rain fell: the water there went from 0.52 to 0.64.
- The page then threw `Failed to execute 'stop' on 'AudioScheduledSourceNode': cannot call stop without calling start
  first`.
- The game loop died. The spirit, the tray and the meadow all stopped.
- Her sun tap afterwards did nothing: the tray still showed rain, and the water stayed at 0.58.
- No puddle formed, no ground cracked, and nothing drowned or wilted.

`seen-weather` fails 6 of its 19 checks the same way.

The cause is in `packages/look-and-sound/src/sound.ts`. Its `once()` calls `source.stop()` before `source.start()` for
the rain cue, the only timed one-shot. The unit tests' fake audio source allows that order; real Web Audio throws. The
throw happens inside the animation frame, before the loop asks for its next one.

With the stop moved after the start (a local edit, not in this pull request), this capture's five point-2 checks pass:
- water 0.52 to 1.00 under rain, and 0.58 to 0.00 under sun
- 13 puddle cells with a seedling drowning in one
- 5 cracked cells with a seedling wilting in one
- both gone after

`seen-weather` passes in full on that edit. The fix is increment_de0f1d86be10 on this arc.

![Rain chosen, one rain, then frozen](session/desktop-02-rain.png)

### 3. Growth: PASS

In 45 s the glade's mean grass rose from 0.52 to 0.67. All eight flowers she planted grew to full growth and bloomed.
`seen-meadow` checks every on-screen ground triangle's colour against the grass array: 304 of 304 match.

### 4. Bees: PASS

The first bee came 45.1 s in, from beyond the forest through the gap: first seen at (17.16, 25.00). The gap's
opening is at x 19, y 25 ± 0.6, and animals wait beyond it at x 17.

To check that flowers spread faster where the bees are, the game's meadow was set against the same seed and the same
eight plants grown headlessly:
- the headless twin with bees matched the game: 23 flowers each
- at 300 s, with its 5 bees, the meadow held 23 flowers
- the same meadow with no bees held 13

`seen-bees` passes all 29 of its checks: each bee drawn where the arrays put it, high when well and low when hungry,
and in and out by the gap.

### 5. Rabbits: PASS

The first rabbit came through the same gap: first seen at (17.15, 25.00). On this seed the meadow grows lush before six
flowers bloom, so the rabbits come before the bees. `05-rabbit-arriving` shows them already grazing, and each one's
way in is checked from its first sighting in the animal arrays. At 300 s, 9 rabbits were there and 6 were munching. They
eat the grass: the glade's grass stood at 0.60, against 0.93 in the same meadow with no rabbits. `seen-rabbits` passes
all 87 of its checks.

### 6. An unhappy animal shows why and leaves by the gap: PASS

The sun was weakened (the meadow's sun filled at 0.15, as seen-rabbits does) so the rabbits were too many for the grass.
A rabbit went hungry: thin and dulled, under an empty-bowl thought bubble. Every animal that left was hungry first, and
each went out through the gap: rabbit 1 at (17.07, 25.00). The hungry bee is shown in `bees/bees-hungry.png`.

![A hungry rabbit under its empty-bowl thought](session/desktop-06-hungry.png)

### 7. Protected from stray taps: PASS

Her eight plants took this barrage, and all eight stood afterwards, each where she planted it, at full health:
- 32 mashed taps, four on each plant, 40 ms apart
- 7 drags from plant to plant
- on touch, also 8 palms and 8 two-finger touches

A tap on a plant makes it wiggle; nothing removes, replaces or moves one.

### 8. Pauses when hidden: PASS

The live game (`?seed=7&perf`) was read against its tick counter:
- it ticked 20 times in 2 s
- hidden for 3 s, it did not tick (38 then 38)
- shown again, it made nothing up: 2 ticks in its first 0.2 s
- then it went on at 20 ticks in 2 s

The sound suspended while hidden and ran again when shown. Headless Chrome never hides a tab itself. The page's
visibility was set as the browser sets it, with the event the browser sends (as `seen-sound` does). The game reacts to
that same event on a real device.

### 9. Animal sounds and ambience: PASS

There was no sound before her first tap, and it started on that tap's release. In the session the audio context ran
with every sound loaded. The bed played (wind 0.60, birds 1.00, insects 1.00), and the bees and the munching were live
at full voice while they were in view.

`seen-sound` passes all 31 of its checks:
- the press does not unlock the sound; the release does
- each layer is heard just when the ambience says
- the bed thins as the forest wobbles
- buzz and munching are silent once the animals are gone
- the context suspends when hidden

It records the whole mix ([stable](sound/sound-stable.webm), [overgrazed](sound/sound-overgrazed.webm),
[drought](sound/sound-drought.webm), [collapsed](sound/sound-collapsed.webm)). Whether the sounds suit her ears is
Mick's open question (question_a18fe4bb6810), not this capture's.

### 10. Stable versus wobbling, without words: PASS

The settled meadow read stable (health 0.98). The same meadow under the weak sun read wobbling (health 0.51, then 0.43).
Side by side:
- the emblem tree low on the left is full and green in the stable one, and thin, yellow and dropping leaves in the
  wobbling one
- the light is warm in the stable one and muted in the wobbling one

`seen-health` checks the tree and the light pixel by pixel against the health reading (29 checks, all pass). It also
covers a collapse to dusk and starting over.

![Stable beside wobbling](session/desktop-10-stable-beside-wobbling.png)

### 11. The count at the frame rate: PASS on the emulated tablet; NOT RUN on her tablet

The research record's target is 50 animals and 300 plants, with 2x headroom (100 and 600). The rate is at least 30 fps
with the p95 frame at or under 33.4 ms on the tablet, and 60 fps on a desktop.

| browser | 50:300 | 100:600 |
|---|---|---|
| desktop | 60.0 fps, p95 16.8 ms | 60.0 fps, p95 16.7 ms |
| tablet 4x | 60.0 fps, p95 16.8 ms, work 2.4 ms | 60.0 fps, p95 16.8 ms, work 2.4 ms |
| tablet 6x | 60.0 fps, p95 16.7 ms, work 3.2 ms | 60.0 fps, p95 16.8 ms, work 2.5 ms |

The meadow ticked at 10.0 a second in every run, and every crowd held its full count. `perf` passes all 32 of its
checks ([its readings](perf/perf-results.json)), including counting every animal and plant in its picture.

The box's GPU is far stronger than the tablet's Adreno. Only a reading on her tablet settles the frame rate, and none
has been made yet. On the Samsung tablet, open each of these and read fps and p95 off the top-left panel after about
10 s:
- https://storytree-ai.github.io/little-forest/?perf&crowd
- https://storytree-ai.github.io/little-forest/?perf&crowd=100:600

The increment waits on Mick for that reading.

## Her tablet: NOT RUN

No reading has been made on the real tablet. Increment 9 (increment_863245e3d3f3) closed waiting on Mick for it, and
none is recorded. Every point is NOT RUN there: not claimed, not failed. The emulated tablet is the stand-in until he
opens the published page on it.
