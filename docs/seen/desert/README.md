# Land left without water turns to desert, seen

Written by `node packages/tablet/seen-desert.ts docs/seen/desert`, at 1280x800 and at her tablet's size (`-tablet`), on
seed 7 (ADR-0040 D3, ADR-0041 D5). She stands eight cells off the end of the stream; the land round her is set green for
the picture, then left. Times are from her last dance there, and drier ground goes sooner than wetter.

| picture | what it shows |
|---|---|
| `desert-1-green` | tended land, grown lush by itself |
| `desert-2-warning` | about nine minutes on: the grass pales and brown spreads; the driest corners crack |
| `desert-3-cracked` | the ground cracks and its plants wilt, but where she danced for one shower at the warning |
| `desert-4-desert` | sand all round; her rained land, a hollow holding water, and the stream's banks stay green |
| `desert-5-in-the-desert` | she walks out into it |
| `desert-6-rained` | one shower turns the sand back to bare earth |
| `desert-7-brought-back` | greened by her taps, it is lush again |
| `desert-8-left-alone` | left another eighteen minutes: desert, but by the stream and round a pond that has only now dried |

The pines, bushes and ferns dry to straw as the ground under each goes to desert, and are green again as it comes back
(`desert-4-desert`, `desert-7-brought-back`). Trunks, logs and stones stay as they are.

## The frame budget

`perf.ts --counts 50:300 --throttle 4`, this change and main turn about, on the box while other work loaded it. The work
per frame follows the box's load, not the change.

| build | load average | standing p95 ms | standing work mean ms | walking p95 ms | walking work mean ms |
|---|---|---|---|---|---|
| main | 21 | 16.8 | 12.2 | 33.4 | 15.5 |
| desert | 18 | 16.8 | 11.3 | 50.0 | 16.6 |
| main | 14 | 16.8 | 10.6 | 33.3 | 11.4 |
| desert | 8 | 16.7 | 7.8 | 16.8 | 9.4 |

An earlier pair, its load not noted: desert 16.7 and 33.3 ms p95 (work 7.3 and 13.1), main 16.7 and 16.8 (7.0 and 7.2).
The meadow's tick itself costs about a tenth more than main's.

The scenery drying with its ground (24 December 2026), measured the same way, main and this change turn about:

| build | load average | standing p95 ms | standing work mean ms | walking p95 ms | walking work mean ms |
|---|---|---|---|---|---|
| main | 25 | 16.8 | 10.2 | 33.4 | 14.3 |
| drying | 18 | 16.7 | 7.7 | 16.8 | 6.6 |
| main | 7 | 16.8 | 7.3 | 16.8 | 8.2 |
| drying | 9 | 16.8 | 3.9 | 16.8 | 6.4 |
