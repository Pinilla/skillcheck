# Server

Rooms live in memory. A restart, so also a deploy, ends every room and fight.

| File | Job |
|---|---|
| `rooms.ts` | Connections, joining, leaving, dropping out, and which function handles each message |
| `turn-requests.ts` | Whether a player may do what they asked, then starting it |
| `room-turns.ts` | One minigame from start to finish, including the two halves of a revive |
| `room-fight.ts` | Fight updates, and starting and resolving defenses |
| `defense-run.ts` | Waiting for defenders, their moves and the time limits |
| `room.ts` | The `Room` types, and sending to one player or everyone |

Rules belong in `src/game`. Here a request asks the rules for a refusal, passes it to `refuse`, and otherwise sends the result to the room.

- A new message needs its type in `src/game/protocol.ts`, a parser in `client-messages.ts` and a handler in `rooms.ts`. The parser rejects anything malformed, so handlers can trust their input.
- Someone who drops keeps their seat, with `peer` undefined, and gets it back with their player id. Someone who leaves is out of the fight.
- Everything waiting on a player needs a time limit or a drop-out path, or one closed tab stops the fight for everyone.
- `static-files.ts` serves the file types that the build emits. A new type needs an entry in `CONTENT_TYPES`.
