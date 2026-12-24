# One switch for the whole map's weather, with slow effects, seen

increment_01b50fd2a81a (ADR-0043 D3, D4), from `node packages/tablet/seen-weather.ts docs/seen/weather-switch`, on seed 7 at
1280x800 and at her tablet's size (`-tablet`). The land round her is set green for the picture.

| picture | what it shows |
|---|---|
| `weather-1-sunny` | a forest starts sunny, and the switch shows the sun |
| `weather-2-just-tapped` | the moment she taps it: the switch turns to rain, clouds and rain already coming in |
| `weather-3-raining` | a second on: rain over all of it |
| `weather-4-rained-three-minutes` | three minutes of rain: green all over, pools in the hollows |
| `weather-5-sun-just-tapped` | tapped again: the sun, at once |
| `weather-6-dry-0-min`, `-1-min` | as the rain stops, and a minute on: the land looks the same |
| `weather-6-dry-2-min`, `-3-min`, `-5-min` | paling, more and more; the pools draw in |
| `weather-7-a-long-walk-off` | 60 cells away, where she had never been: the same weather has left its mark |
| `weather-8-rained-ten-minutes` | rain left on for ten minutes: pools, no flood |

The bare earth that grows round the burrow is the rabbits' grazing, not the sun: the same land with no animals has none.

How green the ground is on the screen (green's lead over red, of 255) at 0, 1, 2, 3 and 5 minutes after the rain: 21.4, 20.7,
14.8, 7.0, -5.7. Under water after ten minutes of rain: 23% of the land round her.

## The frame budget

`perf.ts --counts 50:300 --throttle 1,4` on the box, load average 5 to 7; the budget is a p95 of 33.4 ms at 4x.

| at 4x throttle | p95 ms |
|---|---|
| standing | 16.7 |
| walking in the sun | 16.7 |
| walking in the rain | 16.8 |
