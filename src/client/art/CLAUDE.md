# Art

A cartoon with thick ink outlines and flat colors, drawn by code. The owner rejected mixed styles, so everything new uses the same brush. There are no image files.

## Drawing

- `createBrush(ctx, scale)` draws every shape. `solid` is a shaded fill with an outline, `flat` a fill alone, `fused` several shapes with one outline around them, and `rimmed` a colored line with an ink edge. Pass the scale you draw at, and outlines keep an even weight.
- `brush.ts` makes the shapes: `blob` (a smooth closed curve), `tube` (a limb), `oval`, `polygon`, `star`, `polylines`, and `svg` for path text.
- Shared colors are in `colors.ts`. A color that only one drawing uses stays in its file.
- `paintedOnce` in `still.ts` keeps a background that doesn't change. Redrawing one every frame is slow, above all in CI, which has no GPU.

## Characters

- A `Character` draws itself from a `Pose`, a set of numbers for its joints. (0, 0) is the ground between its feet. The heroes face right, and the dragon faces left.
- A `Clip` is a move: a few poses with times. Its poses are offsets from the resting pose, so 0 means "as at rest".
- A cue in a clip runs at a set time. Landing a hit from a cue keeps the damage, sound and health bar on the frame where it connects.
- `pointAt(x, y)` turns a place on a character into a place in the arena.
- A new joint goes in `STILL` in `actor.ts`.
- `person.ts` has the body, face and moves that the human heroes share. The troll and the dragon have their own.

`effects.ts` uses `Math.random` for sparks and dust. That is fine there, because nothing in this folder affects the score.

After changing a drawing, take a screenshot and look at it. No test notices a wrong picture.
