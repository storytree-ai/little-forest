# The bees and butterflies grow fond of her, seen, 2026-12-31

increment_46834d356ca7 (ADR-0052 D1 to D3, D5), from `node packages/tablet/seen-bees-fond.ts docs/seen/bees-fond`, on seed 7 at
1280x800, at her tablet's size (`-tablet`) and three times nearer (`-close`). Four bees and four butterflies are set out among flowers
in bloom, and the game is run on a frame at a time; between strips their fondness is set on to the next step.

| strip | what it shows |
|---|---|
| [keep off](bees-fond-1-keep-off.jpg), [tablet](bees-fond-1-keep-off-tablet.jpg), [close](bees-fond-1-keep-off-close.jpg), [the whole screen](bees-fond-screen-1-keep-off.jpg) | they work the flowers further off, and none the ones by her |
| [at ease](bees-fond-2-at-ease.jpg), [tablet](bees-fond-2-at-ease-tablet.jpg), [close](bees-fond-2-at-ease-close.jpg) | they are at the flowers close by her |
| [a bee circles](bees-fond-3-bee-circles.jpg), [tablet](bees-fond-3-bee-circles-tablet.jpg), [close](bees-fond-3-bee-circles-close.jpg) | one flies round her, quick and close, and goes back |
| [a bee settles](bees-fond-4-bee-settles.jpg), [tablet](bees-fond-4-bee-settles-tablet.jpg), [close](bees-fond-4-bee-settles-close.jpg), [the whole screen](bees-fond-screen-4-bee-settles.jpg) | one sits on her hair, till she walks |
| [a butterfly circles](bees-fond-5-butterfly-circles.jpg), [tablet](bees-fond-5-butterfly-circles-tablet.jpg), [close](bees-fond-5-butterfly-circles-close.jpg) | wider and slower than a bee |
| [on her hand](bees-fond-6-butterfly-on-her-hand.jpg), [tablet](bees-fond-6-butterfly-on-her-hand-tablet.jpg), [close](bees-fond-6-butterfly-on-her-hand-close.jpg), [the whole screen](bees-fond-screen-6-butterfly-on-her-hand.jpg) | only now does one come to her hand as she sits |

Left alone, the minute each step began, from `pnpm balance "bees and butterflies grow fond of her"` on seeds 1, 2 and 7:

| | at ease | circles her | settles on her |
|---|---|---|---|
| bees | 7, 8, 9 | 15, 18, 17 | 25, 28, 26 |
| butterflies | 11, 10, 10 | 22, 21, 18 | 34, 33, 31 |

**To tune** is one table, `FOND_STEPS` in `packages/animals/src/bees.ts`.
