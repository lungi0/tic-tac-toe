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
| `AGENTS.md`, `README.md`, `development.md`, `todo.md` (project root) | Rewrite for Connect 4. Keep the purpose, training constraints, success criterion, and conventions; drop the tic-tac-toe measurements, which do not carry over. |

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
- `encode(state, perspective)`: exactly `inputSize` numbers from the view of `perspective`. For example, an "I started" flag (worked out from the piece counts and the player to move) plus two 42-cell yes/no maps (mine, opponent's) give `inputSize: 85`, like the tic-tac-toe encoding. Two maps without the flag (84 values) also work; an empty-cell map would be redundant.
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

## Possible improvement: searching several moves ahead (not implemented)

Today the AI looks **one move ahead**: for each legal move it asks the network to rate the position that move leaves behind (the afterstate), and it plays the best one. Its training target looks one step further (−0.95 × the opponent's best reply score). In tic-tac-toe this is enough, because a small network can learn almost exact values. In Connect 4 it probably is not:

- There are about 4.5 trillion positions, so the network will make value errors.
- The important tactics are several moves deep: double threats, forced sequences, and odd/even-row threats.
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

- **Training: depth 2–3.** Self-play plays thousands of games, so every move must be cheap.
- **Playing and evaluation: depth 4–6.** This runs once per move, so it can afford more.
- **Prefer even depths.** The search then ends after the opponent's reply. Odd depths tend to be too optimistic, because the opponent's last answer is missing.
- **Or use a time budget** instead of a fixed depth: search depth 1, then 2, then 3, and so on until the time runs out (**iterative deepening**).
- **Rate all leaves of a search in one network call** (one batch), not one call per leaf.
- **Pick the depth by measurement:** compare a few depths by training time and by **Evaluate** results (self-play draws, results against random). Take the smallest depth after which results stop improving.

Wins that lie **beyond** the search depth are not seen by the search; plain minimax would miss them too. They are the network's job: at a leaf it estimates "this position is winning" from experience. The search handles short tactics; the network handles everything beyond the depth limit.

**Tic-tac-toe caution:** a depth of 9 would search the whole game and make the network pointless. That is exactly the exhaustive game-tree shortcut `AGENTS.md` forbids. Keep the depth there at 1–2 so the network still has to do the learning.

### Alpha-beta pruning

Alpha-beta pruning is a shortcut for minimax. It skips lines that **cannot change the decision**. It always gives **exactly the same value** as plain minimax, only faster, so depth 4 in Connect 4 needs a few hundred leaves instead of about 2,400 with good move ordering, or you can search roughly twice as deep for the same cost.

Example:

```
Move A: opponent replies → 3, 5, 4    → A is worth 3 (the opponent picks the reply worst for me)
Move B: opponent's first reply → 1    → stop searching B
```

After B's first reply, B is worth **at most 1**, because the opponent can always choose that reply. A is already worth 3, so B can never be chosen, and its other replies need not be searched.

- **Alpha** is the best score the player to move is already guaranteed elsewhere in the search (here 3).
- **Beta** is the best score the opponent is already guaranteed.
- When a line cannot beat alpha for one side or beta for the other, it is dropped.

**Does pruning drop a winning line by accident?** No. A branch is cut off only after **one opponent reply has been fully searched** and shown that the branch is no better than an option already found. Even if one of B's other replies would let me win 10 moves later, the opponent would simply not play it; they would play reply 1. A move is only truly winning if it wins against **every** opponent reply. Pruning can skip parts of a winning move (for example my other answers once one answer is known to win), and with ties it may pick a different but equally good move, but it never picks a worse one. Missing a win that is 10 moves away is caused by the **depth limit**, not by pruning.

**Move order matters.** Pruning works best when good moves are searched first, so a high alpha is found early. Simple orderings:

- **By the network's scores:** game-agnostic, fits the shared AI code.
- **Center columns first:** a Connect 4 hint. If used, it must come from the game definition (for example an optional move-ordering method on `GameDefinition`), not be hard-coded in `ai/`.

### Where it would go

Keep the search game-agnostic in `ai/` (for example `ai/search/`), using only `GameDefinition` and the value network, so tic-tac-toe and Connect 4 share it. `AiPlayer` would use it to choose moves and, optionally, to compute training targets. Changing how targets are computed does not change the network's inputs or outputs, so saved models stay compatible.
