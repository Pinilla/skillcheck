# Skill Check

The game is called Skill Check.

This file holds the rules and decisions as they stand now. It began with the planning talks on 2026-11-28, and Claude builds the game from it, one milestone at a time. When a rule changes, replace it here. The git history keeps the old one.

## 1. Concept

Two to four adult friends fight one boss together in turn-based combat, face to face with it like a classic Final Fantasy.

- When a player picks an action, they play a short skill minigame. The score sets how strong the action is. Scores past set thresholds count as crits.
- When the boss attacks, one, two or three players defend together in a minigame of their own. How well they play sets the damage they take.
- The other players watch every minigame live as it is played.
- The encounter ends when the boss dies or every player dies.

### Turn order

Turns go in a fixed rotation with no speed stat, so every player gets the same number of turns.

A round is a player phase followed by an enemy phase. Every player uses one ability, then the boss attacks twice, then the next round starts.

Players act in a fixed order within the player phase for now.

### Design risks

- Waiting. Each player watches up to three minigames for every one they play. Minigames must be short and fun to watch. Most last about 8 to 12 seconds.
- Live watching. Every player's screen shows the active player's minigame as it happens, so the game needs real-time networking inside the turn-based flow.

## 2. Scope

- The first version has one boss.
- Each fight stands alone. Nothing carries over between fights, so there are no levels, gear or saved characters.
- A fight lasts about 3 to 10 rounds, depending on how many play and how well.

## 3. Platform and tech

- A browser game at a web address, played in Chrome or Firefox on Windows and Linux desktops. Each player is on their own computer. Nobody installs anything, and a deploy reaches everyone on their next page load.
- Two to four players per fight.
- Private game for the owner's friends. No Steam release planned.
- The server runs on the owner's home server, so friends can join without the owner's desktop being on.
- The group talks over its own voice chat during play.
- Minigames run on the player's own machine, because they need tight timing that network lag would ruin. The server receives the result.

### Stack, Claude's call unless the owner objects

- TypeScript for both client and server, following the owner's code style: oxlint with `curly: "all"` and Prettier at print width 100.
- The client draws on a 2D canvas with no drawing library.
- A Node server talks to clients over WebSockets and owns the fight state, which covers turns, health and boss decisions. Clients send actions and minigame results, and the server applies them.
- Every play of a minigame has to look different from the last one, at the owner's request, while keeping its theme and its difficulty. A flip or a few pixels of jitter isn't enough.
- Each minigame starts from a seed the server sends, so every client generates the same targets, paths and notes. The active player's client streams its inputs through the server, and the watching clients replay them on the same seed. Watchers see the minigame a fraction of a second behind, which doesn't matter because they aren't playing.
- No anti-cheat. The players are friends.
- Automated tests drive the client in a headless browser with scripted input, so Claude can play through fights without the owner.

## 4. Mechanics

The numbers here are Claude's and can change after playtests, except where the text says the owner asked for them.

### Classes

There are five classes, and each player picks a different one. Each has its own kind of minigame, which should feel like doing the thing the class does, so a surgeon operates and a gunslinger shoots. Each ability changes the settings of its class's minigame, and the games within a class should differ in kind too.

| Class | Health | Colour | Minigame |
|---|---|---|---|
| Troll | 160 | Green | Typing |
| Carnie | 140 | Pink | Whack-a-mole on a 3 by 3 grid |
| Surgeon | 100 | Blue | Precise mouse movement, like the board game Operation |
| Gunslinger | 100 | Orange | An aim trainer played with the mouse |
| Bard | 100 | Purple | A rhythm game like DDR |

The troll and the carnie are the tanks. They lower the damage other players take. The colours were chosen so colourblind players can tell them apart in charts. The owner asked for more tanks, and the carnie is the first. A melee damage class may come later.

The owner's difficulty rule is that no minigame should be easy to max out without practice. The gunslinger's games are the reference for that.

### Efficiency

Every minigame scores on one scale, efficiency from 0 to 100, so watchers can compare any two players without knowing their class. A failed action is 0, and crit thresholds use the same scale.

- A labelled bar at the top of every minigame shows the live efficiency, with a marked crit line, at the owner's request. The bar turns gold past the line. The time left is a smaller labelled bar on the left.
- Each change to it pops up as floating text where it happened, such as "-15 Wall touch", "Speed 82" or "Middle ring ×0.85", followed by the final efficiency. Failures pop up in red.
- A crit gets a large gold "CRIT!".
- The minigame logic produces these events, not the drawing code, so every watcher sees the same text as the player.

An ability's effect is its base amount times the outcome's power. Power runs from 0.5 at the lowest efficiency to 1 at the highest, and a crit multiplies it by 1.5. A failed action does nothing.

