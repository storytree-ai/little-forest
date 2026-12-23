# The stream's spring, a pond off it, and the stream turned, 2026-12-24

For increment_a7eafa2b644a (ADR-0040 D6, ADR-0041 D2 and D3), from Mick's voice note: "Seems weird that the main source of
water is rain" (voice.note_9e68d744cdcb).

Captured on its branch, the built game played on the box (Chrome headless through ANGLE) on seed 7 at 1280x800, by
`node packages/tablet/seen-spring.ts docs/seen/spring`. No rain falls in any of it. Every check passed.

| shot | what it shows |
| --- | --- |
| [start](spring-start.png) | where she starts, the stream coming in from the left |
| [hill](spring-hill.png), [close](spring-close.png) | a short walk up it: the spring on its hill, a pool in a ring of stones, welling up in rings and drops |
| [before](spring-before.png) | the lower stream as it opens |
| [pond](spring-pond.png) | a dip she lowered beside it, filled into a pond; the stream runs on past |
| [turning](spring-turning.png) | a channel led off its other side in four spots: the stream leaves its old end and starts down it |
| [turned](spring-turned.png) | it runs down her channel to a new end, and its old lower course is dry ground |
| [later](spring-later.png) | a quarter of an hour on: the same 34 cells under water, no more and no less |

How it is told apart: low ground that keeps within five cells of the first course is a pond, and low ground that leads
further off turns the stream (`packages/meadow/src/stream.ts`). High ground and trees stop a channel, as they stop any
dig. Tried blind, straight out from 14 places along the stream on 8 seeds, four spots of three dances each turned it in
about a third; elsewhere she has to go round a hill or a grove.
