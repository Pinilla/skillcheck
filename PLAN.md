# Skill Check

The game is called Skill Check.

This file collects the decisions from the planning talks on 2026-11-28. Claude builds the game from it, one milestone at a time.

## 1. Concept

Two to four adult friends fight one boss together in turn-based combat, face to face with it like a classic Final Fantasy.

- When a player picks an action, they play a short skill minigame. The score sets how strong the action is. Scores past set thresholds count as crits.
- When the boss attacks, one, two or three players defend together in a minigame of their own. How well they play sets the damage they take.
- The other players watch every minigame live as it is played.
- The encounter ends when the boss dies or every player dies.

The game had a tactics grid with movement and action points until 2026-12-24. The owner didn't like the grid, so defense minigames replaced it. The rules are under "The fight without a grid" in part 4.

### Turn order

Turns go in a fixed rotation with no speed stat, so every player gets the same number of turns.

A round is a player phase followed by an enemy phase. Every player uses one ability, then the boss attacks twice, then the next round starts.

Players act in a fixed order within the player phase for now.

### Design risks

- Waiting. Each player watches up to three minigames for every one they play. Minigames must be short, probably under 10 seconds, and fun to watch.
- Live watching. Every player's screen shows the active player's minigame as it happens, so the game needs real-time networking inside the turn-based flow.

## 2. Scope

- The first version has one boss.
- Each fight stands alone. Nothing carries over between fights, so there are no levels, gear or saved characters.
- A fight lasts about 3 to 10 rounds, depending on how many play and how well.

## 3. Platform and tech

- A browser game at a web address, played in Chrome or Firefox on Windows and Linux desktops. Each player is on their own computer. Nobody installs anything, and a deploy reaches everyone on their next page load.
- Two to four players per fight.
- Private game for the owner's friends. No Steam release planned.
- The server runs on server1, so friends can join without the owner's desktop being on.
- The group talks over its own voice chat during play.
- Minigames run on the player's own machine, because they need tight timing that network lag would ruin. The server receives the result.

### Proposed stack, Claude's call unless the owner objects

- TypeScript for both client and server, following the owner's code style: oxlint with `curly: "all"` and Prettier at print width 100.
- The client draws with a 2D canvas library such as PixiJS.
- A Node server on server1 talks to clients over WebSockets and owns the fight state, which covers turns, health, positions and boss decisions. Clients send actions and minigame results, and the server applies them.
- Each minigame starts from a seed the server sends, so every client generates the same targets, paths and notes. The active player's client streams its inputs through the server, and the watching clients replay them on the same seed. Watchers see the minigame a fraction of a second behind, which doesn't matter because they aren't playing.
- No anti-cheat. The players are friends.
- Automated tests drive the client in a headless browser with scripted input, so Claude can play through fights without the owner.

## 4. Mechanics

### Classes and their minigames

There are five classes, and each player picks a different one: troll, carnie, surgeon, gunslinger and bard. The owner asked for more tanks, and the carnie is the first. A melee damage class may come later, once playtests show whether charge-and-strike abilities fix clumsy melee movement.

Each class has its own kind of minigame. The minigame should feel like doing the thing the class does, so a surgeon operates and a gunslinger shoots.

Each ability changes the settings of its class's minigame. A bigger heal might mean a longer or narrower path.

- Troll. The tank, and a troll in both senses. Its main job is lowering the damage other players take. The Trash talk minigame shows an insult, such as "Your mother was a lizard and your father smelled of lava", and the player types it fast and without mistakes. The score sets how much less damage everyone else takes. Confused could scramble the letters and blind could fade them out.
  - Guard. The troll picks a teammate. Words move across the screen toward that teammate, and the player types each word to destroy it before it arrives. Every word that gets through lets damage through to the teammate during the next enemy phase. This keeps the troll to one kind of minigame, which is typing.
- Carnie. The second tank, a carnival worker with a giant mallet. It shields the others, or shields itself and hits back. Its minigame is whack-a-mole on a 3 by 3 grid played on the numpad, in the style of Tontie. Moles take one hit, moles in helmets take two, and bombs and bunnies must be left alone.
- Surgeon. A game like the board game Operation. The player guides the mouse along a narrow path, sometimes carrying an object, and touching the walls is a failure.
- Gunslinger. An aim-trainer game. Targets appear and the player clicks them with the mouse.
- Bard. A rhythm game in the style of StepMania. Notes scroll toward a line and the player hits keys in time.

