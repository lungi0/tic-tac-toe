import type { AiPlayer } from '../players/ai-player';
import {
  opponentOf,
  type GameDefinition,
  type GameState,
  type GameResult,
  type Mark,
} from '../game/game-definition';
import { alternatingStarter, playGame } from '../game/play-game';
import { yieldToEventLoop } from '../utils/event-loop';
import type { Player } from '../players/player';
import { countResult, type SelfPlayResults } from './self-play';

export interface EvaluationOptions {
  /** Games of the AI against itself; starters alternate. */
  selfPlayGames: number;
  /** Games against the opponent with the AI starting, and as many with the AI moving second. */
  opponentGamesPerSide: number;
  /** See AiPlayer.selectAction(); 0 always picks the best move. */
  nearBestTolerance: number;
  /** Called every few games. */
  onProgress?: (progress: EvaluationProgress) => void;
}

export interface EvaluationProgress {
  gamesPlayed: number;
  totalGames: number;
}

/** Results against the opponent, from the AI's view. */
export interface OpponentResults {
  wins: number;
  losses: number;
  draws: number;
}

export interface EvaluationResult {
  nearBestTolerance: number;
  selfPlay: SelfPlayResults;
  asStarter: OpponentResults;
  asSecondPlayer: OpponentResults;
}

const PROGRESS_INTERVAL = 25;
const AI_MARK: Mark = 1;

/**
 * Tests the AI player without changing it: no exploration, the given near-best tolerance (0 always
 * picks the best move, exact ties at random), and no move is recorded or trained. The opponent
 * is only an evaluation opponent; its games are never used for training.
 */
export class Evaluator {
  constructor(
    private readonly game: GameDefinition,
    private readonly aiPlayer: Pick<AiPlayer, 'selectAction'>,
    private readonly opponent: Player,
  ) {}

  async evaluate(options: EvaluationOptions): Promise<EvaluationResult> {
    const { nearBestTolerance, selfPlayGames, opponentGamesPerSide } = options;
    const chooseAiAction = (state: GameState) =>
      this.aiPlayer.selectAction(state, 0, nearBestTolerance);
    const reportGameFinished = createProgressReporter(options);

    const selfPlay: SelfPlayResults = { starterWins: 0, secondPlayerWins: 0, draws: 0 };
    for (let i = 0; i < selfPlayGames; i++) {
      const starter = alternatingStarter(i);
      countResult(selfPlay, starter, playGame(this.game, starter, chooseAiAction));
      await reportGameFinished();
    }

    const chooseVersusAction = (state: GameState) =>
      state.currentPlayer === AI_MARK ? chooseAiAction(state) : this.opponent.selectAction(state);
    const asStarter = await this.evaluateAgainstOpponent(
      AI_MARK,
      opponentGamesPerSide,
      chooseVersusAction,
      reportGameFinished,
    );
    const asSecondPlayer = await this.evaluateAgainstOpponent(
      opponentOf(AI_MARK),
      opponentGamesPerSide,
      chooseVersusAction,
      reportGameFinished,
    );
    return { nearBestTolerance, selfPlay, asStarter, asSecondPlayer };
  }

  private async evaluateAgainstOpponent(
    starter: Mark,
    gameCount: number,
    chooseAction: (state: GameState) => number,
    reportGameFinished: () => Promise<void>,
  ): Promise<OpponentResults> {
    const results: OpponentResults = { wins: 0, losses: 0, draws: 0 };
    for (let i = 0; i < gameCount; i++) {
      countOpponentResult(results, playGame(this.game, starter, chooseAction));
      await reportGameFinished();
    }
    return results;
  }
}

function createProgressReporter(options: EvaluationOptions): () => Promise<void> {
  const totalGames = options.selfPlayGames + 2 * options.opponentGamesPerSide;
  let gamesPlayed = 0;
  return async () => {
    gamesPlayed++;
    if (gamesPlayed % PROGRESS_INTERVAL === 0 || gamesPlayed === totalGames) {
      options.onProgress?.({ gamesPlayed, totalGames });
      await yieldToEventLoop();
    }
  };
}

function countOpponentResult(results: OpponentResults, winner: GameResult): void {
  if (winner === undefined) {
    results.draws++;
  } else if (winner === AI_MARK) {
    results.wins++;
  } else {
    results.losses++;
  }
}
