# Timur Chess

Photorealistic 3D browser game of Timur chess, live at <https://timur-chess.mucahid.dev>. Product scope is in [docs/PRODUCT.md](docs/PRODUCT.md), asset sources in [ASSETS.md](ASSETS.md).

## Stack

Next.js 16 (App Router), React 19, next-intl, three.js (WebGL 2), Zustand, `ws`, Zod, TypeScript, Vitest, Playwright, npm. Node 24 (`.nvmrc`, `package.json`); exact versions are in `package-lock.json`. There is no database, no account system and no secret.

Deliberate departures from the usual setup:

| Choice | Why |
| --- | --- |
| npm instead of pnpm | One small package; the public README should work with what ships with Node |
| oxlint instead of ESLint | typescript-eslint does not support TypeScript 7 yet |
| Public repository | The game is open source under MIT |
| No admin panel | Nothing to operate: rooms live in memory and profiles live in the player's browser |
| No analytics, no consent banner | Nothing is measured, so there is nothing to consent to |
| No Git LFS | `public/assets` is about 30 MB and its largest file is under 2 MB, the trailer in `docs` is 10 MB; originals stay outside Git in `art/` |
| Plain CSS (`src/style.css`) instead of Tailwind and shadcn/ui | The interface is a few drawn screens over a 3D scene; a component kit would be overridden everywhere |
| `src/engine`, `src/game`, `src/three`, `src/ui` instead of `features/<module>` | There is one feature, the game. The split follows what may touch the DOM and the graphics card |
| Fontsource instead of `next/font` | Both are self-hosted; Fontsource was simpler with three families in Latin and Cyrillic |
| No `/api/v1` and no public status route | The routes serve only the game's own page, and client and server ship in one image |
| Clouds, heights, light maps and the icon sheet stay WebP | GPU formats leave steps in the height map and colour rings in smooth gradients |
| CSP allows inline scripts | Pages are static, so a per-request nonce is not possible; no outside origin is allowed |

## Layout

| Path | Contents |
| --- | --- |
| `src/engine` | Rules, notation, bot. Pure functions, no DOM, no three.js |
| `src/game` | Match flow (`store.ts`), save (`profile.ts`), settings, audio, online connection, crash reports |
| `src/three` | Scene: board, pieces, hill, sky, effects, `stage.ts` (loop, camera, input) |
| `src/ui`, `src/app` | Screens; pages and API routes |
| `server` | Online game server. It decides rules, turn and clock; `start.mjs` runs it together with Next.js |
| `messages` | Texts in English, Turkish and Russian |
| `tools` | Asset preparation and measurement scripts; `art/` (not in Git) holds the originals |

## Rules

- Comments are in Turkish and explain why, not what. User-facing text lives only in `messages/*.json`, in all three languages.
- Motion uses elapsed time, never a per-frame step.
- `public/assets` URLs go through `asset()`; their version is a hash of the folder, so a changed file is never served from an old cache.
- Textures ship as KTX2 and meshes as Meshopt glTF. After changing an original in `art/webp`, run `node tools/ktx2.mjs textures` or `models`.
- Everything a client sends passes a Zod schema first (`server/messages.ts`, `src/app/api/crash/route.ts`).
- A new field in the save must have a default in `parseProfile`; a changed meaning needs a new `VERSION` and a migration test.
- The Timur epithet that mocks his disability is not used anywhere.

## Commands

| Command | Purpose |
| --- | --- |
| `npm run dev`, `npm run server` | Web on 5317, online game server on 5318 |
| `npm run check` | Lint, types and unit tests |
| `npm run e2e` | Browser tests; they need a GPU and run only on a developer machine |
| `npm run build`, `npm start` | Production build and server |
| `node tools/measure.mjs` | Frame times, load, memory and browser checks on a running build |

`git commit` runs `npm run check` and `npm run e2e` through `.githooks/pre-commit`. **Browser tests never run in Coolify**; the image runs lint, types, unit tests and the package audit.

## Deployment

