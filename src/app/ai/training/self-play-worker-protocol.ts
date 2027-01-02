import type { GameResult, Mark } from '../game/game-definition';
import type { ReplayGame } from '../network/replay-buffer';
import type { ModelWeights } from '../network/value-network';

/** Asks a worker to play one self-play game per starter with a frozen copy of the network. */
export interface SelfPlayRequest {
  weights: ModelWeights;
  starters: Mark[];
  explorationRate: number;
  nearBestTolerance: number;
}

/** A finished self-play game: its moves (to learn from) and how it ended. */
export interface PlayedGame extends ReplayGame {
  winner: GameResult;
}

export type SelfPlayResponse =
  { type: 'games'; games: PlayedGame[] } | { type: 'error'; message: string };