### Efficiency

Every minigame scores on one scale, efficiency from 0 to 100, so watchers can compare any two players without knowing their class. A failed action is 0, and crit thresholds use the same scale.

- A live efficiency number sits in the corner of every minigame.
- Each change to it pops up as floating text where it happened, such as "-15 Wall touch", "Speed 82" or "Middle ring ×0.85", followed by the final efficiency. Failures pop up in red.
- A crit gets a large gold "CRIT!".
- The minigame logic produces these events, not the drawing code, so every watcher sees the same text as the player.

### Class abilities

Every player can also move and revive.

- Troll
  - Trash talk: type an insult. The score sets how much less damage everyone else takes on the dragon's next turn.
  - Guard: type the words flying at a chosen ally before they arrive.
  - Smash: type a short burst of battle words as fast as possible. Typing speed sets the damage.
- Carnie
  - Step right up: hand out prizes that give everyone else a small shield.
  - Bumper car: a big shield, and each attack the carnie defends against hits the dragon back.
  - High striker: a fast rush of moles that sets the damage of a mallet swing.
- Surgeon
  - Stitch: a small heal. Thread the needle and sew a wound shut. It forgives a few slips.
  - Transplant: a big heal on a narrow path that fails on the first touch.
  - Extract: carry a debuff out of a teammate's body along a path, curing it.
  - Malpractice: operate on the dragon for damage, so the surgeon has something to do when nobody is hurt.
- Gunslinger
  - Quick draw: one target appears, and reaction time sets the damage.
  - Fan the hammer: many targets in a few seconds, with each hit counting as one bullet.
  - Called shot: hit a small moving weak spot. A hit staggers the dragon and cancels its next flame breath.
- Bard
  - Anthem: every ally's next minigame gets easier, with wider paths, bigger targets and slower notes.
  - Dirge: the dragon's next attack does less damage.
  - Cleansing chord: removes a debuff from every ally in range.

### Turn economy

Replaced on 2026-12-24. See "The fight without a grid" below.

Each player gets 4 action points per turn. Moving one tile costs 1 point. A minigame ability costs 2 points, and a player can use at most one per turn, so the wait between your turns stays short. A charge-style ability would move the player as part of the ability.

### The fight as built in milestone 5

These are Claude's numbers and can change after playtests.

- The hall is 12 by 12 tiles. The dragon starts at the top facing down, and the party starts along the bottom row. Fighters can't walk through the dragon or each other.
- Health: the troll has 160 and the others 100. The dragon has 1100, tuned for four players, so smaller groups face a long fight.
- On the dragon's turn it first whips its tail at anyone in the 3 by 2 tiles behind it, for 20 damage and a 2-tile knockback. Then it turns toward its target, the taunting troll or else the nearest fighter, and walks up to 2 tiles. Last, it bites the target for 35 if they stand in the 5 by 2 tiles in front of it. The board shades both areas.
- Ranges in tiles: Taunt 5, Guard 3, Smash 1, Stitch 3, Transplant 2, Quick draw 8, Fan the hammer 5, Dirge 6. Anthem inspires allies within 4.
- Damage and healing are the ability's base amount times the outcome's power: Smash 60, Quick draw 45, Fan the hammer 65, Stitch 30, Transplant 65. Guard blocks up to 60% of the next dragon turn's damage, and Dirge up to 40%. A taunt holds for one dragon turn, or two on a crit. An inspired fighter's next minigame is easier, with wider paths, bigger targets, slower songs and more time to type.
- Smash, Quick draw and Fan the hammer can hit an imp instead of the dragon.

### The full dragon as built in milestone 6

