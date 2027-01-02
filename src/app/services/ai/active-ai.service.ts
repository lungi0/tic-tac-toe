import { inject, Service } from '@angular/core';
import {
  AiPlayer,
  type GameState,
  Evaluator,
  RandomPlayer,
  SelfPlayTrainer,
  SelfPlayWorkerPool,
  type EvaluationOptions,
  type EvaluationResult,
  type SavedModel,
  type SelfPlayOptions,
  type SelfPlayResult,
} from '../../ai';
import { AI_PLAYER_CONFIG, GAME_DEFINITION } from '../../game/game-token';
import { SELF_PLAY_WORKER_COUNT } from '../../settings/training-settings';

/**
 * Owns the AI used for training, evaluation, and Play. The AI itself never leaves this
 * service; others use it through these methods. Only operations run through
 * AiOperationLockService should train or replace it.
 */
@Service()
export class ActiveAiService {
  private readonly game = inject(GAME_DEFINITION);
  private readonly aiConfig = inject(AI_PLAYER_CONFIG);

  private aiPlayer = this.createUntrainedPlayer();

  /** The AI's move without exploration. Records nothing for training. */
  selectAction(state: GameState, nearBestTolerance: number): number {
    return this.aiPlayer.selectAction(state, 0, nearBestTolerance);
  }

  scoreActions(state: GameState): ReadonlyMap<number, number> {
    return this.aiPlayer.scoreActions(state);
  }

  /** Trains the AI by playing against itself, in Web Workers when the browser has them. */
  playSelfPlay(options: SelfPlayOptions): Promise<SelfPlayResult> {
    return new SelfPlayTrainer(this.game, this.aiPlayer, createWorkerPool()).train(options);
  }

  /** Tests the AI against itself and a random player, without changing it. */
  evaluate(options: EvaluationOptions): Promise<EvaluationResult> {
    const evaluator = new Evaluator(this.game, this.aiPlayer, new RandomPlayer(this.game));
    return evaluator.evaluate(options);
  }

  /** The AI in the portable save format. */
  async toSavedModel(gamesTrained: number): Promise<SavedModel> {
    return {
      weights: await this.aiPlayer.exportWeights(),
      gamesTrained,
      savedAt: new Date().toISOString(),
      replayGames: this.aiPlayer.exportReplayGames(),
    };
  }

  resetToUntrained(): void {
    this.activate(this.createUntrainedPlayer());
  }

  /**
   * Makes the saved AI the active one. Calls `beforeActivate` (for example to store it) once the
   * AI is rebuilt. If rebuilding or `beforeActivate` throws, the current AI stays active.
   */
  replaceWith(saved: SavedModel, beforeActivate?: () => void): void {
    const candidate = AiPlayer.fromWeights(
      this.game,
      saved.weights,
      saved.replayGames,
      this.aiConfig,
    );
    try {
      beforeActivate?.();
    } catch (error) {
      candidate.dispose();
      throw error;
    }
    this.activate(candidate);
  }

  private createUntrainedPlayer(): AiPlayer {
    return new AiPlayer(this.game, this.aiConfig);
  }

  private activate(aiPlayer: AiPlayer): void {
    const previous = this.aiPlayer;
    this.aiPlayer = aiPlayer;
    previous.dispose();
  }
}

function createWorkerPool(): SelfPlayWorkerPool | undefined {
  if (typeof Worker === 'undefined') {
    return undefined;
  }
  return new SelfPlayWorkerPool(
    () =>
      new Worker(new URL('../../workers/self-play.worker', import.meta.url), { type: 'module' }),
    SELF_PLAY_WORKER_COUNT,
  );
}
