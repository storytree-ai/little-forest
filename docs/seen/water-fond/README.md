# The frogs, the fish and the herons grow fond of her, seen, 2026-12-31

increment_a70ffffcb89e (ADR-0052 D1 to D3, D5; contract 5.1), from `node packages/tablet/seen-water-fond.ts docs/seen/water-fond`, on
seed 7 at 1280x800, at her tablet's size (`-tablet`) and three times nearer (`-close`). She is by a slow bend of the river that has lasted; frogs
and fish are set out in it, and the game is run on a frame at a time; between strips their fondness is set on to the next step.

| strip | what it shows |
|---|---|
| [frogs dive, fish dart](water-fond-1-frogs-dive-fish-dart.jpg), [tablet](water-fond-1-frogs-dive-fish-dart-tablet.jpg), [close](water-fond-1-frogs-dive-fish-dart-close.jpg), [the whole screen](water-fond-screen-1-frogs-dive-fish-dart.jpg) | as she steps up to the bank the frogs near it leap in and are gone under, and the fish are off |
| [they stay](water-fond-2-they-stay.jpg), [tablet](water-fond-2-they-stay-tablet.jpg), [close](water-fond-2-they-stay-close.jpg) | she comes again, and nobody minds |
| [a frog comes out](water-fond-3-frog-comes-out.jpg), [tablet](water-fond-3-frog-comes-out-tablet.jpg), [close](water-fond-3-frog-comes-out-close.jpg), [the whole screen](water-fond-screen-3-frog-beside-her.jpg) | one hops out of the water and sits beside her |
| [the fish gather](water-fond-4-fish-gather.jpg), [tablet](water-fond-4-fish-gather-tablet.jpg), [close](water-fond-4-fish-gather-close.jpg), [the whole screen](water-fond-screen-4-fish-gather.jpg) | they come to the water by her |
| [a heron flies off](water-fond-5-heron-flies-off.jpg), [tablet](water-fond-5-heron-flies-off-tablet.jpg), [close](water-fond-5-heron-flies-off-close.jpg), [the whole screen](water-fond-screen-5-heron-flies-off.jpg) | it takes off as she comes, and comes down well away from her |
| [it stands its ground](water-fond-6-heron-stands.jpg), [tablet](water-fond-6-heron-stands-tablet.jpg), [close](water-fond-6-heron-stands-close.jpg) | she comes right up to it, and it stays |
| [it fishes near her](water-fond-7-heron-near-her.jpg), [tablet](water-fond-7-heron-near-her-tablet.jpg), [close](water-fond-7-heron-near-her-close.jpg), [the whole screen](water-fond-screen-7-heron-near-her.jpg) | it comes down near where she stands |

The minute each step began, from `pnpm balance "frogs, fish and herons grow fond of her"` on seeds 1, 2 and 7. She is tapped back to the river
every five minutes and the rain is held on for a minute and a half in every five; the first sixteen minutes, before the count, she is left alone.

| | used to her | comes to her |
|---|---|---|
| frogs | 8, 6, 12 | 15, 11, 18 |
| fish | 1, 12, 10 | 10, 17, 15 |
| herons | 19, 18, 18 | 19, 38, 19 |

Left alone with no tap and no rain held she is seldom by the water, and there are few fish in it, so they grow fond of her more slowly or not at all.

**To tune** are three small tables: `FROG_FOND_STEPS`, `FISH_FOND_STEPS` and `HERON_FOND_STEPS`, in `frogs.ts`, `fish.ts` and `herons.ts` of `packages/animals/src`.
