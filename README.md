# Timur Chess

A photorealistic 3D browser game of Timur chess, the great medieval chess variant with 112 squares, two citadels and 56 pieces. Emir Timur and Sultan Bayezid sit down at the board in a tent above the plain of Ankara, July 1402, and you take one side.

**Play it at [timur-chess.mucahid.dev](https://timur-chess.mucahid.dev).** There is a [45-second trailer](docs/trailer.mp4).

![The opening scene at night](docs/menu-night.jpg)

## Features

- The full game on an 11 × 10 board with two citadel squares: giraffes, camels, elephants, war engines, and pawns that each promote to a different piece
- Three ways to play: a bot with four strengths, online with a room code, or two players at the same table
- A 3D board and a flat 2D board on the same squares; the 2D view works with a keyboard and a screen reader
- Day and night, with a time-lapse in which the sun and moon follow their path over Ankara
- Profile, levels, commanders and badges, kept in the browser with no account
- English, Turkish and Russian

| Day | Match |
| --- | --- |
| ![The camp by day](docs/menu-day.jpg) | ![A match in 3D](docs/match.jpg) |

## Getting started

You need Node.js 24 or newer and a browser with WebGL 2. Without WebGL the game falls back to the 2D board.

```bash
git clone https://github.com/mucahidyazar/timur-chess.git
cd timur-chess
npm install
npm run dev
```

Open <http://localhost:5317>. For online play, also start the game server in a second terminal:

```bash
npm run server
```

| Command | What it does |
| --- | --- |
| `npm run build`, `npm start` | Build and serve the production version |
| `npm run check` | Lint, types and unit tests |
| `npm run e2e` | Browser tests with Playwright (`npx playwright install chromium` once); they need a GPU |
| `npm run lab` | Model test pages, for example <http://localhost:5319/dev/stage.html> |

Every setting has a working default; [`.env.example`](.env.example) lists them. To run the production version with online play in one container:

```bash
docker build --build-arg SITE_URL=https://chess.example.com -t timur-chess .
docker run -p 3000:3000 timur-chess
```

## Languages

English lives at `/`, Turkish at `/tr` and Russian at `/ru`, using [next-intl](https://next-intl.dev). The texts are in [`messages/`](messages). Corrections from native speakers are welcome, especially for Russian.

## Project structure

| Folder | Contents |
| --- | --- |
| `src/engine` | Rules, notation and the bot |
| `src/game` | Match flow, profile, settings, audio and the online connection |
| `src/three` | The 3D scene: board, pieces, hill, sky, effects |
| `src/ui`, `src/app` | Screens and pages |
| `server` | WebSocket server for online play |
| `docs` | [Product scope and measurements](docs/PRODUCT.md), pictures, trailer |
| `tools` | Scripts that prepare models, textures and sounds |

Built with Next.js, React, three.js, Zustand and TypeScript.

## Contributing

Issues and pull requests are welcome. Please run `npm run check` before you open a pull request. Code comments are in Turkish; English is fine too.

## License

The code is available under the [MIT License](LICENSE). Models, textures, sounds and fonts have their own terms, listed in [ASSETS.md](ASSETS.md).

## Contact

Bugs and ideas: [open an issue](https://github.com/mucahidyazar/timur-chess/issues) or write to contact@mucahid.dev.

Made with 💜 by [mucahid.dev](https://mucahid.dev)
