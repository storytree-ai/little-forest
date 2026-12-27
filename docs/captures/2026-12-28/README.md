# The eighth round, captured on 28 December 2026

Main at `a1e2786` (Merge pull request #162), built and played on the box (Chrome headless, ANGLE). The end state of
arc_1835cbd04480 has points 1 to 5; its design is ADR-0046. Point 5 is Mick's own look. Two browsers:
- **Desktop**: 1280x800, a mouse.
- **Tablet size, emulated**: 1280x800 CSS at a 1.5 device pixel ratio, touch. Her real tablet is Mick's look.

Two kinds of evidence:
- `plays/`, made by `node packages/tablet/capture-round-eight.ts`: 13 plays of new forests by taps alone, the clock run faster than
  life. They are scripts, not a child: they show what the game does with such taps, not what she will understand or enjoy.
- The round's own picture checks, run again on the same commit, each with its checks in its folder. These set the game's
  state to reach a moment.

## The judgement

**Points 1, 3 and 4 PASS at both sizes. Point 2 FALLS SHORT**: what floods is cleared, but plants also stand unharmed in water that
is drawn where the game holds the land dry (increment_e4752cd508be). And rain left on for long does too little
(increment_88d90cb3d9d9).

| point | what | desktop | tablet, emulated | her tablet | evidence |
|---|---|---|---|---|---|
| 1 | No greening control and no action panel; standing still greens the ground, and it lasts or fades as ADR-0046 D4 says | PASS | PASS | NOT RUN: point 5 | [spreading](standing/standing-spread.png), [fading on desert](standing/standing-fading-tablet.png), [kept by rain](standing/standing-kept.png), [checks](standing/checks.txt) |
| 2 | A flood, still or moving, clears every plant that is not a tree, after a visible warning | FAIL: increment_e4752cd508be | FAIL: increment_e4752cd508be | NOT RUN: point 5 | [drooping](flood/desktop-flood-02-drooping-patch.jpg), [cleared, but for those in the pale water](flood/desktop-flood-03-cleared-patch.jpg), [the high river](river/river-7-full.jpg), [checks](flood/checks.txt) |
| 3 | A natural-looking river comes in from off the map on the uphill side, her rain runs into it, and no spring stands on the map | PASS | PASS | NOT RUN: point 5 | [in the mountains](river/river-7-uphill-tablet.jpg), [followed down the map](river/river-7-walk.jpg), [in rain](river/river-7-raining.jpg), [checks](river/checks.txt) |
| 4 | Bare ground in the water's path washes away while planted ground holds, and the map is never wrecked | PASS | PASS | NOT RUN: point 5 | [bare](washing/washing-7-bare.jpg), [planted](washing/washing-7-planted-tablet.jpg), [checks](washing/checks.txt) |
| 5 | Mick has been put an owner action to play it and has looked | NOT RUN | NOT RUN | NOT RUN: increment_a9e19f2131cd | increment_a9e19f2131cd |

## The three questions

### Does standing still teach greening without words? Likely yes

- Her opening shows it first: she dances, and green spreads from her feet.
- After that it answers at once. Of the stander's 47 stops, 37 showed new green within three seconds of her arriving, and a stop
  of 12 to 25 seconds made a patch about nine cells wide. She dances as it spreads, so the cause is seen.
- On desert it is gone some 25 seconds after she leaves, going yellow, then thin, then sand; a minute of rain makes it last.
- **What may blunt it**: her first taps can land on the green her opening made, where a stop shows little new. In a fast walk, tap
  after tap, nothing greens. Whether she connects the two is for Mick to see with her.

![A stop, spreading](standing/standing-spread.png)

### Is the river found? Yes

- It is on the screen's edge as play begins in all five forests played.
- Of five roamers who tapped anywhere, four stood on its bank within three minutes (6, 24, 135 and 163 seconds). The fifth went the
  other way and saw it for 5% of the play. A child who stays near home still has it in sight half the time or more.
- The river comes down from the mountains with no spring, winds, fills in rain and falls to a thread in drought.
- **Its fault**: when high, its shore is saw-toothed and its streaks of foam zigzag. The shore is in increment_e4752cd508be.

### Is rain left on for long fun, or only ruinous? Neither: it is safe and dull (increment_88d90cb3d9d9)

The leaver plays eight minutes, then leaves the rain on for twenty. The switcher plays the same with a minute's rain in every four or five.

| at 28 minutes | forest 7, long rain | forest 7, short rain | forest 2, long rain | forest 2, short rain |
|---|---|---|---|---|
| flowers near her | 104 | 104 | 103 | 106 |
| long grass and shrubs | 62 | 62 | 64 | 64 |
| trees | 6 | 12 | 11 | 13 |
| plants cleared by water, in all | 31 | 10 | 10 | 8 |
| land under water | 21% | 14% | 18% | 14% |
| rabbits (out of their burrows) | 8 (0) | 9 (4) | 8 (0) | 10 (3) |

- **Nothing is ruined.** Two more plays, in which the rain began at 20 seconds and never stopped, grew as green and as full of flowers.
- **But it hardly does its damage.** Most of what it clears goes in the first few minutes; in the last eight, one plant and none.
  Mick: "flooding and rain still need to do their damage" (voice.note_6c5d0956644c).
- **And little happens.** The rabbits were in their burrows at every minute looked at; only frogs, fish and lilies come. Little on
  screen tells her to bring back the sun, though when she does all the rabbits come out at once, which is a good moment.

![Ten minutes into the long rain](plays/leaver-7-desktop-09-at-18-minutes.jpg)
![A minute or two after the sun returns](plays/leaver-7-desktop-13-at-30-minutes.jpg)

## Points 2 and 4, further

- **Where the game holds water, the flood works**: no plant but a tree stood in it over half a minute in any play, each droops
  first, trees stand, and set-out ferns and bushes go too.
- **Where water is only drawn, it does not.** The sheet is drawn over ground beside the high river, and over pools too shallow to count
  as open water. In a simulated 15-minute rain on forests 7, 2 and 3, between 7 and 14 plants stood in such pools away from the
  river, nearly all for two minutes or more. This is just what Mick said he does not want: flowers surviving a flood.
- **Washing away**: five minutes of rain took 46 and 52 cells of the river's bare banks in the two forests, and none of its planted ones.
- **The map is never wrecked**: in every play, no more than 6% of the land was worn and 28% under water at any minute looked at.

## The checks

`seen-standing`, `seen-flood`, `seen-river`, `seen-washing`, `seen-opening` and `seen-walk` pass. `seen-flood` and `seen-walk`
first stopped because they do not make their own folder; given one, both pass. The frame budget holds with 50 animals, 300 plants
and four fox families, the main thread slowed 4x ([readings](perf/checks.txt)): p95 at or under 33.4 ms standing and walking.
