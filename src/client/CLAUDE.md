# Client

One canvas fills the window, with HTML panels over it in `#ui`. `openScreen` owns the only animation loop. `screen.show(picture)` adds a picture to it and returns a function that removes it. `showInArena` does the same in arena coordinates, 960 by 540 at any window size.

## Where things are

- `practice/` and `room/` are the two ways to play. `fight/` is the fight inside a room.
- `minigame-session.ts` pairs each game with its scene, sounds and intro. `minigame-runner.ts` feeds a session the player's input, `recording-session.ts` also sends it, and `watch-runner.ts` replays someone else's.
- `minigame-scenes/` and `defense/*-scene.ts` draw a state. A scene decides nothing about the score. If it needs a number that affects play, put it in the layout or state in `src/game`.
- `defense/defense-session.ts` runs a dragon attack for defenders and watchers alike. It holds a teammate's verdict back for a moment, because their moves arrive late.

## Panels

- Build HTML with `element` and `button` from `dom.ts`, which set text safely, and use `menu-parts.ts` for ability cards and rows of buttons. `message-panel.ts` and `result-panel.ts` are whole panels.
- Wording for turns and revives is in `room/turn-wording.ts`.
- `styles.css` has every style. The build copies it into the page. Canvas colors are separate, in `art/colors.ts`.

## Gotchas

- Time input by `event.timeStamp`, on the same clock as `performance.now()`. A handler can run late, and the timing games would notice.
- `data-scene`, `data-phase`, `data-attack` and the other attributes on `body` drive the CSS, and the browser tests wait for them.
- Unit tests import `replay.ts`, `arena-layout.ts`, `room/turn-wording.ts` and `sound/song-parts.ts` in Node. Those files and their imports must load without `localStorage`, `document` or `AudioContext`. That is why `sound/voices.ts` is handed its audio output.
- A song's notes come from the beat times in its chart, which keeps the music and the arrows together.
