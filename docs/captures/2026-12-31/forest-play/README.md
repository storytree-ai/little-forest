# The first play-test for how real the forest looks and grows, 31 December 2026

Main at `2e5e232` (Merge pull request #223), before anything on arc_590544a3bfdf was built, played on the box (Chrome headless, on its graphics
card) by `pnpm play-forest` with three forests of 33 minutes each. The tablet's size is emulated: 1280x800, touch.
Three agents each played a forest, choosing every turn from the picture before it. A fourth, who had neither played nor built anything here, judged
the pictures against the first section of research_193915e2c822. No fault is found for looking stylised or for the forest's pace (ADR-0053).

## The judgement

**It meets 2 of the 10 questions asked, and falls short on 8.** Animals' gradual steps are not built yet. The judge's own words, unchanged: [judgement.md](judgement.md).

| question | verdict | best picture | what mends it |
|---|---|---|---|
| Flowers in clumps, none alone | FALLS SHORT | [every flower single](watcher-7-desktop-place-open-30.jpg) | increment_5dede9f89d15 |
| Flowers where light and water are | FALLS SHORT | [as many among the firs](player-2-tablet-place-trees-18.jpg) | increment_5dede9f89d15 |
| Plants spread from their own kind | FALLS SHORT | [day one](player-2-tablet-place-open-06.jpg), [day two](player-2-tablet-place-open-18.jpg) | increment_5dede9f89d15, increment_bc594eb63194 |
| Shade changes what grows | FALLS SHORT | [grass under the firs](watcher-7-desktop-place-trees-19.jpg) | increment_bd64d658babc |
| The water's edge is the lushest | FALLS SHORT | [a ring of mud](wanderer-3-desktop-look-037-26m23s.jpg) | increment_66ba5b8f45af |
| Bushes and ferns in thickets | FALLS SHORT | [single bushes](watcher-7-desktop-place-open-29.jpg) | increment_bc594eb63194, increment_bd64d658babc |
| Clearings fill from their edges | FALLS SHORT | [no denser at its edge](wanderer-3-desktop-place-open-29.jpg) | increment_bc594eb63194 |
| After high water: mud, green, flowers, bushes | FALLS SHORT | [it stops at grass](watcher-7-desktop-look-024-33m00s.jpg) | increment_3b5fee69a8b5, new from this play |
| Grass thins and greens slowly | MEETS | [lush](player-2-tablet-place-open-18.jpg), then [dry](player-2-tablet-place-open-24.jpg) | |
| The sound is sparse and quiet | MEETS, by its reading | [a recording](player-2-tablet-sound.webm), [its reading](player-2-tablet-sound.txt) | |
| Animals come to her in gradual steps | NOT BUILT YET | | the eleventh round |

The counts say the same of the flowers: in no forest, at no minute, did one stand within a cell of another.

## The three plays

| play | turns | what the player chose, and why |
|---|---|---|
| Mostly watched, 1280x800 | 24, of them 4 taps | [turn by turn](watcher-7-desktop-turns.txt), [counts](watcher-7-desktop-counts.txt), [sound](watcher-7-desktop-sound.webm), [its reading](watcher-7-desktop-sound.txt) |
| Played as a small child does, the tablet's size | 46 | [turn by turn](player-2-tablet-turns.txt), [counts](player-2-tablet-counts.txt), [sound](player-2-tablet-sound.webm), [its reading](player-2-tablet-sound.txt) |
| Wandered, with the switch, 1280x800 | 44 | [turn by turn](wanderer-3-desktop-turns.txt), [counts](wanderer-3-desktop-counts.txt), [sound](wanderer-3-desktop-sound.webm), [its reading](wanderer-3-desktop-sound.txt) |

Read beside them, [the sped-up long runs](balance.txt): all came out as they should. They say nothing of how plants group.

## Noted, not counted against the forest

- **She is often elsewhere by the next picture after a tap**: all three players said so. With 30 to 60 seconds between pictures she may have gone and left again; this
  play cannot tell.
- **Straight-sided corners on water and mud, and grass tufts standing in open water**: how the water is drawn. increment_7ac8eb444404 holds it, with the paused artwork (ADR-0059).
- **Hard-edged brown patches in the grass**: increment_afc56ae0cb1d has them already.
- **Lily pads on the mud of a shrunken pond**: as designed; they droop and go within two minutes.
- **Trees and a log standing in ponds**: trees stand through a flood by design (ADR-0046 D5).

## Limits

- Only pictures the judgement names are kept here. It saw 175 or so.
- No agent can listen: the sound is judged by its loudness, tenth of a second by tenth. How sharply a sound begins is not in that.
- The judge opened every picture of the three places full size, but most of the players' own on reduced sheets, and saw no photo of a real forest.
- While a player is far off, the land about the three places stands still, so the wanderer's counts there do not change from minute 5 to 9. The counts now say when that is so.

## What it cost

| agent | read again from cache | new to it | written | time |
|---|---|---|---|---|
| Watcher | 1.73 million | 57,000 | 8,000 | 9 minutes |
| Player | 2.58 million | 89,000 | 14,000 | 13 minutes |
| Wanderer | 2.91 million | 85,000 | 14,000 | 13 minutes |
| Judge | 0.71 million | 190,000 | 14,000 | 2 minutes |

Tokens, as the agents' own records count them (all Claude Opus 5.6); the players ran side by side. The session that built and ran it is not in it.
