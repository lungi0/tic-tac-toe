import {
  opponentOf,
  type Cell,
  type GameDefinition,
  type GameOutcome,
  type GameState,
  type Mark,
} from '../ai';
import { Board, COLS, flatBoardToBoard, ROWS } from './board';
import { SYMMETRY_PERMUTATIONS } from './board-symmetries';
import { checkWinnerFlatBoard } from './rules';

const CELL_COUNT = ROWS * COLS;

/** Tic-tac-toe rules for the AI. Each action is the index of a cell. */
export class TicTacToe implements GameDefinition {
  readonly id = 'tic-tac-toe';
  readonly actionCount = CELL_COUNT;
  readonly inputSize = CELL_COUNT * 2 + 1;
  readonly encodingVersion = 1;
  readonly symmetryCount = SYMMETRY_PERMUTATIONS.length;
  readonly maxMovesPerGame = CELL_COUNT;

  initialState(starter: Mark): GameState {
    return {
      cells: Array<Cell>(CELL_COUNT).fill(0),
      currentPlayer: starter,
      outcome: { finished: false },
    };
  }

  legalActions(state: GameState): number[] {
    if (state.outcome.finished) {
      return [];
    }
    const actions: number[] = [];
    state.cells.forEach((cell, action) => {
      if (cell === 0) {
        actions.push(action);
      }
    });
    return actions;
  }

  applyAction(state: GameState, action: number): GameState {
    if (!this.legalActions(state).includes(action)) {
      throw new Error(`Illegal tic-tac-toe action ${action}`);
    }
    const mover = state.currentPlayer;
    const cells = [...state.cells];
    cells[action] = mover;
    return {
      cells,
      currentPlayer: opponentOf(mover),
      outcome: this.outcomeAfterMove(cells, action, mover),
    };
  }

  /**
   * Network input, as 19 numbers that are each 0 or 1. Networks learn more easily from separate
   * yes/no values than from one number per cell (such as 1 / 0 / -1), because "mine" and
   * "theirs" are categories, not amounts. An empty cell is one where both maps are 0.
   * - 1 value: did the perspective player start this game?
   * - 9 values: does this cell hold my mark?
   * - 9 values: does it hold the other player's mark?
   */
  encode(state: GameState, perspective: Mark): number[] {
    const opponent = opponentOf(perspective);
    const mine = state.cells.map((cell) => (cell === perspective ? 1 : 0));
    const theirs = state.cells.map((cell) => (cell === opponent ? 1 : 0));
    return [this.startedGame(state, perspective) ? 1 : 0, ...mine, ...theirs];
  }

  // transformed[i] = original[permutation[i]]; the outcome is unchanged by a symmetry.
  transformState(state: GameState, symmetry: number): GameState {
    const permutation = SYMMETRY_PERMUTATIONS[symmetry];
    return { ...state, cells: permutation.map((index) => state.cells[index]) };
  }

  transformAction(action: number, symmetry: number): number {
    return SYMMETRY_PERMUTATIONS[symmetry].indexOf(action);
  }

  // The starter has one mark more after their own move, and as many marks when it is their turn.
  private startedGame(state: GameState, player: Mark): boolean {
    const own = state.cells.filter((cell) => cell === player).length;
    const other = state.cells.filter((cell) => cell === opponentOf(player)).length;
    return own > other || (own === other && state.currentPlayer === player);
  }

  // Only the move just made can complete a line.
  private outcomeAfterMove(cells: Cell[], action: number, mover: Mark): GameOutcome {
    if (checkWinnerFlatBoard(cells, action, mover)) {
      return { finished: true, winner: mover };
    }
    if (cells.every((cell) => cell !== 0)) {
      return { finished: true, winner: undefined };
    }
    return { finished: false };
  }
}

export const TIC_TAC_TOE = new TicTacToe();

/** Converts a state to the 2D board the Play screen renders. */
export function stateToBoard(state: GameState): Board {
  return flatBoardToBoard(state.cells);
}
