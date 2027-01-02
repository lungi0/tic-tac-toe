import type { GameDefinition, GameState } from '../game/game-definition';
import { pickRandom } from '../utils/random';
import { resolveAiPlayerConfig, type AiPlayerConfig } from './ai-player-config';
import type { Player } from './player';
import { ReplayBuffer, type ReplayGame } from '../network/replay-buffer';
import { encodeAfterstates, makeTrainingExamples } from '../network/training-examples';
import { ValueNetwork, type ModelWeights, type TrainingMetrics } from '../network/value-network';

export const DEFAULT_NEAR_BEST_TOLERANCE = 0.2;
// Scores are in [-1, 1], so a tolerance of 2 admits every move.
export const MAX_NEAR_BEST_TOLERANCE = 2;
// Treat scores that differ by less than this as equal, so exact ties are chosen at random.
const TIE_EPSILON = 1e-6;

/**
 * The AI player. It rates each legal move by scoring the position the move would leave behind
 * (the "afterstate") and prefers the move with the highest score. It looks only one move ahead
 * and does not search a game tree: all of its skill is stored in the network's weights, which
 * it improves by training on its own games.
 *
 * Why afterstates? Many different moves can lead to the same position, and the position is all
 * that matters for the rest of the game. Scoring positions instead of (position, move) pairs
 * lets the AI reuse what it learned about a position no matter how it was reached.
 *
 * The network size and learning settings come from an AiPlayerConfig chosen by the game;
 * settings it leaves out use DEFAULT_AI_PLAYER_CONFIG.
 */
export class AiPlayer implements Player {
  /** The network that chooses moves and is trained. */
  private readonly network: ValueNetwork;
  /**
   * A frozen copy of `network`, used only to compute the scores the network should learn
   * (the "targets"). Without it, every training step would change both the predictions and
   * the goals they chase, which often makes learning unstable. It is refreshed every
   * `config.targetSyncInterval` training steps.
   */
  private readonly targetNetwork: ValueNetwork;
  /** Recently played positions to learn from. */
  private readonly replay: ReplayBuffer;
  private readonly config: AiPlayerConfig;
  private trainingSteps = 0;

  constructor(
    private readonly game: GameDefinition,
    config: Partial<AiPlayerConfig> = {},
  ) {
    this.config = resolveAiPlayerConfig(config);
    const { inputSize } = game;
    const { hiddenLayers, learningRate } = this.config;
    this.network = new ValueNetwork({ inputSize, hiddenLayers, learningRate });
    // No learning rate: the target network only predicts and is never trained directly.
    this.targetNetwork = new ValueNetwork({ inputSize, hiddenLayers });
    this.targetNetwork.copyWeightsFrom(this.network);
    this.replay = new ReplayBuffer(game, this.config.replayBufferSize);
  }

  /** Recreates a saved AI. The config must have the same hiddenLayers as the saved one. */
  static fromWeights(
    game: GameDefinition,
    weights: ModelWeights,
    replayGames: readonly ReplayGame[] = [],
    config: Partial<AiPlayerConfig> = {},
  ): AiPlayer {
    const aiPlayer = new AiPlayer(game, config);
    try {
      aiPlayer.network.loadWeights(weights);
      aiPlayer.targetNetwork.copyWeightsFrom(aiPlayer.network);
      aiPlayer.importReplayGames(replayGames);
      return aiPlayer;
    } catch (error) {
      aiPlayer.dispose();
      throw error;
    }
  }

  /** Call after training finishes and when this AI player is no longer needed. */
  dispose(): void {
    this.network.dispose();
    this.targetNetwork.dispose();
  }

  /**
   * Changes the learning rate used by future training steps, e.g. a lower one to settle a
   * trained AI. Starts with `config.learningRate`.
   */
  setLearningRate(learningRate: number): void {
    if (!(learningRate > 0 && Number.isFinite(learningRate))) {
      throw new Error('The learning rate must be a number greater than 0.');
    }
    this.network.setLearningRate(learningRate);
  }

  exportWeights(): Promise<ModelWeights> {
    return this.network.exportWeights();
  }

  /** Replaces the network's weights, e.g. in a worker that only plays with the latest weights. */
  loadWeights(weights: ModelWeights): void {
    this.network.loadWeights(weights);
  }

  exportReplayGames(): ReplayGame[] {
    return this.replay.exportGames();
  }

  importReplayGames(games: readonly ReplayGame[]): void {
    this.replay.importGames(games);
  }

  clearReplayBuffer(): void {
    this.replay.clear();
  }

  /**
   * Record only self-play moves, starting at the game's initial state. Pass each move's
   * returned nextState directly as the following move's state so the replay log stays intact.
   */
  recordTransition(state: GameState, action: number, nextState: GameState): void {
    this.replay.recordMove(state, action, nextState);
  }

  /**
   * Chooses a legal action for the player to move.
   *
   * - `explorationRate` (0–1): chance of playing a random legal move instead. During training
   *   this lets the AI discover moves it currently rates badly; use 0 for real games.
   * - `nearBestTolerance`: choose randomly among moves whose score is at most this much below
   *   the best score. Use 0 to choose only the best move (exact ties are chosen at random).
   */
  selectAction(
    state: GameState,
    explorationRate = 0,
    nearBestTolerance = DEFAULT_NEAR_BEST_TOLERANCE,
  ): number {
    const actions = this.game.legalActions(state);
    if (actions.length === 0) {
      throw new Error('Cannot choose a move when there are no legal actions.');
    }
    if (Math.random() < explorationRate) {
      return pickRandom(actions);
    }

    const scores = this.predictActionScores(state, actions);
    const bestScore = Math.max(...scores);
    const threshold = bestScore - Math.max(nearBestTolerance, TIE_EPSILON);
    return pickRandom(actions.filter((_, index) => scores[index] >= threshold));
  }

  /** Scores every legal action for the player to move: +1 is a win, -1 a loss, and 0 a draw. */
  scoreActions(state: GameState): ReadonlyMap<number, number> {
    const actions = this.game.legalActions(state);
    if (actions.length === 0) {
      return new Map();
    }
    const scores = this.predictActionScores(state, actions);
    return new Map(actions.map((action, index) => [action, scores[index]]));
  }

  private predictActionScores(state: GameState, actions: readonly number[]): number[] {
    return this.network.predict(encodeAfterstates(this.game, state, actions));
  }

  /**
   * One training step using remembered positions. Returns false (and changes nothing) if there
   * are too few positions to train on yet.
   */
  async train(onFit?: (metrics: TrainingMetrics) => void): Promise<boolean> {
    const { batchSize, batchesPerTraining, futureValueDiscount, targetSyncInterval } = this.config;
    if (this.replay.size < batchSize) {
      return false;
    }

    // 1. Pick random remembered positions.
    // 2. Work out the score each should have ("target").
    // 3. Adjust the network's weights so its predictions move a little towards those targets.
    const samples = this.replay.sample(batchSize * batchesPerTraining);
    const { inputs, targets } = makeTrainingExamples(
      this.game,
      samples,
      this.targetNetwork,
      futureValueDiscount,
    );
    const metrics = await this.network.fit(inputs, targets, batchSize);

    this.trainingSteps++;
    if (this.trainingSteps % targetSyncInterval === 0) {
      this.targetNetwork.copyWeightsFrom(this.network);
    }
    onFit?.(metrics);
    return true;
  }
}
