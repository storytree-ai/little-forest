# Rain water dries really, really slowly (increment_aaab1dd8297e)

Mick (voice.note_07a3646ccda7): "I think we make the drying up really really slow. Um, so that you know the idea is you
just want to make it rain every once in a while." Her hole now dries at `HOLE_DRY` 1/1200 a second, not 1/300, so a
full hole holds water for some seventeen minutes. A pool now loses a cell every six minutes (`POOL_DRY` 1/360 a second, not
1/120), so one spell's pools last some sixteen. Both are in `packages/meadow/src/water.ts`. Her sun still dries them
three times as fast.

`node packages/tablet/capture-round-three.ts` re-run on this branch: the same seeded session (seed 7) as
[`../session`](../session/checks.txt), on the desktop (1280x800) and at the tablet's size (1280x800 CSS at 1.5,
touch, CPU 4x). She greens three spots by the stream, digs one hole and taps rain once (one 8 s spell). The dry spell
now runs twelve minutes, not ten, so that its last readings fall past fifteen minutes after the rain. A new check holds
the water to that.

- Before (main at `e4f7695`, [`../session`](../session/checks.txt)): the pools (16 → 47 open-water cells) were down
  to 26 at five minutes and gone by six, and her hole dried 5.4 minutes after the rain stopped.
- Now, in both browsers: open-water cells 37 at 6 minutes, 27 at 11 to 16 minutes and 17 at 17 minutes, against the
  stream's 16. Her hole was still wet at the last reading, 16.9 minutes after the rain
  (`16 minutes after the rain, her hole and the pools still hold water` in [`checks.txt`](checks.txt)). The water
  stays thin: 47 cells at most, of 2304.
  - [Just after the rain](desktop-09-rain-filled.jpg) ([tablet](tablet-09-rain-filled.jpg)).
  - [Sixteen minutes on, the hole (top middle) and a pool (bottom) still wet](desktop-18-dry-11min-more.jpg)
    ([tablet](tablet-18-dry-11min-more.jpg)).
  - [Her hole, close, sixteen minutes on](desktop-19-hole-still-wet.jpg) ([tablet](tablet-19-hole-still-wet.jpg)).
- The rabbits, judged with this (increment_abea1f9c6697): still one rabbit, at 4 s, and no second over the whole
  seventeen minutes, though the water stays.

One check fails in both browsers, as it did on main since the second rabbit's change: `the grass it ate is dirt again
(0.99 → 0.35)`, already queued as increment_9245b83560b6. It is not about water.
