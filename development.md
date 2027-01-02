# Development

## Run locally

This is an Angular project (Angular CLI 22, standalone components, zoneless change detection, signals). From the project root:

```sh
npm install
npm start          # ng serve on http://localhost:4200/
npm run build      # production build in dist/tic-tac-toe/browser
```

TensorFlow.js is installed from npm (`@tensorflow/tfjs-core`, `-layers`, `-backend-webgl`, `-backend-cpu`, version 4.22) and bundled, so no CDN access is needed. The full `@tensorflow/tfjs` package is not used: its `tfjs-data` part depends on Node built-ins and does not build for the browser. `src/app/ai/network/tf.ts` re-exports the parts the AI needs.

On startup the app restores the AI saved in this browser, if there is one; otherwise it starts with an untrained AI.

## Publish on GitHub Pages

`.github/workflows/deploy-pages.yml` builds the app on every push to `main` (or when started manually from the Actions tab) and deploys it to `https://lungi0.github.io/tic-tac-toe/`. It builds with `--base-href` set to the Pages subpath and publishes `dist/tic-tac-toe/browser`. One-time setup: in the repository on GitHub, open **Settings → Pages** and set **Source** to **GitHub Actions**.

Angular writes `3rdpartylicenses.txt` to `dist/tic-tac-toe/`, outside the published folder, and lists the TensorFlow.js packages and `seedrandom` without license text because their npm packages ship no LICENSE file. The workflow appends `licenses/third-party-supplement.txt`, which holds those texts, and publishes the result as `3rdpartylicenses.txt` with the site. Update that file when a bundled dependency without a LICENSE file is added or its version changes.

### AI settings screen

