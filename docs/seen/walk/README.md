# A much bigger map that opens as she walks, 2026-12-24

For increment_e4b813d66e31, from Mick's voice note: "maybe the camera locks to her character and uh, the map is much
bigger so as you walk around, you actually explore more of the map" (voice.note_8dcf10197daa; ADR-0040 D5).

Captured on its branch, the built game played on the box (Chrome headless through ANGLE) on seed 7 at 1280x800, by
`node packages/tablet/seen-walk.ts docs/seen/walk`. All 15 of its checks passed.

| shot | what it shows |
| --- | --- |
| [start](walk-start.png) | where she starts, in the middle of a map 240 cells a side (it was 48): the same glade as before |
| [moving](walk-moving.png) | mid-run, the camera a moment behind her, new land right to the screen's edges |
| [east](walk-east.png) | more than two screens off, where she dug a hollow: open land with a few groves |
| [back](walk-back.png) | walked back to the start: her green there as she left it |
| [west](walk-west.png) | off the other way, 98 cells from the second place: the stream, which now comes from past the map's edge |

The emblem tree stays where she starts, so it is out of sight once she walks off.
