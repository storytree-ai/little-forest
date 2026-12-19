# A tap walks her by default; a right-hand picture panel picks her action; planting is a planting animation, 2026-12-20

For increment_d064fadd774f (ADR-0038 D2): Mick said "clicking around and having it always plant something whenever
you click isn't great. I think it should just move her around ... some sort of toggle option for what she does on
click ... on the right hand side", and that the squat "doesn't seem right. I would have thought we'd do like a
planting animation".

Captured on its branch, built and played on the box (Chrome headless through ANGLE), on seed 7 with the meadow held, by
`node packages/tablet/seen-actions.ts docs/seen/actions`, at 1280x800 on a desktop (1x, the mouse) and at her tablet's
size (1920x1200 pixels, 1.5 device pixel ratio, touch). Every check it makes passed in both.

| what the increment asks | desktop 1280x800 | tablet's size |
|---|---|---|
| the right-hand panel, walk and plant (and water, until dig replaces it), walk lit at the start | [start](actions-1-start.jpg), [panel](actions-panel-walk.png) | [start](actions-1-start-tablet.jpg), [panel](actions-panel-walk-tablet.png) |
| a tap with nothing chosen moves her and plants nothing (no greening, no water either) | [walking](actions-2-walking.jpg), [arrived](actions-3-walked.jpg) | [walking](actions-2-walking-tablet.jpg), [arrived](actions-3-walked-tablet.jpg) |
| the plant picture chooses plant, lit | [panel](actions-panel-plant.png) | [panel](actions-panel-plant-tablet.png) |
| a tap with plant chosen plays the planting animation, not a squat: kneel, dig, scoop, pat, then the sprout | [frames](actions-planting-frames.png), [whole screen, digging](actions-4-planting.jpg), [planted](actions-5-planted.jpg) | [frames](actions-planting-frames-tablet.png), [whole screen, digging](actions-4-planting-tablet.jpg), [planted](actions-5-planted-tablet.jpg) |

Plant stays chosen: a second tap planted again without choosing it again. The planting frames are four new states of
the spirit's asset (both tools, `pnpm art make forest-spirit`), drawn side on, kneeling, in her one flat shade; the
old squat, her standing pose bowed and squashed, is [docs/seen/planting](../planting/planting-2-kneeling-close.png).
The frames are held by stepping the spirit's clock exactly while the drawing is frozen: on a real screen the gesture
runs 1.2 s, each frame about a tenth to a sixth of a second.