- **Active AI** line: how many self-play games the active AI has been trained on, whether that training is unsaved, and whether an AI is saved in this browser.
- **Presets:** **Quick** (100 sessions × 20 games = 2,000 games) and **Longer** (500 × 20 = 10,000 games, the default as phase 1 of the training plan). The counts can also be edited; the preset is then shown as *Custom*. Both counts must be whole numbers of at least 1. Each session plays that many self-play games, then trains once. The presets are based on [Measuring progress](#measuring-progress), which was measured with 21 games per session: 2,100 games often, but not reliably, reach 100% self-play draws; 10,500 games gave the strongest measured results. 20 games per session gives rounder totals; it trains about 5% more per game, which is not expected to make a measurable difference (not re-measured). Neither preset guarantees perfect play.
- **Exploration (%):** the chance per move of choosing a random legal move in the next training run. Enter any percentage from 0 to 100, including decimals. It defaults to 20% (phase 1 of the training plan) and is independent of the preset. At 0%, the AI still trains, but does not choose random moves for exploration. This setting does not affect Play.
- **Learning rate:** the step size of the weight updates in the next training run. Any number greater than 0 and at most 1 (`MAX_LEARNING_RATE`); it defaults to 0.001 (phase 1 of the training plan, the same as `TIC_TAC_TOE_AI_CONFIG.learningRate`) and is independent of the preset. Smaller values learn more slowly but more steadily, for example to settle a trained AI (see [Suggested training plan](#suggested-training-plan-not-measured)). It is applied to the active AI when Train starts (`SelfPlayOptions.learningRate`); a changed value starts a new Adam optimizer, so Adam's running averages start over while the weights are kept. It is not saved with the AI: a restored, loaded, or imported AI trains with the value on the screen.
- **Suggested training plan:** a collapsible hint below the training settings shows the phases of the [Suggested training plan](#suggested-training-plan-not-measured) (games, exploration, near-best tolerance, learning rate) and reminds the user to set the tolerance to 0.2 before Play and Evaluate, and to export after each phase and keep the best. It only shows the plan; the user enters each phase's values.
- **Move choice → Near-best tolerance:** the AI picks at random among the legal moves it rates within this value of its best move (ratings go from −1 to +1). Any number from 0 to 2 (`MAX_NEAR_BEST_TOLERANCE`; 2 allows every legal move); default 0.3 on this screen (`DEFAULT_MOVE_CHOICE_TOLERANCE`, phase 1 of the training plan; set it to 0.2 before playing, as the plan suggests). `AiPlayer.selectAction()` itself still defaults to 0.2 (`DEFAULT_NEAR_BEST_TOLERANCE`). 0 always picks the best move (exact ties at random). Applies to training (non-exploration moves) and to Play, takes effect on the next move, and stays in place after Load, Reset, and Import. It is locked during model operations. While it is invalid, Train is disabled and matches with the AI can't start.
- **Train:** continues training the active AI by self-play. Training never animates or draws the board; it yields to the browser after every session to show progress. When at least one training step ran, the AI is **saved automatically** in this browser. The success message shows how long training took, excluding the save. If saving fails (for example, storage is full), the trained AI stays active, is marked *not saved*, and can still be exported. If the run was too short to train (fewer than 64 recorded moves), nothing is saved.
- **Results:** while training runs, the screen shows the run's self-play results so far, updated after every session: starter wins, second-player wins, and draws, with counts and percentages. Starters alternate, so both sides start equally often. The results include games played with the chosen exploration rate and with the model still learning, so they are not a measure of strength. The results of the last run stay visible until the next training starts or another AI becomes active (Load, Reset, Import).
- **Evaluate:** tests the active AI without changing it (`Evaluator` in `src/app/ai/training/evaluation.ts`). The AI plays without exploration and with the evaluation's own **Near-best tolerance** input (default 0: always the best move, exact ties at random; 0–2 like the training setting, which it does not change or use), and no move is recorded or trained. The **Self-play games** input defaults to 200 (`DEFAULT_EVALUATION_SELF_PLAY_GAMES`) and must be a whole number of at least 2 so both sides can start. Evaluate is disabled if either input is invalid. It plays the selected number of games against itself with alternating starters, then 500 games against a random player as the starter and 500 as the second player (`EVALUATION_RANDOM_GAMES_PER_SIDE`). The screen shows the completed self-play count and results (starter wins, second-player wins, draws) and the AI's wins, losses, and draws against the random player for each side, plus the tolerance used and a short verdict. A perfect AI draws every self-play game and never loses; this is necessary but not sufficient for perfect play (the random player does not try every line). Because the AI plays its best move, self-play games from the same starter usually repeat the same game. The random player is only an evaluation opponent; its games are never used for training. Evaluation takes about 3 seconds in Chrome at the default count; larger runs take longer. The results stay visible until the next evaluation or training run or until another AI becomes active (Load, Reset, Import). Evaluate is disabled while Train, Load, Reset, Import, or Export is running; it can run during a Play match.
- **Load:** replaces the active AI with the one saved in this browser.
- **Reset:** after confirmation, deletes the saved AI and starts a new, untrained AI.
- **Import file…:** validates a model file (format, game, network and encoding versions, weight shapes and size, finite values), saves it in this browser, then makes it the active AI. A failed import leaves the current AI and the saved AI unchanged.
- **Export file:** downloads the active AI as a JSON file (`tic-tac-toe-ai-<date>.json`).

Train, Load, Reset, and Import are disabled while another of these operations or a Play match with the AI is running. The replay buffer is saved with the AI (in this browser and in exported files): a restored, loaded, or imported AI continues training with its saved replay buffer; Reset starts with an empty one, and so do files saved before the buffer was included.

### Play screen

- **Player 1** and **Player 2** can each be **Human**, **Random** (random legal moves), or **AI**. The default is Human vs. AI. Player 1 always plays X and Player 2 always plays O. Player 1 starts the first match; after every finished match the other player starts the next one. The labels show each player's mark, for example *Player 2 (O)*.
- **Start** plays one match. Computer moves (Random and AI) are made automatically after a 600 ms delay (`COMPUTER_MOVE_DELAY_MS` in `play-store.service.ts`), so AI vs. Random, AI vs. AI, and Random vs. Random can be watched. When both players are computers, a **Delay between moves** slider (0–2 s in 0.1 s steps, default 0.6 s) sets this delay instead; it can be changed during a match (it applies from the next scheduled move) and is kept when the players change. On a human's turn, the free cells can be clicked (or used with the keyboard); all other cells are disabled.
- The finished board stays visible until **Rematch**; the sides are switched as soon as the match ends, and the result text says who plays X next. **Stop match** abandons a running match without switching sides. Players can only be changed outside a match; changing them clears the board and the Play score and gives Player 1 X again.
- The score counts wins by player (not by mark) and draws since the last change of players.
- Every legal cell shows the active AI's move score at the bottom, from the perspective of the player to move, even if neither player is AI. Scores are shown with two decimals and coloured by the nearest outcome (`OUTCOME_THRESHOLD` = 0.5 in `game-board.component.ts`): ≥ 0.5 is green (predicted win), ≤ −0.5 is red (predicted loss), and anything in between is black (predicted draw). These are estimates, not probabilities. Predictions are hidden during AI operations and when the match has no legal moves.
- The AI plays without exploration, choosing among its near-best moves (see **Near-best tolerance**), and never trains or records moves in Play. Matches with the AI can't start while an AI operation runs (restoring, loading, resetting, training, saving, evaluating, importing, or exporting), or while the near-best tolerance is invalid. Leaving the Play screen abandons a running match.

### Console API (`window.ttt`)

| Member | Purpose |
| --- | --- |
| `train(sessions?, gamesPerSession?)` | Sets the counts (if given), then runs the same guarded training with autosave as **Train**. Resolves with the outcome (`{ type, text }`). |
| `evaluate()` | Runs the same evaluation as **Evaluate** and resolves with its results (`nearBestTolerance`, `selfPlay`, `asStarter`, `asSecondPlayer`), or with the error outcome if it could not run. |
| `evaluationTolerance` | Same setting as the Evaluate **Near-best tolerance** (default `0`). Used only by Evaluate. |
| `evaluationSelfPlayGames` | Same setting as Evaluate **Self-play games** (default `200`). Used only by Evaluate. |
| `explorationRate` | Same setting as **Exploration (%)**, expressed as a probability from `0` to `1` (default `0.2` for 20%). Not used in Play. |
| `learningRate` | Same setting as **Learning rate** (default `0.001`). Used by the next training run. |
| `nearBestTolerance` | Same setting as **Near-best tolerance** (default `0.3`). Used in training and Play. |
| `aiSettings` | The `AiSettingsStoreService` data store (`trainingSettings()`, `evaluationSettings()`, `nearBestTolerance()`, `updateTraining()`, `applyPreset()`, `updateEvaluation()`, `setNearBestTolerance()`, validation errors). |
| `aiStatus` | The `AiStatusStoreService` data store (`gamesTrained()`, `isUnsaved()`, `hasCheckpoint()`, `currentOperation()`, `isBusy()`, `matchInProgress()`, `lastOutcome()`, training and evaluation `…Progress()` / `…Results()`). |
| `play` | The `PlayStoreService` data store (`player1()`, `player2()`, `starter()`, `state()`, `status()`, `score()`, `lastWinner()`, …). |
| `models` | The `AiModelsService` service (`load()`, `reset()`, `importModel(file)`, `exportModel()`); `load()` and `reset()` resolve with the outcome. |
| `gameMaster` | The `GameMasterService` Play service (`setPlayer(participant, kind)`, `startMatch()`, `stopMatch()`, `submitHumanAction(action)`, `canStartMatch()`, `isAiUnavailable()`, `movePredictions()`). `movePredictions()` returns a map from legal action to raw score, or `undefined` while the AI is busy. |

State is read from the data stores and changed through their methods (for example `aiSettings.updateTraining({ sessions: 10 })`). The former `settings`, `activeAi`, `operations`, `training`, `evaluation`, and `aiPlayer` members were removed: the AI itself stays inside `ActiveAiService`, and training and evaluation run through `train()` and `evaluate()`. `window.ttt` is set up by `ConsoleApiService` (`src/app/services/console/console-api.service.ts`). The former `startAiGame()`, `startAiLoop()`, `makeAiMove()`, `showUi`, `ai1`, `ai2`, and `AiPlayer2.saveModel(slot)` / `loadModel(slot)` were removed; they bypassed the guards. Models saved with the old slot helpers (`ai-player-2-v2-player-<slot>`) are not read.

### Saved models

The browser keeps one checkpoint in `localStorage` under `self-play-ai/<game id>/checkpoint` (about 100 KB with a full replay buffer: about 65 KB of weights and 34 KB of replay buffer; `localStorage` typically allows 5 MiB per origin). Exported files use the same JSON layout: `format`, `formatVersion` (2), `gameId`, `networkVersion` (`NETWORK_VERSION` in `ai/network/value-network.ts`), `encodingVersion` (the game's `GameDefinition.encodingVersion`), `savedAt`, `gamesTrained`, the TensorFlow.js `modelTopology` (for reference), `weightSpecs`, base64-encoded float32 `weightData`, and `replayBuffer`. Only the weights are loaded, into the network the learner builds itself; the optimizer state is not saved. A checkpoint is replaced in a single write, so a failed save keeps the previous one.

`replayBuffer` (`formatVersion` 1, `REPLAY_BUFFER_FORMAT_VERSION` in `ai/storage/model-file.ts`) stores the games whose moves are in the replay buffer, not the positions: `games` is base64-encoded bytes with, per game, the starter (0 = mark 1, 1 = mark −1), the move count, and one byte per action (so at most 255 moves per game and action numbers up to 255; enough for tic-tac-toe and Connect 4). On load, the games are replayed from their initial state through the `GameDefinition`, which rebuilds the same buffer; a file with an illegal move, corrupt bytes, or an unknown `replayBuffer.formatVersion` is rejected. The field is optional: files saved without it load with an empty replay buffer. Its format version is separate from the network and encoding versions.

### Speed

Measured in headless Chrome (WebGL backend), Angular production build: the afterstate learner with hidden layers 128 → 256 → 128 took about 56 seconds for the **Quick** preset (then 2,100 games), so about 5 minutes for **Longer**. The current 128 → 64 network took about 58 seconds for 2,940 games (140 sessions, including the autosave), so about 40 seconds for **Quick** (now 2,000 games); this was a single run. With the earlier Q-network (one output per action) Quick took about 22 seconds; the afterstate learner is slower because each training step values every legal opponent reply of the 1,024 sampled positions (about 5,000 network inputs instead of about 1,000). Before these screens existed, a 21-game session took about 1,350 ms with animations and about 230–300 ms without; training now always runs without animations. The TensorFlow.js CPU backend was slower for this network, so the main thread keeps the default backend.

Self-play games are played by 8 Web Workers (`SELF_PLAY_WORKER_COUNT`; CPU backend, one small network each). In one run on this machine, Quick (2,000 games) took about 25 seconds with workers and about 29 seconds without them (deleting `window.Worker` selects the sequential path): playing the games is only a small part of the time, and the training step (`fit` on the main thread) dominates, so more workers help little.

## Code overview

Injected service fields use a `Service` suffix (for example `operationLockService`), while store fields use `Store`: `settingsStore`, `statusStore`, and `playStore`. The public console API keeps its shorter property names, such as `aiStatus`, `models`, and `gameMaster`.

Inside `src/app/`, `ai/` contains the reusable AI, split into `game/` (the `GameDefinition` contract and `playGame()`), `players/` (`Player`, `AiPlayer`, `RandomPlayer`), `network/` (TensorFlow.js network, replay buffer, training targets), `training/` (self-play and evaluation), `storage/` (model-file codec), and `utils/` (`random.ts`: `pickRandom()`, `randomInt()`; `event-loop.ts`: `yieldToEventLoop()`). `tic-tac-toe/` implements the rules and board encoding. The Angular app picks a game, manages screens and browser storage, and renders the board. Shared state lives only in the data stores in `services/store/` (`AiSettingsStoreService`, `AiStatusStoreService`, `PlayStoreService`): they are the only services with signals, expose them read-only, and change only through methods named after what happened (for example `modelReplaced()`, `matchFinished()`). All other services hold no shared state and expose methods only: the AI services in `services/ai/` (the active AI, running operations, storage, training, and evaluation) and `GameMasterService` in `services/play/` read their inputs from the stores, report what happened to them, and return an outcome. `services/console/` builds the `window.ttt` console API. Components read the stores and call the services. `settings/` holds plain settings types with their defaults, presets, and validation functions.

| Path | Role |
| --- | --- |
| `ai/index.ts`, `ai/game/game-definition.ts` | Public AI imports, the shared immutable `GameState` (row-major cells, player to move, and outcome), and the `GameDefinition` contract for starting games, listing and applying actions, and encoding and transforming positions. The game defines the board dimensions and what an action means. |
| `game/game-token.ts` | Angular injection tokens for the selected game (`GAME_DEFINITION`) and its AI tuning (`AI_PLAYER_CONFIG`). |
| `app.config.ts` | Provides `TIC_TAC_TOE` as `GAME_DEFINITION` and `TIC_TAC_TOE_AI_CONFIG` as `AI_PLAYER_CONFIG`. |
| `app.component.*` | Root component: screen navigation (`selectScreen()` stops a running match when leaving Play), restores the saved AI on startup, and exposes `window.ttt`. |
| `components/ai-settings/` | `AiSettingsScreen`: move choice (near-best tolerance), presets, counts, exploration percentage, learning rate, the suggested training plan (`trainingPlanRows`, from `TRAINING_PLAN`), Train, Evaluate (with its own tolerance input), Load, Reset, Import, Export, progress, training results (`trainingResultRows`), evaluation results (`evaluationResultGroups`, `evaluationSummary`), and messages. |
| `components/play-screen/` | `PlayScreen`: player selectors labelled with the current mark (`participantLabel()`), Start/Rematch/Stop, the move delay slider for computer vs. computer matches (`onMoveDelayChange()`, `moveDelayLabel`), turn and result text, board, and score. Converts board clicks into tic-tac-toe actions. |
| `components/game-board/` | Renders the board from a `Board` input (row 0 at the bottom) as buttons; maps action scores from `movePredictions` to their cells and colours them as a predicted win, loss, or draw (`predictedOutcome()`) and emits `cellClicked` only for free cells while `interactive` is true. |
| `components/scoreboard/` | Shows the Play score per player. |
| `services/store/ai-settings-store.service.ts` | `AiSettingsStoreService`: the settings of the AI settings screen, so they survive screen switches. `trainingSettings` (`TrainingSettings`), `evaluationSettings` (`EvaluationSettings`), `nearBestTolerance` (training and Play, default `DEFAULT_MOVE_CHOICE_TOLERANCE`); computed `totalGames`, `presetId`, `trainingError`, `trainingWarning` (shown below the training settings without blocking training, from `trainingSettingsWarning()` with the game's `maxMovesPerGame` and the AI config's `batchSize`), `evaluationError`, `nearBestToleranceError`. Changed through `updateTraining(partial)`, `applyPreset(id)`, `updateEvaluation(partial)`, `setNearBestTolerance()`. |
| `services/store/ai-status-store.service.ts` | `AiStatusStoreService`: state of the active AI and its operations: `gamesTrained`, `isUnsaved`, `hasCheckpoint`, `currentOperation`, `lastOutcome` (`OperationOutcome`: `{ type: OperationOutcomeType, text }`), `matchInProgress`, `trainingProgress`, `trainingResults`, `evaluationProgress`, `evaluationResults`; computed `isBusy`, `canChangeModel`. Defines the string-valued `AiOperation` enum (`Restoring`, `Loading`, `Resetting`, `Training`, `Saving`, `Evaluating`, `Importing`, `Exporting`) and `OperationOutcomeType` enum (`Info`, `Success`, `Error`). Changed by the AI services through event methods: `operationStarted()`, `operationChanged()`, `operationFinished(outcome)`, `matchStarted()`, `matchEnded()`, `modelReplaced(gamesTrained)` (also clears the results), `checkpointChanged()`, `modelSaved()`, `trainingStarted()` (marks the AI unsaved until `modelSaved()` and clears the results), `trainingProgressed()`, `trainingGamesPlayed()`, `trainingEnded()`, `evaluationStarted()`, `evaluationProgressed()`, `evaluationEnded(results)`. |
| `services/store/play-store.service.ts` | `PlayStoreService`: Play state, so the score survives screen switches: `player1`, `player2`, `starter`, `lastWinner`, `state`, `status`, `score`, `computerVsComputerDelayMs`; computed `currentPlayer`, `isHumanTurn`, `usesAi`, `isComputerVsComputer`; lookups `playerKind(mark)`, `participantKind()`, `participantOf(mark)`, `markOf(participant)`. Changed only by `GameMasterService` through `playerChanged()` (resets score, starter, and board), `matchStarted()`, `stateChanged()`, `matchFinished(winner)` (credits the winner and lets the other participant start next), `boardCleared()`, `computerVsComputerDelayChanged(delayMs)`. Defines `COMPUTER_MOVE_DELAY_MS` (600), `PlayerKind`, `Participant`, `MatchWinner`, `MatchStatus`, `Score`. |
| `services/ai/active-ai.service.ts` | `ActiveAiService`: owns the active `AiPlayer`, which never leaves the service. `selectAction(state, nearBestTolerance)` (no exploration, records nothing), `playSelfPlay(options)` (`SelfPlayTrainer` with a pool of `SELF_PLAY_WORKER_COUNT` workers, or without one if the browser has no `Worker`), `evaluate(options)` (`Evaluator` against a `RandomPlayer`), `toSavedModel(gamesTrained)`, `resetToUntrained()`, and `replaceWith(saved, beforeActivate?)`, which rebuilds the AI, calls `beforeActivate` (import stores the file there), and only then disposes the previous AI. |
| `services/ai/ai-operation-lock.service.ts` | `AiOperationLockService`: `run(operation, work)` runs model operations one at a time: it refuses (with an error outcome) when another operation or, for model-changing operations, a Play match with the AI is running; otherwise it reports the start, waits until the browser has drawn it (`waitForNextPaint()` in `utils/next-paint.ts`, at most 100 ms in background tabs; the first training session blocks the page for about 0.6–0.75 s while TensorFlow.js prepares WebGL), then runs `work` and reports a change of the running operation (`work` switches to e.g. `saving` after training through `AiStatusStoreService.operationChanged()`), and outcome to `AiStatusStoreService`. Errors that `work` does not catch become error outcomes named after the operation ("Training failed: …"), so `work` only catches errors it handles differently (restore, load, import, and a failed save after training). `reserveForMatch()` / `releaseMatch()` let Play matches with the AI and model changes exclude each other. `failure(context, error)` logs an error and builds its outcome. |
| `services/ai/ai-models.service.ts` | `AiModelsService`: `initialize()` (restores the checkpoint once on startup), `load()`, `reset()`, `importModel(file)` (each resolves with the outcome), `exportModel()` (returns the file, or `undefined` if it could not run, and reports "Exported the AI as …"), `saveActiveAi()` (used by training; throws on failure). `initialize()` and `load()` share `restoreCheckpoint()`. |
| `services/ai/ai-training.service.ts` | `AiTrainingService`: `train()` runs self-play with the settings in `AiSettingsStoreService`, reports progress and results to `AiStatusStoreService`, then saves through `AiModelsService.saveActiveAi()` (also when too few moves were remembered to train; the settings screen warns about this beforehand). If saving fails (for example, localStorage is full), the trained AI stays active and the outcome suggests exporting it. It resolves with the outcome (success messages include the elapsed time, measured with `TimeMeasure` in `utils/time-measure.ts`). Clears the previous training and evaluation results first. |
| `services/ai/ai-evaluation.service.ts` | `AiEvaluationService`: `evaluate()` tests the active AI with the evaluation settings without changing it, reports progress and results to `AiStatusStoreService`, and resolves with the outcome. |
| `services/ai/model-storage.service.ts` | `ModelStorageService`: connects a private `ModelFileCodec` to `localStorage` (`hasCheckpoint()`, `readCheckpoint()`, `writeCheckpoint()`, `deleteCheckpoint()`), reads and writes model files (`parseFile()`, `serializeFile()`), and provides a download filename. |
| `settings/training-settings.ts` | `TrainingSettings` interface (`sessions`, `gamesPerSession`, `explorationRate`, `learningRate`), `TRAINING_PLAN` (the phases of the suggested training plan as `TrainingPlanPhase`: name, counts, exploration, near-best tolerance, learning rate), `TRAINING_PLAN_PLAY_TOLERANCE` (0.2), `DEFAULT_TRAINING_SETTINGS` and `DEFAULT_MOVE_CHOICE_TOLERANCE` (both from phase 1), `MAX_LEARNING_RATE` (1), `TRAINING_PRESETS` (Quick, Longer), `SELF_PLAY_WORKER_COUNT` (8), `totalGames()`, `findPresetId()`, `validateTrainingSettings()`, and `trainingSettingsWarning(settings, maxMovesPerGame, batchSize)`: a warning when all games together have fewer possible moves than one training batch, so a new or reset AI would not train (it ignores moves the AI already remembers). |
| `settings/evaluation-settings.ts` | `EvaluationSettings` interface (`selfPlayGames`, `nearBestTolerance`), `DEFAULT_EVALUATION_SETTINGS`, `EVALUATION_RANDOM_GAMES_PER_SIDE`, and `validateEvaluationSettings()`. |
| `settings/near-best-tolerance.ts` | `validateNearBestTolerance(tolerance, label)`, shared by the move choice and Evaluate tolerances. |
| `services/play/game-master.service.ts` | `GameMasterService`: runs Play matches through `GameDefinition` and reports them to `PlayStoreService` (`setPlayer()`, `startMatch()`, `stopMatch()`, `submitHumanAction()`, `setComputerVsComputerDelay(delayMs)`). Computer moves are scheduled with a delay (`computerVsComputerDelayMs` when both players are computers, otherwise `COMPUTER_MOVE_DELAY_MS`) and dropped if the match changed in the meantime. AI moves use `ActiveAiService.selectAction()` with the near-best tolerance from `AiSettingsStoreService`. `isAiUnavailable()` (an AI operation is running or the near-best tolerance is invalid) blocks `canStartMatch()` for matches with the AI; matches with the AI reserve it through `AiOperationLockService`. |
| `services/console/console-api.service.ts` | `ConsoleApiService`: builds the `window.ttt` console API. |
| `ai/training/self-play-worker-protocol.ts` | Messages between the pool and a worker: `SelfPlayRequest` (weights, starters, exploration, tolerance), `PlayedGame` (starter, actions, winner), `SelfPlayResponse`. |
| `ai/training/self-play-worker-pool.ts` | `SelfPlayWorkerPool`: `playGames()` splits a session's games evenly among the workers (`splitEvenly()`) and returns them in order; `terminate()`. Takes a worker factory, so it doesn't depend on Angular. |
| `ai/training/self-play-worker-host.ts` | `hostSelfPlayWorker(scope, game, config)`: runs inside a worker, switches to the CPU backend, loads the sent weights into its own `AiPlayer` (`loadWeights()`), plays the games, and replies with them. Never trains. |
| `workers/self-play.worker.ts` | Worker entry (created with `ng generate web-worker`, built with `tsconfig.worker.json`): calls `hostSelfPlayWorker()` with the tic-tac-toe game and config. |
| `ai/training/self-play.ts` | `SelfPlayTrainer`: headless self-play loop (`train()`, `playTrainingGame()`). If `SelfPlayOptions.learningRate` is given, `train()` first applies it with `AiPlayer.setLearningRate()`. With a `SelfPlayWorkerPool` each session's games are played by the workers using the weights from the session's start, and the trainer records their moves (`recordGame()`); without one the AI plays them itself. The pool is terminated when training ends. The AI plays both sides, starters alternate, and every move is recorded for training. Counts starter wins, second-player wins, and draws (`SelfPlayResults`) and reports them with each session's progress and in the result (`countResult()`). No Angular dependency. |
| `ai/training/evaluation.ts` | `Evaluator`: tests an AI player without changing it (`evaluate()`): no exploration, a given near-best tolerance, nothing recorded or trained. Self-play with alternating starters (`SelfPlayResults`) and games against an evaluation-only opponent for each side (`OpponentResults`, from the AI's view). Game-agnostic; no Angular dependency. |
| `ai/game/play-game.ts` | `playGame()` plays one game to completion for self-play or evaluation (only self-play passes a move recorder); `alternatingStarter()`. |
| `ai/players/ai-player.ts` | `AiPlayer` (called `AiPlayer2` in early versions, later `AfterstateLearner`): chooses moves, carries out training steps, controls when to copy weights to the frozen target network, and changes the learning rate (`setLearningRate()`, rejects values that are not greater than 0). |
| `ai/players/ai-player-config.ts` | `AiPlayerConfig` (hidden layers, learning rate, batch size, batches per training, target sync interval, future value discount, replay buffer size) `DEFAULT_AI_PLAYER_CONFIG` (the values developed on tic-tac-toe), `resolveAiPlayerConfig()` (defaults plus a game's overrides), and `validateAiPlayerConfig()`. `AiPlayer` accepts a partial config; settings it leaves out use the defaults. |
| `ai/network/training-examples.ts` | Encodes the positions and computes the scores the network should learn to predict. |
| `ai/network/replay-buffer.ts` | Keeps recent self-play moves for sampling; saves and rebuilds that history as game logs. |
| `ai/network/value-network.ts`, `ai/network/tf.ts` | TensorFlow.js setup, network architecture, prediction, fitting, learning rate changes (`setLearningRate()` disposes the old optimizer and compiles with a new Adam one), memory cleanup, and weights. |
| `ai/storage/model-file.ts` | `ModelFileCodec` converts checkpoints to and from JSON without knowing where they are stored. |
| `ai/players/player.ts` | The `Player` interface (`selectAction(state: GameState)`), implemented by `AiPlayer` and `RandomPlayer`. |
| `ai/players/random-player.ts` | Random legal moves. A Play and evaluation opponent; never a training source. |
| `tic-tac-toe/game.ts` | `TicTacToe`, a stateless class implementing `GameDefinition`, its instance `TIC_TAC_TOE` (9 cells, 19-value encoding, 8 symmetries, at most 9 moves per game), and `stateToBoard()`. |
| `tic-tac-toe/ai-config.ts` | `TIC_TAC_TOE_AI_CONFIG`, the AI tuning used for tic-tac-toe. |
| `tic-tac-toe/board.ts`, `rules.ts`, `board-symmetries.ts` | Board types and cell/action conversion, win detection, and `SYMMETRY_PERMUTATIONS` (`transformed[i] = original[p[i]]`). |

## How the learner works

The easiest way to follow the code is to start at `AiPlayer.selectAction()` in `ai/players/ai-player.ts`: try each legal move, turn the position it leaves into a list of numbers, and ask the network for a score. A position right after a move is called an **afterstate**. During training, the learner compares predicted scores with target scores and adjusts the network's weights (the numbers that control its predictions) to reduce the error.

The network returns one score per afterstate, from the perspective of the player who made the move. The learner gets everything game-specific from its `GameDefinition`, and its network size and learning settings from an `AiPlayerConfig`. For tic-tac-toe (`TIC_TAC_TOE_AI_CONFIG`):

- **Input:** `encode(afterstate, mover)` gives 19 values from the perspective of the player who just moved: an "I started this game" flag plus two 9-cell maps (own marks, opponent marks; a cell with neither is empty). The flag is worked out from the board: the starter has one mark more after their own move, or as many marks when it is their turn. It is redundant with the mark counts but gives the network move parity directly. Until encoding version 1 (previously model version `ai-player-2-v5`) the input had 28 values: a flag for "my mark is 1" (not who started) and a third map for empty cells.
- **Network:** dense 128 → 64 (ReLU) → 1 output with tanh (about 12,000 weights; it was 128 → 256 → 128 with about 70,000 until `ai-player-2-v4`): the value of the afterstate in −1…+1 for the player who just moved. Adam, mean squared error. The learning rate starts at the config's 0.001; the AI settings screen can set another one for each training run.
- **Move choice (`selectAction(state, explorationRate = 0, nearBestTolerance = DEFAULT_NEAR_BEST_TOLERANCE)`):** with probability `explorationRate` pick a random legal action. Otherwise try out every legal move on a copy of the state (the real game is not changed). Each try gives the position right after that move, its afterstate. The network rates all afterstates in one batch, from the view of the player about to move (near +1 = the move should lead to a win, near 0 = a draw, near −1 = a loss). Then randomly choose a move whose score is within `nearBestTolerance` of the highest (0 = best only, with ties allowed). This looks only one move ahead; there is no search. Self-play and Play use the near-best tolerance set on the AI settings screen (default 0.3); Play never explores. Even without exploration, increasing the tolerance can make the AI choose weaker moves.
- **Replay buffer:** `SelfPlayTrainer` calls `recordTransition(state, action, nextState)` for every move made in self-play. The learner remembers the latest 20,000 positions and who played the move that led to each one. An action log records the starter and actions for each game that still has positions in the buffer. `exportReplayGames()` returns that log to save, and `importReplayGames(games)` replays it to rebuild the buffer, leaving the current buffer intact if an action is illegal. `clearReplayBuffer()` empties both the positions and the log.
- **Training (`train()`):** samples 1,024 transitions uniformly (16 batches of 64), applies a random one of the game's symmetries (8 for tic-tac-toe) to each afterstate, and fits one epoch. Returns `false` without fitting while the buffer has fewer than 64 transitions.
- **Targets:** use +1 for a win, 0 for a draw, and −1 for a loss. If play continues, `makeTrainingExamples()` scores the opponent's legal replies and uses −0.95 times the highest reply score. The sign flips because a good reply for the opponent is bad for the original mover. The 0.95 factor reduces the weight of later outcomes. The scores come from a **target network**, a frozen copy of the learner refreshed every 10 successful training steps so that targets stay stable between updates. Angular logs the mean squared and mean absolute errors through the `onFit` callback.
- **Training data:** only the learner's own games, game results, and its own predictions. No external opponent, labels, or solver are used.

The hidden layers, learning rate, batch size (64), batches per training (16), target sync interval (10), discount (0.95), and replay buffer size (20,000) come from `tic-tac-toe/ai-config.ts`, which lists every value explicitly; they equal `DEFAULT_AI_PLAYER_CONFIG` in `players/ai-player-config.ts`, used for any setting a game leaves out. Only the move-choice constants (`DEFAULT_NEAR_BEST_TOLERANCE`, `MAX_NEAR_BEST_TOLERANCE`) live in `players/ai-player.ts`, and `NETWORK_VERSION` in `network/value-network.ts`.

Saved models carry two compatibility versions, and loading rejects a model if either differs:

- `NETWORK_VERSION` (shared AI code, currently 1): increase it when the network's output, kind of layers, or the meaning of its score changes.
- `GameDefinition.encodingVersion` (per game; tic-tac-toe: 1): increase it when the game's `encode()` changes, even if `inputSize` stays the same.

Both replaced the single `MODEL_VERSION` (last `ai-player-2-v5`, file `formatVersion` 1); such files can no longer be loaded. Different hidden layer sizes don't need a new version: loading compares the saved weight shapes with the configured network and reports both layouts if they differ.

`exportWeights()` and `AiPlayer.fromWeights(game, weights, replayGames, config)` save and restore learned weights. `fromWeights()` rejects incompatible shapes or non-finite weights. Call `dispose()` when the AI player is no longer needed, after any training has finished.

## Reuse the AI for Connect 4

[migration.md](migration.md) lists which files to copy, adjust, or replace when starting a Connect 4 project, either with the AI only or with the whole Angular app.

1. Copy `src/app/ai/` and install the four TensorFlow.js packages listed in `package.json`: `@tensorflow/tfjs-core`, `@tensorflow/tfjs-layers`, `@tensorflow/tfjs-backend-cpu`, and `@tensorflow/tfjs-backend-webgl`. Angular, browser storage, and the tic-tac-toe board are not required.
2. Write a stateless `ConnectFour` class that implements `GameDefinition` (like `TicTacToe`), with a new `id`, `actionCount: 7`, `maxMovesPerGame: 42`, and `encodingVersion: 1` (increase it whenever `encode()` changes). Use the same `GameState`, with 42 cells instead of 9. An action is a **column**, not a cell. In an unfinished game, `legalActions()` returns non-full columns; `applyAction()` drops a piece and returns a fresh state with the next player and the outcome. `initialState(starter)` honors the requested starting mark.
3. Implement `encode(state, perspective)`, returning exactly `inputSize` numbers for either player's view of the position. For example, two 42-cell yes/no maps (my pieces and the opponent's pieces) give an `inputSize` of 84, or 85 with an "I started" flag like tic-tac-toe's; an empty-cell map would be redundant. Use two symmetries: identity at index 0 and horizontal reflection at index 1. Reflection reverses the columns of the state and maps action `col` to `6 - col`. Rotating the board would change how gravity works.
4. Choose AI settings for Connect 4. `new AiPlayer(game)` works with `DEFAULT_AI_PLAYER_CONFIG`, but those are the tic-tac-toe values and not a good fit; pass the settings to change and the rest keep their defaults. A game lasts up to 42 moves, so use a discount closer to 1 (0.95⁴⁰ ≈ 0.13 makes an early position's win look almost like a draw; 0.99⁴⁰ ≈ 0.67), a larger replay buffer (20,000 positions are only about 650 Connect 4 games; 100,000–200,000 store about 130–270 KB as game logs), and probably larger hidden layers. These are untested starting points. Start with dense layers; [migration.md](migration.md#possible-improvement-a-convolutional-network-not-implemented) describes a convolutional network to try if learning stalls. Also plan for far more training games than the tic-tac-toe presets in `settings/training-settings.ts`.
5. Train a fresh `AiPlayer` using the new adapter and config. In the actual game, call `selectAction(state, 0, 0)` to choose a best-rated legal column without recording or training. Use `ModelFileCodec` if you want to keep checkpoints; construct it with the Connect 4 game, and it rejects a tic-tac-toe checkpoint by its game ID.

```ts
import { AiPlayer, SelfPlayTrainer } from './ai';
import { CONNECT_FOUR } from './connect-four'; // Your GameDefinition implementation.

// Untested starting values (see step 4); every other setting keeps its default.
const aiPlayer = new AiPlayer(CONNECT_FOUR, {
  hiddenLayers: [256, 128],
  futureValueDiscount: 0.99,
  replayBufferSize: 150_000,
});
const trainer = new SelfPlayTrainer(CONNECT_FOUR, aiPlayer);

await trainer.train({
  sessions: 1_000, // See migration.md, "Recommended Connect 4 presets".
  gamesPerSession: 6,
  explorationRate: 0.1,
  nearBestTolerance: 0.2,
});
const firstColumn = aiPlayer.selectAction(CONNECT_FOUR.initialState(1), 0, 0);
aiPlayer.dispose();
```

These settings are an example of how to call the API, not a recommendation for training a strong Connect 4 player.

## Measuring progress

**Evaluate** on the AI settings screen tests the frozen AI: self-play draws with both starters and losses against a random player as each side (see the AI settings screen above). It does not check every possible opponent line, so it cannot prove perfect play. The Play screen gives a rough, informal impression: AI vs. AI plays without exploration and without training, with the players switching sides after every match and with random choice among near-best moves. Its score is not a measure of strength.

**Afterstate value network, hidden layers 128 → 256 → 128** (`ai-player-2-v3`; for the current 128 → 64 network see the next table). Headless, 8 runs, browser settings (21 games per session, 10% exploration, near-best tolerance 0.2 in training). Evaluation at tolerance 0 with exploration off: 200 self-play games with alternating starters, 1,000 games against random replies (AI as X and as O), and a check of every possible opponent reply sequence as X and as O (tic-tac-toe-specific, outside training):

| Games trained | Self-play draws | Losses vs. random (of 1,000) | Unbeatable as X / as O |
| --- | --- | --- | --- |
| 2,100 | 100% in 8 of 8 runs | 0–6 | 8 of 8 / 0 of 8 |
| 4,200 | 100% in 7 of 8 runs (one at 50%) | 1–17 | 8 of 8 / 0 of 8 |
| 10,500 | 100% in 8 of 8 runs | 0–1 | 8 of 8 / 6 of 8 |

So 6 of 8 runs could not be beaten from either side after 10,500 games. With the earlier Q-network, 6 of 12 runs got there after 10,000 games (see below). Eight runs are still few, and perfect play is not guaranteed.

**Current network, hidden layers 128 → 64, near-best tolerance in Play.** Headless, 4 runs, 20 games per session, 10% exploration, near-best tolerance 0.2 in training, learning rate 0.001. Every 2,000 games up to 20,000, every possible opponent reply sequence was checked with the AI as X and as O (tic-tac-toe-specific reference values, outside training), once at tolerance 0 and once at 0.2:

| Tolerance in the check | Beatable after 10,000 games | Beatable at 12,000–20,000 games |
| --- | --- | --- |
| 0 | 0 of 4 runs | 3 of 20 checks (one losing line each; the two with a later check were unbeatable again 2,000 games later) |
| 0.2 (the Play default until the training plan) | 4 of 4 runs | 20 of 20 checks |

At tolerance 0.2 more training did not help: losing lines ranged from a few to about 150 per side, with no trend from 10,000 to 20,000 games. The true values of a win, a draw, and a loss are at least 0.77 apart, so the problem is the network's estimates, not the scale. Two kinds of mistakes let a losing move within 0.2 of the best one:

- **Missed wins:** when the AI can win at once, the winning move scores about 1.00, but a move that lets the opponent win was rated 0.87–0.99 (true value −0.95). Such losing moves had been played 0–2 times in 20,000 games, so the network never learned they are bad.
- **Early quiet moves:** after an unusual opening, a drawing move was rated only 0.0–0.2 higher than a move that loses to a fork (true difference 0.77), and sometimes lower. Those losing moves had been played about 20–30 times in 20,000 games, too rarely to learn the fork behind them.

Self-play reached almost all positions (about 1,460 distinct afterstates, counting rotated and mirrored copies once), but rare ones only a few times, and the 20,000-move replay buffer (about 2,500 games, about 1,000 distinct positions) rarely holds them when training runs. Only moves that were actually played are trained; the other legal moves are only scored when computing targets, and only the opponent's best reply counts there, so wrong estimates for other moves are never corrected.

### Suggested training plan (not measured)

For an AI that plays varied moves in Play at tolerance 0.2 and still rarely loses. The AI settings screen shows this plan under **Suggested training plan** (from `TRAINING_PLAN` in `settings/training-settings.ts`), and its defaults are phase 1. Not measured yet; earlier two-phase schedules (see below) made no clear difference, so compare exported models with **Evaluate** rather than assuming an improvement.

| Phase | Games (sessions × games per session) | Exploration | Near-best tolerance | Learning rate |
| --- | --- | --- | --- | --- |
| 1. Broad | 10,000 (500 × 20) | 20% | 0.3 | 0.001 |
| 2. Settle | 2,000 (100 × 20) | 15% | 0.3 | 0.0003 |

- **Train wider than you play:** train with a higher near-best tolerance (0.3) than Play uses (0.2), so every move Play may choose has also been played and trained. Training and Play share the setting: set it back to 0.2 before playing.
- **Keep exploration up in the last phase.** The replay buffer only holds the last ~2,500 games; low exploration fills it with the same few lines and pushes out the rare positions, which are then forgotten.
- **Lower the learning rate only at the end.** A lower rate from the start would learn rare positions even more slowly; at the end it should make the AI settle down.
- **More games are not better by themselves:** from 10,000 to 20,000 games, tolerance 0.2 did not improve (see above).
- **After each phase:** set the Evaluate tolerance to 0.2 (the Play value), run **Evaluate**, check the losses against the random player as X and as O, and export the model. Keep the best export, not the last one: results vary between checkpoints.

Changes in the learner are expected to help more than settings (not implemented, see `todo.md`): use the real result when an opponent reply ends the game instead of the target network's estimate, and also train the legal moves that were not played.

The tables below were measured with the earlier **Q-network** (one output per action, `MODEL_VERSION` `ai-player-2-v2`).

Results from headless simulations of the browser settings (21 games per session, 10% exploration). Evaluation used 200 games with exploration off and alternating starters:

| Games trained | Self-play draws (exploration off) | Losses vs. random replies (evaluation only, 2,000 games) |
| --- | --- | --- |
| 1,050 | 0–50% | — |
| 2,100 | 100% in 9 of 12 runs (original JS) and 7 of 12 runs (TypeScript port); otherwise 0% or 50% | — |
| 2,100–10,500 | 100% (two runs) | — |
| 3,150 | 100% | 22 |
| 10,500 | 100% | 1 |

Perfect play has not been established. A 100% self-play draw rate is necessary but not sufficient.

The table above was measured with exact-tie move choice (tolerance `1e-6`). With a near-best tolerance of 0.2, a headless comparison (3 runs each, 10% exploration, evaluation with exploration 0 but the near-best choice, 200 self-play games and 1,000 games against random replies) gave:

| Games trained | Tolerance 0.2: self-play draws / losses vs. random | Exact ties: self-play draws / losses vs. random |
| --- | --- | --- |
| 2,100 | 51–64% / 12–15 | 0%, 0%, 100% / 7–16 |
| 4,200 | 80–98% / 1–8 | 100% / 0–4 |

The near-best choice makes play varied instead of all-or-nothing, but at these lengths it is still slightly weaker, because value errors larger than the gap between a good and a bad move let it pick the bad one.

Two-phase schedules (headless, 4 runs each, 10,000 games at 10% exploration and tolerance 0.2, then 10,000 more games). Checked after 20,000 games by evaluating every possible opponent reply as X and as O (tic-tac-toe-specific, outside training). "Unbeatable at tolerance 0" means that when the AI always plays its best move, no sequence of opponent moves can beat it:

| Phase 2 | Unbeatable at tolerance 0 | Self-play draws at tolerance 0 | Losses vs. random at tolerance 0 (of 1,000) |
| --- | --- | --- | --- |
| 0% exploration, tolerance 0.1 | 1 of 4 runs | 100% | 0–1 |
| 3% exploration, tolerance 0.1 | 2 of 4 | 100% | 0–4 |
| 10% exploration, tolerance 0.2 (unchanged) | 2 of 4 | 100% | 0–1 |

After the first 10,000 games, 6 of 12 runs were already unbeatable at tolerance 0. When some runs could still be beaten, it was always when the AI played O. At tolerance 0.1 or 0.2, every run could be beaten as both X and O: some move it considers near-best still leads to a loss. Its self-play draws were 84–100%. The second phase made no clear difference; 4 runs are too few to rank the schedules.

## Verifying changes without the browser UI

There are no automated tests. `npm run build` must pass without errors. Changes have been checked with throwaway scripts outside the project folder:

- **Learner logic in Node:** bundle the AI entry point and the game adapter with the project's esbuild using `--bundle --platform=node --ignore-annotations`; the last flag retains TensorFlow.js backend registration. For example, `node_modules/.bin/esbuild src/app/ai/index.ts src/app/tic-tac-toe/game.ts --bundle --platform=node --ignore-annotations --outdir=/tmp/self-play-check`. Import `AiPlayer`, `SelfPlayTrainer`, and `Evaluator` from the generated `ai/index.js`, `TIC_TAC_TOE` from `tic-tac-toe/game.js`, and `TIC_TAC_TOE_AI_CONFIG` from `tic-tac-toe/ai-config.ts` (add it to the esbuild entry points). Neither Angular nor a TensorFlow.js shim is needed. Compare several seeds when measuring playing strength: single runs vary a lot.
- **Browser behaviour and speed:** run `npm run build`, serve `dist/tic-tac-toe/browser` (or use `npm start`), then use `puppeteer-core` with the local Chrome (`/Applications/Google Chrome.app/Contents/MacOS/Google Chrome`). `await window.ttt.train(sessions, games)` resolves when training and the autosave are done; drive the Play screen through its buttons and selects, or `window.ttt.gameMaster`.

The checks for the AI settings and Play screens covered: encoding and symmetry equivalence with the previous learner, alternating starters, weight round-trips, rejection of bad weights and files, autosave/restore/load/reset/import/export, a simulated storage failure, all nine player combinations, switching sides after finished (but not stopped) matches, the score per player, live training results, move delays, single-match stopping, clicks on occupied cells and during computer turns, stale moves after Stop or leaving Play, and the guards between training and AI matches.

Never feed evaluation opponents (such as random replies) back into training.

## Open work

See `todo.md` for the detailed list. Remaining items:

1. **Test the success criterion.** Report draws for a frozen checkpoint with both starting sides and zero illegal moves. To establish perfect play, separately verify (outside training) that the frozen policy cannot lose against any legal sequence of replies as either side.
2. **Connect 4.** The portable AI has been exercised against a temporary column-based adapter. No Connect 4 game or UI is shipped in this project, and training strength for Connect 4 has not been measured.
