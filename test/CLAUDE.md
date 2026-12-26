# Tests

Each test covers one behaviour, and its name says which. `unit/` runs in Node in seconds. `e2e/` builds the client and plays it in headless Chromium, which takes minutes.

One file: `node --test test/unit/whack.test.ts`, or `npx playwright test room`. One browser test: `npx playwright test -g "part of its name"`.

## Browser tests

- Import `test` from `support/browser-players.ts`. Its `page` and `newPlayer` fail the test on any page error. `newPlayer()` opens another player in their own browser context.
- `?seed=4242` (`SEED`) fixes every layout, so a test works out where the target or path is from the same layout function as the game.
- Wait for `data-scene` or `data-phase` before sending input. In a room, wait on the page that will get the input, since the other player's page can be ahead.
- CI draws without a GPU and runs several times slower. A test that has to finish a timed minigame quickly will fail there. Test the scoring in `unit/`, and use the browser to check that input arrives and the result shows.

## Balance tests

`support/defense-players.ts` plays any dragon attack at a skill from 0 to 1. `unit/defenses.test.ts` runs it at 1 to prove that every attack can be defended without a mistake. The last test in `unit/fight.test.ts` plays whole fights with it: a party at 0.85 has to win, and one that does nothing has to lose. Run both after changing any number.
