# The eleventh round, captured on 1 January 2027

Main at `a3e476f` (Merge pull request #227), built and played on the box (Chrome headless, on its graphics card). The end state of
arc_5395b944a989 has points 1 to 7; its design is ADR-0052. Point 7 is Mick's own look. Two browsers:
- **Desktop**: 1280x800, a mouse.
- **Tablet size, emulated**: 1280x800 CSS at a 1.5 device pixel ratio, touch. Her real tablet is Mick's look.

Two kinds of evidence:
- `plays/`, by `node packages/tablet/capture-round-eleven.ts`: ten plays of new forests from the opening on, the clock run faster than life
  and nothing set through the game's state. Four are watched with no hand on them (two forests, twice each). Two are a child who likes the
  river: every five minutes her taps bring her back to its bank, and her switch holds a short rain. Two are an explorer, tapping every 3 to 7
  seconds for 30 minutes, then letting go. Two tap every 5 to 20 seconds. The taps are a script's, not a child's: they show what
  the game does, not what she will enjoy.
- The round's own picture checks, run again on this commit (`steps/`, `wants/`). They set the game's state to reach a moment.

## The judgement

**Points 1, 2, 4, 5 and 6 PASS at both sizes. Point 3 FALLS SHORT**: a fox can go on hunting beside her while an event, such as going home, is
walking her (increment_b2d712ba2836). It is rare, and no rabbit was seen caught there. His review, increment_7e7ceb18bdcf, now waits on it.

| point | what | desktop | tablet, emulated | her tablet | evidence |
|---|---|---|---|---|---|
| 1 | Hands-off, rabbits go from bolting to curling up beside her, slowly and in order; not while taps keep her exploring | PASS | PASS | NOT RUN: point 7 | [watches](plays/watcher-7-desktop-05-a-rabbit-freezes-and-watches-her.jpg), [hops closer](plays/watcher-7-desktop-09-a-rabbit-hops-closer-to-her.jpg), [curls up](plays/watcher-7-desktop-20-a-rabbit-curls-up-beside-her.jpg), [on the tablet](plays/watcher-2-tablet-18-a-rabbit-curls-up-beside-her.jpg), [30 minutes of taps](plays/explorer-3-desktop.txt) |
| 2 | Bees, butterflies, frogs, fish and herons each grow fond of her in steps of their own | PASS | PASS | NOT RUN: point 7 | [a bee settles](steps/bees-fond-4-bee-settles-close.jpg), [a butterfly on her hand](steps/bees-fond-6-butterfly-on-her-hand-close.jpg), [a frog beside her](plays/river-2-desktop-26-a-frog-sits-beside-her.jpg), [fish gather](plays/river-7-tablet-19-fish-gather-in-the-water-by-her.jpg), [a heron by her](plays/river-7-tablet-25-a-heron-fishes-near-her.jpg), [checks](steps/checks.txt) |
| 3 | No fox hunts close to her but in the first scene; one that tries is shooed; hunts go on elsewhere; foxes grow fond of her | FAIL: increment_b2d712ba2836, for a hunt beside her in an event; the rest passes | FAIL: increment_b2d712ba2836, the same code | NOT RUN: point 7 | [the play that counted one](plays/watcher-7-desktop.txt), [shooed off](plays/watcher-7-desktop-17-a-fox-tries-near-her-and-she-shoos-it-off.jpg), [frame by frame](steps/foxes-near-her-1-shooed.jpg), [sits close by her](plays/watcher-7-desktop-28-a-fox-sits-close-by-her.jpg) |
| 4 | A hungry or thirsty rabbit can be told by what it does, with no cloud over it | PASS | PASS | NOT RUN: point 7 | [strips](wants/wants-strips.jpg), [on the tablet](wants/wants-strips-tablet.jpg), [which is which](wants/which-is-which.txt) |
| 5 | No fondness is shown or scored anywhere | PASS | PASS | NOT RUN: point 7 | [an ordinary screen](plays/watcher-7-desktop-23-a-butterfly-comes-to-her-hand.jpg), [what the page drew](plays/watcher-2-tablet.txt) |
| 6 | The sped-up long runs still come out as ADR-0051 D10 says | PASS | PASS | NOT RUN: point 7 | [eighteen long runs](balance/balance.txt) |
| 7 | Mick has been put an owner action to play it and has looked | NOT RUN | NOT RUN | NOT RUN: increment_7e7ceb18bdcf | increment_7e7ceb18bdcf |

## When each step came

In minutes of play, the earliest and the latest. "Left alone" is the four watched plays; "by the river" the two that visit it. A step is when
the kind was fond enough; what it does then was mostly seen at once, and at times some minutes later.

| kind | what is seen | left alone | by the river |
|---|---|---|---|
| rabbits | freeze and watch her | 4 to 10 | 6 |
| | graze near, taking no notice | 8 to 14 | 12 |
| | one hops closer | 15 to 22 | 18, 23 |
| | sniff her | 21 to 34 | 27, 40 |
| | curl up beside her | 27 to 41 | 33, 47 |
| bees | at the flowers close by her | 7 to 10 | 7 |
| | one circles her | 15 to 17 | 15, 16 |
| | one settles on her | 25 to 30 | 25, 26 |
| butterflies | at the flowers close by her | 13 | 13 |
| | one circles her | 21 to 24 | 24 |
| | one comes to her hand | 33 to 37 | 36, 37 |
| frogs | stay on their lilies | 22 to 33 | 18, 23 |
| | one sits beside her | 27 to 42 | 27, 32 |
| fish | swim on with her near | 19 and 34, in two of four | 16, 22 |
| | gather in the water by her | 61, in one of four, and not seen | 24, 32 |
| herons | one stands its ground | 51 and 52, in two of four | 25, 45 |
| | one fishes near her | never | 36, 46 |
| foxes | one sits nearer her | 33 to 44, in three of four | 32, in one of two |
| | one sits close by her | 42 to 52, in three of four | 50, in one of two |

**Slow and natural, or sudden? Slow, for every kind.** Each step came minutes after the one before, and the steps came in order. The one
exception is the heron, by the river: in one play its last step came 45 seconds after its second. Herons need only 75 seconds of her, since
one is seldom there.

## Each point against his words

1. **"Way too fast. Um, felt unnatural"; "that bar should not tick upwards".** The first rabbit to come to her came after 15 to 23 minutes, where before the
   round it came within seconds; curling up took 27 to 47. In the strip of the first one it
   comes by stops and starts, and after five seconds is still a little way off. She chased a rabbit from the first minutes and spent some 19 minutes of 65 watching animals. Thirty minutes of taps added
   nothing to any kind, but one second to the butterflies in one play of the two. After the taps stopped, the first rabbit watched her 11 minutes on, came closer at 24 and
   sniffed her at 31, so running off and coming back wins nothing. Taps every 5 to 20 seconds leave her some idling, and fondness
   crept up: after 50 minutes the rabbits were at their second step in one play and their first in the other.
2. **"I think we do this mechanic with all the animals".** Every step of every kind was seen, in the plays or in the checks. Fish and herons need her by the
   water: left alone she seldom goes there, so a child who never taps toward the river may not see their last steps in an hour.
3. **"The foxes should be too scared to hunt close to her ... or if they tried, she would shoo them away".** See below.
4. **"It can get quite overwhelming".** No cloud was over any rabbit. This is the closest call of the passes. A new reader of the desktop strips, not told what a
   rabbit might want, was sure at once of the two that went and drank and the two that grazed. It thought one hungry rabbit was looking for food, took the
   other, with a second rabbit by it, for one at play, and took the two that were thirsty with no water to go to for content. Earlier readers, asked
   whether each was content, hungry or thirsty, got all eight (docs/seen/wants). It passes because in play a thirsty rabbit nearly always has water to go
   to: in the first eight plays one without was in sight for 6 seconds in all. If Mick finds the hungry ones too subtle, ADR-0052 D7 has the next step.
5. **"Don't show it, I don't want it to be like scored".** The page held only the switch and an event's bars, and no text. Nothing that draws or sounds
   reads a fondness.
6. **"It should just stay in balance".** All eighteen runs as they should: ordinary weather in balance, rain floods, sun makes desert, and
   the forest comes back from both, with every kind's fondness in it.

## Point 3: what falls short

- **What holds.** But for the play below, no hunt was within 5 cells of her in any play, nor in the long runs. In seven plays of ten one tried and she ran it off,
  never more than once in ten minutes. Foxes chased and caught rabbits elsewhere. They sat by her at 7, then 4, then 2 cells.
- **What does not.** While an event has her, the animals are told she is nowhere, and the foxes keep clear of where she was before it. In
  one of 26 forests left alone for an hour in Node, she was led up to 2.7 cells from a fox by day as it hunted, and it stared at its rabbit and
  dashed from there, 2.2 seconds in all. Made to happen by hand, it is the same every time; with no event on her the hunt ends at once.
- The first watched play on the desktop also counted a second of hunting within 5 cells of her (its `FAIL` line). The script did not yet
  write down what she was doing, so that it was this fault is likely, not shown. Played again, that forest had no fox (`-again`).

## Noted, not counted against the round

- A bee is a few pixels across at the game's own size, so one on her hair is easy to miss. The circling before it is easier to see.
- `seen-foxes.ts` fails two checks at the tablet's size, both of a later hunt it stands her in the middle of. The first fox scene passes. It is
  with the other failing picture checks, in increment_be01c568d64e.
- The frame budget was not measured: other work kept the box busy.