| | |
| --- | --- |
| Domain | `timur-chess.mucahid.dev` (Cloudflare DNS and Tunnel, Always Use HTTPS, TLS 1.2 or newer) |
| Cloudflare needs | A public hostname on the tunnel that points to the port below, and a cache rule that makes `/assets/*` on this host eligible for cache. Without the rule `.glb` and `.ktx2` files come from the home connection every time (about 1 MB/s for all players together); asset addresses carry a content version, so nothing has to be purged. A configuration rule turns off Real User Monitoring on this host, because Cloudflare otherwise adds its analytics script to every page, which the privacy text rules out and the CSP blocks |
| Host | Coolify, project `mucahidyazar`, environment `production`, application `timur-chess` |
| Trigger | Push to `main` through the Coolify GitHub App. It is the only trigger; there is no deploy token or webhook of our own |
| Build | `Dockerfile`; build arguments `SITE_URL` (has the production default) and `SOURCE_COMMIT` (from Coolify). No secret is a build argument |
| Port | `<server address>:10109:3000`; the game server listens on 127.0.0.1:5318 inside the container |
| Health | Image `HEALTHCHECK` asks `/api/health?ready`, Coolify asks `/api/health`. Readiness fails when the online game server does not answer |
| Runtime values | `src/env.ts` checks them at start: a missing or broken value stops the process and names the variable, never its value. Defaults are in the `Dockerfile`, except `SITE_URL`, which Coolify sets; `.env.example` explains each one. `WS_ORIGIN` is also read at build time for the `/ws` rewrite, so changing it needs a new build. Coolify's Environment Variables page is the place to override them. Values are hidden in logs |
| Migrations | None |

### Deploy

1. Check in Coolify that no other deployment is running; the server builds one at a time.
2. Commit (the hook runs all tests) and push `main`.
3. Coolify shows "Success" even when the new container crashes at start, because the fixed host port replaces the old container first. So check the public address: `curl -s "https://timur-chess.mucahid.dev/api/health?ready"` must return 200 and the new commit in `release`.

A deploy ends online games in progress, because rooms live in memory. The health answer of the game server shows the number of open rooms.

### Roll back

Coolify → `timur-chess` → Rollback → pick the previous image (its tag is the commit). The API does the same: `POST /applications/<uuid>/rollback` with `{"commit": "<full commit>"}`. It takes about 40 seconds, with a few seconds of 502 in between. The next push to `main` moves forward again. If the image is gone, run `git revert <commit>` and push. Then check readiness as above. Saves are compatible backwards: older versions ignore the `v` field and unknown fields.

### Secrets

There are none in use. `ERROR_ALERT_WEBHOOK_URL` is optional and is one if set: server errors are then posted there as `{"text": ...}`, at most once in ten minutes; rotate it at the receiving service. If another one is added, it goes to Coolify's Environment Variables as a runtime value and gets a row here with how to rotate it.

### Watching

Coolify marks the container unhealthy when readiness fails. From outside the house, `.github/workflows/uptime.yml` asks for public readiness every few minutes and GitHub e-mails the owner when it fails; it runs no tests and deploys nothing. GitHub stops scheduled jobs after 60 days without a commit, so turn it on again after a long pause. Crashes reach the container log as one JSON line each (`event: client-crash` or `server-error`) with the release, browser family and device family, and no personal data.

### First weeks after a release

- Look at the crash lines and GitHub issues every day in the first week, then weekly.
- A fault that stops play: roll back first, then fix. Smaller faults: collect them into one patch release and raise the patch number in `package.json`.
- Before a patch, open a save written by the live version with the new build; `test/profile.test.ts` holds one from each format.

### Dependencies

Dependabot opens grouped npm updates weekly and base image updates monthly. Merge them only after `npm run check`, `npm run e2e` and a look at the scene. High and critical audit findings stop the image build.

<!-- BEGIN:nextjs-agent-rules -->

## This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->

<!-- BEGIN:nextjs-agent-upgrade -->

## Next.js upgrade reminders

Upgrade reminders emitted by this project's installed Next.js CLI during `next dev` or `next build` are part of the `experimental.agentUpgrade` workflow. Follow these reminders' instructions while respecting user instructions declining upgrades.

<!-- END:nextjs-agent-upgrade -->
