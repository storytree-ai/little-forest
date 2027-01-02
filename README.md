# little-forest

A cozy browser game in which a little forest spirit, running to wherever a small child taps, greens the ground
where she stands still and rains on a meadow, and bees and rabbits come when the meadow is right for them, and foxes
once the rabbits are many. A side project of Mick's, built
by his storytree factory. Its plan lives in the storytree project `little-forest`.

It is plain three.js (MIT) under Vite and TypeScript, a pnpm workspace with one package per story of the plan:

- `packages/meadow`: the living meadow, headless: a seeded, data-oriented simulation ticking at a fixed 10 Hz, in
  which grass regrows toward what water and sun let it hold and the flowers she plants grow from seedling to bloom.
  A forest opens as desert (ADR-0046 D6): dry sand to every side, nothing alive, the river nearly dry in its bed, till her
  opening dance wakes a patch of it, lush and lasting (below). The tests and picture checks of other things open it green.
  The ground lives (ADR-0032): each cell's ground stands between brown dirt and lush green. Where she stands still the ground greens to a first stage,
  spreading outward from her for some 18 seconds, to 4.5 cells (ADR-0046 D4); on desert that stands only while she does, and
  fades over 25 seconds once she leaves, unless it is rained on, and anywhere else it lasts. Rain on desert darkens the sand
  to soft mud, then a first green washes over it, and only then does grass grow; plants follow once that green is lush and
  established. A drained flood can pass through the same muddy recovery, while ordinary wet dirt with no green beside it stays
  dirt. Rain greens other ground a little more and wet ground greens by itself; dry ground fades toward brown very, very slowly
  (a corner left dry browns over minutes), and grass on browning ground dies back, so the rabbits find less there.
  Rain runs down the land's heights and pools in its hollows (`water.ts`, `flow.ts`): the pools keep the ground round them
  wet and green out to five cells, green browned ground back and feed the plants there, and grow no grass themselves; the
  meadow holds the nearest shore for the rabbits to drink at.
  The forest lies on one long slope, uphill toward mountains on one side, and a natural river that is there from the start
  comes in from off the map on that side and winds down across it and off its low edge (`river.ts`, ADR-0046 D1), at its
  nearest some eleven cells from where she starts, on one side of her or the other by the forest's seed. It has no spring, nor is there any
  other stream. It stands at one level all along, worked out from the weather alone, so it is the same wherever she comes to it:
  her rain fills it in about four minutes, a little over its banks, and the sun lets it fall back, nearly dry after some ten,
  when it no longer feeds its banks. Near her its channel is held at that level as the other water runs, so rain running down to it is
  carried off. Nothing grows or is dug in its bed; stones across it every fifteen cells or so let the animals over. The
  one-screen meadow of the checks (`?map=48`, and `?land=dry`) has no slope and no river: there the only water is what the rain leaves.
  Ground long under water turns slowly to swamp, the desert's mirror (ADR-0040 D7): each cell counts the time water stands on it or
  right by it, and counts back down as slowly without. For eight minutes nothing shows, so a flood that comes and goes changes nothing;
  by eighteen its ground is mossy mud and its water a murky green. Water lilies come up on it from about ten (`lilies.ts`), and
  some flower. That is in the hollows her rain keeps full, and in the river's slow bends while it is no trickle (ADR-0046 D3). A flood
  does the lilies no harm; once their water has gone they droop, and are gone in two minutes unless it comes back, while the
  swamp fades as slowly as it came.
  A thirsty rabbit with no water near waits two minutes, showing its thirst, for her to make it rain before it wanders off.
  Day and night go round slowly by the meadow's own ticks (`day.ts`, ADR-0048 D1), nearly ten minutes in all: a forest opens in
  the morning, its day turns to three minutes of golden dusk, then full night for four seconds, a quick dawn, and day again.
  The weather has a life of its own (ADR-0051 D9): rain comes and goes over the whole map from the forest's seed, with no rain
  in the opening. Her one picture switch cycles through held rain, held sun and a circling sun-and-cloud picture that lets
  natural weather resume. The land answers slowly (ADR-0043 D4): rain soaks it over a minute or so and pools in the hollows,
  and ten minutes of it still leave most of the land dry underfoot. After the rain nothing visibly dries for a minute; then
  the grass pales, by five minutes it browns, the warning, and by about twelve it is desert, unless it rains or she stands
  there. Once it has not rained for five minutes, her dancing greens the ground only for a while: the drought goes on under it, so
  sun kept on makes desert of the land she works on too, the last of it round the pools as they dry, in about half an hour. Land that comes into sight as she walks has had the same weather as the rest.
  Each cell's grass has a hidden health, which its height follows (ADR-0051 D7). Rabbits eating it, a long sun and too little water
  lower it; her working there, water near by and rain, till two minutes after it stops, raise it, all over minutes. So grazed
  grass shrinks and grows again, and the ground under it stays green; it goes to straw only as the land dries.
  A flood clears every plant that is not a tree (ADR-0046 D5): what stands in open water, or in ground soaked to a puddle,
  droops and drowns, the grass under the water thins and its ground goes bare, to green again once the water goes, and the
  trees stand through it. Water held low cracks the ground and wilts what grows there, trees too: both take about half a minute after the warning shows, and both mend (the puddle and cracks
  only once the water is well back, so nothing flickers) if it rains, or the rain stops, in time. A flower goes sooner:
  as its ground's grass turns to straw it droops, and dies a little over a minute later unless it rains, so none ever
  stands in desert (ADR-0043 D5). Flowers are few, and keep apart. A bloom sets seed and new
  flowers sprout on free, comfortable ground nearby in the glade (the middle of the meadow, ringed by the forest
  edge): slowly on their own, up to four times faster for the bees' visits, the benefit levelling off with more visits,
  and the glade's room finally holding the spread. Its health (`health.ts`) is read from all of it each tick (the
  glade's grass, the plants wilting or drowning, the blooms for each bee, the grass for each rabbit, the hungry
  animals), smoothed by a moving average with its trend, and told apart into stable and wobbling with two lines, so
  noise never reads as wobble. A desert does not end the forest at once: only when
  nothing is alive or green round her, and no rain falls, for five minutes together has it collapsed, and starts over
  fresh. Rain, or her standing on the sand, starts that wait again.