- Flame breath. On its 2nd turn, then every 3rd turn after that, the dragon marks a cone of fire 4 rows deep in front of it. On its next turn it breathes instead of walking and biting: 30 damage and Blind to everyone still on the marked tiles. Rubble between the dragon and a fighter shields them. A hit from Called shot staggers the dragon, and it chokes on its next breath.
- Imps. On its 3rd turn, then every 4th turn, the dragon summons 2 imps at the top corners, with at most 4 alive. An imp has 30 health and walks 3 tiles a turn toward the surgeon, else the bard, else the nearest fighter. When it ends next to its prey, it scratches for 5 and casts Confused.
- Debuffs. Blind and Confused last through two of the fighter's turns and change their minigames the same way the practice toggles do. Extract cures every debuff on one teammate within 2 tiles. Cleansing chord removes the longest debuff from everyone within 4 tiles, and that reach scales with the outcome's power.
- Phase two. At half health the dragon roars. From then on, each dragon turn it marks the tiles under up to 3 fighters, and on its next turn debris falls there. Anyone still standing on a marked tile takes 25, and empty marked tiles become rubble, up to 14 pieces. Rubble blocks walking and flame but not the dragon, which crushes it.
- Revives. A fighter standing next to a downed teammate can spend 2 points and their turn's minigame on a revive. It runs the two-player heartbeat relay, so the downed player has to be online. Success brings them back with 40% of their health times the outcome's power. Each fighter can be revived once per fight, and a failed revive doesn't use that up.
- Any player in the room can start the fight, and everyone in the room joins it. If a fighter is offline when their turn comes, their turn is skipped. Someone who leaves the room is out of the fight.

### Changes after the first playtest (2026-12-01)

The owner played milestone 6 and asked for these. They replace the matching rules above.

- A fighter who reaches 0 action points ends their turn on their own.
- A crit gives back 1 action point, on top of the 1.5 times power.
- Stitch is a heal over time. The target heals 15 times the outcome's power at the start of each of their next 3 turns. Casting it again restarts it.
- Transplant still heals 65 times the power. Any healing past full health becomes a shield that soaks up damage until the dragon's turn ends. Its time limit is 2.1 times par, up from 1.7, at a par speed of 300 pixels a second, down from 330.
- Guard's block and the shield now also cover imp scratches. Dirge's weakening still only affects the dragon.
- The board shows tiles that rubble shields from the flame as a dark shadow, not orange. Each fighter in the cone gets an "In the fire!" or "Behind cover" tag in the party list and a badge on their token.
- Confused flips the mouse top to bottom for the gunslinger and surgeon games, instead of left to right or through the center.
- The troll's typing games never count a space as a typo when a space isn't the next character.
- The troll's games give full marks at about 110 words a minute: Taunt's par is 9 characters a second with a time limit of 1.5 times par, Smash's target is 9 characters a second, and Guard sends 12 words, one every 0.45 seconds, each crossing in 2.2 seconds. A typo costs 5 points in all three. The owner's rule is that no minigame should be easy to max out without practice, and the gunslinger's games are the reference for that.
- The class colours are troll green, surgeon blue, gunslinger orange and bard purple, chosen so colourblind players can tell them apart in charts.
- After a fight, a stats screen shows an award for each player, damage per round as a line chart with phase two marked, bars for damage dealt, healing and shields, damage taken and damage prevented, and a table of every stat. Damage prevented credits whoever guarded, weakened or shielded.

### Changes on 2026-12-24

These replace the matching rules above.

- The bard's songs work like DDR. Arrows rise from the bottom into four outlines at the top, in the order left, down, up, right, and the player uses the arrow keys. D, F, J and K no longer work. Confused shuffles which arrow each lane holds, and both the outline and the rising arrows show the key to press. An arrow on the beat is yellow and an arrow on the eighth note between beats is blue, at the owner's request on 2026-12-25. A chord takes the colour of its timing.
- The dragon scales with the party. It has 275 health for each fighter who starts the fight: 550 for two, 825 for three and 1100 for four. It summons one imp for every two fighters, rounded up. Its damage per hit doesn't change.
- The carnie has 140 health and the class colour pink. Step right up has range 5 and a shield of 25. Bumper car has a shield of 50 and hits back for 45, until the dragon's turn ends. High striker has range 1 and does 60 damage, to the dragon or an imp. All of them scale with the outcome's power.
- Whack-a-mole works on the numpad with num lock on or off, on the number row, and on QWE, ASD and ZXC. A quick hit is worth full marks and a slow one 60%. A bomb costs 15 points, a bunny 10 and an empty hole 3. Confused turns the grid upside down, with the right keys still shown under each hole. Blind hides each mole 0.5 seconds after it starts to rise. An inspired carnie's moles stay up longer. At the owner's request on 2026-12-25, a mole climbs out over 0.24 seconds and sinks back over 0.24 seconds, and stays out 0.3 seconds longer than before. Each game sends up more moles, closer together, to make up for it: 20 in Step right up, 21 in Bumper car and 25 in High striker.

