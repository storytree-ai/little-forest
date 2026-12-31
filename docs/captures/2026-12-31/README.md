# The tenth round, captured on 31 December 2026

Main at `903d4cc` (Merge pull request #220), built and played on the box (Chrome headless, on its graphics card). The end state of
arc_69c66098d8e6 has points 1 to 10; its design is ADR-0051. Point 10 is Mick's own look. Two browsers:
- **Desktop**: 1280x800, a mouse.
- **Tablet size, emulated**: 1280x800 CSS at a 1.5 device pixel ratio, touch. Her real tablet is Mick's look.

Two kinds of evidence:
- `plays/`, by `node packages/tablet/capture-round-ten.ts`: eight new forests played from the opening on, the clock run faster than
  life. Two are watched with no hand on them, two tapped every 5 to 20 seconds, two left in rain and two in sun by her switch. The taps
  are a script's, not a child's: they show what the game does, not what she will understand or enjoy.
- The round's own picture checks, run again on this commit, each with its checks in its folder. Some set the game's state to reach a moment.

## The judgement

**Points 1 to 3 and 5 to 9 PASS at both sizes. Point 4 FALLS SHORT of his words**: eating leaves no dirt, but ordinary dry weather still opens
patches of it in the middle of the grass (increment_afc56ae0cb1d). His review, increment_7e7ceb18bdcf, now waits on that.

| point | what | desktop | tablet, emulated | her tablet | evidence |
|---|---|---|---|---|---|
| 1 | A title screen with one picture button opens the game; she walks in from an edge and dances slowly, with no rain | PASS | PASS | NOT RUN: point 10 | [title](title/title-4-ready.jpg), [walking in](opening/opening-7-2-walks-in.jpg), [her dance](opening/opening-7-dance.jpg), [checks](opening/checks.txt) |
| 2 | Left alone she works and the forest grows; a tap draws her over in her own time; her movements ease | PASS | PASS | NOT RUN: point 10 | [at 5 minutes](plays/watcher-7-desktop-04-at-5-minutes.jpg), [at 20](plays/watcher-7-desktop-10-at-20-minutes.jpg), [a tap as she dances](work/work-tap-dancing.jpg), [easing](work/easing.png), [checks](work/checks.txt) |
| 3 | The forest is quiet, with nothing that sounds like banging | PASS, by measurement | PASS, by measurement | NOT RUN: point 10 | [recording from the opening](sound/quiet-opening.webm), [in a grown garden](sound/quiet-grown.webm), [leaps in loudness](sound/knocks.txt) |
| 4 | Grass shrinks and grows, no dirt left by eating; the desert looks softer; a desert turns to mud before growth | FAIL: increment_afc56ae0cb1d, for dirt left by dry weather; the rest passes | FAIL: increment_afc56ae0cb1d, the same | NOT RUN: point 10 | [bare patches](plays/tapper-7-tablet-12-at-25-minutes.jpg), [how much](ground/bare.txt), [what makes them](ground/dirt.txt), [grazed grass](ground/grass-grazed.jpg), [desert](ground/desert-4-desert.jpg), [mud](ground/desert-6-mud.jpg) |
| 5 | Rain comes by itself, and her switch can keep it on | PASS | PASS | NOT RUN: point 10 | [watched](plays/watcher-2-tablet.txt), [rain kept on 20 minutes](plays/rainy-7-desktop-12-held-20-minutes.jpg), [its times](plays/rainy-7-desktop.txt) |
| 6 | A bed on the first day, then a roof, then a house; the leaf covers her once | PASS | PASS | NOT RUN: point 10 | [bed](plays/watcher-7-desktop-05-asleep.jpg), [leaf](home/home-leaf-5-over-her.jpg), [roof](home/home-roof-night-3-asleep.jpg), [house](home/home-house-night-3-asleep.jpg), [checks](home/checks.txt) |
| 7 | Sped-up long runs: ordinary weather in balance, rain floods, sun makes desert, and it recovers from both | PASS | PASS | NOT RUN: point 10 | [nine long runs](balance/balance.txt), [flood](plays/rainy-2-tablet-12-held-20-minutes.jpg), [desert](plays/sunny-7-tablet-13-held-30-minutes.jpg), [and back](plays/sunny-7-tablet-23-end.jpg) |
| 8 | Nothing is drawn over the forest without a record saying why; the corner tree picture is gone | PASS | PASS | NOT RUN: point 10 | [the list](../../screen-language.md), [an ordinary screen](plays/watcher-7-desktop-14-end.jpg) |
| 9 | It opens on a slow or patchy connection: at most half of 5.6 MB, a failed file tried again, and once loaded it opens with none | PASS | PASS | NOT RUN: point 10 | [what it fetches](loading/download.txt), [34 bad connections](loading/loading-after.json), [with no connection](loading/offline.txt) |
| 10 | Mick has been put an owner action to play it and has looked | NOT RUN | NOT RUN | NOT RUN: increment_7e7ceb18bdcf | increment_7e7ceb18bdcf |

## Each point against his words

1. **"Something like simple. with just like a one button"; "she should walk in from one of the edges"; "I don't quite like how it rains".** One flower with a
   play sign, and no words. She walks in over the left edge, stands, and dances four skips in 4.8 seconds. No rain fell in any of
   the twelve openings run. Whether the title is what he found "pretty ugly" on 31 December is his open question
   (question_eb169fb1682d), and its look waits with the artwork (ADR-0059).
2. **"When she's idling, it's not really idling".** In 33 minutes with no hand on it she stood doing nothing for 215 and 262 seconds, some
   11 to 13%; the rest was watching animals, sitting, dancing green, strolling, playing, and her home. Green went from 2% of the land to between 58 and 83% from
   minute 6 on. She notices a tap at once and sets off 0.6 seconds later, or up to 1.2 if she is dancing. She chases a rabbit seldom: for 1 and
   21 seconds in the two plays.
3. **"Much quieter and much simpler. And more sparse".** Ten minutes were silent for 83% from the opening and 72% in a grown garden. Only bees, rain
   and a rare rustle were heard, the bees at -55 dB. Loudness leapt 27 and 44 times, against 746 and 607 before the round, and at its loudest is
   14 to 20 dB lower. No agent can listen, so his ear is the last word on banging.
4. **"The grass just shrinks".** See below.
5. **"Rain happens randomly every once in a while, but if she wants, she can ... keep it on".** First rain at 2:55 to 4:27, then a minute or so of it
   every 5 to 11 minutes. Her switch held rain for 20 minutes and sun for 30, and gave the weather back.
6. **"On the first day she can ... grow a bed"; "a proper roof"; "a proper house".** So on days one, two and three in all eight plays. The leaf came
   on the first night in both rainy plays, once; a forest with a dry first night has none, as designed.
7. **"We want flooding"; "the whole thing just becomes desert"; "it should just stay in balance".** In the plays, rain kept on put up to 36 and 39% of the land under water,
   and sun kept on left up to 97% sand. When rain came again, 94 and 95% of the land was mud within half a minute, and most of it green some two minutes later.
8. **"A little tree icon that pops up, and I was confused".** It is gone. All eight plays held only the switch and an event's bars on the page.
   Each row of the list has its contract in the library.
9. **"The page was plain green".** It fetches 2.07 MB before the first view, and 0.38 MB of sound with it. All 33 connections made to go wrong
   or slow opened, the slowest in 29 seconds.

## Point 4: what falls short

He said: "you get like weird dirt patches. Um, in the middle of the grass", and "rabbits eating it, too much sunlight, not enough water, the grass
just shrinks" (voice.note_d5df22d9135b).

- **Eating is mended.** Grazed grass is shorter, and as green beneath. Of 5,256 cells that went from green to dirt outside water in three forests, 5,238 were
  drying, and none of the other 18 had been grazed.
- **Drying is not.** The five to ten dry minutes between ordinary rains still take green ground back to brown dirt, and some to sand. Of the
  once-green ground within 11 cells of her, 3 to 14% is bare on average from minute 10 on, and more than half at the end of a
  long dry spell in two forests of four.
- The desert is softer, its cracks faint, and it goes to mud, then a first green, then grass, in that order.

![Bare patches in the grass, in ordinary weather](plays/tapper-7-tablet-12-at-25-minutes.jpg)

## Noted, not counted against the round

- After a long sun, giving the weather back can leave the desert dry for nine minutes more, until rain comes by itself. Her switch brings it at once.
- `seen-weather.ts` fails one check at each size: it still expects the switch to open on the sun. It is with `seen-standing.ts`, in
  increment_9bd0dde266fb. All the other checks named here pass, and so do `pnpm test` (962) and `pnpm balance`.
- The frame budget was not measured: other work kept the box busy. The graphics card answers again, so increment_fd4aaf76af98 can be done.
