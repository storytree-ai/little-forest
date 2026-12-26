# The burrow remade, 2026-12-26

For increment_32dbeaaeebd1 (ADR-0045 D1, D2), made on Claude Opus 5.6. "Before" is main at bf01348.

Captured on the box at 1280x800 and at the tablet's 1.5 device pixel ratio by `node packages/tablet/seen-burrows.ts <out dir>`
(seed 7, where a rabbit would dig; and three burrows round a hill) and `node packages/tablet/seen-burrow-trip.ts <out dir>`
(each strip is every tick in order). The "after" pictures were drawn on the box's GPU (Chrome with `--use-angle=vulkan`).

| | before | after |
| --- | --- | --- |
| where a rabbit digs it, close | [close](before/fresh-7-close.jpg), [tablet](before/fresh-7-close-tablet.jpg) | [close](after/fresh-7-close.jpg), [tablet](after/fresh-7-close-tablet.jpg) |
| in the game | [game](before/fresh-7.jpg), [tablet](before/fresh-7-tablet.jpg) | [game](after/fresh-7.jpg), [tablet](after/fresh-7-tablet.jpg) |
| facing three ways round a hill | [close](before/burrows-close.jpg), [tablet](before/burrows-close-tablet.jpg) | [close](after/burrows-close.jpg), [tablet](after/burrows-close-tablet.jpg) |
| in, from before the mouth | [in](before/trip-mouth-in.jpg), [tablet](before/trip-mouth-in-tablet.jpg) | [in](after/trip-mouth-in.jpg), [tablet](after/trip-mouth-in-tablet.jpg) |
| out again | [out](before/trip-mouth-out.jpg), [tablet](before/trip-mouth-out-tablet.jpg) | [out](after/trip-mouth-out.jpg), [tablet](after/trip-mouth-out-tablet.jpg) |
| in, from behind | [in](before/trip-behind-in.jpg), [tablet](before/trip-behind-in-tablet.jpg) | [in](after/trip-behind-in.jpg), [tablet](after/trip-behind-in-tablet.jpg) |
| out again | [out](before/trip-behind-out.jpg), [tablet](before/trip-behind-out-tablet.jpg) | [out](after/trip-behind-out.jpg), [tablet](after/trip-behind-out-tablet.jpg) |

Both tools' versions, Blender's (the one drawn) on the left: [close](after/burrow-beside-close.png).

- **It is a round hole in the ground**, dug into a low heap of the forest's own dirt, the soil thrown out unevenly round it
  and a ring of damp earth inside its edge. The orange-brown is gone.
- **A rabbit fits it**: the dark is 0.46 cells wide, and the rabbit at its widest under 0.4.
- **She sees into it.** The hole leans back 57 degrees (32 before). Of 100 burrows placed as a rabbit places them, on 25
  forests, none hid its hole from the camera. One dug on the far side of a steep hill still does, as the
  "round a hill" pictures show: that hill is raised by the capture, not by the forest.
- **The way in and out** is increment_f6f65fa3f386's, its mouth moved to this hole (`packages/look-and-sound/src/burrow-trip.ts`);
  the asset's own test holds the two together.