### The fight without a grid (2026-12-24)

The owner said the grid and tiles didn't work well and wasn't fluid. Three prototypes followed: standing in big spots, dodging in real time, and defending in minigames. The owner picked the defense minigames. These rules replace every rule above about tiles, ranges, movement, action points, rubble cover, marked attacks and imps on the board.

- On your turn you use one ability or revive someone, and then your turn is over. You can also skip. Every ability reaches everyone, and a crit no longer gives back an action point.
- The dragon attacks twice each round, in a fixed cycle of five turns: bite then fire, tail then rocks, fire then bite, imps then tail, rocks then imps.
- Each attack is a minigame for the players it picks. Everyone else watches live.

| Attack | Players | How to defend | Damage |
|---|---|---|---|
| Bite | 1 | Press as the ring closes. A ring that breaks is a fake | 8, plus 14 a snap or 5 for a graze |
| Tail sweep | 2 | Jump as the tail reaches you | 5, plus 10 a sweep |
| Falling rocks | 2 | Each holds one end of a blanket. Move together to catch the rocks | 5, plus 8 a rock, to both |
| Imps | 2 | Click the imps before they land. Either player can swat any imp | 5, plus 7 an imp and Confused |
| Fire breath | 3 | Hold to block while the fire points at you, and rest to get your breath back | 5, plus 10 a burn and Blind |

- A small party defends with everyone it has. Every attack always does a little damage, at the owner's request on 2026-12-25. Defending well only lowers it. A player who makes no mistakes takes the first number in the table and no debuff, and the unit tests check this for every attack. That damage can knock someone out.
- The dragon picks whoever hasn't defended yet this turn, sat out last turn, or did the most damage this round. It never picks someone who is offline while a teammate is there.
- When nobody makes a mistake in a defense, the defenders still standing strike back for 30.
- The dragon has 140 health for each fighter, down from 190, because every attack now does damage and each round takes longer. At half health it enrages, and its attacks get 12% faster and a little longer.
- Taunting is gone, at the owner's request on 2026-12-25. The tanks lower the damage other players take instead, until the dragon's turn ends. The troll's insult is now Trash talk, and everyone else takes 50% less damage. The carnie's Step right up gives everyone else a 25 point shield. Both amounts scale with the outcome's power, and neither covers the tank who used it, so both need a standing teammate. Guard stays the stronger choice for one ally, now at 80% instead of 60%.
- Bumper car hits back for 30, down from 45, once for each attack the carnie defends against. Called shot makes the dragon skip its second attack. Anthem makes each ally's next minigame easier, on their turn or the dragon's. Dirge weakens both attacks of the dragon's next turn. Cleansing chord removes one debuff from everyone, and a crit removes them all.
- Any fighter can revive a downed teammate on their turn, without standing next to them.
- An attack starts once every defender's screen has shown the warning, or after 30 seconds. Each client and the server judge a defense from the same seed and the same timed inputs, and the server's verdict counts.
- Every minigame has a start, since the owner found them rushed (2026-12-25). An ability opens on a curtain with the hero, the name and the instructions, counts 3, 2, 1, and the curtain parts after 3.6 seconds. A dragon attack shows its warning for 2.4 seconds, then a title card and the same countdown over the scene for 2.8 seconds. It ends with a 1.4 second pause. Watchers see the same start. Input before the start does not count.
- The minigames are also longer. Dragon attacks last about 11 to 13 seconds, up from 8 to 10. Most ability minigames last about 8 to 12 seconds, so part 2's limit of 10 seconds is now a rough guide.
- Malpractice has a base of 50 damage and allows one wall touch.
- Each surgeon ability has its own kind of path, since the owner found the games too similar (2026-12-25). Transplant is a spiral that winds in to the middle. Extract is a small maze with dead ends, and going into one costs only time. The clock starts with the first click, so the surgeon can study the maze first. Malpractice is a jagged cut that turns in all four directions. Every path can start from any side. A trail of small X's shows the path the needle really took.
- Stitch is its own minigame, because the owner wanted it to capture what stitching is, while the surgeon stays a game of mouse precision and long mouse movements (2026-12-25). The surgeon pulls the thread through the needle's eye, then sews back and forth across the wound: in through a hole on one side, under the wound, and out through a hole on the other. Only the first click is a click. Touching the skin's red edge anywhere but the glowing hole is a slip, and three are forgiven. The wound closes behind each stitch, and the thread stays where the needle went.
- The gunslinger's targets grow as if they rush at the screen, then shrink away, like an old aim trainer, at the owner's request on 2026-12-25. The size on screen is the size a shot has to hit, and the rings grow and shrink with it. Fan the hammer's targets live 1.5 seconds, up from 1.1. Quick draw's target rushes up once, at the signal. Called shot's weak spot grows and shrinks every 2 seconds.
- Each ability's card shows its base amount in large, coloured text above the description, at the owner's request on 2026-12-25: red for damage, green for healing, blue for protection and yellow for other help. `src/game/fight/impact.ts` reads the amounts from the fight rules. A crit does up to 1.5 times the base.
- Practice mode has every dragon attack, played alone.

