# A lone rabbit grazes its cell back to dirt (increment_9245b83560b6)

`node packages/tablet/capture-round-three.ts` re-run on this branch: the same seeded session (seed 7) as
[`../session`](../session/checks.txt), on the desktop (1280x800) and at the tablet's size (1280x800 CSS at 1.5,
touch, CPU 4x). Three greenings, one hole and one tap of rain bring one rabbit, alone.

- Before (main at `a60dba2`): `the grass it ate is dirt again (the cell's ground 0.99 → 0.35)` failed. The lone rabbit
  munched a cell for at most 12 s and moved on, while the wet green round it spread back in, so it left the cell
  part-green.
- Now: `the grass it ate is dirt again (the cell's ground 0.99 → 0.19)` in both browsers. A rabbit munches a cell for up
  to 18 s, which is long enough to eat it down even with wet green round it. **All checks pass in both browsers**
  ([`checks.txt`](checks.txt)), with no page errors.
  [Grazing](desktop-13-grazing-close.jpg) ([tablet](tablet-13-grazing-close.jpg));
  [grazed to dirt](desktop-14-grazed-to-dirt-close.jpg) ([tablet](tablet-14-grazed-to-dirt-close.jpg)).
- Rabbits eat their patch bare more thoroughly now, so a rabbit with only bare cells within reach looks over the whole
  glade for green. Without this, rabbits left to themselves sat among bare cells while green stood further off.
