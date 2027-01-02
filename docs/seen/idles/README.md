# What she does left alone, seen, 2027-01-03

First taken for increment_8e477ad1b282 (ADR-0047 D2), and again on the graphics card for increment_678dde5b41fa, from `node packages/tablet/seen-idles.ts docs/seen/idles`, on seed 7 at 1280x800, at her tablet's
size (`-tablet`) and three times nearer (`-close`). The game is run on frame by frame from the moment she begins each. The first two of
each are cut from the screen at its own size. In every one a real tap, a click or a touch, then ends it at once, and she sets off
a moment later. Each strip is checked to show her at that one thing all through, never in her dance.

| when | strip | what it shows |
|---|---|---|
| after her first dance, some 14 s after she stops | [looks about](idle-1-looks-about.jpg), [tablet](idle-1-looks-about-tablet.jpg), [close](idle-1-looks-about-close.jpg) | she sways and looks far to either side, once with a hand up to her eyes |
| 2 s after she stops, nothing near | [plays](idle-2-plays.jpg), [tablet](idle-2-plays-tablet.jpg), [close](idle-2-plays-close.jpg) | she hops from foot to foot, her arms out |
| a flower beside her | [smells it](idle-3-smells-a-flower.jpg), [tablet](idle-3-smells-a-flower-tablet.jpg), [close](idle-3-smells-a-flower-close.jpg) | she bends down to it and breathes it in |
| water beside her | [trails her fingers](idle-4-trails-her-fingers.jpg), [tablet](idle-4-trails-her-fingers-tablet.jpg), [close](idle-4-trails-her-fingers-close.jpg) | on the bank a tap on the river left her on, she crouches and reaches down to the water's edge, to and fro |
| a rabbit beside her | [holds out a hand](idle-5-holds-out-a-hand.jpg), [tablet](idle-5-holds-out-a-hand-tablet.jpg), [close](idle-5-holds-out-a-hand-close.jpg) | she crouches and holds a hand out low to it; if it goes, her hand comes down |
| after some 38 s | [sits down](idle-6-sits-down.jpg), [tablet](idle-6-sits-down-tablet.jpg), [close](idle-6-sits-down-close.jpg) | she sits in the grass, the rabbits that trust her round her |
| sitting | [a butterfly comes](idle-7-a-butterfly-comes.jpg), [tablet](idle-7-a-butterfly-comes-tablet.jpg), [close](idle-7-a-butterfly-comes-close.jpg) | she holds a hand out and a butterfly from the flowers near by lands on it |
| after some 62 s | [lies down](idle-8-lies-down.jpg), [tablet](idle-8-lies-down-tablet.jpg), [close](idle-8-lies-down-close.jpg) | she turns over onto her tummy, her chin on her hands, her feet kicking; later she sits up again |
| | [the whole screen](idle-screen.jpg), [tablet](idle-screen-tablet.jpg) | as she sits |

With several things near she turns from one to another. The butterfly is one of the forest's own, so none comes where no flowers have
brought any; only how it is drawn changes, and it flies back to its flower.

**To tune:** when each comes and how long it lasts is at the top of `packages/hands/src/idles.ts`; how near a thing must be, in
`packages/tablet/src/around-her.ts`; the poses are `IDLES` in `packages/look-and-sound/src/spirit-puppet.ts`.
The frame cost is in [docs/perf](../../perf/README.md).
