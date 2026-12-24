# A rabbit goes into its burrow and comes out of it, frame by frame, 2026-12-24

For increment_f6f65fa3f386, from Mick's voice note of 2026-12-23: "the rabbit going into its burrow looks buggy"
(voice.note_6bff9137f4b4; ADR-0043 D6).

Captured on the box (Chrome headless through ANGLE), seed 7 at 1280x800 and at the tablet's 1.5 device pixel ratio, by
`node packages/tablet/seen-burrow-trip.ts <out dir>`. It digs a burrow where a rabbit would, sets a sleepy rabbit down two
cells off, before the mouth or behind the bank, and lets the game take it home, down and up again. Each strip is every
tick (a tenth of a second) in order, left to right and down, with how far down its burrow the rabbit is.

| trip | before (main at 733bf50) | after | after, tablet |
| --- | --- | --- | --- |
| in, from before the mouth | [in](before/trip-mouth-in.png) | [in](after/trip-mouth-in.png) | [in](after/trip-mouth-in-tablet.png) |
| out again | [out](before/trip-mouth-out.png) | [out](after/trip-mouth-out.png) | [out](after/trip-mouth-out-tablet.png) |
| in, from behind the bank | [in](before/trip-behind-in.png) | [in](after/trip-behind-in.png) | [in](after/trip-behind-in-tablet.png) |
| out again | [out](before/trip-behind-out.png) | [out](after/trip-behind-out.png) | [out](after/trip-behind-out-tablet.png) |

**What looked wrong.**

- It never used the hole. From any side it climbed the bank and stood on its roof, over or behind the mouth.
- It dropped straight down through the roof: its ears stuck up out of the soil while its tail hung out of the hole below.
- It came up through the roof the same way, still facing how it went in, then flipped round to hop off.
- Its soft shadow blinked off as it began to go down, and it sank in ten steps a second while everything else glides.

**What it does now** (`packages/look-and-sound/src/burrow-trip.ts`). It comes round the bank to the ground before the
mouth, facing in; ducks, its ears laid back; and goes in nose first, its tail last. It comes out nose first, stands up
and hops off. What is in past the mouth is drawn flat behind the hole's dark, in the picture and in its shadow, so
nothing shows through the bank or the ground. The mouth is a quarter wider, so a rabbit fits it. A rabbit digs its burrow
from the same place, before where the mouth will be. When it goes home and how long it stays are as they were.

One coming home from straight behind has the furthest round to go, so it scurries for that last second. The burrow's own
look is increment_32dbeaaeebd1's; it should keep the mouth's shape where `burrow-trip.ts` holds it, or change it there.
