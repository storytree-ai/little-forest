# Rain floods slowly, and the sun is the default weather, 2026-12-23

How the rain was then; it is one switch for the whole map now: `docs/seen/weather-switch`.

increment_2eae673d0cdb (ADR-0040, ADR-0041), from `node packages/tablet/seen-weather.ts docs/seen/weather`: a forest on
a fixed seed at 1280x800, played by tapping the rain control, the only weather control there is.

| moment | picture |
| --- | --- |
| a clear sky, one rain picture in the corner | [clear](weather-clear.png) |
| rain falling | [raining](weather-raining.png) |
| one spell over: small pools, and the sun comes out by itself | [sun after rain](weather-sun-after-rain.png) |
| greening in the rain | [greening](weather-greening-in-rain.png) |
| five spells of rain kept up | [five spells](weather-five-spells.png) |
| fourteen spells: the low ground floods | [flooded](weather-flooded.png) |
| nothing done, a minute later: the flood has drawn back | [a minute on](weather-a-minute-on.png) |
| and five minutes later: pools, and the stream in its bed | [five minutes on](weather-five-minutes-on.png) |

Cells under water off the stream, as a share of the 2304 (cells deeper than 0.3 in brackets), seed 1; seed 7 is within a
few points of it at every reading:

| rain spells | main before: as the rain stops | 1 min | 5 min | 10 min | now: as the rain stops | 1 min | 5 min | 10 min |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| 1 | 14% (0) | 14% | 12% | 8% | 4% (0) | 5% | 4% | 3% |
| 3 | 34% (37) | 30% | 28% | 24% | 13% (0) | 13% | 8% | 6% |
| 5 | 47% (188) | 45% | 34% | 29% | 19% (0) | 18% | 10% | 7% |
| 10 | 71% (699) | 70% | 51% | 34% | 32% (65) | 25% | 12% | 7% |
| 20 | 95% (1595) | 95% | 88% | 73% | 51% (274) | 35% | 13% | 8% |

One spell's pools: 1% of the land still under water at 15 minutes, none at 20 (before: 5% and 2%).
