# The third round's capture, 2026-12-20: the game on freshly merged main, judged against Mick's feedback

Main at `e4f7695` (Merge pull request #85), built and played on the box (Chrome headless, ANGLE). The end state of
arc_b20ebd36ffb5 has points 1 to 8. This capture judges points 1 to 7, which carry Mick's voice notes of 2026-12-19;
point 8 is Mick's own look. Two browsers:
- **Desktop**: 1280x800, a mouse, no throttling.
- **Tablet size, emulated**: 1280x800 CSS at a 1.5 device pixel ratio (1920x1200 device pixels, a Galaxy Tab A9+'s
  panel), touch input, the main thread CPU-throttled 4x.
- **Her tablet**: the real one is Mick's look, point 8 (increment_a40eaf75d395). It is not judged here.

Two kinds of evidence. Every picture was saved as a PNG by its script and turned into a JPEG here, to keep the
repository small.
- `session/`, made by `node packages/tablet/capture-round-three.ts`: one seeded session (seed 7) through the whole
  round in each browser. A fresh forest; a tap with nothing chosen; green chosen and three taps on dirt by the stream;
  dig chosen and a hole; one tap of rain; three minutes of the green spreading; the lush green growing by itself; a
  rabbit grazing a patch back to dirt; flowers chosen and a tap on green; ten minutes with no rain; a tree at last. Its
  checks are in [`session/checks.txt`](session/checks.txt). **All 31 checks pass in both browsers**, with no page
  errors. Its readings (when each rabbit came, how long the water lasted) are what points 4 and 5 are judged on.
- The round's own harnesses, re-run on the same commit: `seen-spirit`, `seen-land`, `seen-water` (dig), `seen-sizes`
  and `seen-sound` ran; each one's checks are in its folder's `checks.txt`. `seen-land`, `seen-water` and `seen-sizes`
  pass. `seen-sound` fails only its rabbit check: no rabbit came in its run (increment_c21e13bd3661, already queued).
  `seen-spirit` fails only "rabbits about (0)". `seen-actions`, `seen-green` and `seen-rabbits` stop early: each still
  drives a control or call that later increments removed (the plant and water controls, `makeWater`). These are
  faults in the harnesses, not the game. The session covers what they would show, and increment_cd06ed742edc mends
  them. Their partial `checks.txt` is kept in [`actions/`](actions/checks.txt), [`green/`](green/checks.txt) and
  [`rabbits/`](rabbits/checks.txt).

## The judgement

**Points 1, 2, 3, 6 and 7 PASS on the desktop and at the tablet's size. Points 4 and 5 FALL SHORT** of Mick's words
in one way each: the second rabbit comes too easily after rain, and rain water dries in minutes. Each shortfall is
now its own increment on the arc, and this capture waits on both. Point 8, Mick's look, comes after them.

| point | Mick's feedback | desktop | tablet, emulated | her tablet | evidence |
|---|---|---|---|---|---|
| 1 | The spirit reads as a small girl, with nothing like a horn on her head | PASS | PASS | NOT RUN: Mick's look, point 8 | [standing](spirit/spirit-standing.jpg), [tablet](spirit/spirit-standing-tablet.jpg), [run frames](spirit/spirit-run-frames.jpg), [beside the old](spirit/spirit-beside-old.jpg) |
| 2 | A tap with nothing chosen only walks her; a picture panel on the right chooses walk, green, dig or flowers; greening or planting plays a planting animation, not a squat | PASS | PASS | NOT RUN: Mick's look, point 8 | [walking](session/desktop-01-walking.jpg), [walked](session/tablet-02-walked.jpg), [greening](session/desktop-03-greening.jpg), [digging in](session/tablet-04-greening-dig-close.jpg), [patting](session/tablet-05-greening-pat-close.jpg), [panel](dig/desktop-dig-01-panel-close.jpg) |
| 3 | The forest opens mostly dirt; greening makes grass; grass spreads from grass where there is water; lush green grows long grass and small bushes by itself, trees last and rarely; flowers only on green | PASS | PASS | NOT RUN: Mick's look, point 8 | [fresh](session/desktop-00-open.jpg), [greened](session/desktop-06-greened.jpg), [spread](session/tablet-11-spread-3min.jpg), [lush](session/tablet-12-lush.jpg), [flower on green](session/desktop-15-flower-on-green.jpg), [a young tree](session/tablet-19-tree-close.jpg) |
| 4 | One rabbit can come early and a second takes real effort, never a horde; grass a rabbit eats goes back to dirt | FAIL: increment_abea1f9c6697 | FAIL: increment_abea1f9c6697 | NOT RUN: Mick's look, point 8 | [lush, three rabbits](session/tablet-12-lush.jpg), [grazing](session/tablet-13-grazing-close.jpg), [grazed to dirt](session/tablet-14-grazed-to-dirt-close.jpg), [checks](session/checks.txt) |
| 5 | A stream flows in from one edge with green round it; dig makes a small hole; rain fills holes and low ground; water dries very slowly; the water stays thin | FAIL: increment_aaab1dd8297e | FAIL: increment_aaab1dd8297e | NOT RUN: Mick's look, point 8 | [stream](land/land-1-fresh.jpg), [hole dry](session/desktop-07-hole-dry.jpg), [hole filled](session/tablet-10-hole-filled.jpg), [rain pooled](session/desktop-09-rain-filled.jpg), [channel](dig/tablet-dig-06-channel.jpg), [dried](session/desktop-17-dry-8min-more.jpg) |
| 6 | It starts quiet, with no background bed or looping music, and every sound comes from something in the forest, gentle and slow | PASS | PASS | NOT RUN: Mick's look, point 8 | [fresh](sound/sound-fresh.webm), [bees](sound/sound-stable.webm), [rain](sound/sound-rain.webm), [checks](sound/checks.txt) |
| 7 | Trees are smaller than the pines and bushes smaller than before, so planted areas do not look messy | PASS | PASS | NOT RUN: Mick's look, point 8 | [tree and pine](sizes/sizes-tree-and-pine.jpg), [tablet](sizes/sizes-tree-and-pine-tablet.jpg), [whole](sizes/sizes.jpg), [the lush glade](session/desktop-12-lush.jpg) |
| 8 | Mick was put an owner action to come and play it (ADR-1583) and has looked | NOT RUN | NOT RUN | NOT RUN: increment_a40eaf75d395, once this capture's two shortfalls land | increment_a40eaf75d395 |

## Each point

### 1. A small girl, with no horn: PASS

She is one flat violet shade: a round head with two pigtails hanging below its widest point, a little dress, and
legs. Nothing rises from her crown. Side on, running, a ponytail falls behind her head. At play scale she is about
30 px tall at 1280x800, as before.

![Her run, close](spirit/spirit-run-frames.jpg)

### 2. Walk by default, the right-hand panel, a planting gesture: PASS

Walk (two footprints) is lit at the start. A tap with nothing chosen sends her walking there, and she stands where she
was sent. Nothing is planted, greened or dug. Four pictures stand flush against the right edge, halfway down: walk,
green (a tuft on soil), dig (a spade in a hole) and flowers (a daisy). The one chosen is lit in yellow and stays
chosen. With green chosen, a tap sends her there, and she kneels side on, digs, scoops and pats. The session holds
the drawing at the dig and the pat. It is no longer the old squat, her standing pose squashed.

![Greening: kneeling to dig, at the tablet's size](session/tablet-04-greening-dig-close.jpg)

### 3. Green grows from dirt: PASS

The forest opens mostly dirt: 1799 of the whole map's 2304 cells, with green only round the stream and in one patch in
the glade. Three green taps by the stream each turn their dirt green, and plant nothing. After one tap of
rain, three minutes on, the green has spread to 1195 cells. Lush, it grows 26 tufts of long grass and 22 small bushes
by itself, with no tree and no flower. A tree comes last and small: the first ones the green grew were up by 14
minutes, eight of them, mostly at the edges of the glade, among 36 long grass and 24 bushes. With flowers chosen, a
tap on green plants a flower. (Flowers on dirt plant nothing; the green harness that showed this is being mended, and
the game's own tests check it.)

Observation for Mick's look: one 8 s spell of rain is enough for the green to cover most of the glade within three
minutes. That is the spread he asked for ("the more grass you have, the more grass will grow"). It also means
her greening matters less once it has rained. It is also what brings the rabbits fast (point 4).

![Three minutes after one rain](session/tablet-11-spread-3min.jpg)

### 4. Rabbits: FAIL (increment_abea1f9c6697)

What holds: no rabbit comes to a fresh forest. One comes 4 s after her first greening, "just to get the game going".
They munch the grass, and the grass a rabbit eats goes back to dirt: a cell at 0.98 green was 0.20 after it grazed
there ([before](session/tablet-13-grazing-close.jpg), [after, rabbits hidden](session/tablet-14-grazed-to-dirt-close.jpg)).
Bare patches show where they have eaten. At most three came in a fifteen-minute session, never a horde.

What falls short: the second rabbit does not take real effort. After three green taps, one hole and one tap of rain,
the second came at 83 s and a third at 203 s, in both browsers alike. Mick: "your second bunny should be relatively
hard ... it shouldn't be this fast". The rabbits' rule wants more than half the glade green and water besides the
stream for a second. One spell of rain gives both: it pools water in the hollows, and the green it wets spreads over
the glade. The increment tunes that so it takes her real effort.

![Three rabbits and a burrow, under four minutes in](session/tablet-12-lush.jpg)

### 5. Light water and terrain: FAIL (increment_aaab1dd8297e)

What holds: a thin stream flows in from the left edge with green banks. With dig chosen, a tap digs one very small
hole, a muddy dip one cell across, and she steps clear of it. One tap of rain fills it and pools water in the low
ground (16 open-water cells to 47 of 2304), all of it thin. Holes dug on out from the stream fill from it at once, as
a thin channel (`seen-water`, 36 checks, all pass).

What falls short: water does not dry "really really slow". After one 8 s spell of rain, her full hole was dry again
within 5.4 minutes of the rain stopping. The rain's pools were down to 26 cells at five minutes and gone by six. A
full hole empties at 1/300 a second (five minutes). Mick: "I think we make the drying up really really slow ... so
that ... you just want to make it rain every once in a while." In a session of play she would need rain every five
minutes to keep a watering hole. The increment slows it.

![The hole she dug, filled by rain](session/tablet-10-hole-filled.jpg)

### 6. A quiet forest: PASS

What is heard (`seen-sound`, its clips here as `.webm`). Nothing plays before her first touch. A fresh forest has no
background bed, no birds and no music, nothing that loops. All that is heard is the stream, a soft trickle from the
left at about -50 dB. It is louder beside it (-46 dB) and gone far from it (-90 dB). Once the forest is lived in,
the bees in view hum softly (-40 dB). Rain is heard while it rains (-34 dB) and stops with it. When a drought empties
the forest, only the stream is heard again. When the page is hidden the sound suspends. Every sound comes from
something in the forest, and the loudest mix measured is -39 dB, in the rain. The rabbits' munch and their soft
rustle through grass were not heard in this run, because no rabbit came in the sound harness
(increment_c21e13bd3661). Its check that a rustle never patters (at most one each 1.8 s) holds.

### 7. Smaller trees and bushes: PASS

A grown tree stands 1.4 cells tall beside a pine of 2.0 to 3.0, and is plainly the smaller. Shrubs are 0.84 cells,
down from 1.04. The trees the green grew by itself are young and small, and come rarely, mostly at the glade's edges.
In the lush glade the bushes are small, round, pink-flowered and well spaced (never within 2.5 cells of another
plant), and nothing grows inside anything (`seen-sizes`). The one big tree on the screen is the oak that stands in the
forest from the start, not one she grew.

![A grown tree beside a pine, at the tablet's size](sizes/sizes-tree-and-pine-tablet.jpg)

## Observations for Mick's look (not shortfalls)

- **One rain greens most of the glade** within three minutes, which makes her greening matter less after it.
- **The rain clouds are big white puffs low over the forest** while it rains, as in the second round.
- **The oak from the start is still the biggest tree** on the screen, bigger than the pines. Trees she grows are small.
- **In the walking picture the spirit has only just set off**, so it shows her standing pose. Her run frames are in
  `spirit/`.

## Retired, 2026-12-24

`packages/tablet/capture-round-three.ts` is retired (increment_8cba30363f91): it plays a round that is past, and digs,
which she no longer can (ADR-0043 D1). It is in the repository's history, last at `5072b1f`. `capture-round-four.ts`
plays the game as it is now.
