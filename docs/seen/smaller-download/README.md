# The game's first download, made smaller

What the game fetches before its first view, as GitHub Pages sends it (the script and models gzipped), before
(main at 87fff8c) and after:

| | before | after |
|---|---|---|
| the flattened pieces' 63 pictures | 3.84 MB, PNG | 0.84 MB, WebP |
| the ground's two pictures, WebP | 1.01 MB | 0.48 MB |
| the models | 0.44 MB | 0.44 MB |
| the script | 0.29 MB | 0.29 MB |
| **in all** | **5.58 MB** | **2.05 MB** |

- The pieces' colours and facings are lossy at quality 90, their alpha exact. The ground is made afresh at quality 80, not 90.
- Depth is lossless, in 8 bits: the browser never read more than 8 of the old pictures' 16. It cut off the rest where these are
  rounded, so up to 18 in a hundred of a picture's pixels are one step in 255 apart, under a hundredth of a cell.

`node packages/tablet/seen-download.ts <before's build> <after's build> docs/seen/smaller-download` measured this, and set the
two games' pictures against each other, held at the same frame. [download.json](download.json) holds it all. The same build pictured
twice came out the same, so every difference is the pictures' own: under 0.8 of 255 on average, with fewer than one pixel
in a thousand more than 8 off. Each picture is a crop where the two differ most, before above and after below:

| | as it opens | a minute on |
|---|---|---|
| 1280x800 | [desktop](desktop-fresh.png) | [desktop](desktop-a-minute-on.png) |
| the tablet's 1.5 device pixels | [tablet](tablet-fresh.png) | [tablet](tablet-a-minute-on.png) |

## The frame budget

Not read on a graphics card: on 2026-12-31 the box's driver and its library were of different versions, so Chrome drew in software,
where every build misses the budget. Nothing the card draws has changed, though: each picture reaches it at the same size and in the
same format, and no shader changed. In software, the crowd of 50:300, unthrottled, three readings of 6 s each by turns:

| | before | after |
|---|---|---|
| fps | 7.5, 6.5, 6.9 | 7.6, 7.5, 5.6 |
| work mean ms | 12.7, 15.1, 13.8 | 11.9, 12.3, 14.5 |
