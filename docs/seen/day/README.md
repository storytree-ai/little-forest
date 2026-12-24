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

The cycle is ten minutes: 370 s of day, 190 s of dusk, 10 s of night, 30 s of dawn (`packages/meadow/src/day.ts`). On the
screen a healthy night is three quarters as bright as noon. The frame budget is in [docs/perf](../../perf/README.md).
