# Green grows from dirt, 2026-12-20

For increment_ba5688e32246 (ADR-0038 D3): Mick said "maybe we have more dirt and less grass", "when you first make an
area ... you just make it green ... then naturally plants start growing out of an area, when it starts ... getting
enough lushness", "the more grass you have, the more grass will grow", and "you can only plant flowers where it's
green".

Captured on its branch, built and played on the box (Chrome headless through ANGLE), on seed 7 with the meadow held and
moved on by the picture check, by `node packages/tablet/seen-green.ts docs/seen/green`, at 1280x800 on a desktop (1x,
the mouse) and at her tablet's size (1920x1200 pixels, 1.5 device pixel ratio, touch). Every check it makes passed in
both.

| what the increment asks | desktop 1280x800 | tablet's size |
|---|---|---|
| a fresh forest opens mostly dirt: 1518 of the land's 1764 cells dirt, 156 green (a wet hollow, and a greening's worth where she starts) | [fresh](green-1-fresh.jpg) | [fresh](green-1-fresh-tablet.jpg) |
| the panel's green picture greens: three taps beside a little pond on dirt, each with her planting gesture, plant nothing | [greened](green-2-greened.jpg) | [greened](green-2-greened-tablet.jpg) |
| grass spreads from grass where there is water: three minutes on, 59 green cells round the pond became 99 | [three minutes on](green-3-spread.jpg) | [three minutes on](green-3-spread-tablet.jpg) |
| lush green grows long grass and small bushes by itself (13 and 9, no flower, no tree) | [lush](green-4-lush.jpg), [long grass](green-4-long-grass-close.png), [bush](green-4-bush-close.png) | [lush](green-4-lush-tablet.jpg), [long grass](green-4-long-grass-close-tablet.png), [bush](green-4-bush-close-tablet.png) |
| a tree only after much longer, and rarely: two at six minutes, among 14 long grass and 7 bushes (both off this view) | [later](green-5-tree.jpg) | [later](green-5-tree-tablet.jpg) |
| with the flowers picture chosen, a tap on dirt plants nothing (she walks there), a tap on green plants a flower | [on dirt](green-6-flower-on-dirt.jpg), [on green](green-7-flower-on-green.jpg) | [on dirt](green-6-flower-on-dirt-tablet.jpg), [on green](green-7-flower-on-green-tablet.jpg) |

How it is tuned (`packages/meadow/src/meadow.ts`): dirt is ground 0; green is ground 0.8 or more. Ground wetter than
0.7 greens from the green round it at up to 0.1 a second, as much more as its four neighbours are green, fully once its
water is 0.8 (beside her water, or rain kept up); below 0.5 it fades, very slowly, as before. A cell green at 0.95 for
45 seconds grows something now and then (a lush cell's chance is 1 in 600 a second): long grass three times in five,
else a shrub, never within 2.5 cells of another plant; lush for four minutes, one try in seven upgrades a full-grown
shrub of its own into a young tree instead. At most 60 long grass and shrubs and 12 trees at once. Long grass is drawn
in code for now, a clump of deep green blades with three straw seed heads, turned and sized by where it stands.

A forest that opens mostly dirt would read to the forest's health as bare from the start, so its health reads the
glade's grass against the lushest it has been (`packages/meadow/src/health.ts`): the dirt it opens with is no trouble,
and once she has greened it lush, grass lost from there reads as before.

The pond here is the water action's as it stands; the light water and terrain increment (dig, rain into low ground, a
thin stream) replaces it.
