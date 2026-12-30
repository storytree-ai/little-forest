# The title screen

`node packages/tablet/seen-title.ts docs/seen/title` (ADR-0051 D5), at 1280x800 and at the tablet's 1.5 pixel ratio (`-tablet`).
When each came, in seconds, is in [title.json](title.json).

Over 1 Mbps with 300 ms of delay, sent uncompressed:

1. [It opens](title-1-opens.jpg), before the game's script has arrived.
2. [A third](title-2-loading.jpg) and [three quarters](title-3-most.jpg) of the download have come: the wreath grows with it.
3. [Ready](title-4-ready.jpg): the button has opened.
4. [After one tap on it](title-5-plays.jpg): the opening.

Where one file fails: [tried again](title-again.jpg), and [failing three times or more](title-failing.jpg). When it
arrives the title goes back to loading, and then ready.
