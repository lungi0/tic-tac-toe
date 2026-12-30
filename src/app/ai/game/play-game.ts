import type { GameDefinition, GameResult, GameState, Mark } from './game-definition';

/** Runs a single game. Only the training caller supplies a move recorder. */
export function playGame(
  game: GameDefinition,
  starter: Mark,
  chooseAction: (state: GameState) => number,
  onMove?: (state: GameState, action: number, nextState: GameState) => void,
): GameResult {
  let state = game.initialState(starter);
  while (true) {
    const outcome = state.outcome;
    if (outcome.finished) {
      return outcome.winner;
    }

    const action = chooseAction(state);
    const nextState = game.applyAction(state, action);
    onMove?.(state, action, nextState);
    state = nextState;
  }
}

/** Mark 1 starts even-numbered games, mark -1 odd-numbered ones. */
export function alternatingStarter(gameIndex: number): Mark {
  return gameIndex % 2 === 0 ? 1 : -1;
}
