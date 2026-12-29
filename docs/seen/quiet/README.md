# Ten minutes of the forest, before and after it went quiet, 2026-12-30

From `increment_350e1e3459fd` (ADR-0051 D4). `node packages/tablet/seen-quiet.ts docs/seen/quiet after-grown 10 grown` (or
`after-opening 10 opening`) takes one again. It builds the real game on seed 7 and plays it for ten minutes in real time in
headless Chrome, tapping the forest every twenty seconds and turning the rain on for one minute, and records the audio
context's own output, after the limiter. Two plays: **opening**, the game as it opens, and **grown**, a garden of
twenty-four flowers planted five minutes before, with bees and rabbits living in it.

Recordings: [before, opening](quiet-before-opening.webm), [before, grown](quiet-before-grown.webm),
[after, opening](quiet-after-opening.webm), [after, grown](quiet-after-grown.webm). The two "before" recordings were
re-encoded at a lower bit rate to keep the repository small; they were measured live, before that.

## How much is silent

Silent is under -75 dBFS over a tenth of a second.

| | Opening, before | Opening, after | Grown, before | Grown, after |
| --- | ---: | ---: | ---: | ---: |
| Silent | 26.5% | **79.7%** | 2.9% | **80.4%** |
| Longest quiet | 17 s | **63 s** | 5 s | **84 s** |
| The whole mix while anything is heard | -42.7 dB | **-50.4 dB** | -41.6 dB | **-50.8 dB** |
| Its loudest tenth of a second | -32.1 dB | **-45.4 dB** | -29.8 dB | **-45.6 dB** |

More than half of what is still heard is the one minute of rain.

## Each sound

Its level while it is heard, as it leaves its own gain (before the whole mix is turned down), in the grown garden, with its
loudest tenth of a second, and how much of the ten minutes it is heard for.

| Sound | Before | After |
| --- | --- | --- |
| Bees | -38.6 dB (-32.1), 93.5% | -56.6 dB (-48.7), 10.3% |
| Rabbit munching | -39.6 dB (-23.9), 29% | gone |
| Rabbit's thump | -36.0 dB (-24.6), 4 times | gone |
| Rustle | -44.0 dB (-33.4), 171 times | -51.0 dB (-44.6), 3 times |
| Rain | -34.0 dB (-31.1), its minute | -43.7 dB (-40.7), its minute |
| Frog's croak | none came in either play | turned down 4 dB |

## What sounded like banging

No agent can listen, so this is read off the sound, not heard. The likeliest is the rabbits' **munching**: a twelve-second
loop with 33 sharp jumps, each of 6 dB or more within a twentieth of a second, often three to five a
second and up to 18 dB over the loop's median, going round and round for 29% of the time, and the loudest peaks in the
play. The **thump** is one hard knock, but came only two to four times in ten minutes. Both are removed. A rabbit's
warning of a fox is still seen: it sits up tall, ears straight up, and stares.
