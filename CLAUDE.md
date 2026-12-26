# Skill Check

A co-op boss fight in the browser. `src/game`, `src/server`, `src/client`, `src/client/art` and `test` each have a CLAUDE.md with the rules for that folder. Read the one for the folder you're changing.

## How a turn travels

`src/game` holds every rule and runs in both the browser and the server.

- **Minigame** (a player's action). The active player's browser runs it, records timestamped steps and sends them through the server. Watchers replay those steps on the same seed. The server trusts the result it receives, because the players are friends.
- **Defense** (a dragon attack). Every browser and the server judge it from the same seed and the same moves. The server's verdict counts.

So a rule has to give the same answer everywhere from the same seed and input.

## PLAN.md

It holds the rules as they are now. Search it for the ability, attack or class you're changing instead of reading it whole.

- Part 4 has the fight rules by topic, and ends with ideas the owner tried and dropped.
- Part 10 says what Claude decides alone and what to ask the owner first.
- When a rule or number the plan states changes, replace it in the plan in the same PR. Don't add a dated section of changes. The git history keeps the old rule.

## Code style

- Modules have few exports, and many small private functions named for their one job.
- Each rule lives in one place. Look for a helper before writing one. The folder files list where they are.
- Two behaviours are two functions, not one function with a boolean switch.
- Names explain the code, so files have no comments.
- Every `if`, `else` and loop body has braces on its own lines.

## Before a PR

Run `npm run typecheck`, `npm run check-format`, `npm test` and `npm run test:e2e`. The repo is public, so keep real addresses and names out of code, docs and commits, and use example.com.
