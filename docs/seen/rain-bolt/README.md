# Rabbits bolt for their burrows when rain starts, seen, 2026-12-24

increment_33ba892ecc69 (ADR-0044 D1, D5), from `node packages/tablet/seen-rain-bolt.ts docs/seen/rain-bolt`, on seed 7 at
1280x800 and at her tablet's size (`-tablet`). Five rabbits are set out: three with a burrow (before its mouth, behind its
bank and to one side) and two with none. She taps the switch, and the held meadow is moved on a tick (a tenth of a second)
at a time. Taken on the change's own branch, cut from main at 1f9afb4.

| strip | what it shows |
|---|---|
| [in](bolt-in.jpg), [tablet](bolt-in-tablet.jpg) | the tap, and on till all are out of the rain: every rabbit turns and runs on the first tick; three go down the burrow, two sit tight by a tree; all are in 2.1 s after the tap |
| [mouth](bolt-mouth.jpg), [tablet](bolt-mouth-tablet.jpg) | close on the burrow, every tick: each comes round the bank to the mouth and goes in nose first, one behind another |
| [out](bolt-out.jpg), [tablet](bolt-out-tablet.jpg) | a minute of rain later she taps the sun: they come out one by one, 1.4 to 5.3 s after |

A rabbit bolts at twice its grazing pace. It comes out once the sun has held for one to five seconds, each its own time, so
a mashed switch keeps it in; once on its way in or out of the mouth it goes all the way before it turns about. The frame
budget is in [docs/perf](../../perf/README.md).
