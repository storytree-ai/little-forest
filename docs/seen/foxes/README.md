# Foxes, and the first fox's scene, 2026-12-29

For increment_6ed071776438 (ADR-0046 D6 and D7, ADR-0047 D3), captured again on the branch of increment_c7dd11a0337a, the built game played on the box (Chrome
headless) on seed 7, by `node packages/tablet/seen-foxes.ts docs/seen/foxes`, at 1280x800 on a desktop (the mouse) and at her
tablet's size (1920x1200 pixels, 1.5 device pixel ratio, touch). Every check it makes passed in both ([checks](checks.txt)).

| what is seen | desktop 1280x800 | tablet's size |
|---|---|---|
| the scene opens: the camera comes over and nearer, the bars close in, and the rabbits sit up and stare | [warning](foxes-01-warning.jpg) | [warning](foxes-01-warning-tablet.jpg) |
| the hunt: the rabbits bolt for cover, and one freezes, staring | [hunt](foxes-02-hunt.jpg), [pounce](foxes-03-pounce.jpg) | [hunt](foxes-02-hunt-tablet.jpg), [pounce](foxes-03-pounce-tablet.jpg) |
| caught, still, no blood; she is upset, and runs after it | [caught](foxes-04-caught.jpg), [chase](foxes-05-chase.jpg) | [caught](foxes-04-caught-tablet.jpg), [chase](foxes-05-chase-tablet.jpg) |
| it drops the rabbit before its den; she looks at it, and at the hungry cubs | [dropped](foxes-06-dropped.jpg), [the rabbit](foxes-07-looks-at-the-rabbit.jpg), [the cubs](foxes-08-looks-at-the-cubs.jpg) | [dropped](foxes-06-dropped-tablet.jpg), [the rabbit](foxes-07-looks-at-the-rabbit-tablet.jpg), [the cubs](foxes-08-looks-at-the-cubs-tablet.jpg) |
| the forest waits for a tap: given at the tap on the desktop, and with none, after a while, on the tablet | [asking](foxes-09-asking.jpg), [giving](foxes-10-giving.jpg) | [asking](foxes-09-asking-tablet.jpg), [giving](foxes-10-giving-tablet.jpg) |
| the cubs carry it in, their mother looks back, and the other rabbits are safe | [carried in](foxes-11-carried-in.jpg), [looks back](foxes-12-looks-back.jpg), [the others](foxes-13-the-others.jpg) | [carried in](foxes-11-carried-in-tablet.jpg), [looks back](foxes-12-looks-back-tablet.jpg), [the others](foxes-13-the-others-tablet.jpg) |
| her walking is hers again | [after](foxes-14-hers-again.jpg) | [after](foxes-14-hers-again-tablet.jpg) |
| a later hunt has no scene: they warn, reach cover, and the fox goes without | [warning](foxes-15-later-warning.jpg), [hunt](foxes-16-later-hunt.jpg), [end](foxes-17-later-end.jpg) | [warning](foxes-15-later-warning-tablet.jpg), [hunt](foxes-16-later-hunt-tablet.jpg), [end](foxes-17-later-end-tablet.jpg) |
| and one that ends in a catch, seen plainly | [catch](foxes-18-later-catch.jpg) | [catch](foxes-18-later-catch-tablet.jpg) |

Since 2027-01-03 (increment_be01c568d64e) the check stands her 8 cells to one side of the rabbit a later hunt is for: no fox hunts within 5 cells of her
(contract 4.10), and she used to stand among the rabbits. The pictures here are from before that.

Changed on looking: the camera comes nearer (from play's distance the caught rabbit was too small to read), the rabbit put down lies
aslant and stretched out (side-on it looked to be crouching), and the sun that comes out after rain stays out of an event's picture.

How it is tuned (`packages/animals/src/foxes.ts`): a family comes once 7 rabbits have lived near by for 15 seconds, and leaves when 4
or fewer are left there; a fox is hungry 5 minutes after it last ate; the rabbits warn for at least 2.5 seconds before it runs; with
no tap the spirit gives the rabbit after 12 seconds. The first scene takes any grown rabbit near her, cover or not, and it freezes. In a later
hunt the rabbit may freeze too: never in the first hunt since the fox last ate, and 0.2 more likely with each that caught nothing. In two unplayed forests of 40 minutes each, rabbits rose and fell and were never
wiped out (`foxes-long.test.ts`).