### Status effects that distort minigames

Negative effects change how the minigame plays, not only the numbers. An effect may hit each class differently.

- Confused. Inputs get scrambled, such as swapped keys or inverted mouse movement.
- Blind. The minigame is harder to see.

Positive effects are the mirror of negative ones. A bard song could widen the surgeon's path, enlarge the gunslinger's targets, or slow the next rhythm chart.

Boss mechanics apply the negative effects, and some abilities remove them.

### Death and revival

Any living player can revive a downed teammate on their turn, so the party can recover when the surgeon dies. Each player can be revived once per fight.

The revive is a two-player relayed rhythm. The downed player sees a tempo on their screen and taps along to it. The reviver never sees the original. They get the downed player's taps instead and have to match that tempo. The game records the downed player's taps and plays them back to the reviver with exact timing, so network lag can't distort the pattern. The score compares the reviver's taps with the original tempo, so mistakes from both players add up and both have to play well.

As built in milestone 4: the downed player hears four count-in beats, then taps twelve beats with Space or a click. The reviver hears those twelve taps played back as heartbeats. They listen to the first four and tap along with the last eight, and only those eight are scored against the real heartbeat.

### Ideas for later

- Split information, in the spirit of Keep Talking and Nobody Explodes. One player sees what the other needs to know and has to tell them over voice chat. The first version was a defibrillator revive, where the downed player watches a heart monitor and shouts "now!" to a reviver who can't see it.

### Failing the surgeon minigame

Each ability sets its own rule. A small heal forgives a few wall touches, with each touch costing points. A big heal fails on the first touch.

## 5. Content

### The first boss: a dragon in a stone castle

This boss is a proof of concept. It should show whether the core loop is fun, not be the final content. This is the original design for the grid. "The fight without a grid" in part 4 has the attacks as they are now.

Phase one attacks:

- A big single-target attack.
- A tail whip.
- Flame breath, used only some turns.
- Summoning adds.

Phase two: the dragon knocks debris off the ceiling onto the party, and keeps all its phase-one attacks.

Details:

- The dragon covers about 3 by 3 tiles of a hall roughly 12 by 12 tiles.
- The big attack is a bite on one target. It hits hard.
- The tail whip hits the tiles behind the dragon and knocks players back.
- Flame breath is a cone in front of the dragon, marked on the grid one turn ahead. The smoke afterwards blinds anyone caught in it.
- The adds are small imps that go after the surgeon and bard and cast confused.
- Phase two starts at half health. Falling debris is marked on the grid one turn ahead, and the rubble stays where it lands as cover. Standing behind rubble blocks the flame breath.

## 6. Art and sound

- Style: a cartoon with thick ink outlines and flat colours, drawn by code on a 2D canvas. Every character, minigame, dragon attack and menu uses it, because the owner disliked mixing styles. There are no image files and no drawing library.
- Camera: from the side, with the party on the left and the dragon on the right. The dragon towers over the party.
- Movement: each character is a set of joints, and a move is a short list of poses. Feet stay on the ground. An attack runs or shoots across to the dragon, and the damage, the sound and the health bar all change when the hit lands.
- `src/client/art/` holds the characters, the cave and the effects. `src/client/minigame-scenes/`, `src/client/defense/` and `src/client/fight/` build the scenes from them.

