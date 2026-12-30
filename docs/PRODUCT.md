# Product

**Core loop:** choose an army, outplay the opponent on the 112-square board piece by piece, and use the experience you earn to unlock commanders and face a stronger bot.

## First release (1.0)

In:

- Complete rules: 11 × 10 board with two citadels, 56 pieces, twelve kinds, pawns that promote to their own piece, king swap, citadel draw, pawn of pawns
- Bot with four levels, online play with a room code, two players at one table
- 3D and 2D board, day and night, opening replay of 36 half-moves on the home page
- Levels, eight commanders, eight badges, kept in the browser
- English, Turkish, Russian

A game takes 20 to 60 minutes. Progress to the last commander (level 6, 1,500 experience) takes about ten wins against the two stronger bots.

Later, not promised: accounts and rating, matchmaking with strangers, puzzles, tournaments, native apps. There is no money, no purchase and no chance-based reward, so there is no economy to balance.

## Target

| | |
| --- | --- |
| Platform | Browser: Chrome, Firefox and Safari on desktop and phone, two latest major versions, WebGL 2 |
| Input | Mouse and touch; full keyboard and screen reader support on the 2D board. No gamepad |
| Weakest target device | A laptop with integrated graphics from 2020 (Apple M1 or Intel Iris Xe) and a phone from 2021 |
| Frame rate | 60 fps; the renderer lowers its resolution when frames stay above 21 ms |
| Without WebGL 2 | A message, and the whole game on the 2D board |

## Budgets

Measured on 30 December 2026 with `node tools/measure.mjs` against the production image: Apple M1 Pro with 16 GB, Chromium 160, 1440 × 900 at double pixel density.

| | Limit | Measured |
| --- | --- | --- |
| First download, until the menu scene is ready | 40 MB | 38.2 MB; 0 MB on the second visit (normal profile; private windows keep a smaller cache) |
| Time to the menu scene on a local network | 5 s | 2.4 s; second visit 1.5 s |
| GPU memory for textures and render targets | 500 MB | 451 MB |
| Draw calls, triangles in a match | 200, 5 million | 78, 2.0 million |
| Draw calls, triangles in the menu | 200, 7 million | 187, 6.7 million at most |
| Median and slowest 1% of frames in a match | 17 ms, 34 ms | 16.7 ms, 16.8 ms |
| Slowest 1% while scrolling the opening | 34 ms | 33.3 ms |
| JavaScript heap growth over ten match and menu rounds | 10 MB | 0.5 MB; no texture or buffer leaked |

Not measured yet: a real phone and a 2020 laptop with integrated Intel graphics.

A full match against the bot, from a clean profile to the result, reward and saved badges, was played on the production image with `node tools/playthrough.mjs` in Chromium 160, Firefox 162 and WebKit 27.2 (the engine of Safari), all ending in checkmate.

## Difficulty

Neighbouring bot levels played six games against each other with their real thinking time (`node tools/ladder.mjs 6`; a game still open after 160 half-moves goes to the side with more material):

| | Stronger side wins | Draws | Losses |
| --- | --- | --- | --- |
| Soldier against Apprentice | 6 | 0 | 0 |
| General against Soldier | 5 | 1 | 0 |
| World Conqueror against General | 5 | 0 | 1 |

Rewards follow the difficulty: a win is worth 40 points times the level of the bot, online counts as level 3, a draw half and a loss a fifth.

## Direction

Photorealistic miniature on a carved walnut board, in the light of a tent lantern, moonlight or the July sun over Ankara, 1402. Sound is a real place first: wind, a distant camp, crickets or birds; music stays low during a match. Text is short and the interface steps back. The look was agreed on mockups and tried in the real scene together with sound before the screens were built.

## Accessibility

Marks on the board differ in shape as well as colour (diamond: can move here, solid corners: can capture, open corners: selected or last move). Settings has separate volumes and a "Less motion" switch that follows the system setting until it is changed. The game has no speech, so there is nothing to subtitle; every event that makes a sound is also shown.
