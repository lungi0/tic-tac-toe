# Migrating to a Connect 4 project

This guide explains which files to take from this project to start a self-learning Connect 4 AI, and what to change. Paths are relative to `src/app/` unless marked as relative to the project root.

There are two ways to migrate:

- **A. AI only:** copy `ai/` into any TypeScript project (Node, another framework, or a headless training script). You write the Connect 4 rules and your own UI.
- **B. Whole Angular app:** copy the project and replace the tic-tac-toe parts. You keep the AI settings screen (train, evaluate, save, import, export), the Play screen logic, and browser storage.

The training rules in `AGENTS.md` still apply: the Connect 4 AI may learn only from its own self-play games.

## Which files to take

### Copy unchanged

These files contain no tic-tac-toe code. They use the game only through `GameDefinition` and `AiPlayerConfig`.

| Path | Needed for | Contents |
| --- | --- | --- |
| `ai/` (whole folder) | A and B | Learner (`AiPlayer`), network, replay buffer, self-play, evaluation, model-file codec, `GameDefinition` interface. No Angular dependency. |
| `game/game-token.ts` | B | Angular tokens `GAME_DEFINITION` and `AI_PLAYER_CONFIG`. |
| `services/store/` (whole folder) | B | Data stores for the AI settings, the AI status, and Play. |
| `services/ai/active-ai.service.ts` | B | Owns the active AI and gives access to it only through methods. |
| `services/ai/ai-operation-lock.service.ts` | B | Runs model operations one at a time, keeps them and Play matches with the AI apart, and reports their outcome. |
| `services/ai/ai-models.service.ts` | B | Restore, load, save, import, export, and reset the AI. |
| `services/ai/ai-training.service.ts` | B | Self-play training with autosave. |
| `services/ai/ai-evaluation.service.ts` | B | Evaluation of the frozen AI. |
| `settings/evaluation-settings.ts`, `settings/near-best-tolerance.ts` | B | Evaluation settings, defaults, and validation. |
| `utils/time-measure.ts` | B | Measure and format elapsed times for messages. |
| `services/play/game-master.service.ts` | B | Runs Play matches between humans, the random player, and the AI. |
| `services/ai/model-storage.service.ts` | B | Saves models in `localStorage` under the game's `id`. |
| `components/ai-settings/` | B | AI settings screen. |
| `components/scoreboard/` | B | Play score per player. |
| `app.component.*` | B | Root component. |
| `src/main.ts`, `src/styles.css` (project root) | B | Startup and global styles. |

### Copy and adjust