Each ability's card shows its base amount in large, coloured text above the description, at the owner's request: red for damage, green for healing, blue for protection and yellow for other help. `src/game/fight/impact.ts` reads the amounts from the fight rules.

### Abilities

On your turn you use one ability or revive someone, and then your turn is over. You can also skip. Every ability reaches everyone. Shields, blocks and Bumper car's hits back last until the dragon's turn ends.

**Troll.** A typo costs 5 points in all three games, and a space typed when it isn't the next character is never a typo. Full marks take about 110 words a minute.

- Trash talk: type an insult, such as "Your mother was a lizard and your father smelled of lava". Everyone else takes 50% less damage. It needs a standing teammate.
- Guard: words fly at a chosen teammate, and the player types each one before it arrives. The teammate takes 80% less damage, so it is the stronger choice for one ally. It sends 17 words with different first letters, one every 0.5 seconds, each crossing in 2.2 seconds.
- Smash: type as many battle words as possible in 8 seconds, for 60 damage.

**Carnie.** A carnival worker with a giant mallet, in the style of Tontie. The moles work on the numpad with num lock on or off, on the number row, and on QWE, ASD and ZXC. Moles take one hit and moles in helmets take two. Bombs and bunnies must be left alone. A quick hit is worth full marks and a slow one 60%. A bomb costs 15 points, a bunny 10 and an empty hole 3. A mole climbs out over 0.24 seconds and sinks back over 0.24 seconds, because the owner asked for slower moles and more of them.

- Step right up: hand out prizes that give everyone else a 25 point shield. 20 moles. It needs a standing teammate.
- Bumper car: a 50 point shield for the carnie, and each attack they defend against hits the dragon back for 30. 21 moles, nearly half in helmets.
- High striker: a fast rush of 25 moles sets the damage of a mallet swing, 60.

**Surgeon.** Each ability has its own kind of path, since the owner found the games too similar. Every path can start from any side, and a trail of small X's shows the path the needle really took. The owner wants the surgeon to stay a game of mouse precision and long mouse movements.

- Stitch: heals 15 at the start of each of the target's next 3 turns. Casting it again restarts it. The surgeon pulls the thread through the needle's eye, then sews back and forth across a wound that curves, leans and spaces its holes differently every time: in through a hole on one side, under the wound, and out through a hole on the other. Only the first click is a click. Touching the skin's red edge anywhere but the glowing hole is a slip, and three are forgiven. The wound closes behind each stitch, and the thread stays where the needle went.
- Transplant: heals 65, and any healing past full health becomes a shield. The path is a narrow spiral that winds in to the middle, with a new outline every time and at least one and a half turns, and the first wall touch fails it. Its time limit is 2.1 times par, at a par speed of 300 pixels a second.
- Extract: carry every debuff out of a teammate's body. The path is a small maze with dead ends, and going into one costs only time. The clock starts with the first click, so the surgeon can study the maze first. Two wall touches are allowed.
- Malpractice: 50 damage, so the surgeon has something to do when nobody is hurt. The path is a jagged cut that turns in all four directions. One wall touch is allowed.

**Gunslinger.** Targets grow as if they rush at the screen, then shrink away, like an old aim trainer, at the owner's request. The size on screen is the size a shot has to hit, and the rings grow and shrink with it.

- Quick draw: one target rushes up once, at the signal, and reaction time sets the damage, 45.
- Fan the hammer: ten targets and ten bullets, for 65 damage. Each target lives 1.5 seconds.
- Called shot: hit a small moving weak spot that grows and shrinks every 2 seconds. The dragon skips its second attack.

**Bard.** Arrows rise from the bottom into four outlines at the top, in the order left, down, up, right, and the player uses the arrow keys. An arrow on the beat is yellow and an arrow on the eighth note between beats is blue, at the owner's request. A chord takes the colour of its timing. Every play writes a new chart: two bar rhythms in a random order, and arrows that run in stairs, zigzags, repeats and leaps. The song's chords change too.

- Anthem: makes each ally's next minigame easier, on their turn or the dragon's, with wider paths, bigger targets, slower songs, more time to type and moles that stay up longer.
- Dirge: weakens both attacks of the dragon's next turn by 40%.
- Cleansing chord: removes the longest debuff from everyone, and a crit removes them all.

### Start of a minigame

Every minigame has a start, since the owner found them rushed. Watchers see the same start, and input before it does not count.

- An ability opens on a curtain with the hero, the name and the instructions, counts 3, 2, 1, and the curtain parts after 3.6 seconds.
- A dragon attack shows its warning for 2.4 seconds, then a title card and the same countdown over the scene for 2.8 seconds. It ends with a 1.4 second pause.

### The dragon's turn

