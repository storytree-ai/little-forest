# Where she stands still the ground greens, 2026-12-26

For increment_52573c7134f6 (ADR-0046 D4). Mick said: "take away greening, instead where ever she walks and stays still gets
seeded and greens to the first stage, she adds water to make it perm or it needs to be a non desert space else as soon as she
moves away the grass fades away" (voice.note_38122e9c096f).

Captured on its branch, the built game played on the box (Chrome headless through ANGLE) on seed 7, by
`node packages/tablet/seen-standing.ts docs/seen/standing`, at 1280x800 on a desktop (the mouse) and at her tablet's size
(1920x1200 pixels, 1.5 device pixel ratio, touch). Every check it makes passed in both.

| what the increment asks | desktop 1280x800 | tablet's size |
|---|---|---|
| no greening control and no action panel: the weather's switch is the only one | [start](standing-1-start.jpg) | [start](standing-1-start-tablet.jpg) |
| where she stops she dances, and green spreads outward from her, wider with her stay, up to a limit | [spreading](standing-spread.png), [dancing](standing-2-dancing.jpg), [widest](standing-3-widest.jpg) | [spreading](standing-spread-tablet.png), [dancing](standing-2-dancing-tablet.jpg), [widest](standing-3-widest-tablet.jpg) |
| a tap on a plant walks her there and she greens where she stands | [by a flower](standing-4-by-a-flower.jpg) | [by a flower](standing-4-by-a-flower-tablet.jpg) |
| on desert it stands while she does, and once she leaves yellows and thins, gone by 30 seconds, never at once | [standing](standing-5-on-desert.jpg), [fading](standing-fading.png) | [standing](standing-5-on-desert-tablet.jpg), [fading](standing-fading-tablet.png) |
| rained on, it lasts, and rain takes it on to flowers | [kept](standing-kept.png), [after the rain](standing-6-rained-on.jpg) | [kept](standing-kept-tablet.png), [after the rain](standing-6-rained-on-tablet.jpg) |

How it is tuned (`packages/meadow/src/meadow.ts`, `packages/hands/src/play.ts`): she stands 0.6 seconds before she dances, so
tapping on and on greens nothing. The green reaches 1.8 cells from her at once and 4.5 after 18 seconds. Its ground is 0.94,
just short of the 0.95 at which flowers and bushes come up, so nothing more grows till water greens it further. On desert it
goes over 25 seconds, only yellowing for the first six. A forest just opened greens nothing till she has walked.

Rabbits count the ground she has stood over, each cell once in a forest and twelve of them to a greening, not her stops, so
stopping again and again on one spot brings no more of them.

It replaces `seen-actions.ts`, which pictured the action panel; its pictures stay in `docs/seen/actions` and
`docs/seen/walk-and-green`.