| Path | Change |
| --- | --- |
| `app.config.ts` | Provide `CONNECT_FOUR` as `GAME_DEFINITION` and `CONNECT_FOUR_AI_CONFIG` as `AI_PLAYER_CONFIG`. |
| `settings/training-settings.ts` | Replace `TRAINING_PRESETS` with your own: the Quick (2,000 games) and Longer (10,000 games) presets were tuned for tic-tac-toe, and Connect 4 needs far more games and probably fewer games per session (see [Games per session](#games-per-session)). Consider whether the default `explorationRate` (0.1) still fits. |
| `services/console/console-api.service.ts` | Optionally rename `window.ttt` (for example to `window.c4`), including the `declare global` block. |
| `components/game-board/` | Import `Board`, `Cell`, and `CellPosition` from `connect-four/board` instead of `tic-tac-toe/board`. Show a 6 × 7 board (`grid-template-columns: repeat(7, …)` and `grid-template-rows: repeat(6, …)` in the CSS). Row 0 is already drawn at the bottom, which suits gravity. Clicks select a **column**: a cell is clickable when its column is not full, not only when the cell itself is empty. Change the `cross`/`circle` pieces and `cellLabel()` (X/O) to two colors. |
| `components/play-screen/` | Import the Connect 4 state and board helpers instead of `tic-tac-toe/game` and `tic-tac-toe/board`. Convert a click to an action with the column (`position.col`). Replace `MARK_SYMBOLS` (X/O) and texts such as "Click a free cell". |
| `src/index.html`, `package.json`, `angular.json` (project root) | Rename the title, package name, and Angular project name (`tic-tac-toe`, also used in the `buildTarget` entries and the `dist/` output path). |
| `AGENTS.md`, `README.md`, `development.md`, `todo.md` (project root) | Rewrite for Connect 4. Keep the purpose, training constraints, and conventions; drop the tic-tac-toe measurements, which do not carry over. Adapt the success criterion: perfect Connect 4 play does not draw (see [How perfect Connect 4 players win](#how-perfect-connect-4-players-win-odd-and-even-threats)). |

### Replace

| Path | Replace with |
| --- | --- |
| `tic-tac-toe/` (whole folder) | A new `connect-four/` folder with the same structure (see below). Use the tic-tac-toe files as a model, but don't copy their 3 × 3 logic or the 8 rotation and mirror symmetries. |

### Do not copy

- `dist/` and `node_modules/` (rebuild with `npm install` and `npm run build`).
- Saved or exported tic-tac-toe models. They can't be loaded: the game ID and network input size differ, and `ModelFileCodec` rejects them.

## Steps

### 1. Create the project

- **A (AI only):** create a TypeScript project, copy `ai/`, and install the TensorFlow.js packages from this `package.json`: `@tensorflow/tfjs-core`, `@tensorflow/tfjs-layers`, `@tensorflow/tfjs-backend-cpu`, and `@tensorflow/tfjs-backend-webgl`.
- **B (Angular app):** copy the whole project folder without `dist/` and `node_modules/`, run `npm install`, and delete `tic-tac-toe/`.

### 2. Write the Connect 4 rules (`connect-four/`)

Suggested files, mirroring `tic-tac-toe/`:

| File | Contents |
| --- | --- |
| `connect-four/board.ts` | `ROWS = 6`, `COLS = 7`, a `Board` type using the shared `Cell` type, and conversion between the stored cells and a `Board` for the UI. |
| `connect-four/rules.ts` | Dropping a piece into a column (lowest free row) and win detection for **four** in a row (rows, columns, both diagonals) through the last piece played. |
| `connect-four/game.ts` | A `ConnectFour` class implementing `GameDefinition`, its instance `CONNECT_FOUR`, and `stateToBoard()` for the Play screen. Use the shared `GameState` with 42 row-major cells. |
| `connect-four/ai-config.ts` | `CONNECT_FOUR_AI_CONFIG`, the AI settings for Connect 4 (step 3). |

The `GameDefinition` in `connect-four/game.ts` should implement:

- `id: 'connect-four'`, `actionCount: 7`. An action is a **column**, not a cell.
- `maxMovesPerGame: 42`: a game ends at the latest when the board is full. The settings screen uses it to warn when the chosen games are too few to train.
- `initialState(starter)`: an empty board with `starter` to move.
- `legalActions(state)`: the columns that are not full; an empty list once the game is finished.
- `applyAction(state, column)`: return a new state with the piece in the lowest free row, the next mark in `currentPlayer`, and the result in `outcome`. Use `{ finished: false }` while play continues or `{ finished: true, winner }` for a win or draw (`winner: undefined`). Throw for an illegal column. States must be immutable because the replay buffer keeps old ones.
- `encode(state, perspective)`: exactly `inputSize` numbers from the view of `perspective`. Use an "I started" flag (worked out from the piece counts and the player to move) plus two 42-cell yes/no maps (mine, opponent's), giving `inputSize: 85`, like the tic-tac-toe encoding. An empty-cell map would be redundant. **Keep the flag.** In Connect 4, whether a threat is worth anything depends on who started: the starter's threats pay off on odd rows, the second player's on even rows (see [How perfect Connect 4 players win](#how-perfect-connect-4-players-win-odd-and-even-threats)). The network could in theory work this out by counting pieces, but the flag gives it the answer directly.
- `encodingVersion: 1`: increase it whenever `encode()` changes, so models saved with the old encoding are rejected.
- `symmetryCount: 2`: at index 0, `transformState()` and `transformAction()` return their inputs unchanged. At index 1, `transformState()` reverses the columns and `transformAction(column, 1)` returns `6 - column`. Don't use rotations: they would change the direction of gravity.

### 3. Choose the AI settings (`connect-four/ai-config.ts`)

Don't change `DEFAULT_AI_PLAYER_CONFIG` in `ai/`; pass Connect 4 values instead. A game lasts up to 42 moves, so start with (untested):

```ts
import { DEFAULT_AI_PLAYER_CONFIG, type AiPlayerConfig } from '../ai';

export const CONNECT_FOUR_AI_CONFIG: AiPlayerConfig = {
  ...DEFAULT_AI_PLAYER_CONFIG,
  hiddenLayers: [256, 128],
  futureValueDiscount: 0.99, // 0.95^40 ≈ 0.13 would make an early win look almost like a draw.
  replayBufferSize: 150_000, // 20,000 positions hold only about 650 Connect 4 games.
};
```

`AI_PLAYER_CONFIG` expects a complete `AiPlayerConfig`, so either spread the defaults as shown or list every setting, as `tic-tac-toe/ai-config.ts` does. For approach A, passing only the changed settings to `new AiPlayer(game, config)` is enough.

#### Network: dense layers first

Start with the dense layers the AI already uses, only wider (`hiddenLayers: [256, 128]` above):

```
85 inputs → Dense 256 ReLU → Dense 128 ReLU → Dense 1 tanh
```

This needs no change to `ai/`, trains fast (about 55,000 weights), and gives a baseline to measure against. Keep using it until learning stops making progress. Only then switch to the convolutional network described in [A convolutional network](#possible-improvement-a-convolutional-network-not-implemented).

#### Games per session

Each session plays `gamesPerSession` games and then trains once on `batchSize × batchesPerTraining` remembered positions (64 × 16 = 1,024 with the defaults). So `gamesPerSession` sets how often the AI trains on each new position. It does not set the total amount of play, which is `sessions × gamesPerSession`.

In tic-tac-toe, the presets play 20 games per session. That adds about 140–180 positions per session (7–9 moves per game), so each training step draws about 6–7 samples per new position. The measurements in development.md used 21 games per session, a count kept from the original version of this project; 20 gives rounder totals and trains about 5% more per game. The count does not need to be odd: the starting player alternates game by game across sessions.

For Connect 4, choose the count by positions, not by games. Self-play games last about 20–40 moves, so 20 games add 400–800 positions per session, and each step would train on each new position only about 1.5–2.5 times. To keep tic-tac-toe's ratio of about 6 (untested), do one of the following:

- Use about **5–8 games per session** and keep `batchesPerTraining: 16`. This means more sessions for the same number of games, and so more training time.
- Keep about 20 games per session and raise `batchesPerTraining` to about **48–64** in `CONNECT_FOUR_AI_CONFIG`. Each step then takes about 3–4 times as long.

Either way, `targetSyncInterval` counts training steps, so check how many games lie between target updates (10 steps × games per session). Also set `sessions` in the presets so the total number of games is far above tic-tac-toe's 2,000 and 10,000.

#### Recommended Connect 4 presets (untested)

Start with the first option: **6 games per session** and the default `batchesPerTraining: 16`. Six games add about 120–240 positions per session, which keeps the ratio near tic-tac-toe's (about 4–8 samples per new position). The target network is then refreshed every 60 games, and 150,000 remembered positions hold the last 4,000–7,000 games.

| Preset | `sessions` | `gamesPerSession` | Total games | Training steps |
| --- | --- | --- | --- | --- |
| Quick | 1,000 | 6 | 6,000 | 1,000 |
| Longer | 10,000 | 6 | 60,000 | 10,000 |

```ts
export const TRAINING_PRESETS: readonly TrainingPreset[] = [
  { id: 'quick', label: 'Quick', sessions: 1_000, gamesPerSession: 6 },
  { id: 'longer', label: 'Longer', sessions: 10_000, gamesPerSession: 6 },
];
```

Why these totals:

- **More sessions, not more games per session.** The number of sessions is the number of training steps. Tic-tac-toe used 100 (Quick) and 500 (Longer). Connect 4 has vastly more positions, so it needs many more steps.
- **Quick (6,000 games)** checks that the AI learns at all: it should soon beat a random player most of the time as both colors. It will not be strong.
- **Longer (60,000 games)** is a starting point for real strength. Expect to need more; raise `sessions`, not `gamesPerSession`, and track progress with **Evaluate**.
- **Time.** A tic-tac-toe step takes about 0.4 s, including its 20 games. A Connect 4 step is likely several times slower, because the network is larger and each sampled position has up to 7 opponent replies to value. Guess 1–2 s per step: about 15–35 minutes for Quick and several hours for Longer. Time 100 sessions first, then adjust `sessions` to the time you are willing to wait.

If the run is too slow, or the AI forgets what it learned, try the second option instead: 20 games per session with `batchesPerTraining: 48`. This gives the same ratio, with fewer but larger steps (`sessions: 300` for 6,000 games and `3,000` for 60,000 games).

### 4. Connect the app (B only)

1. Update `app.config.ts` to provide `CONNECT_FOUR` and `CONNECT_FOUR_AI_CONFIG`.
2. Adapt `components/game-board/` and `components/play-screen/` as described in [Copy and adjust](#copy-and-adjust).
3. Set new presets in `settings/training-settings.ts` (see [Recommended Connect 4 presets](#recommended-connect-4-presets-untested)).
4. Rename the project in `package.json`, `angular.json`, and `src/index.html`, and optionally `window.ttt`.
5. Rewrite the project documents for Connect 4.

### 5. Verify

1. `npm run build` passes without errors.
2. Check the rules headlessly: bundle `ai/index.ts` and `connect-four/game.ts` with esbuild, as described in [development.md](development.md#verifying-changes-without-the-browser-ui). Play random games and check that every `applyAction()` result is legal, wins in all four directions are detected, a full board is a draw, and mirroring a state and its action gives the mirrored next state.
3. Run a short self-play training (`SelfPlayTrainer`) and an evaluation (`Evaluator`) to check that nothing crashes. Expect Connect 4 to need many more games than tic-tac-toe before the AI plays well.
4. In the browser (B): play Human vs. Random, train with a small preset, reload to check the autosave, then export and re-import the model.

## How perfect Connect 4 players win: odd and even threats

This is background for the encoding, the network, and the success criterion. The AI has to discover all of it through self-play. Never feed it in as rules, hints, or labels (see `AGENTS.md`).

Rows are numbered 1–6 from the bottom. In `GameState.cells` (row-major, row 0 at the bottom), rows 1, 3, and 5 are row indexes 0, 2, and 4.

- **A threat** is an empty cell that would complete four in a row for one player. Because of gravity, it can be played only once the cell below it is filled. Neither player wants to fill the cell below the opponent's threat, so threats often stay open until late in the game. When the other columns are full, someone is forced to play below a threat (**zugzwang**).
- **Parity decides who is forced.** Every column has 6 cells, an even number. As the board fills up, the starter usually gets the cells on odd rows, and the second player gets the cells on even rows. The second player can force this by always answering in the same column as the starter.
- **The starter** therefore wins with a threat on an **odd row** (1, 3, 5), as long as the second player has no even-row threat below it in the same column. The rest of the open cells don't matter: the remaining columns fill up until the second player is forced to play below the starter's threat.
- **The second player** can win only with a threat on an **even row** (2, 4, 6). He must also prevent the starter from getting an odd-row threat below it in the same column, for example on row 3 below his threat on row 4. When that column fills up, the lower threat is reached first and wins.
- A threat on the "wrong" row (an even row for the starter, an odd row for the second player) usually can't be forced. The opponent never has to fill the cell below it.
- **With perfect play, the starter wins** by playing the center column first. Connect 4 was solved in 1988, independently by James D. Allen and Victor Allis.

What this means for the AI:

- **Keep the "I started" flag** in the encoding. The same pattern is a winning threat for one player and worth almost nothing for the other.
- **Adapt the success criterion.** Perfect self-play in Connect 4 doesn't draw: the starter wins every game. A frozen model whose starter wins 100% of self-play games is necessary, but not sufficient, for perfect play, just like the draw rate in tic-tac-toe.
- **Values are decided long before the end.** An odd-row threat set up in the middle of the game can decide the outcome 20 moves later, beyond any practical search depth. The network has to learn this from experience, so use `futureValueDiscount: 0.99` (step 3). Also keep the row number visible to the network: dense layers see it automatically. In the convolutional network, keep the flatten step rather than averaging over the board.

As a rule of thumb this is right. When both players have threats in different columns, there are more cases; Victor Allis described them in 1988.

### Easy and tricky wins (not implemented)

Two won positions can be very different to play:

- **An easy win:** the starter sets up the odd-row threat early, with little room for mistakes along the way. Once it stands, the rest of the game is just filling up the columns, until the second player has to play in the last column, below the threat, and the starter wins.
- **A tricky win:** the threat takes longer to set up. Along the way the starter has to avoid many tricky moves by the second player. At several turns only one move, or very few, keeps the win. The margin of error is small.

The difference is **how many chances the winner has to go wrong** before the win is safe. The AI described in this guide can't see that difference yet.

#### Why the discount doesn't help

The discount (−0.95 in tic-tac-toe, `futureValueDiscount: 0.99` here) makes a later loss look better than an early one. That doesn't separate easy from tricky wins. In both, the trap pays off only when the board is nearly full, so both games last about 40 moves, and the discount scores them almost the same.

#### Why the AI scores both the same

The training target is −0.95 × the opponent's **best** reply score. It assumes both players always find the best move. A well-learned won position therefore scores close to +1 in both cases: when every move keeps the win, and when exactly one move does at each of the next 10 turns.

For the same reason, the second player has no reason to prefer a tricky move. With perfect play, Connect 4 is lost for the second player, so a well-learned network scores all of its moves close to −1. Tricky moves only pay off against a starter who makes mistakes. In self-play, that is the AI itself while it is still learning.

#### Two different measures

There are two things to measure, and they are linked:

| Measure | Question | Who uses it |
| --- | --- | --- |
| **Starter's own margin** | At each of my turns until the trap is set, how many of my moves keep the win? | The starter, to choose the safest path to the win |
| **Opponent's chances to err** | How many of the opponent's replies keep their result? | The second player, to set tricky moves |

The link: a **tricky move** by the second player is one after which the starter has only a few moves that keep the win. Counting the opponent's good replies is therefore the right measure for the **second player**. For the **starter** it is not enough. It looks only one turn ahead and says nothing about the starter's own later turns, where most of the danger lies.

#### Fix 1: tie-breakers in move choice (training unchanged)

These apply only when several moves have about the same score. They can't make the AI pick a clearly worse move.

- **Second player:** choose the move that leaves the starter the **fewest replies that keep the win**.
- **Starter:** choose the move after which **my own number of safe moves stays highest**, looking ahead through the search. Take the smallest or the average count over my turns within the search depth as an estimate of my margin.

The planned search (see [Searching several moves ahead](#possible-improvement-searching-several-moves-ahead-not-implemented)) already computes the scores this needs. It only sees as far as its depth, for example 4 half-moves, so a long, tricky setup is only partly visible. Make the tie-breakers a setting, so they can be compared with plain best-move play.

#### Fix 2: soft targets (changes training, experimental)

Replace "the best move" in the training target with a **weighted average** over the moves, with better moves weighted more (softmax). A **temperature** sets how much weight weaker moves get: at 0 it is the plain maximum, and the higher it is, the more weaker moves count. Give each side its own temperature:

- **Softening my own choices** lowers the score of positions where only one move keeps the win. The network learns the margin of error itself, over many moves instead of only the search depth, and the starter prefers easy, robust wins.
- **Softening the opponent's choices** raises the score of positions where the opponent can easily go wrong. This rewards tricky moves.

One network plays both sides, so you can't simply soften one maximum. Each position has to know whose choices are softened. The "I started" flag together with whose turn it is tells you this.

**Risks:** the scores no longer mean perfect play. The AI might avoid a narrow win, or play for a mistake that a strong opponent won't make. Start with low temperatures, and measure each side separately with **Evaluate**. Changing the target doesn't change the network's inputs or outputs, so saved models stay compatible.

Both fixes use only the AI's own scores, so they keep to the training rules in `AGENTS.md`.

#### Recommendation

1. Start with plain best-move targets.
2. Once the search works, add the tie-breakers as a setting.
3. Try soft targets only as a measured experiment.

## Possible improvement: searching several moves ahead (not implemented)

Today the AI looks **one move ahead**: for each legal move it asks the network to rate the position that move leaves behind (the afterstate), and it plays the best one. Its training target looks one step further (−0.95 × the opponent's best reply score). In tic-tac-toe this is enough, because a small network can learn almost exact values. In Connect 4 it probably is not:

- There are about 4.5 trillion positions, so the network will make value errors.
- The important tactics are several moves deep: double threats, forced sequences, and odd/even-row threats (see [How perfect Connect 4 players win](#how-perfect-connect-4-players-win-odd-and-even-threats)).
- With one-move lookahead, every network error goes straight into the move choice. Nothing corrects it.

### The idea: search, with the network at the leaves

Instead of rating the position right after its move, the AI plays out the replies in its head:

```
My move A
 ├─ opponent reply 1 → my reply → ask the network: +0.3
 ├─ opponent reply 2 → my reply → ask the network: −1 (I lose!)
 └─ ...
```

- At **its own** turns it assumes it picks the best option; at the **opponent's** turns it assumes the opponent picks the worst option for it. This is **minimax** (or **negamax**, the same thing written from the view of the player to move).
- Only at the end of each line (the **leaf**), or at a finished game, does it use a value: the network's estimate, or the real result (+1, 0, −1).

If the network wrongly rates move A at +0.5, the search sees that reply 2 creates a double threat, so A is really worth −1, and the AI avoids it. **Search corrects network mistakes that show up within the search depth.**

It also helps learning: the training target can be "the value found by a search a few moves deep" instead of a one-step target. Better targets train a better network, which in turn makes the search better. AlphaZero is built on this loop (with Monte Carlo tree search, a selective search, instead of minimax).

Search does **not** break the self-learning rule in `AGENTS.md`. It uses only the game rules from `GameDefinition` (legal actions, apply action, outcome) and the AI's own network. It adds no outside knowledge, scripted tactics, or solved positions.

### How deep to search

There is no single right depth. It is a trade-off between strength and speed, so make it a setting in `AiPlayerConfig` (for example `searchDepth`) and measure it rather than fixing it in code.

| Depth | Positions to rate (7 moves per turn, without pruning) | What it catches |
| --- | --- | --- |
| 1 (today) | 7 | Nothing beyond the network's own judgment |
| 2 | about 49 | Blocking the opponent's immediate win |
| 4 | about 2,400 | Simple double threats and short forced sequences |
| 6 | about 118,000 | Deeper tactics, but slow in the browser |

Suggestions (untested):

- **Training: depth 2–4.** Self-play plays thousands of games, so every move must be cheap. Depth 4 is the current plan; it trains slower than 2, so time it first. The training depth is independent of the depth used for playing (see [Difficulty levels](#possible-improvement-difficulty-levels-not-implemented)).
- **Playing and evaluation: depth 4–6.** This runs once per move, so it can afford more.
- **Prefer even depths.** The search then ends after the opponent's reply. Odd depths tend to be too optimistic, because the opponent's last answer is missing.
- **Or use a time budget** instead of a fixed depth: search depth 1, then 2, then 3, and so on until the time runs out (**iterative deepening**).
- **Rate all leaves of a search in one network call** (one batch), not one call per leaf.
- **Pick the depth by measurement:** compare a few depths by training time and by **Evaluate** results (self-play draws, results against random). Take the smallest depth after which results stop improving.

Wins that lie **beyond** the search depth are not seen by the search; plain minimax would miss them too. They are the network's job: at a leaf it estimates "this position is winning" from experience. The search handles short tactics; the network handles everything beyond the depth limit.

**Tic-tac-toe caution:** a depth of 9 would search the whole game and make the network pointless. That is exactly the exhaustive game-tree shortcut `AGENTS.md` forbids. Keep the depth there at 1–2 so the network still has to do the learning.

### Alpha-beta pruning

Alpha-beta pruning is a shortcut for minimax. It skips lines that **cannot change the decision**. It always gives **exactly the same value** as plain minimax, only faster, so depth 4 in Connect 4 needs a few hundred leaves instead of about 2,400 with good move ordering, or you can search roughly twice as deep for the same cost.

#### Example

A depth-2 search: my move, then the opponent's reply. Each number is the score of the position after that reply, from my point of view, between −1 (loss) and +1 (win). It is the network's estimate, or the real result (+1, 0, −1) if the game has ended. `[n]` shows the order in which positions are searched, `✂` a skipped position, and `★` the chosen move.

```
                              ME TO MOVE  (I pick the highest)
                                        │
      ┌────────────────────┬────────────┴───────┬────────────────────┐
   Move A               Move B               Move C               Move D
   = 0.3                ≤ 0.1  ✂             ≤ 0.2  ✂             = 0.4  ★
      │                    │                    │                    │
  OPPONENT             OPPONENT             OPPONENT             OPPONENT
  (picks lowest)       (picks lowest)       (picks lowest)       (picks lowest)
      │                    │                    │                    │
  ┌───┼───┐            ┌───┼───┐            ┌───┼───┐            ┌───┼───┐
 [1] [2] [3]          [4]  ·   ·           [5] [6]  ·           [7] [8] [9]
 0.3 0.5 0.4          0.1  ✂   ✂           0.6 0.2  ✂           0.7 0.4 0.5
```

**Best so far** is the score my best move is already guaranteed (alpha):

| Step | Position | Score | Best so far | What happens |
| --- | --- | --- | --- | --- |
| 1–3 | A's replies | 0.3, 0.5, 0.4 | – → **0.3** | The opponent would pick 0.3, so A = 0.3. |
| 4 | B, 1st reply | 0.1 | 0.3 | 0.1 < 0.3, so B can't beat A. **Cut** its other 2 replies. |
| 5 | C, 1st reply | 0.6 | 0.3 | Not below 0.3, so nothing is proven yet. Continue. |
| 6 | C, 2nd reply | 0.2 | 0.3 | 0.2 < 0.3, so **cut** the last reply. |
| 7–9 | D's replies | 0.7, 0.4, 0.5 | 0.3 → **0.4** | No reply is below 0.3. D = 0.4, the **new best move**. |

9 of 12 positions are searched, and D is chosen, the same move plain minimax picks.

- **Alpha** is the best score the player to move is already guaranteed elsewhere in the search (here 0.3, later 0.4).
- **Beta** is the best score the opponent is already guaranteed.
- When a line cannot beat alpha for one side or beta for the other, it is dropped.

How the search works:

- **Depth-first, always to the full depth.** Move A is searched completely before B is started. Each score in the bottom row is the result of searching that position to the depth limit, not a quick early guess. In a deeper search, each of these positions is itself the top of a smaller tree like this one, with the same cuts inside it.
- **A move is searched only until one reply proves it can't beat the best so far.** Any reply can do that, not only the first. If no reply does, the move is searched completely and becomes the new best move (D).
- **No move is dropped because it looked bad at a shallower depth.** That would be a different, unsafe technique (forward pruning, as in beam search): a move that looks bad at depth 1 can turn out well deeper.

**Does pruning drop a winning line by accident?** No. A move is cut only after **one opponent reply has been fully searched** and shown that the move is no better than an option already found. Even if one of B's other replies would let me win 10 moves later, the opponent would simply not play it; they would play the 0.1 reply. A move is only truly winning if it wins against **every** opponent reply. Pruning can skip parts of a winning move (for example my other answers once one answer is known to win), and with ties it may pick a different but equally good move, but it never picks a worse one.

**Scores are estimates, not final outcomes.** If the network misjudges a leaf, B might really be better than A. Plain minimax would make the same mistake with the same leaf values. That error comes from the network and the **depth limit**, not from pruning. A deeper search or a better network fixes it; removing pruning does not.

**Training targets from a search:** the value of the root equals the plain minimax value for the same leaf estimates, so it can be used as a target. Positions inside the tree that were cut off only have a bound (B is "at most 0.1"), not a value. Never train on a bound.

#### Move order

Pruning works best when good moves are searched first, so a high alpha is found early. Here is the same tree with my moves ordered best first and the opponent's replies ordered worst for me first:

```
                              ME TO MOVE
                                   │
      ┌──────────────────┬─────────┴────────┬──────────────────┐
   Move D             Move A             Move C             Move B
   = 0.4  ★           ≤ 0.3  ✂           ≤ 0.2  ✂           ≤ 0.1  ✂
      │                  │                  │                  │
  ┌───┼───┐          ┌───┼───┐          ┌───┼───┐          ┌───┼───┐
 [1] [2] [3]        [4]  ·   ·         [5]  ·   ·         [6]  ·   ·
 0.4 0.5 0.7        0.3  ✂   ✂         0.2  ✂   ✂         0.1  ✂   ✂
```

6 of 12 positions are searched instead of 9. The bar is 0.4 right away, so every other move is cut after its first reply. This is the best case. With 7 moves per turn at depth 2, it searches 7 + 6 × 1 = 13 positions instead of 49. The cuts repeat inside every searched line, so the savings grow with depth.

- **The ordering only decides the order, never the cut.** A cut is based on the score after searching to the full depth. A wrong ordering still gives the correct result; it only cuts less (as in the first tree).
- **Order by the network's scores:** game-agnostic, fits the shared AI code. It costs one extra network call per node, which can be batched. At depth 1 the AI already rates every move, so ordering the root is almost free.
- **Iterative deepening** gives better ordering in deeper searches: search depth 1, then 2, then 3, and so on, each time searching the previous depth's best move first. The shallower results are used only for ordering, never to discard moves.
- **Center columns first:** a Connect 4 hint. If used, it must come from the game definition (for example an optional move-ordering method on `GameDefinition`), not be hard-coded in `ai/`.

### Where it would go

Keep the search game-agnostic in `ai/` (for example `ai/search/`), using only `GameDefinition` and the value network, so tic-tac-toe and Connect 4 share it. `AiPlayer` would use it to choose moves and, optionally, to compute training targets. Changing how targets are computed does not change the network's inputs or outputs, so saved models stay compatible.

## Possible improvement: difficulty levels (not implemented)

A finished Connect 4 game should let people play against the AI at different difficulty levels. Weaker levels should play like a human: they miss difficult moves, but they never play obviously losing moves. This depends on the search from the previous section. All numbers below are estimates; nothing here has been tested.

### Train one AI, weaken it when it plays

You don't need to train several AIs. **Train one strong AI with self-play, and weaken it on purpose only when it plays.** The difficulty level belongs in how the AI chooses its moves, not in how it is trained. Training stays pure self-play, as `AGENTS.md` requires.

**Why not use weaker training snapshots?** Saving the AI at, for example, 5,000, 50,000, and 500,000 games would give weaker AIs for free. But they are weak in a **non-human way**. An early snapshot misjudges positions everywhere, so it may miss a win in one move or fail to block an obvious three in a row. Those are exactly the mistakes a level should never make.

### Training depth and play depth are separate

| | Training depth | Play depth (per level) |
| --- | --- | --- |
| Used | During self-play, to choose moves and possibly to compute training targets | Only when someone plays against the AI |
| Affects | How good the trained network becomes, and how long training takes | How strong that one network plays |
| Stored in the model? | No | No |

The trained network only scores positions. It doesn't know which depth was used during training. After training with depth 4, the same network can play at depth 2, 4, or 10: deeper plays stronger, shallower plays weaker. So training at depth 4 and an easy level with a lower depth don't conflict.

**Depth counts half-moves.** Depth 4 means my move, the opponent's reply, my move, and the opponent's reply. "4 of my own moves ahead" would be depth 8, which means about 50 times more positions to score.

### Two parts for every level

**1. A safety check, the same for all levels.** Before choosing a move, a short search removes every move it can prove loses:

- An immediate win is always played.
- An immediate threat is always blocked.
- It never plays directly below the opponent's threat.
- At **depth 4** it also sees simple double threats: the opponent creates two threats at once, and only one can be blocked.

**2. A move choice that depends on the level, among the remaining safe moves.** The level's own search (depth 2, 4, 6, …) scores the safe moves, and the level then picks one of them, more or less precisely:

| Setting | Effect | Human-like? |
| --- | --- | --- |
| **Search depth** | Sees tactics within N half-moves, nothing beyond | Yes: misses deep traps |
| **Picking among near-best moves** | Picks one of the moves that score close to the best, at random, weighted by score (softmax with a **temperature**: the higher it is, the more often weaker moves are chosen) | Yes: misjudges close calls, not clear ones |
| **Network quality at the search leaves** | A weaker network judges the long term worse (center columns, odd/even rows) | Partly |
| ~~Plain random moves~~ | Sometimes plays complete nonsense | No; don't use this in play |

So at a low level depth (for example 2), the AI still never makes a blunder that the depth-4 safety check catches, but it judges the remaining moves less well. Weaker levels make **choice mistakes, not blunders**. Their mistakes happen mainly in **complex positions**, where several moves look about equally good. Humans make their mistakes there too.

### What the safety check can and can't guarantee

It guarantees **no loss to anything within its depth**, not "never a bad move":

- **Longer forcing sequences** (threat, forced block, threat, forced block, …, win) can lie beyond depth 4. A cheap improvement: keep searching along lines where every move is a direct threat, because the reply is forced. This catches most of these sequences at little cost.
- **Slow strategic mistakes** can't be detected by any short search. One example is giving the opponent a winning odd/even trap 20 moves before the end (see [How perfect Connect 4 players win](#how-perfect-connect-4-players-win-odd-and-even-threats)). At easy levels this is intended: it is exactly the "difficult move" a human misses.

### Example levels (to be tuned)

| Level | Safety check | Level's search depth | Choice among near-best moves | Behaviour |
| --- | --- | --- | --- | --- |
| Beginner | Depth 4 | 2 | Wide (high temperature) | Wins, blocks, avoids simple double threats; otherwise loose |
| Easy | Depth 4 | 4 | Medium | Tactically sound, weak long-term plans |
| Medium | Depth 4 + forcing lines | 6 | Medium | Sees most short tactics |
| Hard | Depth 4 + forcing lines | 8 | Narrow | Rarely misjudges |
| Expert | — | 10 or more, or a time limit | Always the best | As strong as the AI gets |

Easy at depth 4 may already be too strong for casual players: a depth-4 search with a well-trained network is hard to beat. If a level is too strong, **raise its temperature rather than lowering the safety depth**, so it keeps avoiding obvious blunders.

### Make sure the levels really differ

- **Level against level:** let the levels play each other, with both colors. Each level should win clearly against the level below it, for example 70–80% of the games. Adjust any level that is too close to its neighbour.
- **No obvious blunders:** let each level play many games and check with a search that it never misses a win or a block within the safety depth.

These are evaluation games only. Never use them for training.

### What a finished Connect 4 game needs

In this order:

1. **The Connect 4 game definition** ([step 2](#2-write-the-connect-4-rules-connect-four)).
2. **The search** in `ai/`, game-agnostic ([Searching several moves ahead](#possible-improvement-searching-several-moves-ahead-not-implemented)).
3. **A long self-play training run** for the strong model, probably headless in Node. **Ship the trained model with the app**, so players don't have to train it themselves.
4. **A play-strength setting** in `ai/`: safety depth, search depth, and temperature. It stays game-agnostic. Each game defines its own levels, like `AiPlayerConfig`.
5. **A level selector on the Play screen**, with each level as an opponent. Play still never trains the AI.

The levels depend on the search (step 2). Without search only the temperature is left, and the safety check isn't possible.

## Possible improvement: a convolutional network (not implemented)

**Start with the dense network from [step 3](#network-dense-layers-first).** Switch to a convolutional network only when learning with dense layers stops making progress. All numbers below are estimates; nothing here has been tested.

### When to switch

Learning has stopped when **Evaluate** results no longer improve over further long runs (for example two more Longer runs of 60,000 games each): wins against the random player as both colors, and the starter's share of wins in self-play. Before switching, rule out the cheaper causes:

- Too few games: Connect 4 may need hundreds of thousands.
- Settings: `learningRate`, `explorationRate`, `replayBufferSize`, `futureValueDiscount`.
- Missing search: short tactics may be the real weakness (see [Searching several moves ahead](#possible-improvement-searching-several-moves-ahead-not-implemented)). Search and a convolutional network are independent and can be combined.

### Why dense layers may stall

A dense layer gets the board as a flat list of 85 numbers; it doesn't know which cells are neighbours. A pattern such as "three in a row with an empty fourth cell" must be learned separately for each place it can appear. Connect 4 has 69 possible lines of four, so this needs a lot of data, and rare patterns may never be learned.

A **convolutional layer** (`Conv2D`) slides small filters, for example 3 × 3 cells, over the board and **uses the same weights at every position**. A filter that recognizes three pieces on a diagonal works everywhere on the board. This matches Connect 4, where threats are local patterns that can appear anywhere.

### Suggested network

```
6 × 7 × 4 grid
  → Conv2D 64 filters 3 × 3, padding 'same', ReLU
  → Conv2D 64 filters 3 × 3, padding 'same', ReLU
  → Conv2D 64 filters 3 × 3, padding 'same', ReLU
  → Flatten → Dense 64 ReLU → Dense 1 tanh
```

- **What each unit sees grows with each layer.** A unit in the first layer sees 3 × 3 cells, in the second 5 × 5, and in the third 7 × 7. That covers any line of four. Stacked 3 × 3 filters reach that far with fewer weights than one 4 × 4 filter.
- **ReLU and tanh stay**, for the same reasons as in the dense network. ReLU keeps the training signal strong through the hidden layers, and tanh keeps the score between −1 (loss) and +1 (win).
- **Flatten, not averaging.** Flatten keeps every cell's features in place, so the final dense layers know where on the board a pattern is. The row matters (odd or even, see [How perfect Connect 4 players win](#how-perfect-connect-4-players-win-odd-and-even-threats)), and so does the column, since the center is stronger. Global average pooling would throw that position away.
- **Smaller option:** most weights sit in Flatten → Dense 64 (42 cells × 64 filters × 64 units ≈ 172,000). AlphaZero's value head avoids this with a 1 × 1 convolution down to 2 filters before Flatten. That brings the network from about 250,000 to about 82,000 weights.

### Encoding for the grid

`encode()` still returns a flat list of numbers. The network reshapes it into a grid with its first layer (`tf.layers.reshape`). Use four 6 × 7 planes, stored cell by cell (`index = (row × 7 + col) × 4 + plane`, called "channels last"):

| Plane | Contents | Why |
| --- | --- | --- |
| 0 | 1 where I have a piece | |
| 1 | 1 where the opponent has a piece | |
| 2 | "I started" flag, the same value in every cell | The flag is still needed (odd and even threats), but a single number doesn't fit into a grid. |
| 3 | 1 in every cell | `'same'` padding surrounds the board with zeros, which look exactly like empty cells. This plane is 0 only outside the board, so filters can tell where the edge is. |

This gives `inputSize: 168` (6 × 7 × 4). It is a new encoding, so increase `encodingVersion`.

### Code changes

| File | Change |
| --- | --- |
| `ai/game/game-definition.ts` | Add an optional `boardShape` (for example `[6, 7, 4]` for rows, columns, and planes). Its product must equal `inputSize`. Games without it keep using dense layers only. |
| `ai/players/ai-player-config.ts` | Add a setting for the convolution layers, for example `convolutionFilters: [64, 64, 64]` (empty for none). `hiddenLayers` then describes only the dense layers after Flatten, for example `[64]`. Validate that convolution layers are used only with a game that has `boardShape`. |
| `ai/network/value-network.ts` | In the constructor, add Reshape and the `tf.layers.conv2d` layers before the dense layers, plus `tf.layers.flatten`. Increase `NETWORK_VERSION`, because the kind of layers changes. Update `describeHiddenLayers()`: it reads only 2-D dense weights, so it must also describe the 4-D convolution weights in the error message. |
| `ai/players/ai-player.ts` | Pass `boardShape` and the convolution setting to both `ValueNetwork`s. |
| `connect-four/game.ts` | New `encode()` as above, `inputSize: 168`, `boardShape: [6, 7, 4]`, a higher `encodingVersion`. |
| `connect-four/ai-config.ts` | `convolutionFilters: [64, 64, 64]`, `hiddenLayers: [64]`. |

The mirror symmetry is unchanged: `transformState()` still mirrors the state before it is encoded. Saved dense models can't be loaded into the convolutional network, so training starts over. Tic-tac-toe should keep dense layers, because a 3 × 3 board is the size of a single filter.

### Comparison

| | Dense [256, 128] | Conv2D as above |
| --- | --- | --- |
| Input | Flat list of 85 numbers | 6 × 7 grid with 4 planes (168 numbers) |
| A learned pattern works | Only where it was learned | Everywhere on the board |
| Knows the position on the board | Yes, every cell has its own weights | Through Flatten and the dense layers after it |
| Weights | about 55,000 | about 250,000 (about 82,000 with the smaller head) |
| Multiply-adds per position | about 55,000 | about 3.4 million, roughly 60 times more |
| Games needed | More | Fewer, because patterns are shared |
| Speed | Fast on the CPU backend | Slow on the CPU; use the WebGL backend in the browser |
| Changes to `ai/` | None | `GameDefinition`, `AiPlayerConfig`, `ValueNetwork`, `NETWORK_VERSION` |

The convolutional network has more weights only because of the large Flatten → Dense step. Its many more multiply-adds come from applying each filter at all 42 cells. The AI scores many positions: up to 7 afterstates for each self-play move and up to 7 opponent replies for each training sample, more with search. So time 100 sessions before choosing presets, and try 32 filters instead of 64 (about 4 times fewer multiply-adds) if training is too slow.