The dragon attacks twice each round, in a fixed cycle of five turns: bite then fire, tail then rocks, fire then bite, imps then tail, rocks then imps. Each attack is a minigame of about 11 to 15 seconds for the players it picks. Everyone else watches live.

| Attack | Players | How to defend | Damage |
|---|---|---|---|
| Bite | 1 | Press as the ring closes. A ring that breaks is a fake | 8, plus 14 a snap or 5 for a graze |
| Tail sweep | 2 | You hold hands, so jump at the same moment. If one is early or late, both trip | 5, plus 5 a sweep, to both |
| Falling rocks | 2 | Each holds one end of a blanket. Move together to catch the rocks | 5, plus 8 a rock, to both |
| Imps | 2 | The cave is dark. One aims a lantern and the other swats what it lights. They swap halfway | 5, plus 8 an imp and Confused |
| Fire breath | 3 | Share one shield. Block with it, then throw it to whoever the fire turns to next | 5, plus 10 a burn and Blind |

- The attacks for two or three players need teamwork, at the owner's request on 2026-12-26. The bite stays the one for a single player.
- Tail: the two jumps must come within 0.22 seconds of each other, even if each would clear the tail.
- Imps: only the player with the lantern sees the imps' eyes in the dark. The swatter sees only what is lit. The imps fly at both players, who stand too far apart for one light to cover.
- Fire: a red mark shows who the fire turns to next. Only the player with the shield can block, by holding a button, and blocking uses up breath. A and D throw the shield, or a click on a teammate, and it flies for 0.3 seconds.
- A small party defends with everyone it has. Someone alone plays a version without the teamwork: jump, hold the blanket, carry the lantern and swat, or block and rest.
- Every attack always does a little damage, at the owner's request. Defending well only lowers it. A player who makes no mistakes takes the first number in the table and no debuff, and the unit tests check this for every attack. That damage can knock someone out.
- The dragon picks whoever hasn't defended yet this turn, sat out last turn, or did the most damage this round. It never picks someone who is offline while a teammate is there.
- When nobody makes a mistake in a defense, the defenders still standing strike back for 30.
- The dragon has 140 health for each fighter who starts the fight. At half health it enrages, and its attacks get 12% faster and a little longer.
- An attack starts once every defender's screen has shown the warning, or after 30 seconds. Each client and the server judge a defense from the same seed and the same timed inputs, and the server's verdict counts.

### Debuffs

A debuff changes how the minigame plays, not only the numbers. It lasts through two of the fighter's turns.

- Confused. The mouse is flipped top to bottom for the gunslinger and surgeon. The troll's letters are scrambled. The bard's lanes change which arrow each one holds, and the carnie's grid turns upside down, with the right keys still shown.
- Blind. The minigame is harder to see. Targets, words and arrows show late, fade or blink, and each mole hides 0.5 seconds after it starts to rise.

### Death and revival

Any living player can revive a downed teammate on their turn, so the party can recover when the surgeon dies. Success brings them back with 40% of their health times the outcome's power. Each player can be revived once per fight, and a failed revive doesn't use that up.

The revive is a two-player relayed rhythm, so the downed player has to be online. The downed player hears four count-in beats, then taps twelve beats with Space or a click. The reviver never sees the original. They hear those twelve taps played back as heartbeats, listen to the first four and tap along with the last eight. Only those eight are scored, against the real heartbeat, so mistakes from both players add up and both have to play well. The game records the taps and plays them back with exact timing, so network lag can't distort the pattern.

### Joining, leaving and the end of a fight

- Any player in the room can start the fight, and everyone connected to the room joins it.
- If a fighter is offline when their turn comes, their turn is skipped. Someone who leaves the room is out of the fight.
- After a fight, a stats screen shows an award for each player, damage per round as a line chart with phase two marked, bars for damage dealt, healing and shields, damage taken and damage prevented, and a table of every stat. Damage prevented credits whoever guarded, weakened or shielded.

### Tried and dropped

The owner turned these down after playing them. Don't bring them back unless the owner asks.

- A tactics grid with tiles, movement, ranges and action points. It wasn't fluid. Defense minigames replaced it on 2026-12-24.
- Standing in big spots around the dragon, and dodging attacks in real time. Both were prototypes for replacing the grid.
- Taunting. The tanks lower the damage other players take instead, since 2026-12-25.

### Ideas for later

- Split information, in the spirit of Keep Talking and Nobody Explodes. One player sees what the other needs to know and has to tell them over voice chat. The first version was a defibrillator revive, where the downed player watches a heart monitor and shouts "now!" to a reviver who can't see it.

## 5. Content

The first boss is a dragon in a stone castle. It is a proof of concept. It should show whether the core loop is fun, not be the final content. Part 4 has its attacks.

## 6. Art and sound

