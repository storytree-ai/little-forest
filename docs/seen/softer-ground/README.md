# The desert and the dry ground, softer, 2026-12-30

For increment_31055f148b16 (ADR-0051 D8). Mick: "we have quite harsh textures for desert, and like like you know cracks in the
ground". "Before" is main at ef2196c. All but the close ones are `node packages/tablet/seen-desert.ts <out dir>`, seed 7, at 1280x800
and at her tablet's size; the close ones are `seen-cracks.ts`.

| | before | after |
| --- | --- | --- |
| grass | [1280x800](before/1-green.jpg), [tablet](before/1-green-tablet.jpg) | [1280x800](after/1-green.jpg), [tablet](after/1-green-tablet.jpg) |
| the warning: drying ground | [1280x800](before/2-warning.jpg), [tablet](before/2-warning-tablet.jpg) | [1280x800](after/2-warning.jpg), [tablet](after/2-warning-tablet.jpg) |
| dried, its first sand in | [1280x800](before/3-cracked.jpg), [tablet](before/3-cracked-tablet.jpg) | [1280x800](after/3-cracked.jpg), [tablet](after/3-cracked-tablet.jpg) |
| desert | [1280x800](before/4-desert.jpg), [tablet](before/4-desert-tablet.jpg) | [1280x800](after/4-desert.jpg), [tablet](after/4-desert-tablet.jpg) |
| dried, close up | [close](before/close.jpg) | [close](after/close.jpg) |

- **Cracks are faint creases.** The plainest is a quarter darker than its earth, where they were dark brown lines; most are fainter, and
  they fade in and out over the land. The hairlines within the plates are gone, and the plates are nearly one shade.
- **Dried ground is nearer the sand's colour**, and the sand comes in over it with a wide, soft edge.
- **The sand is paler**, its hard stripes now faint swells that fade in and out.
- **Unchanged:** green grass, the straw and brown of the warning, and every rule for when ground dries, cracks, turns to desert and mends.
  Mountains and the riverbed are drawn as they were.

## The frame budget

The shader reads the same pictures as before and does a little less with them. The budget itself could not be measured this day: the box's graphics
driver no longer matched its library, so Chrome drew in software (llvmpipe), and `perf.ts` missed the budget on main and on this change
alike (standing p95 383 and 233 ms on main, 300 and 150 on this; load 20 to 42). So one frame was timed to its end in software, main and this
change turn about in the same held land, 32 frames each, by a throwaway script:

| ms a frame | lowest | p10 | p50 |
|---|---|---|---|
| desert, main | 102.6 | 111.5 | 209.2 |
| desert, this change | 107.3 | 116.3 | 222.4 |
| green, main | 157.5 | 159.2 | 171.2 |
| green, this change | 149.3 | 157.1 | 172.9 |

No difference beyond the box's noise. On 2 January 2027 the budget was measured on the card, and holds: [docs/perf](../../perf/README.md).
