# The game's loading on a patchy connection

`node packages/tablet/seen-loading.ts docs/seen/loading after` opens the built game in Chrome at the tablet's size, from a
server that goes wrong on purpose: one file (a picture, a depth picture, the ground, a model, the script) refused, answered
with an error, cut off, stalled, silent, or answered with a hotspot's own page, once each; then the whole connection dropped for 20
seconds; then a slow one (2 Mbps, 300 ms), whole and with one file in twelve going wrong.

- [Before](loading-before.json) (main at cd4a3d3): 30 of the 33 cases that go wrong or are slow stay green for good. Only a
  slow connection that loses nothing, and a refusal Chrome itself asks again after, open.
- [After](loading-after.json): every case opens, without a reload.

An ordinary load, before and after by turns, median time to the forest: 2.38 s and 2.32 s over 48 Mbps with 60 ms of delay
(10 each); 1.43 s and 1.47 s with no delay at all (18 each, on a busy computer).