- `packages/look-and-sound`: how it looks and sounds, in the look of Mick's two pictures of storytree 0.2's pine-kit
  forest (ADR-0030, ADR-0031, ADR-0033), her patch a section of a wider forest (ADR-0032 D1): the meadow stage under
  its camera, 22 cells across, its angle and size fixed, which follows her over a map many screens wide (`follow.ts`,
  ADR-0040 D5; the forest is made from its seed as she comes to it, and lives only round where she is), on land of
  the art factory's painted ground that runs on past every edge of the screen (`island.ts`), lit by one low sun that
  casts long, soft shadows;
  the bought kit's pines, boulders, stone heaps, logs, ferns and bushes flattened to pictures and drawn on cards that
  take the game's light, sort against live things by their depth maps and cast their shadows from their own proxy
  shapes (`flattened.ts`), in pine groves on every side of the glade running on past the screen's edges and scattered
  round it (`scenery.ts`); no hedge round the glade and nothing at its edge that reads as a gateway, only the animals'
  worn way in;
  the bees, hovering over the flowers or low,
  drooping and dulled when hungry, the rabbits, hopping and nibbling with their noses down, or, dulled, thin and
  casting their noses about over the ground when hungry, nose to the sky for rain when thirsty with no water (nothing is drawn over any), the grass painted greener or paler, cell by cell, by its biomass,
  worn to dirt along the animals' way in, and the living ground drawn smoothly from the meadow's: its dirt patches
  bare until she greens them, and browning ground going dirt in ragged blobs that spread from the patches (no tufts
  on it), puddles as water and cracked ground as pale baked earth under one net of faint creases (`cracked-ground.ts`) that opens and closes gently, tufts of short grass from the art factory, fuller where it is lusher, plants that
  open out of one stage into the next, spring softly when tapped, curl in and pale to straw in drought (a flower hanging its head) and slump, a watery blue, in a flood (`plant-moves.ts`), as the ferns and bushes the forest was set out with do before it clears them for good, the soft rain clouds from the art factory, the fine rain and the rings it leaves where it lands, and the art factory's small soft sun that comes out after them, its warm light falling across the forest for a few seconds, and the
  forest spirit drawn in code, one instanced mesh per kind, the spirit through the art seam; the light, which tells
  the time of day by its colour over a balanced forest (clear by day, golden at dusk, bright blue with a moon and stars by
  night, rosy at dawn), goes grey and dim at any hour as it wobbles, and is ashen over a collapsed one; and the
  emblem tree low on the left, from the art factory, full and green, its boughs swaying one after another, when the forest is
  balanced; as it wobbles its boughs bow and its leaves dry, hang, thin leaf by leaf and drop, and come back the same way); its sound (`sound.ts`: as in a real forest, there is often nothing to hear,
  every sound comes from something in it, and there is no bed or music; bees hum so faintly they are almost hard to hear, a rabbit running
  through grass makes a very soft rustle and a frog a faint croak as its throat puffs, each while it is in view and panned to its side of the
  screen; they take turns, one at a time, with 35 to 60 quiet seconds after each, however much lives there; nothing knocks, so a rabbit's
  munching and thump are not heard and its warning of a fox is seen; soft rain while it rains; one AudioContext, made on the release of her first tap and suspended while the page is hidden; the mix kept
  low through a soft limiter; every file CC0, listed with its source, author and licence in `sounds/manifest.json` and
  made from it by `sounds/make.ts`), and its art factory
  (`art/`: one folder per asset, made in headless Blender; `art/guide.md` says how, `pnpm art` runs it).
