# Skill Check

A browser game for two to four friends. The party fights one boss together in turn-based combat. Every action is a short skill minigame, and how well you play it sets how strong the action is. When the boss attacks, one to three of you defend together in another minigame. The other players watch live.

The full design is in [PLAN.md](PLAN.md). The game is built one milestone at a time, and the plan lists them.

## Set it up with Claude

Install [Claude Code](https://claude.com/claude-code), open it in an empty folder, and paste this prompt. On Windows, run Claude Code inside WSL.

```text
Set up skillcheck from https://github.com/Pinilla/skillcheck on this computer for me.
Read its README first. Ask me when a step needs a choice, and ask before you
install system software, change the firewall or use sudo.

1. Check that git and Node 24 or later are installed. If not, help me install them. Clone the repo.
2. Run `npm install`, `npm test` and `npm run build`. Stop and tell me if one fails.
3. Start the game with `npm start`.
4. Check that http://127.0.0.1:3500 answers, and have me open it. Set PORT if something else uses 3500.
5. Ask how I want to open it, and set up only that:
   - Only on this computer. This already works.
   - From other devices on my home network. Set HOST=0.0.0.0, allow the port in the firewall for the local network only, and give me the address to open.
   - From anywhere. Keep HOST=127.0.0.1 and put a reverse proxy with HTTPS in front, on a domain I own. deploy/ has an example systemd unit and nginx block. Replace the example.com names, the certificate paths and the path to Node.
6. Ask if it should start when the computer starts, and set that up if I say yes.
7. Finish by telling me the address, how to stop, start and update it, and what to back up.

Things to know:
- There is no login. Anyone who can open the address can make a room.
- Each player needs a computer with a keyboard and mouse, and Chrome or Firefox.
- If I put it on the internet, make sure the proxy passes WebSocket connections.
- What to back up: nothing. Rooms live in memory and end when the server stops.
```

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

`npm test` runs the unit tests in `test/unit`. Add `?seed=<number>` to the page address to make every practice run use that seed, which is how the browser tests know where the path and target will be. `npm run test:e2e` builds the client, starts the server on port 3599, and runs the Playwright tests in `test/e2e` in headless Chromium. `npm run format` fixes formatting, and the pre-commit hook runs it.

## Layout

| Path | Contents |
|---|---|
| `src/game` | Game rules with no drawing: abilities, scoring, and each minigame as a state machine fed timestamped mouse input. Minigames are built from a seed, so the same seed and input give the same result anywhere. `defenses` holds the dragon's attacks, and `fight` the turns and damage |
| `src/server` | The Node server. It serves the client and answers `/healthz` |
| `src/client` | The browser game, drawn with code on a 2D canvas. Menus and result panels are HTML over the canvas |
| `scripts/build.ts` | Bundles the client and copies `styles.css` into the page. Bundles get a content hash in their name and are cached for a year, and `index.html` is always revalidated |
| `deploy` | Example systemd unit, nginx block and deploy script for a Linux server |

## Deploying

`deploy/` has an example systemd unit, nginx block and deploy script for a Linux server. They expect Node in `/opt/node`, the app in `/opt/skillcheck` and a system user named `skillcheck`.

```sh
deploy/deploy.sh
```

It pulls `main` into `/opt/skillcheck`, installs, builds, runs the unit tests, restarts the service and checks `/healthz`. Set `SKILLCHECK_REPO` to a local clone to deploy unpushed local commits.

## License

MIT. Art and sound from other people will be listed with their licenses in `CREDITS.md`.
