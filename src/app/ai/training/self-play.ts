import type { AiPlayer } from '../players/ai-player';
import type { GameDefinition, GameResult, Mark } from '../game/game-definition';
import { alternatingStarter, playGame } from '../game/play-game';
import { yieldToEventLoop } from '../utils/event-loop';
import type { TrainingMetrics } from '../network/value-network';
import type { PlayedGame } from './self-play-worker-protocol';
import type { SelfPlayWorkerPool } from './self-play-worker-pool';

export interface SelfPlayOptions {
  sessions: number;
  gamesPerSession: number;
  explorationRate: number;
  /** See AiPlayer.selectAction(). */
  nearBestTolerance: number;
  /** Applied to the AI before the first session; leave out to keep its current learning rate. */
  learningRate?: number;
  /** Called after every session, once the session's training step has run. */
  onProgress?: (progress: SelfPlayProgress) => void;
  onFit?: (metrics: TrainingMetrics) => void;
}

/** How the self-play games ended, from the view of the side that moved first. */
export interface SelfPlayResults {
  starterWins: number;
  secondPlayerWins: number;
  draws: number;
}

export interface SelfPlayProgress {
  sessionsDone: number;
  sessions: number;
  gamesPlayed: number;
  /** Results of all games of this run so far. */
  results: SelfPlayResults;
}

export interface SelfPlayResult {
  gamesPlayed: number;
  /** Number of sessions that ended with a training step (fit). */
  trainingSteps: number;
  results: SelfPlayResults;
}

/**
 * Trains an AI player by letting it play both sides. Each session plays some games, then
 * trains once. No UI and no delays; yields to the event loop after every session.
 *
 * With a worker pool, the games of a session are played by the workers at the same time, using
 * the weights the AI had when the session started, and the trainer records them afterwards.
 * Without a pool, the AI plays them itself. Both give the same kind of training data, because
 * the weights only change once per session, after its games.
 */
export class SelfPlayTrainer {
  constructor(
    private readonly game: GameDefinition,
    private readonly aiPlayer: AiPlayer,
    /** Stopped when training ends. */
    private readonly workerPool?: SelfPlayWorkerPool,
  ) {}

  async train(options: SelfPlayOptions): Promise<SelfPlayResult> {
    try {
      if (options.learningRate !== undefined) {
        this.aiPlayer.setLearningRate(options.learningRate);
      }
      return await this.runSessions(options);
    } finally {
      this.workerPool?.terminate();
    }
  }

  private async runSessions(options: SelfPlayOptions): Promise<SelfPlayResult> {
    let gamesPlayed = 0;
    let trainingSteps = 0;
    const results: SelfPlayResults = { starterWins: 0, secondPlayerWins: 0, draws: 0 };
    for (let session = 1; session <= options.sessions; session++) {
      await this.playSession(gamesPlayed, options, results);
      gamesPlayed += options.gamesPerSession;
      if (await this.aiPlayer.train(options.onFit)) {
        trainingSteps++;
      }
      options.onProgress?.({
        sessionsDone: session,
        sessions: options.sessions,
        gamesPlayed,
        results: { ...results },
      });
      await yieldToEventLoop();
    }
    return { gamesPlayed, trainingSteps, results };
  }

  private async playSession(
    firstGameIndex: number,
    options: SelfPlayOptions,
    results: SelfPlayResults,
  ): Promise<void> {
    const starters = Array.from({ length: options.gamesPerSession }, (_, i) =>
      alternatingStarter(firstGameIndex + i),
    );
    if (this.workerPool) {
      await this.playSessionInWorkers(starters, options, results);
      return;
    }
    for (const starter of starters) {
      const winner = this.playTrainingGame(
        starter,
        options.explorationRate,
        options.nearBestTolerance,
      );
      countResult(results, starter, winner);
    }
  }

  private async playSessionInWorkers(
    starters: Mark[],
    options: SelfPlayOptions,
    results: SelfPlayResults,
  ): Promise<void> {
    const weights = await this.aiPlayer.exportWeights();
    const games = await this.workerPool!.playGames(
      weights,
      starters,
      options.explorationRate,
      options.nearBestTolerance,
    );
    for (const game of games) {
      this.recordGame(game);
      countResult(results, game.starter, game.winner);
    }
  }

  /** Plays one game with the AI on both sides and records every move for training. */
  playTrainingGame(starter: Mark, explorationRate: number, nearBestTolerance: number): GameResult {
    return playGame(
      this.game,
      starter,
      (state) => this.aiPlayer.selectAction(state, explorationRate, nearBestTolerance),
      (state, action, nextState) => this.aiPlayer.recordTransition(state, action, nextState),
    );
  }

  /** Records a game played elsewhere, passing each move's nextState on as the next state. */
  private recordGame({ starter, actions }: PlayedGame): void {
    let state = this.game.initialState(starter);
    for (const action of actions) {
      const nextState = this.game.applyAction(state, action);
      this.aiPlayer.recordTransition(state, action, nextState);
      state = nextState;
    }
  }
}

/** Counts a game's result from the view of the side that moved first. */
export function countResult(results: SelfPlayResults, starter: Mark, winner: GameResult): void {
  if (winner === undefined) {
    results.draws++;
  } else if (winner === starter) {
    results.starterWins++;
  } else {
    results.secondPlayerWins++;
  }
}