- `packages/tablet`: running on her tablet (the toddler-safe page, the game loop that pauses while the page is hidden,
  and its entry, published to GitHub Pages). The game opens on a title (`src/title.ts`, ADR-0051 D5), drawn by the page itself before
  the script or any art has arrived: one picture button in a wreath that grows leaf by leaf as the files come in. Once the game is ready
  the button opens into a flower, and the release of a tap on it starts the forest and its sound; nothing else there does anything. While a
  file is being tried again the leaves dry and a cloud looks for a signal, and when one keeps failing its signal is struck out.
  A held meadow (`?ticks`) or a crowd (`?crowd`) opens straight into the forest.
  Once the published game has loaded, the tablet keeps a copy of its files, sounds included, and opens from it afterwards, with or without
  a connection (`src/keep.ts` and the service worker `src/keeper.ts`, which the build writes beside the page as `keeper.js`). A newer
  version is fetched behind the game and opens the next time, once all of it has arrived; then the old copy goes. A game on this
  computer (localhost), or any address with a query, never makes a copy or runs from one. Only the game's files are kept, never her forest.
- `packages/hands`: her hands: her touches read forgivingly (a tap is a press under about 10 mm, held up to 5 s,
  firing on release; extra fingers, palms, the bottom strip, mashing and holdovers do nothing), aimed at the ground
  under them, and the forest spirit that runs to the tap; a tap on a
  plant does just the same, and nothing to the plant (ADR-0057 D4). Left alone where she stops, she soon does something small that
  belongs there: smells a flower, trails her fingers in water, holds out a hand to a rabbit or plays (ADR-0057 D5). Then she twirls her greening dance
  and the ground greens outward from her, wider the longer she stays; walking through greens nothing (ADR-0046 D4). A picture-only weather switch sits flush into the top-left corner (a button about
  2.5 cm). It is her only control. Its pictures cycle through held rain, held sun and natural weather, the last a little sun
  and rain cloud going round each other; turning to rain, the spirit sways for it if it has nothing else to do, and the sky
  never waits for the dance. She does not shape the land: its hills are its own (ADR-0043 D1). No tap ever removes or
  replaces anything. An event (`events.ts`, ADR-0047 D3) takes her walking from her for a short while: it opens with the
  camera easing over and nearer and two soft bars closing in, her taps do nothing but the one it asks for, and it gives her walking
  back the same way. Every forest begins with one, its
  opening (`packages/tablet/src/opening.ts`, ADR-0051 D6), some twenty-three seconds long, which asks for no tap: the camera comes down the nearly dry riverbed
  over the desert; she walks in over the edge of the screen, slows and plants her feet; she does a slow dance of its own, skipping along round
  where she stopped, and green comes up wherever she skips; then the river fills, with no rain, and the switch and the walking are hers. The next is the first fox of a forest: it catches a rabbit, the spirit runs after it, it drops the rabbit
  before its den, and three hungry cubs come out; the forest waits for a tap, and with none the spirit gives the cubs the
  rabbit herself. The first rabbit to come right up to her is one too (`packages/tablet/src/trust-event.ts`), some
  seven seconds long, once in a forest: she holds out a hand, and it sniffs her and rubs its chin on her; none is marked as hers. And at the end of every dusk she goes home (`packages/tablet/src/home-event.ts`, ADR-0048) to the
  home she grows herself (`home.ts`, ADR-0051 D12), near where she starts: a bed on the first day, a roof over it the next, and the day after a house, each
  by her dancing. No flood or drought harms it, and a tap on it by day sends her in for a moment. She sleeps there through the four seconds of night and gets up at dawn, some flowers newly open
  by her door. If it rains that night before she has a roof, a big leaf comes up by her pillow and slowly bends over her, once in a forest (ADR-0051 D13); nothing makes it rain for it. From far off the screen dims for a moment and shows her almost there. When the meadow has collapsed and the hush has fallen, a seed in an open hand shows big in the middle
  of the screen, and a tap on it starts a fresh meadow; nothing else does anything while it rests, and nothing scolds.
