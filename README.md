# Skill Check

A browser game for two to four friends. The party fights one boss together in turn-based combat on a grid. Every action is a short skill minigame, and how well you play it sets how strong the action is. The other players watch your minigame live.

The full design is in [PLAN.md](PLAN.md). The game is built one milestone at a time, and the plan lists them.

## Running it locally

Node 24 runs the TypeScript directly. The client is bundled with esbuild into `dist/client`, which the server serves.

```sh
npm install
npm run build
npm start
```

Then open http://127.0.0.1:3500. Set `PORT` to use another port.

## Checks

```sh
npm run typecheck
npm run check-format
npm test
npm run test:e2e
```

`npm test` runs the unit tests in `test/unit`. `npm run test:e2e` builds the client, starts the server on port 3599, and runs the Playwright tests in `test/e2e` in headless Chromium. `npm run format` fixes formatting, and the pre-commit hook runs it.

## Layout

| Path | Contents |
|---|---|
| `src/server` | The Node server. It serves the client and answers `/healthz` |
| `src/client` | The browser game, drawn with PixiJS |
| `scripts/build.ts` | Bundles the client. Bundles get a content hash in their name and are cached for a year, and `index.html` is always revalidated |
| `deploy` | The systemd unit, nginx block and deploy script for server1 |

## Deploying

On server1:

```sh
~/skillcheck/deploy/deploy.sh
```

It pulls `main` into `/opt/skillcheck`, installs, builds, runs the unit tests, restarts the service and checks `/healthz`. Set `SKILLCHECK_REPO=~/skillcheck` to deploy unpushed local commits.

## License

MIT. Art and sound from other people will be listed with their licenses in `CREDITS.md`.
