# Game rules

These files run in Node and in the browser, so they use no DOM, clock or `Math.random`. Time arrives as `atMs` and `nowMs`. Chance comes from `createRandom(seed)`. `randomSeed()` is the one exception, and only callers outside this folder use it.

The order of draws from a `Random` is part of the rules. An extra draw in the middle changes everything drawn after it, so add new draws last.

## Minigames

Each file exports a layout function and a create function. The layout is everything the seed decides (paths, targets, words, notes). The scene draws from the layout, so the game and the picture agree. `create...` returns a `Minigame`, fed by `input` and `advanceTo`.

Two seeds have to give layouts that a player sees as different, but about as hard. Try a new layout on a few thousand seeds, and look at a dozen of them drawn side by side.

Scores run from 0 to 1. Players see efficiency, 0 to 100, through `toEfficiency`. Report every gain and loss through `createScoringLog`, because popups, sounds and watchers read its events.

| Need | Use |
|---|---|
| Score for speed, or a par time and time limit | `speedScore` in `minigames/minigame.ts`, `minigames/par-time.ts` |
| Perfect, great, good or miss by timing | `minigames/timing.ts` |
| Typed letters and typos | `minigames/typing.ts` |
| A game decided by one shot | `minigames/one-shot.ts` |
| "1 typo", "no typos", "A, B and C", percentages | `wording.ts` |
| First, last or nth item that must exist | `lists.ts` |
| Which notes a song has | `minigames/chart.ts` |
| Clamping, distances, polylines | `geometry.ts` |
| Confused's flipped mouse | `aimPoint` in `arena.ts` |

## Adding an ability

The compiler asks for most of it once a new minigame kind is in `AbilityMinigame`. These it can't catch:

- `ABILITY_RULES` in `fight/rules.ts` is keyed by plain string. An ability with no entry shows no amount on its card, and a unit test fails.
- A bard ability with no song in `client/sound/song-parts.ts` plays the anthem.
- `EASED_SETTINGS` in `boost.ts` accepts an empty entry, which makes Anthem do nothing for that minigame.

## Adding a dragon attack

Add it to `AttackKind`, and the compiler finds most of the rest. Then put it in `FIGHT_SETTINGS.dragon.turns`, or the dragon never uses it. Teach it to `movesOfSkill` in `test/support/defense-players.ts`, so the balance tests cover it.

A defense's `judge` is called again on every frame with all moves so far, so it must be a pure function of them. `leastDamage` is what a perfect defense still takes, and a `Verdict` adds damage only for a mistake.

An attack for two or three players has to need teamwork, and it also has to work for someone alone, in practice or as the last one standing. `alone` in `ATTACKS` holds the text for that. A teammate's moves arrive about 0.1 to 0.2 seconds late, so judge by each move's `atMs`, and don't make a rule depend on what a player could see of their teammate at that instant.

## Fight

The functions in `fight/fight.ts` take a `FightState` and return a new state with events. They work on a cloned draft, so changing the draft is fine. Each event carries `after`, the state at that moment, so the client can move a health bar when the hit lands instead of all at once.