- First pass, 2026-12-02: a generated pixel art cast.
- Second pass, 2026-12-24: a generated title scene, and a red dragon for phase two.
- Third pass, 2026-12-24: generated doodles, cut out like paper puppets. The owner found the styles mixed and the characters floating.
- Fourth pass, 2026-12-25: the cartoon above replaced all of it. The owner approved it from a prototype first. The old art is in the git history before this change.

For sound, use a free asset only if its license allows this use, prefer CC0, and record its source in `CREDITS.md`. The bard's rhythm game needs songs with a known tempo, so its music must come with or be given a tempo map.

- First pass, 2026-12-24: the browser synthesizes every sound, so there are no audio files. Fight events name their sound in the game rules, and `src/client/sound/effects.ts` holds the recipe for each one. Each bard ability has its own backing track, built from the beat times of its chart, so the music and the arrows can't drift apart. A hit arrow plucks a note of the current chord, and a missed arrow is silent. A button in the bottom left corner turns the sound off. It hides during a minigame, so a stray click can't mute the game.

## 7. Story and characters

No story. The only flavor is in the troll's insults and the names of the dragon's attacks.

## 8. Menus and the rest of the shell

- Joining. One player creates a room and gets a link to share on Discord. Friends open the link, type a name and pick a class. There are no accounts or passwords.
- Practice mode. Any player can play any class's minigame alone, outside a fight, to learn the controls. Claude also uses it to tune difficulty.

Tabled for now: whether two players may pick the same class. Until decided, the build assumes each class is picked at most once.

## 9. Milestones

Each milestone ends with something the owner can play. Claude stops after every milestone, and the owner plays it before the next one starts. The order tests the riskiest question first, which is whether the minigames are fun.

1. Setup. The repo, lint and format scripts, the headless-browser test setup, and a deploy to the live site that shows a placeholder page.
2. Two minigames in practice mode: the surgeon's operation game and the gunslinger's quick draw. Each has scoring, crit thresholds, and the confused and blind effects, and is playable alone. Placeholder art drawn in code.
3. The other minigames in practice mode: the rest of the surgeon and gunslinger abilities, plus the troll's typing games and the bard's rhythm game.
4. Watching over the network. Room links, joining with a name, picking a class, and watching another player's minigame live through seeds and input replay. This includes the two-player revive relay, since it is the first minigame that needs the network.
5. A bare fight. The grid, action points, movement, the player phase and enemy phase, and a dragon with only its bite and tail whip. A fight can be won or lost from start to finish.
6. The full dragon. Telegraphed tiles, flame breath and its blinding smoke, imp adds that cast confused, phase two with falling debris and rubble cover, death and revives.
7. Art and sound. Asset packs, generated art, sound effects, and music for the bard's rhythm game.
8. Playtest and tune. The owner and friends play full fights, and Claude adjusts numbers and difficulty from the feedback.

## 10. How Claude works once handed off

- Skill Check follows the owner's app workflow, the `app-workflow` skill. It has a public GitHub repo with an MIT license, a deploy script, and a service page in `~/homelab/services/`. Claude merges its own PRs once all checks pass. The owner doesn't review PRs.
- Milestone 1 adds Skill Check to the `app-workflow` skill's table of apps.
- During the build, each milestone deploys to the live site as soon as it passes its tests. Claude then tells the owner it's ready to play and stops until the owner has played it. This replaces the usual question about deploy strategy until the game reaches the owner's friends. After that, Skill Check joins the list of apps in the owner's CLAUDE.md and every change starts with that question.
- Claude decides alone on code, numbers, tuning, which asset packs to use, and anything marked as Claude's call.
- Claude asks before changing an agreed rule or adding something this plan doesn't mention.
- Questions that come up mid-build go in the open-questions list below, each with the default Claude picked, and Claude keeps building on that default.

## Open questions

- Letting the party choose who goes next in the player phase, so players can set up combos. The owner is thinking about it.
- Whether two players may pick the same class.
- Revive. The owner doesn't like the heartbeat relay: it isn't clear what's happening and it doesn't work well. A redesign is on hold at the owner's request. Options raised on 2026-12-01: a solo CPR lane like the bard's songs, the relay shown as visible notes, or the defibrillator over voice from "Ideas for later". Until then the relay stays as built.
