# The first rabbit to trust her, 2026-12-28

For increment_84c5c5ddcfd2 (ADR-0047 D3 to D5). Captured on its branch, the built game played on the box (Chrome headless) by
`node packages/tablet/seen-first-trust.ts docs/seen/first-trust`, at 1280x800 on a desktop (the mouse) and at her tablet's size
(1920x1200 pixels, 1.5 device pixel ratio, touch), on seed 7. Five rabbits are set out round her in a green glade, their grass and
water kept by hand. Every check it makes passed in all four ([checks](checks.txt)).

| she is | the event, every half second | the whole screen |
|---|---|---|
| standing | [desktop](first-trust-standing.jpg), [tablet](first-trust-standing-tablet.jpg) | [desktop](first-trust-standing-screen.jpg), [tablet](first-trust-standing-tablet-screen.jpg) |
| sitting in the grass | [desktop](first-trust-sitting.jpg), [tablet](first-trust-sitting-tablet.jpg) | [desktop](first-trust-sitting-screen.jpg), [tablet](first-trust-sitting-tablet-screen.jpg) |

The bars close in and the camera comes nearer; she holds out a hand, crouching, or stays sitting if she sat; the rabbit comes the last of the
way, sniffs her and rubs its chin on her; the bars open, the camera goes back, and she walks again, some seven seconds after it began.

Changed on looking: a rabbit coming from behind her was hidden by her, so in the event it comes round to her side on the screen.

It begins the first time a rabbit comes right up to her, once they trust her that far (800 s of her idling near them since ADR-0052 D3), and is
seen whole once in a forest. A fox or bedtime calling the rabbit away ends it early, and then the next to come is the first. It does not
begin in the last moments before she goes home.

**To tune:** the numbers at the top of `packages/tablet/src/trust-event.ts`.
