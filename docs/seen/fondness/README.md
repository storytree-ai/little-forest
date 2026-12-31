# How slowly the rabbits warm to her, played through, 2026-12-31

increment_1e1de832e60b (ADR-0052 D1 to D3). Mick said: "suddenly the rabbits started cuddling up to her. Way too fast"
(voice.note_08d0ed91acdf). The built game on seed 7, opened as she opens it, all desert, its clock run by
`node packages/tablet/seen-fondness.ts docs/seen/fondness`, at 1280x800 and at her tablet's size (1.5 device pixel ratio, touch).

Left alone, the minute each step was first seen, from the end of the opening:

| | bolts | watches from a distance | grazes near, no notice | hops closer | sniffs her | curls up beside her |
|---|---|---|---|---|---|---|
| [desktop](fondness-alone.jpg) | 0.6 | 3.6 | 9.8 | 19.6 | 26.0 | 32.4 |
| [tablet](fondness-alone-tablet.jpg) | 0.6 | 3.5 | 11.3 | 19.5 | 26.2 | 33.2 |

What she does left alone is partly chance, so no two plays are the same: the minutes move by a few.

Tapping: left alone till two rabbits were about her, then a tap every four seconds for twelve minutes, sending her on among them.
They grew no fonder of her: [desktop](fondness-taps.jpg) 74.9 s before and after, a rabbit near her for 393 s of it;
[tablet](fondness-taps-tablet.jpg) 62.3 s before and after, 298 s. A forest tapped so from its very beginning drew no rabbit in
twenty minutes: it is her standing and dancing that greens the ground.

**To tune:** `from` in `TRUST_STEPS` (`packages/animals/src/rabbits.ts`), in seconds of idling near them, of which a forest left alone
gives some 35 a minute; and `IDLES_AFTER` in `packages/animals/src/fondness.ts`, how long after a tap's walk she idles again (8 s).
Fondness itself is in that file, for any kind of animal to use.