- `packages/animals`: the animals that come, never placed by her, through the one gap in the forest edge, at the end
  of a worn way in with nothing over it (ADR-0036 D3). Bees come
  once about six flowers have bloomed for a few seconds, more while there are four blooms for each, up to eight; they
  work from bloom to bloom, so flowers spread faster where they are. When blooms fall below two for each bee for a
  while (a drought, a flood), one bee shows its hunger, flying slow and low round an empty spot, then leaves by the gap.
  The arriving and leaving lines differ, so bees never flicker in and out. Rabbits come once the glade's lushness (its
  mean grass) has held at 0.6 for a few seconds, more while there is grass for each, up to ten; each hops to the best
  grass a few cells round it and munches it down, and the grass there stands shorter, still green, with no dirt left. Too many for the grass (the sun
  too weak, or too strong, for it to hold as much) eat it past what it can regrow: the glade is eaten short, and
  once lushness has stayed under 0.3 for a while a rabbit shows its hunger (thin, slow, dulled, sniffing about
  from one bare patch to the next) and hops out by the gap, one at a time, until the grass recovers. They
  eat grass, never her flowers, and hunger or thirst never kills one: only a fox takes a rabbit. Two or more that have eaten, drunk, made a burrow and rested in it have babies,
  up to two at a time and a minute and a half apart at the least, while the glade holds grass enough for one more and
  water is near; they come up out of the burrow small and are grown in two minutes. So a well-kept glade carries eight
  rabbits or more, and one left to them thins again.
  When she switches rain on, every rabbit near her bolts for its burrow, or, with none, for the nearest bush or tree, and
  stays there while it rains, growing no hungrier or thirstier; in the sun they come out again, each in its own time.
  Rain left on longer than any passing shower, those still out in it with no burrow dig one between them, or go down one with room.
  They are out by day: through the dusk each walks home in its own time and sleeps in its burrow through the short night (one
  with none sleeps in the open), growing no hungrier or thirstier, and they come up again at dawn and a little after.
  Foxes (`foxes.ts`, ADR-0046) come once seven rabbits have lived near by for a while: a mother and three cubs, in a den of
  their own near the rabbits, and up to four families as her forest spreads. A fox hunts only when it is hungry, about every
  five minutes, by day while the rabbits are out, and never in the rain. The rabbits warn first, sitting up and staring at it without a sound,
  before it runs; one that reaches a bush, a tree, long grass or a burrow is safe, and the fox goes home with nothing. Now and then one freezes
  instead and is caught, likelier with each hunt that has caught nothing, so most get away but not all; in the first fox's scene one always does.
  One caught in the open lies still and is carried to the den, with no blood and no struggle, and none is a favourite. When
  four or fewer are left near them the foxes move on, so the rabbits rise and fall and are never wiped out.
  Frogs (`frogs.ts`, ADR-0040 D7) come by themselves, one at a time, once enough lilies have stood round her for a minute, up to five:
  each hops in from the forest's edge and lives from leaf to leaf, now and then puffing its throat. When the lilies go with
  their water a frog sits sad and dull for a while, and hops off by the nearest edge unless they come back in time.
  Fish (`fish.ts`) live only in water that lasts: a pond, or the river while it is no trickle, that has stood eight minutes without a break
  (the meadow's `lasted`), never a flood that runs off. They come one by one as fry, as many as the water has room for and up to eight,
  swim about it and now and then leap; as it goes they turn dull, and then sink from sight. A heron (`herons.ts`) comes by day once
  there are five or more frogs and grown fish: it flies in, stands still in the shallows, spears one, holds it plainly in its bill, swallows
  it and flies off, with no blood and no struggle. The next is minutes away; it flies off with nothing when food runs short, and never
  leaves fewer than two of either, so herons never empty a pond.

`pnpm test` runs the tests, `pnpm dev` serves the game locally, and `pnpm build` typechecks and builds it into
`packages/tablet/dist`. `pnpm balance` runs the forest's long runs (`packages/tablet/balance-runs.ts`, ADR-0051 D10, D11): the whole
forest, every animal in it, left alone and sped up on several seeds, in ordinary weather for an hour, with rain kept on and with sun kept
on, then in ordinary weather again. It prints what each came to and fails if one did not lead where nature would; CI runs it after the
tests. `pnpm balance "sun kept on:7"` runs one. Main is published to GitHub Pages by `.github/workflows/pages.yml`.

`node packages/tablet/seen-meadow.ts docs/seen/living-meadow` screenshots the game on a fixed seed after a fixed
number of ticks (`?seed=7&ticks=60`) in headless Chrome and checks each ground cell's colour on screen against the
grass biomass of the same meadow grown headlessly.

`node packages/tablet/seen-hands.ts docs/seen/hands` plays a scripted run of touches through Chrome's touch input on
the same fixed meadow and checks the before and after pictures against where the spirit walked in the game's state: every
touch that should send her did, once, to its cell, the ground where she then stood shows green, and the spirit stands at the
last tap.

`node packages/tablet/seen-standing.ts docs/seen/standing` shows her standing still, at 1280x800 on the desktop and at her
tablet's 1.5 pixel ratio: the weather's switch alone on the screen; walking through, which greens nothing; her greening dance
as she stops and the green spreading to its limit; a tapped flower; then, on desert, her green fading once she leaves, and
lasting where it was rained on.

`node packages/tablet/seen-look.ts docs/seen/look` screenshots the meadow fresh and lush with bees and rabbits at
1280x800, and close on a rabbit as her tablet's 1.5x panel draws it, for judging the look against Mick's pictures. The
ground checks below read each cell's green between the same frame painted all lush and all bare (`ground-seen.ts`,
through the game's `paintAll`), since the painted ground wears no one exact colour.

`node packages/tablet/seen-dances.ts docs/seen/dances` holds and steps through each of her two dances on the same fixed
meadow, a strip of pictures each: the ground greens as she dances, and it rains already as she begins to dance for rain.
`node packages/tablet/seen-weather.ts docs/seen/weather-switch` shows the weather's switch turning the whole map's weather.
`node packages/tablet/seen-cracks.ts docs/seen/cracks-remade/after` shoots the cracked ground at both sizes, close up, and coming in and going moment by moment. `docs/seen/softer-ground` holds the softer look (ADR-0051 D8) beside it.
`node packages/tablet/seen-plant-moves.ts docs/seen/plant-moves/after` lays each kind of plant's moments side by side at both sizes and close up: growing, tapped, drying, drowning and getting well.
`node packages/tablet/seen-sun.ts docs/seen/sun-remade/after` shoots the sun and its light as the rain stops, at both sizes, at dusk, close up and moment by moment.
`node packages/tablet/seen-night-sky.ts docs/seen/moon-remade/after` shoots the moon and stars at both sizes, close up, and as night comes on and goes.
`node packages/tablet/seen-loading.ts docs/seen/loading after` opens the game from a server that goes wrong on purpose, a case for each way a file, the script or the connection can fail, and says how long each took to open.
`node packages/tablet/seen-title.ts docs/seen/title` opens the title over a 1 Mbps connection, and over one that fails a file, at both sizes, and shoots each of its looks.
`node packages/tablet/seen-rain.ts docs/seen/rain-remade/after` shoots the rain clouds and the rain at both sizes, by night, close up, and
gathering and clearing moment by moment.

`node packages/tablet/seen-walk.ts docs/seen/walk` walks her several screens off one way by tapping, back, and off the
other way, and checks the land reaches every edge of each picture, on the way and at rest; that a tap held while the view
moves lands on what was under her finger as she touched; and that what she greened is there when she comes back.
The other checks here open the one-screen meadow (`?map=48`), whose view never moves.

`node packages/tablet/seen-ground.ts docs/seen/ground` shows the living ground on the same fixed meadow: it taps a
dirt patch through Chrome's touch input and checks the ground greened where the spirit then stood, in the game's state and on screen, then moves
the meadow on with no rain and checks the driest green that no water feeds holds for four minutes and then browns, minute
by minute, in both.

`node packages/tablet/seen-land.ts docs/seen/land` shows a fresh forest on the same fixed meadow, with some green and no water;
then she walks to low ground and switches on the rain, and it pools there, blue on screen, and has shrunk but not gone
five minutes later. Last, on the bigger map, it shoots the land where the old stream's valley and spring were.

`node packages/tablet/seen-river.ts docs/seen/river` shows the river on two seeds at 1280x800 and at her tablet's size: where she starts,
the river nearest there on an ordinary day, in rain, full and after a long drought, its uphill end by the mountains, its low end, the stones across it,
and a long walk along it, a picture every screen or so; and checks it is higher after rain, nearly dry after the drought, and that a tap up in the
mountains still walks her where she tapped. Run it with `--profiles desktop` and `--profiles tablet` to run its halves side by side.

`node packages/tablet/seen-water.ts docs/seen/water` lowers a hollow and raises a hill on the same fixed meadow, then
she switches on the rain: it runs down and pools in the hollow and the low ground, and left on it widens
those pools and leaves the land mostly dry, checked in the game's state and shown blue on screen. Two new games open on
different heights. Run it with `--profiles desktop` and `--profiles tablet` to run its halves side by side.

`node packages/tablet/seen-bees.ts docs/seen/bees` grows twelve blooms on the same fixed meadow without rain's pools, moves it on, and
screenshots it before any bee could come, as the first comes through the gap, with three bees, after a drought has left
one hungry, and when all have gone. Each picture with bees is set against the same frozen frame without them: what
differs must be the bees, each where the animal arrays put it, at the height its state says (high when well, low when
hungry). From the game's state it checks no bee came before the blooms held, and each came in and went out by the gap.

`node packages/tablet/seen-rabbits.ts docs/seen/rabbits` runs the same fixed meadow from its first tick, by touch at
1280x800 and at her tablet's 1.5 pixel ratio: a fresh forest draws no rabbit; a small hole dug off the glade is filled
by rain she switches on; she greens once and one rabbit comes in from the edge and grazes, the grass it eats going back to
dirt; it stays alone for minutes, until she greens much more and a second comes; a rabbit drinks at the water's edge,
and one digs a burrow and rests in it; then the forest is held dry and they go hungry and wander off by the nearest
edge, the burrow staying. Each picture with rabbits is set against the same frozen frame without them, each rabbit
where the animal arrays put it.

`node packages/tablet/seen-wants.ts docs/seen/wants` lets content, hungry and thirsty rabbits live at both sizes, and shoots each
scene and a sheet of them moment by moment, a letter to a row, for a fresh reader to say what each wants.

`node packages/tablet/seen-babies.ts docs/seen/babies` keeps a forest well at 1280x800 and at her tablet's size, and
shoots the first babies up out of the burrow, the same ones half grown, and the glade once eight rabbits live there.

`node packages/tablet/seen-foxes.ts docs/seen/foxes` keeps a forest well at both sizes till foxes den there, then runs the first
fox's scene and a later, plain hunt frame by frame and shoots each part. It checks that the scene has her walking, that taps in it
do nothing but the one it asks for, that it goes on without one, and that her walking is hers again. `?foxes=0` keeps foxes away.

`node packages/tablet/seen-home.ts docs/seen/home` grows her home at both sizes, a bed, its roof in the rain and the house, each on its day,
and shoots it coming up, a tap on it by day, and the night in it; then a second dusk from far off; and the leaf that bends over her bed in the rain (`--play leaf` for that alone). It checks that each comes in its day and stays where it was,
that a tap on the picture of it sends her in and out again, that taps in an event do nothing, and that her walking comes back. A held meadow has it only with `&home` or `&opening`.

`node packages/tablet/seen-swamp.ts docs/seen/swamp` lives beside a slow bend of the river at both sizes, rained on now and again, and shoots
the swamp's stages: nothing, the first lilies, their flowers, the frogs, a hop, a hollow of the land; then, with no more rain, the lilies
drooping, a sad frog, and the bend once they are gone. It checks the game's state at each.

`node packages/tablet/seen-water-life.ts docs/seen/water-life` lives there likewise and shoots a flood with no fish in it, the river's fish once
it has lasted, one leaping, a heron's visit part by part, and a fish as its water goes; and lives on for twenty minutes (`--long`) to see
that herons wipe out neither frogs nor fish.

`node packages/tablet/seen-burrow-trip.ts docs/seen/burrow-trip/after` sends a rabbit home to rest from before its burrow
and from behind it, at 1280x800 and at her tablet's size, and lays out every tick of it going in at the mouth, and coming
out, as strips to be looked at.

`node packages/tablet/seen-rain-bolt.ts docs/seen/rain-bolt` sets out five rabbits at both sizes, taps the switch to rain
and lays out their bolt, tick by tick, as strips, then taps back to the sun and lays out their coming out.

`node packages/tablet/seen-rabbit-night.ts docs/seen/rabbit-night` sets out seven rabbits at noon at both sizes, moves the
meadow on through dusk, night and dawn, and checks that they are out by day, home by dark and up again, with none lost.

`node packages/tablet/seen-health.ts docs/seen/health` plants eight flowers on the same fixed meadow and grows it three
minutes (stable), then from the same start weakens the sun so the rabbits overgraze it, and dries it out until it
collapses and the hush falls, and then taps the seed in a hand. Each picture's emblem tree, set against the same frozen
frame without it, is as green or yellow as its pose for the health reading says, and thinner when wobbling; the light,
read off the scenery's bushes, is as warm and bright as the mood for each reading says, in order. From the game's
state it checks the stable run never wobbled, the others did, the collapse came only after 20 s bare and empty, and
starting over gave a fresh, calm meadow.

`node packages/tablet/seen-day.ts docs/seen/day` shoots the same place in the morning, at noon, dusk, night and dawn, dry and
raining, well, wobbling and collapsed, at both sizes: a healthy dusk must be golden and night blue and still bright, a
collapsed forest ashen at every hour, and one cycle of the meadow's ticks must hold four seconds of night. The other picture
checks are lit as at noon.

`node packages/tablet/seen-emblem-tree.ts <out dir>` shoots the emblem tree itself where she starts, at six healths from balanced
to wobbling, at both sizes, and takes the health down and up again in small steps: no step may change its picture by much, and
well again it must be the picture it was.

`node packages/tablet/seen-sound.ts docs/seen/sound` opens the same fixed meadow in a Chrome whose autoplay wants a
user gesture, checks no audio runs before her first touch nor on its press, only from its release, then listens, each
time recording a clip of the whole mix (`sound-*.webm`) and measuring it and each voice: a fresh forest is silent;
greened and grown, the bees in view hum, all but too faintly to hear, and a long quiet follows; a rabbit running through grass rustles once
and no patter; rain is heard while it falls and not after; of a swamp's frogs, one croak is heard in forty seconds, faintly (the bees
left out of that clip and the rabbit's, as it would be their turn); a forest emptied by a drought, on land without rain's pools, is
silent; and the audio context is suspended while the page is hidden.

`node packages/tablet/seen-quiet.ts docs/seen/quiet after-grown 10 grown` plays ten minutes in real time, from the opening or in a
garden already grown, records what the tablet would play, and reads off how much of it is silent and how loud each sound is
(`docs/seen/quiet/README.md`).

`node packages/tablet/capture.ts docs/captures/<date>/session` is the arc's capture: one seeded session through every
end-state point, in a desktop browser (1280x800, a mouse) and a tablet-emulated one (1280x800 CSS at 1.5x, touch, the
CPU throttled 4x and 6x), recorded. She taps eight times and the spirit runs to each, a flower sown there through the game's state; stray taps rain on
them; the glade is greened and given a pond; the meadow grows; bees and then rabbits come through the gap, set against the same meadow grown
headlessly without them (more flowers with the bees, less grass with the rabbits); the sound plays; the sun goes and
a hungry rabbit hops out by the gap; the stable and wobbling readings are shot side by side; then her
rain switched on over the whole map, left on for ten minutes, then off and the land left to dry, the live game hidden and shown against its tick counter, and the target and headroom
crowds measured. `docs/captures/<date>/README.md` judges each point from it and the harnesses above.

`node packages/tablet/capture-round-four.ts <out>` plays one seeded session of the living forest at both sizes: her green,
a minute of rain, flowers, bees, a rabbit's burrow and sleep, then rain left on, which widens the pools and leaves the land
mostly dry, the rabbits sheltering till it stops. Run it with `--profiles desktop` and `--profiles tablet` to run its halves side by side.

`node packages/tablet/capture-round-five.ts <out>` plays new forests as a child would, by taps alone from the opening on, at both
sizes: a settler who keeps near where she began and a wanderer who taps anywhere, half an hour each. It tells how soon the flowers,
rabbits, babies and foxes come and how each hunt went; with `--leave` she then stops, till the land is desert, and comes back.
`--plays settler:7:desktop` plays one, so several can run side by side.

`node packages/tablet/capture-round-eight.ts <out>` plays new forests by taps alone for the eighth round's questions: a stander, whose
every stop is timed to its first green; a roamer, for how soon the river is found; and a leaver, who leaves the rain on for twenty minutes,
set against a switcher who does not, and a soaker whose rain never stops. Their rain and sun come at the times in
`packages/tablet/weather-turns.ts`. It draws only what it pictures, so a play takes minutes. `--plays` picks them, as above.

`pnpm play-forest <out>` is the play-test for how real the forest looks and grows (ADR-0053). Agents play it, and another judges it. It opens
three forests, the first mostly watched, at both sizes, and for each a player chooses every turn from the picture before it (watch, tap or the
switch: `packages/tablet/play-turn.ts`), the clock running on fast to the next. All the while it pictures the same three places, by the river, among
the pines and in the open, and counts what grows there; at the end it records four minutes of the sound, and runs `pnpm balance` to be read beside.
Whoever runs it starts it in the background and reads what it prints:

1. A `PLAYER` line for each forest, within half a minute. Give each to a fresh agent of its own, saying only what the line says.
2. A `JUDGE` line, once all are played and recorded. Give it to another fresh agent: never a player, nor whoever built what is judged. It gets the
   pictures, the first section of the arc's list (research_193915e2c822, read from the library, or from a file with `--list`) and fixed questions.
3. It checks that the judgement answers every question from pictures that are there, says where it is, and ends.

`--forests 1` plays one, for a change on its branch, and `--forests 1 --both` that one at both sizes; `--minutes` says how long. Animals coming to
her in gradual steps is marked not built yet, until the eleventh round has landed: then add `--animals`. Run it after each change to how the forest
looks or grows, never on every pull request. The first is in `docs/captures/2026-12-31/forest-play`. What it costs in tokens is there too.

`?girl` on the page's address, for a parent, draws the girl Mick locked where the flat one stands (ADR-0061). What she
plays for each thing the game asks is listed in `GIRL_PLAYS` (`packages/look-and-sound/src/locked-girl.ts`), stand-ins and what is not yet made included. `node packages/tablet/seen-locked-girl.ts <out>` sets the two beside each other (`docs/seen/girl-in-the-meadow`), and
`perf.ts --girl 1` measures the game with her. `node packages/tablet/seen-girl-dances.ts <out>` takes her opening and her rain frame by frame
(`docs/seen/girl-dances`).

`node packages/tablet/perf.ts docs/perf` measures the frame budget (`docs/perf/README.md`): the game crowded to the
research pass's target of 50 animals and 300 plants (`?crowd`) and its 2x headroom (`?crowd=100:600`), unthrottled and
CPU-throttled 4x and 6x in headless Chrome on the box's GPU, read through the game's own `?perf` reading (fps,
p50/p95/p99 frame times, the main thread's work and the meadow's tick rate); then the target crowd held still,
screenshotted, and every animal and plant counted in the picture where the meadow puts it. `?perf` on the published page
shows the same numbers in a small corner panel for a parent; she never sees it. On a coarse-pointer device (her tablet)
the game draws at most 30 frames a second, for its battery and warmth (a `?perf` page draws uncapped, to read what the
device can hold); `?fps=N` sets another cap, `?fps=0` none.
