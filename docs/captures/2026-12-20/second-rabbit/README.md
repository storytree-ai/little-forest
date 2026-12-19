# The second rabbit after rain (increment_abea1f9c6697)

`node packages/tablet/capture-round-three.ts` re-run on this branch: the same seeded session (seed 7) as
[`../session`](../session/checks.txt), on the desktop (1280x800) and at the tablet's size (1280x800 CSS at 1.5,
touch, CPU 4x). She greens three spots by the stream, digs one hole and taps rain once.

- Before (main at `e4f7695`): rabbits came at 4 s, 83 s and 203 s.
- Now: one rabbit at 4 s, and no second over the whole fifteen minutes, in both browsers
  (`no second within five minutes of the first (4 s, never s)` in [`checks.txt`](checks.txt)).
  [Lush, one rabbit](desktop-12-lush.jpg) ([tablet](tablet-12-lush.jpg));
  [eight minutes on, still one, with its burrow](desktop-17-dry-8min-more.jpg) ([tablet](tablet-17-dry-8min-more.jpg)).
- A second still comes once she greens much more of the glade with water: the rabbits' tests
  (`packages/animals/src/rabbits.test.ts`) play this session, then eight more greenings and rain, and a second comes.

Two other checks fail in this run, in both browsers. Neither is about when rabbits come:
- `6 minutes after the rain, rain water still stands`: the rain dries in minutes, the shortfall already queued as
  increment_aaab1dd8297e. On main it passed only because its first reading fell at 5.4 minutes, while the pools were
  still drying. A lone rabbit takes longer to graze in sight, so the reading now falls at 6.0 minutes.
- `the grass it ate is dirt again (0.99 → 0.35)`: one rabbit alone leaves its cell at ground 0.35, short of the
  check's 0.3. On main, other rabbits grazed it lower. This is queued as increment_9245b83560b6.