- Style: a cartoon with thick ink outlines and flat colours, drawn by code on a 2D canvas. Every character, minigame, dragon attack and menu uses it, because the owner disliked mixing styles. There are no image files and no drawing library.
- Camera: from the side, with the party on the left and the dragon on the right. The dragon towers over the party.
- Movement: each character is a set of joints, and a move is a short list of poses. Feet stay on the ground. An attack runs or shoots across to the dragon, and the damage, the sound and the health bar all change when the hit lands.
- `src/client/art/` holds the characters, the cave and the effects. `src/client/minigame-scenes/`, `src/client/defense/` and `src/client/fight/` build the scenes from them.

Generated pixel art and generated doodles came before the cartoon. The owner found the styles mixed and the characters floating, and approved the cartoon from a prototype on 2026-12-25. The old art is in the git history.

For sound, use a free asset only if its license allows this use, prefer CC0, and record its source in `CREDITS.md`. The bard's rhythm game needs songs with a known tempo, so its music must come with or be given a tempo map.

- First pass, 2026-12-24: the browser synthesizes every sound, so there are no audio files. Fight events name their sound in the game rules, and `src/client/sound/effects.ts` holds the recipe for each one. Each bard ability has its own backing track, built from the beat times of its chart, so the music and the arrows can't drift apart. A hit arrow plucks a note of the current chord, and a missed arrow is silent. A button in the bottom left corner turns the sound off. It hides during a minigame, so a stray click can't mute the game.

## 7. Story and characters

No story. The only flavor is in the troll's insults and the names of the dragon's attacks.

## 8. Menus and the rest of the shell

- Joining. One player creates a room and gets a link to share on Discord. Friends open the link, type a name and pick a class. There are no accounts or passwords.
- Practice mode. Any player can play any class's minigame or any dragon attack alone, outside a fight, to learn the controls. Claude also uses it to tune difficulty.

Tabled for now: whether two players may pick the same class. Until decided, the build assumes each class is picked at most once.

## 9. Milestones

Each milestone ends with something the owner can play. Claude stops after every milestone, and the owner plays it before the next one starts. The order tests the riskiest question first, which is whether the minigames are fun.

1. Setup. The repo, lint and format scripts, the headless-browser test setup, and a deploy to the live site that shows a placeholder page.
2. Two minigames in practice mode: the surgeon's operation game and the gunslinger's quick draw. Each has scoring, crit thresholds, and the confused and blind effects, and is playable alone. Placeholder art drawn in code.
3. The other minigames in practice mode: the rest of the surgeon and gunslinger abilities, plus the troll's typing games and the bard's rhythm game.
4. Watching over the network. Room links, joining with a name, picking a class, and watching another player's minigame live through seeds and input replay. This includes the two-player revive relay, since it is the first minigame that needs the network.
5. A bare fight. The player phase and enemy phase, and a dragon with two attacks. A fight can be won or lost from start to finish.
6. The full dragon. Every attack, the debuffs, phase two, death and revives.
7. Art and sound. The art, sound effects, and music for the bard's rhythm game.
8. Playtest and tune. The owner and friends play full fights, and Claude adjusts numbers and difficulty from the feedback.

## 10. How Claude works once handed off

- Skill Check follows the owner's app workflow, the `app-workflow` skill. It has a public GitHub repo with an MIT license and a deploy script. Claude merges its own PRs once all checks pass. The owner doesn't review PRs.
- Milestone 1 adds Skill Check to the `app-workflow` skill's table of apps.
- During the build, each milestone deploys to the live site as soon as it passes its tests. Claude then tells the owner it's ready to play and stops until the owner has played it. This replaces the usual question about deploy strategy until the game reaches the owner's friends. After that, Skill Check joins the list of apps in the owner's CLAUDE.md and every change starts with that question.
- Claude decides alone on code, numbers, tuning, which asset packs to use, and anything marked as Claude's call.
- Claude asks before changing an agreed rule or adding something this plan doesn't mention.
- Questions that come up mid-build go in the open-questions list below, each with the default Claude picked, and Claude keeps building on that default.

## Open questions

- Letting the party choose who goes next in the player phase, so players can set up combos. The owner is thinking about it.
- Whether two players may pick the same class.
- Variety. The owner finds three minigames per class a bit boring, because you end up doing the same three things. They turned down team-up moves that spend two players' turns, and six moves per class with three dealt at random. They are thinking about it.
- Revive. The owner doesn't like the heartbeat relay: it isn't clear what's happening and it doesn't work well. A redesign is on hold at the owner's request. Options raised on 2026-12-01: a solo CPR lane like the bard's songs, the relay shown as visible notes, or the defibrillator over voice from "Ideas for later". Until then the relay stays as built.
