# A slow day and night, seen, 2026-12-25

increment_04859be820b8 (ADR-0044 D2, D6; ADR-0048 D1), from `node packages/tablet/seen-day.ts docs/seen/day`, on seed 7 at
1280x800 and at her tablet's size (`-tablet`). Every check passed. Taken on the change's own branch, cut from main at
38dd66c. Each sheet is the same place in the morning, at noon, dusk, night and dawn, dry above and raining below.

| sheet | what it shows |
|---|---|
| [healthy](day-healthy.jpg), [tablet](day-healthy-tablet.jpg) | clear by day, golden at dusk, bright blue with a moon and stars at night, rosy at dawn; the hour still shows, fainter, through the rain |
| [wobbling](day-wobbling.jpg), [tablet](day-wobbling-tablet.jpg) | in a drought: the hours' colours all but gone, a moon and no stars, the emblem tree straw |
| [collapsed](day-collapsed.jpg), [tablet](day-collapsed-tablet.jpg) | ashen, the same at every hour |

Each night is here whole too, dry and raining: [healthy](day-healthy-dry-night.jpg), [healthy in rain](day-healthy-rain-night.jpg),
[wobbling](day-wobbling-dry-night.jpg), [collapsed](day-collapsed-dry-night.jpg), and their `-tablet` and `-rain` fellows.

The cycle is nearly ten minutes: 370 s of day, 190 s of dusk, 4 s of night, 20 s of dawn (`packages/meadow/src/day.ts`). On the
screen a healthy night is three quarters as bright as noon. The frame budget is in [docs/perf](../../perf/README.md).

## The night much shorter, 2027-01-01

increment_6b381b13399d: Mick found the night "felt like waiting" (voice.note_f3dde8704999). The pictures here and in [home](../home/README.md) and
[rabbit-night](../rabbit-night/README.md) were taken again after it. Counted from the game's own clock, light and home event, stepped 20 times a second; her
going home was timed from 2, 8 and 20 cells off, with a bed, a roof and a house. A stopgap: look at it again once more happens at night.

| | before | after |
|---|---|---|
| the dark, from its first falling to its lifting | 50 s | 22 s |
| her taps do nothing (going home, asleep, getting up) | 26 to 27 s | 16 to 17 s |
| of that, asleep | 16 to 19 s | 6 to 9 s |
| her taps do nothing, the one rainy night the leaf comes | 27 s | 18 to 21 s |
| day, dusk, full night, dawn | 370, 190, 10, 30 s | 370, 190, 4, 20 s |
| dark begins before night, and lifts after it | 28.5 s, 12 s | 12 s, 6 s |
| she sets off home before night | 11 s | 7.75 s |
| the leaf comes over her, and at least stays | 8 s, 4 s | 6 s, 3.2 s |
