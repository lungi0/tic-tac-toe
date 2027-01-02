/**
 * The reusable, game-independent AI. Copy this folder into another project (for example
 * Connect 4) and implement `GameDefinition` for that game; nothing here knows about Angular,
 * browser storage, or tic-tac-toe.
 *
 * The big picture, for readers new to machine learning:
 *
 * 1. A *neural network* (network/value-network.ts) is a function with many adjustable numbers
 *    ("weights"). It takes a position, written as a list of numbers, and returns one score
 *    between -1 (this position is lost for me) and +1 (this position is won for me).
 * 2. To choose a move, the AI imagines each legal move, asks the network to score the position
 *    that move would leave behind (the "afterstate"), and plays the best-scoring one
 *    (players/ai-player.ts).
 * 3. At first the weights are random, so the scores are meaningless. The AI plays many games
 *    against itself (training/self-play.ts) and remembers the positions it reached (network/replay-buffer.ts).
 * 4. After a few games it trains: for remembered positions it works out a better score from what
 *    actually happened or from the opponent's best reply (network/training-examples.ts), then nudges the
 *    weights so the network's predictions move towards those scores.
 * 5. Repeating this thousands of times spreads knowledge about wins and losses backwards from
 *    the end of the game to earlier positions, until the AI plays well.
 *
 * Folders: game/ (the game interface and a loop that plays one game), players/ (AI and random
 * player), network/ (the neural network and what it learns from), training/ (self-play and
 * evaluation), storage/ (save and load as JSON), utils/ (small helpers).
 *
 * Classes and types you normally use from outside:
 * - `GameDefinition`: the interface a game implements so the AI can play it.
 * - `AiPlayer`: the AI itself (choose moves, train, save, load).
 * - `AiPlayerConfig`: network size and learning settings; each game can pass its own
 *   values, and any it leaves out come from `DEFAULT_AI_PLAYER_CONFIG`.
 * - `RandomPlayer`: plays random legal moves; an opponent for Play and evaluation, never for training.
 * - `SelfPlayTrainer`: runs the self-play and training loop.
 * - `SelfPlayWorkerPool` and `hostSelfPlayWorker`: optional; play the self-play games in Web
 *   Workers (see `SelfPlayTrainer`).
 * - `Evaluator`: measures the AI without changing it.
 * - `ModelFileCodec`: turns a trained AI into JSON text and back.
 */
export {
  AiPlayer,
  DEFAULT_NEAR_BEST_TOLERANCE,
  MAX_NEAR_BEST_TOLERANCE,
} from './players/ai-player';
export {
  DEFAULT_AI_PLAYER_CONFIG,
  resolveAiPlayerConfig,
  validateAiPlayerConfig,
} from './players/ai-player-config';
export type { AiPlayerConfig } from './players/ai-player-config';
export { Evaluator } from './training/evaluation';
export type {
  EvaluationOptions,
  EvaluationProgress,
  EvaluationResult,
  OpponentResults,
} from './training/evaluation';
export { opponentOf } from './game/game-definition';
export type {
  Cell,
  GameDefinition,
  GameOutcome,
  GameResult,
  GameState,
  Mark,
} from './game/game-definition';
export { ModelFileCodec } from './storage/model-file';
export type { SavedModel } from './storage/model-file';
export type { Player } from './players/player';
export { RandomPlayer } from './players/random-player';
export type { ReplayGame } from './network/replay-buffer';
export { SelfPlayTrainer } from './training/self-play';
export { SelfPlayWorkerPool } from './training/self-play-worker-pool';
export type { SelfPlayWorker } from './training/self-play-worker-pool';
export { hostSelfPlayWorker } from './training/self-play-worker-host';
export type {
  SelfPlayOptions,
  SelfPlayProgress,
  SelfPlayResult,
  SelfPlayResults,
} from './training/self-play';
export { NETWORK_VERSION } from './network/value-network';
export type { ModelWeights, TrainingMetrics } from './network/value-network';
