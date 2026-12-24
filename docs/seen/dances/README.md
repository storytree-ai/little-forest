# Every power is a dance, and rain falls only near her, 2026-12-23

The rain near her was replaced by one switch for the whole map (`docs/seen/weather-switch`), and she no longer digs or raises;
`seen-dances.ts` now draws only `dances-frames.png`, taken again then. The other pictures are as it was.

increment_8bde55b19cc0 (ADR-0040 D2, ADR-0041 D4), from `node packages/tablet/seen-dances.ts docs/seen/dances`: a forest
on a fixed seed at 1280x800, played by touch in headless Chrome on the box. Every check passed. It replaces
`seen-weather.ts`, whose rain fell on the whole forest (its pictures stay in `docs/seen/weather`).

- [the four dances, half of each](dances-frames.png), a row a dance: green twirls with her arms out, dig stamps one foot
  then the other, raise crouches and leaps higher and higher, rain sways with her arms up to one side and the other. The
  power works on the dance's beats: the ground greens in the first row as she dances.
- [a clear sky](dances-clear.png), then [her rain](dances-raining.png): rain, cloud and grey light round her, and the rest
  of the forest in its sun. 79% of the picture's points changed near her, 0.0% on the far side.
- [the sun back out where it rained](dances-sun-after-rain.png), with a pool in the low ground nearby.
- [a dip she lowered, dry](dances-dip-dry.png), and [filled by one rain dance beside it](dances-dip-filled.png).

How big "near her" is, by eye: whole out to 3.5 cells, fading out at 5, so ten cells across on a screen that shows 22 and
land that is 48. Rain falls four times as fast on a cell as it did when it fell everywhere (0.032 deep a dance), since far
less land drains into each hollow: one dance leaves at most a few small pools, and a dozen in one place flood nothing.
