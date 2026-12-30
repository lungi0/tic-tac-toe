import type { AiPlayer } from '../players/ai-player';
import type { GameDefinition, GameResult, Mark } from '../game/game-definition';
import { alternatingStarter, playGame } from '../game/play-game';
import { yieldToEventLoop } from '../utils/event-loop';
import type { TrainingMetrics } from '../network/value-network';

export interface SelfPlayOptions {
  sessions: number;
  gamesPerSession: number;
  explorationRate: number;
  /** See AiPlayer.selectAction(). */
  nearBestTolerance: number;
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
 */
export class SelfPlayTrainer {
  constructor(
    private readonly game: GameDefinition,
    private readonly aiPlayer: AiPlayer,
  ) {}

  async train(options: SelfPlayOptions): Promise<SelfPlayResult> {
    let gamesPlayed = 0;
    let trainingSteps = 0;
    const results: SelfPlayResults = { starterWins: 0, secondPlayerWins: 0, draws: 0 };
    for (let session = 1; session <= options.sessions; session++) {
      for (let i = 0; i < options.gamesPerSession; i++) {
        const starter = alternatingStarter(gamesPlayed);
        const winner = this.playTrainingGame(
          starter,
          options.explorationRate,
          options.nearBestTolerance,
        );
        countResult(results, starter, winner);
        gamesPlayed++;
      }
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

  /** Plays one game with the AI on both sides and records every move for training. */
  playTrainingGame(starter: Mark, explorationRate: number, nearBestTolerance: number): GameResult {
    return playGame(
      this.game,
      starter,
      (state) => this.aiPlayer.selectAction(state, explorationRate, nearBestTolerance),
      (state, action, nextState) => this.aiPlayer.recordTransition(state, action, nextState),
    );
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
