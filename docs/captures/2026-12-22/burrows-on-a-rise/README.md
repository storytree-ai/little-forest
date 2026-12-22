# Burrows on a rise in her own forest (increment_d1f69972fc8d)

Made by `node packages/tablet/seen-burrows.ts`, Chrome headless (ANGLE), at 1280x800 at 1x and at the tablet's 1.5
device pixel ratio. Each picture was saved as a PNG and turned into a JPEG here. The checks are in
[`checks.txt`](checks.txt), and all of them pass.

What changed: every new forest now opens with a gentle natural rise on the glade's far side, away from where she starts
(the glade's middle is still held even). A rabbit looks for its burrow's ground across the whole glade it grazes, and
digs on the rise's brow: the nearest ground within a little of the highest, so the burrow goes into the slope on the
side it came from, not on the flat top. The burrow's drawing already turns its mouth down the slope and tips it with
the land, so on the rise it reads as dug into it.

On fresh forests, with no hill raised:

| seed | burrow | its height | the glade's middling height | glade below it | slope |
|---|---|---|---|---|---|
| 7 | (21.4, 21.7) | 0.74 | 0.45 | 99% | 0.20 a cell |
| 8 | (20.8, 23.5) | 0.70 | 0.42 | 96% | 0.25 a cell |

In the fourth round's capture, seed 7's burrow stood at 0.40, above only 24% of the glade.

![seed 7, close, at the tablet's size](fresh-7-close-tablet.jpg)

Seed 7: [whole](fresh-7.jpg), [close](fresh-7-close.jpg), [whole, tablet](fresh-7-tablet.jpg),
[close, tablet](fresh-7-close-tablet.jpg). Seed 8: [whole](fresh-8.jpg), [close](fresh-8-close.jpg),
[whole, tablet](fresh-8-tablet.jpg), [close, tablet](fresh-8-close-tablet.jpg).

Observation for Mick's look: from the game's high camera the rise shows mostly by the shade on its flank, as a
three-tap hill does. It reads as a soft knoll, not a strong hump. A steeper rise (reach 2.2 cells, not 2.6) showed a
little better, but her water hole on the rise's flank then drained. That broke the rabbits' arrival and sleep tests,
which dig her hole there, so the gentler rise stands.
