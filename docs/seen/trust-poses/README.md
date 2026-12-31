# The rabbits' trust in their bodies, seen, 2026-12-28

increment_ab8cb47f9c52 (ADR-0047 D4, D5), from `node packages/tablet/seen-trust-poses.ts docs/seen/trust-poses`, on seed 7 at 1280x800,
at her tablet's size (`-tablet`) and three times nearer (`-close`). Three rabbits are set out in a green glade by her, their grass and
water kept by hand; from the second strip on, one of them is young. She stands still, and the game is run on frame by frame from the
moment one begins to show each thing. The first two of each are cut from the screen at its own size, so they are as big as she sees them.

| step | strip | what it shows |
|---|---|---|
| curious | [stands up](pose-1-stands-up.jpg), [tablet](pose-1-stands-up-tablet.jpg), [close](pose-1-stands-up-close.jpg) | on its way to her one stops, and stands up on its back legs, its paws at its chest, to look at her; then it creeps on |
| trusting | [sniffs and rubs](pose-2-sniffs-and-rubs.jpg), [tablet](pose-2-sniffs-and-rubs-tablet.jpg), [close](pose-2-sniffs-and-rubs-close.jpg) | one stretches out and sniffs her, then, ears back, wipes its chin along her from side to side |
| bonded | [leaps](pose-3-leaps.jpg), [tablet](pose-3-leaps-tablet.jpg), [close](pose-3-leaps-close.jpg) | one springs up beside her, twisting in the air with its hind legs kicked out, and lands where it was |
| bonded | [flops](pose-4-flops.jpg), [tablet](pose-4-flops-tablet.jpg), [close](pose-4-flops-close.jpg) | one flops over on its side by her, its belly to the camera, its head up and looking about |
| bonded | [curls up](pose-5-curls-up.jpg), [tablet](pose-5-curls-up-tablet.jpg), [close](pose-5-curls-up-close.jpg) | after its flop or its leaps, one curls up low beside her, its eyes shut, and stays (ADR-0052 D3; the pose it naps in) |
| | [the whole screen](pose-screen.jpg), [tablet](pose-screen-tablet.jpg) | nothing is drawn over any of them |

Who leaps and who flops goes by turns among all that come to her, so neither is any one rabbit's own. A leap begun is always finished,
even when rain or a fox calls the rabbit away in the middle of it. Each does what it came to do, even if their trust grows while it is by her.

**To tune:** how long each lasts is by `SETTLES` in `packages/animals/src/rabbits.ts`; the poses are `stand`, `sniff`, `rub` and `flop`, and
the leap `leapt`, in `packages/look-and-sound/src/rabbit-moves.ts`. The stops as one creeps up are a little longer than before (1.1 s from
0.8 s, and 1 s from 0.6 s), so its standing up is seen. The frame cost is in [docs/perf](../../perf/README.md).
