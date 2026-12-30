/** Mark of a player: 1 is player 1 (moves first by default), -1 is player 2. */
export type Mark = 1 | -1;

export type Cell = 0 | Mark;

/** The winning mark, or undefined for a draw. */
export type GameResult = Mark | undefined;

export type GameOutcome = { finished: false } | { finished: true; winner: GameResult };

export interface GameState {
  /** Row-major board cells; the game defines the dimensions. */
  readonly cells: readonly Cell[];
  readonly currentPlayer: Mark;
  readonly outcome: GameOutcome;
}

/**
 * A deterministic, alternating-turn game for two players with opposite goals.
 * States are immutable: the AI keeps past positions to train on later.
 * Actions are integers in [0, actionCount), not necessarily board cells.
 */
export interface GameDefinition {
  /** Identifies the game in saved models, e.g. 'tic-tac-toe'. */
  readonly id: string;
  /** Number of possible actions. */
  readonly actionCount: number;
  /** Length of the vector returned by encode(); also the size of the network input. */
  readonly inputSize: number;
  /**
   * Version of what encode() returns. Increase it whenever the encoding changes, even if
   * inputSize stays the same; saved models with another version are rejected.
   */
  readonly encodingVersion: number;
  /** Number of symmetries, including the identity (index 0). */
  readonly symmetryCount: number;
  /** The most moves a game can last, e.g. 9 for tic-tac-toe. */
  readonly maxMovesPerGame: number;

  initialState(starter: Mark): GameState;
  /** Empty for finished games; at least one action for every unfinished game. */
  legalActions(state: GameState): number[];
  /** Returns the new state; throws for an illegal action. */
  applyAction(state: GameState, action: number): GameState;
  /**
   * Fixed-length list of numbers describing the position for the network, from the view of
   * `perspective` (the AI always passes the player who just moved). Must return
   * `inputSize` numbers and work for either player.
   */
  encode(state: GameState, perspective: Mark): number[];
  /**
   * Symmetries are board transformations that don't change the game, such as mirroring.
   * The AI uses them to learn from each position in all equivalent forms.
   * Symmetry 0 must be the identity (return the state unchanged).
   */
  transformState(state: GameState, symmetry: number): GameState;
  transformAction(action: number, symmetry: number): number;
}

export function opponentOf(mark: Mark): Mark {
  return mark === 1 ? -1 : 1;
}
